#!/usr/bin/env node
// PreToolUse (Read): large text read whole, without `limit` or `offset`, is refused.
// The whole file goes into the context and every following call rereads it (cache). The refusal says to read the excerpt.
// Passes: with limit/offset, image/PDF/notebook, missing file, directory and a file up to the limit.
import { fileURLToPath } from 'node:url';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { readInput, respond, run } from './common.mjs';

export const READ_LIMIT_BYTES = 60_000;
export const NO_LIMIT = /\.(png|jpe?g|gif|webp|svg|pdf|ipynb)$/i;
const BYTES_PER_TOKEN = 4;
const BYTES_PER_KB = 1000;

const given = (v) => v !== undefined && v !== null;
const number = (n) => n.toLocaleString('en-US');

function countLines(path) {
  const text = readFileSync(path, 'utf8');
  if (!text) return 0;
  const breaks = text.split('\n').length - 1;
  return text.endsWith('\n') ? breaks : breaks + 1;
}

export function decide(input) {
  if (input.tool_name !== 'Read') return null;
  const i = input.tool_input ?? {};
  const file = i.file_path;
  if (typeof file !== 'string' || file === '') return null;
  if (given(i.limit) || given(i.offset)) return null;
  if (NO_LIMIT.test(file)) return null;

  let bytes;
  let path;
  try {
    path = resolve(input.cwd ?? process.cwd(), file);
    const st = statSync(path);
    if (st.isDirectory()) return null;
    bytes = st.size;
  } catch {
    return null;
  }
  if (bytes <= READ_LIMIT_BYTES) return null;

  const kb = number(Math.round(bytes / BYTES_PER_KB));
  const thousand = number(Math.round(bytes / BYTES_PER_TOKEN / BYTES_PER_KB));
  const lines = number(countLines(path));
  return `${file} is ${kb} KB (~${thousand}k tokens) and would go whole into the context, which every following call rereads. Read the excerpt: Grep for what you're after and Read with offset/limit (the file has ${lines} lines).`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('large-read', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
