#!/usr/bin/env node
// PreToolUse: a new session (start_session, hand_off) is born with the item's code in the title, `IZA-F7 · <topic>`.
// The orchestrator skill asks for the item before the session, but the written rule alone didn't hold: on 13/11/2026 four
// sessions were born without a code (three from the atelier and Izanagi's cost ceiling one, with the item created later
// and the title never changed). Starting an existing proposal (only `proposal_id`) passes: the title came from the proposal.
import { fileURLToPath } from 'node:url';
import { readInput, respond, run } from './common.mjs';

const OPEN_SESSION = new Set(['mcp__ccd_session__start_session', 'mcp__ccd_session__hand_off_to_session']);
const CODE_IN_TITLE = /^[A-Z][A-Z0-9]{1,5}-F\d+ · \S/;

export function decide(input) {
  if (!OPEN_SESSION.has(input.tool_name)) return null;
  const title = String(input.tool_input?.title ?? '').trim();
  if (!title) return null;
  if (CODE_IN_TITLE.test(title)) return null;
  return `session without the item's code in the title. Create the item first: questions item new "${title}" (prints the code, SIG-F7) and open it with the title "SIG-F7 · ${title}". After start_session: questions item stage SIG-F7 planning --session <local_…>.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('session-with-code', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
