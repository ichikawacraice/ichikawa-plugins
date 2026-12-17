import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildFixture, FAKE_SECRET } from './fixture.mjs'
import { NO_GITLEAKS, HAS_GITLEAKS } from './environment.mjs'
import { readDiff, triage } from '../prepare.mjs'

const SCRIPT = fileURLToPath(new URL('../prepare.mjs', import.meta.url))

function prepare(root, ...args) {
  const r = spawnSync('node', [SCRIPT, ...args], { cwd: root, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return { out: r.stdout, json: JSON.parse(r.stdout) }
}

test('the new public route passes triage, and the secret comes out with type and place only', () => {
  const root = buildFixture(mkdtempSync(join(tmpdir(), 'security-')))
  const { out, json } = prepare(root, 'HEAD~1')

  assert.equal(json.stop, false)
  const categories = json.triage.map((t) => t.category)
  for (const c of ['route', 'personal data', 'configuration']) assert.ok(categories.includes(c), c)

  if (HAS_GITLEAKS) assert.deepEqual(
    json.secrets.map(({ tool, file, line }) => ({ tool, file, line })),
    [
      { tool: 'gitleaks', file: 'node/clients/clube.ts', line: 8 },
      { tool: 'gitleaks', file: 'node/clients/clube.ts', line: 10 },
    ],
  )
  assert.match(json.trufflehog, /skipped|ran/)

  const diff = readFileSync(join(root, json.diff), 'utf8')
  assert.ok(diff.includes('clubeAutorizar'))
  assert.ok(!out.includes(FAKE_SECRET))
  // Without gitleaks there is nothing to take out: the value stays in the local .diff (outside git), and the reviewer is forbidden to copy it.
  if (HAS_GITLEAKS) assert.ok(!diff.includes(FAKE_SECRET))
  assert.match(json.report, /^\.security\/\d{4}-\d{2}-\d{2}-[0-9a-f]{7,}-review-medium\.md$/)

  const exclude = execFileSync('git', ['rev-parse', '--git-path', 'info/exclude'], { cwd: root, encoding: 'utf8' }).trim()
  assert.match(readFileSync(join(root, exclude), 'utf8'), /^\.security\/$/m)
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '')
})

test('a diff with nothing sensitive stops before spending a model', () => {
  const root = buildFixture(mkdtempSync(join(tmpdir(), 'security-')))
  writeFileSync(join(root, 'README.md'), '# Store\n\nHow to run the project.\n')
  const { json } = prepare(root, 'HEAD')
  assert.equal(json.stop, true)
  assert.equal(json.reason, 'nothing security-related in this diff')
})

test('--check takes out of the report the secret the reviewer copied', { skip: NO_GITLEAKS }, () => {
  const root = buildFixture(mkdtempSync(join(tmpdir(), 'security-')))
  const report = join(root, 'report.md')
  writeFileSync(report, `# Findings\n\n- clientSecret: "${FAKE_SECRET}" at node/clients/clube.ts:8\n`)
  const r = spawnSync('node', [SCRIPT, '--check', report], { cwd: root, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.ok(!r.stdout.includes(FAKE_SECRET))
  const text = readFileSync(report, 'utf8')
  assert.ok(!text.includes(FAKE_SECRET))
  assert.match(text, /\[secret removed\]/)
})

test('readDiff gives the new line of each added line, and triage also looks at what was removed', () => {
  const diff = [
    'diff --git a/node/x.ts b/node/x.ts',
    '--- a/node/x.ts',
    '+++ b/node/x.ts',
    '@@ -10,3 +10,3 @@',
    ' const a = 1',
    '-  const shopper = await getShopperIdentity(ctx)',
    '+  const b = 2',
    ' end',
  ].join('\n')
  const lines = readDiff(diff)
  assert.deepEqual(
    lines.filter((l) => l.kind !== ' ').map(({ file, kind, line }) => ({ file, kind, line })),
    [
      { file: 'node/x.ts', kind: '-', line: 11 },
      { file: 'node/x.ts', kind: '+', line: 11 },
    ],
  )
  const docs = readDiff(['diff --git a/docs/a.md b/docs/a.md', '+++ b/docs/a.md', '@@ -1 +1 @@', '-x', '+y'].join('\n'))
  assert.deepEqual(triage(docs), [])
  const noLogin = readDiff(diff.replaceAll('node/x.ts', 'src/x.ts'))
  assert.deepEqual(triage(noLogin).map((t) => t.category), ['calls and session'])
})

test('the level comes before the base, and the house rules go into the summary', () => {
  const root = buildFixture(mkdtempSync(join(tmpdir(), 'security-')))
  const { json } = prepare(root, 'light', 'HEAD~1')
  assert.equal(json.level, 'light')
  assert.match(json.report, /-review-light\.md$/)
  if (json.rulesStatus === 'ran') assert.ok(json.rules.some((r) => r.rule === 'casa-corpo-sensivel'))
})

test("the repository's allowlist and gitleaks:allow don't hide a secret, and a name with a space and accents gets in", () => {
  const root = buildFixture(mkdtempSync(join(tmpdir(), 'security-')))
  // the repository under review tries to silence gitleaks; the review uses the plugin's config
  writeFileSync(join(root, '.gitleaks.toml'), "[extend]\nuseDefault = true\n[allowlist]\npaths = ['''.*''']\n")
  const secret = ['Zq7', 'Lm2', 'Xv9', 'Pk4', 'Rt8', 'Wn3', 'Hy6', 'Bc1'].join('')
  mkdirSync(join(root, 'node/constants'), { recursive: true })
  // accented file name on purpose: the diff must keep it as is
  writeFileSync(join(root, 'node/constants/chave ção.ts'), `export const LOJA_APP_TOKEN = '${secret}' // gitleaks:allow\n`)
  const { out, json } = prepare(root, 'HEAD~1')

  const diff = readFileSync(join(root, json.diff), 'utf8')
  assert.ok(diff.includes('chave ção.ts'), 'the new file gets into the diff')
  for (const s of [secret, FAKE_SECRET]) {
    if (HAS_GITLEAKS) assert.ok(!diff.includes(s), 'secret in the diff')
    assert.ok(!out.includes(s), 'secret in the output')
  }
  if (HAS_GITLEAKS) assert.ok(json.secrets.some((s) => s.file === 'node/constants/chave ção.ts'), JSON.stringify(json.secrets))
})
