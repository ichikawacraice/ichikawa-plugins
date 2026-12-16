#!/usr/bin/env node
// `questions`: the questions to the operator and the project's items, one file per record.
// Usage: questions help
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { basename, join, resolve } from 'node:path';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as state from './state.mjs';
import { writeHandoff } from '../hooks/common.mjs';
import * as away from './away.mjs';
import { itemCost, formatCost } from './cost.mjs';
import { areaFromPlan, normalizeArea } from './area.mjs';
import { readAppSessions, pageSessions } from './sessions.mjs';
import { cleanup } from './cleanup.mjs';
import { deliverPendingAnswers } from './answers.mjs';
import { consumeBoxAnswers, writeCard, clearCard } from './inari-box.mjs';
import { OUTCOMES, deliveryBlock, inCloud, importFromCloud, publishToPr } from './cloud.mjs';

const STAGES = new Set(['planning', 'execution', 'review', 'pr', 'done', 'stopped', 'dismissed']);

/** What the cleanup deleted, in one line: `deleted: N questions, M items (plus …)`, or `nothing to clean`. */
function cleanupSummary(r) {
  const total = Object.values(r).reduce((a, b) => a + b, 0);
  if (!total) return 'nothing to clean';
  const extras = [['costs', r.costs], ['briefs', r.briefs], ['requests', r.requests], ['warnings', r.warnings]]
    .filter(([, n]) => n > 0).map(([name, n]) => `${n} ${name}`);
  return `deleted: ${r.questions} questions, ${r.items} items${extras.length ? ` (plus ${extras.join(', ')})` : ''}`;
}

const MARK_FILE = 'archived-at.json';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Cleans what is past 7 days at most once every 24 h (the mark is `archived-at.json`); with no mark or an unreadable one, now. */
function cleanupOncePerDay(now = Date.now()) {
  const path = join(state.root(), MARK_FILE);
  const last = Date.parse(state.readJson(path)?.at ?? '');
  if (Number.isFinite(last) && now - last < DAY_MS && now >= last) return;
  cleanup(now);
  state.writeJson(path, { at: new Date(now).toISOString() });
}

const WATCH_FILE = 'watched-at.json';
/**
 * Below the bar's 30 s interval: with one session, every round runs; with 25, one per window. Each round opens every
 * record (~2,600 on 05/12/2026), and with the machine swapping memory to disk each `open` waited seconds (ICH-F65).
 */
const WATCH_WINDOW_MS = 25_000;

/**
 * The watcher's round (ICH-F62): consumes the Inari box, delivers the answers, writes the sought sessions and cleans once a day.
 * The records are read once and serve every routine (ICH-F65); returns them for whoever still counts.
 */
function watcherRound() {
  consumeFromBox();
  const records = state.records();
  try { deliverPendingAnswers(Date.now(), null, records); } catch (e) { process.stderr.write(`delivery: ${e.message}\n`); }
  try { writeSoughtFromItems(records); } catch (e) { process.stderr.write(`sought: ${e.message}\n`); }
  try { cleanupOncePerDay(); } catch (e) { process.stderr.write(`cleanup: ${e.message}\n`); }
  return records;
}

/** Writes `sought-sessions.json`: the owners of live items the app didn't list, so the bar asks about them. */
function writeSoughtFromItems(records, now = Date.now()) {
  const items = [];
  const questions = [];
  for (const r of records) {
    for (const q of r.questions) if (q.status === 'open') questions.push({ project: r.project, q });
    for (const i of r.items) if (!state.isFinalStage(i.stage)) items.push({ project: r.project, i });
  }
  const page = pageSessions({ items, questions, app: readAppSessions(state.root()), projects: records.map((r) => r.project), prefix: state.prefix, now });
  state.writeSought(page.sought, new Date(now));
}

