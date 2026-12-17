#!/usr/bin/env node
// /security:review without anyone asking: runs `claude -p` with the command, once per sha,
// and says whether there was a high finding. Never blocks anything on its own.
//
//   node standalone.mjs --claude-hook        the plugin's PreToolUse (Claude Code's JSON on stdin)
//   node standalone.mjs --enable | --disable installs or removes the current repository's pre-push
//   node standalone.mjs                      git's pre-push (copied to .git/security/pre-push.mjs)
//
// Node modules only: --enable copies this file into .git, without the rest of the plugin,
// because the plugin folder changes on every update.
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MARKER = 'security:pre-push'
// The pre-push the plugin installed when it was called `seguranca`: still ours, so enable replaces it and disable removes it.
const LEGACY_MARKER = 'seguranca:pre-push'
const HIGH = /fix before (merge|the next deploy)/i
const TRIGGER = /\bgh\s+pr\s+create\b|\bgit\s+(?:-C\s+\S+\s+)?push\b/

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
}

function pathInGit(root, rel) {
  const p = git(root, 'rev-parse', '--git-path', rel)
  return p.startsWith('/') || /^[A-Za-z]:/.test(p) ? p : join(root, p)
}

// What holds for every worktree of the repository (git's hooks/ is shared).
function commonPath(root, rel) {
  return join(git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), rel)
}

// Where the plugin lives: right here, or what --enable recorded (the pre-push copy lives in .git).
// shortcut: if the plugin updated after --enable, takes the newest sibling version in the cache folder; recheck if Claude Code changes the layout.
function pluginRoot(root) {
  const here = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')
  if (existsSync(join(here, 'scripts', 'prepare.mjs'))) return here
  const recorded = commonPath(root, 'security/plugin-root')
  if (!existsSync(recorded)) return null
  const recordedRoot = readFileSync(recorded, 'utf8').trim()
  if (existsSync(join(recordedRoot, 'scripts', 'prepare.mjs'))) return recordedRoot
  const parent = dirname(recordedRoot)
  const siblings = existsSync(parent) ? readdirSync(parent).map((n) => join(parent, n)).filter((d) => existsSync(join(d, 'scripts', 'prepare.mjs'))) : []
  return siblings.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null
}

function hasGitleaks() {
  return spawnSync('gitleaks', ['version'], { stdio: 'ignore' }).error?.code !== 'ENOENT'
}

// The ways to write prepare.mjs's path. On Windows ${CLAUDE_PLUGIN_ROOT} comes with \ and the command appends
// /scripts/prepare.mjs, so the rule accepts \, / and the mix of both.
// On macOS and Linux the three are the same text, and the Set leaves one.
function preparePaths(plugin) {
  const withSystemSlash = join(plugin, 'scripts', 'prepare.mjs')
  return [...new Set([withSystemSlash, `${plugin}/scripts/prepare.mjs`, withSystemSlash.replaceAll('\\', '/')])]
}

// Without a shell: on Windows the shell opens a .mjs through the file association (hangs until the timeout) and joins
// the arguments without escaping, which breaks Bash(node "…":*). The claude from the Windows installer is an .exe and
// runs directly; a SECURITY_CLAUDE ending in .mjs or .js runs through node.
function runClaude(root, base) {
  const bin = process.env.SECURITY_CLAUDE || 'claude'
  const plugin = pluginRoot(root)
  if (!plugin) return { error: "couldn't find the plugin folder; run /security:enable-in-repo again" }
  // Only the plugin's script runs without asking: the session reads third-party code, and `node -e` would be allowed by Bash(node:*).
  const allowed = preparePaths(plugin).flatMap((p) => [`Bash(node "${p}":*)`, `Bash(node ${p}:*)`])
  const args = ['-p', '--allowedTools', ...allowed, 'Write', 'Read', 'Agent', 'Grep', 'Glob']
  const isScript = /\.[cm]?js$/i.test(bin)
  const r = spawnSync(isScript ? process.execPath : bin, isScript ? [bin, ...args] : args, {
    cwd: root,
    input: `/security:review light --no-install ${base || ''}`.trim(),
    encoding: 'utf8',
    timeout: 10 * 60 * 1000,
    maxBuffer: 64 * 1024 * 1024,
  })
  if (r.error) return { error: r.error.code === 'ENOENT' ? 'claude not found in PATH' : r.error.message }
  if (r.status !== 0) return { error: `claude -p exited with ${r.status}` }
  return {}
}

export function reviewStandalone(cwd, base) {
  let root
  try {
    root = git(cwd, 'rev-parse', '--show-toplevel')
  } catch {
    return null // outside a git repository
  }
  const sha = git(root, 'rev-parse', 'HEAD')
  const folder = pathInGit(root, 'security')
  const cache = join(folder, `reviewed-${sha}.json`)
  if (existsSync(cache)) return { ...JSON.parse(readFileSync(cache, 'utf8')), repeated: true }

  mkdirSync(folder, { recursive: true })
  // Same as prepare.mjs (this file imports nothing from the plugin): .security/ stays out of git.
  const exclude = pathInGit(root, 'info/exclude')
  const current = existsSync(exclude) ? readFileSync(exclude, 'utf8') : ''
  if (!/^\.security\/$/m.test(current)) {
    mkdirSync(join(exclude, '..'), { recursive: true })
    writeFileSync(exclude, `${current}${current && !current.endsWith('\n') ? '\n' : ''}.security/\n`)
  }
  const warnings = []
  const warned = join(folder, 'warned-gitleaks')
  if (!hasGitleaks() && !existsSync(warned)) {
    warnings.push('gitleaks not installed: the review goes on with the reviewer only. Install it with `brew install gitleaks` (Windows: `winget install --id Gitleaks.Gitleaks -e`).')
    writeFileSync(warned, '')
  }

  const start = Date.now()
  const r = runClaude(root, base)
  if (r.error) return { sha, error: r.error, warnings } // no cache: try again on the next push

  // prepare.mjs writes .security/state.json on every run; without it, the review didn't happen.
  const stateFile = join(root, '.security', 'state.json')
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null
  if (!state || state.at < start || state.fullSha !== sha) return { sha, error: "the review didn't reach the prepare step", warnings }
  if (state.error) return { sha, error: state.error, warnings }
  let result
  if (state.stop && !state.secrets?.length) {
    result = { sha, high: false, report: null }
  } else {
    const report = join(root, state.report)
    if (!existsSync(report)) return { sha, error: "the review didn't write the report", warnings }
    result = { sha, high: HIGH.test(readFileSync(report, 'utf8')), report: state.report }
  }
  writeFileSync(cache, JSON.stringify(result))
  return { ...result, warnings }
}

