import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildFixture } from './fixture.mjs'

const SCRIPT = fileURLToPath(new URL('../standalone.mjs', import.meta.url))
const PREPARE = fileURLToPath(new URL('../prepare.mjs', import.meta.url))

// A fake `claude -p`: counts the calls and writes the report the command would write.
function fakeClaude(dir) {
  const bin = join(dir, 'fake-claude.mjs')
  writeFileSync(bin, `#!/usr/bin/env node
import { appendFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
appendFileSync(process.env.FAKE_COUNTER, 'x')
writeFileSync(process.env.FAKE_ARGS, JSON.stringify(process.argv.slice(2)))
const r = spawnSync('node', [${JSON.stringify(PREPARE)}, 'light', 'HEAD~1'], { encoding: 'utf8' })
if (r.status === 0) {
  const json = JSON.parse(r.stdout)
  if (!json.stop) writeFileSync(json.report, '**Verdict:** ' + process.env.FAKE_VERDICT + '\\n')
}
`)
  chmodSync(bin, 0o755)
  return bin
}

function environment(verdict = 'fix before merge') {
  const dir = mkdtempSync(join(tmpdir(), 'security-standalone-'))
  const root = buildFixture(join(dir, 'repo'))
  const counter = join(dir, 'counter')
  writeFileSync(counter, '')
  const env = { ...process.env, SECURITY_CLAUDE: fakeClaude(dir), FAKE_COUNTER: counter, FAKE_VERDICT: verdict, FAKE_ARGS: join(dir, 'args.json') }
  return { dir, root, env, calls: () => readFileSync(counter, 'utf8').length, args: () => JSON.parse(readFileSync(env.FAKE_ARGS, 'utf8')) }
}

function hook(root, env, command) {
  const r = spawnSync('node', [SCRIPT, '--claude-hook'], {
    cwd: root,
    env,
    encoding: 'utf8',
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: root }),
  })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim() ? JSON.parse(r.stdout) : null
}

function withRemote(root) {
  const remote = mkdtempSync(join(tmpdir(), 'security-remote-'))
  execFileSync('git', ['init', '-q', '--bare', remote])
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: root })
}

test("Claude hook: git push reviews, warns about the high finding without blocking, and doesn't repeat on the same sha", () => {
  const { root, env, calls, args } = environment()
  assert.equal(hook(root, env, 'ls -la'), null)
  assert.equal(calls(), 0)

  const out = hook(root, env, 'git push -u origin my-branch')
  assert.equal(calls(), 1)
  // the session nobody watches only runs the plugin's script, never any `node`
  assert.ok(args().includes(`Bash(node "${PREPARE}":*)`), args().join(' '))
  assert.ok(!args().includes('Bash(node:*)'))
  assert.match(out.systemMessage, /high-severity/)
  assert.match(out.systemMessage, /\.security\/\d{4}-\d{2}-\d{2}-[0-9a-f]{7}-review-light\.md/)
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse')
  assert.equal(out.hookSpecificOutput.permissionDecision, undefined)

  assert.equal(hook(root, env, 'gh pr create -B main -t x'), null)
  assert.equal(calls(), 1)
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '')
})

test('Claude hook: with no high finding it only informs', () => {
  const { root, env } = environment('good to go')
  const out = hook(root, env, 'cd x && gh pr create --fill')
  assert.match(out.systemMessage, /no high finding/)
  assert.equal(out.hookSpecificOutput, undefined)
})

