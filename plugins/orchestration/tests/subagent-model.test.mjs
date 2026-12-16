import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../hooks/subagent-model.mjs';

const call = (tool_input, tool_name = 'Agent') => decide({ tool_name, tool_input });

test('general-purpose without model is refused, with the type and the cheap way out in the text', () => {
  const reason = call({ subagent_type: 'general-purpose', prompt: 'x' });
  assert.match(reason, /a general-purpose subagent without model runs on Opus/);
  assert.match(reason, /orchestration:executor/);
  assert.match(reason, /orchestration:explorer/);
});

test('Explore without model is refused', () => {
  assert.match(call({ subagent_type: 'Explore' }), /a Explore subagent without model/);
});

test('without subagent_type it counts as general-purpose; also for Task', () => {
  assert.match(call({ prompt: 'x' }), /general-purpose subagent without model/);
  assert.match(call({ prompt: 'x' }, 'Task'), /general-purpose subagent without model/);
});

test('an empty or blank model counts as missing', () => {
  assert.match(call({ model: '' }), /without model/);
  assert.match(call({ model: '   ' }), /without model/);
});

test('with a model it passes', () => {
  assert.equal(call({ subagent_type: 'general-purpose', model: 'haiku' }), null);
});

test('other types pass: executor and fork', () => {
  assert.equal(call({ subagent_type: 'orchestration:executor' }), null);
  assert.equal(call({ subagent_type: 'fork' }), null);
});

test('another tool passes', () => {
  assert.equal(call({ prompt: 'x' }, 'Bash'), null);
});
