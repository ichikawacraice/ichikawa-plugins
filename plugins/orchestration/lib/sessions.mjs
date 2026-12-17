// The active sessions (what the session start and the bar read): each live item with its owner session, the status by
// urgency and the pipeline; plus open sessions without an item. The live status comes from `app-sessions.json`, which the
// bar writes every minute from the app's `list_sessions` (only the app sees it). All pure, except `readAppSessions`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_SESSION } from './state.mjs';

export const APP_FILE = 'app-sessions.json';
/** An app read older than this decides nothing: only its age is reported. */
export const FRESH_READ_MS = 3 * 60_000;
/** An owner not running for longer than this, with no open question, counts as stopped. */
export const STOPPED_AFTER_MS = 30 * 60_000;

/**
 * From most urgent for the operator to least (the old kit's order, without a merge queue). `needs-closing` (the owner
 * archived itself with the PR merged and didn't record the delivery) goes last; `no-owner` isn't a card: it goes to the
 * project's queue (ICH-F52).
 */
export const STATUS_ORDER = ['waiting', 'stopped', 'in-pr', 'reviewing', 'working', 'needs-closing'];
export const STATUS_LABEL = { waiting: 'waiting on you', stopped: 'stopped', 'in-pr': 'in PR', reviewing: 'in review', working: 'working', 'needs-closing': 'needs closing', 'no-owner': 'queued · no owner' };
const PIPELINE = ['planning', 'execution', 'review', 'PR', 'delivered'];
const PIPELINE_POSITION = { planning: 0, execution: 1, review: 2, pr: 3 };

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const idNumber = (id) => Number(/(\d+)$/.exec(String(id ?? ''))?.[1] ?? Number.MAX_SAFE_INTEGER);

/**
 * A folder's project: a worktree at `<repo>/.claude/worktrees/<name>` counts as `<repo>`; otherwise, the last name.
 * A Windows folder (`C:\…\repo`) works the same.
 */
export function projectOfFolder(cwd) {
  const t = text(cwd);
  if (!t) return null;
  return t.replace(/\\/g, '/').replace(/\/+$/, '').replace(/\/\.claude\/worktrees\/[^/]+$/, '').split('/').pop() || null;
}

/** One session from the file, without trusting it: anything without a `sessionId` is left out. */
function parseSession(o) {
  if (!o || typeof o !== 'object') return null;
  const id = text(o.sessionId);
  if (!id) return null;
  return {
    sessionId: id,
    title: text(o.title) ?? id,
    project: projectOfFolder(o.originCwd ?? o.cwd),
    archived: o.isArchived === true,
    running: o.isRunning === true,
    pr: Number.isInteger(o.prNumber) && o.prNumber > 0 ? o.prNumber : null,
    prState: text(o.prState),
    lastActivity: text(o.lastActivityAt) && !Number.isNaN(Date.parse(o.lastActivityAt)) ? o.lastActivityAt : null,
    link: /^claude:\/\/[\w./-]+$/.test(String(o.link ?? '')) ? o.link : null,
  };
}

/** What the bar wrote: `{ readAt (ms), sessions }`, or `{ error }` when there's no file or it can't be read. */
export function readAppSessions(root) {
  let raw;
  try { raw = JSON.parse(readFileSync(join(root, APP_FILE), 'utf8')); } catch (err) {
    return { readAt: null, sessions: [], error: err?.code === 'ENOENT' ? 'no-file' : 'unreadable' };
  }
  const readAt = Date.parse(raw?.readAt);
  if (!Array.isArray(raw?.sessions) || Number.isNaN(readAt)) return { readAt: null, sessions: [], error: 'unreadable' };
  return { readAt, sessions: raw.sessions.map(parseSession).filter(Boolean), error: null };
}

/** The dots: done, now and todo. */
export function pipeline(stage) {
  const pos = PIPELINE_POSITION[stage] ?? 0;
  return PIPELINE.map((name, i) => ({ name, status: i < pos ? 'done' : i === pos ? 'now' : 'todo' }));
}

const STAGE_ORDER = ['planning', 'execution', 'review', 'pr'];

/** `under 1 min`, `7 min`, `1 h 5 min`, `1 d 2 h`: the time of a stage, without seconds. */
export function duration(ms) {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return 'under 1 min';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  return h % 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${Math.floor(h / 24)} d`;
}

/**
 * How long the item spent in each stage, from the `history` that `questions item stage` records (ICH-F39): a stage that
 * comes back adds up, the last one counts until `now`. An item older than the record: `noRecord`, only with the total since creation.
 */
export function stageTimes(item, now) {
  const created = Date.parse(item?.createdAt ?? '');
  const marks = (Array.isArray(item?.history) ? item.history : [])
    .map((h) => ({ stage: h?.stage, at: Date.parse(h?.at ?? '') }))
    .filter((h) => STAGE_ORDER.includes(h.stage) && Number.isFinite(h.at));
  const totalSince = Math.min(...[created, marks[0]?.at].filter(Number.isFinite));
  const totalMs = Number.isFinite(totalSince) ? Math.max(0, now - totalSince) : null;
  if (!marks.length) return { stages: [], totalMs, noRecord: true };
  const sum = new Map();
  marks.forEach((m, n) => sum.set(m.stage, (sum.get(m.stage) ?? 0) + Math.max(0, (marks[n + 1]?.at ?? now) - m.at)));
  const current = marks.at(-1).stage;
  const stages = STAGE_ORDER.filter((e) => sum.has(e)).map((stage) => ({ stage, ms: sum.get(stage), now: stage === current }));
  return { stages, totalMs, noRecord: false };
}

const parseProgress = (a) => (a && (text(a.done) || text(a.remaining)) ? { done: text(a.done), remaining: text(a.remaining), at: text(a.at) } : null);

/**
 * A live item's status, by the first rule that matches: the person before the owner, the owner before the stage. No owner is
 * queue, not work. An owner archived with the PR merged isn't stopped: the item needs closing, and the card says only what was
 * measured (the PR is the session's last one, which may not be the item's, as in reused sessions).
 */
export function itemStatus(item, session, questions, { fresh, now }) {
  if (questions.length) return { status: 'waiting', reason: null };
  if (!item.session) return { status: 'no-owner', reason: null };
  if (fresh) {
    if (session?.archived && session.prState === 'MERGED') return { status: 'needs-closing', reason: `The owner was archived with PR #${session.pr} merged, without recording the delivery.` };
    if (session?.archived) return { status: 'stopped', reason: 'The owner was archived without recording the delivery.' };
    if (!session) return { status: 'stopped', reason: 'The owner session is not open in the app.' };
    const quiet = session.lastActivity ? now - Date.parse(session.lastActivity) : 0;
    if (!session.running && quiet > STOPPED_AFTER_MS) return { status: 'stopped', reason: 'No movement: the owner ended its turn without delivering.' };
  }
  if (item.stage === 'pr') return { status: 'in-pr', reason: null };
  if (item.stage === 'review') return { status: 'reviewing', reason: null };
  return { status: 'working', reason: null };
}

