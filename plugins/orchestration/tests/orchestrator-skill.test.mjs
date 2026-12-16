import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skill = readFileSync(new URL('../skills/orchestrator/SKILL.md', import.meta.url), 'utf8');
const newRequest = skill.slice(skill.indexOf('## New request'), skill.indexOf('## While the owners work'));

// Measured on 2026-12-04 in Izanagi (IZA-F753): the orchestrator sent the explorer before opening the owner, the turn
// ended waiting for it, and the start_session fell into the subagent notice's turn, which the app refuses. It became a
// card, and on top of it the orchestrator recorded the question "shall I open the owner?": three windows for one owner.
test("orchestrator skill: the owner opens in the operator's message turn, with no subagent before", () => {
  assert.doesNotMatch(newRequest, /by `orchestration:explorer`\) before passing it on/);
  assert.match(newRequest, /in the same turn as the operator's message/);
  assert.match(newRequest, /never a subagent before the `start_session`/);
});

test('orchestrator skill: a refused card gets no "shall I open?" question', () => {
  assert.match(newRequest, /the card is already the question/);
  assert.match(newRequest, /proposal_id/);
});
