import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  RETENTION_MS, LOG_SETUP, ENV_VARS, classifySubprocess, shellCommands, writeEntry, readsPath, readEntry,
  isCI, readEntries, listsFolder, workerModules, buildEntry, readLog, relativeToRoot,
} from '../skills/lean-tests/templates/read-log.mjs';
import {
  EXPENSIVE_FROM_MS, CHANGES_VITEST, diffBase, matchesGlob, testUniverse, deadGlobs, joinUntracked, parseDiff, reasonForTest, childReads, select,
} from '../skills/lean-tests/templates/affected-tests-from-log.mjs';

const R = '/repo';
const now = Date.parse('2026-11-18T12:00:00Z');
const iso = new Date(now).toISOString();
const entry = (test, { paths = [], folders = [], always = null, blind = null } = {}) => ({
  test, commit: 'c', paths: Object.fromEntries(paths.map((c) => [c, iso])), folders: Object.fromEntries(folders.map((p) => [p, iso])), always, blind,
});

test('paths: relative to the root, outside node_modules and .git; folder/** covers what is below; a shallow listing does not descend', () => {
  assert.equal(relativeToRoot('/repo/src/a.ts', [R]), 'src/a.ts');
  assert.equal(relativeToRoot('/repo', [R]), '');
  assert.equal(relativeToRoot('/other/a.ts', [R]), null);
  assert.equal(relativeToRoot('/private/repo/a.ts', [R, '/private/repo']), 'a.ts');
  assert.equal(relativeToRoot('/repo/node_modules/x/i.js', [R]), null);
  assert.equal(readsPath({ 'docs/**': iso }, 'docs/guide/a.md'), 'docs/**');
  assert.equal(readsPath({ 'docs/a.md': iso }, 'docs/b.md'), null);
  assert.equal(listsFolder({ 'src/routes': iso }, 'src/routes'), 'src/routes');
  assert.equal(listsFolder({ src: iso }, 'src/routes'), null);
  assert.equal(listsFolder({ 'src/**': iso }, 'src/routes'), 'src/**');
});

test('on Windows the git root comes with / and the Node path with \\: both match; the /@fs/C:/ module loses the leading slash', () => {
  assert.deepEqual(workerModules({ moduleCache: new Map([['/@fs/C:/repo/a.ts?v=1', {}], ['file:///C:/repo/b.ts', {}]]) }), ['C:/repo/a.ts', 'C:/repo/b.ts']);
  if (process.platform !== 'win32') return; // the \\ is only a separator on Windows
  assert.equal(relativeToRoot('C:\\repo\\src\\a.ts', ['C:/repo']), 'src/a.ts');
  assert.equal(relativeToRoot('C:/repo/src/a.ts', ['C:\\repo']), 'src/a.ts');
  assert.equal(relativeToRoot('C:\\repo\\', ['C:/repo']), '');
  assert.equal(relativeToRoot('C:\\repo\\node_modules\\x\\i.js', ['C:/repo']), null);
  assert.equal(relativeToRoot('C:\\repo-other\\a.ts', ['C:/repo']), null);
});

test('buildEntry merges with the previous entry, forgets what is past the retention and keeps recent always/blind', () => {
  const old = new Date(now - RETENTION_MS - 1).toISOString();
  const yesterday = new Date(now - 86_400_000).toISOString();
  const e = buildEntry({
    test: 't.test.ts', commit: 'c', paths: ['a.ts'], folders: [], always: false, now,
    previous: { paths: { 'b.ts': yesterday, 'old.ts': old }, folders: { src: yesterday }, always: yesterday, blind: old },
  });
  assert.deepEqual(e.paths, { 'b.ts': yesterday, 'a.ts': iso });
  assert.deepEqual(e.folders, { src: yesterday });
  assert.equal(e.always, yesterday);
  assert.equal(e.blind, null);
  assert.equal(buildEntry({ test: 't', commit: '', paths: [], folders: [], always: false, blind: true, now }).blind, iso);
});

