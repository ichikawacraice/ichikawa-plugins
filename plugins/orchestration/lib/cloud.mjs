// A cloud owner's delivery reaches the Mac through the PR (ICH-F70, contract in docs/contracts.md): in the cloud,
// `questions item deliver` puts a `<!-- kit-delivery {json} -->` block in the PR body; on the Mac, the watcher's round
// reads the recent PRs of each project with an open item and records the delivery on the item.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import * as state from './state.mjs';

const MARKER = 'kit-delivery';
const VERSION = 2;
const BLOCK = new RegExp(`<!-- ${MARKER}\\n([\\s\\S]*?)\\n-->`, 'g');
/** Below the 20 s deadline the bar gives the watcher, with room for the rest of the round. */
const GH_TIMEOUT_MS = 8_000;
/** One query per project every 5 min: the delivery arrives up to 5 min later, for ~12 `gh` calls/h per project. */
export const IMPORT_INTERVAL_MS = 5 * 60 * 1000;
/** The most recent PRs of each project the watcher searches for the delivery. */
const PRS_READ = 30;
const TEXT_LIMIT = 4_000;
const PROJECTS_PER_ROUND = 1;
export const OUTCOMES = { delivered: 'done', partial: 'done', stopped: 'stopped' };
const IMPORT_FILE = 'cloud-import.json';

/** A Claude Code on the web session: the environment carries `CLAUDE_CODE_REMOTE=true`. */
export const inCloud = (env = process.env) => env.CLAUDE_CODE_REMOTE === 'true';

/** The block the PR carries; `>` becomes `>` so `-->` never shows up inside the comment. */
export function deliveryBlock({ item, prefix, pr, delivery }) {
  const json = JSON.stringify({ version: VERSION, item, prefix: prefix ?? null, pr: pr ?? null, delivery }).replace(/>/g, '\\u003e');
  return `<!-- ${MARKER}\n${json}\n-->`;
}

const text = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, TEXT_LIMIT) : null);

/** Validates what came from outside (the PR body): returns the clean delivery or `null`. */
function validate(b) {
  if (b?.version !== VERSION || !/^F\d+$/.test(b.item ?? '')) return null;
  const d = b.delivery;
  if (!OUTCOMES[d?.outcome] || !text(d.result)) return null;
  const delivery = {
    outcome: d.outcome, result: text(d.result), measured: text(d.measured), notMeasured: text(d.notMeasured),
    next: Array.isArray(d.next) ? d.next.map(text).filter(Boolean) : [], at: text(d.at),
  };
  return { item: b.item, prefix: typeof b.prefix === 'string' ? b.prefix : null, pr: Number.isInteger(b.pr) ? b.pr : null, delivery };
}

/** The body's valid blocks; malformed ones are left out. */
export function readBlocks(body) {
  const found = [];
  for (const m of String(body ?? '').matchAll(BLOCK)) {
    try { const b = validate(JSON.parse(m[1])); if (b) found.push(b); } catch { /* unreadable block: ignore */ }
  }
  return found;
}

/** The body with the item's block: replaces the one already there for it, or appends at the end. */
export function bodyWithBlock(body, block, item) {
  const base = String(body ?? '');
  let replaced = false;
  const next = base.replace(BLOCK, (whole, json) => {
    try { if (JSON.parse(json).item !== item) return whole; } catch { return whole; }
    if (replaced) return '';
    replaced = true;
    return block;
  });
  if (replaced) return next;
  return base.trim() ? `${base.trimEnd()}\n\n${block}\n` : `${block}\n`;
}

export function runGh(args, cwd) {
  return execFileSync('gh', args, {
    cwd, encoding: 'utf8', timeout: GH_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Puts the block in the PR body. A `gh` failure is thrown with the block, so the owner can paste it via the GitHub MCP. */
export function publishToPr(pr, block, item, gh = runGh) {
  try {
    const body = JSON.parse(gh(['pr', 'view', String(pr), '--json', 'body'])).body;
    gh(['pr', 'edit', String(pr), '--body', bodyWithBlock(body, block, item)]);
  } catch (e) {
    const reason = String(e.stderr || e.message).trim().split('\n')[0];
    throw new Error(`couldn't put the delivery on PR #${pr} (${reason}). Put this block at the end of the PR body (GitHub MCP) and check:\n${block}`);
  }
}

/** A delivery from the cloud: `at` is the import time (the orchestrator's updates compare against it). */
function saveImported(project, item, block, pr, now) {
  const delivery = { ...block.delivery, cloudAt: block.delivery.at, at: new Date(now).toISOString(), origin: 'cloud' };
  const stage = OUTCOMES[delivery.outcome];
  const history = [...(Array.isArray(item.history) ? item.history : []), { stage, at: delivery.at }];
  state.update('items', project, item.id, { stage, history, delivery, pr }, new Date(now));
}

/**
 * Reads the recent PRs of each project that has an open item without a delivery and a known folder, at most once
 * every 5 min, and records the blocks' delivery. Returns the imported labels. A `gh` failure goes to stderr, never
 * brings the watcher down.
 */
export function importFromCloud(records, { now = Date.now(), gh = runGh } = {}) {
  const path = join(state.root(), IMPORT_FILE);
  const marks = state.readJson(path) ?? {};
  const imported = [];
  let changed = false;
  const due = [];
  for (const { project, items } of records) {
    const open = new Map(items.filter((i) => !state.isFinalStage(i.stage) && !i.delivery).map((i) => [i.id, i]));
    const folder = state.repoFolder(project);
    if (!open.size || !folder) continue;
    const last = Date.parse(marks[project] ?? '');
    if (Number.isFinite(last) && now >= last && now - last < IMPORT_INTERVAL_MS) continue;
    due.push({ project, open, folder, last: Number.isFinite(last) ? last : 0 });
  }
  // One project per round, the one waiting longest: the round fits the bar's deadline with any number of projects.
  for (const { project, open, folder } of due.sort((a, b) => a.last - b.last).slice(0, PROJECTS_PER_ROUND)) {
    marks[project] = new Date(now).toISOString();
    changed = true;
    let prs;
    try {
      prs = JSON.parse(gh(['pr', 'list', '--state', 'all', '--limit', String(PRS_READ), '--json', 'number,body'], folder));
    } catch (e) {
      process.stderr.write(`cloud: ${project}: ${String(e.stderr || e.message).trim().split('\n')[0]}\n`);
      continue;
    }
    for (const pr of Array.isArray(prs) ? prs : []) {
      for (const b of readBlocks(pr?.body)) {
        const item = open.get(b.item);
        if (!item || (b.prefix && b.prefix !== state.prefix(project))) continue;
        saveImported(project, item, b, Number(pr.number), now);
        open.delete(b.item);
        imported.push(state.label(project, b.item));
      }
    }
  }
  if (changed) state.writeJson(path, marks);
  return imported;
}
