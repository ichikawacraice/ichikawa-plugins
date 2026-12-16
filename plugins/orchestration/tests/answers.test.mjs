import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { MARKS_FOLDER, answerKey, deliverPendingAnswers } from '../lib/answers.mjs';

const exec = promisify(execFile);
const CLI = fileURLToPath(new URL('../lib/cli.mjs', import.meta.url));
const PROJECT = 'projx';
const OWNER = 'local_12345678-1234-1234-1234-123456789abc';
const QUESTION = { id: 'Q1', title: 'T', case: 'C', ifUndecided: 'S', recommendation: 'R', status: 'open', session: OWNER, createdAt: '2026-12-04T12:00:00.000Z' };
let home;

const writeApp = (sessions = [{ sessionId: OWNER, title: 'owner', cwd: '/x/projx', isArchived: false, isRunning: true }], readAt = new Date()) =>
  writeFileSync(join(home, 'app-sessions.json'), JSON.stringify({ readAt: readAt.toISOString(), sessions }));
const file = (id = 'Q1') => join(home, 'questions', PROJECT, `${id}.json`);
const requests = () => { try { return readdirSync(join(home, 'requests')); } catch { return []; } };
const answer = (extra = {}, at = new Date()) => {
  const current = JSON.parse(readFileSync(file(), 'utf8'));
  writeFileSync(file(), JSON.stringify({ ...current, status: 'answered', answer: 'go ahead', answeredAt: at.toISOString(), read: false, ...extra }));
};

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'answers-'));
  process.env.ICHIKAWA_HOME = home;
  state.create('questions', PROJECT, QUESTION);
  writeApp();
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

test('an answer written by another program reaches the owner only once', async () => {
  const script = `import { renameSync, writeFileSync, readFileSync } from 'node:fs';
    const f = process.argv[1]; const q = JSON.parse(readFileSync(f, 'utf8'));
    writeFileSync(f + '.tmp', JSON.stringify({ ...q, status: 'answered', answer: 'go ahead', answeredAt: new Date().toISOString(), updatedAt: new Date().toISOString(), read: false, inariField: 'x' }));
    renameSync(f + '.tmp', f);`;
  await exec(process.execPath, ['--input-type=module', '-e', script, file()], { env: process.env, timeout: 20_000 });
  // `questions count` delivers like the watcher (`watch`), without the 25 s window: two sessions in the same round, and one after.
  const watcher = () => exec(process.execPath, [CLI, 'count'], { env: process.env, timeout: 20_000 });
  await Promise.all([watcher(), watcher()]);
  await watcher();
  const made = requests();
  assert.equal(made.length, 1);
  const request = JSON.parse(readFileSync(join(home, 'requests', made[0]), 'utf8'));
  assert.equal(request.type, 'reply');
  assert.equal(request.session, OWNER);
  assert.match(request.text, /: go ahead$/);
  const q = JSON.parse(readFileSync(file(), 'utf8'));
  assert.equal(q.inariField, 'x');
  assert.equal(q.read, false);
});

test("an id outside the kit's format doesn't become a file name", () => {
  answer({ id: '../../outside' });
  assert.deepEqual(deliverPendingAnswers(), []);
  assert.equal(requests().length, 0);
});

test('returns the delivered labels', () => {
  answer();
  assert.deepEqual(deliverPendingAnswers(), [state.label(PROJECT, 'Q1')]);
  assert.deepEqual(deliverPendingAnswers(), []);
});

test('an answer older than 30 min is not delivered', () => {
  answer({}, new Date(Date.now() - 31 * 60_000));
  assert.deepEqual(deliverPendingAnswers(), []);
  assert.equal(requests().length, 0);
});

test('read, open or dismissed is not delivered', () => {
  answer({ read: true });
  assert.deepEqual(deliverPendingAnswers(), []);
  answer({ read: false, status: 'open' });
  assert.deepEqual(deliverPendingAnswers(), []);
  answer({ read: false, status: 'dismissed' });
  assert.deepEqual(deliverPendingAnswers(), []);
  answer({ answer: '' });
  assert.deepEqual(deliverPendingAnswers(), []);
  assert.equal(requests().length, 0);
});

test("without a target it doesn't mark; with a target later, it delivers", () => {
  writeApp([]);
  writeFileSync(file(), JSON.stringify({ ...QUESTION, session: null }));
  answer();
  assert.deepEqual(deliverPendingAnswers(), []);
  assert.equal(existsSync(join(home, MARKS_FOLDER, PROJECT)) ? readdirSync(join(home, MARKS_FOLDER, PROJECT)).length : 0, 0);
  writeApp([{ sessionId: 'local_aaaaaaaa-1234-1234-1234-123456789abc', title: 'Orchestrator', cwd: '/x/projx', isArchived: false }]);
  assert.equal(deliverPendingAnswers().length, 1);
  assert.equal(requests().length, 1);
});

test('a session titled in Portuguese still counts as the orchestrator', () => {
  writeApp([{ sessionId: 'local_aaaaaaaa-1234-1234-1234-123456789abc', title: 'Orquestradora', cwd: '/x/projx', isArchived: false }]);
  writeFileSync(file(), JSON.stringify({ ...QUESTION, session: null }));
  answer();
  assert.equal(deliverPendingAnswers().length, 1);
});

test('a new answer to the same question delivers again', () => {
  const before = new Date(Date.now() - 60_000);
  answer({}, before);
  assert.equal(deliverPendingAnswers().length, 1);
  answer({ answer: 'another' }, new Date());
  assert.equal(deliverPendingAnswers().length, 1);
  assert.equal(requests().length, 2);
  assert.notEqual(answerKey({ answeredAt: 'a', answer: 'b' }), answerKey({ answeredAt: 'a', answer: 'c' }));
});

test('a mark older than 1 day is deleted', () => {
  const folder = join(home, MARKS_FOLDER, PROJECT);
  mkdirSync(folder, { recursive: true });
  const old = join(folder, 'Q9-abc.json');
  const fresh = join(folder, 'Q8-abc.json');
  writeFileSync(old, '{}');
  writeFileSync(fresh, '{}');
  const yesterday = new Date(Date.now() - 25 * 60 * 60_000);
  utimesSync(old, yesterday, yesterday);
  deliverPendingAnswers();
  assert.equal(existsSync(old), false);
  assert.equal(existsSync(fresh), true);
});
