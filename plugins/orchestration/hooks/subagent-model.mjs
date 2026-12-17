#!/usr/bin/env node
// PreToolUse: a generic subagent (general-purpose, Explore or no type) without `model` inherits the session's model (Opus).
// Measured in Izanagi on 03/12/2026: 114 M token-equivalents in 72h. Refuses and points to the executor (Sonnet) or the explorer (Haiku).
// `fork` inherits by design; any other type brings its own model.
import { fileURLToPath } from 'node:url';
import { readInput, respond, run } from './common.mjs';

const TOOLS = new Set(['Agent', 'Task']);
const DEFAULT_TYPE = 'general-purpose';
const GENERIC_TYPES = new Set([DEFAULT_TYPE, 'Explore']);

const filled = (v) => typeof v === 'string' && v.trim() !== '';

export function decide(input) {
  if (!TOOLS.has(input.tool_name)) return null;
  const i = input.tool_input ?? {};
  const type = filled(i.subagent_type) ? i.subagent_type : DEFAULT_TYPE;
  if (!GENERIC_TYPES.has(type)) return null;
  if (filled(i.model)) return null;
  return `a ${type} subagent without model runs on Opus (measured in Izanagi on 03/12: 114 M token-equivalents in 72h). To write code from a closed plan use subagent_type "orchestration:executor" (Sonnet); to search and read, "orchestration:explorer" (Haiku). If the generic one is right, pass model explicitly.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('subagent-model', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