test("Claude hook: a missing claude doesn't block and tries again on the next push", () => {
  const { root, env } = environment()
  env.SECURITY_CLAUDE = join(root, 'does-not-exist')
  assert.match(hook(root, env, 'git push').systemMessage, /didn't run/)
  assert.match(hook(root, env, 'git push').systemMessage, /didn't run/)
})

test("Claude hook: a review that doesn't reach the prepare step isn't cached as \"no finding\"", () => {
  const { root, env, calls } = environment()
  const idle = join(root, '..', 'claude-that-does-nothing.mjs')
  writeFileSync(idle, "#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs'\nappendFileSync(process.env.FAKE_COUNTER, 'x')\n")
  chmodSync(idle, 0o755)
  env.SECURITY_CLAUDE = idle
  assert.match(hook(root, env, 'git push').systemMessage, /didn't reach the prepare step/)
  assert.match(hook(root, env, 'git push').systemMessage, /didn't reach the prepare step/)
  assert.equal(calls(), 2)
})

test('enable installs the pre-push, git push runs it without a terminal and --no-verify skips it; disable removes it', () => {
  const { root, env, calls } = environment()
  withRemote(root)

  const enable = spawnSync('node', [SCRIPT, '--enable'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(enable.status, 0, enable.stderr)
  const prePush = join(root, '.git/hooks/pre-push')
  assert.match(readFileSync(prePush, 'utf8'), /security:pre-push/)

  const noVerify = spawnSync('git', ['push', '-q', '--no-verify', 'origin', 'HEAD:refs/heads/a'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(noVerify.status, 0, noVerify.stderr)
  assert.equal(calls(), 0)

  // stdin closed and no usable /dev/tty in a test: warns and goes on.
  const push = spawnSync('git', ['push', '-q', 'origin', 'HEAD:refs/heads/b'], { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  assert.equal(push.status, 0, push.stderr)
  assert.equal(calls(), 1)
  assert.match(push.stderr, /high-severity/)

  const disable = spawnSync('node', [SCRIPT, '--disable'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(disable.status, 0, disable.stderr)
  assert.ok(!existsSync(prePush))
})

test("enable doesn't touch a pre-push from somewhere else", () => {
  const { root, env } = environment()
  mkdirSync(join(root, '.git/hooks'), { recursive: true })
  writeFileSync(join(root, '.git/hooks/pre-push'), '#!/bin/sh\necho mine\n')
  const r = spawnSync('node', [SCRIPT, '--enable'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /isn't from this plugin/)
  assert.equal(readFileSync(join(root, '.git/hooks/pre-push'), 'utf8'), '#!/bin/sh\necho mine\n')
})

test('the pre-push installed under the old name `seguranca` is still ours: enable replaces it, disable removes it and its copy', () => {
  const { root, env } = environment()
  const legacy = join(root, '.git/seguranca')
  mkdirSync(join(root, '.git/hooks'), { recursive: true })
  mkdirSync(legacy, { recursive: true })
  const prePush = join(root, '.git/hooks/pre-push')
  writeFileSync(prePush, '#!/bin/sh\n# seguranca:pre-push: old\n')
  writeFileSync(join(legacy, 'pre-push.mjs'), '')
  writeFileSync(join(legacy, 'plugin-root'), '/old')

  const enable = spawnSync('node', [SCRIPT, '--enable'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(enable.status, 0, enable.stderr)
  assert.match(readFileSync(prePush, 'utf8'), /# security:pre-push/)
  assert.ok(!existsSync(join(legacy, 'pre-push.mjs')) && !existsSync(join(legacy, 'plugin-root')))

  writeFileSync(prePush, '#!/bin/sh\n# seguranca:pre-push: old\n')
  writeFileSync(join(legacy, 'pre-push.mjs'), '')
  const disable = spawnSync('node', [SCRIPT, '--disable'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(disable.status, 0, disable.stderr)
  assert.ok(!existsSync(prePush))
  assert.ok(!existsSync(join(legacy, 'pre-push.mjs')))
  assert.ok(!existsSync(join(root, '.git/security/pre-push.mjs')))
})

test('prepare without gitleaks goes on with triage and says it skipped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'security-path-'))
  const root = buildFixture(join(dir, 'repo'))
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  for (const cmd of ['git', 'node']) symlinkSync(execFileSync('which', [cmd], { encoding: 'utf8' }).trim(), join(bin, cmd))
  const r = spawnSync(join(bin, 'node'), [PREPARE, 'HEAD~1'], { cwd: root, encoding: 'utf8', env: { ...process.env, PATH: bin } })
  assert.equal(r.status, 0, r.stderr)
  const json = JSON.parse(r.stdout)
  assert.equal(json.stop, false)
  assert.match(json.gitleaks, /^skipped/)
  assert.deepEqual(json.secrets, [])
})

test("a pre-push enabled in a worktree holds in the main clone, with the plugin's script recorded", () => {
  const { dir, root, env, calls, args } = environment()
  withRemote(root)
  const wt = join(dir, 'wt')
  execFileSync('git', ['worktree', 'add', '-q', wt, '-b', 'other'], { cwd: root })

  const enable = spawnSync('node', [SCRIPT, '--enable'], { cwd: wt, env, encoding: 'utf8' })
  assert.equal(enable.status, 0, enable.stderr)
  const push = spawnSync('git', ['push', '-q', 'origin', 'HEAD:refs/heads/c'], { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  assert.equal(push.status, 0, push.stderr)
  assert.equal(calls(), 1)
  assert.ok(args().includes(`Bash(node "${PREPARE}":*)`), args().join(' '))

  // without the copy (deleted by hand), the hook exits 0 and the push goes on
  execFileSync('git', ['worktree', 'remove', '--force', wt], { cwd: root })
  spawnSync('rm', ['-f', join(root, '.git/security/pre-push.mjs')])
  const noCopy = spawnSync('git', ['push', '-q', 'origin', 'HEAD:refs/heads/d'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(noCopy.status, 0, noCopy.stderr)
})
