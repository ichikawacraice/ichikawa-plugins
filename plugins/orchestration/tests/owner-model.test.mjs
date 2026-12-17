import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide } from '../hooks/owner-model.mjs';

const BRIEF = 'You are the owner of item IZA-F7 · Login. Follow the orchestration:owner skill.\nModel: medium Opus — ordinary item, plans and hands off to the executor.';
const open = (input) => decide({ tool_name: 'mcp__ccd_session__start_session', tool_input: { initiation: 'user_asked', title: 'IZA-F7 · Login', context: 'fresh', ...input } });

test('a session with a brief but no model or effort is refused, with the rule in the message', () => {
  const reason = open({ prompt: BRIEF });
  assert.match(reason, /model/);
  assert.match(reason, /effort/);
  assert.match(reason, /High Opus/);
  assert.match(reason, /Medium Sonnet/);
});

test('missing only one of the two is refused too', () => {
  assert.match(open({ prompt: BRIEF, model: 'claude-opus-5-5' }), /effort/);
  assert.match(open({ prompt: BRIEF, effort: 'medium' }), /model/);
});

test('with explicit model and effort and the Model: line in the brief, it passes', () => {
  assert.equal(open({ prompt: BRIEF, model: 'claude-opus-5-5', effort: 'medium' }), null);
  assert.equal(open({ prompt: BRIEF.replace('medium Opus', 'medium Sonnet'), model: 'claude-sonnet-5-5', effort: 'medium', initiation: 'own_initiative' }), null);
});

test('a brief without the Model: line is refused, asking for the choice and the why', () => {
  const reason = open({ prompt: 'You are the owner of item IZA-F7 · Login.', model: 'claude-opus-5-5', effort: 'medium' });
  assert.match(reason, /Model:/);
});

test("what doesn't take model/effort passes: an existing proposal, a title-only offer, fork, cloud, preset, hand_off", () => {
  assert.equal(open({ proposal_id: 'task_1', initiation: undefined, title: undefined }), null);
  assert.equal(open({ initiation: 'offer' }), null);
  assert.equal(open({ prompt: BRIEF, context: 'fork' }), null);
  assert.equal(open({ prompt: BRIEF, target: 'cloud' }), null);
  assert.equal(open({ prompt: BRIEF, preset: 'my-preset' }), null);
  assert.equal(decide({ tool_name: 'mcp__ccd_session__hand_off_to_session', tool_input: { title: 'IZA-F7 · x', remaining_plan: 'x' } }), null);
});

test("a proposal started by proposal_id passes, even with the brief: the app doesn't guarantee model/effort in that call", () => {
  assert.equal(open({ proposal_id: 'task_1', initiation: undefined, prompt: BRIEF }), null);
});

test("the orchestrator skill's brief template passes the hook, and the owner skill reads the same Model: line", () => {
  const skill = readFileSync(new URL('../skills/orchestrator/SKILL.md', import.meta.url), 'utf8');
  const template = skill.slice(skill.indexOf('**Owner brief**')).match(/```\n([\s\S]*?)```/)?.[1];
  assert.ok(template, 'the orchestrator skill has the brief template');
  assert.match(template, /^Model:\s*\S/m);
  const input = { tool_name: 'mcp__ccd_session__start_session', tool_input: { model: 'claude-opus-5-5', effort: 'medium', prompt: template } };
  assert.equal(decide(input), null);
  const owner = readFileSync(new URL('../skills/owner/SKILL.md', import.meta.url), 'utf8');
  assert.match(owner, /^- \*\*Model:\*\*/m);
  assert.match(owner, /`Orchestrator:` line/);
});