const urgency = (s) => STATUS_ORDER.indexOf(s.status);

/**
 * The sessions per project. `items` and `questions` are `[{ project, i }]` and `[{ project, q }]` (only live ones and open ones);
 * `app` is `readAppSessions`; `projects`, the ones the kit knows (sessions without an item only show up in them).
 * Returns `{ groups: [{ project, sessions, queue, others }], total, inProgress, sought, readAt, fresh, error }`: `queue` is
 * the items without an owner; `inProgress`, the cards minus the needs-closing ones; `sought`, the owners with an app id that
 * aren't in the file, for the bar to ask about.
 */
export function pageSessions({ items, questions, app, projects, prefix = () => null, now = Date.now() }) {
  const fresh = app.readAt !== null && now - app.readAt <= FRESH_READ_MS;
  const fromApp = new Map(app.sessions.map((s) => [s.sessionId, s]));
  // The id recorded on the item may not match the app's (recorded with the transcript id, or the owner was reopened):
  // then the open session of the same project whose title starts with the item's code (`IZA-F48 · …`) counts.
  const bySessionOrTitle = (project, i) => {
    const recorded = i.session ? fromApp.get(i.session) ?? null : null;
    if (recorded && !recorded.archived) return recorded;
    const pre = prefix(project);
    if (!pre || !i.id) return recorded;
    const code = new RegExp(`^${pre}-${i.id}(?!\\d)`, 'i');
    return app.sessions.find((s) => !s.archived && s.project === project && code.test(s.title)) ?? recorded;
  };
  const owners = new Set();
  const sought = new Set();
  const byProject = new Map();
  const group = (project) => {
    if (!byProject.has(project)) byProject.set(project, { project, sessions: [], queue: [], others: [] });
    return byProject.get(project);
  };
  for (const { project, i } of items) {
    const session = bySessionOrTitle(project, i);
    const pr = i.pr ?? session?.pr ?? null;
    if (i.session) owners.add(i.session);
    if (session) owners.add(session.sessionId);
    const mine = questions.filter(({ project: pj, q }) => pj === project && ((i.id && q.item === i.id) || (i.session && q.session === i.session))).map(({ q }) => q);
    const { status, reason } = itemStatus(session && !i.session ? { ...i, session: session.sessionId } : i, session, mine, { fresh, now });
    if (status === 'no-owner') {
      group(project).queue.push({ item: i.id, title: i.title ?? i.id, stage: i.stage ?? null, createdAt: i.createdAt ?? null });
      continue;
    }
    if (!session && APP_SESSION.test(i.session ?? '')) sought.add(i.session);
    group(project).sessions.push({
      item: i.id, title: i.title ?? i.id, stage: i.stage ?? null, status, reason,
      running: fresh && session?.running === true,
      pr, prState: pr && session?.pr === pr ? session.prState : null,
      lastActivity: session?.lastActivity ?? null, link: session?.link ?? null,
      questions: mine.map((q) => ({ id: q.id, title: q.title ?? null })),
      pipeline: pipeline(i.stage),
      progress: parseProgress(i.progress), times: stageTimes(i, now),
    });
  }
  const known = new Set(projects);
  for (const s of app.sessions) {
    if (s.archived || owners.has(s.sessionId) || !known.has(s.project)) continue;
    group(s.project).others.push({ title: s.title, running: fresh && s.running, lastActivity: s.lastActivity, link: s.link });
  }
  const groups = [...byProject.values()];
  for (const g of groups) {
    g.sessions.sort((a, b) => urgency(a) - urgency(b) || idNumber(a.item) - idNumber(b.item));
    g.queue.sort((a, b) => idNumber(a.item) - idNumber(b.item));
    g.others.sort((a, b) => (b.lastActivity ?? '').localeCompare(a.lastActivity ?? ''));
  }
  // The group with the most urgent card goes up; with only item-less sessions, to the end; between equals, the name.
  const top = (g) => (g.sessions.length ? urgency(g.sessions[0]) : STATUS_ORDER.length);
  groups.sort((a, b) => top(a) - top(b) || a.project.localeCompare(b.project));
  const total = groups.reduce((n, g) => n + g.sessions.length + g.queue.length + g.others.length, 0);
  const inProgress = groups.reduce((n, g) => n + g.sessions.filter((x) => x.status !== 'needs-closing').length, 0);
  return { groups, total, inProgress, sought: [...sought].sort(), readAt: app.readAt, fresh, error: app.error };
}
