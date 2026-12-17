import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { equivalent, emptyTotals, addTotals, readSince, sessionTranscripts } from '../lib/cost.mjs';

const folder = () => mkdtempSync(join(tmpdir(), 'cost-'));
const msg = (id, input = 10, output = 1, model = 'claude-x') => JSON.stringify({
  type: 'assistant',
  message: { id, model, usage: { input_tokens: input, output_tokens: output } },
});
const write = (lines) => {
  const path = join(folder(), 't.jsonl');
  writeFileSync(path, lines.join('\n') + '\n');
  return path;
};

test('equivalent weighs each token type', () => {
  const usage = {
    input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 2,
    cache_creation: { ephemeral_1h_input_tokens: 100, ephemeral_5m_input_tokens: 40 },
  };
  assert.equal(equivalent(usage), 370);
});

test('equivalent without cache_creation counts the write as 5 min', () => {
  assert.equal(equivalent({ cache_creation_input_tokens: 80 }), 100);
});

test('counts the same message.id once', () => {
  const { totals, mark } = readSince(write([msg('m1'), msg('m1'), msg('m1'), msg('m2')]));
  assert.equal(totals.calls, 2);
  assert.equal(mark.lastId, 'm2');
  assert.deepEqual(Object.keys(totals.byModel), ['claude-x']);
});

test('a missing model becomes unknown', () => {
  const line = JSON.stringify({ type: 'assistant', message: { id: 'a', usage: { input_tokens: 1 } } });
  assert.equal(readSince(write([line])).totals.byModel.unknown, 1);
});

test('continues where it stopped without losing or doubling', () => {
  const path = write([msg('m1', 10), msg('m2', 20), msg('m3', 30)]);
  const whole = readSince(path).totals;
  const lineLength = msg('m1', 10).length + 1;
  const maxBytes = Math.floor(lineLength * 1.5);
  let mark; let sum = emptyTotals(); let rounds = 0;
  do {
    const r = readSince(path, mark, { maxBytes });
    if (rounds === 0) assert.equal(r.totals.calls, 1, 'the cut line is left for the next one');
    sum = addTotals(sum, r.totals);
    mark = r.mark; rounds++;
  } while (mark.offset < statSync(path).size && rounds < 10);
  assert.equal(rounds, 3);
  assert.deepEqual(sum, whole);
});

test("an id cut between rounds doesn't count twice", () => {
  const path = write([msg('m1'), msg('m1'), msg('m2')]);
  const maxBytes = msg('m1').length + 1 + 5;
  const a = readSince(path, undefined, { maxBytes });
  const b = readSince(path, a.mark, { maxBytes: 1 << 20 });
  assert.equal(a.totals.calls + b.totals.calls, 2);
});

test("without a newline in the block it doesn't advance", () => {
  const path = write([msg('m1')]);
  const r = readSince(path, undefined, { maxBytes: 5 });
  assert.equal(r.mark.offset, 0);
  assert.equal(r.totals.calls, 0);
});

test('a missing file returns empty totals and the mark as it came', () => {
  const mark = { offset: 7, lastId: 'x' };
  const r = readSince(join(folder(), 'missing.jsonl'), mark);
  assert.deepEqual(r.totals, emptyTotals());
  assert.deepEqual(r.mark, mark);
});

test("counts compactions, the largest context and ignores a line that isn't JSON", () => {
  const big = JSON.stringify({ type: 'assistant', message: { id: 'g', usage: { input_tokens: 5, cache_creation_input_tokens: 10, cache_read_input_tokens: 100 } } });
  const compact = JSON.stringify({ type: 'system', subtype: 'compact_boundary' });
  const { totals } = readSince(write([msg('m1'), 'junk {', compact, big, compact]));
  assert.equal(totals.compactions, 2);
  assert.equal(totals.maxContext, 115);
});

test('addTotals adds everything and takes the max context', () => {
  const a = { ...emptyTotals(), calls: 1, maxContext: 5, byModel: { x: 1 } };
  const b = { ...emptyTotals(), calls: 2, maxContext: 9, byModel: { x: 2, y: 3 } };
  const s = addTotals(a, b);
  assert.equal(s.calls, 3);
  assert.equal(s.maxContext, 9);
  assert.deepEqual(s.byModel, { x: 3, y: 3 });
});

test("finds the subagents' transcripts", () => {
  const dir = folder();
  const main = join(dir, 'x.jsonl');
  writeFileSync(main, '');
  mkdirSync(join(dir, 'x', 'subagents'), { recursive: true });
  writeFileSync(join(dir, 'x', 'subagents', 'a.jsonl'), '');
  assert.deepEqual(sessionTranscripts(main).sort(), [main, join(dir, 'x', 'subagents', 'a.jsonl')].sort());
});
