import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const PLUGINS = join(import.meta.dirname, '..', '..');

// Skills of superpowers, which left the kit on 2026-12-27: a prompt that names one sends the session to a skill it doesn't have.
const RETIRED = /superpowers|`(?:[\w-]+:)?(?:brainstorming|writing-plans|executing-plans|subagent-driven-development|dispatching-parallel-agents|systematic-debugging|test-driven-development|verification-before-completion|requesting-code-review|receiving-code-review|using-git-worktrees|finishing-a-development-branch|writing-skills)`/;

const prompts = readdirSync(PLUGINS, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.md'))
  .map((e) => join(e.parentPath, e.name))
  .filter((p) => /[\\/](skills|agents|commands)[\\/]/.test(p));

test('no skill, agent or command names a skill that left the kit', () => {
  assert.ok(prompts.length > 0, 'found no prompt file');
  const bad = prompts.flatMap((p) => readFileSync(p, 'utf8').split('\n')
    .flatMap((line, i) => (RETIRED.test(line) ? [`${relative(PLUGINS, p)}:${i + 1}`] : [])));
  assert.deepEqual(bad, []);
});
