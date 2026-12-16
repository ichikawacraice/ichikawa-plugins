import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decide, READ_LIMIT_BYTES } from '../hooks/large-read.mjs';

const folder = mkdtempSync(join(tmpdir(), 'large-read-'));
const large = join(folder, 'large.txt');
// 70,000 bytes in 700 lines of 100 bytes
writeFileSync(large, `${'x'.repeat(99)}\n`.repeat(700));
const small = join(folder, 'small.txt');
writeFileSync(small, 'y'.repeat(10_000));
const image = join(folder, 'photo.PNG');
writeFileSync(image, Buffer.alloc(70_000));

const read = (file_path, extra = {}, cwd = folder) => decide({ tool_name: 'Read', cwd, tool_input: { file_path, ...extra } });

test('large text without a limit is refused, with KB, tokens and lines', () => {
  assert.equal(READ_LIMIT_BYTES, 60_000);
  const reason = read(large);
  assert.ok(reason.startsWith(`${large} is 70 KB (~18k tokens)`));
  assert.match(reason, /Grep for what you're after and Read with offset\/limit \(the file has 700 lines\)\./);
});

test('with limit or offset it passes', () => {
  assert.equal(read(large, { limit: 200 }), null);
  assert.equal(read(large, { offset: 10 }), null);
  assert.notEqual(read(large, { limit: null }), null);
});

test('a small file passes', () => assert.equal(read(small), null));
test('a large image passes', () => assert.equal(read(image), null));
test('a missing file passes', () => assert.equal(read(join(folder, 'missing.txt')), null));
test('a directory passes', () => { mkdirSync(join(folder, 'd'), { recursive: true }); assert.equal(read(join(folder, 'd')), null); });
test('a relative path resolves against the cwd and shows as given', () => {
  assert.match(read('large.txt'), /^large\.txt is 70 KB/);
});
test('another tool passes', () => assert.equal(decide({ tool_name: 'Grep', tool_input: { file_path: large } }), null));
