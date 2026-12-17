import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { main } from '../lib/cli.mjs';

let output;
const run = (...args) => { output = []; return main([...args, '--project', 'p'], (s) => output.push(s)); };
const text = () => output.join('\n');

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-away-'));
});

test('away on turns it on and the status says since when, in SP', async () => {
  await run('away', 'on');
  assert.match(text(), /^on since \d\d:\d\d \(SP\)/);
  await run('away');
  assert.match(text(), /^on since \d\d:\d\d \(SP\)/);
});

test('away off with the mode off: was already off', async () => {
  await run('away', 'off');
  assert.equal(text(), 'was already off');
});

test('away off keeps the period; summary --md opens with the title', async () => {
  await run('away', 'on');
  await run('away', 'off');
  assert.match(text(), /^off/);
  await run('away', 'summary', '--md');
  assert.ok(text().startsWith('## While you were away'), text());
});

test('away delivered clears the pending summary', async () => {
  await run('away', 'on');
  await run('away', 'off');
  await run('away');
  assert.match(text(), /summary pending for \d\d:\d\d \(SP\) → \d\d:\d\d \(SP\)/);
  await run('away', 'delivered');
  assert.match(text(), /^summary delivered: /);
  await run('away');
  assert.doesNotMatch(text(), /summary pending/);
  await run('away', 'delivered');
  assert.equal(text(), 'nothing pending');
});

test('away summary without a period throws', async () => {
  await assert.rejects(run('away', 'summary'), /no period/);
});

test('away free lists the free owner', async () => {
  state.create('items', 'p', { title: 'x', stage: 'done', session: 'local_abc', history: [] });
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'app-sessions.json'), JSON.stringify({ readAt: new Date().toISOString(), sessions: [{ sessionId: 'local_abc' }] }));
  await run('away', 'free');
  assert.match(text(), /^local_abc · .*F\d+/);
  await run('away', 'free', '--json');
  assert.equal(JSON.parse(text())[0].session, 'local_abc');
});

test('unknown action: help and 1', async () => {
  assert.equal(await run('away', 'xyz'), 1);
});
