// /security:scan-store: downloads the published store (home, one PDP, one PLP and the JS they
// load), looks for secrets and the front-end house rules in the files, and checks read-only
// (GET and OPTIONS, no credentials) whether each API it finds answers without login. Writes the report.
// Never prints a secret's value or personal data. The downloaded files stay in a temporary folder
// of their own, are never executed and are deleted at the end.
//
//   node scan-store.mjs <url>  → writes .security/<date>-<host>-store.md and prints the summary as JSON
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { GITLEAKS_CONFIG, NO_GITLEAKS, saoPauloDate, excludeFromGit, has, trufflehog } from './prepare.mjs'

// Polite pace (Q46): one request at a time, a pause between them, caps per scan.
const PAUSE_MS = Number(process.env.SECURITY_STORE_PAUSE_MS ?? 400)
const MAX_TIME_MS = 20_000
const MAX_FILES = 80
const MAX_FILE_BYTES = 8 * 1024 * 1024
const MAX_TOTAL_BYTES = 40 * 1024 * 1024
const MAX_API_BYTES = 512 * 1024
const MAX_APIS = 25
const USER_AGENT = 'Mozilla/5.0 (compatible; security-scan)'
const METHODS = new Set(['GET', 'OPTIONS'])
// Platform CDNs where the store's own JS lives; anything else outside is third party (GTM, pixel…) and stays out.
const PLATFORM_CDN = /(^|\.)(vtexassets\.com|vteximg\.com\.br|vtexcommercestable\.com\.br|myvtex\.com|fbitsstatic\.net|fbits\.net|wake\.tech)$/

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

// The only door to the network: a method other than GET/OPTIONS doesn't go out, and no credential goes along.
export async function request(url, method = 'GET', { maxBytes = MAX_FILE_BYTES, follow = true } = {}) {
  if (!METHODS.has(method)) throw new Error(`GET and OPTIONS only on the store (requested: ${method})`)
  const send = () => fetch(url, {
    method,
    redirect: follow ? 'follow' : 'manual',
    credentials: 'omit',
    headers: { 'user-agent': USER_AGENT, accept: '*/*' },
    signal: AbortSignal.timeout(MAX_TIME_MS),
  })
  // gitleaks runs synchronously: past ~5 s the server has closed the kept connection and the next request fails on it.
  // Without the second try an open API came out as `failed` and its critical finding was lost.
  const r = await send().catch((error) => {
    if (error.name === 'TimeoutError') throw error
    return send()
  })
  const chunks = []
  let bytes = 0
  let truncated = false
  if (r.body) {
    const reader = r.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.length
      chunks.push(value)
      if (bytes >= maxBytes) {
        truncated = true
        await reader.cancel()
        break
      }
    }
  }
  await wait(PAUSE_MS)
  return { status: r.status, url: r.url || url, type: r.headers.get('content-type') ?? '', headers: r.headers, text: Buffer.concat(chunks).toString('utf8'), bytes, truncated }
}

// Personal data in a response: only the type and the field, never the value.
const EMAIL = /^[^\s@"]{1,64}@[^\s@"]+\.[a-z]{2,}$/i
export function personalFields(text) {
  const found = new Set()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    // Outside JSON, only a formatted CPF: a loose email on a page is the customer service one, not a customer's.
    if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(text)) found.add('CPF in the text')
    return [...found]
  }
  // Key names are Portuguese and English because the stores are Brazilian.
  const walk = (v, path) => {
    if (Array.isArray(v)) return v.slice(0, 50).forEach((x) => walk(x, `${path}[]`))
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        const here = path ? `${path}.${k}` : k
        if (/^(pedidos?|orders?|orderId|orderGroup)$/i.test(k) && x != null && x !== '') found.add(`order in ${here}`)
        else walk(x, here)
      }
      return
    }
    const key = path.split('.').pop()
    const digits = String(v ?? '').replace(/\D/g, '')
    if (/cpf|^document(o|Number)?$/i.test(key) && digits.length === 11) found.add(`CPF in ${path}`)
    else if (/phone|telefone|celular/i.test(key) && digits.length >= 10) found.add(`phone in ${path}`)
    else if (typeof v === 'string' && EMAIL.test(v)) found.add(`email in ${path}`)
  }
  walk(json, '')
  return [...found]
}

