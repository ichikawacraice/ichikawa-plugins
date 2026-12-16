import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir, skillsChamadas } from '../hooks/skill-antes-do-passo.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'skill-antes-'));
const chamou = (nome) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: `orquestracao:${nome}` } }] } });
const transcrito = (linhas) => { const p = join(tmp, `t${Math.random().toString(36).slice(2)}.jsonl`); writeFileSync(p, linhas.join('\n')); return p; };
const S = (...nomes) => new Set(nomes);

const plano = (content, extra = {}) => ({ tool_name: 'Write', cwd: tmp, tool_input: { file_path: join(tmp, 'docs/planos/2026-12-01-novo.md'), content }, ...extra });
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const powershell = (command) => ({ tool_name: 'PowerShell', tool_input: { command } });
const agente = (subagent_type, tool_name = 'Agent') => ({ tool_name, tool_input: { subagent_type, prompt: 'x' } });

test('skillsChamadas acha tool_use Skill e command-name, e ignora texto solto', () => {
  const p = transcrito([
    chamou('planejar'),
    JSON.stringify({ type: 'user', message: { content: '<command-name>/orquestracao:brainstorming</command-name>' } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'use orquestracao:depurar antes' }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'tdd' } }] } }),
  ]);
  const c = skillsChamadas(p);
  assert.ok(c.has('planejar') && c.has('brainstorming') && c.has('tdd'));
  assert.ok(!c.has('depurar'));
  assert.equal(skillsChamadas(join(tmp, 'nao-existe.jsonl')).size, 0);
});

test('plano novo sem planejar é recusado', () => {
  assert.match(decidir(plano('# x\n## Desenho\nok'), S()), /orquestracao:planejar/);
});

test('plano novo com planejar, sem Desenho e sem brainstorming, é recusado', () => {
  const m = decidir(plano('# x\nsem nada'), S('planejar'));
  assert.match(m, /orquestracao:brainstorming/);
  assert.match(m, /Desenho: dispensado/);
});

test('plano com Desenho dispensado, com ## Desenho ou com brainstorming passa', () => {
  assert.equal(decidir(plano('Desenho: dispensado — bug de uma linha'), S('planejar')), null);
  assert.equal(decidir(plano('## Desenho\nx'), S('planejar')), null);
  assert.equal(decidir(plano('nada'), S('planejar', 'brainstorming')), null);
});

test('Write sobre plano que já existe passa sem planejar', () => {
  mkdirSync(join(tmp, 'docs/planos'), { recursive: true });
  writeFileSync(join(tmp, 'docs/planos/2026-12-01-velho.md'), 'x');
  assert.equal(decidir(plano('x', { tool_input: { file_path: join(tmp, 'docs/planos/2026-12-01-velho.md'), content: 'x' } }), S()), null);
});

test('arquivo fora de docs/planos passa', () => {
  assert.equal(decidir({ tool_name: 'Write', cwd: tmp, tool_input: { file_path: join(tmp, 'docs/outro.md'), content: 'x' } }, S()), null);
});

test('executor sem executar-plano é recusado; com passa; outro agente passa; Task também', () => {
  assert.match(decidir(agente('orquestracao:executor'), S()), /orquestracao:executar-plano/);
  assert.match(decidir(agente('orquestracao:executor', 'Task'), S()), /orquestracao:executar-plano/);
  assert.equal(decidir(agente('orquestracao:executor'), S('executar-plano')), null);
  assert.equal(decidir(agente('orquestracao:explorador'), S()), null);
});

test('commit fix sem depurar é recusado, em todas as formas', () => {
  for (const c of [
    'git commit -m "fix: x"',
    "git commit -m 'fix(barra): x'",
    'git commit -m "fix!: x"',
    'git commit -am fix: x',
    'git commit -m "$(cat <<\'EOF\'\nfix: x\n\nCorpo\nEOF\n)"',
  ]) assert.match(decidir(bash(c), S()), /orquestracao:depurar/, c);
});

test('commit fix com depurar ou receber-revisao passa; commit não-fix passa', () => {
  assert.equal(decidir(bash('git commit -m "fix: x"'), S('depurar')), null);
  assert.equal(decidir(bash('git commit -m "fix: x"'), S('receber-revisao')), null);
  assert.equal(decidir(bash('git commit -m "feat: fix x"'), S()), null);
  assert.equal(decidir(bash('git commit -m "fixture: x"'), S()), null);
  assert.equal(decidir(bash('git status'), S()), null);
  assert.equal(decidir(bash('git commit -m "$(cat <<\'EOF\'\nfeat: x\n\nfix: y\nEOF\n)"'), S()), null);
});

test('no PowerShell o commit fix também é recusado, com -m ou here-string; o here-string no bash não muda nada', () => {
  for (const c of [
    'git commit -m "fix: x"',
    'git.exe commit -m \'fix(barra): x\'',
    "git commit -m @'\nfix: x\n\nCorpo\n'@",
    'git commit -m @"\r\n  fix: x\r\n"@',
  ]) assert.match(decidir(powershell(c), S()), /orquestracao:depurar/, c);
  assert.equal(decidir(powershell("git commit -m @'\nfeat: x\n\nfix: y\n'@"), S()), null);
  assert.equal(decidir(powershell("git commit -m @'\nfix: x\n'@"), S('depurar')), null);
  assert.equal(decidir(bash("git commit -m @'\nfix: x\n'@"), S()), null, 'no bash o @ é parte da mensagem');
});

test('plano novo com o caminho do Windows (\\) também é visto', () => {
  const p = join(tmp, 'docs', 'planos', '2026-12-01-win.md').replaceAll('/', '\\');
  const entrada = { tool_name: 'Write', cwd: tmp, tool_input: { file_path: p, content: '# x' } };
  assert.match(decidir(entrada, S()) ?? '', /orquestracao:planejar/);
});

test('entrada com agent_id passa', () => {
  assert.equal(decidir({ ...agente('orquestracao:executor'), agent_id: 'a1' }, S()), null);
  assert.equal(decidir({ ...bash('git commit -m "fix: x"'), agent_id: 'a1' }, S()), null);
});

test('não lê o transcrito quando o passo não interessa', async () => {
  const { decidir } = await import('../hooks/skill-antes-do-passo.mjs');
  let leituras = 0;
  const ler = () => { leituras += 1; return new Set(); };
  decidir({ tool_name: 'Bash', tool_input: { command: 'ls -la' } }, ler);
  decidir({ tool_name: 'Write', tool_input: { file_path: '/tmp/x/src/a.ts', content: '' } }, ler);
  assert.equal(leituras, 0);
  assert.match(decidir({ tool_name: 'Bash', tool_input: { command: 'git commit -m "fix: x"' } }, ler), /depurar/);
  assert.equal(leituras, 1);
});
