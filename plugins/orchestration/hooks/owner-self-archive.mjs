#!/usr/bin/env node
// Stop: the owner that recorded the delivery archives itself. On 04/12/2026, 4 of ~40 owners stayed open: three called
// wrap_up and ended the turn without archive_session; one had the archive refused (message waiting) and didn't try
// again. With away mode off, the turn that runs `questions item deliver` marks the session; each end of turn of the marked
// session goes back to it once asking for archive_session, up to three turns (an archive that works ends the session,
// and the marker goes unused). A hook that errors lets things through.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { readInput, markerOf, roleOf, run } from './common.mjs';
import { currentTurn } from './question-on-panel.mjs';

// `questions.cmd`: the explicit CLI name in PowerShell and cmd on Windows.
const DELIVER = /\bquestions(?:\.cmd)?\s+item\s+deliver\b/;
const MAX_REMINDERS = 3;

const readCount = (file) => (existsSync(file) ? Number(readFileSync(file, 'utf8')) || 0 : null);

/** The Stop output (`{ decision: 'block', reason }`) when the owner delivered and is still open; null when not. */
export function demandArchive(input) {
  const marker = markerOf(input.session_id);
  if (!marker || roleOf(input.session_id) === 'orchestrator') return null;
  if (state.readAway()?.on) return null;
  const file = `${marker}.archive`;
  let reminded = readCount(file);
  if (reminded === null) {
    if (!currentTurn(input.transcript_path).commands.some((c) => DELIVER.test(c))) return null;
    reminded = 0;
  }
  if (input.stop_hook_active || reminded >= MAX_REMINDERS) {
    writeFileSync(file, String(reminded));
    return null;
  }
  writeFileSync(file, String(reminded + 1));
  return {
    decision: 'block',
    reason: 'The delivery is recorded (`questions item deliver`) and the session is still open: with away mode off, '
      + 'the owner archives itself (skill `orchestration:owner`, step 5.6). If you haven\'t called `wrap_up` yet, call it now; then '
      + '`archive_session` with `"self"` (load it with ToolSearch `select:mcp__ccd_session_mgmt__archive_session`). '
      + 'Refused because of a live background task: end it and try again. Refused because a message is waiting: end the turn; '
      + 'the reminder comes back at the end of the next one. If the operator asked for the session to stay open, say so in one line and end.',
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('owner-self-archive', () => {
    const out = demandArchive(readInput());
    if (out) process.stdout.write(JSON.stringify(out));
  });
}
