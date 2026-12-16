// The 7-day cleanup: deletes answered or dismissed questions and items in a final stage that went past the deadline,
// and what only serves them (cost, brief, requests, warnings). When in doubt (unreadable date, unknown status), it stays.
import { existsSync, readdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as state from './state.mjs';
import * as away from './away.mjs';

export const CLEANUP_DAYS = 7;
const DEADLINE_MS = CLEANUP_DAYS * 24 * 60 * 60 * 1000;
const FINAL_QUESTION_STATUSES = ['answered', 'dismissed'];

/**
 * The newest readable date went past the deadline (none readable: it stays). What is from `protectedSince` on stays too:
 * it belongs to the away period that the return summary will still report.
 */
const pastDeadline = (dates, now, protectedSince) => {
  const t = Math.max(...dates.map((d) => Date.parse(d ?? '')).filter(Number.isFinite));
  return Number.isFinite(t) && now - t > DEADLINE_MS && t < protectedSince;
};

export const questionExpired = (q, now = Date.now(), protectedSince = Infinity) =>
  FINAL_QUESTION_STATUSES.includes(q?.status) && pastDeadline([q.updatedAt], now, protectedSince);

/** Counts from the last change: an item reopened and closed again doesn't expire by its old delivery. */
export const itemExpired = (i, now = Date.now(), protectedSince = Infinity) =>
  Boolean(i) && state.isFinalStage(i.stage) && pastDeadline([i.delivery?.at, i.updatedAt], now, protectedSince);

/** Since when the project keeps everything: away mode on, or the period whose summary hasn't gone out yet. */
function protectedSince(project, now) {
  const dates = [state.readAway()?.since, away.pending(project, now)?.since]
    .map((d) => Date.parse(d ?? '')).filter(Number.isFinite);
  return dates.length ? Math.min(...dates) : Infinity;
}

const warn = (path, err) => process.stderr.write(`cleanup: ${path}: ${err.message}\n`);

/** Deletes the file; returns whether it deleted. An error goes to stderr and the round goes on. */
function remove(path) {
  try {
    if (!existsSync(path)) return false;
    rmSync(path, { force: true });
    return true;
  } catch (err) {
    warn(path, err);
    return false;
  }
}

const namesIn = (folder) => { try { return readdirSync(folder); } catch { return []; } };

/** The `<prefix><n>.json` records of the folder and of `archive/`, with each one's path. */
function records(collection, project) {
  const prefix = state.PREFIX[collection];
  const folder = state.folderOf(collection, project);
  return [folder, join(folder, state.ARCHIVE_FOLDER)].flatMap((dir) => namesIn(dir)
    .filter((n) => state.numberOf(n, prefix) !== null)
    .map((n) => ({ id: n.slice(0, -'.json'.length), path: join(dir, n), data: state.readJson(join(dir, n)) })));
}

function removeIfEmpty(folder) {
  try { if (!namesIn(folder).length) rmdirSync(folder); } catch { /* doesn't exist or isn't empty */ }
}

/** Regular files in the folder with an mtime older than 7 days. */
function oldFiles(folder, now) {
  return namesIn(folder).map((n) => join(folder, n)).filter((c) => {
    try {
      const s = statSync(c);
      return s.isFile() && now - s.mtimeMs > DEADLINE_MS;
    } catch { return false; }
  });
}

const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The name cites the label when it contains it followed by a non-digit or the end (`IZA-F2` doesn't match `IZA-F21`). */
const cites = (name, label) => new RegExp(`${escape(label)}(?!\\d)`, 'i').test(name);

/**
 * Deletes what went past 7 days. Records both collections' numbering mark before deleting, so the next id doesn't
 * come back. Returns how much of each thing it deleted.
 */
export function cleanup(now = Date.now()) {
  const r = { questions: 0, items: 0, costs: 0, briefs: 0, requests: 0, warnings: 0 };
  const projects = state.projects();
  const kept = []; // labels of every item that stays on disk: its brief stays
  const root = state.root();

  for (const project of projects) {
    state.saveNumbering('questions', project);
    state.saveNumbering('items', project);
    const since = protectedSince(project, now);

    for (const { path, data } of records('questions', project)) {
      if (questionExpired(data, now, since) && remove(path)) r.questions += 1;
    }
    for (const { id, path, data } of records('items', project)) {
      if (itemExpired(data, now, since) && remove(path)) {
        r.items += 1;
        if (remove(join(root, 'cost', project, `${id}.json`))) r.costs += 1;
      } else {
        kept.push(state.label(project, id));
      }
    }
    for (const collection of ['questions', 'items']) removeIfEmpty(join(state.folderOf(collection, project), state.ARCHIVE_FOLDER));
  }

  for (const dir of namesIn(join(root, 'briefs'))) {
    const folder = join(root, 'briefs', dir);
    for (const path of oldFiles(folder, now).filter((c) => c.endsWith('.md'))) {
      const name = path.slice(folder.length + 1);
      if (!kept.some((v) => cites(name, v)) && remove(path)) r.briefs += 1;
    }
  }

  for (const sub of ['', 'taken', 'failed']) {
    for (const c of oldFiles(join(root, 'requests', sub), now)) if (remove(c)) r.requests += 1;
  }
  for (const c of oldFiles(join(root, 'area-warnings'), now)) if (remove(c)) r.warnings += 1;

  return r;
}
