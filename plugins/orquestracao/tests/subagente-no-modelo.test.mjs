import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../hooks/subagente-no-modelo.mjs';

const chamar = (tool_input, tool_name = 'Agent') => decidir({ tool_name, tool_input });

test('general-purpose sem model é recusado, com o tipo e a saída barata no texto', () => {
  const motivo = chamar({ subagent_type: 'general-purpose', prompt: 'x' });
  assert.match(motivo, /subagente general-purpose sem model roda em Opus/);
  assert.match(motivo, /orquestracao:executor/);
  assert.match(motivo, /orquestracao:explorador/);
});

test('Explore sem model é recusado', () => {
  assert.match(chamar({ subagent_type: 'Explore' }), /subagente Explore sem model/);
});

test('sem subagent_type é tratado como general-purpose; vale também para Task', () => {
  assert.match(chamar({ prompt: 'x' }), /subagente general-purpose sem model/);
  assert.match(chamar({ prompt: 'x' }, 'Task'), /subagente general-purpose sem model/);
});

test('model vazio ou só espaço conta como ausente', () => {
  assert.match(chamar({ model: '' }), /sem model/);
  assert.match(chamar({ model: '   ' }), /sem model/);
});

test('com model preenchido passa', () => {
  assert.equal(chamar({ subagent_type: 'general-purpose', model: 'haiku' }), null);
});

test('outros tipos passam: executor e fork', () => {
  assert.equal(chamar({ subagent_type: 'orquestracao:executor' }), null);
  assert.equal(chamar({ subagent_type: 'fork' }), null);
});

test('outra ferramenta passa', () => {
  assert.equal(chamar({ prompt: 'x' }, 'Bash'), null);
});
