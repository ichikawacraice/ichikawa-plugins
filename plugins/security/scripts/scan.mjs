// The model-free part of /security:scan: picks the target (whole repository or a range),
// runs secrets, house rules, dependencies and the surface map, and splits into batches what
// the AI reads at the requested level. Never prints a secret's value. Writes only to .security/ and .git/security/.
//
//   node scan.mjs [light|medium|deep] [--since last|YYYY-MM-DD|<ref>] [--commits N]  → JSON
//   node scan.mjs --mark <level> <sha> <report> <scope>                              → writes the mark
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { CATEGORIES, GITLEAKS_CONFIG, NO_GITLEAKS, saoPauloDate, fullDiff, excludeFromGit, git, readDiff, has, trufflehog } from './prepare.mjs'
import { checkTools } from './tools.mjs'
import { listFiles, mapSurface } from './surface.mjs'
import { runRules } from './rules.mjs'

const LEVELS = ['light', 'medium', 'deep']
const BATCH_MAX_FILES = 25
const BATCH_MAX_BYTES = 150 * 1024
const BATCHES_WITHOUT_CONFIRM = 10
const TEXT = /\.(m?[jt]sx?|cjs|json|ya?ml|toml|html?|liquid|sbn|scriban|graphql|gql|env|vue|svelte|py|go|rb|php|java|kt|cs)$|(^|\/)\.env[^/]*$/i
const NEVER = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|.*\.min\.js|.*\.map)$/
const MAX_FILE_BYTES = 300 * 1024
const BUFFER = 256 * 1024 * 1024

// In git's common dir: the mark holds for every worktree and never lands in the working tree.
function markPath(root) {
  return join(git('-C', root, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim(), 'security', 'last-scan.json')
}

function readMarks(root) {
  const file = markPath(root)
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
}

export function mark(root, level, sha, report, scope) {
  const file = markPath(root)
  const marks = readMarks(root)
  marks[level] = { sha, date: new Date().toISOString(), scope, report }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(marks, null, 2))
  return marks
}

// Where the scan starts: null = the whole repository.
export function resolveSince(root, value, level) {
  const previous = process.cwd()
  process.chdir(root)
  try {
    if (value === 'last') {
      const marks = readMarks(root)
      const candidates = LEVELS.slice(LEVELS.indexOf(level)).map((n) => marks[n]).filter(Boolean)
      const latest = candidates.sort((a, b) => b.date.localeCompare(a.date))[0]
      return latest ? { from: latest.sha } : { from: null, warning: `no previous scan at level ${level} or higher: scanning everything` }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const sha = git('rev-list', '-1', `--before=${value}T00:00:00-03:00`, 'HEAD').trim()
      return sha ? { from: sha } : { from: null, warning: `no commit before ${value}: scanning everything` }
    }
    return { from: git('rev-parse', '--verify', `${value}^{commit}`).trim() }
  } finally {
    process.chdir(previous)
  }
}

function readArgs(argv) {
  const args = { level: 'medium', since: null }
  for (let i = 0; i < argv.length; i++) {
    if (LEVELS.includes(argv[i])) args.level = argv[i]
    else if (argv[i] === '--since') args.since = argv[++i]
    else if (argv[i] === '--commits') args.since = `HEAD~${Number(argv[++i])}`
    else throw new Error(`unknown argument: ${argv[i]}`)
  }
  return args
}

// shortcut: gitleaks reads the value to find it; here only type, file, line and commit leave the process.
function runGitleaks(mode, target, extra = []) {
  const r = spawnSync('gitleaks', [mode, target, ...extra, ...GITLEAKS_CONFIG, '--no-banner', '--report-format', 'json', '--report-path', '-', '--exit-code', '0', '-l', 'error'], { encoding: 'utf8', maxBuffer: BUFFER })
  if (r.status !== 0) throw new Error(`gitleaks ${mode} failed (exit ${r.status})`)
  return JSON.parse(r.stdout || '[]').map((v) => ({ tool: 'gitleaks', type: v.RuleID, file: v.File, line: v.StartLine, commit: v.Commit ? v.Commit.slice(0, 7) : null }))
}

