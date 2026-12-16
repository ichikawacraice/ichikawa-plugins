// Away mode: the period (away.json), the summary-delivered mark and the free owners.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import * as state from './state.mjs';
import { readAppSessions } from './sessions.mjs';

export const VALIDITY_MS = 7 * 24 * 3600 * 1000;

const modeFile = () => join(state.root(), 'away.json');

/** São Paulo has had no daylight saving time since 2019: the offset is fixed at −03:00, as in the bar. */
const SP_OFFSET_MS = 3 * 3_600_000;

/** ISO in São Paulo without milliseconds, the same format as the bar: 2026-12-01T21:00:00-03:00. */
export const isoSP = (date) => `${new Date(date.getTime() - SP_OFFSET_MS).toISOString().slice(0, 19)}-03:00`;

export function turnOn({ by, now = new Date() }) {
  const current = state.readAway();
  if (current) return current;
  const next = { on: true, since: isoSP(now), by };
  state.writeJson(modeFile(), next);
  return next;
}

export function turnOff({ by, now = new Date() }) {
  const current = state.readAway();
  if (!current) return null;
  const next = { on: false, since: current.since, until: isoSP(now), by };
  state.writeJson(modeFile(), next);
  return next;
}

/** The last period turned off; without a valid `until` (an old file) there is no period. */
export function period() {
  const a = state.readJson(modeFile());
  if (!a || a.on !== false) return null;
  if (!Number.isFinite(Date.parse(a.since)) || !Number.isFinite(Date.parse(a.until))) return null;
  return { since: a.since, until: a.until };
}

const markOf = (project, p) => join(state.root(), 'absences', project, `${p.since.replaceAll(':', '-')}.json`);

export function pending(project, now = Date.now()) {
  const p = period();
  if (!p || now - Date.parse(p.until) > VALIDITY_MS) return null;
  return state.readJson(markOf(project, p)) ? null : p;
}

export function markDelivered(project, { since, until }, now = new Date()) {
  const path = markOf(project, { since });
  state.writeJson(path, { period: { since, until }, deliveredAt: isoSP(now) });
  return path;
}

const when = (i) => i.delivery?.at ?? i.updatedAt ?? '';

/**
 * Sessions of items in a final stage that aren't the session of any live item nor the project's orchestrator, and that the
 * app still shows unarchived (`app-sessions.json`, written by the bar); the most recent delivery first. Without the app
 * read, none: there's no way to know whether the session is alive (measured on 05/12/2026, ICH-F66: 44 owners listed already archived).
 */
export function freeOwners(project, app = readAppSessions(state.root())) {
  const open = new Set(app.sessions.filter((s) => !s.archived).map((s) => s.sessionId));
  open.delete(state.orchestratorOf(project));
  const items = state.list('items', project).filter((i) => i.session);
  const live = new Set(items.filter((i) => !state.isFinalStage(i.stage)).map((i) => i.session));
  const bySession = new Map();
  for (const i of items) {
    if (!state.isFinalStage(i.stage) || live.has(i.session) || !open.has(i.session)) continue;
    const d = bySession.get(i.session) ?? { session: i.session, items: [], lastDelivery: '' };
    d.items.push(i.id);
    if (!d.lastDelivery || Date.parse(when(i)) > Date.parse(d.lastDelivery)) d.lastDelivery = when(i);
    bySession.set(i.session, d);
  }
  return [...bySession.values()].sort((a, b) => Date.parse(b.lastDelivery) - Date.parse(a.lastDelivery));
}

// ---- summary of what happened in the period ----

const GIT_TIMEOUT_MS = 20_000;
const VALID_BRANCH = /^[\w.][\w./-]*$/;

const git = (repo, args) => execFileSync('git', ['-C', repo, ...args], {
  encoding: 'utf8', timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
});