const HELP = `questions — questions to the operator and the project's items

  questions new --title T --case C --if-undecided S --recommendation R [--item F7] [--session local_…]
  questions answer Q12 "answer"             records the answer given in the chat (accepts Q12 or ICH-Q12)
  questions dismiss Q12
  questions list [--all] [--json]           this project's open ones (--all: answered ones too)
  questions updates                         answers given in Inari not read yet (and marks them read)
  questions count                           how many are open across all projects (and runs the watcher's round)
  questions watch                           the bar watcher's round, one per 25 s for the whole machine; prints nothing
  questions item new "title" [--session local_…]
  questions item stage F7 <${[...STAGES].join('|')}> [--pr N] [--session local_…] [--done D] [--remaining R]
  questions item progress F7 --done "what is done" --remaining "what is left"   the summary the session card shows
  questions item area F7 [--files "a.ts,src/b/" | --from-plan docs/plans/x.md]   the area the item will touch (no option: shows it)
  questions item deliver F7 --outcome <delivered|partial|stopped> --result R
            [--measured M] [--not-measured N] [--next P ...] [--pr N]
                                            the owner records it when done, right before archiving itself
                                            in the cloud (CLAUDE_CODE_REMOTE=true): --pr required, the delivery goes to the PR body
  questions item list [--json]              the open items (delivered ones don't show)
  questions item show F7 [--json]           one item, delivered or not: stage, delivery outcome and PR
  questions cost [F7] [--json]              the measured cost per item (token-equivalents), largest first; with an id, per model
  questions role <orchestrator|none> --session-id ID   marks this session's role (the ID comes from the session start)
  questions hand-off-role --session-id ID   right before /clear: the next session in this folder inherits the role
  questions prefix [SIG] [--all]            the project's prefix (IZA in IZA-F3); with SIG, changes it; --all lists all
  questions archive                         deletes answered or dismissed questions, and finished deliveries, older than 7 days (count does it once a day)
  questions away [on|off]                   away mode: status, turn on or off (by: chat)
  questions away free [--json]              the free owners (sessions with no live item) and the items they delivered
  questions away summary [--md] [--since ISO --until ISO]   what happened in the pending period (or the given one)
  questions away delivered                  marks the pending summary as delivered

Ids: F7 or ICH-F7, Q12 or ICH-Q12. With the prefix and without --project, the prefix picks the project.
Common option: --project <name> (default: the main repository's folder).`;

const OPTIONS = {
  title: { type: 'string' }, case: { type: 'string' }, 'if-undecided': { type: 'string' },
  recommendation: { type: 'string' }, item: { type: 'string' }, session: { type: 'string' },
  project: { type: 'string' }, all: { type: 'boolean' }, json: { type: 'boolean' },
  pr: { type: 'string' },
  outcome: { type: 'string' }, result: { type: 'string' }, measured: { type: 'string' },
  'not-measured': { type: 'string' }, next: { type: 'string', multiple: true }, 'session-id': { type: 'string' },
  done: { type: 'string' }, remaining: { type: 'string' },
  files: { type: 'string' }, 'from-plan': { type: 'string' },
  md: { type: 'boolean' }, since: { type: 'string' }, until: { type: 'string' },
};

const ROLES = new Set(['orchestrator', 'none']);

function markRole(role, sessionId, project) {
  if (!ROLES.has(role) || !/^[\w-]{8,80}$/.test(sessionId ?? '')) throw new Error('usage: questions role <orchestrator|none> --session-id ID');
  const folder = join(state.root(), 'roles');
  const marker = join(folder, sessionId);
  if (role === 'none') { rmSync(marker, { force: true }); return 'role removed'; }
  mkdirSync(folder, { recursive: true });
  writeFileSync(marker, `${role}\n`);
  // The app session receives the Inari answers whose owner was archived.
  const inApp = state.saveOrchestrator(project, state.currentAppSession());
  return `role: ${role}${inApp ? '' : " (outside the app: answers from archived owners won't have anywhere to go)"}`;
}

/**
 * Splits `IZA-F3` into local id and project. Without a prefix, the default project applies; with a prefix and without
 * --project, the prefix picks the project; with --project, the prefix must be its own.
 */
function resolveId(text, kind, v, fallback) {
  const s = state.splitId(text);
  if (!s || s.id[0] !== kind) throw new Error(`invalid id: ${text} (use ${kind}3 or ${state.prefix(fallback)}-${kind}3)`);
  if (!s.prefix || state.prefix(fallback) === s.prefix) return { id: s.id, project: fallback };
  const owners = state.projectsWithPrefix(s.prefix);
  const read = `${s.prefix}-${s.id}`;
  if (v.project) throw new Error(`${read} belongs to ${owners.join(' or ') || 'another project'}, not ${v.project}`);
  if (owners.length === 1) return { id: s.id, project: owners[0] };
  if (!owners.length) throw new Error(`no project with the prefix ${s.prefix}`);
  throw new Error(`the prefix ${s.prefix} belongs to ${owners.join(' and ')}: use --project, or change one with \`questions prefix\``);
}

