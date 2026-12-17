#!/usr/bin/env node
// Stop: the safety net for questions to the operator. If the turn ends with a decision block (`**D34 · …` or
// `**IZA-Q9 · …`) that isn't recorded in `questions`, hands the turn back to the session once, asking it to record it.
// A question that only lives in the chat doesn't reach Inari. A hook that errors lets things through.
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { readInput, run } from './common.mjs';

const TRANSCRIPT_TAIL = 512 * 1024;
// Only at the start of a line (after a list marker, quote or heading): `**D34` or `**IZA-Q9`.
const BLOCK = /^[ \t>#*+-]*\*\*(?:D(\d+)|([A-Z0-9]{3})-(Q\d+))\b/gm;
// `questions.cmd`: the explicit CLI name in PowerShell and cmd on Windows.
const RECORDS_QUESTION = /\bquestions(?:\.cmd)?\s+new\b/;

// A `Dn` block only counts when it asks for a decision: a recommendation in its excerpt (up to the next block) or `?` on the
// title line, and the title line doesn't say it was already decided. Without this, the recap (`**D19, accepted by the operator:**`,
// `**D6 (assumed, to confirm)**`) would be flagged; an assumed decision doesn't wait on the operator and doesn't go to Inari.
// The operator reads and writes in Portuguese or English: each regex carries both. In English only the recap phrases count,
// word-bounded: a bare word ("If undecided", "the closed-loop test", "Recorded deliveries") is part of a real question.
const RECOMMENDS = /recomend|recommend/i;
const ALREADY_DECIDED = /aprovad|aceit|respondid|assumid|decidid|resolvid|mergead|gravad|descartad|fechad|na página|no inari|\b(?:(?:accepted|approved|answered|decided|dismissed|resolved) by|already (?:accepted|approved|answered|decided|recorded|resolved|merged|closed)|assumed, to confirm|recorded in inari|in inari)\b|\(\*?assumed\b/i;
const asksDecision = (excerpt) => {
  const title = excerpt.split('\n', 1)[0];
  return !ALREADY_DECIDED.test(title) && (title.includes('?') || RECOMMENDS.test(excerpt));
};

/** The text's decision blocks, without repeats: `{ d: 'D34' }` or `{ prefix: 'IZA', id: 'Q9' }`. */
export function decisionBlocks(text) {
  const t = String(text ?? '');
  const found = [...t.matchAll(BLOCK)];
  const seen = new Map();
  found.forEach((m, i) => {
    const excerpt = t.slice(m.index, found[i + 1]?.index ?? t.length);
    if (m[1] && !asksDecision(excerpt)) return;
    const b = m[1] ? { d: `D${m[1]}` } : { prefix: m[2], id: m[3] };
    seen.set(b.d ?? `${b.prefix}-${b.id}`, b);
  });
  return [...seen.values()];
}

const contentList = (e) => (Array.isArray(e?.message?.content) ? e.message.content : []);

/** The real request from the operator (or another session), not a tool result or a system note. */
function isRequest(e) {
  if (e?.type !== 'user' || e.isMeta || e.isSidechain) return false;
  const c = e.message?.content;
  if (typeof c === 'string') return true;
  return Array.isArray(c) && c.some((b) => b?.type === 'text') && !c.some((b) => b?.type === 'tool_result');
}

/** The current turn from the end of the transcript: the replies' text and the shell commands since the last request. */
export function currentTurn(transcriptPath) {
  let fd;
  try {
    fd = openSync(transcriptPath, 'r');
    const size = fstatSync(fd).size;
    const n = Math.min(size, TRANSCRIPT_TAIL);
    const buf = Buffer.alloc(n);
    readSync(fd, buf, 0, n, size - n);
    const entries = [];
    for (const line of buf.toString('utf8').split('\n')) {
      try { entries.push(JSON.parse(line)); } catch { /* line cut at the start of the tail */ }
    }
    let start = 0;
    for (let i = entries.length - 1; i >= 0; i -= 1) if (isRequest(entries[i])) { start = i + 1; break; }
    const texts = [];
    const commands = [];
    for (const e of entries.slice(start)) {
      if (e?.type !== 'assistant' || e.isSidechain) continue;
      for (const b of contentList(e)) {
        if (b?.type === 'text') texts.push(b.text);
        if (b?.type === 'tool_use' && typeof b.input?.command === 'string') commands.push(b.input.command);
      }
    }
    return { text: texts.join('\n'), commands };
  } catch {
    return { text: '', commands: [] };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** The question exists (in any status) in a project that answers to the prefix. A prefix the kit doesn't know: not ours. */
export function recorded(prefix, id, currentProject) {
  const projects = state.projectsWithPrefix(prefix, [currentProject]);
  if (!projects.length) return true;
  return projects.some((p) => state.read('questions', p, id));
}

/** The labels of the blocks without a recorded question. `Dn` counts as recorded if the turn ran `questions new` for each one. */
export function unrecorded({ text, commands = [] }, currentProject) {
  const blocks = decisionBlocks(text);
  const ds = blocks.filter((b) => b.d);
  const records = commands.filter((c) => RECORDS_QUESTION.test(c)).length;
  const missing = records >= ds.length ? [] : ds.map((b) => b.d);
  for (const b of blocks) if (!b.d && !recorded(b.prefix, b.id, currentProject)) missing.push(`${b.prefix}-${b.id}`);
  return missing;
}

/** The Stop output (`{ decision: 'block', reason }`) when something is left to record; null when not. */
export function demandRecord(input) {
  if (input.stop_hook_active) return null;
  const project = state.projectName(input.cwd || process.cwd());
  const turn = currentTurn(input.transcript_path);
  if (typeof input.last_assistant_message === 'string' && !turn.text.includes(input.last_assistant_message)) {
    turn.text = `${turn.text}\n${input.last_assistant_message}`;
  }
  const missing = unrecorded(turn, project);
  if (!missing.length) return null;
  const s = state.prefix(project);
  return {
    decision: 'block',
    reason: `Your message carries a decision for the operator that isn't in Inari: ${missing.join(', ')}. `
      + `A question that only lives in the chat doesn't reach Inari. Record each one now with \`questions new --title … --case … --if-undecided … --recommendation … --item ${s}-Fn\` `
      + `and cite the id it prints (${s}-Qn) in place of the chat number. If it was already recorded, just say the id. `
      + "Don't repeat the message to the operator: one line with the ids is enough.",
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('question-on-panel', () => {
    const out = demandRecord(readInput());
    if (out) process.stdout.write(JSON.stringify(out));
  });
}
