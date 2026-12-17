#!/usr/bin/env node
// PreToolUse: the step a process skill covers only goes out after the skill was called in the session.
// Measured on 01/12/2026 (14 days of transcripts): 314 plans written, 6 through the plan skill; 172 executor launches,
// 11 through the execute skill. Sessions did the step from the one-line summary and skipped the script.
// Blocks: a new plan in docs/plans/ or docs/superpowers/plans/ (without `superpowers:writing-plans`; without a design and
// without `superpowers:brainstorming`), `orchestration:executor` (without `superpowers:subagent-driven-development`) and a
// `git commit` of type fix, through Bash or PowerShell (without `superpowers:systematic-debugging` or `superpowers:receiving-code-review`).
// Passes: no readable transcript, a call from inside a subagent (`agent_id`) and a Write over a plan that already exists.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isShell, pathOf, readInput, respond, run, withSlash } from './common.mjs';

// Only the real call counts: loose text with the skill's name (rules, brief) comes escaped (`\"name\"`) and doesn't match.
// The full name (`plugin:skill`) is kept: a removed orchestration skill with the same short name must not pass for the superpowers one.
const CALL = /"name":"Skill","input":\{"skill":"([\w:-]+)"|<command-name>\/([\w:-]+)<\/command-name>/g;
const WRITING_PLANS = 'superpowers:writing-plans';
const BRAINSTORMING = 'superpowers:brainstorming';
const SDD = 'superpowers:subagent-driven-development';
const DEBUGGING = 'superpowers:systematic-debugging';
const RECEIVING_REVIEW = 'superpowers:receiving-code-review';

export function calledSkills(transcriptPath) {
  const called = new Set();
  try {
    const text = readFileSync(transcriptPath, 'utf8');
    for (const m of text.matchAll(CALL)) called.add(m[1] ?? m[2]);
  } catch { /* no transcript: empty set */ }
  return called;
}

// Plans written before the English switch live in docs/planos/ with `## Desenho`: both spellings count.
// docs/superpowers/plans/ is writing-plans' default folder, for when nobody hands it the path.
const PLAN = /\/docs\/(?:plans|planos|superpowers\/plans)\/[^/]+\.md$/;
const HAS_DESIGN = /^##\s+(?:Design|Desenho)\b|^(?:Design:\s*skipped|Desenho:\s*dispensado)\s*[—-]/m;
const COMMIT = /\bgit\b[^|;&\n]*\bcommit\b/;
const FIX_TYPE = /^\s*fix(?:[:(!])/;
// In PowerShell a multi-line message goes in a here-string: `-m @'` and the first line right below.
const HERE_STRING = /@(['"])[ \t]*\r?\n[ \t]*([^\r\n]*)/g;

const commitMessages = (cmd, powershell) => {
  const msgs = [];
  for (const m of cmd.matchAll(/<<-?\s*(['"]?)(\w+)\1[ \t]*\n[ \t]*([^\n]*)/g)) msgs.push(m[3]);
  for (const m of cmd.matchAll(/(?:^|\s)-[a-zA-Z]*m\s*(?:"([^"]*)|'([^']*)|([^\s"'$]+(?:\s+[^\s"'$-][^\s]*)?))/g)) msgs.push(m[1] ?? m[2] ?? m[3]);
  if (powershell) for (const m of cmd.matchAll(HERE_STRING)) msgs.push(m[2]);
  return msgs;
};

export const isFixCommit = (cmd, { powershell = false } = {}) =>
  COMMIT.test(cmd) && commitMessages(cmd, powershell).some((m) => FIX_TYPE.test(m ?? ''));

/** `called`: the set, or a function that reads it — only called when the step matters (the transcript can be tens of MB). */
export function decide(input, called) {
  if (input.agent_id) return null;
  const i = input.tool_input ?? {};
  let read = typeof called === 'function' ? null : called;
  const has = (name) => { read ??= called(); return read.has(name); };

  if (input.tool_name === 'Write') {
    const p = pathOf(input);
    if (!PLAN.test(withSlash(p)) || existsSync(p)) return null;
    if (!has(WRITING_PLANS)) {
      return "a new plan without the `superpowers:writing-plans` skill called in this session. Call it with the Skill tool and write the plan following its script; the rules' summary doesn't replace it.";
    }
    if (!has(BRAINSTORMING) && !HAS_DESIGN.test(String(i.content ?? ''))) {
      return 'a new plan without a design. Call `superpowers:brainstorming` with the Skill tool and put the `## Design` section in the plan; if the request already decides everything, write the line `Design: skipped — <reason>`.';
    }
    return null;
  }

  if (input.tool_name === 'Agent' || input.tool_name === 'Task') {
    if (i.subagent_type === 'orchestration:executor' && !has(SDD)) {
      return 'executor launched without the `superpowers:subagent-driven-development` skill called in this session. Call it with the Skill tool and launch the executor following its script.';
    }
    return null;
  }

  if (isShell(input.tool_name) && isFixCommit(String(i.command ?? ''), { powershell: input.tool_name === 'PowerShell' })) {
    if (!has(DEBUGGING) && !has(RECEIVING_REVIEW)) {
      return 'a `fix` commit without the `superpowers:systematic-debugging` skill called in this session. Call it with the Skill tool and confirm the cause before the fix (a fix for a review finding: `superpowers:receiving-code-review`).';
    }
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('skill-before-step', () => {
    const input = readInput();
    if (!input.transcript_path || input.agent_id) return;
    const t = input.transcript_path;
    if (!existsSync(t)) return;
    const reason = decide(input, () => calledSkills(t));
    if (reason) respond('deny', reason);
  });
}