function secrets({ from, level, whole, withGitleaks, files }) {
  const findings = []
  if (withGitleaks) {
    if (whole) {
      findings.push(...runGitleaks('dir', '.').map((a) => ({ ...a, historyOnly: false })))
      if (level !== 'light') {
        const current = new Set(findings.map((a) => `${a.type} ${a.file}`))
        for (const h of runGitleaks('git', '.')) {
          if (!current.has(`${h.type} ${h.file}`)) findings.push({ ...h, historyOnly: true })
        }
      }
    } else {
      findings.push(...runGitleaks('git', '.', [`--log-opts=${from}..HEAD`]).map((a) => ({ ...a, historyOnly: false })))
    }
  }
  const truffle = level === 'light' ? { status: 'skipped: medium and deep only', findings: [] } : trufflehog(whole ? ['.'] : files)
  findings.push(...truffle.findings)
  return { findings, gitleaks: withGitleaks ? 'ran' : NO_GITLEAKS, trufflehog: truffle.status }
}

function fixedIn(vuln, name) {
  for (const af of vuln.affected ?? []) {
    if (af.package?.name !== name) continue
    for (const range of af.ranges ?? []) for (const ev of range.events ?? []) if (ev.fixed) return ev.fixed
  }
  return null
}

function dependencies(level) {
  if (process.env.SECURITY_SKIP_DEPENDENCIES) return { status: 'skipped: turned off by SECURITY_SKIP_DEPENDENCIES', findings: [] }
  if (!has('osv-scanner')) return { status: 'skipped: osv-scanner not installed (brew install osv-scanner)', findings: [] }
  const r = spawnSync('osv-scanner', ['scan', 'source', '--format', 'json', '-r', '.'], { encoding: 'utf8', maxBuffer: BUFFER })
  if (!r.stdout.trim().startsWith('{')) return { status: `skipped: osv-scanner failed (exit ${r.status})`, findings: [] }
  const findings = []
  for (const result of JSON.parse(r.stdout).results ?? []) {
    for (const p of result.packages ?? []) {
      for (const v of p.vulnerabilities ?? []) {
        const severity = (v.database_specific?.severity ?? 'UNKNOWN').toUpperCase()
        if (level === 'light' && !['HIGH', 'CRITICAL'].includes(severity)) continue
        findings.push({ package: p.package.name, version: p.package.version, vulnerability: v.id, summary: v.summary ?? '', severity, fixedIn: fixedIn(v, p.package.name) })
      }
    }
  }
  return { status: 'ran', findings }
}

function sensitive(files) {
  return files.filter((a) => {
    if (CATEGORIES.some((c) => c.path?.test(a))) return true
    const text = readFileSync(a, 'utf8')
    return CATEGORIES.some((c) => c.text && text.split('\n').some((l) => c.text.test(l)))
  })
}

