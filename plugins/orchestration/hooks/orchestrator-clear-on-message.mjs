#!/usr/bin/env node
// UserPromptSubmit: with a pending clear (written by Stop), only the operator's message asking for it ("clear",
// "limpa", "/clear") makes the orchestrator clear itself at the end of the turn. Any other passes without a reminder:
// clearing without their yes erased the text they were reading and held the owners' notes until the next message.
// The pending mark only goes away with `questions hand-off-role`.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readInput, clearPendingOf, roleOf, run } from './common.mjs';

// The operator writes in Portuguese or English: "limpa", "pode limpar", "clear", "you can clear", "/clear". In English a
// bare "clear" inside a sentence means "understood" ("Clear, go ahead with D3"): only the whole message or a request counts.
const ASKS_CLEAR = /(^|[^\p{L}])limp(a|e|ar)([^\p{L}]|$)|^\s*\/clear\b|^\s*(?:(?:yes|ok|okay|sure)[,!.\s]+)?(?:please\s+)?clear(?:\s+(?:it|now|yourself))?\s*[.!]*\s*$|\b(?:you can|you may|go ahead and|please)\s+clear\b/iu;
const QUESTION = /\?/;

/** The context to inject in the turn, or null when there's no pending clear or the message doesn't ask for it. */
export function clearReminder(input) {
  if (roleOf(input.session_id) !== 'orchestrator') return null;
  const pending = clearPendingOf(input.session_id);
  if (!pending || !existsSync(pending)) return null;
  const prompt = String(input.prompt ?? '');
  if (!ASKS_CLEAR.test(prompt) || QUESTION.test(prompt)) return null;
  return 'The operator asked for the clear (the 🧹 box asked). Reply to the rest of the message, if any. In the same turn: '
    + 'any question of yours to the operator that only lives in the chat becomes `questions new`; '
    + `then \`questions hand-off-role --session-id ${input.session_id}\` and \`clear_session\` with "self" — the clear runs at the end of the turn. `
    + 'If the message only talks about clearing something else (cache, folder, branch), ignore this reminder.';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('orchestrator-clear-on-message', () => {
    const context = clearReminder(readInput());
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }));
  });
}