// The front-end house rules, without a model. Group 1 is the value: it serves to find, and never leaves here.
const FRONT_RULES = [
  { rule: 'FRONT-1', type: 'VTEX appKey/appToken', re: /\b(?:x-vtex-api-)?app_?(?:key|token)["']?\s*[:=]\s*["'`]([^"'`\s]{8,})["'`]/gi },
  { rule: 'FRONT-2', type: 'hard-coded Authorization', re: /["']?authorization["']?\s*[:=]\s*["'`](?:Bearer|Basic|Token)\s+([A-Za-z0-9._~+/=-]{12,})["'`]/gi },
  { rule: 'FRONT-3', type: 'Wake tcs_ token', re: /\b(tcs_[A-Za-z0-9_-]{16,})/g },
  { rule: 'FRONT-4', type: 'payment gateway secret key', re: /\b((?:sk|rk|ak)_live_[A-Za-z0-9]{16,}|APP_USR-\d{6,}-\d{6}-[a-f0-9]{32}-\d{6,})\b/g },
]

function position(text, index) {
  const before = text.lastIndexOf('\n', index - 1)
  let line = 1
  for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) line++
  return { line, column: index - before }
}

// In published JS, an enum constant (FORGOT_PASSWORD:"forgotPassword"), an anchor ("#log_in"), a build
// sha1/sha256 hash and base64 JSON (VTEX's segmentToken: channel, currency, campaign) are not
// secrets; measured on the test store, 7 of 7 candidates were one of these.
export function looksLikeIdentifierOrHash(value) {
  return /^[#/]?[A-Za-z_.:-]{1,39}$/.test(value) || /^([a-f0-9]{40}|[a-f0-9]{64})$/i.test(value) || Buffer.from(value, 'base64').toString('utf8').startsWith('{"')
}

export function frontRules(text) {
  const findings = []
  let discarded = 0
  for (const { rule, type, re } of FRONT_RULES) {
    for (const m of text.matchAll(re)) {
      if (looksLikeIdentifierOrHash(m[1])) discarded++
      else findings.push({ rule, type, ...position(text, m.index), end: m.index + m[0].length })
    }
  }
  return { findings, discarded }
}

const INTERNAL = /(^|\.)(localhost|[\w-]*\.(?:internal|local|corp|lan))$|^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|(^|[.-])(homolog|hml|staging|stg|qa|sandbox|dev)([.-]|\d|$)|vtexcommercestable\.com\.br$/i
const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)|\.(internal|local|corp|lan)$/i
const FIREBASE = /\.(firebaseio\.com|firebasedatabase\.app)$/i