test('writeEntry and readEntries round-trip and skip an unreadable file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'read-log-'));
  const e = entry('src/a.test.ts', { paths: ['src/a.ts'] });
  writeEntry(dir, e);
  writeFileSync(join(dir, 'junk.json'), '{half writ');
  assert.deepEqual(readEntry(dir, 'src/a.test.ts'), e);
  assert.deepEqual(readEntries(dir), [e]);
  assert.deepEqual(readEntries(join(dir, 'missing')), []);
});

test('workerModules reads moduleCache (vitest 2/3) and evaluatedModules (4/5); an unknown version gives null', () => {
  assert.deepEqual(workerModules({ moduleCache: new Map([['/repo/a.ts?v=1', {}], ['file:///repo/b.ts', {}]]) }), ['/repo/a.ts', '/repo/b.ts']);
  assert.deepEqual(workerModules({ evaluatedModules: { fileToModulesMap: new Map([['/repo/c.ts', new Set()]]) } }), ['/repo/c.ts']);
  assert.equal(workerModules({}), null);
  assert.equal(workerModules(undefined), null);
});

test('readLog: off in CI, with the variable or without git; on, it writes the environment the workers inherit', () => {
  const git = (args) => ({ '--show-toplevel': R, '--path-format=absolute': '/repo/.git', HEAD: 'abc' })[args[1]];
  assert.deepEqual(readLog({ CI: 'true' }, { git }), { setupFiles: [] });
  assert.equal(isCI({ CI: 'false' }), false);
  assert.equal(isCI({ CI: '1' }), true);
  assert.deepEqual(readLog({ [ENV_VARS.off]: '1' }, { git }), { setupFiles: [] });
  const error = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(readLog({}, { git: () => null }), { setupFiles: [] });
  } finally {
    console.error = error;
  }
  const env = {};
  assert.deepEqual(readLog(env, { git }), { setupFiles: [LOG_SETUP] });
  assert.deepEqual(env, { [ENV_VARS.root]: R, [ENV_VARS.dir]: join('/repo/.git', 'read-log'), [ENV_VARS.commit]: 'abc' });
});

test('classifySubprocess: what the child gets from the repository and when it runs the repository', () => {
  // Through resolve: on Windows the path the classifier builds gets the drive (`C:\\repo\\docs`); on macOS it stays the same.
  const existing = new Set(['/repo', '/repo/scripts/x.mjs', '/repo/docs', '/repo/src'].map((c) => resolve(c)));
  const folders = ['/repo', '/repo/docs', '/repo/src'].map((c) => resolve(c));
  const env = { roots: [resolve(R)], exists: (a) => existing.has(a), isDir: (a) => folders.includes(a), workerCwd: R };
  assert.deepEqual(classifySubprocess({ program: 'node', args: ['scripts/x.mjs'] }, env), { reads: ['scripts/x.mjs'], folders: [], always: true });
  assert.deepEqual(classifySubprocess({ program: 'git', args: ['ls-files', 'docs'] }, env), { reads: ['docs'], folders: ['docs/**'], always: false });
  assert.deepEqual(classifySubprocess({ program: 'git', args: ['grep', '-n', 'TODO', '--', 'src'] }, env), { reads: ['src', 'src/**'], folders: ['src/**'], always: false });
  assert.equal(classifySubprocess({ program: 'sh', args: ['-c', 'cd src && FOO=1 pnpm test'] }, env).always, true);
  assert.deepEqual(classifySubprocess({ program: 'echo', args: ['hi'] }, env), { reads: [], folders: [], always: false });
  assert.deepEqual(shellCommands(`a "b c";d|e $(f)`), [['a', 'b c'], ['d'], ['e'], ['f']]);
});

