import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { main } from '../lib/cli.mjs';
import { areaFromPlan, normalizeArea, touchesArea } from '../lib/area.mjs';

let output;
const run = (...args) => { output = []; return main([...args, '--project', 'p'], (s) => output.push(s)); };
const text = () => output.join('\n');

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-area-'));
});

test('areaFromPlan reads Create, Modify and Test', () => {
  const plan = [
    '**Files:**',
    '- Create: `lib/new.mjs`',
    '- Modify: `lib/cli.mjs` (subcommand)',
    '- Modify: `lib/state.mjs:90-95`',
    '- Modify: `lib/cli.mjs` (again)',
    '- Test: `tests/new.test.mjs`',
    '- Other: `not/in.mjs`',
  ].join('\n');
  assert.deepEqual(areaFromPlan(plan), ['lib/new.mjs', 'lib/cli.mjs', 'lib/state.mjs', 'tests/new.test.mjs']);
});

test('areaFromPlan still reads the Portuguese labels of older plans', () => {
  assert.deepEqual(areaFromPlan('- Criar: `a.mjs`\n- Mudar: `b.mjs`\n- Teste: `c.test.mjs`'), ['a.mjs', 'b.mjs', 'c.test.mjs']);
});

test('normalizeArea strips ./ and spaces and keeps a folder with /', () => {
  assert.deepEqual(normalizeArea([' ./a.ts ', 'src/b/', '']), ['a.ts', 'src/b/']);
  assert.deepEqual(normalizeArea(['src\\vtex-io\\', '.\\a.ts', 'src/vtex-io/']), ['src/vtex-io/', 'a.ts'], 'the Windows \\ becomes /');
});

test('touchesArea matches file and folder', () => {
  assert.equal(touchesArea('src/vtex-io/the-workspace.ts', ['src/vtex-io/']), 'src/vtex-io/');
  assert.equal(touchesArea('src/other.ts', ['src/vtex-io/']), null);
  assert.equal(touchesArea('a.ts', ['a.ts']), 'a.ts');
  assert.equal(touchesArea('a.tsx', ['a.ts']), null);
});

test('questions item area records from --files and prints the current area without an option', async () => {
  await run('item', 'new', 'one item');
  await run('item', 'area', 'F1', '--files', 'a.ts, src/b/');
  assert.match(text(), /^\S+-F1 · area: a\.ts, src\/b\/$/);
  const it = state.read('items', 'p', 'F1');
  assert.deepEqual(it.area.files, ['a.ts', 'src/b/']);
  assert.ok(!Number.isNaN(Date.parse(it.area.at)));
  await run('item', 'area', 'F1');
  assert.match(text(), /area: a\.ts, src\/b\/$/);
});

test('questions item area records from the plan', async () => {
  const cwd = process.cwd();
  const folder = mkdtempSync(join(tmpdir(), 'ichikawa-plan-'));
  mkdirSync(join(folder, 'docs'));
  writeFileSync(join(folder, 'docs', 'p.md'), '- Create: `lib/x.mjs`\n- Test: `tests/x.test.mjs`\n');
  await run('item', 'new', 'another');
  process.chdir(folder);
  try { await run('item', 'area', 'F1', '--from-plan', 'docs/p.md'); } finally { process.chdir(cwd); }
  assert.deepEqual(state.read('items', 'p', 'F1').area.files, ['lib/x.mjs', 'tests/x.test.mjs']);
});
