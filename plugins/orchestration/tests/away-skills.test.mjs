// shortcut: this file checks Portuguese skill text and the skill's own scripts; Task 8 translates the skills and this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => readFileSync(join(raiz, p), 'utf8');

test('skill ausente: só o operador invoca, argumento on | off', () => {
  const t = ler('skills/ausente/SKILL.md');
  assert.match(t, /^name: ausente$/m);
  assert.match(t, /^disable-model-invocation: true$/m);
  assert.match(t, /^argument-hint: on \| off$/m);
  assert.match(t, /\$ARGUMENTS/);
  assert.match(t, /perguntas ausente on/);
  assert.match(t, /perguntas ausente off/);
  assert.match(t, /Na volta/);
});

test('skill dona: no modo ausente fica livre, sem se arquivar', () => {
  const t = ler('skills/dona/SKILL.md');
  assert.match(t, /livre \(modo ausente\)/);
  assert.match(t, /switch --detach/);
  assert.match(t, /sessão reaproveitada/);
});

test('skill orquestradora: seção Modo ausente com reaproveitamento e volta', () => {
  const t = ler('skills/orquestradora/SKILL.md');
  assert.match(t, /^## Modo ausente$/m);
  assert.match(t, /^### Com o operador fora$/m);
  assert.match(t, /^### Na volta$/m);
  assert.match(t, /perguntas ausente livres/);
  assert.match(t, /clear_session/);
  assert.match(t, /perguntas ausente entregue/);
  assert.match(t, /perguntas ausente resumo --md/);
  assert.match(t, /esqueça o item anterior/);
  assert.doesNotMatch(t, /^- \*\*Modo ausente\*\* \(o início/m);
});

test('regras.md: a entrega diz que a dona fica livre no modo ausente', () => {
  assert.match(ler('regras.md'), /fica livre/);
});
