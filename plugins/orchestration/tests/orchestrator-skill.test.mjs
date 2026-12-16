// shortcut: this file checks Portuguese skill text and the skill's own scripts; Task 8 translates the skills and this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const skill = readFileSync(new URL('../skills/orquestradora/SKILL.md', import.meta.url), 'utf8');
const pedidoNovo = skill.slice(skill.indexOf('## Pedido novo'), skill.indexOf('## Enquanto as donas trabalham'));

// Medido em 04/12/2026 no Izanagi (IZA-F753): a orquestradora mandou o explorador antes de abrir a dona, o turno
// acabou esperando por ele, e o start_session caiu no turno do aviso do subagente, que o app recusa. Virou cartão,
// e por cima ela gravou a pergunta "abro a dona?": três janelas para uma dona.
test('skill orquestradora: a dona abre no turno da mensagem do operador, sem subagente antes', () => {
  assert.doesNotMatch(pedidoNovo, /pelo `orquestracao:explorador`\) antes de passar adiante/);
  assert.match(pedidoNovo, /no mesmo turno da mensagem do operador/);
  assert.match(pedidoNovo, /nunca subagente antes do `start_session`/);
});

test('skill orquestradora: cartão recusado não ganha pergunta de "abro?"', () => {
  assert.match(pedidoNovo, /o cartão já é a pergunta/);
  assert.match(pedidoNovo, /proposal_id/);
});