// API URLs in the text: absolute ones that look like an API and relative ones under /api, /_v or /graphql. No query or fragment.
export function apiUrls(text, origin) {
  const found = new Map()
  const keep = (raw) => {
    if (/[${}\s]/.test(raw)) return
    let u
    try {
      u = new URL(raw, origin)
    } catch {
      return
    }
    if (!/^https?:$/.test(u.protocol)) return
    const looks = FIREBASE.test(u.hostname) || /^api[.-]/i.test(u.hostname) || /\/(api|_v|graphql)(\/|$)/i.test(u.pathname)
    // A static asset (JS, CSS, font, image) lives under /_v/public/assets and the like: not an API.
    if (!looks || /\.(m?js|css|map|woff2?|ttf|otf|eot|png|jpe?g|gif|svg|webp|avif|ico)$/i.test(u.pathname) || /\/(assets|fonts?)\//i.test(u.pathname)) return
    const clean = FIREBASE.test(u.hostname) ? `${u.origin}/.json` : `${u.origin}${u.pathname}`
    found.set(clean, u.hostname)
  }
  for (const m of text.matchAll(/https?:\/\/[^\s"'`<>()\\]+/g)) keep(m[0])
  for (const m of text.matchAll(/["'`](\/(?:api|_v|graphql)(?:\/[^\s"'`<>()\\]*)?)["'`]/gi)) keep(m[1])
  return [...found.keys()]
}

function sameSite(host, storeHost) {
  const root = (h) => h.split('.').slice(/\.com\.br$|\.net\.br$|\.org\.br$/.test(h) ? -3 : -2).join('.')
  return host === storeHost || root(host) === root(storeHost) || PLATFORM_CDN.test(host)
}

function htmlScripts(html, base) {
  const srcs = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1])
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0]
    if (/rel\s*=\s*["']modulepreload["']/i.test(tag) || (/rel\s*=\s*["']preload["']/i.test(tag) && /as\s*=\s*["']script["']/i.test(tag))) {
      const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag)
      if (href) srcs.push(href[1])
    }
  }
  return srcs.map((s) => absolute(s, base)).filter(Boolean)
}

function absolute(s, base) {
  try {
    return new URL(s.replace(/&amp;/g, '&'), base).href
  } catch {
    return null
  }
}

// One PDP and one PLP from the home links: VTEX/FastStore ends in /p, Wake uses /produto/.
// The words are Portuguese and English because the stores are Brazilian.
const NOT_A_PLP = /login|conta|account|checkout|cart|carrinho|api|_v|wishlist|favoritos|institucional|atendimento|blog|busca|search/i
export function pdpAndPlp(html, base) {
  const origin = new URL(base).origin
  const links = [...html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'#]+)["']/gi)].map((m) => absolute(m[1], base)).filter((u) => u && new URL(u).origin === origin)
  const path = (u) => new URL(u).pathname
  const pdp = links.find((u) => /\/p\/?$|\/produto\//.test(path(u)))
  const plp = links.find((u) => {
    const p = path(u)
    return p.split('/').filter(Boolean).length === 1 && !/\.\w{2,4}$/.test(p) && !NOT_A_PLP.test(p) && u !== pdp
  })
  return [pdp, plp].filter(Boolean)
}

async function download(url) {
  const start = Date.now()
  const store = new URL(url)
  const folder = mkdtempSync(join(tmpdir(), 'security-store-'))
  const files = [] // { file, url, kind }
  const coverage = { pages: [], scripts: 0, maps: 0, thirdParties: new Set(), failures: [], caps: [] }
  let total = 0

  const keep = async (target, kind) => {
    if (files.length >= MAX_FILES) return coverage.caps.push(`cap of ${MAX_FILES} files`), null
    if (total >= MAX_TOTAL_BYTES) return coverage.caps.push(`cap of ${MAX_TOTAL_BYTES / 1024 / 1024} MB`), null
    let r
    try {
      r = await request(target)
    } catch (error) {
      coverage.failures.push(`${target}: ${error.name === 'TimeoutError' ? 'no response' : error.message}`)
      return null
    }
    if (r.status >= 400) return coverage.failures.push(`${target}: ${r.status}`), null
    if (r.truncated) coverage.caps.push(`${target} cut at ${MAX_FILE_BYTES / 1024 / 1024} MB`)
    total += r.bytes
    const file = join(folder, `${String(files.length).padStart(3, '0')}.${kind}`)
    writeFileSync(file, r.text)
    files.push({ file, url: target, kind })
    return r
  }

  const queue = []
  const seen = new Set()
  const enqueue = (u) => {
    if (!u || seen.has(u)) return
    const host = new URL(u).hostname
    if (!sameSite(host, store.hostname)) return coverage.thirdParties.add(host)
    seen.add(u)
    queue.push(u)
  }

  const home = await keep(url, 'html')
  if (!home) throw new Error(`the home page didn't respond: ${coverage.failures.join('; ')}`)
  coverage.pages.push(url)
  htmlScripts(home.text, home.url).forEach(enqueue)
  for (const page of pdpAndPlp(home.text, home.url)) {
    const r = await keep(page, 'html')
    if (!r) continue
    coverage.pages.push(page)
    htmlScripts(r.text, r.url).forEach(enqueue)
  }

  while (queue.length) {
    const target = queue.shift()
    const isMap = /\.map(\?|$)/.test(new URL(target).pathname)
    const r = await keep(target, isMap ? 'map' : 'js')
    if (!r || isMap) {
      if (r) coverage.maps++
      continue
    }
    coverage.scripts++
    const ref = /\/[/*][#@]\s*sourceMappingURL=([^\s*'"]+)/.exec(r.text)?.[1]
    if (ref && !ref.startsWith('data:')) enqueue(absolute(ref, target))
    // Next.js (FastStore) chunks that the JS cites but the HTML doesn't load.
    for (const m of r.text.matchAll(/["'](?:\/?_next\/)?(static\/chunks\/[\w\-./[\]%]+\.js)["']/g)) enqueue(absolute(`/_next/${m[1]}`, url))
  }
  return { folder, files, coverage, start }
}

function gitleaksInFolder(folder) {
  if (!has('gitleaks')) return { status: NO_GITLEAKS, findings: [], discarded: 0 }
  const r = spawnSync('gitleaks', ['dir', folder, ...GITLEAKS_CONFIG, '--no-banner', '--report-format', 'json', '--report-path', '-', '--exit-code', '0', '-l', 'error'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  if (r.status !== 0) return { status: `skipped: gitleaks failed (exit ${r.status})`, findings: [], discarded: 0 }
  // Only type and place leave here; Secret and Match stay in the process.
  const all = JSON.parse(r.stdout || '[]')
  const findings = all.filter((v) => !looksLikeIdentifierOrHash(v.Secret ?? '')).map((v) => ({ type: v.RuleID, file: basename(v.File), line: v.StartLine, column: v.StartColumn, endColumn: v.EndColumn }))
  return { status: 'ran', findings, discarded: all.length - findings.length }
}

async function checkApis(urls, store, coverage) {
  const apis = []
  for (const url of urls) {
    const host = new URL(url).hostname
    if (PRIVATE.test(host) && host !== store.hostname) {
      apis.push({ url, skipped: "internal address: nothing leaves your machine for it" })
      continue
    }
    if (apis.filter((a) => !a.skipped).length >= MAX_APIS) {
      coverage.caps.push(`cap of ${MAX_APIS} APIs checked`)
      break
    }
    const api = { url, internal: INTERNAL.test(host) && host !== store.hostname }
    try {
      const g = await request(FIREBASE.test(host) ? `${url}?shallow=true` : url, 'GET', { maxBytes: MAX_API_BYTES, follow: false })
      api.get = g.status
      api.type = g.type.split(';')[0]
      api.personalData = g.status >= 200 && g.status < 300 && !/javascript|css|font|image/i.test(g.type) ? personalFields(g.text) : []
      api.firebaseOpen = FIREBASE.test(host) && g.status === 200 && !/^\s*(null)?\s*$/.test(g.text)
    } catch (error) {
      api.get = error.name === 'TimeoutError' ? 'no response' : 'failed'
      api.personalData = []
    }
    try {
      const o = await request(url, 'OPTIONS', { maxBytes: 1024, follow: false })
      api.options = o.status
      api.cors = o.headers.get('access-control-allow-origin') ?? null
    } catch {
      api.options = 'failed'
    }
    apis.push(api)
  }
  return apis
}

const LABEL = { critical: '🔴 Critical', high: '🟠 High', medium: '🟡 Medium', low: '⚪ Low' }
const ORDER = ['critical', 'high', 'medium', 'low']
const DETAIL = {
  secret: {
    exploit: "any visitor opens the store's JS in the browser, copies the credential and calls the API that owns it with the access it grants",
    fix: "rotate the credential in the source system (removing it from the bundle isn't enough: the old JS stays in caches and on the CDN) and move the call to the server (a VTEX IO route, a Next API route, a BFF), which reads the credential from settings or a secret",
  },
  'FRONT-API': {
    exploit: "anyone calls the URL with GET, without login, and reads the store's customer data",
    fix: "require a session checked on the server (on VTEX IO, a validated `VtexIdclientAutCookie`; on Wake, the customer token) and return only the session owner's data",
  },
  'FRONT-FIREBASE': {
    exploit: 'anyone reads the whole Firebase database through the public URL, without login',
    fix: 'lock down the Realtime Database rules (`.read` only with `auth` and the data owner) and check them in the Firebase console',
  },
  'FRONT-URL': {
    exploit: 'the URL reveals a staging or internal backend; if it answers, it becomes a way in without the production protections',
    fix: "take the URL out of the bundle (the production build's environment variable must not point at staging) and close the internal backend to the internet",
  },
}

export function buildFindings({ frontSecrets, gitleaks, truffle, apis, where }) {
  const findings = []
  for (const s of frontSecrets) findings.push({ severity: 'high', where: where(s), what: `${s.type} in the published JS`, rule: s.rule, confidence: 8, detail: 'secret' })
  for (const g of gitleaks) {
    const same = frontSecrets.some((s) => s.file === g.file && s.line === g.line && g.column <= s.end - s.lineStart && g.endColumn >= s.column)
    if (!same) findings.push({ severity: 'high', where: where(g), what: `secret (${g.type}) in the published JS`, rule: g.type, confidence: 7, detail: 'secret' })
  }
  for (const t of truffle) findings.push({ severity: 'critical', where: where(t), what: `${t.type} in the published JS`, rule: 'trufflehog', confidence: 10, detail: 'secret' })
  for (const a of apis) {
    if (a.firebaseOpen) findings.push({ severity: 'critical', where: a.url, what: 'Firebase with an open rule: readable without login', rule: 'FRONT-FIREBASE', confidence: 9, detail: 'FRONT-FIREBASE' })
    else if (a.personalData?.length) findings.push({ severity: 'critical', where: a.url, what: `returns ${personalTypes(a.personalData)} without login (${a.personalData.join(', ')})`, rule: 'FRONT-API', confidence: 9, detail: 'FRONT-API' })
    if (a.internal) findings.push({ severity: typeof a.get === 'number' && a.get < 300 ? 'medium' : 'low', where: a.url, what: `internal or staging API URL in the JS${a.skipped ? ' (not checked: internal address)' : ''}`, rule: 'FRONT-URL', confidence: 6, detail: 'FRONT-URL' })
  }
  findings.sort((x, y) => ORDER.indexOf(x.severity) - ORDER.indexOf(y.severity) || y.confidence - x.confidence)
  return findings.map((a, i) => ({ id: `F${i + 1}`, ...a }))
}

const personalTypes = (fields) => [...new Set(fields.map((c) => c.split(' in ')[0]))].join(', ')

function writeReport({ url, findings, secrets, apis, coverage, statuses, minutes }) {
  const count = (c) => findings.filter((a) => a.severity === c).length
  const urgent = count('critical') + count('high') > 0
  const verdict = urgent ? 'fix before the next deploy' : 'no urgency'
  const lines = [
    `# Security · ${new URL(url).host} · store scan · ${saoPauloDate()}`,
    '',
    `**Target:** ${url} as published · ${coverage.pages.length} pages, ${coverage.scripts} scripts, ${coverage.maps} source maps · ${apis.filter((a) => !a.skipped).length} APIs checked without login`,
    `**Verdict:** ${verdict}`,
    `🔴 ${count('critical')} critical · 🟠 ${count('high')} high · 🟡 ${count('medium')} medium · ⚪ ${count('low')} low`,
    '',
    '## Findings',
    '',
  ]
  if (findings.length) {
    lines.push('| # | Severity | Where | What | Rule | Confidence |', '|---|---|---|---|---|---|')
    for (const a of findings) lines.push(`| ${a.id} | ${LABEL[a.severity]} | \`${a.where}\` | ${a.what} | ${a.rule} | ${a.confidence} |`)
  } else lines.push('none')

  lines.push('', '## APIs checked without login', '', 'GET and OPTIONS only, with no cookie or credential. Personal data: the type and the field, never the value.', '')
  if (apis.length) {
    lines.push('| URL | GET | OPTIONS | CORS | Personal data? | Findings |', '|---|---|---|---|---|---|')
    for (const a of apis) {
      const ids = findings.filter((x) => x.where === a.url).map((x) => x.id).join(', ') || '—'
      if (a.skipped) lines.push(`| \`${a.url}\` | not checked: ${a.skipped} | — | — | — | ${ids} |`)
      else lines.push(`| \`${a.url}\` | ${a.get} | ${a.options} | ${a.cors ?? '—'} | ${a.personalData.length ? `**${personalTypes(a.personalData)}** (${a.personalData.join(', ')})` : 'no'} | ${ids} |`)
    }
  } else lines.push('none')

  lines.push('', '## Secrets', '')
  if (secrets.length) {
    lines.push('| Type | Where | Still works? |', '|---|---|---|')
    for (const s of secrets) lines.push(`| ${s.type} | \`${s.where}\` | ${s.works} |`)
    lines.push('', "Never the value. Rotate the credential in the source system; removing it from the bundle isn't enough.")
  } else lines.push('none')

  if (findings.length) {
    lines.push('', '## Finding details')
    for (const a of findings) {
      const d = DETAIL[a.detail]
      lines.push('', `### ${a.id} · ${LABEL[a.severity].split(' ')[0]} ${a.what}`, `- **Where:** \`${a.where}\``, `- **Rule:** ${a.rule}`, `- **How someone exploits it:** ${d.exploit}`, `- **How to fix:** ${d.fix}`)
    }
  }

  const thirdParties = [...coverage.thirdParties]
  lines.push(
    '',
    '## Coverage',
    '',
    `- **Looked at:** ${coverage.pages.map((p) => `\`${p}\``).join(', ')}; ${coverage.scripts} scripts and ${coverage.maps} source maps from the store and the platform CDN`,
    `- **Without a model:** gitleaks ${statuses.gitleaks}, TruffleHog ${statuses.trufflehog}, front-end house rules (FRONT-1 to 4, internal URL, API without login, Firebase) ran; ${statuses.discarded} secret candidates discarded (code constant, build hash or base64 JSON)`,
    `- **Out of scope:** what only shows up with login, cart or checkout; POST/PUT/DELETE (never sent); backends the JS doesn't cite; third-party scripts${thirdParties.length ? ` (${thirdParties.length} hosts: ${thirdParties.slice(0, 8).join(', ')}${thirdParties.length > 8 ? '…' : ''})` : ''}`,
  )
  if (coverage.caps.length) lines.push(`- **Caps:** ${[...new Set(coverage.caps)].join('; ')}`)
  if (coverage.failures.length) lines.push(`- **Not downloaded:** ${coverage.failures.slice(0, 10).join('; ')}`)
  lines.push(`- **Time:** ${minutes}`, '')
  return { text: lines.join('\n'), verdict }
}

export async function scanStore(url) {
  const store = new URL(url)
  if (!/^https?:$/.test(store.protocol)) throw new Error('pass the store URL with http(s)://')
  const { folder, files, coverage, start } = await download(store.href)
  try {
    const byFile = new Map(files.map((a) => [basename(a.file), a]))
    const where = (x) => `${byFile.get(x.file)?.url ?? x.file}:${x.line}${x.column ? `:${x.column}` : ''}`

    const frontSecrets = []
    let discarded = 0
    const urls = new Set()
    for (const a of files) {
      const text = readFileSync(a.file, 'utf8')
      const front = frontRules(text)
      discarded += front.discarded
      for (const s of front.findings) frontSecrets.push({ ...s, file: basename(a.file), lineStart: text.lastIndexOf('\n', s.end - 1) + 1 })
      if (a.kind !== 'map') apiUrls(text, store.origin).forEach((u) => urls.add(u))
    }
    const gl = gitleaksInFolder(folder)
    const tf = trufflehog([folder])
    const truffle = tf.findings.map((t) => ({ ...t, file: basename(t.file) }))
    const apis = await checkApis([...urls], store, coverage)

    const findings = buildFindings({ frontSecrets, gitleaks: gl.findings, truffle, apis, where })
    const secrets = findings.filter((a) => a.detail === 'secret').map((a) => ({ type: a.what.replace(' in the published JS', ''), where: a.where, works: a.rule === 'trufflehog' ? '**yes** (TruffleHog)' : 'not verified' }))
    const s = Math.round((Date.now() - start) / 1000)
    const { text, verdict } = writeReport({ url: store.href, findings, secrets, apis, coverage, statuses: { gitleaks: gl.status, trufflehog: tf.status, discarded: discarded + gl.discarded }, minutes: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` })

    // Outside a git repository, the .security folder just stays in the current folder.
    if (spawnSync('git', ['rev-parse', '--git-dir'], { stdio: 'ignore' }).status === 0) excludeFromGit()
    mkdirSync('.security', { recursive: true })
    const report = join('.security', `${saoPauloDate()}-${store.hostname}-store.md`)
    writeFileSync(report, text)
    return {
      report,
      verdict,
      findings: findings.map(({ id, severity, where: w, what, rule, confidence }) => ({ id, severity, where: w, what, rule, confidence })),
      apis,
      pages: coverage.pages,
      scripts: coverage.scripts,
      maps: coverage.maps,
      gitleaks: gl.status,
      trufflehog: tf.status,
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (!process.argv[2]) throw new Error('usage: scan-store.mjs <store url>')
    console.log(JSON.stringify(await scanStore(process.argv[2]), null, 2))
  } catch (error) {
    console.error(`security: ${error.message}`)
    process.exit(2)
  }
}
