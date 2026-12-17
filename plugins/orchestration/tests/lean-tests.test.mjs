import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testsNotice } from '../hooks/session-start.mjs';
import { CHANGES_VITEST, diffBase, worktreeDiff, plan, withoutShell } from '../skills/lean-tests/templates/affected-tests.mjs';
import { withoutShell as withoutShellFromLog } from '../skills/lean-tests/templates/affected-tests-from-log.mjs';
import { slowest, median, reportTimes } from '../skills/lean-tests/templates/slowest.mjs';

function repo({ pkg, claude } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'repo-'));
  mkdirSync(join(root, '.git'));
  mkdirSync(join(root, 'src', 'deep'), { recursive: true });
  if (pkg) writeFileSync(join(root, 'package.json'), JSON.stringify(pkg));
  if (claude) writeFileSync(join(root, 'CLAUDE.md'), claude);
  return root;
}

test("testsNotice asks for the affected-tests command only in a project with tests and a CLAUDE.md that doesn't declare it", () => {
  const without = repo({ pkg: { scripts: { test: 'vitest run' } }, claude: '# Project\\nnpm test runs everything' });
  assert.match(testsNotice(join(without, 'src', 'deep')), /orchestration:lean-tests/);
  assert.equal(testsNotice(repo({ pkg: { scripts: { test: 'vitest run' } }, claude: '- Affected tests: `pnpm test:affected`' })), null);
  assert.equal(testsNotice(repo({ pkg: { scripts: { test: 'echo "Error: no test specified" && exit 1' } } })), null);
  assert.equal(testsNotice(repo({ pkg: { scripts: { build: 'tsc' } } })), null);
  assert.equal(testsNotice(repo()), null);
  assert.equal(testsNotice(mkdtempSync(join(tmpdir(), 'loose-'))), null);
});

test('worktreeDiff joins the diff since the merge-base with the untracked files and splits out the deleted ones', () => {
  const answers = {
    'merge-base': 'abc',
    diff: 'M\tsrc/a.ts\nD\tsrc/old.ts\nA\tdocs/b.md',
    'ls-files': 'src/new.ts',
  };
  const d = worktreeDiff('origin/develop', (args) => answers[args[0]]);
  assert.deepEqual(d, { changed: ['docs/b.md', 'src/a.ts', 'src/new.ts'], deleted: ['src/old.ts'] });
});

test('diffBase prefers the requested ref, then develop, then main', () => {
  assert.equal(diffBase('x'), 'x');
  assert.equal(diffBase(null, (r) => r === 'origin/main'), 'origin/main');
  assert.equal(diffBase(null, () => true), 'origin/develop');
  assert.equal(diffBase(null, () => false), null);
});

test('plan: none, all when vitest changes or code goes away, related with the blind-spot warning', () => {
  assert.equal(plan({ changed: [], deleted: [] }).mode, 'none');
  for (const c of ['package.json', 'apps/web/package.json', 'pnpm-lock.yaml', 'tsconfig.base.json', 'vitest.config.ts', 'scripts/affected-tests.mjs']) {
    assert.ok(CHANGES_VITEST.some((r) => r.test(c)), c);
    assert.equal(plan({ changed: [c], deleted: [] }).mode, 'all', c);
  }
  assert.match(plan({ changed: ['src/a.ts'], deleted: ['src/b.ts'] }).reason, /src\/b\.ts was deleted/);
  assert.equal(plan({ changed: [], deleted: ['src/b.test.ts'] }).mode, 'none');
  assert.deepEqual(plan({ changed: ['docs/x.md', 'src/a.tsx'], deleted: [] }), {
    mode: 'related', reason: '1 code file(s) in the diff', files: ['src/a.tsx'], warnings: ['docs/x.md'],
  });
  assert.equal(plan({ changed: ['docs/x.md'], deleted: [] }).mode, 'none');
});

test('slowest: time per file from the vitest report and the median across runs', () => {
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  const r1 = reportTimes({ testResults: [{ name: '/r/a.test.ts', startTime: 0, endTime: 900 }, { name: '/r/b.test.ts', startTime: 10, endTime: 20 }, { name: 'broken' }] }, '/r');
  assert.deepEqual(r1, { 'a.test.ts': 900, 'b.test.ts': 10 });
  assert.deepEqual(reportTimes({ testResults: [{ name: join('/r', 'src', 'c.test.ts'), startTime: 0, endTime: 5 }] }, '/r'), { 'src/c.test.ts': 5 }, 'with / on Windows too');
  assert.deepEqual(slowest([r1, { 'a.test.ts': 100, 'b.test.ts': 30 }, { 'a.test.ts': 500 }]), [
    { file: 'a.test.ts', median: 500, runs: 3 },
    { file: 'b.test.ts', median: 20, runs: 2 },
  ]);
});

test('withoutShell: on Windows npx becomes the npm npx-cli.js next to node; off Windows and for other commands, unchanged', () => {
  const node = join('/n', 'node.exe');
  const npx = join('/n', 'node_modules', 'npm', 'bin', 'npx-cli.js');
  for (const f of [withoutShell, withoutShellFromLog]) {
    assert.deepEqual(f('npx', ['vitest', 'run'], { platform: 'darwin', node, exists: () => true }), ['npx', ['vitest', 'run']]);
    assert.deepEqual(f('npx', ['vitest', 'run'], { platform: 'win32', node, exists: (c) => c === npx }), [node, [npx, 'vitest', 'run']]);
    assert.deepEqual(f('pnpm', ['vitest'], { platform: 'win32', node, exists: () => true }), ['pnpm', ['vitest']]);
    assert.deepEqual(f('npx', ['vitest'], { platform: 'win32', node, exists: () => false }), ['npx', ['vitest']], 'without the npm next to it, it stays as it came');
  }
});
