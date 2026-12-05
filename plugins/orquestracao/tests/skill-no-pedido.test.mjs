import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lembrete } from '../hooks/skill-no-pedido.mjs';

const DEPURAR = 'orquestracao:depurar';
const BRAIN = 'orquestracao:brainstorming';

for (const p of ['o botão de salvar não funciona', 'deu erro no build', 'o teste quebrou', 'bug no carrinho']) {
  test(`bug: ${p}`, () => {
    const r = lembrete(p);
    assert.ok(r?.includes(DEPURAR), r);
  });
}

for (const p of ['quero criar uma tela de relatório', 'e se a gente mudasse o fluxo', 'pensa comigo', 'nova função de exportar']) {
  test(`novo/vago: ${p}`, () => {
    const r = lembrete(p);
    assert.ok(r?.includes(BRAIN), r);
  });
}

test('os dois tipos juntos', () => {
  const r = lembrete('o login quebrou, e quero criar uma tela nova de acesso');
  assert.ok(r.includes(DEPURAR) && r.includes(BRAIN));
});

for (const p of [
  'ok, pode seguir',
  '/orquestracao:ausente on',
  'deu erro <cross-session-message from="x">oi</cross-session-message>',
  'bug <side-sessions-event>x</side-sessions-event>',
  'quero criar <task-notification>x</task-notification>',
  '',
  undefined,
]) {
  test(`null: ${String(p).slice(0, 30)}`, () => assert.equal(lembrete(p), null));
}

test('resposta do Inari repassada pela barra não ganha lembrete', async () => {
  const { lembrete } = await import('../hooks/skill-no-pedido.mjs');
  assert.equal(lembrete('ICH-Q32 · pergunta aberta por esta sessão («Forçar skills?»), resposta do operador pelo Inari: faça isso, pra brainstorm e debugging precisa de hook?'), null);
  assert.equal(lembrete('IZA-Q9 · resposta do operador pelo Inari à pergunta «Nova tela?», aberta 10:00: quero sim, o bug some'), null);
  // sessão aberta antes do release ainda recebe o texto antigo, da página
  assert.equal(lembrete('IZA-Q9 · resposta do operador pela página à pergunta «Nova tela?», aberta 10:00: quero sim, o bug some'), null);
});