test('child-reads and glob: the declaration is read from the comment, a glob matches the whole path and a dead glob is flagged', () => {
  assert.deepEqual(childReads('// child-reads: scripts/**, docs/*.md\n * child-reads: a.json'), ['scripts/**', 'docs/*.md', 'a.json']);
  assert.equal(childReads('nothing'), null);
  assert.deepEqual(childReads('// child-reads: {src,docs}/**, a.json'), ['{src,docs}/**', 'a.json']);
  assert.ok(matchesGlob('docs/x/y.md', '{src,docs}/**'));
  assert.ok(matchesGlob('scripts/a/b.mjs', 'scripts/**'));
  assert.ok(matchesGlob('a.ts', '**/*.ts'));
  assert.ok(!matchesGlob('docs/x/a.md', 'docs/*.md'));
  assert.ok(matchesGlob('src/a.tsx', 'src/*.{ts,tsx}'));
  assert.deepEqual(deadGlobs([['t.test.ts', '// child-reads: scripts/**, gone/*.mjs']], ['scripts/x.mjs']), [{ file: 't.test.ts', glob: 'gone/*.mjs' }]);
});

test('diff: name-status -z becomes a list, T counts as M and untracked files get in as added', () => {
  const d = parseDiff('M\0src/a.ts\0D\0src/b.ts\0T\0c\0');
  assert.deepEqual(d, [{ status: 'M', path: 'src/a.ts' }, { status: 'D', path: 'src/b.ts' }, { status: 'M', path: 'c' }]);
  assert.deepEqual(joinUntracked(d.slice(0, 1), ['src/a.ts', 'new.ts', '']).map((x) => x.status + x.path), ['Anew.ts', 'Msrc/a.ts']);
  for (const c of ['package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'vitest.config.ts', 'vitest.workspace.json', '.env.test', '.nvmrc', 'scripts/read-log.setup.mjs']) {
    assert.ok(CHANGES_VITEST.some((r) => r.test(c)), c);
  }
});

test('selection: each test gets in by its first reason, a test that reads nothing stays out and a diff with no reader is named', () => {
  const entries = [
    entry('src/reads.test.ts', { paths: ['docs/guide.md'] }),
    entry('src/lists.test.ts', { folders: ['src/routes'] }),
    entry('src/none.test.ts', { paths: ['src/other.ts'] }),
    entry('src/blind.test.ts', { blind: iso }),
  ];
  const sel = select({
    diff: [{ status: 'M', path: 'docs/guide.md' }, { status: 'A', path: 'src/routes/new/page.ts' }, { status: 'M', path: 'src/in-diff.test.ts' }, { status: 'M', path: 'read-me.txt' }],
    universe: ['src/reads.test.ts', 'src/lists.test.ts', 'src/none.test.ts', 'src/blind.test.ts', 'src/new.test.ts', 'src/in-diff.test.ts'],
    entries,
    folderExists: (p) => p === 'src/routes' || p === 'src',
    now,
  });
  assert.deepEqual(sel.files, [
    { file: 'src/blind.test.ts', reason: 'blind-log' },
    { file: 'src/in-diff.test.ts', reason: 'in-diff' },
    { file: 'src/lists.test.ts', reason: 'lists:src/routes' },
    { file: 'src/new.test.ts', reason: 'no-log' },
    { file: 'src/reads.test.ts', reason: 'reads:docs/guide.md' },
  ]);
  assert.deepEqual(sel.unread, ['read-me.txt']);
});

test('subprocess: without a declaration it always gets in and is named; with one it gets in only when the diff matches', () => {
  const ctx = { entry: entry('t.test.ts', { always: iso }), inDiff: new Set(), searched: [], now };
  assert.deepEqual(reasonForTest('t.test.ts', { ...ctx, diffPaths: ['src/a.ts'], text: '' }), { reason: 'subprocess', undeclared: true });
  const declared = '// child-reads: scripts/**';
  assert.deepEqual(reasonForTest('t.test.ts', { ...ctx, diffPaths: ['scripts/x.mjs'], text: declared }), { reason: 'subprocess' });
  assert.deepEqual(reasonForTest('t.test.ts', { ...ctx, diffPaths: ['src/a.ts'], text: declared }), { postponed: { reason: 'subprocess', why: 'child' } });
});

test('old subprocess and blind marks stay marked: a postponed test does not drop out of the selection after the retention', () => {
  const old = new Date(now - RETENTION_MS - 86_400_000).toISOString();
  const ctx = { inDiff: new Set(), searched: [], now, diffPaths: ['scripts/lib/util.mjs'], text: '// child-reads: scripts/**' };
  assert.deepEqual(reasonForTest('t.test.ts', { ...ctx, entry: entry('t.test.ts', { always: old }) }), { reason: 'subprocess' });
  assert.deepEqual(reasonForTest('t.test.ts', { ...ctx, entry: entry('t.test.ts', { blind: old }), text: '' }), { reason: 'blind-log' });
});

test('universe: the pattern minus EXCLUDE, plus whoever has a log entry and still exists, minus the deleted; without a trunk the base is null', () => {
  const files = ['src/a.test.ts', 'test/b.ts', 'node_modules/x/c.test.js', 'src/deleted.test.ts', 'src/d.ts'];
  const entries = [entry('test/b.ts'), entry('gone.test.ts')];
  assert.deepEqual(testUniverse({ files, entries, deleted: new Set(['src/deleted.test.ts']) }), ['src/a.test.ts', 'test/b.ts']);
  assert.equal(diffBase(null, () => false), null);
  assert.equal(diffBase(null, (r) => r === 'origin/master'), 'origin/master');
});

test("cuts for the release: an expensive test that doesn't import directly, a barrel read from outside; an unknown alias doesn't cut", () => {
  const ctx = { entry: entry('src/e2e.test.ts', { paths: ['src/a.ts', 'src/b.ts'] }), inDiff: new Set(), searched: [], now, costMs: EXPENSIVE_FROM_MS };
  assert.deepEqual(reasonForTest('src/e2e.test.ts', { ...ctx, diffPaths: ['src/b.ts'], text: "import { a } from './a.js'" }), { postponed: { reason: 'reads:src/b.ts', why: 'expensive' } });
  assert.deepEqual(reasonForTest('src/e2e.test.ts', { ...ctx, diffPaths: ['src/a.ts'], text: "import { a } from './a.js'" }), { reason: 'reads:src/a.ts' });
  assert.deepEqual(reasonForTest('src/e2e.test.ts', { ...ctx, diffPaths: ['src/b.ts'], text: "import { b } from '@/b'" }), { reason: 'reads:src/b.ts' });
  assert.deepEqual(reasonForTest('src/e2e.test.ts', { ...ctx, diffPaths: ['src/b.ts'], text: "import { b } from '@/b'", aliases: { '@/': 'src/' } }), { reason: 'reads:src/b.ts' });
  const barrels = [{ folder: 'packages/shared/src/', owner: 'packages/shared/' }];
  const read = { entry: entry('apps/web/x.test.ts', { paths: ['packages/shared/src/i.ts'] }), inDiff: new Set(), searched: [], now, barrels, diffPaths: ['packages/shared/src/i.ts'] };
  assert.deepEqual(reasonForTest('apps/web/x.test.ts', read), { postponed: { reason: 'reads:packages/shared/src/i.ts', why: 'barrel' } });
  assert.deepEqual(reasonForTest('packages/shared/x.test.ts', { ...read, entry: entry('packages/shared/x.test.ts', { paths: ['packages/shared/src/i.ts'] }) }), { reason: 'reads:packages/shared/src/i.ts' });
});

test('guard: the setup afterAll takes no parameter (in vitest 4 and 5 it becomes a fixture and brings the test file down)', () => {
  const setup = readFileSync(LOG_SETUP, 'utf8');
  assert.match(setup, /afterAll\(\(\) =>/);
  assert.doesNotMatch(setup, /^\s*afterAll\(\([^)]/m);
  assert.doesNotMatch(setup, /console\.(error|log|warn)/);
});
