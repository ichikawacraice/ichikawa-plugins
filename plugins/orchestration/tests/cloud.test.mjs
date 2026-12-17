// A cloud owner's delivery travels in the PR body and the Mac's watcher imports it (ICH-F70).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { main } from '../lib/cli.mjs';
import { deliveryBlock, bodyWithBlock, importFromCloud, readBlocks } from '../lib/cloud.mjs';

const PROJECT = 'ichikawa-plugins';
const FIVE_MIN = 5 * 60 * 1000;
const ORIGINAL_PATH = process.env.PATH;
const ORIGINAL_NODE_OPTIONS = process.env.NODE_OPTIONS;
const ON_WINDOWS = process.platform === 'win32';
let output;
let ghState;
const run = (...args) => { output = []; return main(args, (s) => output.push(s)); };

let ghExeFolder;

/**
 * On Windows `execFileSync('gh')` without a shell only runs `gh.exe` (a script with a shebang and a `.cmd` don't): the
 * fake gh there is node itself named `gh.exe` (a link, or a copy), which runs the script through NODE_OPTIONS' `--require`
 * before looking at the arguments. The `pr` arrives as the main script's path: it goes back to being the first argument.
 */
function fakeGhOnWindows(folder, body) {
  if (!ghExeFolder) {
    ghExeFolder = mkdtempSync(join(tmpdir(), 'gh-exe-'));
    try { linkSync(process.execPath, join(ghExeFolder, 'gh.exe')); } catch { copyFileSync(process.execPath, join(ghExeFolder, 'gh.exe')); }
  }
  const script = join(folder, 'gh.cjs');
  writeFileSync(script, `if (require('node:path').basename(process.execPath).toLowerCase() === 'gh.exe') {
process.argv.splice(1, 1, 'gh', require('node:path').basename(process.argv[1]));
${body}
process.exit(0);
}
`);
  process.env.NODE_OPTIONS = `--require "${script.replace(/\\/g, '/')}"`;
  process.env.PATH = `${ghExeFolder};${ORIGINAL_PATH}`;
}

/** A fake `gh` on the PATH: `pr view/edit/list` over the PRs in a JSON, recording each call. */
function installFakeGh(prs, { fail = false } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'fake-gh-'));
  ghState = join(folder, 'state.json');
  writeFileSync(ghState, JSON.stringify({ prs, calls: [] }));
  const body = `const fs = require('node:fs');
const file = ${JSON.stringify(ghState)};
const s = JSON.parse(fs.readFileSync(file, 'utf8'));
const a = process.argv.slice(2);
s.calls.push(a);
fs.writeFileSync(file, JSON.stringify(s));
if (${fail}) { process.stderr.write('gh: not logged in'); process.exit(1); }
const opt = (n) => a[a.indexOf(n) + 1];
if (a[0] === 'pr' && a[1] === 'view') { process.stdout.write(JSON.stringify({ body: s.prs[a[2]].body })); }
else if (a[0] === 'pr' && a[1] === 'edit') { s.prs[a[2]].body = opt('--body'); fs.writeFileSync(file, JSON.stringify(s)); }
else if (a[0] === 'pr' && a[1] === 'list') { process.stdout.write(JSON.stringify(Object.entries(s.prs).map(([n, p]) => ({ number: Number(n), body: p.body })))); }
else process.exit(2);`;
  if (ON_WINDOWS) return fakeGhOnWindows(folder, body);
  writeFileSync(join(folder, 'gh'), `#!/usr/bin/env node
${body}
`);
  chmodSync(join(folder, 'gh'), 0o755);
  process.env.PATH = `${folder}:${ORIGINAL_PATH}`;
}
const readGh = () => JSON.parse(readFileSync(ghState, 'utf8'));

const DELIVERY = { outcome: 'delivered', result: 'the delivery reaches the Mac --> without breaking', measured: 'gate', notMeasured: null, next: [], at: '2026-12-06T22:00:00.000Z' };

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  delete process.env.CLAUDE_CODE_REMOTE;
});
afterEach(() => {
  process.env.PATH = ORIGINAL_PATH;
  if (ORIGINAL_NODE_OPTIONS === undefined) delete process.env.NODE_OPTIONS;
  else process.env.NODE_OPTIONS = ORIGINAL_NODE_OPTIONS;
  delete process.env.CLAUDE_CODE_REMOTE;
});

