#!/usr/bin/env node
// PreToolUse: a new session (start_session) is born with `model` and `effort` chosen for the item, and the brief says which and why.
// Without both, the session inherits the settings' global default (Opus 1M, high effort): measured on 27/11/2026 in Izanagi,
// every owner was born on high Opus, including the doc and renumbering ones. The rule lives in the `orchestrator` skill.
// Lets through what doesn't take `model`/`effort`: a proposal started by `proposal_id`, an offer with only a title, `fork`,
// cloud and preset (which bring their own); `hand_off_to_session` doesn't even have the fields.
import { fileURLToPath } from 'node:url';
import { readInput, respond, run } from './common.mjs';

const START = 'mcp__ccd_session__start_session';
const MODEL_LINE = /^Model:\s*\S/m;

export const RULE = [
  'High Opus (`claude-opus-5-5`, `high`): a risky item (auth, permission or secret; money; a migration or data that does not come back; a diff above ~400 lines), architecture, a new decision or a bug without a measured cause.',
  'Medium Opus (`claude-opus-5-5`, `medium`): an ordinary item, which plans and has the executor do it.',
  'Medium Sonnet (`claude-sonnet-5-5`, `medium`): a mechanical item from a closed plan (doc, renumbering, roadmap, text tweak).',
  'Haiku (`claude-haiku-5-5`, `medium`): a watcher or patrol that only reads.',
  'When in doubt, the one above.',
].join(' ');

const filled = (v) => typeof v === 'string' && v.trim() !== '';

export function decide(input) {
  if (input.tool_name !== START) return null;
  const i = input.tool_input ?? {};
  if (filled(i.proposal_id)) return null;
  if (!filled(i.prompt)) return null;
  if (i.context === 'fork' || i.target === 'cloud' || filled(i.preset)) return null;

  const missing = ['model', 'effort'].filter((field) => !filled(i[field]));
  if (missing.length) {
    return `start_session without ${missing.join(' and ')}: the session would inherit the global default (high Opus). Choose by the item (orchestrator skill, "Owner model"): ${RULE} And put in the brief the line "Model: <chosen> — <why>".`;
  }
  if (!MODEL_LINE.test(i.prompt)) {
    return `the brief doesn't say the chosen model. Add the line "Model: <model and effort> — <why, in one sentence>" (e.g. "Model: medium Opus — ordinary item, plans and hands off to the executor"). It tells the owner why it was born that way and when to ask to go up.`;
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('owner-model', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