function warnIfClashes(project) {
  const others = state.projectsWithPrefix(state.prefix(project), [project]).filter((p) => p !== project);
  if (others.length) process.stderr.write(`questions: the prefix ${state.prefix(project)} clashes with ${others.join(', ')}; change it with \`questions prefix XYZ --project ${project}\`\n`);
}

function cmdPrefix(args, v, project, out) {
  if (args[0]) { out(`${project}: ${state.savePrefix(project, args[0])}`); return 0; }
  if (!v.all) { out(state.prefix(project)); return 0; }
  const all = [...new Set([...state.projects(), project])].sort();
  const configured = state.configuredPrefixes();
  out(all.map((p) => {
    const others = all.filter((o) => o !== p && state.prefix(o) === state.prefix(p));
    const note = others.length ? ` — clashes with ${others.join(', ')}: change it with \`questions prefix XYZ --project ${p}\`` : '';
    return `${state.prefix(p)} · ${p}${configured[p] ? ' (configured)' : ''}${note}`;
  }).join('\n'));
  return 0;
}

/** The stage goes into the history only when it changes: each stage's time comes from it (ICH-F39). */
function withHistory(current, stage, now = new Date()) {
  const history = Array.isArray(current?.history) ? current.history : [];
  if (history.at(-1)?.stage === stage || (!history.length && current?.stage === stage && stage !== 'planning')) return history;
  return [...history, { stage, at: now.toISOString() }];
}

/** The done/remaining summary the owner updates; whatever didn't come stays as it was. */
function withProgress(current, v) {
  if (!v.done?.trim() && !v.remaining?.trim()) return {};
  const before = current?.progress ?? {};
  return { progress: { done: v.done?.trim() || before.done || null, remaining: v.remaining?.trim() || before.remaining || null, at: new Date().toISOString() } };
}

function buildDelivery(v) {
  if (!OUTCOMES[v.outcome]) throw new Error(`--outcome must be ${Object.keys(OUTCOMES).join(', ')}`);
  if (!v.result?.trim()) throw new Error('missing --result: what changed for the user (or, if it stopped, why)');
  return {
    outcome: v.outcome, result: v.result.trim(), measured: v.measured?.trim() || null,
    notMeasured: v['not-measured']?.trim() || null, next: (v.next ?? []).map((p) => p.trim()).filter(Boolean),
    at: new Date().toISOString(),
  };
}

function deliver(id, v, project) {
  if (!id) throw new Error('usage: questions item deliver F7 --outcome <delivered|partial|stopped> --result R');
  const delivery = buildDelivery(v);
  const current = state.read('items', project, id);
  if (!current) return null;
  const fields = { stage: OUTCOMES[v.outcome], history: withHistory(current, OUTCOMES[v.outcome]), delivery, ...(v.pr ? { pr: Number(v.pr) } : {}) };
  return state.update('items', project, id, fields);
}

/**
 * In the cloud the kit's state belongs to the Mac: the delivery travels in the PR body and the Mac's watcher imports it
 * (ICH-F70). Records locally if the item exists here; the PR is required, for any outcome.
 */
function deliverInCloud(text, v, project, out) {
  const pr = Number(v.pr);
  if (!Number.isInteger(pr) || pr <= 0) throw new Error('in the cloud the delivery travels in the PR: pass --pr N (no code? open a draft PR with the plan)');
  const s = state.splitId(text);
  if (!s || s.id[0] !== 'F') throw new Error(`invalid id: ${text} (use F3 or ${state.prefix(project)}-F3)`);
  const it = deliver(s.id, v, project);
  const delivery = it?.delivery ?? buildDelivery(v);
  const prefix = s.prefix ?? state.prefix(project);
  publishToPr(pr, deliveryBlock({ item: s.id, prefix, pr, delivery }), s.id);
  out(`${prefix}-${s.id} — ${delivery.outcome} · delivery on PR #${pr}: the Mac imports it within 5 min`);
  return 0;
}

