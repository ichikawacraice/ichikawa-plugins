import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { turnOn, turnOff, period, pending, markDelivered, freeOwners, isoSP, buildSummary, toMarkdown } from '../lib/away.mjs';

const file = () => join(state.root(), 'away.json');
const DAY = 24 * 3600 * 1000;

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'away-'));
});

test('isoSP writes in São Paulo time without milliseconds', () => {
  assert.equal(isoSP(new Date('2026-12-02T00:00:00.123Z')), '2026-12-01T21:00:00-03:00');
});

test('turnOn writes and, already on, returns the current one without rewriting', () => {
  const a = turnOn({ by: 'prompt-bar', now: new Date('2026-12-02T00:00:00Z') });
  assert.deepEqual(a, { on: true, since: '2026-12-01T21:00:00-03:00', by: 'prompt-bar' });
  const b = turnOn({ by: 'chat', now: new Date('2026-12-02T05:00:00Z') });
  assert.deepEqual(b, a);
});

test('turnOff keeps the period from turnOn', () => {
  turnOn({ by: 'prompt-bar', now: new Date('2026-12-02T00:00:00Z') });
  const r = turnOff({ by: 'prompt-bar', now: new Date('2026-12-02T02:00:00Z') });
  const p = { since: '2026-12-01T21:00:00-03:00', until: '2026-12-01T23:00:00-03:00' };
  assert.deepEqual(r, { on: false, ...p, by: 'prompt-bar' });
  assert.equal(JSON.parse(readFileSync(file(), 'utf8')).on, false);
  assert.deepEqual(period(), p);
});

test("turnOff with the mode already off doesn't touch the period", () => {
  turnOn({ by: 'prompt-bar', now: new Date('2026-12-02T00:00:00Z') });
  turnOff({ by: 'prompt-bar', now: new Date('2026-12-02T02:00:00Z') });
  const before = readFileSync(file(), 'utf8');
  assert.equal(turnOff({ by: 'chat', now: new Date('2026-12-03T02:00:00Z') }), null);
  assert.equal(readFileSync(file(), 'utf8'), before);
});

test("turnOff without a file returns null and doesn't write", () => {
  assert.equal(turnOff({ by: 'x' }), null);
  assert.equal(state.readJson(file()), null);
});

test("an old away.json without until doesn't become a period", () => {
  writeFileSync(file(), '{"on":false,"since":"2026-12-01T21:00:00-03:00"}');
  assert.equal(period(), null);
  assert.equal(pending('a'), null);
});

test('period is null with the mode on', () => {
  turnOn({ by: 'prompt-bar' });
  assert.equal(period(), null);
});

function offPeriod() {
  turnOn({ by: 'prompt-bar', now: new Date('2026-12-02T00:00:00Z') });
  turnOff({ by: 'prompt-bar', now: new Date('2026-12-02T02:00:00Z') });
  return period();
}

test("pending goes away with the project's mark, and only that project's", () => {
  const p = offPeriod();
  const now = Date.parse('2026-12-02T03:00:00Z');
  assert.deepEqual(pending('a', now), p);
  const path = markDelivered('a', p, new Date(now));
  assert.equal(path, join(state.root(), 'absences', 'a', '2026-12-01T21-00-00-03-00.json'));
  assert.deepEqual(state.readJson(path).period, p);
  assert.equal(pending('a', now), null);
  assert.deepEqual(pending('b', now), p);
});

test('pending expires in 7 days', () => {
  const p = offPeriod();
  assert.deepEqual(pending('a', Date.parse(p.until) + 6 * DAY), p);
  assert.equal(pending('a', Date.parse(p.until) + 8 * DAY), null);
});

/** The `app-sessions.json` the bar writes, with these live (not archived) sessions. */
function appShows(...ids) {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'app-sessions.json'), JSON.stringify({
    readAt: '2026-12-01T15:00:00Z', sessions: ids.map((sessionId) => ({ sessionId, isArchived: false })),
  }));
}

function item(project, id, fields) {
  state.create('items', project, { title: id, ...fields }, new Date('2026-12-01T10:00:00Z'));
}

