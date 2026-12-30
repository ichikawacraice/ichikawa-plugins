import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fill, format, parseEnv } from '../skills/project-handoff/scripts/fill-env.mjs';

const SCRIPT = join(import.meta.dirname, '../skills/project-handoff/scripts/fill-env.mjs');
const source = (label, text) => ({ label, entries: parseEnv(text) });
const values = (text) => Object.fromEntries(parseEnv(text).map((e) => [e.name, e.value]));

test('fills the empty names, keeps what the user typed and reports the rest', () => {
  const { text, report } = fill('# note\nA=\nMINE=typed\nGONE=\n', [source('x', 'export A="one two" # c\nMINE=other\nEXTRA=1\n')]);
  assert.deepEqual(values(text), { A: 'one two', MINE: 'typed', GONE: '' });
  assert.match(text, /^# note\n/);
  assert.deepEqual(report.missing, [{ name: 'GONE' }]);
  assert.deepEqual(report.kept, [{ name: 'MINE' }]);
});

test('sources that disagree leave the name empty', () => {
  const { text, report } = fill('A=\nB=\n', [source('x', 'A=1\nB=same'), source('y', "A=2\nB='same'")]);
  assert.deepEqual(values(text), { A: '', B: 'same' });
  assert.deepEqual(report.conflict, [{ name: 'A', from: ['x', 'y'] }]);
});

test('reads multi-line, hash and unclosed-quote values without swallowing the next name', () => {
  const text = 'KEY="-----BEGIN\nabc\n-----END"\nURL=https://h/p#frag\nODD="x\nNEXT=2\n';
  assert.deepEqual(values(text), { KEY: '-----BEGIN\nabc\n-----END', URL: 'https://h/p#frag', ODD: '"x', NEXT: '2' });
});

test('a value from the session survives being written and read again', () => {
  for (const v of ['plain', 'a b', "it's", 'l1\nl2', '{"a":"b\\\\n"}', 'p#w', '$HOME', 'back\\slash\'n', "it's\ntwo lines", 'q"\'\n\\n']) {
    assert.equal(values(`A=${format(v)}`).A, v);
  }
});

test('the command never prints a value and leaves the file readable only by the user', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'fill-env-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = join(dir, 'variables.env');
  writeFileSync(target, 'FILL_ENV_FILE=\nFILL_ENV_SESSION=\n');
  writeFileSync(join(dir, '.env'), 'FILL_ENV_FILE=hidden-one\n');
  const out = execFileSync(process.execPath, [SCRIPT, target, '--from-env', join(dir, '.env')], { encoding: 'utf8', env: { ...process.env, FILL_ENV_SESSION: 'hidden-two' } });
  assert.match(out, /filled\tFILL_ENV_FILE/);
  assert.match(out, /filled\tFILL_ENV_SESSION\tthis session/);
  assert.doesNotMatch(out, /hidden/);
  assert.deepEqual(values(readFileSync(target, 'utf8')), { FILL_ENV_FILE: 'hidden-one', FILL_ENV_SESSION: 'hidden-two' });
  if (process.platform !== 'win32') assert.equal(statSync(target).mode & 0o777, 0o600);
});