function area(file, handlers) {
  if (handlers.has(file) || /(^|\/)(middlewares?|routes?|pages\/api|api|functions)\//.test(file)) return 'routes'
  if (/(^|\/)(manifest|service|settings|next\.config|vercel|firebase|vtex)\b|\.env|\.(json|ya?ml|toml)$/.test(file)) return 'configuration'
  if (/\.(tsx|jsx|vue|svelte|html?|liquid|sbn|scriban)$|(^|\/)(react|components|templates)\//.test(file)) return 'front end'
  if (/(^|\/)(clients?|services?|lib|integrations?)\//.test(file)) return 'API clients'
  return 'other'
}

function inBatches(files, handlers) {
  const byArea = new Map()
  for (const a of files) {
    const name = area(a, handlers)
    if (!byArea.has(name)) byArea.set(name, [])
    byArea.get(name).push(a)
  }
  const batches = []
  for (const [name, list] of byArea) {
    let current = { area: name, files: [], bytes: 0 }
    for (const a of list) {
      const bytes = statSync(a).size
      if (current.files.length && (current.files.length >= BATCH_MAX_FILES || current.bytes + bytes > BATCH_MAX_BYTES)) {
        batches.push(current)
        current = { area: name, files: [], bytes: 0 }
      }
      current.files.push(a)
      current.bytes += bytes
    }
    if (current.files.length) batches.push(current)
  }
  return batches.map(({ area: a, files: list }) => ({ area: a, files: list }))
}

function scan(argv) {
  const { level, since } = readArgs(argv)
  const root = git('rev-parse', '--show-toplevel').trim()
  process.chdir(root)
  excludeFromGit()

  const tools = checkTools()
  const warnings = []
  let from = null
  if (since) {
    const r = resolveSince(root, since, level)
    from = r.from
    if (r.warning) warnings.push(r.warning)
  }
  const sha = git('rev-parse', '--short', 'HEAD').trim()
  const whole = from === null
  const surface = mapSurface(root)

  let target
  if (whole) {
    target = listFiles(root).filter((a) => TEXT.test(a) && !NEVER.test(a) && statSync(a).size <= MAX_FILE_BYTES)
  } else {
    target = [...new Set(readDiff(fullDiff(from)).map((l) => l.file))].filter((a) => existsSync(a) && TEXT.test(a) && !NEVER.test(a) && statSync(a).size <= MAX_FILE_BYTES)
    // The handler changed but the route that declares it didn't: it comes in so the AI can see whether it is public.
    for (const e of surface.entries) {
      if (e.handler && target.includes(e.handler)) {
        for (const extra of [e.declaredIn, ...listFiles(root).filter((a) => /^node\/index\.[jt]s$/.test(a))]) {
          if (extra && !target.includes(extra)) target.push(extra)
        }
      }
    }
  }

  const withGitleaks = tools.find((f) => f.name === 'gitleaks').installed
  const engine = tools.find((f) => f.name === 'semgrep').command
  const sec = secrets({ from, level, whole, withGitleaks, files: target })
  const rules = runRules(engine, whole ? ['.'] : target)
  const dep = dependencies(level)

  const handlers = new Set(surface.entries.map((e) => e.handler).filter(Boolean))
  const open = surface.entries.filter((e) => e.public && !e.checksSession).map((e) => e.handler).filter(Boolean)
  const flagged = new Set([...rules.findings.map((a) => a.file), ...open, ...sec.findings.filter((s) => !s.historyOnly).map((s) => s.file)])
  let forAI
  if (level === 'light') {
    forAI = target.filter((a) => flagged.has(a))
  } else if (whole) {
    const declarations = new Set(surface.entries.map((e) => e.declaredIn))
    if (!surface.stack.length) warnings.push('stack not recognized: read by keyword')
    forAI = target.filter((a) => handlers.has(a) || declarations.has(a) || flagged.has(a) || sensitive([a]).length)
  } else {
    forAI = target
  }
  const batches = inBatches([...new Set(forAI)].sort(), handlers)

  return {
    level,
    scope: whole ? 'whole repository' : `since ${from.slice(0, 7)}`,
    target: { from, to: git('rev-parse', 'HEAD').trim(), files: target.length },
    sha,
    warnings,
    tools: tools.map(({ name, installed, install }) => ({ name, installed, install })),
    secrets: sec.findings,
    gitleaks: sec.gitleaks,
    trufflehog: sec.trufflehog,
    rules: rules.findings,
    rulesStatus: rules.status,
    dependencies: dep,
    surface,
    batches,
    confirm: level === 'deep' || (level === 'medium' && batches.length > BATCHES_WITHOUT_CONFIRM),
    report: `.security/${saoPauloDate()}-${sha}-scan-${level}.md`,
    previousMark: readMarks(root)[level] ?? null,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const argv = process.argv.slice(2)
    if (argv[0] === '--mark') {
      const [, level, sha, report, scope] = argv
      if (!LEVELS.includes(level)) throw new Error(`invalid level: ${level}`)
      console.log(JSON.stringify(mark(git('rev-parse', '--show-toplevel').trim(), level, sha, report, scope), null, 2))
    } else {
      console.log(JSON.stringify(scan(argv), null, 2))
    }
  } catch (error) {
    console.error(`security: ${error.message}`)
    process.exit(2)
  }
}
