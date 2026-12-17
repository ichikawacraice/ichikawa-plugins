import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { CLEANUP_DAYS, itemExpired, cleanup, questionExpired } from '../lib/cleanup.mjs';

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
});

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 5, 12);
const ago = (ms) => new Date(now - ms);
const root = (...p) => join(process.env.ICHIKAWA_HOME, ...p);
const fileWithMtime = (path, ms) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, '{}');
  utimesSync(path, ago(ms), ago(ms));
};
const question = (status, when) => state.create('questions', 'p', { status, title: 't' }, when);
const item = (stage, when, delivery) => state.create('items', 'p', { stage, title: 't', ...(delivery ? { delivery } : {}) }, when);

test('the deadline is 7 days', () => {
  assert.equal(CLEANUP_DAYS, 7);
});

test('only an answered or dismissed question older than 7 days expires', () => {
  question('open', ago(30 * DAY));
  question('answered', ago(6 * DAY + 23 * HOUR));
  question('answered', ago(7 * DAY + HOUR));
  question('dismissed', ago(8 * DAY));
  const unreadable = question('answered', ago(10 * DAY));
  state.update('questions', 'p', unreadable.id, { updatedAt: 'yesterday' });
  assert.equal(cleanup(now).questions, 2);
  assert.deepEqual(state.list('questions', 'p').map((q) => q.id).sort(), ['Q1', 'Q2', 'Q5']);
  assert.equal(questionExpired({ status: 'answered', updatedAt: 'x' }, now), false);
});

test('only an item in a final stage with a delivery older than 7 days expires, also in archive/', () => {
  item('execution', ago(90 * DAY));
  item('done', ago(20 * DAY), { outcome: 'delivered', at: ago(8 * DAY).toISOString() });
  item('stopped', ago(8 * DAY));
  item('done', ago(2 * DAY), { outcome: 'delivered', at: ago(2 * DAY).toISOString() });
  const folder = join(state.folderOf('items', 'p'), 'archive');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'F9.json'), JSON.stringify({ id: 'F9', stage: 'done', updatedAt: ago(40 * DAY).toISOString() }));
  assert.equal(cleanup(now).items, 3);
  assert.deepEqual(state.list('items', 'p').map((i) => i.id).sort(), ['F1', 'F4']);
  assert.equal(existsSync(folder), false);
  assert.equal(itemExpired({ stage: 'execution', updatedAt: ago(90 * DAY).toISOString() }, now), false);
});

test('after deleting everything the next id continues', () => {
  for (let i = 0; i < 3; i += 1) question('answered', ago(9 * DAY));
  cleanup(now);
  assert.deepEqual(state.list('questions', 'p'), []);
  assert.equal(state.create('questions', 'p', {}).id, 'Q4');
});

test("cost and brief go along; the live item's stay", () => {
  item('done', ago(9 * DAY));
  item('execution', ago(9 * DAY));
  item('execution', ago(9 * DAY));
  const pre = state.prefix('p');
  fileWithMtime(root('cost', 'p', 'F1.json'), DAY);
  fileWithMtime(root('cost', 'p', 'F2.json'), DAY);
  fileWithMtime(root('briefs', 'p', `2026-11-01-${pre}-F1.md`), 8 * DAY);
  fileWithMtime(root('briefs', 'p', `2026-11-01-${pre}-F2.md`), 8 * DAY);
  fileWithMtime(root('briefs', 'p', `2026-11-01-${pre}-F20.md`), 8 * DAY);
  fileWithMtime(root('briefs', 'p', `2026-12-04-${pre}-F1.md`), 2 * DAY);
  const r = cleanup(now);
  assert.equal(r.costs, 1);
  assert.equal(r.briefs, 2);
  assert.deepEqual(readdirSync(root('cost', 'p')), ['F2.json']);
  assert.deepEqual(readdirSync(root('briefs', 'p')).sort(), [`2026-11-01-${pre}-F2.md`, `2026-12-04-${pre}-F1.md`]);
});

test('old requests and warnings go, new ones stay', () => {
  fileWithMtime(root('requests', 'taken', 'a.json'), 8 * DAY);
  fileWithMtime(root('requests', 'taken', 'b.json'), DAY);
  fileWithMtime(root('requests', 'c.json'), 8 * DAY);
  fileWithMtime(root('requests', 'failed', 'd.json'), 8 * DAY);
  fileWithMtime(root('area-warnings', 'x.json'), 8 * DAY);
  fileWithMtime(root('area-warnings', 'y.json'), DAY);
  const r = cleanup(now);
  assert.equal(r.requests, 3);
  assert.equal(r.warnings, 1);
  assert.ok(existsSync(root('requests', 'taken', 'b.json')));
  assert.ok(existsSync(root('area-warnings', 'y.json')));
});

test("never touches what isn't its own", () => {
  const untouchable = [['roles', 'x'], ['cost', 'sessions', 'x.json'], ['absences', 'p', 'a.json'], ['orchestrators.json'], ['away.json'], ['prefixes.json'], ['guardados', 'g.json'], ['delivered-answers', 'r.json']];
  for (const p of untouchable) fileWithMtime(root(...p), 30 * DAY);
  cleanup(now);
  for (const p of untouchable) assert.ok(existsSync(root(...p)), p.join('/'));
});

test("with away mode on, what belongs to the period stays; what's from before it goes (review ICH-F67)", () => {
  state.writeJson(root('away.json'), { on: true, since: ago(10 * DAY).toISOString(), by: 'prompt-bar' });
  item('done', ago(8 * DAY));
  item('done', ago(12 * DAY));
  question('answered', ago(9 * DAY));
  assert.deepEqual(cleanup(now), { questions: 0, items: 1, costs: 0, briefs: 0, requests: 0, warnings: 0 });
  assert.deepEqual(state.list('items', 'p').map((i) => i.id), ['F1']);
});

test('an away period without a delivered summary holds the project; with the delivered mark, it goes', () => {
  const since = ago(10 * DAY).toISOString();
  state.writeJson(root('away.json'), { on: false, since, until: ago(DAY).toISOString(), by: 'prompt-bar' });
  item('done', ago(8 * DAY));
  assert.equal(cleanup(now).items, 0, 'pending: it stays for the summary');
  state.writeJson(root('absences', 'p', `${since.replaceAll(':', '-')}.json`), { period: { since }, deliveredAt: since });
  assert.equal(cleanup(now).items, 1, 'summary delivered: it goes');
});

test("the brief of an item that stays on disk stays, even stopped or unreadable", () => {
  const stopped = item('stopped', ago(2 * DAY));
  const unreadable = item('done', ago(2 * DAY));
  writeFileSync(join(state.folderOf('items', 'p'), `${unreadable.id}.json`), 'junk');
  const pre = state.prefix('p');
  for (const id of [stopped.id, unreadable.id]) fileWithMtime(root('briefs', 'p', `2026-11-20-${pre}-${id}.md`), 9 * DAY);
  assert.equal(cleanup(now).briefs, 0);
});

test('an item reopened and closed again counts from the last change, not the old delivery', () => {
  assert.equal(itemExpired({ stage: 'dismissed', delivery: { at: ago(20 * DAY).toISOString() }, updatedAt: ago(HOUR).toISOString() }, now), false);
});

test('an unreadable numbering mark stops the cleanup before deleting', () => {
  question('answered', ago(8 * DAY));
  state.writeJson(root('numbering', 'questions', 'p.json'), { max: 1 });
  writeFileSync(root('numbering', 'questions', 'p.json'), 'junk');
  assert.throws(() => cleanup(now), /numbering/);
  assert.equal(state.list('questions', 'p').length, 1);
});
