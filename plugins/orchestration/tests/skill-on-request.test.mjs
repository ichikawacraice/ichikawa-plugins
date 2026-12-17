import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminder } from '../hooks/skill-on-request.mjs';

const DEBUG = 'superpowers:systematic-debugging';
const BRAIN = 'superpowers:brainstorming';

// The operator writes in Portuguese: the PT cases stay, the EN ones come along.
for (const p of ['o botão de salvar não funciona', 'deu erro no build', 'o teste quebrou', 'bug no carrinho', "the save button doesn't work", 'the build is broken']) {
  test(`bug: ${p}`, () => {
    const r = reminder(p);
    assert.ok(r?.includes(DEBUG), r);
  });
}

for (const p of ['quero criar uma tela de relatório', 'e se a gente mudasse o fluxo', 'pensa comigo', 'nova função de exportar', 'what if we changed the flow', 'create a report screen']) {
  test(`new/vague: ${p}`, () => {
    const r = reminder(p);
    assert.ok(r?.includes(BRAIN), r);
  });
}

test('both kinds together', () => {
  const r = reminder('o login quebrou, e quero criar uma tela nova de acesso');
  assert.ok(r.includes(DEBUG) && r.includes(BRAIN));
  assert.ok(!r.includes('orchestration:'), 'the removed orchestration skills are not named');
});

for (const p of [
  'ok, pode seguir',
  'ok, go ahead',
  '/orchestration:away on',
  'deu erro <cross-session-message from="x">oi</cross-session-message>',
  'bug <side-sessions-event>x</side-sessions-event>',
  'quero criar <task-notification>x</task-notification>',
  '',
  undefined,
]) {
  test(`null: ${String(p).slice(0, 30)}`, () => assert.equal(reminder(p), null));
}

test("an Inari answer relayed by the bar doesn't get a reminder", () => {
  assert.equal(reminder("ICH-Q32 · question opened by this session («Force skills?»), operator's answer via Inari: do it, for brainstorm and debugging does it need a hook?"), null);
  assert.equal(reminder("IZA-Q9 · operator's answer via Inari to the question «New screen?», opened 10:00: yes I want it, the bug goes away"), null);
  // a session opened before the release still gets the old Portuguese text
  assert.equal(reminder('IZA-Q9 · resposta do operador pelo Inari à pergunta «Nova tela?», aberta 10:00: quero sim, o bug some'), null);
  assert.equal(reminder('IZA-Q9 · resposta do operador pela página à pergunta «Nova tela?», aberta 10:00: quero sim, o bug some'), null);
});
