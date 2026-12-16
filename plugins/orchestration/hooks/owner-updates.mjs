#!/usr/bin/env node
// UserPromptSubmit: owners are disconnected from the orchestrator (no note at each end of turn) and the operator is notified
// through Inari. So the orchestrator has the context without spending a turn, each operator message carries what changed in the
// project's items since the previous message: a recorded delivery and a new open question, one line each (ICH-F68, 06/12/2026).
// The `roles/<session_id>.seen` mark holds the time of the last message; the first one only marks, without dumping history.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { readInput, markerOf, roleOf, run } from './common.mjs';

const MAX_LINES = 10;
const REASON_LENGTH = 80;

const after = (at, since) => typeof at === 'string' && at > since;
const short = (t) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > REASON_LENGTH ? `${s.slice(0, REASON_LENGTH)}…` : s; };

function deliveryLine(project, item) {
  const id = state.label(project, item.id);
  const pr = item.pr ? ` · PR #${item.pr}` : '';
  const { outcome, result } = item.delivery;
  if (outcome === 'stopped') return `${id} · 🔴 stopped · ${short(result)}`;
  if (outcome === 'partial') return `${id} · 🟢 delivered in part${pr}`;
  return `${id} · 🟢 delivered${pr}`;
}

/** The lines of what changed after `since`; `session` is the orchestrator's app id (its own questions don't come back). */
export function updateLines({ items, questions, project, since, session }) {
  const deliveries = items.filter((i) => i?.delivery && after(i.delivery.at, since)).map((i) => deliveryLine(project, i));
  const fresh = questions
    .filter((q) => q?.item && q.status === 'open' && after(q.createdAt, since) && (!session || q.session !== session))
    .map((q) => `${state.label(project, q.item)} · 🟡 waiting · ${state.label(project, q.id)} ${q.title}`);
  const all = [...deliveries, ...fresh];
  return all.length > MAX_LINES ? [...all.slice(0, MAX_LINES), `+${all.length - MAX_LINES}`] : all;
}

/** The context to inject in the operator's message, or null (no role, first message or nothing new). */
export function ownerUpdates(input, now = new Date()) {
  if (roleOf(input.session_id) !== 'orchestrator') return null;
  const mark = `${markerOf(input.session_id)}.seen`;
  const since = existsSync(mark) ? readFileSync(mark, 'utf8').trim() : null;
  writeFileSync(mark, now.toISOString());
  if (!since) return null;
  const project = state.projectName(input.cwd || process.cwd());
  const lines = updateLines({
    items: state.list('items', project),
    questions: state.list('questions', project),
    project,
    since,
    session: state.orchestratorOf(project),
  });
  if (lines.length === 0) return null;
  return "Owner updates since the operator's previous message (owners don't send notes; the operator was already notified through Inari, "
    + 'so cite only what helps the reply):\n' + lines.map((l) => `- ${l}`).join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('owner-updates', () => {
    const context = ownerUpdates(readInput());
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }));
  });
}
