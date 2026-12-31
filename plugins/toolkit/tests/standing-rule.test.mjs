import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SKILL = join(import.meta.dirname, '..', 'skills', 'close-finished-threads', 'SKILL.md');
// Claude Code cuts each skill's listing entry here, whatever the budget.
const LISTING_CAP = 1536;
// The Claude app was seen cutting descriptions near 150 characters when many skills are installed (2026-12-29).
const APP_CUT = 145;

test('the thread rule fits whole in the description, the only part every session reads', () => {
  const description = readFileSync(SKILL, 'utf8').match(/^description: '(.+)'$/m)?.[1].replaceAll("''", "'") ?? '';
  assert.ok(description.length < LISTING_CAP, `${description.length} characters`);
  const start = description.slice(0, APP_CUT);
  assert.match(start, /every claude\.ai project thread turn/);
  assert.match(start, /resolves it if done/);
  assert.match(start, /in its title/);
  assert.match(start, /approval to chat/);
});
