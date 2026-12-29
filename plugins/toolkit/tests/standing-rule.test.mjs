import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SKILL = join(import.meta.dirname, '..', 'skills', 'close-finished-threads', 'SKILL.md');
// Claude Code cuts each skill's listing entry here, whatever the budget.
const LISTING_CAP = 1536;

test('the thread rule fits whole in the description, the only part every session reads', () => {
  const description = readFileSync(SKILL, 'utf8').match(/^description: (.+)$/m)?.[1] ?? '';
  assert.ok(description.length < LISTING_CAP, `${description.length} characters`);
  assert.match(description, /every turn/);
  assert.match(description, /resolve the thread/);
  assert.match(description, /thread title/);
});