test("free owner: a closed item's session that doesn't touch a live item", () => {
  item('p', 'F1', { session: 'local_a', stage: 'done', delivery: { at: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { session: 'local_b', stage: 'done', delivery: { at: '2026-12-01T13:00:00Z' } });
  item('p', 'F3', { session: 'local_b', stage: 'execution' });
  item('p', 'F4', { stage: 'done' });
  appShows('local_a', 'local_b');
  const free = freeOwners('p');
  assert.equal(free.length, 1);
  assert.equal(free[0].session, 'local_a');
  assert.deepEqual(free[0].items, ['F1']);
});

test('free owners: the most recent delivery comes first', () => {
  item('p', 'F1', { session: 'local_a', stage: 'done', delivery: { at: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { session: 'local_b', stage: 'done', delivery: { at: '2026-12-01T13:00:00Z' } });
  appShows('local_a', 'local_b');
  assert.deepEqual(freeOwners('p').map((d) => d.session), ['local_b', 'local_a']);
  assert.equal(freeOwners('p')[0].lastDelivery, '2026-12-01T13:00:00Z');
});

// Measured on 05/12/2026 (ICH-F66): `away free` listed 44 owners whose session was already archived. Only a session the
// app still shows unarchived counts; without the app read, none (there's no way to know whether it's alive).
test("free owners: only a session the app shows and hasn't archived", () => {
  item('p', 'F1', { session: 'local_alive', stage: 'done', delivery: { at: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { session: 'local_archived', stage: 'done', delivery: { at: '2026-12-01T13:00:00Z' } });
  item('p', 'F3', { session: 'local_gone', stage: 'done', delivery: { at: '2026-12-01T14:00:00Z' } });
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'app-sessions.json'), JSON.stringify({
    readAt: '2026-12-01T15:00:00Z',
    sessions: [{ sessionId: 'local_alive', isArchived: false }, { sessionId: 'local_archived', isArchived: true }],
  }));
  assert.deepEqual(freeOwners('p').map((d) => d.session), ['local_alive']);
  unlinkSync(join(process.env.ICHIKAWA_HOME, 'app-sessions.json'));
  assert.deepEqual(freeOwners('p'), [], 'without the app file, none');
});

test("free owners: the project's orchestrator isn't a free owner, even if it owned an item", () => {
  const orc = 'local_11111111-2222-3333-4444-555555555555';
  item('p', 'F1', { session: orc, stage: 'done', delivery: { at: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { session: 'local_a', stage: 'done', delivery: { at: '2026-12-01T13:00:00Z' } });
  state.saveOrchestrator('p', orc);
  appShows(orc, 'local_a');
  assert.deepEqual(freeOwners('p').map((d) => d.session), ['local_a']);
});

// ---- summary ----
const SINCE = '2026-12-01T00:00:00Z';
const UNTIL = '2026-12-01T12:00:00Z';
const INSIDE = '2026-12-01T06:00:00Z';
const BEFORE = '2026-11-30T10:00:00Z';
const noGit = () => mkdtempSync(join(tmpdir(), 'away-no-git-'));

function itemAt(project, id, fields, createdAt = BEFORE) {
  const r = state.create('items', project, { title: id, ...fields }, new Date(createdAt));
  assert.equal(r.id, id);
}

test('the summary separates delivered, moved, stopped and no owner', () => {
  itemAt('p', 'F1', { session: 'local_a', stage: 'done', history: [{ stage: 'execution', at: BEFORE }, { stage: 'done', at: INSIDE }],
    delivery: { outcome: 'done', result: 'ok', next: 'nothing', at: INSIDE } });
  itemAt('p', 'F2', { session: 'local_b', stage: 'execution', history: [{ stage: 'planning', at: BEFORE }, { stage: 'execution', at: INSIDE }] });
  itemAt('p', 'F3', { session: 'local_c', stage: 'execution', history: [{ stage: 'execution', at: BEFORE }] });
  itemAt('p', 'F4', { stage: 'planning', history: [{ stage: 'planning', at: BEFORE }] });
  itemAt('p', 'F5', { session: 'local_d', stage: 'execution', history: [{ stage: 'execution', at: BEFORE }] });
  state.create('questions', 'p', { title: 'which?', item: 'F3', status: 'open' }, new Date(INSIDE));
  state.create('questions', 'p', { title: 'old', item: 'F5', status: 'answered', answeredAt: BEFORE }, new Date(BEFORE));
  state.create('questions', 'p', { title: 'old and still open', status: 'open' }, new Date(BEFORE));
  const r = buildSummary({ project: 'p', since: SINCE, until: UNTIL, repo: noGit() });
  assert.deepEqual(r.delivered.map((x) => x.id), ['F1']);
  assert.equal(r.delivered[0].result, 'ok');
  assert.deepEqual(r.moved, [{ id: 'F2', title: 'F2', from: 'planning', to: 'execution' }]);
  assert.deepEqual(r.stopped.map((x) => [x.id, x.reason]), [['F5', 'no movement'], ['F3', `open question ${state.label('p', 'Q1')}`]]);
  assert.deepEqual(r.noOwner, [{ id: 'F4', title: 'F4' }]);
  assert.deepEqual(r.questions.open.map((q) => q.title).sort(), ['old and still open', 'which?']);
  assert.equal(r.questions.answered.length, 0);
});

test('the summary finds the reused session', () => {
  itemAt('p', 'F1', { session: 'local_a', stage: 'done', delivery: { at: BEFORE } });
  itemAt('p', 'F2', { session: 'local_a', stage: 'planning', history: [{ stage: 'planning', at: INSIDE }] }, INSIDE);
  const r = buildSummary({ project: 'p', since: SINCE, until: UNTIL, repo: noGit() });
  assert.deepEqual(r.reused, [{ session: 'local_a', from: ['F1'], to: 'F2' }]);
});

test("the summary without git doesn't throw", () => {
  const r = buildSummary({ project: 'p', since: SINCE, until: UNTIL, repo: noGit() });
  assert.deepEqual(r.trunk, []);
  assert.equal(r.warnings.length, 1);
});

test("the summary reads the repository's trunk", () => {
  const base = mkdtempSync(join(tmpdir(), 'away-git-'));
  const remote = join(base, 'remote.git');
  const repo = join(base, 'repo');
  mkdirSync(repo);
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: INSIDE, GIT_COMMITTER_DATE: INSIDE },
  });
  git(base, 'init', '--bare', '-q', remote);
  git(repo, 'init', '-q', '-b', 'develop');
  writeFileSync(join(repo, 'a.txt'), 'x');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'feat: x (#5)');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', '-q', 'origin', 'develop');
  const r = buildSummary({ project: 'p', since: SINCE, until: UNTIL, repo });
  assert.deepEqual(r.warnings, []);
  assert.equal(r.trunk.length, 1);
  assert.equal(r.trunk[0].pr, 5);
  assert.equal(r.trunk[0].title, 'feat: x (#5)');
});

test("the markdown shows the period in SP time and says nothing when nothing needs you", () => {
  const r = buildSummary({ project: 'p', since: '2026-12-01T00:00:00Z', until: '2026-12-01T10:30:00Z', repo: noGit() });
  const md = toMarkdown(r);
  assert.match(md, /^## While you were away — p/);
  assert.match(md, /21:00/);
  assert.match(md, /Needs you/);
  assert.match(md, /nothing/);
});
