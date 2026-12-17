#!/usr/bin/env node
// PreToolUse (Edit|Write|NotebookEdit): the orchestrator doesn't write product code, not even through its subagents
// (which arrive with the same session_id). Asks instead of refusing: the operator can approve what belongs to orchestration.
import { fileURLToPath } from 'node:url';
import { pathOf, outsideProduct, readInput, roleOf, respond, run } from './common.mjs';

export function decide(input) {
  if (roleOf(input.session_id) !== 'orchestrator') return null;
  const p = pathOf(input);
  if (!p || outsideProduct(p)) return null;
  return `Orchestrator editing ${p}. Product work becomes an owner session (start_session), not an edit here. Approve only if it belongs to orchestration.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('orchestrator-no-edit', () => {
    const reason = decide(readInput());
    if (reason) respond('ask', reason);
  });
}
