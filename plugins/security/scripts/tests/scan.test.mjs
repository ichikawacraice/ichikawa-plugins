import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildFixture, FAKE_SECRET } from './fixture.mjs'
import { HAS_GITLEAKS } from './environment.mjs'
import { resolveSince } from '../scan.mjs'

const SCRIPT = fileURLToPath(new URL('../scan.mjs', import.meta.url))
const git = (root, ...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim()
const fixture = () => buildFixture(mkdtempSync(join(tmpdir(), 'security-scan-')))

function scan(root, ...args) {
  // No osv-scanner in the test: it queries the network.
  const r = spawnSync('node', [SCRIPT, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, SECURITY_SKIP_DEPENDENCIES: '1' } })
  assert.equal(r.status, 0, r.stderr)
  return { out: r.stdout, json: JSON.parse(r.stdout) }
}

test('resolveSince: mark per level, date, ref and commits', () => {
  const root = fixture()
  const head = git(root, 'rev-parse', 'HEAD')
  const parent = git(root, 'rev-parse', 'HEAD~1')
  assert.deepEqual(resolveSince(root, 'last', 'medium'), { from: null, warning: 'no previous scan at level medium or higher: scanning everything' })

  spawnSync('node', [SCRIPT, '--mark', 'deep', parent, '.security/x.md', 'whole repository'], { cwd: root })
  assert.equal(resolveSince(root, 'last', 'medium').from, parent)
  spawnSync('node', [SCRIPT, '--mark', 'light', head, '.security/y.md', 'whole repository'], { cwd: root })
  assert.equal(resolveSince(root, 'last', 'medium').from, parent, "light doesn't move medium's mark")
  assert.equal(resolveSince(root, 'last', 'light').from, head)

  assert.equal(resolveSince(root, 'HEAD~1', 'medium').from, parent)
  assert.deepEqual(resolveSince(root, '2000-01-01', 'medium'), { from: null, warning: 'no commit before 2000-01-01: scanning everything' })
  assert.equal(resolveSince(root, '2030-01-01', 'medium').from, head)
})

test('whole repository: secret without its value, map, rules and batches; deep asks for confirmation', () => {
  const root = fixture()
  const { out, json } = scan(root, 'medium')
  assert.equal(json.scope, 'whole repository')
  assert.ok(!out.includes(FAKE_SECRET))
  if (HAS_GITLEAKS) assert.ok(json.secrets.some((s) => s.file === 'node/clients/clube.ts' && s.line === 8 && s.type === 'credencial-em-constante'))
  assert.ok(json.secrets.every((s) => !('Secret' in s) && !('Match' in s)))
  const club = json.surface.entries.find((e) => e.route === '/_v/api/clube/authorize')
  assert.equal(club.checksSession, false)
  const inBatches = json.batches.flatMap((l) => l.files)
  for (const a of ['node/middlewares/clubeAutorizar.ts', 'node/middlewares/parcelas.ts', 'node/clients/clube.ts', 'node/service.json']) assert.ok(inBatches.includes(a), a)
  assert.equal(json.confirm, false)
  assert.match(json.report, /^\.security\/\d{4}-\d{2}-\d{2}-[0-9a-f]{7}-scan-medium\.md$/)
  assert.equal(json.dependencies.status.startsWith('skipped'), true)

  assert.equal(scan(root, 'deep').json.confirm, true)
  assert.equal(git(root, 'status', '--porcelain'), '')
})

test('light only sends the AI what the rules or the map flagged', () => {
  const root = fixture()
  const { json } = scan(root, 'light')
  const inBatches = json.batches.flatMap((l) => l.files)
  assert.ok(inBatches.includes('node/middlewares/clubeAutorizar.ts'))
  assert.ok(!inBatches.includes('node/middlewares/parcelas.ts'), inBatches.join(', '))
})

test("a mark made in a worktree lives in git's common dir: it holds in the main clone and doesn't dirty the tree", () => {
  const root = fixture()
  const wt = join(mkdtempSync(join(tmpdir(), 'security-wt-')), 'wt')
  git(root, 'worktree', 'add', '-q', wt, '-b', 'other')
  const head = git(root, 'rev-parse', 'HEAD')
  const r = spawnSync('node', [SCRIPT, '--mark', 'medium', head, '.security/x.md', 'whole repository'], { cwd: wt, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(git(wt, 'status', '--porcelain'), '')
  assert.ok(existsSync(join(root, '.git/security/last-scan.json')))
  assert.equal(resolveSince(root, 'last', 'medium').from, head)
})

test("range: binaries and big files don't go to the AI", () => {
  const root = fixture()
  writeFileSync(join(root, 'node/middlewares/clubeAutorizar.ts'), '// changed\n', { flag: 'a' })
  writeFileSync(join(root, 'logo.png'), Buffer.alloc(64, 1))
  writeFileSync(join(root, 'node/dump.ts'), `// ${'x'.repeat(400 * 1024)}\n`)
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'binary and dump')
  const inBatches = scan(root, 'medium', '--commits', '1').json.batches.flatMap((l) => l.files)
  assert.ok(inBatches.includes('node/middlewares/clubeAutorizar.ts'))
  assert.ok(!inBatches.includes('logo.png') && !inBatches.includes('node/dump.ts'), inBatches.join(', '))
})

test('range: only the handler changed, and the service.json that declares it comes along', () => {
  const root = fixture()
  writeFileSync(join(root, 'node/middlewares/clubeAutorizar.ts'), '// changed\n', { flag: 'a' })
  git(root, 'commit', '-qam', 'change the handler')
  const { json } = scan(root, 'medium', '--commits', '1')
  assert.match(json.scope, /^since [0-9a-f]{7}/)
  const inBatches = json.batches.flatMap((l) => l.files)
  assert.deepEqual(inBatches.sort(), ['node/index.ts', 'node/middlewares/clubeAutorizar.ts', 'node/service.json'])
  assert.ok(json.surface.entries.length >= 2, 'the map still covers the whole repository')
})
