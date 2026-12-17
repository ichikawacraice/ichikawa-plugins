// The skill hooks' registration and the text that says to call the skill before the step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');
const hooks = JSON.parse(read('plugins/orchestration/hooks/hooks.json')).hooks;
const uses = (group, name) => group.hooks.some((h) => h.command.includes(`/hooks/${name}.mjs`));
const pre = (matcher) => hooks.PreToolUse.filter((g) => g.matcher.split('|').includes(matcher));

test('skill-before-step is on Write, Bash and Agent|Task', () => {
  for (const m of ['Write', 'Bash', 'Agent', 'Task']) {
    assert.ok(pre(m).some((g) => uses(g, 'skill-before-step')), `missing on matcher ${m}`);
  }
});

test('skill-on-request is on UserPromptSubmit', () => {
  assert.ok(hooks.UserPromptSubmit.some((g) => uses(g, 'skill-on-request')));
});

test('rules and owner say to call through the Skill tool, without the summary arrow', () => {
  assert.match(read('plugins/orchestration/rules.md'), /Skill tool/);
  const owner = read('plugins/orchestration/skills/owner/SKILL.md');
  assert.match(owner, /Skill tool/);
  assert.doesNotMatch(owner, /`superpowers:writing-plans` →/);
  // writing-plans defaults to docs/superpowers/plans/: the owner hands it the path the hooks and Inari read.
  assert.match(owner, /superpowers:writing-plans/);
  assert.match(owner, /docs\/plans\//);
  assert.doesNotMatch(owner, /orchestration:(?:plan|execute-plan|debug|tdd|verify-before-done|finish-branch|review|ui-tests|adr)\b/);
});

test('README cites both hooks', () => {
  const readme = read('README.md');
  assert.match(readme, /`skill-before-step`/);
  assert.match(readme, /`skill-on-request`/);
});
