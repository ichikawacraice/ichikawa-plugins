import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('away skill: only the operator invokes it, argument on | off', () => {
  const t = read('skills/away/SKILL.md');
  assert.match(t, /^name: away$/m);
  assert.match(t, /^disable-model-invocation: true$/m);
  assert.match(t, /^argument-hint: on \| off$/m);
  assert.match(t, /\$ARGUMENTS/);
  assert.match(t, /questions away on/);
  assert.match(t, /questions away off/);
  assert.match(t, /On return/);
});

test('owner skill: in away mode it stays free, without archiving itself', () => {
  const t = read('skills/owner/SKILL.md');
  assert.match(t, /free \(away mode\)/);
  assert.match(t, /switch --detach/);
  assert.match(t, /reused session/);
});

test('orchestrator skill: Away mode section with reuse and return', () => {
  const t = read('skills/orchestrator/SKILL.md');
  assert.match(t, /^## Away mode$/m);
  assert.match(t, /^### With the operator away$/m);
  assert.match(t, /^### On return$/m);
  assert.match(t, /questions away free/);
  assert.match(t, /clear_session/);
  assert.match(t, /questions away delivered/);
  assert.match(t, /questions away summary --md/);
  assert.match(t, /forget the previous item/);
  assert.doesNotMatch(t, /^- \*\*Away mode\*\* \(the start/m);
});

test('rules.md: the delivery says the owner stays free in away mode', () => {
  assert.match(read('rules.md'), /stays free/);
});
