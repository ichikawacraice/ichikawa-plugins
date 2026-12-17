#!/usr/bin/env node
// PreToolUse (mcp__ccd_turn__wrap_up): the question in the app's next-step box goes away with the session and doesn't
// reach Inari. Every box with a question (with `blocked` or without: both wait on the operator) only passes citing a
// recorded id (`IZA-Q12`) or after `questions new` in the same turn. A hook that errors lets things through.
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { readInput, respond, run } from './common.mjs';
import { recorded, currentTurn } from './question-on-panel.mjs';

const CITED_ID = /\b([A-Z0-9]{3})-(Q\d+)\b/g;
// `questions.cmd`: the explicit CLI name in PowerShell and cmd on Windows.
const RECORDS_QUESTION = /\bquestions(?:\.cmd)?\s+new\b/;

export function decide(input) {
  const i = input.tool_input ?? {};
  if (typeof i.ask !== 'string' || !i.ask.trim()) return null;
  const project = state.projectName(input.cwd || process.cwd());
  const s = state.prefix(project);
  const cited = [...i.ask.matchAll(CITED_ID)].map((m) => ({ prefix: m[1], id: m[2] }));
  const howToRecord = `\`questions new --title … --case … --if-undecided … --recommendation … --item ${s}-Fn\``;
  if (cited.length) {
    const missing = cited.filter((c) => !recorded(c.prefix, c.id, project)).map((c) => `${c.prefix}-${c.id}`);
    return missing.length
      ? `The box cites ${missing.join(', ')}, which isn't in Inari. Record it with ${howToRecord} and cite the id it prints.`
      : null;
  }
  if (currentTurn(input.transcript_path).commands.some((c) => RECORDS_QUESTION.test(c))) return null;
  return "The box's question waits on the operator and isn't in Inari: the box goes away with the session. "
    + `Record it first with ${howToRecord} and start the ask with the printed id (${s}-Qn), not with D1, D2.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('question-in-box', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
