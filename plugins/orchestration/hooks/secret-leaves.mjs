#!/usr/bin/env node
// PreToolUse: refuses what carries a secret to another session (message, start_session, hand_off). The text stays in the
// target's transcript and nobody gets it out of there. The refusal names the pattern, never the value.
import { fileURLToPath } from 'node:url';
import { readInput, respond, run } from './common.mjs';
import { secretsIn, namesOf } from './cross-session-scan.mjs';

const EXITS = new Set([
  'SendMessage',
  'mcp__ccd_session_mgmt__send_message',
  'mcp__ccd_session__start_session',
  'mcp__ccd_session__hand_off_to_session',
]);
const MAX_DEPTH = 8;

function texts(v, acc = [], depth = 0) {
  if (typeof v === 'string') acc.push(v);
  else if (depth < MAX_DEPTH && v && typeof v === 'object') for (const x of Object.values(v)) texts(x, acc, depth + 1);
  return acc;
}

export function decide(input) {
  if (!EXITS.has(input.tool_name)) return null;
  const found = texts(input.tool_input).flatMap((t) => secretsIn(t));
  return found.length ? `secret in what leaves for another session: ${namesOf(found)}. Send the file path or the variable name, not the value.` : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('secret-leaves', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