function sentence(r) {
  if (r.error) return `security: the review didn't run (${r.error}).`
  const where = r.report ? ` Report: ${r.report}.` : ' Nothing security-related in this diff.'
  return r.high
    ? `⚠️ security: high-severity finding or secret in this push.${where} Fix it before merge, or say in the PR why not.`
    : `security: no high finding.${where}`
}

function claudeHook() {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
  const command = input.tool_input?.command || ''
  if (!TRIGGER.test(command)) return
  const r = reviewStandalone(input.cwd || process.cwd())
  if (!r || r.repeated) return
  const text = [...r.warnings, sentence(r)].join('\n')
  // No permissionDecision: the command goes on either way.
  const out = { systemMessage: text }
  if (r.high) out.hookSpecificOutput = { hookEventName: 'PreToolUse', additionalContext: `${text} Tell the developer before going on.` }
  console.log(JSON.stringify(out))
}

function askInTerminal(question) {
  if (!process.stderr.isTTY) return null // output piped: a push from inside an agent or a GUI
  try {
    const tty = openSync(process.platform === 'win32' ? 'CONIN$' : '/dev/tty', 'r')
    process.stderr.write(question)
    const buf = Buffer.alloc(64)
    const n = readSync(tty, buf, 0, 64, null)
    return buf.toString('utf8', 0, n).trim()
  } catch {
    return null // no terminal (a push from inside an agent, from a GUI): doesn't ask
  }
}

function prePush() {
  const r = reviewStandalone(process.cwd())
  if (!r) return 0
  for (const a of r.warnings || []) console.error(a)
  console.error(sentence(r))
  if (!r.high) return 0
  const answer = askInTerminal('Push anyway? [y/N] ')
  if (answer === null) return 0
  return /^y/i.test(answer) ? 0 : 1
}

// The hook is sh (Git for Windows runs it too) and only calls Node with the copy inside .git.
// Without node or without the copy, it exits 0: the hook never blocks the push for lack of it.
const HOOK = `#!/bin/sh
# ${MARKER}: installed by /security:enable-in-repo; remove with /security:disable-in-repo
f="$(git rev-parse --path-format=absolute --git-common-dir)/security/pre-push.mjs"
if [ ! -f "$f" ] || ! command -v node >/dev/null 2>&1; then exit 0; fi
exec node "$f" "$@"
`

function paths() {
  const root = git(process.cwd(), 'rev-parse', '--show-toplevel')
  return {
    root,
    hook: pathInGit(root, 'hooks/pre-push'),
    copy: commonPath(root, 'security/pre-push.mjs'),
    plugin: commonPath(root, 'security/plugin-root'),
    legacy: [commonPath(root, 'seguranca/pre-push.mjs'), commonPath(root, 'seguranca/plugin-root')],
  }
}

const ours = (hook) => {
  const text = readFileSync(hook, 'utf8')
  return text.includes(MARKER) || text.includes(LEGACY_MARKER)
}

function enable() {
  const { root, hook, copy, plugin, legacy } = paths()
  if (existsSync(hook) && !ours(hook)) {
    throw new Error(`there is already a pre-push that isn't from this plugin (${hook}); left it alone`)
  }
  mkdirSync(join(hook, '..'), { recursive: true })
  mkdirSync(join(copy, '..'), { recursive: true })
  copyFileSync(fileURLToPath(import.meta.url), copy)
  writeFileSync(plugin, pluginRoot(root))
  writeFileSync(hook, HOOK)
  chmodSync(hook, 0o755)
  for (const f of legacy) rmSync(f, { force: true })
  return `enabled: ${hook}. Each git push reviews the sha once; git push --no-verify skips it.`
}

function disable() {
  const { hook, copy, plugin, legacy } = paths()
  if (!existsSync(hook)) return 'was already disabled'
  if (!ours(hook)) throw new Error(`the pre-push at ${hook} isn't from this plugin; left it alone`)
  rmSync(hook)
  for (const f of [copy, plugin, ...legacy]) rmSync(f, { force: true })
  return `disabled: ${hook} removed`
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const action = process.argv[2]
  try {
    if (action === '--claude-hook') claudeHook()
    else if (action === '--enable') console.log(enable())
    else if (action === '--disable') console.log(disable())
    else process.exitCode = prePush() // git calls it with <remote> <url>
  } catch (error) {
    console.error(`security: ${error.message}`)
    // In Claude's hook and in the pre-push, an error never blocks the command.
    process.exitCode = action === '--enable' || action === '--disable' ? 2 : 0
  }
}
