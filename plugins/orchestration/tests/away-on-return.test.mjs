import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../lib/cli.mjs';
import * as state from '../lib/state.mjs';
import { turnOn, turnOff, markDelivered, pending } from '../lib/away.mjs';
import { summaryReminder } from '../hooks/away-on-return.mjs';
import { context } from '../hooks/session-start.mjs';

let folder;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  folder = mkdtempSync(join(tmpdir(), 'proj-'));
});

// Yesterday, not a fixed date: the summary is only asked for within the deadline, and a fixed date expired.
const period = () => {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  turnOn({ by: 't', now: new Date(`${yesterday}T12:00:00Z`) });
  turnOff({ by: 't', now: new Date(`${yesterday}T20:30:00Z`) });
};

test('summaryReminder: an orchestrator with a pending period gets the command; without a role and after delivery, null', async () => {
  period();
  const project = state.projectName(folder);
  const input = { session_id: 'session-return-1', cwd: folder, prompt: 'back' };
  assert.equal(summaryReminder(input), null, 'no role');
  await main(['role', 'orchestrator', '--session-id', 'session-return-1'], () => {});
  const text = summaryReminder(input);
  assert.match(text, /questions away summary/);
  assert.match(text, /questions away free/);
  assert.match(text, /questions away delivered/);
  assert.match(text, /09:00 to 17:30/);
  markDelivered(project, pending(project));
  assert.equal(summaryReminder(input), null, 'delivered');
});

test("summaryReminder: mode still on doesn't remind", async () => {
  turnOn({ by: 't' });
  await main(['role', 'orchestrator', '--session-id', 'session-return-2'], () => {});
  assert.equal(summaryReminder({ session_id: 'session-return-2', cwd: folder }), null);
});

test('context: mode on says the owner stays free; an orchestrator with a pending summary gets the reminder', async () => {
  turnOn({ by: 't' });
  assert.match(context({ session_id: 'session-return-3', cwd: folder }), /stays free/);
  turnOff({ by: 't' });
  await main(['role', 'orchestrator', '--session-id', 'session-return-4'], () => {});
  assert.match(context({ session_id: 'session-return-4', cwd: folder }), /questions away summary/);
  assert.doesNotMatch(context({ session_id: 'session-return-5', cwd: folder }), /questions away summary/);
});
