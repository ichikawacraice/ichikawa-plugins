// Delivers the operator's answer to the right session: the request the prompt-bar mod runs. Callers are Inari,
// the Inari box and the watcher (`deliverPendingAnswers`), which picks up the answer Inari wrote straight into the question file.
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as state from './state.mjs';
import { FRESH_READ_MS, readAppSessions } from './sessions.mjs';

/** The same window as the request on the bar: an answer older than this is left for `questions updates`. */
export const DELIVERY_WINDOW_MS = 30 * 60_000;
export const MARKS_FOLDER = 'delivered-answers';
const MARK_VALID_MS = 24 * 60 * 60_000;

/** A session title that marks the orchestrator; the operator names sessions in either language. */
// Whole word, not part of a hyphenated name: "fix orchestrator-clear hook" is not the orchestrator.
export const ORCHESTRATOR_TITLE = /(?<![\p{L}\d_-])(?:orchestrator|orquestradora)(?![\p{L}\d_-])/iu;

const isAppSession = (v) => typeof v === 'string' && state.APP_SESSION.test(v);

/** The request the prompt-bar mod runs (docs/contracts.md, `requests/`). */
export function writeRequest(type, session, text = null, fallback = null) {
  const folder = join(state.root(), 'requests');
  mkdirSync(folder, { recursive: true });
  const request = { type, session, text, ...(fallback ? { fallback } : {}), createdAt: new Date().toISOString() };
  writeFileSync(join(folder, `${randomUUID()}.json`), `${JSON.stringify(request, null, 2)}\n`, { flag: 'wx' });
  return request;
}

/**
 * Who gets the answer: the session that asked, if the app shows it open; otherwise (archived, deleted or a question
 * without a session), the project's orchestrator: the recorded one, or the project's open session with "orchestrator"
 * in its title. With a stale app read there is no telling whether the owner lives: it goes to the owner, and the
 * orchestrator is the fallback (the bar tries the fallback if delivery fails). `null` when there is no one to send to:
 * the answer is left for `questions updates`.
 */
export function answerTarget(q, project, app, now = Date.now()) {
  const fresh = app.readAt !== null && now - app.readAt <= FRESH_READ_MS;
  const open = app.sessions.filter((s) => !s.archived);
  const isOpen = (id) => open.some((s) => s.sessionId === id);
  const recorded = state.orchestratorOf(project);
  const byTitle = open.find((s) => s.project === project && ORCHESTRATOR_TITLE.test(s.title))?.sessionId ?? null;
  const orchestrator = fresh ? ((recorded && isOpen(recorded) ? recorded : null) ?? byTitle) : (recorded ?? byTitle);
  const owner = isAppSession(q.session) ? q.session : null;
  if (owner && (!fresh || isOpen(owner))) return { session: owner, owner: true, fallback: orchestrator !== owner ? orchestrator : null };
  return orchestrator ? { session: orchestrator, owner: owner === orchestrator, fallback: null } : null;
}

const textForOwner = (q, answer) => `${q.id} · question opened by this session («${q.title}»), operator's answer via Inari: ${answer}`;

function textForOrchestrator(q, project, answer) {
  const from = q.session ? `by session ${q.session}, which is no longer open` : 'with no recorded session';
  const item = q.item ? ` (item ${state.label(project, q.item)})` : '';
  return `${state.label(project, q.id)} · operator's answer via Inari to the question «${q.title}»${item}, opened ${from}: ${answer}\n`
    + "The owner won't receive it: act on this decision (resume the item with another owner, or carry on yourself) or tell the operator there is nothing to do. Then run `questions updates` to mark it read.";
}

/** Writes the request the bar delivers; the session may have cleared after asking, so the text carries the title. */
export function deliverAnswer(q, project, answer, app, now = Date.now()) {
  const target = answerTarget(q, project, app, now);
  if (!target) return null;
  const text = target.owner ? textForOwner(q, answer) : textForOrchestrator(q, project, answer);
  const fallback = target.fallback ? { session: target.fallback, text: textForOrchestrator(q, project, answer) } : null;
  return writeRequest('reply', target.session, text, fallback);
}

/** Identifies an answer: answering the same question again (another `answeredAt`) is another delivery. */
export const answerKey = (q) => createHash('sha256').update(`${q.answeredAt}\n${q.answer}`).digest('hex').slice(0, 16);

const pending = (q, now) => {
  // The id becomes the mark's file name: only the kit's format, no paths.
  if (typeof q.id !== 'string' || !/^Q\d+$/.test(q.id)) return false;
  if (q.status !== 'answered' || q.read !== false) return false;
  if (typeof q.answer !== 'string' || !q.answer.trim()) return false;
  const at = Date.parse(q.answeredAt);
  return !Number.isNaN(at) && now - at <= DELIVERY_WINDOW_MS;
};

/** Deletes marks older than a day: the delivery window is 30 min, after that the mark decides nothing. */
function cleanMarks(now) {
  const base = join(state.root(), MARKS_FOLDER);
  let projects = [];
  try { projects = readdirSync(base); } catch { return; }
  for (const project of projects) {
    let names = [];
    try { names = readdirSync(join(base, project)); } catch { continue; }
    for (const name of names) {
      const path = join(base, project, name);
      try { if (now - statSync(path).mtimeMs > MARK_VALID_MS) rmSync(path, { force: true }); } catch { /* another round already deleted it */ }
    }
  }
}

/**
 * Delivers the answer someone else (Inari) wrote into the question file (`answered`, `read: false`, within the window).
 * Never writes the question: Inari writes it by temp+rename and a rewrite of ours could erase its answer.
 * The mark (`wx`) comes before the request: two programs in the same round deliver at most once.
 * `records`: those from `state.records()`, read once by `count`. Returns the delivered labels.
 */
export function deliverPendingAnswers(now = Date.now(), app = null, records = state.records()) {
  const delivered = [];
  for (const { project, questions } of records) {
    if (!/^[\w.-]+$/.test(project)) continue;
    for (const q of questions) {
      try {
        if (!pending(q, now)) continue;
        app ??= readAppSessions(state.root());
        const target = answerTarget(q, project, app, now);
        if (!target) continue;
        const folder = join(state.root(), MARKS_FOLDER, project);
        mkdirSync(folder, { recursive: true });
        const key = answerKey(q);
        const mark = { id: q.id, key, session: target.session, at: new Date(now).toISOString() };
        try {
          writeFileSync(join(folder, `${q.id}-${key}.json`), `${JSON.stringify(mark, null, 2)}\n`, { flag: 'wx' });
        } catch (err) {
          if (err.code === 'EEXIST') continue;
          throw err;
        }
        deliverAnswer(q, project, q.answer, app, now);
        delivered.push(state.label(project, q.id));
      } catch (e) {
        process.stderr.write(`delivery: ${project}/${q.id}: ${e.message}\n`);
      }
    }
  }
  cleanMarks(now);
  return delivered;
}
