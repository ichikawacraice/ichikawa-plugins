#!/usr/bin/env node
// UserPromptSubmit: the operator came back from away mode and the period's summary hasn't gone out in this project yet.
// Only the orchestrator is reminded; the delivery mark (`questions away delivered`) ends the reminder.
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { timeSP, pending } from '../lib/away.mjs';
import { readInput, roleOf, run } from './common.mjs';

/** The reminder text for a pending period. */
export function summaryText({ since, until }) {
  return `The operator is back from away mode (from ${timeSP(since)} to ${timeSP(until)}, São Paulo time) and this project's summary hasn't gone out yet. `
    + 'In this turn, before anything else: `questions away summary --md` → write the summary to the operator (starting with "Needs you"); '
    + 'archive each owner from `questions away free` that `list_sessions` shows stopped and without a live item; '
    + 'close with `questions away delivered`.';
}

/** The context to inject, or null (no orchestrator role or no pending period). */
export function summaryReminder(input) {
  if (roleOf(input.session_id) !== 'orchestrator') return null;
  const p = pending(state.projectName(input.cwd || process.cwd()));
  return p ? summaryText(p) : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('away-on-return', () => {
    const context = summaryReminder(readInput());
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }));
  });
}
