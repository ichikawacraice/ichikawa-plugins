// O registro dos hooks de skill e o texto que manda chamar a skill antes do passo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../../../', import.meta.url));
const ler = (p) => readFileSync(raiz + p, 'utf8');
const hooks = JSON.parse(ler('plugins/orquestracao/hooks/hooks.json')).hooks;
const usa = (grupo, nome) => grupo.hooks.some((h) => h.command.includes(`/hooks/${nome}.mjs`));
const pre = (matcher) => hooks.PreToolUse.filter((g) => g.matcher.split('|').includes(matcher));

test('skill-antes-do-passo está em Write, Bash e Agent|Task', () => {
  for (const m of ['Write', 'Bash', 'Agent', 'Task']) {
    assert.ok(pre(m).some((g) => usa(g, 'skill-antes-do-passo')), `falta no matcher ${m}`);
  }
});

test('skill-no-pedido está no UserPromptSubmit', () => {
  assert.ok(hooks.UserPromptSubmit.some((g) => usa(g, 'skill-no-pedido')));
});

test('regras e dona mandam chamar pela ferramenta Skill, sem a seta de resumo', () => {
  assert.match(ler('plugins/orquestracao/regras.md'), /ferramenta Skill/);
  const dona = ler('plugins/orquestracao/skills/dona/SKILL.md');
  assert.match(dona, /ferramenta Skill/);
  assert.doesNotMatch(dona, /`orquestracao:planejar` →/);
});

test('README cita os dois hooks', () => {
  const readme = ler('README.md');
  assert.match(readme, /`skill-antes-do-passo`/);
  assert.match(readme, /`skill-no-pedido`/);
});
