import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { decide, relativeToRepo } from '../hooks/others-area.mjs';

const MINE = 'local_11111111-1111-1111-1111-111111111111';
const OTHER = 'local_22222222-2222-2222-2222-222222222222';
let home;
let previous;

beforeEach(() => {
  previous = process.env.ICHIKAWA_HOME;
  home = mkdtempSync(join(tmpdir(), 'others-area-'));
  process.env.ICHIKAWA_HOME = home;
});
afterEach(() => {
  if (previous === undefined) delete process.env.ICHIKAWA_HOME; else process.env.ICHIKAWA_HOME = previous;
  rmSync(home, { recursive: true, force: true });
});

const PROJECT = 'test-project';
const createItem = (fields) => state.create('items', PROJECT, { title: 'Login', stage: 'execution', ...fields });
const edit = (relative, extra = {}) => ({ tool_name: 'Edit', cwd: join('/tmp', PROJECT), tool_input: { file_path: join('/tmp', PROJECT, relative) }, ...extra });
// Injects the relative path so it doesn't depend on git; the project name comes from the cwd.
const run = (relative, session = MINE) => decide(edit(relative), session, relative);
const withArea = (files, fields = {}) => createItem({ session: OTHER, area: { files, at: new Date().toISOString() }, ...fields });

test("warns when the file is in another live item's area", () => {
  const item = withArea(['src/a.ts']);
  const reason = run('src/a.ts');
  assert.match(reason, new RegExp(`${state.label(PROJECT, item.id)} · Login \\(src/a\\.ts\\), in execution`));
  assert.match(reason, /questions item show/);
  assert.match(reason, /say so in the delivery/);
});

test('no warning on its own item, a delivered item, without a current session or outside the area', () => {
  withArea(['src/a.ts'], { session: MINE });
  assert.equal(run('src/a.ts'), null);
  withArea(['src/b.ts'], { delivery: { pr: 1 } });
  assert.equal(run('src/b.ts'), null);
  withArea(['src/c.ts'], { stage: 'done' });
  assert.equal(run('src/c.ts'), null);
  withArea(['src/d.ts']);
  assert.equal(run('src/d.ts', null), null);
  assert.equal(run('src/other.ts'), null);
  assert.equal(decide({ tool_name: 'Edit', cwd: join('/tmp', PROJECT), tool_input: {} }, MINE, null), null);
});

test('warns once per file in the same session', () => {
  withArea(['src/a.ts', 'src/b.ts']);
  assert.ok(run('src/a.ts'));
  assert.equal(run('src/a.ts'), null);
  assert.ok(run('src/b.ts'));
  assert.ok(run('src/a.ts', OTHER.replace('2222', '3333')));
});

test('an area folder matches a file inside it, in a different worktree', () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'wt-')));
  try {
    const repos = ['one', 'two'].map((name) => {
      const r = join(base, name);
      mkdirSync(join(r, 'src/vtex-io'), { recursive: true });
      execFileSync('git', ['init', '-q', r]);
      writeFileSync(join(r, 'src/vtex-io/x.ts'), '');
      return r;
    });
    for (const r of repos) {
      assert.equal(relativeToRepo(join(r, 'src/vtex-io/x.ts'), r), 'src/vtex-io/x.ts');
    }
    assert.equal(relativeToRepo(join(base, 'outside.ts'), base), null);
    for (const r of repos) {
      const project = state.projectName(r);
      state.create('items', project, { title: 'Store', stage: 'execution', session: OTHER, area: { files: ['src/vtex-io/'], at: new Date().toISOString() } });
      const input = { tool_name: 'Write', cwd: r, tool_input: { file_path: join(r, 'src/vtex-io/x.ts') } };
      // without injecting the relative path: the hook computes it through git
      assert.match(decide(input, `local_${String(repos.indexOf(r)).repeat(36)}`), /\(src\/vtex-io\/\)/);
    }
  } finally { rmSync(base, { recursive: true, force: true }); }
});