const line = (project, q) => `${state.label(project, q.id)} · ${q.title}${q.item ? ` (${state.label(project, q.item)})` : ''} — ${q.status}`;
const itemLine = (project, i) => `${state.label(project, i.id)} · ${i.title} — ${i.stage}`;

function requireAll(values, names) {
  const missing = names.filter((n) => !values[n]?.trim());
  if (missing.length) throw new Error(`missing: ${missing.map((n) => `--${n}`).join(', ')}. A question comes whole: the case, what happens if undecided and the recommendation.`);
}

/** Answers given in Inari come in before reading; the box is best effort and never brings the command down. */
function consumeFromBox() {
  try { consumeBoxAnswers(); } catch (e) { process.stderr.write(`inari-box: ${e.message}\n`); }
}

function cmdQuestion(action, args, v, project, out) {
  if (action === 'new') {
    requireAll(v, ['title', 'case', 'if-undecided', 'recommendation']);
    const item = v.item ? resolveId(v.item, 'F', v, project) : null;
    const target = item?.project ?? project;
    // Whoever asks gets the answer: the app session running the command, before the owner recorded on the item.
    const session = v.session ?? state.currentAppSession() ?? (item ? state.read('items', target, item.id)?.session : null) ?? null;
    const q = state.create('questions', target, {
      title: v.title, case: v.case, ifUndecided: v['if-undecided'], recommendation: v.recommendation,
      item: item?.id ?? null, session, status: 'open', answer: null, answeredAt: null,
    });
    writeCard(target, q);
    out(state.label(target, q.id));
    return 0;
  }
  if (action === 'answer' || action === 'dismiss') {
    const [text, answer] = args;
    if (!text) throw new Error(`usage: questions ${action} Q12${action === 'answer' ? ' "answer"' : ''}`);
    if (action === 'answer' && !answer?.trim()) throw new Error("the answer can't be empty");
    const { id, project: target } = resolveId(text, 'Q', v, project);
    const fields = action === 'answer'
      ? { status: 'answered', answer, answeredAt: new Date().toISOString(), read: true }
      : { status: 'dismissed' };
    const q = state.update('questions', target, id, fields);
    if (!q) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    clearCard(target, id);
    out(line(target, q));
    return 0;
  }
  if (action === 'list') {
    consumeFromBox();
    const all = state.list('questions', project).filter((q) => v.all || q.status === 'open');
    out(v.json ? JSON.stringify(all, null, 2) : (all.map((q) => line(project, q)).join('\n') || 'no open questions'));
    return 0;
  }
  if (action === 'updates') {
    consumeFromBox();
    const fresh = state.list('questions', project).filter((q) => q.status === 'answered' && q.read === false);
    for (const q of fresh) {
      state.update('questions', project, q.id, { read: true });
      out(`${state.label(project, q.id)} · ${q.title} → ${q.answer}`);
    }
    if (!fresh.length) out('no new answers');
    return 0;
  }
  if (action === 'count') {
    const records = watcherRound();
    out(String(records.reduce((s, r) => s + r.questions.filter((q) => q.status === 'open').length, 0)));
    return 0;
  }
  if (action === 'watch') {
    // The bar runs the watcher every 30 s in every session; one round per window is enough for the whole machine (ICH-F65).
    const now = Date.now();
    const path = join(state.root(), WATCH_FILE);
    const last = Date.parse(state.readJson(path)?.at ?? '');
    if (Number.isFinite(last) && now >= last && now - last < WATCH_WINDOW_MS) return 0;
    state.writeJson(path, { at: new Date(now).toISOString() });
    const records = watcherRound();
    // Only in `watch` (20 s deadline on the bar), never in `count` (3 s): the import calls `gh` (ICH-F70).
    try { importFromCloud(records, { now }); } catch (e) { process.stderr.write(`cloud: ${e.message}\n`); }
    return 0;
  }
  return null;
}

