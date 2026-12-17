// The model-free part of /security:review: the diff against the base, secrets (gitleaks and,
// when installed, TruffleHog), triage, and the diff with the secrets taken out, which the reviewer reads.
// Never prints a secret's value. Only reads the repository; writes only to .security/.
//
//   node prepare.mjs [light|medium|deep] [base]  → JSON summary (stdout)
//   node prepare.mjs --check <md>               → takes out of the report any secret gitleaks recognizes
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkTools } from './tools.mjs'
import { runRules } from './rules.mjs'

const FOLDER = '.security'
const OUTSIDE_DIFF = [':(exclude)*.lock', ':(exclude)*-lock.json', ':(exclude)*-lock.yaml', `:(exclude)${FOLDER}`]

// Cheap triage from the brief: whatever doesn't match here never reaches the model.
export const CATEGORIES = [
  { category: 'route', path: /(^|\/)(node|middlewares?|routes?)\/|(^|\/)service\.json$|(^|\/)(pages|app)\/api\// },
  { category: 'calls and session', text: /\bfetch\s*\(|\baxios\b|graphql|\bgql\b|auth|session|token|cookie|shopper|vtexid|login/i },
  { category: 'personal data', text: /\bcpf\b/i },
  { category: 'configuration', path: /settings|(^|\/)\.env|manifest/i, text: /\bsettings\b|process\.env/i },
  { category: 'template with an API call', text: /(\{\{|\{%).*(\/api\/|fetch|https?:\/\/)/i },
]
const MAX_PER_CATEGORY = 5

// The plugin's config and no gitleaks:allow: the repository under review doesn't decide what the search ignores.
export const GITLEAKS_CONFIG = ['--config', fileURLToPath(new URL('../rules/gitleaks.toml', import.meta.url)), '--ignore-gitleaks-allow']

// quotePath=false: a name with accents comes out as is, not quoted and escaped.
export function git(...args) {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
}

// No shell, so it works on Windows too.
export function has(cmd) {
  return spawnSync(cmd, ['--version'], { stdio: 'ignore' }).error?.code !== 'ENOENT'
}

export const NO_GITLEAKS = 'skipped: gitleaks not installed (brew install gitleaks; on Windows, winget install --id Gitleaks.Gitleaks -e); the review goes on with the reviewer only'

// Each diff line with its file, kind (' ', '+', '-') and line in the file (new for ' ' and '+', old for '-').
export function readDiff(text) {
  const lines = []
  let file = null
  let oldLine = 0
  let newLine = 0
  text.split('\n').forEach((t, i) => {
    const base = { diffLine: i + 1, text: t }
    if (t.startsWith('diff --git ')) {
      file = t.split(' b/').pop()
    } else if (t.startsWith('+++ ')) {
      if (t !== '+++ /dev/null') file = t.slice(6).replace(/\t$/, '') // git adds a TAB after a name with a space
    } else if (t.startsWith('--- ')) {
      // header
    } else if (t.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(t)
      if (m) [oldLine, newLine] = [Number(m[1]), Number(m[2])]
    } else if (file && (t[0] === '+' || t[0] === '-' || t[0] === ' ')) {
      if (t[0] === '-') {
        lines.push({ ...base, file, kind: '-', line: oldLine++ })
      } else {
        lines.push({ ...base, file, kind: t[0], line: newLine++ })
        if (t[0] === ' ') oldLine++
      }
    }
  })
  return lines
}

export function triage(lines) {
  const found = []
  for (const { category, path, text } of CATEGORIES) {
    const where = []
    const seen = new Set()
    for (const l of lines) {
      if (l.kind === ' ') continue
      const hit = (path && path.test(l.file)) || (text && text.test(l.text.slice(1)))
      const key = path && path.test(l.file) ? l.file : `${l.file}:${l.line}`
      if (hit && !seen.has(key)) {
        seen.add(key)
        where.push(`${l.file}:${l.line}`)
      }
    }
    if (where.length) found.push({ category, where: where.slice(0, MAX_PER_CATEGORY), total: where.length })
  }
  return found
}

// Internal use: the value (`Secret`) only serves to take it out of the text, and never leaves the process.
export function gitleaks(text) {
  const r = spawnSync(
    'gitleaks',
    ['stdin', ...GITLEAKS_CONFIG, '--no-banner', '--report-format', 'json', '--report-path', '-', '--exit-code', '0', '-l', 'error'],
    { input: text, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  )
  if (r.status !== 0) throw new Error(`gitleaks failed (exit ${r.status}): ${r.stderr.trim().slice(0, 300)}`)
  return JSON.parse(r.stdout || '[]')
}

export function redact(text, findings) {
  let clean = text
  for (const { Secret, RuleID } of findings) if (Secret) clean = clean.split(Secret).join(`[secret removed: ${RuleID}]`)
  return clean
}

export function trufflehog(files) {
  if (!has('trufflehog')) return { status: 'skipped: trufflehog not installed (brew install trufflehog)', findings: [] }
  const existing = files.filter((a) => existsSync(a))
  if (!existing.length) return { status: 'ran', findings: [] }
  const r = spawnSync('trufflehog', ['filesystem', '--results=verified', '--json', '--no-update', ...existing], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
  if (r.status !== 0) return { status: `skipped: trufflehog failed (exit ${r.status})`, findings: [] }
  const findings = r.stdout
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .map((l) => JSON.parse(l))
    .map((a) => ({
      tool: 'trufflehog',
      type: `${a.DetectorName} (verified: still works)`,
      file: a.SourceMetadata?.Data?.Filesystem?.file ?? '?',
      line: a.SourceMetadata?.Data?.Filesystem?.line ?? null,
    }))
  return { status: 'ran', findings }
}

function diffBase(requested) {
  if (requested) return requested
  for (const ref of ['origin/develop', 'origin/main', 'origin/master']) {
    if (spawnSync('git', ['rev-parse', '--verify', '-q', ref]).status === 0) return ref
  }
  throw new Error('no base: pass one (e.g. /security:review origin/main)')
}

export function saoPauloDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

export function excludeFromGit() {
  const exclude = git('rev-parse', '--git-path', 'info/exclude').trim()
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
  if (!/^\.security\/$/m.test(current)) {
    mkdirSync(dirname(exclude), { recursive: true })
    appendFileSync(exclude, `${current && !current.endsWith('\n') ? '\n' : ''}${FOLDER}/\n`)
  }
}

export function fullDiff(mergeBase) {
  // The branch's commits + what isn't committed yet + new files still outside git.
  let diff = git('diff', '--no-color', '--no-ext-diff', mergeBase, '--', '.', ...OUTSIDE_DIFF)
  const untracked = git('ls-files', '--others', '--exclude-standard', '--', '.', ...OUTSIDE_DIFF).split('\n').filter(Boolean)
  for (const file of untracked) {
    diff += spawnSync('git', ['-c', 'core.quotePath=false', 'diff', '--no-color', '--no-index', '/dev/null', file], { encoding: 'utf8' }).stdout
  }
  return diff
}

function review(level, requested) {
  const withGitleaks = has('gitleaks')
  const root = git('rev-parse', '--show-toplevel').trim()
  process.chdir(root)
  excludeFromGit()

  const base = diffBase(requested)
  const mergeBase = git('merge-base', base, 'HEAD').trim()
  const sha = git('rev-parse', '--short', 'HEAD').trim()
  const diff = fullDiff(mergeBase)
  const lines = readDiff(diff)
  const files = [...new Set(lines.map((l) => l.file))]
  const summary = { base, mergeBase, sha, files: files.length }

  if (!diff.trim()) return { ...summary, level, stop: true, reason: 'empty diff', triage: [], rules: [], secrets: [] }

  const leaked = withGitleaks ? gitleaks(diff) : []
  const byLine = new Map(lines.map((l) => [l.diffLine, l]))
  const secrets = leaked
    .map((v) => ({ v, l: byLine.get(v.StartLine) }))
    .filter(({ l }) => l && l.kind === '+') // what the branch removes is not a new leak
    .map(({ v, l }) => ({ tool: 'gitleaks', type: v.RuleID, file: l.file, line: l.line }))
  const truffle = trufflehog(files)
  secrets.push(...truffle.findings)

  const tri = triage(lines)
  const engine = checkTools().find((f) => f.name === 'semgrep').command
  const rules = runRules(engine, files)
  const report = `${FOLDER}/${saoPauloDate()}-${sha}-review-${level}.md`
  const common = { ...summary, level, report, triage: tri, rules: rules.findings, rulesStatus: rules.status, secrets, gitleaks: withGitleaks ? 'ran' : NO_GITLEAKS, trufflehog: truffle.status }
  if (!tri.length && !rules.findings.length) {
    return { ...common, stop: true, reason: secrets.length ? 'secrets only; nothing else security-related in this diff' : 'nothing security-related in this diff' }
  }

  mkdirSync(FOLDER, { recursive: true })
  const diffPath = `${FOLDER}/${sha}.diff`
  writeFileSync(diffPath, redact(diff, leaked))
  return { ...common, stop: false, diff: diffPath }
}

function check(file) {
  if (!has('gitleaks')) return { file, removed: 0, gitleaks: NO_GITLEAKS }
  const text = readFileSync(file, 'utf8')
  const findings = gitleaks(text)
  if (findings.length) writeFileSync(file, redact(text, findings).replace(/\[secret removed: [^\]]+\]/g, '[secret removed]'))
  return { file, removed: findings.length }
}

// The last run's result, so the hook (standalone.mjs) knows whether the review ran, stopped or failed.
function writeState(state) {
  try {
    const root = git('rev-parse', '--show-toplevel').trim()
    process.chdir(root)
    excludeFromGit()
    mkdirSync(FOLDER, { recursive: true })
    writeFileSync(join(FOLDER, 'state.json'), JSON.stringify({ ...state, fullSha: git('rev-parse', 'HEAD').trim(), at: Date.now() }))
  } catch {
    // outside a git repository: nowhere to write
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2).filter((x) => x !== '--no-install')
  const level = ['light', 'medium', 'deep'].includes(argv[0]) ? argv.shift() : 'medium'
  const [a, b] = argv
  try {
    const out = a === '--check' ? check(b) : review(level, a)
    if (a !== '--check') writeState(out)
    console.log(JSON.stringify(out, null, 2))
  } catch (error) {
    if (a !== '--check') writeState({ error: error.message })
    console.error(`security: ${error.message}`)
    process.exit(2)
  }
}
