import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duration, pipeline, readAppSessions, projectOfFolder, pageSessions, stageTimes } from '../lib/sessions.mjs';

const NOW = Date.UTC(2026, 10, 13, 18, 0);
const ago = (min) => new Date(NOW - min * 60_000).toISOString();
const app = (sessions, readMin = 1) => ({ readAt: NOW - readMin * 60_000, sessions, error: null });
const s = (id, extra = {}) => ({ sessionId: id, title: id, project: 'kit', archived: false, running: false, pr: null, prState: null, lastActivity: ago(2), link: null, ...extra });
const item = (id, stage, session, extra = {}) => ({ project: 'kit', i: { id, title: `t${id}`, stage, session, pr: null, ...extra } });

beforeEach(() => { process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-')); });

test('projectOfFolder: a worktree counts as the repository', () => {
  assert.equal(projectOfFolder('/p/ichikawa-plugins/.claude/worktrees/x-1'), 'ichikawa-plugins');
  assert.equal(projectOfFolder('/p/Izanagi/'), 'Izanagi');
  assert.equal(projectOfFolder('C:\\Users\\x\\ichikawa-plugins'), 'ichikawa-plugins', 'Windows cwd, with \\');
  assert.equal(projectOfFolder('C:\\Users\\x\\ichikawa-plugins\\.claude\\worktrees\\x-1\\'), 'ichikawa-plugins');
  assert.equal(projectOfFolder(''), null);
});

test('readAppSessions: no file, unreadable and good; does not trust the content', () => {
  const root = process.env.ICHIKAWA_HOME;
  assert.equal(readAppSessions(root).error, 'no-file');
  writeFileSync(join(root, 'app-sessions.json'), '{');
  assert.equal(readAppSessions(root).error, 'unreadable');
  writeFileSync(join(root, 'app-sessions.json'), JSON.stringify({ readAt: ago(1), sessions: [
    { sessionId: 'local_a', title: 'A', cwd: '/p/kit/.claude/worktrees/w', isRunning: true, prNumber: 4, prState: 'OPEN', link: 'javascript:alert(1)' },
    { title: 'no id' },
  ] }));
  const read = readAppSessions(root);
  assert.equal(read.error, null);
  assert.equal(read.sessions.length, 1);
  assert.deepEqual({ ...read.sessions[0] }, { sessionId: 'local_a', title: 'A', project: 'kit', archived: false, running: true, pr: 4, prState: 'OPEN', lastActivity: null, link: null });
});

test('pipeline: planning → execution → review → PR → delivered, by stage', () => {
  assert.deepEqual(pipeline('review').map((e) => e.status), ['done', 'done', 'now', 'todo', 'todo']);
  assert.deepEqual(pipeline('pr').map((e) => e.name), ['planning', 'execution', 'review', 'PR', 'delivered']);
  assert.equal(pipeline(undefined)[0].status, 'now');
});

test('status by urgency: waiting › stopped › in PR › in review › working; PR and running come from the app', () => {
  const r = pageSessions({
    items: [
      item('F1', 'execution', 'local_1'),
      item('F2', 'pr', 'local_2', { pr: 9 }),
      item('F3', 'execution', 'local_3'),
      item('F4', 'review', 'local_4'),
      item('F5', 'execution', 'local_gone'),
      item('F6', 'execution', 'local_6'),
    ],
    questions: [{ project: 'kit', q: { id: 'Q1', item: 'F3', title: 'Delete?' } }, { project: 'other', q: { id: 'Q2', item: 'F1' } }],
    app: app([
      s('local_1', { running: true }), s('local_2', { pr: 9, prState: 'MERGED' }), s('local_3'), s('local_4'),
      s('local_6', { lastActivity: ago(45) }), s('local_orc', { title: 'orchestrator' }), s('local_out', { project: 'unknown' }),
    ]),
    projects: ['kit'],
    now: NOW,
  });
  const [g] = r.groups;
  assert.deepEqual(g.sessions.map((x) => `${x.item}:${x.status}`), ['F3:waiting', 'F5:stopped', 'F6:stopped', 'F2:in-pr', 'F4:reviewing', 'F1:working']);
  const byItem = Object.fromEntries(g.sessions.map((x) => [x.item, x]));
  assert.deepEqual(byItem.F3.questions, [{ id: 'Q1', title: 'Delete?' }], "another project's question doesn't count");
  assert.match(byItem.F5.reason, /not open/);
  assert.match(byItem.F6.reason, /No movement/);
  assert.deepEqual([byItem.F2.pr, byItem.F2.prState], [9, 'MERGED']);
  assert.equal(byItem.F1.running, true);
  assert.deepEqual(g.others.map((o) => o.title), ['orchestrator'], 'item-less sessions only from the known project');
  assert.equal(r.total, 7);
});

test("a recorded id that doesn't match: finds the open owner by the item's code in the title (ICH-F38)", () => {
  const r = pageSessions({
    items: [
      item('F33', 'execution', 'b82d761a-df18-4096-9c8a-362d942e037a'), // transcript id, not the app's
      item('F48', 'review', 'local_swapped'), // the owner was reopened and the item kept the old one
      item('F4', 'execution', 'local_gone'), // F4 must not match KIT-F48
      item('F7', 'execution', null),
    ],
    questions: [],
    app: app([
      s('local_33', { title: 'KIT-F33 · Mode loop', running: true }),
      s('local_48', { title: 'KIT-F48 · Builder wakes' }),
      s('local_48_old', { title: 'KIT-F48 · Builder wakes', archived: true }),
      s('local_other', { title: 'KIT-F7 · From another project', project: 'other' }),
    ]),
    projects: ['kit', 'other'],
    prefix: () => 'KIT',
    now: NOW,
  });
  const byItem = Object.fromEntries(r.groups.find((g) => g.project === 'kit').sessions.map((x) => [x.item, x]));
  assert.deepEqual([byItem.F33.status, byItem.F33.running], ['working', true]);
  assert.equal(byItem.F48.status, 'reviewing');
  assert.equal(byItem.F4.status, 'stopped');
  assert.equal(byItem.F7, undefined, 'with no session recorded or found by title, it is not a card');
  assert.deepEqual(r.groups.find((g) => g.project === 'kit').queue.map((x) => x.item), ['F7']);
  assert.deepEqual(r.groups.find((g) => g.project === 'kit').others, [], "the owner found by title isn't repeated in \"others\"");
});

test("an item without an owner goes to the queue: it doesn't count as working; with an open question, it's still waiting on you (ICH-F52)", () => {
  const r = pageSessions({
    items: [item('F9', 'planning', null), item('F2', 'planning', undefined), item('F3', 'planning', null), item('F1', 'execution', 'local_1')],
    questions: [{ project: 'kit', q: { id: 'Q1', item: 'F3', title: 'Which screen?' } }],
    app: app([s('local_1', { running: true })]),
    projects: ['kit'],
    now: NOW,
  });
  const [g] = r.groups;
  assert.deepEqual(g.sessions.map((x) => `${x.item}:${x.status}`), ['F3:waiting', 'F1:working']);
  assert.deepEqual(g.queue.map((x) => [x.item, x.title]), [['F2', 'tF2'], ['F9', 'tF9']], 'in F order');
  assert.equal(r.inProgress, 2, "the top badge doesn't count the queue");
  const queueOnly = pageSessions({ items: [item('F5', 'planning', null)], questions: [], app: app([]), projects: ['kit'], now: NOW });
  assert.deepEqual([queueOnly.groups[0].sessions.length, queueOnly.groups[0].queue.length, queueOnly.total, queueOnly.inProgress], [0, 1, 1, 0]);
});

test('owner archived with the PR merged: needs closing, at the end; archived without a merged PR: stopped; missing: the bar looks for it (ICH-F52)', () => {
  const r = pageSessions({
    items: [
      item('F1', 'execution', 'local_1'),
      item('F2', 'pr', 'local_2', { pr: 7 }),
      item('F3', 'execution', 'local_3'),
      item('F4', 'execution', 'local_00000000-0000-4000-8000-000000000004'),
      item('F5', 'execution', 'b82d761a-df18-4096-9c8a-362d942e037a'),
    ],
    questions: [],
    app: app([
      s('local_1', { running: true }),
      s('local_2', { archived: true, pr: 7, prState: 'MERGED', lastActivity: ago(600) }),
      s('local_3', { archived: true, pr: 8, prState: 'OPEN', lastActivity: ago(600) }),
    ]),
    projects: ['kit'],
    now: NOW,
  });
  const [g] = r.groups;
  assert.deepEqual(g.sessions.map((x) => `${x.item}:${x.status}`), ['F3:stopped', 'F4:stopped', 'F5:stopped', 'F1:working', 'F2:needs-closing']);
  const byItem = Object.fromEntries(g.sessions.map((x) => [x.item, x]));
  assert.match(byItem.F2.reason, /archived with PR #7 merged/);
  assert.match(byItem.F3.reason, /archived without recording the delivery/);
  assert.match(byItem.F4.reason, /not open/);
  assert.equal(r.inProgress, 4, "needs closing doesn't count as in progress");
  assert.deepEqual(r.sought, ['local_00000000-0000-4000-8000-000000000004'], "only the app id that isn't in the file");
  const stale = pageSessions({ items: [item('F2', 'pr', 'local_2')], questions: [], app: app([s('local_2', { archived: true, pr: 7, prState: 'MERGED' })], 10), projects: ['kit'], now: NOW });
  assert.equal(stale.groups[0].sessions[0].status, 'in-pr', "with a stale read it doesn't decide");
});

test('duration: minutes, hours and days, without seconds', () => {
  assert.equal(duration(20_000), 'under 1 min');
  assert.equal(duration(7 * 60_000), '7 min');
  assert.equal(duration(65 * 60_000), '1 h 5 min');
  assert.equal(duration(2 * 3_600_000), '2 h');
  assert.equal(duration(26 * 3_600_000), '1 d 2 h');
});

test('stageTimes adds up a stage that comes back and counts the current one until now; without history, says there is no record (ICH-F39)', () => {
  const history = [
    { stage: 'planning', at: ago(100) }, { stage: 'execution', at: ago(90) }, { stage: 'review', at: ago(60) },
    { stage: 'execution', at: ago(50) }, { stage: 'pr', at: ago(20) },
  ];
  const t = stageTimes({ history, createdAt: ago(100) }, NOW);
  assert.deepEqual(t.stages.map((e) => [e.stage, e.ms / 60_000, e.now]), [['planning', 10, false], ['execution', 60, false], ['review', 10, false], ['pr', 20, true]]);
  assert.equal(t.totalMs, 100 * 60_000);
  assert.equal(t.noRecord, false);
  const old = stageTimes({ stage: 'execution', createdAt: ago(30) }, NOW);
  assert.deepEqual([old.noRecord, old.stages.length, old.totalMs], [true, 0, 30 * 60_000]);
});

test("the session carries the item's progress and times to Inari", () => {
  const r = pageSessions({
    items: [item('F1', 'execution', 'local_1', { progress: { done: 'plan', remaining: 'tests', at: ago(5) }, history: [{ stage: 'planning', at: ago(30) }, { stage: 'execution', at: ago(10) }], createdAt: ago(30) })],
    questions: [], app: app([s('local_1', { running: true })]), projects: ['kit'], now: NOW,
  });
  const [x] = r.groups[0].sessions;
  assert.deepEqual([x.progress.done, x.progress.remaining], ['plan', 'tests']);
  assert.deepEqual(x.times.stages.map((e) => e.stage), ['planning', 'execution']);
});

test("a stale app read: doesn't decide stopped or running", () => {
  const r = pageSessions({ items: [item('F1', 'execution', 'local_gone'), item('F2', 'execution', 'local_2')], questions: [], app: app([s('local_2', { running: true })], 10), projects: ['kit'], now: NOW });
  assert.equal(r.fresh, false);
  assert.deepEqual(r.groups[0].sessions.map((x) => [x.status, x.running]), [['working', false], ['working', false]]);
});
