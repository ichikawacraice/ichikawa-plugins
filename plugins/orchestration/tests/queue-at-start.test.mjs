// The orchestrator's session start lists the project queue (items without an owner) and the stopped owners, with the command to act.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../lib/cli.mjs';
import * as state from '../lib/state.mjs';
import { context } from '../hooks/session-start.mjs';

let folder;
let project;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  folder = join(mkdtempSync(join(tmpdir(), 'root-')), 'kit');
  mkdirSync(folder);
  project = state.projectName(folder);
});

const writeApp = (sessions, readAgoMs = 30_000) => writeFileSync(join(process.env.ICHIKAWA_HOME, 'app-sessions.json'),
  JSON.stringify({ readAt: new Date(Date.now() - readAgoMs).toISOString(), sessions }));

const orchestrator = async (id) => { await main(['role', 'orchestrator', '--session-id', id], () => {}); return id; };

/** Only the queue and stopped-owner lines (the start board also cites the live items). */
const lists = (text) => (text.match(/^(Project queue|Stopped owners).*$/gm) ?? []).join('\n');

test('the orchestrator sees the queue and the stopped owners with the command to act; working and another project stay out', async () => {
  state.create('items', project, { title: 'No owner yet', stage: 'planning' });
  state.create('items', project, { title: 'Owner archived', stage: 'execution', session: 'local_arq' });
  state.create('items', project, { title: 'Owner gone', stage: 'execution', session: 'local_gone' });
  state.create('items', project, { title: 'Owner alive', stage: 'execution', session: 'local_alive' });
  state.create('items', project, { title: 'PR merged', stage: 'pr', session: 'local_merge' });
  state.create('items', 'other', { title: "Another project's queue", stage: 'planning' });
  writeApp([
    { sessionId: 'local_arq', title: 'x', cwd: folder, isArchived: true },
    { sessionId: 'local_alive', title: 'y', cwd: folder, isRunning: true },
    { sessionId: 'local_merge', title: 'z', cwd: folder, isArchived: true, prNumber: 9, prState: 'MERGED' },
  ]);
  const text = context({ session_id: await orchestrator('session-queue-1'), cwd: folder });
  const pre = state.prefix(project);
  assert.match(text, new RegExp(`${pre}-F1 · No owner yet`));
  assert.match(text, new RegExp(`${pre}-F2 · Owner archived — The owner was archived without recording the delivery`));
  assert.match(text, new RegExp(`${pre}-F3 · Owner gone — The owner session is not open in the app`));
  assert.match(text, new RegExp(`${pre}-F5 · PR merged — .*PR #9 merged`));
  assert.doesNotMatch(text.match(/^Stopped owners:.*$/m)[0], /\.\./, 'no double period after the reason');
  // The board (any role) lists the live items; what matters here is the queue and the stopped ones.
  assert.doesNotMatch(lists(text), /Owner alive/);
  assert.doesNotMatch(text, /Another project's queue/);
  assert.match(text, /questions item deliver/);
  assert.match(text, /dismissed/);
});

test("a stale app read: only the queue, and it warns the stopped ones weren't checked", async () => {
  state.create('items', project, { title: 'No owner yet', stage: 'planning' });
  state.create('items', project, { title: 'Owner gone', stage: 'execution', session: 'local_gone' });
  writeApp([], 60 * 60_000);
  const text = context({ session_id: await orchestrator('session-queue-2'), cwd: folder });
  assert.match(text, /No owner yet/);
  assert.doesNotMatch(lists(text), /Owner gone/);
  assert.match(text, /no recent app status/);
});

test("without a queue or a stopped owner, nothing; a session without a role doesn't get the list", async () => {
  state.create('items', project, { title: 'No owner yet', stage: 'planning' });
  assert.doesNotMatch(context({ session_id: 'session-queue-3', cwd: folder }), /No owner yet/);
  state.create('items', project, { title: 'Closed', stage: 'dismissed' });
  const other = mkdtempSync(join(tmpdir(), 'empty-'));
  assert.doesNotMatch(context({ session_id: await orchestrator('session-queue-4'), cwd: other }), /Project queue/);
});
