import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as state from '../lib/state.mjs';
import { main } from '../lib/cli.mjs';
import { itemCost, formatCost, emptyTotals } from '../lib/cost.mjs';
import { recordTurn } from '../hooks/turn-cost.mjs';

const SESSION = 'local_11111111-2222-3333-4444-555555555555';
const PROJECT = 'p';
let transcript;
let output;
const run = async (...args) => { output = []; return main([...args, '--project', PROJECT], (s) => output.push(s)); };
const text = () => output.join('\n');

const msg = (id, model = 'claude-opus-5-5', outputTokens = 1) => `${JSON.stringify({
  type: 'assistant',
  message: { id, model, usage: { input_tokens: 10, output_tokens: outputTokens } },
})}\n`;
const turn = (appSession = SESSION) => recordTurn({ transcriptPath: transcript, appSession, project: PROJECT });
const item = (data) => state.create('items', PROJECT, { title: 'Item', stage: 'execution', session: SESSION, ...data });

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-cost-'));
  transcript = join(mkdtempSync(join(tmpdir(), 'transcript-')), 's.jsonl');
  writeFileSync(transcript, msg('m1') + msg('m2'));
});

test("adds the turn to the session's live item", async () => {
  item({});
  const r = turn();
  assert.equal(r.item, 'F1');
  assert.equal(r.delta.calls, 2);
  assert.equal(itemCost(PROJECT, 'F1').calls, 2);
});

test('the next turn adds only what is new', async () => {
  item({});
  turn();
  appendFileSync(transcript, msg('m3'));
  turn();
  assert.equal(itemCost(PROJECT, 'F1').calls, 3);
});

test('reused session: the new turn goes to the new item', async () => {
  item({ stage: 'done', delivery: { outcome: 'delivered' } });
  item({});
  turn();
  assert.equal(itemCost(PROJECT, 'F2').calls, 2);
  assert.equal(itemCost(PROJECT, 'F1'), null);
});

test('the delivery turn adds to the item delivered in it; the next turn does not', async () => {
  const f1 = item({});
  const at = (min) => new Date(Date.parse('2026-12-03T10:00:00.000Z') + min * 60_000);
  recordTurn({ transcriptPath: transcript, appSession: SESSION, project: PROJECT }, at(0));
  state.update('items', PROJECT, f1.id, { stage: 'done', delivery: { outcome: 'delivered', at: at(5).toISOString() } });
  appendFileSync(transcript, msg('m3'));
  assert.equal(recordTurn({ transcriptPath: transcript, appSession: SESSION, project: PROJECT }, at(6)).item, 'F1');
  assert.equal(itemCost(PROJECT, 'F1').calls, 3);
  appendFileSync(transcript, msg('m4'));
  assert.equal(recordTurn({ transcriptPath: transcript, appSession: SESSION, project: PROJECT }, at(9)).item, null);
  assert.equal(itemCost(PROJECT, 'F1').calls, 3);
});

test('more than one live item in the same session: the most recent', async () => {
  item({});
  item({});
  assert.equal(turn().item, 'F2');
});

test("outside the app it doesn't record", async () => {
  item({});
  const r = turn(null);
  assert.equal(r.item, null);
  assert.equal(r.delta.calls, 2);
  assert.equal(itemCost(PROJECT, 'F1'), null);
});

test('formatCost uses M with one decimal place', async () => {
  const t = { ...emptyTotals(), equivalent: 50_500_000, calls: 1873, compactions: 18, maxContext: 267_400 };
  assert.equal(formatCost(t), '50.5 M token-equivalents · 1,873 calls · 18 compactions · max context 267k');
  assert.equal(formatCost(t, { calls: false }), '50.5 M token-equivalents · 18 compactions · max context 267k');
  assert.match(formatCost({ ...t, equivalent: 850_000 }), /^850k token-equivalents/);
});

test('questions cost lists from largest to smallest', async () => {
  item({ title: 'Small' });
  item({ title: 'Large', session: null });
  turn();
  const large = { ...emptyTotals(), equivalent: 9_000_000, calls: 5, byModel: { 'claude-opus-5-5': 9_000_000 } };
  state.writeJson(join(state.root(), 'cost', PROJECT, 'F2.json'), { item: 'F2', totals: large });
  assert.equal(await run('cost'), 0);
  const lines = text().split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^\S+-F2 · Large — 9.0 M eq · 5 calls/);
  assert.match(lines[1], /-F1 · Small — /);
});

test('questions cost F1 shows by model', async () => {
  item({});
  appendFileSync(transcript, msg('m3', 'claude-sonnet-5-5', 1000));
  turn();
  assert.equal(await run('cost', 'F1'), 0);
  assert.match(text(), /-F1 · Item — .* eq · 3 calls/);
  assert.match(text(), /by model: claude-sonnet-5-5 \d+%, claude-opus-5-5 \d+%/);
  assert.equal(await run('cost', 'F1', '--json'), 0);
  assert.equal(JSON.parse(text()).calls, 3);
});
