import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../lib/cli.mjs';
import * as state from '../lib/state.mjs';
import { markerOf } from '../hooks/common.mjs';
import { updateLines, ownerUpdates } from '../hooks/owner-updates.mjs';

let folder;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  folder = mkdtempSync(join(tmpdir(), 'proj-'));
});

const SINCE = '2026-12-06T10:00:00.000Z';
const AFTER = '2026-12-06T11:00:00.000Z';
const BEFORE = '2026-12-06T09:00:00.000Z';
const ORCH = `local_${'a'.repeat(8)}-aaaa-aaaa-aaaa-${'a'.repeat(12)}`;
const item = (id, outcome, at, extra = {}) => ({ id, title: `t${id}`, pr: 12, delivery: { outcome, result: 'x'.repeat(100), at, ...extra } });

test("updateLines: one line per delivery and per new question, without old ones or the orchestrator's", () => {
  const lines = updateLines({
    project: 'kit',
    since: SINCE,
    session: ORCH,
    items: [item('F7', 'delivered', AFTER), item('F8', 'partial', AFTER), item('F9', 'stopped', AFTER), item('F6', 'delivered', BEFORE), { id: 'F5', title: 'no delivery' }],
    questions: [
      { id: 'Q3', title: 'Which color?', item: 'F7', status: 'open', createdAt: AFTER, session: 'local_other' },
      { id: 'Q4', title: 'Mine', item: 'F7', status: 'open', createdAt: AFTER, session: ORCH },
      { id: 'Q2', title: 'Old', item: 'F7', status: 'open', createdAt: BEFORE },
      { id: 'Q5', title: 'Answered', item: 'F7', status: 'answered', createdAt: AFTER },
    ],
  });
  assert.deepEqual(lines, [
    'KIT-F7 · 🟢 delivered · PR #12',
    'KIT-F8 · 🟢 delivered in part · PR #12',
    `KIT-F9 · 🔴 stopped · ${'x'.repeat(80)}…`,
    'KIT-F7 · 🟡 waiting · KIT-Q3 Which color?',
  ]);
});

test('updateLines: more than 10 events, 10 lines and the count of the rest', () => {
  const items = Array.from({ length: 12 }, (_, i) => item(`F${i + 1}`, 'delivered', AFTER));
  const lines = updateLines({ project: 'kit', since: SINCE, session: ORCH, items, questions: [] });
  assert.equal(lines.length, 11);
  assert.equal(lines[10], '+2');
});

test('ownerUpdates: no role, nothing; the first message only marks; the next one brings the new delivery', async () => {
  const input = { session_id: 'session-update-1', cwd: folder, prompt: 'hi' };
  assert.equal(ownerUpdates(input, new Date(SINCE)), null);
  assert.equal(existsSync(`${markerOf('session-update-1')}.seen`), false, 'no role, no mark');

  await main(['role', 'orchestrator', '--session-id', 'session-update-1'], () => {});
  assert.equal(ownerUpdates(input, new Date(SINCE)), null, 'the first time only marks');

  const project = state.projectName(folder);
  const created = state.create('items', project, { title: 'theme', stage: 'done' });
  state.update('items', project, created.id, { pr: 7, delivery: { outcome: 'delivered', at: AFTER } });

  const text = ownerUpdates(input, new Date('2026-12-06T12:00:00.000Z'));
  assert.match(text, /🟢 delivered · PR #7/);
  assert.match(text, /Inari/);
  assert.equal(ownerUpdates(input, new Date('2026-12-06T13:00:00.000Z')), null, 'already seen');
});