function readTrunk({ repo, branch, since, until }) {
  try {
    let ref = branch;
    if (!ref) {
      try { git(repo, ['rev-parse', '--verify', '-q', 'origin/develop']); ref = 'develop'; } catch { ref = 'main'; }
    }
    if (!VALID_BRANCH.test(ref)) throw new Error(`invalid branch: ${ref}`);
    git(repo, ['fetch', '-q', 'origin', ref]);
    const out = git(repo, ['log', `origin/${ref}`, '--first-parent', `--since=${since}`, `--until=${until}`, '--format=%h%x09%s']);
    const trunk = out.split('\n').filter(Boolean).map((line) => {
      const [sha, ...rest] = line.split('\t');
      const title = rest.join('\t');
      const prs = [...title.matchAll(/\(#(\d+)\)/g)];
      return { sha, title, pr: prs.length ? Number(prs.at(-1)[1]) : null };
    });
    return { trunk, warning: null };
  } catch (err) {
    return { trunk: [], warning: `couldn't read the git trunk: ${String(err.message ?? err).split('\n')[0]}` };
  }
}

export function buildSummary({ project, since, until, repo = process.cwd(), branch }) {
  const start = Date.parse(since);
  const end = Date.parse(until);
  const inside = (iso) => {
    const t = Date.parse(iso);
    return Number.isFinite(t) && t >= start && t <= end;
  };
  const items = state.list('items', project);
  const questions = state.list('questions', project);
  const live = items.filter((i) => !state.isFinalStage(i.stage));
  const linesOf = (i) => i.history ?? [];

  const delivered = items.filter((i) => i.delivery && inside(i.delivery.at))
    .map((i) => ({ id: i.id, title: i.title, outcome: i.delivery.outcome, result: i.delivery.result, next: i.delivery.next, pr: i.pr ?? null }));

  const moved = [];
  const noMovement = [];
  for (const i of live) {
    const h = linesOf(i);
    const first = h.findIndex((l) => inside(l.at));
    if (first < 0) { noMovement.push(i); continue; }
    const last = h.findLastIndex((l) => inside(l.at));
    moved.push({ id: i.id, title: i.title, from: first > 0 ? h[first - 1].stage : null, to: h[last].stage });
  }

  const reasonOf = (i) => {
    const q = questions.findLast((p) => p.status === 'open' && String(p.item).toUpperCase() === i.id.toUpperCase());
    return q ? `open question ${state.label(project, q.id)}` : null;
  };
  const stopped = [];
  for (const i of noMovement) {
    const reason = reasonOf(i);
    if (reason) stopped.push({ id: i.id, title: i.title, stage: i.stage, reason });
    else if (i.session) stopped.push({ id: i.id, title: i.title, stage: i.stage, reason: 'no movement' });
  }
  const noOwner = live.filter((i) => !i.session).map((i) => ({ id: i.id, title: i.title }));

  const reused = [];
  for (const i of items) {
    if (!i.session || !linesOf(i).some((l) => l.stage === 'planning' && inside(l.at))) continue;
    const from = items.filter((o) => o.id !== i.id && o.session === i.session && Date.parse(o.createdAt) < Date.parse(i.createdAt)).map((o) => o.id);
    if (from.length) reused.push({ session: i.session, from, to: i.id });
  }

  const ofPeriod = questions.filter((p) => inside(p.createdAt) || inside(p.answeredAt));
  const { trunk, warning } = readTrunk({ repo, branch, since, until });

  return {
    project,
    period: { since, until },
    trunk,
    delivered,
    moved,
    stopped,
    noOwner,
    reused,
    questions: {
      // "Needs you": every open question of the project, also one from before the period (it still waits for the operator)
      open: state.list('questions', project).filter((p) => p.status === 'open'),
      answered: ofPeriod.filter((p) => p.status === 'answered'),
    },
    free: freeOwners(project),
    warnings: warning ? [warning] : [],
  };
}

const sp = (iso) => new Date(Date.parse(iso) - SP_OFFSET_MS).toISOString();
export const timeSP = (iso) => sp(iso).slice(11, 16);
const daySP = (iso) => `${sp(iso).slice(8, 10)}/${sp(iso).slice(5, 7)}`;

export function toMarkdown(r) {
  const { since, until } = r.period;
  const otherDay = daySP(since) !== daySP(until);
  const stamp = (iso) => (otherDay ? `${daySP(iso)} ${timeSP(iso)}` : timeSP(iso));
  const lbl = (id) => state.label(r.project, id);
  const lines = [`## While you were away — ${r.project}`, '', `${stamp(since)} → ${stamp(until)} (SP)`];
  const section = (title, entries) => { if (entries.length) lines.push('', `### ${title}`, ...entries.map((x) => `- ${x}`)); };

  const needs = [
    ...r.questions.open.map((p) => `${lbl(p.id)}: ${p.title}`),
    ...r.noOwner.map((i) => `${lbl(i.id)}: ${i.title} (no owner)`),
  ];
  lines.push('', '### Needs you', ...(needs.length ? needs.map((x) => `- ${x}`) : ['- nothing']));
  section('Merged to trunk', r.trunk.map((t) => `${t.sha} ${t.title}`));
  section('Delivered', r.delivered.map((e) => {
    const extra = [e.result, e.next ? `next: ${e.next}` : null].filter(Boolean).join(' — ');
    return `${lbl(e.id)}: ${e.title} (${e.outcome ?? 'done'})${extra ? ` — ${extra}` : ''}`;
  }));
  section('Moved', r.moved.map((a) => `${lbl(a.id)}: ${a.title} — ${a.from ?? 'start'} → ${a.to}`));
  section('Stopped', r.stopped.map((p) => `${lbl(p.id)}: ${p.title} (${p.stage}) — ${p.reason}`));
  section('Reused sessions', r.reused.map((x) => `${x.session}: ${x.from.map(lbl).join(', ')} → ${lbl(x.to)}`));
  section('Free owners to archive', r.free.map((d) => `${d.session} (${d.items.map(lbl).join(', ')})`));
  section('Warnings', r.warnings);
  return `${lines.join('\n')}\n`;
}
