// The session start board: what is in progress in the project in other sessions, with each item's area.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { context, projectBoard, BOARD_LIMIT } from '../hooks/session-start.mjs';

let folder;
let project;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  folder = join(mkdtempSync(join(tmpdir(), 'root-')), 'kit');
  mkdirSync(folder);
  project = state.projectName(folder);
});

const area = (files) => ({ files, at: '2026-12-03T10:00:00.000Z' });

test("the board lists other sessions' items with the area", () => {
  state.create('items', project, { title: 'With area', stage: 'execution', session: 'local_a', pr: 12, area: area(['a.ts', 'src/b/']) });
  state.create('items', project, { title: 'No area', stage: 'planning', session: 'local_b' });
  state.create('items', project, { title: 'Delivered', stage: 'execution', session: 'local_c', delivery: { outcome: 'delivered' } });
  state.create('items', project, { title: 'Final', stage: 'done', session: 'local_d' });
  const s = state.prefix(project);
  const board = projectBoard(project, 'local_current');
  const lines = board.split('\n');
  assert.equal(lines[0], "In progress in this project (don't edit another item's area without agreeing first):");
  assert.equal(lines.length, 3);
  assert.equal(lines[1], `${s}-F2 · No area — planning · area not declared`);
  assert.equal(lines[2], `${s}-F1 · With area — execution · PR #12 · area: a.ts, src/b/`);
});

test('the area cuts at 5 entries and shows (+N)', () => {
  state.create('items', project, { title: 'Big', stage: 'execution', session: 'local_a', area: area(['1', '2', '3', '4', '5', '6', '7']) });
  assert.match(projectBoard(project, 'local_x'), /area: 1, 2, 3, 4, 5 \(\+2\)$/);
});

test("the session's own item stays out", () => {
  state.create('items', project, { title: 'Mine', stage: 'execution', session: 'local_me' });
  state.create('items', project, { title: "The other's", stage: 'execution', session: 'local_other' });
  const board = projectBoard(project, 'local_me');
  assert.match(board, /The other's/);
  assert.doesNotMatch(board, /Mine/);
});

test('an item without an owner (in the queue) stays off the board', () => {
  state.create('items', project, { title: 'In the queue', stage: 'planning' });
  assert.equal(projectBoard(project, 'local_current'), null);
  assert.equal(projectBoard(project, undefined), null);
});

test('cuts at BOARD_LIMIT and says how many are missing', () => {
  const long = Array.from({ length: 5 }, (_, i) => `src/a-rather-long-folder/another-folder/file-${i}.ts`);
  for (let i = 0; i < 30; i += 1) state.create('items', project, { title: `Item ${i}`, stage: 'execution', session: `local_${i}`, area: area(long) });
  const board = projectBoard(project, 'local_current');
  assert.ok(board.length <= BOARD_LIMIT, `${board.length} > ${BOARD_LIMIT}`);
  assert.match(board, /… and \d+ more items \(questions item list\)$/);
});

test('without an item from another session, null', () => {
  assert.equal(projectBoard(project, 'local_me'), null);
  state.create('items', project, { title: 'Mine', stage: 'execution', session: 'local_me' });
  assert.equal(projectBoard(project, 'local_me'), null);
});

test('context: the board goes in for any role; a session without an item gets the command line', () => {
  state.create('items', project, { title: "The other's", stage: 'execution', session: 'local_other' });
  process.env.CLAUDE_CODE_HOST_SESSION_ID = 'local_11111111-1111-1111-1111-111111111111';
  const text = context({ cwd: folder, session_id: 's1' });
  assert.match(text, /In progress in this project/);
  assert.match(text, /This session has no item: before editing code, `questions item new "<title>" --session local_11111111-1111-1111-1111-111111111111`/);
  assert.match(text, /`questions item area <F> --from-plan <plan>`/);
});

test("context: a session with a live item doesn't get the line; outside the app it shows all and doesn't add the line", () => {
  state.create('items', project, { title: "The other's", stage: 'execution', session: 'local_other' });
  state.create('items', project, { title: 'Mine', stage: 'execution', session: 'local_11111111-1111-1111-1111-111111111111' });
  process.env.CLAUDE_CODE_HOST_SESSION_ID = 'local_11111111-1111-1111-1111-111111111111';
  assert.doesNotMatch(context({ cwd: folder, session_id: 's1' }), /This session has no item/);
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  const outside = context({ cwd: folder, session_id: 's1' });
  assert.match(outside, /The other's/);
  assert.match(outside, /Mine/);
  assert.doesNotMatch(outside, /This session has no item/);
});