test('the block round-trips even with --> in the result, and delivering again replaces the same item\'s block', () => {
  const block = deliveryBlock({ item: 'F9', prefix: 'ICH', pr: 5, delivery: DELIVERY });
  assert.doesNotMatch(block.slice(4, -3), /-->/);
  const body = bodyWithBlock('## Summary\ntext', block, 'F9');
  assert.deepEqual(readBlocks(body), [{ item: 'F9', prefix: 'ICH', pr: 5, delivery: DELIVERY }]);
  const other = deliveryBlock({ item: 'F9', prefix: 'ICH', pr: 5, delivery: { ...DELIVERY, outcome: 'partial' } });
  const replaced = bodyWithBlock(body, other, 'F9');
  assert.equal(readBlocks(replaced).length, 1);
  assert.equal(readBlocks(replaced)[0].delivery.outcome, 'partial');
  assert.match(replaced, /^## Summary\ntext/);
  assert.equal(readBlocks(bodyWithBlock(null, block, 'F9')).length, 1);
});

test('malformed blocks in the body are ignored', () => {
  const body = '<!-- kit-delivery\n{not json\n-->\n<!-- kit-delivery\n{"version":2,"item":"F1","delivery":{"outcome":"maybe","result":"x"}}\n-->';
  assert.deepEqual(readBlocks(body), []);
});

test('in the cloud, delivering without the local item puts the block in the PR body', async () => {
  process.env.CLAUDE_CODE_REMOTE = 'true';
  installFakeGh({ 5: { body: 'PR body' } });
  await run('item', 'deliver', 'ICH-F9', '--project', PROJECT, '--outcome', 'delivered', '--result', 'ready', '--pr', '5');
  const [b] = readBlocks(readGh().prs[5].body);
  assert.equal(b.item, 'F9');
  assert.equal(b.prefix, 'ICH');
  assert.equal(b.pr, 5);
  assert.equal(b.delivery.result, 'ready');
  assert.match(readGh().prs[5].body, /^PR body/);
  assert.match(output.join('\n'), /PR #5/);
});

test('in the cloud, delivering without --pr refuses and says the delivery travels in the PR', async () => {
  process.env.CLAUDE_CODE_REMOTE = 'true';
  await assert.rejects(run('item', 'deliver', 'ICH-F9', '--project', PROJECT, '--outcome', 'stopped', '--result', 'no access'), /--pr/);
});

test('in the cloud, a failing gh returns the block in the message for the owner to paste on the PR', async () => {
  process.env.CLAUDE_CODE_REMOTE = 'true';
  installFakeGh({ 5: { body: '' } }, { fail: true });
  await assert.rejects(run('item', 'deliver', 'ICH-F9', '--project', PROJECT, '--outcome', 'delivered', '--result', 'ready', '--pr', '5'), /kit-delivery/);
});

test("outside the cloud, delivering doesn't touch the PR", async () => {
  installFakeGh({ 5: { body: '' } });
  state.create('items', PROJECT, { title: 't', stage: 'execution' });
  await run('item', 'deliver', 'F1', '--project', PROJECT, '--outcome', 'delivered', '--result', 'ok', '--pr', '5');
  assert.deepEqual(readGh().calls, []);
});

function openItemWithCloudPr(delivery = DELIVERY, prefix = 'ICH') {
  const it = state.create('items', PROJECT, { title: 'cloud', stage: 'planning', history: [] });
  const repo = mkdtempSync(join(tmpdir(), 'repo-'));
  state.saveFolder(PROJECT, repo);
  installFakeGh({ 104: { body: bodyWithBlock('cloud PR', deliveryBlock({ item: it.id, prefix, pr: 104, delivery }), it.id) } });
  return it;
}

test("the Mac's watcher records the block's delivery on the item and the second round doesn't duplicate", async () => {
  const it = openItemWithCloudPr();
  await run('watch');
  const saved = state.read('items', PROJECT, it.id);
  assert.equal(saved.stage, 'done');
  assert.equal(saved.pr, 104);
  assert.equal(saved.delivery.outcome, 'delivered');
  assert.equal(saved.delivery.result, DELIVERY.result);
  assert.equal(saved.delivery.origin, 'cloud');
  assert.equal(saved.delivery.cloudAt, DELIVERY.at);
  const later = Date.now() + FIVE_MIN + 1000;
  assert.deepEqual(importFromCloud(state.records(), { now: later }), []);
  assert.deepEqual(state.read('items', PROJECT, it.id).delivery, saved.delivery);
});

test("within 5 min the import doesn't call gh again", () => {
  openItemWithCloudPr({ ...DELIVERY }, 'XYZ');
  const now = Date.now();
  importFromCloud(state.records(), { now });
  importFromCloud(state.records(), { now: now + 60_000 });
  assert.equal(readGh().calls.length, 1);
});

test("a block from another prefix doesn't go into the item", () => {
  const it = openItemWithCloudPr(DELIVERY, 'XYZ');
  assert.deepEqual(importFromCloud(state.records()), []);
  assert.equal(state.read('items', PROJECT, it.id).delivery, undefined);
});

test("without gh on the PATH the import doesn't bring the watcher down", () => {
  openItemWithCloudPr();
  const empty = mkdtempSync(join(tmpdir(), 'no-gh-'));
  mkdirSync(empty, { recursive: true });
  process.env.PATH = empty;
  assert.deepEqual(importFromCloud(state.records()), []);
});

test('questions run in the repository records the project folder in folders.json', async () => {
  await run('item', 'list');
  const folders = state.readJson(join(state.root(), 'folders.json'));
  assert.equal(folders[state.projectName()], state.repoRoot(process.cwd()));
});

test('a round queries only one project, the one waiting longest', () => {
  installFakeGh({});
  for (const project of ['a-proj', 'b-proj']) {
    state.create('items', project, { title: 't', stage: 'execution' });
    state.saveFolder(project, mkdtempSync(join(tmpdir(), 'repo-')));
  }
  const now = Date.now();
  importFromCloud(state.records(), { now });
  assert.equal(readGh().calls.length, 1);
  importFromCloud(state.records(), { now: now + 1000 });
  assert.equal(readGh().calls.length, 2);
  importFromCloud(state.records(), { now: now + 2000 });
  assert.equal(readGh().calls.length, 2);
});