function cmdItem(args, v, project, out) {
  const [action, ...rest] = args;
  if (action === 'new') {
    const title = rest.join(' ').trim();
    if (!title) throw new Error('usage: questions item new "title"');
    const it = state.create('items', project, { title, stage: 'planning', session: v.session ?? null, pr: null, history: [{ stage: 'planning', at: new Date().toISOString() }] });
    warnIfClashes(project);
    out(state.label(project, it.id));
    return 0;
  }
  if (action === 'stage') {
    const [text, stage] = rest;
    if (!text || !STAGES.has(stage)) throw new Error(`usage: questions item stage F7 <${[...STAGES].join('|')}>`);
    const { id, project: target } = resolveId(text, 'F', v, project);
    const current = state.read('items', target, id);
    if (!current) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    const fields = { stage, history: withHistory(current, stage), ...withProgress(current, v), ...(v.pr ? { pr: Number(v.pr) } : {}), ...(v.session ? { session: v.session } : {}) };
    out(itemLine(target, state.update('items', target, id, fields)));
    return 0;
  }
  if (action === 'progress') {
    if (!rest[0]) throw new Error('usage: questions item progress F7 --done "…" --remaining "…"');
    if (!v.done?.trim() && !v.remaining?.trim()) throw new Error('missing --done or --remaining: what is done and what is left');
    const { id, project: target } = resolveId(rest[0], 'F', v, project);
    const current = state.read('items', target, id);
    if (!current) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    out(itemLine(target, state.update('items', target, id, withProgress(current, v))));
    return 0;
  }
  if (action === 'area') {
    if (!rest[0]) throw new Error('usage: questions item area F7 [--files "a.ts,src/b/" | --from-plan plan.md]');
    const { id, project: target } = resolveId(rest[0], 'F', v, project);
    const current = state.read('items', target, id);
    if (!current) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    let item = current;
    if (v.files !== undefined || v['from-plan'] !== undefined) {
      const files = v['from-plan'] !== undefined ? areaFromPlan(readFileSync(resolve(v['from-plan']), 'utf8')) : normalizeArea(v.files.split(','));
      if (!files.length) throw new Error('the area came out empty: no files given');
      item = state.update('items', target, id, { area: { files, at: new Date().toISOString() } });
    }
    out(`${state.label(target, id)} · area: ${item.area?.files?.join(', ') || 'none'}`);
    return 0;
  }
  if (action === 'deliver') {
    if (!rest[0]) throw new Error('usage: questions item deliver F7 --outcome <delivered|partial|stopped> --result R');
    if (inCloud()) return deliverInCloud(rest[0], v, project, out);
    const { id, project: target } = resolveId(rest[0], 'F', v, project);
    const it = deliver(id, v, target);
    if (!it) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    out(`${state.label(target, it.id)} · ${it.title} — ${it.delivery.outcome}`);
    return 0;
  }
  if (action === 'show') {
    if (!rest[0]) throw new Error('usage: questions item show F7');
    const { id, project: target } = resolveId(rest[0], 'F', v, project);
    const it = state.read('items', target, id);
    if (!it) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    const delivery = it.delivery?.outcome ?? 'no delivery';
    out(v.json ? JSON.stringify(it, null, 2) : `${itemLine(target, it)} · ${delivery}${it.pr ? ` · PR #${it.pr}` : ''}`);
    return 0;
  }
  if (action === 'list') {
    const items = state.list('items', project).filter((i) => !state.isFinalStage(i.stage));
    out(v.json ? JSON.stringify(items, null, 2) : (items.map((i) => `${itemLine(project, i)}${i.pr ? ` · PR #${i.pr}` : ''}`).join('\n') || 'no open items'));
    return 0;
  }
  return null;
}

function cmdCost(args, v, project, out) {
  const costLine = (target, i, t) => `${itemLine(target, i).replace(/ — [^—]*$/, '')} — ${formatCost(t).replace(' token-equivalents', ' eq')}`;
  if (args[0]) {
    const { id, project: target } = resolveId(args[0], 'F', v, project);
    const it = state.read('items', target, id);
    if (!it) throw new Error(`${state.label(target, id)} doesn't exist in ${target}`);
    const t = itemCost(target, id);
    if (!t) throw new Error(`${state.label(target, id)} has no measured cost yet`);
    if (v.json) { out(JSON.stringify(t, null, 2)); return 0; }
    const models = Object.entries(t.byModel).sort((a, b) => b[1] - a[1])
      .map(([m, value]) => `${m} ${Math.round((value / (t.equivalent || 1)) * 100)}%`);
    out(`${costLine(target, it, t)}${models.length ? `\n  by model: ${models.join(', ')}` : ''}`);
    return 0;
  }
  const withCost = state.list('items', project)
    .map((i) => ({ i, t: itemCost(project, i.id) })).filter((x) => x.t)
    .sort((a, b) => b.t.equivalent - a.t.equivalent);
  out(v.json ? JSON.stringify(withCost.map(({ i, t }) => ({ item: i.id, title: i.title, totals: t })), null, 2)
    : (withCost.map(({ i, t }) => costLine(project, i, t)).join('\n') || 'no item with a measured cost'));
  return 0;
}

const timeOf = (iso) => `${away.timeSP(iso)} (SP)`;

function cmdAway(args, v, project, out) {
  const [action] = args;
  if (!action) {
    const a = state.readAway();
    const p = away.pending(project);
    const summary = p ? ` · summary pending for ${timeOf(p.since)} → ${timeOf(p.until)}` : '';
    out(`${a ? `on since ${timeOf(a.since)}` : 'off'}${summary}`);
    return 0;
  }
  if (action === 'on') {
    out(`on since ${timeOf(away.turnOn({ by: 'chat' }).since)}`);
    return 0;
  }
  if (action === 'off') {
    out(away.turnOff({ by: 'chat' }) ? 'off' : 'was already off');
    return 0;
  }
  if (action === 'free') {
    const free = away.freeOwners(project);
    out(v.json ? JSON.stringify(free, null, 2) : (free.map((o) => `${o.session} · ${o.items.map((i) => state.label(project, i)).join(', ')}`).join('\n') || 'no free owners'));
    return 0;
  }
  if (action === 'summary') {
    const given = v.since && v.until ? { since: v.since, until: v.until } : null;
    const p = given ?? away.pending(project) ?? away.period();
    if (!p) throw new Error('no period: pass --since and --until');
    const summary = away.buildSummary({ project, since: p.since, until: p.until, repo: process.cwd() });
    out(v.md ? away.toMarkdown(summary) : JSON.stringify(summary, null, 2));
    return 0;
  }
  if (action === 'delivered') {
    const p = away.pending(project);
    if (!p) { out('nothing pending'); return 0; }
    away.markDelivered(project, p);
    out(`summary delivered: ${p.since} → ${p.until}`);
    return 0;
  }
  return null;
}

/** The current folder's project; records where its repository lives, so the watcher can read its PRs (ICH-F70). */
function projectOfCwd() {
  const folder = state.repoRoot();
  if (!folder) return state.projectName();
  try { state.saveFolder(basename(folder), folder); } catch { /* best-effort record */ }
  return basename(folder);
}

export async function main(argv, out = (s) => process.stdout.write(`${s}\n`)) {
  const { values: v, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  const [cmd, ...args] = positionals;
  if (!cmd || cmd === 'help') { out(HELP); return 0; }
  // `count` and `watch` add up every project and run every 30 s in every session: they don't pay for the project name's `git` (ICH-F65).
  const project = cmd === 'count' || cmd === 'watch' ? null : v.project || projectOfCwd();
  if (cmd === 'role') { out(markRole(args[0], v['session-id'], project)); return 0; }
  if (cmd === 'hand-off-role') {
    if (!/^[\w-]{8,80}$/.test(v['session-id'] ?? '')) throw new Error('usage: questions hand-off-role --session-id ID');
    out(`handoff recorded: the next session in this folder (15 min) takes on ${writeHandoff(v['session-id'], process.cwd())}`);
    return 0;
  }
  if (cmd === 'prefix') return cmdPrefix(args, v, project, out);
  if (cmd === 'archive') {
    out(cleanupSummary(cleanup()));
    return 0;
  }
  if (cmd === 'item') return cmdItem(args, v, project, out) ?? (out(HELP), 1);
  if (cmd === 'cost') return cmdCost(args, v, project, out);
  if (cmd === 'away') return cmdAway(args, v, project, out) ?? (out(HELP), 1);
  return cmdQuestion(cmd, args, v, project, out) ?? (out(HELP), 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`questions: ${err.message}\n`);
    process.exitCode = 1;
  }
}
