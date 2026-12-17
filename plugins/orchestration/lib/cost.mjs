// Cost meter: an incremental sum of the session transcripts' tokens, in token-equivalents.
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, folderOf } from './state.mjs';

/** Weights per token type, the same as the measurement. They aren't prices: the text to the operator says "token-equivalents". */
export const WEIGHTS = { input: 1, write1h: 2, write5m: 1.25, read: 0.1, output: 5 };

/** Ceiling of bytes read per round: a huge transcript is consumed a little at a time, turn by turn. */
export const MAX_BYTES_PER_ROUND = 20 * 1024 * 1024;

const UNKNOWN_MODEL = 'unknown';
const NEWLINE = 0x0a;
const INITIAL_MARK = { offset: 0, lastId: null };

const num = (value) => (Number.isFinite(value) ? value : 0);

/** Splits the usage tokens by type. Without `cache_creation`, a cache write counts as 5 min. */
function split(usage) {
  const creation = usage.cache_creation;
  const has1h = creation && typeof creation === 'object';
  return {
    input: num(usage.input_tokens),
    write1h: has1h ? num(creation.ephemeral_1h_input_tokens) : 0,
    write5m: has1h ? num(creation.ephemeral_5m_input_tokens) : num(usage.cache_creation_input_tokens),
    read: num(usage.cache_read_input_tokens),
    output: num(usage.output_tokens),
  };
}

const weigh = (t) =>
  t.input * WEIGHTS.input + t.write1h * WEIGHTS.write1h + t.write5m * WEIGHTS.write5m
  + t.read * WEIGHTS.read + t.output * WEIGHTS.output;

export const equivalent = (usage) => weigh(split(usage ?? {}));

export const emptyTotals = () => ({
  equivalent: 0, input: 0, write1h: 0, write5m: 0, read: 0, output: 0,
  calls: 0, compactions: 0, maxContext: 0, byModel: {},
});

export function addTotals(a, b) {
  const byModel = { ...a.byModel };
  for (const [model, value] of Object.entries(b.byModel)) byModel[model] = (byModel[model] ?? 0) + value;
  return {
    equivalent: a.equivalent + b.equivalent,
    input: a.input + b.input,
    write1h: a.write1h + b.write1h,
    write5m: a.write5m + b.write5m,
    read: a.read + b.read,
    output: a.output + b.output,
    calls: a.calls + b.calls,
    compactions: a.compactions + b.compactions,
    maxContext: Math.max(a.maxContext, b.maxContext),
    byModel,
  };
}

/** Reads the block [offset, offset+maxBytes) and returns only up to the last `\n` (whole lines). */
function readBlock(path, offset, maxBytes) {
  const size = statSync(path).size;
  const count = Math.min(maxBytes, Math.max(0, size - offset));
  if (count === 0) return Buffer.alloc(0);
  const buffer = Buffer.alloc(count);
  const fd = openSync(path, 'r');
  let read = 0;
  try {
    while (read < count) {
      const n = readSync(fd, buffer, read, count - read, offset + read);
      if (n === 0) break;
      read += n;
    }
  } finally {
    closeSync(fd);
  }
  const end = buffer.subarray(0, read).lastIndexOf(NEWLINE);
  return end < 0 ? Buffer.alloc(0) : buffer.subarray(0, end + 1);
}

/** Adds up what's in the transcript after the mark; returns the round's totals and the new mark. */
export function readSince(path, mark = INITIAL_MARK, { maxBytes = MAX_BYTES_PER_ROUND } = {}) {
  const totals = emptyTotals();
  if (!existsSync(path)) return { totals, mark };
  const block = readBlock(path, mark.offset, maxBytes);
  let lastId = mark.lastId;
  for (const line of block.toString('utf8').split('\n')) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry?.type === 'system' && entry.subtype === 'compact_boundary') {
      totals.compactions += 1;
      continue;
    }
    const message = entry?.message;
    if (entry?.type !== 'assistant' || !message?.usage) continue;
    if (message.id != null && message.id === lastId) continue;
    if (message.id != null) lastId = message.id;
    const tokens = split(message.usage);
    const weight = weigh(tokens);
    for (const field of Object.keys(tokens)) totals[field] += tokens[field];
    totals.equivalent += weight;
    totals.calls += 1;
    totals.maxContext = Math.max(totals.maxContext, tokens.input + tokens.write1h + tokens.write5m + tokens.read);
    const model = message.model || UNKNOWN_MODEL;
    totals.byModel[model] = (totals.byModel[model] ?? 0) + weight;
  }
  return { totals, mark: { offset: mark.offset + block.length, lastId } };
}

/** The session's transcript and the subagents' `*.jsonl`, in `<transcript without .jsonl>/subagents/`. */
export function sessionTranscripts(transcriptPath) {
  const out = [transcriptPath];
  const subagentsFolder = join(transcriptPath.replace(/\.jsonl$/, ''), 'subagents');
  if (existsSync(subagentsFolder)) {
    for (const name of readdirSync(subagentsFolder).sort()) {
      if (name.endsWith('.jsonl')) out.push(join(subagentsFolder, name));
    }
  }
  return out;
}

/** The item's accumulated cost (`cost/<project>/<id>.json`), or `null` if there's no measurement yet. */
export function itemCost(project, id) {
  return readJson(join(folderOf('cost', project), `${String(id).toUpperCase()}.json`))?.totals ?? null;
}

const MILLION = 1_000_000;
const THOUSAND = 1_000;
const LOCALE = 'en-US';

/** `50.5 M` from 1 M up, otherwise `850k`. */
export function abbreviate(n) {
  if (n >= MILLION) return `${(n / MILLION).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M`;
  return `${Math.round(n / THOUSAND).toLocaleString(LOCALE)}k`;
}

/**
 * `50.5 M token-equivalents · 1,873 calls · 18 compactions · max context 267k`.
 * With `{ calls: false }` it leaves out the calls part (the Inari card).
 */
export function formatCost(totals, { calls = true } = {}) {
  return [
    `${abbreviate(totals.equivalent)} token-equivalents`,
    calls ? `${totals.calls.toLocaleString(LOCALE)} calls` : null,
    `${totals.compactions.toLocaleString(LOCALE)} compactions`,
    `max context ${Math.round(totals.maxContext / THOUSAND).toLocaleString(LOCALE)}k`,
  ].filter(Boolean).join(' · ');
}
