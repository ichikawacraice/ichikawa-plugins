import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demandArchive } from '../hooks/owner-self-archive.mjs';

// 04/12/2026: IZA-F763, IZA-F757 and INA-F34 recorded the delivery, called wrap_up and ended the turn without
// archive_session; INA-F33 had the archive refused (message waiting) and didn't try again on the next turn.

const DELIVER = 'questions item deliver IZA-F763 --outcome delivered --result "release live" --pr 3604';
let folder;
let n = 0;

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  mkdirSync(join(process.env.ICHIKAWA_HOME, 'roles'), { recursive: true });
  folder = mkdtempSync(join(tmpdir(), 'transcript-'));
});

/** One turn: the request and the session's shell calls. */
function turn(commands, request = 'go on') {
  const lines = [{ type: 'user', message: { role: 'user', content: request } }];
  for (const command of commands) {
    lines.push({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } });
  }
  lines.push({ type: 'assistant', message: { content: [{ type: 'text', text: 'IZA-F763 delivered.' }] } });
  const path = join(folder, `t${n += 1}.jsonl`);
  writeFileSync(path, lines.map((l) => JSON.stringify(l)).join('\n'));
  return path;
}

const input = (transcript_path, extra = {}) => ({ session_id: 'owner-1234-abcd', transcript_path, ...extra });

test('a turn that recorded the delivery and ends without archiving goes back to the session with archive_session', () => {
  const out = demandArchive(input(turn([DELIVER])));
  assert.equal(out?.decision, 'block');
  assert.match(out.reason, /archive_session/);
  assert.match(out.reason, /"self"/);
});

test('on Windows, the delivery through questions.cmd also counts', () => {
  assert.equal(demandArchive(input(turn([DELIVER.replace('questions', 'questions.cmd')])))?.decision, 'block');
});

test('archive refused: the next turn of the same session asks again, without delivering again', () => {
  demandArchive(input(turn([DELIVER])));
  assert.equal(demandArchive(input(turn(['ls']), { stop_hook_active: true })), null, 'the forced return does not ask again');
  assert.equal(demandArchive(input(turn(['ls'], 'message from the orchestrator')))?.decision, 'block');
});

test('asks for at most three turns, so it does not hold a session that chose to stay open', () => {
  demandArchive(input(turn([DELIVER])));
  demandArchive(input(turn(['ls'])));
  demandArchive(input(turn(['ls'])));
  assert.equal(demandArchive(input(turn(['ls']))), null);
});

test('a session that did not record a delivery is not asked', () => {
  assert.equal(demandArchive(input(turn(['questions item stage F7 pr --pr 12', 'git push']))), null);
});

test('away mode on: the owner stays free, does not archive itself', () => {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'away.json'), '{"on":true,"since":"2026-12-04T00:07:33-03:00"}');
  assert.equal(demandArchive(input(turn([DELIVER]))), null);
});

test('the orchestrator that records an item delivery is not told to archive itself', () => {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'roles', 'owner-1234-abcd'), 'orchestrator');
  assert.equal(demandArchive(input(turn([DELIVER]))), null);
});
