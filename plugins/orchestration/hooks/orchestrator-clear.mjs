#!/usr/bin/env node
// Stop: when the orchestrator's context passes the limit, asks the operator in a box (`systemMessage`) whether it may
// clear and leaves the clear pending. Doesn't block: blocking would force an extra model round.
// The clear only runs when the operator's message asks for it (hook orchestrator-clear-on-message): clearing on its own
// erased the text they were reading and left the owners' notes stuck until their next message.
// The state lives in `questions`; losing the history loses nothing. Warns once per step.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readInput, clearPendingOf, markerOf, roleOf, run, contextTokens } from './common.mjs';

const DEFAULT_LIMIT = 150_000;
const STEP = 40_000;
const THOUSAND = 1_000;

const limit = () => Number(process.env.ORCHESTRATOR_CLEAR_AT) || DEFAULT_LIMIT;

/** The Stop output (`{ systemMessage }`) when it's time to warn; null when not. */
export function askForClear(input) {
  if (roleOf(input.session_id) !== 'orchestrator') return null;
  const tokens = contextTokens(input.transcript_path);
  if (!tokens || tokens < limit()) return null;
  const warned = `${markerOf(input.session_id)}.clear-warned`;
  const previous = existsSync(warned) ? Number(readFileSync(warned, 'utf8')) || 0 : 0;
  if (previous && tokens < previous + STEP) return null;
  writeFileSync(warned, String(tokens));
  writeFileSync(clearPendingOf(input.session_id), String(tokens));
  return { systemMessage: `🧹 Context at ${Math.round(tokens / THOUSAND)}k tokens — may I clear? Say "clear" when you're done reading (or type /clear)` };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('orchestrator-clear', () => {
    const out = askForClear(readInput());
    if (out) process.stdout.write(JSON.stringify(out));
  });
}
