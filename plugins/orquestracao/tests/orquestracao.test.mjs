import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs, { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync, chmodSync, unlinkSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import childProcess from 'node:child_process';
import * as estado from '../lib/estado.mjs';
import { main } from '../lib/cli.mjs';
import { destinoDaResposta, entregarResposta } from '../lib/respostas.mjs';
import { decidir as orquestradoraNaoEdita } from '../hooks/orquestradora-nao-edita.mjs';
import { decidir as configProtegida } from '../hooks/config-protegida.mjs';
import { decidir as segredoSai } from '../hooks/segredo-sai.mjs';
import { contexto, LIMITE_DO_APP } from '../hooks/inicio.mjs';
import { pedirLimpeza } from '../hooks/orquestradora-limpa.mjs';
import { lembrarLimpeza } from '../hooks/orquestradora-limpa-na-mensagem.mjs';
import { comBarra, ehGit, ehShell, foraDoProduto, tokensDoContexto } from '../hooks/comum.mjs';
import { blocosDeDecisao, cobrarRegistro } from '../hooks/pergunta-no-painel.mjs';
import { decidir as perguntaNaCaixa } from '../hooks/pergunta-na-caixa.mjs';
import { decidir as semNoVerify } from '../hooks/sem-no-verify.mjs';
import { decidir as segredoEmArquivo } from '../hooks/segredo-em-arquivo.mjs';
import { decidir as avisoConsoleLog } from '../hooks/aviso-console-log.mjs';
import { formatar, plano as planoDeFormato } from '../hooks/formatar-editado.mjs';

const SESSAO_DO_APP = 'local_12345678-1234-1234-1234-123456789abc';
let saida;
const rodar = (...args) => { saida = []; return main(args, (s) => saida.push(s)); };

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  // Aponta para uma pasta vazia, longe do ~/.claude de verdade.
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  // Rodando dentro do app, o ambiente traz o id da sessão de quem roda os testes: nenhum teste herda esse id.
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
});

test('criar numera em sequência por projeto e listar devolve do mais novo ao mais velho', () => {
  estado.criar('perguntas', 'p', { titulo: 'a' });
  estado.criar('perguntas', 'p', { titulo: 'b' });
  estado.criar('perguntas', 'outro', { titulo: 'c' });
  assert.deepEqual(estado.listar('perguntas', 'p').map((q) => q.id), ['Q2', 'Q1']);
  assert.equal(estado.listar('perguntas', 'outro')[0].id, 'Q1');
});

test('criar pula o número que outra sessão já pegou', () => {
  const pasta = estado.pastaDe('itens', 'p');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'F1.json'), '{"id":"F1"}');
  assert.equal(estado.criar('itens', 'p', { titulo: 'x' }).id, 'F2');
});

test('atualizar junta os campos, mantém o id e não deixa arquivo temporário', () => {
  estado.criar('itens', 'p', { titulo: 'x', etapa: 'planejamento' });
  const novo = estado.atualizar('itens', 'p', 'f1', { etapa: 'execucao', id: 'F9' });
  assert.equal(novo.id, 'F1');
  assert.equal(novo.etapa, 'execucao');
  assert.deepEqual(readdirSync(estado.pastaDe('itens', 'p')), ['F1.json']);
  assert.equal(estado.atualizar('itens', 'p', 'F5', {}), null);
});

test('pergunta nova exige caso, consequência e recomendação', async () => {
  await assert.rejects(rodar('nova', '--projeto', 'p', '--titulo', 'T'), /--caso, --se-nao, --recomendacao/);
});

test('pergunta herda a sessão do item quando não diz a sua', async () => {
  await rodar('item', 'nova', 'Login', '--projeto', 'p', '--sessao', SESSAO_DO_APP);
  await rodar('nova', '--projeto', 'p', '--titulo', 'T', '--caso', 'c', '--se-nao', 's', '--recomendacao', 'r', '--item', 'F1');
  assert.equal(estado.ler('perguntas', 'p', 'Q1').sessao, SESSAO_DO_APP);
});

test('entregar grava a entrega e leva a etapa a feito ou parado', async () => {
  await rodar('item', 'nova', 'A', '--projeto', 'p');
  await rodar('item', 'nova', 'B', '--projeto', 'p');
  await rodar('item', 'entregar', 'F1', '--projeto', 'p', '--desfecho', 'parcial', '--resultado', 'metade', '--proximo', 'resto', '--pr', '7');
  await rodar('item', 'entregar', 'F2', '--projeto', 'p', '--desfecho', 'parado', '--resultado', 'sem acesso');
  const [b, a] = estado.listar('itens', 'p');
  assert.equal(a.etapa, 'feito');
  assert.equal(a.pr, 7);
  assert.deepEqual(a.entrega.proximos, ['resto']);
  assert.equal(b.etapa, 'parado');
  await assert.rejects(rodar('item', 'entregar', 'F1', '--projeto', 'p', '--desfecho', 'talvez', '--resultado', 'x'), /desfecho/);
});

test('etapa grava o histórico (só quando muda) e o andamento feito/falta (ICH-F39)', async () => {
  await rodar('item', 'nova', 'A', '--projeto', 'p');
  await rodar('item', 'etapa', 'F1', 'execucao', '--projeto', 'p', '--feito', 'plano escrito', '--falta', 'tela e testes');
  await rodar('item', 'etapa', 'F1', 'execucao', '--projeto', 'p');
  await rodar('item', 'andamento', 'F1', '--projeto', 'p', '--feito', 'tela pronta', '--falta', 'testes');
  await rodar('item', 'entregar', 'F1', '--projeto', 'p', '--desfecho', 'entregue', '--resultado', 'ok');
  const it = estado.ler('itens', 'p', 'F1');
  assert.deepEqual(it.historico.map((h) => h.etapa), ['planejamento', 'execucao', 'feito']);
  assert.ok(it.historico.every((h) => !Number.isNaN(Date.parse(h.em))));
  assert.deepEqual([it.andamento.feito, it.andamento.falta], ['tela pronta', 'testes']);
  await assert.rejects(rodar('item', 'andamento', 'F1', '--projeto', 'p'), /--feito ou --falta/);
});

test('item ver mostra a entrega e o PR mesmo de item já entregue, que o listar esconde', async () => {
  await rodar('item', 'nova', 'A', '--projeto', 'p');
  await rodar('item', 'nova', 'B', '--projeto', 'p');
  await rodar('item', 'entregar', 'F1', '--projeto', 'p', '--desfecho', 'entregue', '--resultado', 'ok', '--pr', '10');
  await rodar('item', 'etapa', 'F2', 'pr', '--projeto', 'p', '--pr', '11');
  await rodar('item', 'listar', '--projeto', 'p');
  assert.doesNotMatch(saida.join('\n'), /F1/);
  await rodar('item', 'ver', 'F1', '--projeto', 'p');
  assert.match(saida[0], /^PXX-F1 · A — feito · entregue · PR #10$/);
  await rodar('item', 'ver', 'F2', '--projeto', 'p');
  assert.match(saida[0], /^PXX-F2 · B — pr · sem entrega · PR #11$/);
  await assert.rejects(rodar('item', 'ver', 'F9', '--projeto', 'p'), /não existe/);
});

test('novidades lista só as respostas dadas no Inari e as marca lidas', async () => {
  estado.criar('perguntas', 'p', { titulo: 'T', estado: 'respondida', resposta: 'sim', lida: false });
  await rodar('novidades', '--projeto', 'p');
  assert.match(saida[0], /Q1 · T → sim/);
  await rodar('novidades', '--projeto', 'p');
  assert.equal(saida[0], 'nenhuma resposta nova');
});

test('papel grava e remove o marcador; a trava só vale para a orquestradora fora da ~/.claude', async () => {
  const entrada = { session_id: 'sessao-teste-1', tool_input: { file_path: '/repo/src/app.ts' } };
  assert.equal(orquestradoraNaoEdita(entrada), null);
  await rodar('papel', 'orquestradora', '--sessao-id', 'sessao-teste-1');
  assert.match(orquestradoraNaoEdita(entrada), /Orquestradora editando/);
  assert.equal(orquestradoraNaoEdita({ ...entrada, tool_input: { file_path: join(homedir(), '.claude', 'x.md') } }), null);
  // O brief que a skill manda gravar não pode cair na trava: a orquestradora o escreve a cada dona.
  const skill = readFileSync(new URL('../skills/orquestradora/SKILL.md', import.meta.url), 'utf8');
  const pasta = skill.match(/o detalhe vai num arquivo em `~\/\.claude\/([^`]+)`/)?.[1];
  assert.ok(pasta, 'a skill diz onde vai o detalhe do brief, dentro da ~/.claude');
  const brief = join(homedir(), '.claude', pasta.replace('<projeto>', 'p').replace('<data>', '2026-11-25').replace('<item>', 'P-F1'));
  assert.equal(orquestradoraNaoEdita({ ...entrada, tool_input: { file_path: brief } }), null);
  await rodar('papel', 'nenhum', '--sessao-id', 'sessao-teste-1');
  assert.equal(orquestradoraNaoEdita(entrada), null);
  await assert.rejects(rodar('papel', 'orquestradora', '--sessao-id', '../../x'), /uso/);
});

test('config protegida pergunta só quando a configuração já existe', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'repo-'));
  writeFileSync(join(pasta, 'eslint.config.mjs'), 'export default []');
  assert.match(configProtegida({ tool_input: { file_path: join(pasta, 'eslint.config.mjs') } }), /eslint\.config\.mjs/);
  assert.equal(configProtegida({ tool_input: { file_path: join(pasta, '.prettierrc') } }), null);
  assert.equal(configProtegida({ tool_input: { file_path: join(pasta, 'index.ts') } }), null);
});

test('segredo que sai para outra sessão é recusado pelo nome do padrão, sem o valor', () => {
  const token = `ghp_${'a1'.repeat(18)}`;
  const motivo = segredoSai({ tool_name: 'mcp__ccd_session__start_session', tool_input: { brief: { contexto: `use ${token}` } } });
  assert.match(motivo, /github-token/);
  assert.ok(!motivo.includes(token));
  assert.equal(segredoSai({ tool_name: 'SendMessage', tool_input: { message: 'use a variável GITHUB_TOKEN' } }), null);
  assert.equal(segredoSai({ tool_name: 'Bash', tool_input: { command: token } }), null);
});

test('o início traz as regras, o ausente e o id da sessão', () => {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'ausente.json'), '{"ligado":true,"desde":"agora"}');
  const ctx = contexto({ session_id: 'sessao-teste-2', cwd: tmpdir() });
  assert.match(ctx, /Regras do kit/);
  assert.match(ctx, /AUSENTE/);
  assert.match(ctx, /sessao-teste-2/);
});

// O app corta o additionalContext acima de 10 000 caracteres (doc de hooks do Claude Code) e entrega só 2 000 de prévia:
// com a skill da orquestradora colada, o início tinha 21 564 (ICH-F66). Vai só a linha que manda chamar a skill.
test('com papel, o início manda chamar a skill pela ferramenta Skill, sem colar o corpo, e cabe no limite do app', async () => {
  await rodar('papel', 'orquestradora', '--sessao-id', 'sessao-skill-1');
  for (const source of ['startup', 'resume', 'compact']) {
    const ctx = contexto({ session_id: 'sessao-skill-1', cwd: tmpdir(), source });
    assert.match(ctx, /chame a skill `orquestracao:orquestradora` pela ferramenta Skill antes de agir/, source);
    assert.doesNotMatch(ctx, /Selo sempre, colado à palavra/, `${source}: sem o corpo da skill`);
    assert.ok(ctx.length < LIMITE_DO_APP, `${source}: ${ctx.length} caracteres`);
  }
  const semPapel = contexto({ session_id: 'sessao-sem-papel', cwd: tmpdir() });
  assert.doesNotMatch(semPapel, /ferramenta Skill antes de agir/);
  assert.ok(semPapel.length < LIMITE_DO_APP, `sem papel: ${semPapel.length} caracteres`);
});

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const powershell = (command) => ({ tool_name: 'PowerShell', tool_input: { command } });

test('comBarra troca a \\ do Windows por /; ehGit reconhece git, git.exe e o caminho dos dois; ehShell é Bash ou PowerShell', () => {
  assert.equal(comBarra('C:\\Users\\x\\repo\\src\\a.ts'), 'C:/Users/x/repo/src/a.ts');
  assert.equal(comBarra('/repo/src/a.ts'), '/repo/src/a.ts', 'caminho do macOS fica igual');
  assert.equal(comBarra(undefined), '');
  for (const t of ['git', '/usr/bin/git', 'git.exe', 'GIT.EXE', 'C:\\Program Files\\Git\\cmd\\git.exe', '/c/Program Files/Git/cmd/git.exe']) assert.ok(ehGit(t), t);
  for (const t of ['gitk', 'git-lfs', 'legit', 'git.cmd', 'mygit.exe', '']) assert.ok(!ehGit(t), t);
  assert.ok(ehShell('Bash') && ehShell('PowerShell'));
  assert.ok(!ehShell('Edit') && !ehShell('Read') && !ehShell(undefined));
});

test('foraDoProduto: a ~/.claude e a temporária valem com \\ e, no Windows, sem diferença de caixa', () => {
  assert.ok(foraDoProduto(join(homedir(), '.claude', 'x.md')));
  assert.ok(foraDoProduto(join(tmpdir(), 'rascunho', 'a.ts')));
  assert.ok(foraDoProduto(comBarra(join(homedir(), '.claude', 'x.md'))), 'o mesmo caminho com /');
  assert.ok(!foraDoProduto(resolve('/repo/src/a.ts')));
  // Com a home dentro da temporária (CI), tudo nela já fica de fora: a pasta irmã só se confere fora dela.
  if (!foraDoProduto(join(homedir(), 'x'))) {
    assert.ok(!foraDoProduto(`${join(homedir(), '.claude')}-outra${join('/', 'x.md')}`), 'pasta irmã com o mesmo começo não conta');
  }
  if (process.platform === 'win32') assert.ok(foraDoProduto(join(homedir(), '.claude', 'x.md').toUpperCase()));
});

test('no PowerShell, pular os hooks do git e git add de .env também perguntam; a \\ é letra e a crase escapa', () => {
  for (const c of [
    'git commit -m "x" --no-verify',
    'git.exe commit -n -m x',
    '& "C:\\Program Files\\Git\\cmd\\git.exe" commit --no-verify -m x',
    'npm test; if ($?) { git push --no-verify origin develop }',
  ]) assert.match(semNoVerify(powershell(c)), /pula os hooks|desliga os hooks/, c);
  for (const c of ['git commit -m "corrige `"--no-verify`" no texto"', 'git status', 'Write-Output --no-verify']) {
    assert.equal(semNoVerify(powershell(c)), null, c);
  }
  assert.match(segredoEmArquivo(powershell('git add C:\\repo\\.env')), /\.env/);
  assert.match(segredoEmArquivo(powershell('git add src\\a.ts apps\\web\\.env.local')), /\.env\.local/);
  assert.equal(segredoEmArquivo(powershell('git add C:\\repo\\.env.example')), null);
  assert.equal(segredoEmArquivo(powershell('Get-Content .env')), null);
});

test('pular os hooks do git pergunta; commit e push normais passam', () => {
  for (const c of [
    'git commit -m "x" --no-verify',
    'git push --no-verify origin develop',
    'git commit -nm "x"',
    'git commit -n -m x',
    'git -c core.hooksPath=/dev/null commit -m x',
    'npm test && git commit --no-verify -m x',
    'bash -c "git commit --no-verify -m x"',
    'git.exe commit --no-verify -m x',
    '"/c/Program Files/Git/cmd/git.exe" commit -n -m x',
  ]) assert.match(semNoVerify(bash(c)), /pula os hooks|desliga os hooks/, c);
  for (const c of [
    'git commit -m "corrige --no-verify no texto"',
    'git commit -m "n"',
    'git commit -mn',
    'git push -n origin develop',
    'git log -n 5',
    'git status',
    'echo --no-verify',
  ]) assert.equal(semNoVerify(bash(c)), null, c);
  assert.equal(semNoVerify({ tool_name: 'Edit', tool_input: { command: 'git commit --no-verify' } }), null);
});

test('segredo em arquivo pergunta pelo nome do padrão, sem o valor, e deixa o .env.example passar', () => {
  const token = `ghp_${'b2'.repeat(18)}`;
  const grava = (file_path, content) => ({ tool_name: 'Write', tool_input: { file_path, content } });
  const motivo = segredoEmArquivo(grava('/repo/src/api.ts', `const t = '${token}'`));
  assert.match(motivo, /github-token/);
  assert.ok(!motivo.includes(token));
  assert.match(segredoEmArquivo({ tool_name: 'Edit', tool_input: { file_path: '/repo/a.ts', new_string: '-----BEGIN RSA PRIVATE KEY-----' } }), /chave-privada/);
  assert.match(segredoEmArquivo({ tool_name: 'MultiEdit', tool_input: { file_path: '/repo/a.ts', edits: [{ new_string: 'ok' }, { new_string: 'AKIAABCDEFGHIJKLMNOP' }] } }), /aws-key/);
  assert.equal(segredoEmArquivo(grava('/repo/.env.example', `T=${token}`)), null);
  assert.equal(segredoEmArquivo(grava('/repo/a.ts', 'const senha = "abc12345xyz"')), null);
  assert.equal(segredoEmArquivo(grava('/repo/a.ts', 'const t = process.env.GITHUB_TOKEN')), null);
});

test('git add de .env pergunta; .env.example e outros arquivos passam', () => {
  assert.match(segredoEmArquivo(bash('git add .env')), /\.env/);
  assert.match(segredoEmArquivo(bash('git.exe add .env')), /\.env/);
  assert.match(segredoEmArquivo(bash('git add src/a.ts apps/web/.env.local')), /\.env\.local/);
  assert.match(segredoEmArquivo(bash('git -C app add -f .env && git status')), /\.env/);
  assert.equal(segredoEmArquivo(bash('git add .env.example')), null);
  assert.equal(segredoEmArquivo(bash('git add src/ensure.ts')), null);
  assert.equal(segredoEmArquivo(bash('cat .env')), null);
});

test('console.log novo em código de produto avisa; teste, script, config, bin e cli não', () => {
  const edita = (file_path, new_string) => ({ tool_name: 'Edit', tool_input: { file_path, new_string } });
  assert.match(avisoConsoleLog(edita('/repo/src/app.tsx', 'console.log("x")')), /1 console\.log/);
  assert.match(avisoConsoleLog({ tool_input: { file_path: '/repo/src/a.ts', edits: [{ new_string: 'console.log(1)' }, { new_string: 'console.log(2)' }] } }), /2 console\.log/);
  for (const p of ['/repo/src/app.test.ts', '/repo/a.spec.js', '/repo/scripts/x.mjs', '/repo/vite.config.ts', '/repo/bin/run.js', '/repo/src/cli/main.ts', '/repo/src/cli.ts', '/repo/README.md']) {
    assert.equal(avisoConsoleLog(edita(p, 'console.log(1)')), null, p);
  }
  assert.equal(avisoConsoleLog(edita('/repo/src/a.ts', '// console.log(1)\nconsole.error(2)')), null);
});

// O binário falso é um script sh em node_modules/.bin: o caminho do macOS e do Linux. No Windows o plano vale igual
// (pedido com a plataforma do Mac), mas o Node não executa o sh sem shell; o teste seguinte cobre o caminho de lá.
test('formatar roda o binário local só no arquivo editado, e só com configuração e sem o desligador', () => {
  const mac = 'darwin';
  const executaSh = process.platform !== 'win32';
  const projeto = mkdtempSync(join(tmpdir(), 'fmt-'));
  mkdirSync(join(projeto, 'node_modules', '.bin'), { recursive: true });
  mkdirSync(join(projeto, 'src'));
  const registro = join(projeto, 'chamadas.txt');
  const bin = join(projeto, 'node_modules', '.bin', 'prettier');
  writeFileSync(bin, `#!/bin/sh\necho "$@" >> "${registro}"\n`);
  chmodSync(bin, 0o755);
  writeFileSync(join(projeto, 'src', 'a.ts'), 'x');
  const entrada = { tool_input: { file_path: join(projeto, 'src', 'a.ts') } };

  assert.equal(planoDeFormato(entrada, {}, mac), null, 'sem configuração, não faz nada');
  writeFileSync(join(projeto, '.prettierrc'), '{}');
  assert.equal(planoDeFormato(entrada, { ICHIKAWA_FORMATAR: '0' }, mac), null);
  assert.deepEqual(planoDeFormato(entrada, {}, mac), { bin, args: ['--write', join('src', 'a.ts')], cwd: projeto });
  if (executaSh) {
    assert.equal(formatar(entrada, {}), true);
    assert.equal(readFileSync(registro, 'utf8').trim(), '--write src/a.ts');
  }
  assert.equal(planoDeFormato({ tool_input: { file_path: join(projeto, 'src', 'novo.ts') } }, {}, mac), null, 'arquivo inexistente');
  writeFileSync(join(projeto, 'src', 'a.png'), 'x');
  assert.equal(planoDeFormato({ tool_input: { file_path: join(projeto, 'src', 'a.png') } }, {}, mac), null, 'extensão que o formatador não cobre');

  unlinkSync(bin);
  assert.equal(planoDeFormato(entrada, {}, mac), null, 'sem binário local não baixa nada');
});

test('formatar no Windows roda com o node o script do bin do pacote, sem shell, e o arquivo editado vai como argumento', () => {
  const projeto = mkdtempSync(join(tmpdir(), 'fmt-win-'));
  const pacote = join(projeto, 'node_modules', 'prettier');
  mkdirSync(join(pacote, 'bin'), { recursive: true });
  mkdirSync(join(projeto, 'src'));
  const registro = join(projeto, 'chamadas.txt');
  writeFileSync(join(pacote, 'package.json'), JSON.stringify({ name: 'prettier', bin: { prettier: './bin/prettier.cjs' } }));
  writeFileSync(join(pacote, 'bin', 'prettier.cjs'), `require('node:fs').appendFileSync(${JSON.stringify(registro)}, process.argv.slice(2).join(' ') + '\\n');`);
  writeFileSync(join(projeto, '.prettierrc'), '{}');
  // Nome com espaço e & : vai como argumento ao node, nunca por um shell.
  const alvo = join(projeto, 'src', 'a & b.ts');
  writeFileSync(alvo, 'x');
  const entrada = { tool_input: { file_path: alvo } };

  const p = planoDeFormato(entrada, {}, 'win32');
  assert.equal(p.bin, process.execPath);
  assert.deepEqual(p.args, [join(pacote, 'bin', 'prettier.cjs'), '--write', join('src', 'a & b.ts')]);
  assert.equal(formatar(entrada, {}, 'win32'), true);
  assert.equal(readFileSync(registro, 'utf8').trim(), `--write ${join('src', 'a & b.ts')}`);
  assert.equal(planoDeFormato({ tool_input: { file_path: join(pacote, 'bin', 'prettier.cjs') } }, {}, 'win32'), null, 'nada dentro de node_modules');
  rmSync(pacote, { recursive: true });
  assert.equal(planoDeFormato(entrada, {}, 'win32'), null, 'sem o pacote local não baixa nada');
});

test('passar-papel leva a orquestradora para o novo id depois do /clear, só na mesma pasta', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'raiz-'));
  await rodar('papel', 'orquestradora', '--sessao-id', 'sessao-velha-1');
  const antes = process.cwd();
  process.chdir(pasta);
  try { await rodar('passar-papel', '--sessao-id', 'sessao-velha-1'); } finally { process.chdir(antes); }
  assert.match(saida[0], /passagem/);
  assert.doesNotMatch(contexto({ session_id: 'sessao-outra-1', cwd: tmpdir(), source: 'clear' }), /Papel desta sessão/);
  assert.doesNotMatch(contexto({ session_id: 'sessao-nova-1', cwd: pasta, source: 'resume' }), /Papel desta sessão/);
  const ctx = contexto({ session_id: 'sessao-nova-1', cwd: pasta, source: 'clear' });
  assert.match(ctx, /Papel desta sessão: \*\*orquestradora\*\*/);
  assert.match(ctx, /perguntas item listar/);
  assert.equal(orquestradoraNaoEdita({ session_id: 'sessao-velha-1', tool_input: { file_path: '/repo/a.ts' } }), null);
  assert.match(orquestradoraNaoEdita({ session_id: 'sessao-nova-1', tool_input: { file_path: '/repo/a.ts' } }), /Orquestradora/);
  assert.doesNotMatch(contexto({ session_id: 'sessao-nova-2', cwd: pasta, source: 'clear' }), /Papel desta sessão/);
  await assert.rejects(rodar('passar-papel', '--sessao-id', 'sessao-sem-papel'), /sem papel/);
});

// Medido em 04/12/2026 no inari: o operador limpou a orquestradora pelo app, sem `passar-papel`; a sessão nova
// (source "startup", mesmo id do app) nasceu sem papel nem skill e foi investigar código sozinha.
test('limpa pelo app, a sessão com o id do app da orquestradora gravada herda o papel e a linha da skill', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'raiz-'));
  estado.gravarOrquestradora(estado.nomeDoProjeto(pasta), ORQUESTRADORA);
  process.env.CLAUDE_CODE_HOST_SESSION_ID = OUTRA_SESSAO;
  assert.doesNotMatch(contexto({ session_id: 'sessao-limpa-1', cwd: pasta, source: 'startup' }), /Papel desta sessão/, 'outra sessão do app não herda');
  process.env.CLAUDE_CODE_HOST_SESSION_ID = ORQUESTRADORA;
  const ctx = contexto({ session_id: 'sessao-limpa-2', cwd: pasta, source: 'startup' });
  assert.match(ctx, /Papel desta sessão: \*\*orquestradora\*\*/);
  assert.match(ctx, /chame a skill `orquestracao:orquestradora`/, 'a linha da skill');
  assert.match(ctx, /Você acabou de ser limpa/);
  assert.equal(orquestradoraNaoEdita({ session_id: 'sessao-limpa-2', tool_input: { file_path: '/repo/a.ts' } }) !== null, true, 'a trava vale para o id novo');
});

test('a limpeza pergunta numa caixa sem bloquear, só à orquestradora, uma vez por degrau, e deixa a limpeza pendente', async () => {
  const transcript = join(mkdtempSync(join(tmpdir(), 'tr-')), 't.jsonl');
  const uso = (n) => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 2, cache_creation_input_tokens: 0, cache_read_input_tokens: n } } });
  writeFileSync(transcript, `${uso(50_000)}\n{"type":"user"}\n${uso(160_000)}\nlinha quebrada\n`);
  assert.equal(tokensDoContexto(transcript), 160_002);
  const entrada = { session_id: 'sessao-limpa-1', transcript_path: transcript };
  assert.equal(pedirLimpeza(entrada), null);
  await rodar('papel', 'orquestradora', '--sessao-id', 'sessao-limpa-1');
  const pendente = join(process.env.ICHIKAWA_HOME, 'papeis', 'sessao-limpa-1.limpeza-pendente');
  assert.equal(existsSync(pendente), false);
  const saidaDoHook = pedirLimpeza(entrada);
  assert.deepEqual(Object.keys(saidaDoHook), ['systemMessage']);
  assert.equal(saidaDoHook.systemMessage, '🧹 Contexto em 160 mil tokens — posso limpar? Diga "limpa" quando terminar de ler (ou digite /clear)');
  assert.equal(existsSync(pendente), true);
  assert.equal(pedirLimpeza(entrada), null);
  writeFileSync(transcript, `${uso(200_000)}\n`);
  assert.match(pedirLimpeza(entrada).systemMessage, /200 mil/);
  assert.equal(tokensDoContexto(join(tmpdir(), 'nao-existe.jsonl')), null);
});

test('com a limpeza pendente, só a mensagem que pede limpa: o resto passa sem lembrete; passar-papel apaga a pendência', async () => {
  const pede = { session_id: 'sessao-limpa-3', prompt: 'pode limpar' };
  const outra = { session_id: 'sessao-limpa-3', prompt: 'como está o ICH-F7? o que limpa o cache?' };
  assert.equal(lembrarLimpeza(pede), null);
  await rodar('papel', 'orquestradora', '--sessao-id', 'sessao-limpa-3');
  assert.equal(lembrarLimpeza(pede), null, 'sem pendência, nada');
  const pendente = join(process.env.ICHIKAWA_HOME, 'papeis', 'sessao-limpa-3.limpeza-pendente');
  writeFileSync(pendente, '160002');
  assert.equal(lembrarLimpeza(outra), null, 'mensagem que não pede a limpeza não limpa');
  for (const prompt of ['limpa', 'Limpa.', 'sim, limpa', 'pode limpar', 'limpe', '/clear']) {
    assert.match(lembrarLimpeza({ ...pede, prompt }) ?? '', /clear_session/, prompt);
  }
  const ctx = lembrarLimpeza(pede);
  assert.match(ctx, /perguntas nova/);
  assert.match(ctx, /perguntas passar-papel --sessao-id sessao-limpa-3/);
  assert.match(ctx, /"self"/);
  await rodar('passar-papel', '--sessao-id', 'sessao-limpa-3');
  assert.equal(existsSync(pendente), false);
  assert.equal(lembrarLimpeza(pede), null);
});

test('o limite padrão da limpeza é 150 mil: 140 mil não pede, 150 mil pede', async () => {
  delete process.env.ORQUESTRADORA_LIMPA_EM;
  const transcript = join(mkdtempSync(join(tmpdir(), 'tr-')), 't.jsonl');
  const uso = (n) => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 0, cache_read_input_tokens: n } } });
  await rodar('papel', 'orquestradora', '--sessao-id', 'sessao-limpa-2');
  const entrada = { session_id: 'sessao-limpa-2', transcript_path: transcript };
  writeFileSync(transcript, `${uso(140_000)}\n`);
  assert.equal(pedirLimpeza(entrada), null);
  writeFileSync(transcript, `${uso(150_000)}\n`);
  assert.match(pedirLimpeza(entrada).systemMessage, /150 mil/);
});

test('a sigla sai das 3 primeiras letras do nome e pode ser configurada, sem repetir a de outro projeto', async () => {
  assert.equal(estado.sigla('Izanagi'), 'IZA');
  assert.equal(estado.sigla('ichikawa-plugins'), 'ICH');
  assert.equal(estado.sigla('WiControl'), 'WIC');
  assert.equal(estado.sigla('a-b'), 'ABX');
  assert.equal(estado.rotulo('Izanagi', 'F3'), 'IZA-F3');
  estado.criar('itens', 'Izanagi', { titulo: 'x' });
  estado.criar('itens', 'Izanagui', { titulo: 'y' });
  await rodar('sigla', '--todas');
  assert.match(saida.join('\n'), /IZA · Izanagi .*coincide/);
  await assert.rejects(rodar('sigla', 'iza', '--projeto', 'Izanagui'), /IZA já é de Izanagi/);
  await assert.rejects(rodar('sigla', 'I2', '--projeto', 'Izanagui'), /3 letras/);
  await rodar('sigla', 'izg', '--projeto', 'Izanagui');
  assert.equal(estado.sigla('Izanagui'), 'IZG');
  await rodar('sigla', '--projeto', 'Izanagui');
  assert.equal(saida[0], 'IZG');
  await rodar('item', 'listar', '--projeto', 'Izanagui');
  assert.match(saida[0], /^IZG-F1 · y/);
});

test('o CLI aceita F3 e IZA-F3; a sigla escolhe o projeto e não deixa mexer no de outro', async () => {
  await rodar('item', 'nova', 'Login', '--projeto', 'Izanagi');
  assert.equal(saida[0], 'IZA-F1');
  await rodar('item', 'nova', 'Busca', '--projeto', 'Izanagi');
  await rodar('item', 'etapa', 'F1', 'execucao', '--projeto', 'Izanagi');
  assert.equal(saida[0], 'IZA-F1 · Login — execucao');
  await rodar('item', 'etapa', 'iza-f2', 'revisao');
  assert.equal(estado.ler('itens', 'Izanagi', 'F2').etapa, 'revisao');
  await assert.rejects(rodar('item', 'etapa', 'IZA-F1', 'pr', '--projeto', 'WiControl'), /IZA-F1 é de Izanagi/);
  await assert.rejects(rodar('item', 'etapa', 'ZZZ-F1', 'pr'), /nenhum projeto com a sigla ZZZ/);
  await rodar('nova', '--titulo', 'T', '--caso', 'c', '--se-nao', 's', '--recomendacao', 'r', '--item', 'IZA-F1');
  assert.equal(saida[0], 'IZA-Q1');
  assert.equal(estado.ler('perguntas', 'Izanagi', 'Q1').item, 'F1');
  await rodar('responder', 'IZA-Q1', 'pode');
  assert.match(saida[0], /^IZA-Q1 · T \(IZA-F1\) — respondida/);
  await rodar('item', 'entregar', 'IZA-F2', '--desfecho', 'entregue', '--resultado', 'ok');
  assert.equal(saida[0], 'IZA-F2 · Busca — entregue');
  await rodar('item', 'listar', '--projeto', 'Izanagi');
  assert.deepEqual(saida, ['IZA-F1 · Login — execucao']);
});

test('o início diz a sigla do projeto', () => {
  assert.match(contexto({ session_id: 'sessao-teste-3', cwd: join(tmpdir(), 'Izanagi') }), /Sigla do projeto: \*\*IZA\*\*/);
});

const entregar = (projeto, titulo, em, extra = {}) => estado.criar('itens', projeto, {
  titulo, etapa: 'feito', entrega: { desfecho: 'entregue', resultado: `r-${titulo}`, medido: 'm', naoMedido: 'n', proximos: ['p'], em: em.toISOString() }, ...extra,
}, em);

test('o número novo pula o maior arquivado', () => {
  const pasta = join(estado.pastaDe('itens', 'p'), 'arquivo');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'F9.json'), '{"id":"F9"}');
  assert.equal(estado.criar('itens', 'p', { titulo: 'x' }).id, 'F10');
});

test('o número novo pula a marca de numeração mesmo sem nenhum arquivo', () => {
  estado.gravarJson(join(process.env.ICHIKAWA_HOME, 'numeracao', 'perguntas', 'p.json'), { maior: 1300 });
  assert.equal(estado.criar('perguntas', 'p', {}).id, 'Q1301');
});

test('guardarNumeracao não desce', () => {
  const ids = ['Q1', 'Q2', 'Q3'].map(() => estado.criar('perguntas', 'p', {}).id);
  assert.deepEqual(ids, ['Q1', 'Q2', 'Q3']);
  assert.equal(estado.guardarNumeracao('perguntas', 'p'), 3);
  for (const id of ids) unlinkSync(join(estado.pastaDe('perguntas', 'p'), `${id}.json`));
  const marca = join(process.env.ICHIKAWA_HOME, 'numeracao', 'perguntas', 'p.json');
  assert.equal(estado.maiorNumero('perguntas', 'p'), 3);
  writeFileSync(marca, '{"maior":10}');
  assert.equal(estado.guardarNumeracao('perguntas', 'p'), 10);
  assert.equal(JSON.parse(readFileSync(marca, 'utf8')).maior, 10);
  writeFileSync(marca, 'lixo');
  assert.equal(estado.maiorNumero('perguntas', 'p'), 0, 'para criar, a marca ilegível conta como 0');
  assert.throws(() => estado.guardarNumeracao('perguntas', 'p'), /numeração ilegível/, 'para apagar, para');
});

test('contar grava as procuradas: dona do app que não está em sessoes-do-app.json (ICH-F52)', async () => {
  const ID = 'local_00000000-0000-4000-8000-0000000000aa';
  estado.criar('itens', 'p', { titulo: 'Sumida', etapa: 'execucao', sessao: ID });
  estado.criar('itens', 'p', { titulo: 'Feita', etapa: 'feito', sessao: 'local_00000000-0000-4000-8000-0000000000bb' });
  assert.equal(await rodar('contar'), 0);
  assert.deepEqual(saida, ['0']);
  assert.deepEqual(JSON.parse(readFileSync(join(process.env.ICHIKAWA_HOME, 'sessoes-procuradas.json'), 'utf8')).sessoes, [ID]);
});

test('contar lê cada ficha uma vez e não chama o git: a vigia de 30 s em cada sessão não relê tudo três vezes (ICH-F65)', async () => {
  for (const t of ['a', 'b', 'c']) estado.criar('perguntas', 'p', { titulo: t, estado: 'aberta' });
  estado.criar('itens', 'p', { titulo: 'Viva', etapa: 'execucao' });
  estado.criar('itens', 'p', { titulo: 'Outra', etapa: 'revisao' });
  // A volta comum: a limpeza do dia já rodou (ela relê o que precisa, uma vez por dia).
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'arquivado-em.json'), JSON.stringify({ em: new Date().toISOString() }));
  const leituras = new Map();
  const programas = [];
  const original = fs.readFileSync;
  const originalExec = childProcess.execFileSync;
  fs.readFileSync = function (caminho, ...resto) {
    leituras.set(String(caminho), (leituras.get(String(caminho)) ?? 0) + 1);
    return original.call(this, caminho, ...resto);
  };
  childProcess.execFileSync = function (programa, ...resto) {
    programas.push(programa);
    return originalExec.call(this, programa, ...resto);
  };
  syncBuiltinESMExports();
  try {
    assert.equal(await rodar('contar'), 0);
  } finally {
    fs.readFileSync = original;
    childProcess.execFileSync = originalExec;
    syncBuiltinESMExports();
  }
  assert.deepEqual(programas, [], 'o contar soma todos os projetos: não precisa do git para saber o projeto');
  assert.deepEqual(saida, ['3']);
  const fichas = [...leituras].filter(([c]) => /[\\/](perguntas|itens)[\\/]p[\\/][QF]\d+\.json$/.test(c));
  assert.equal(fichas.length, 5, 'as cinco fichas foram lidas');
  assert.deepEqual(fichas.filter(([, n]) => n !== 1), [], 'nenhuma ficha lida mais de uma vez');
});

test('vigiar: uma volta por janela de 25 s na máquina toda; as outras sessões não abrem nenhuma ficha (ICH-F65)', async () => {
  const ID = 'local_00000000-0000-4000-8000-0000000000aa';
  estado.criar('perguntas', 'p', { titulo: 'a', estado: 'aberta' });
  estado.criar('itens', 'p', { titulo: 'Sumida', etapa: 'execucao', sessao: ID });
  const marca = join(process.env.ICHIKAWA_HOME, 'vigia-em.json');
  const procuradas = join(process.env.ICHIKAWA_HOME, 'sessoes-procuradas.json');
  assert.equal(await rodar('vigiar'), 0);
  assert.deepEqual(saida, [], 'a vigia não imprime: a barra ignora a saída');
  assert.deepEqual(JSON.parse(readFileSync(procuradas, 'utf8')).sessoes, [ID], 'faz o trabalho do contar');
  assert.ok(Date.now() - Date.parse(JSON.parse(readFileSync(marca, 'utf8')).em) < 60_000, 'grava a marca da volta');
  unlinkSync(procuradas);
  const leituras = [];
  const original = fs.readFileSync;
  fs.readFileSync = function (caminho, ...resto) {
    leituras.push(String(caminho));
    return original.call(this, caminho, ...resto);
  };
  syncBuiltinESMExports();
  try {
    assert.equal(await rodar('vigiar'), 0, 'outra sessão na mesma janela');
  } finally {
    fs.readFileSync = original;
    syncBuiltinESMExports();
  }
  assert.deepEqual(leituras.filter((c) => /\/(perguntas|itens)\//.test(c)), [], 'dentro da janela, nenhuma ficha aberta');
  assert.equal(existsSync(procuradas), false, 'nem trabalho repetido');
  writeFileSync(marca, JSON.stringify({ em: new Date(Date.now() - 26_000).toISOString() }));
  assert.equal(await rodar('vigiar'), 0);
  assert.equal(existsSync(procuradas), true, 'passada a janela, faz de novo');
  writeFileSync(marca, JSON.stringify({ em: new Date(Date.now() + 3_600_000).toISOString() }));
  unlinkSync(procuradas);
  assert.equal(await rodar('vigiar'), 0);
  assert.equal(existsSync(procuradas), true, 'marca no futuro (relógio torto) não segura a vigia');
});

test('contar limpa uma vez por dia: sem marca apaga e grava a marca; com a marca de 1 h atrás deixa (ICH-F67)', async () => {
  const velha = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  entregar('p', 'velha', velha);
  assert.equal(await rodar('contar'), 0);
  assert.deepEqual(readdirSync(estado.pastaDe('itens', 'p')), []);
  assert.ok(Date.now() - Date.parse(JSON.parse(readFileSync(join(process.env.ICHIKAWA_HOME, 'arquivado-em.json'), 'utf8')).em) < 60_000);
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'arquivado-em.json'), JSON.stringify({ em: new Date(Date.now() - 3_600_000).toISOString() }));
  entregar('p', 'outra velha', velha);
  assert.equal(await rodar('contar'), 0);
  assert.ok(readdirSync(estado.pastaDe('itens', 'p')).includes('F2.json'), 'a marca de 1 h atrás segura a limpeza');
});

test('perguntas arquivar apaga de todos os projetos e diz quanto (ICH-F67)', async () => {
  const velha = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  entregar('Izanagi', 'a', velha);
  entregar('WiControl', 'b', velha);
  await rodar('arquivar');
  assert.deepEqual(saida, ['apagados: 0 perguntas, 2 itens']);
  await rodar('arquivar');
  assert.deepEqual(saida, ['nada para limpar']);
});

// O transcript do turno: o pedido, a resposta com o texto e, se houver, o comando de shell que a sessão rodou.
function transcriptDoTurno(texto, comandos = []) {
  const pasta = mkdtempSync(join(tmpdir(), 'turno-'));
  const caminho = join(pasta, 't.jsonl');
  const linhas = [
    { type: 'assistant', message: { content: [{ type: 'text', text: '**D9 · turno velho, já respondido?** Recomendo sim.' }] } },
    { type: 'user', message: { content: 'próximo pedido' } },
    ...comandos.map((command) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } })),
    ...comandos.map(() => ({ type: 'user', message: { content: [{ type: 'tool_result', content: 'IZA-Q1' }] } })),
    { type: 'assistant', message: { content: [{ type: 'text', text: texto }] } },
  ];
  writeFileSync(caminho, `${linhas.map((l) => JSON.stringify(l)).join('\n')}\n`);
  return caminho;
}
const projetoIzanagi = () => { const raizDoProjeto = join(mkdtempSync(join(tmpdir(), 'proj-')), 'izanagi'); mkdirSync(raizDoProjeto); return raizDoProjeto; };

test('bloco Dn só conta quando pede decisão; recapitulação e decisão assumida não contam', () => {
  const texto = [
    '### ❓ Decisões',
    '**D34 · Há job rodando em produção agora?**',
    'Caso: …',
    '- **D35 · Subir a migration.** Se não decidir, fica parada. Recomendo subir.',
    'Falei da **D40** no meio da frase? Recomendo.',
    '- **D19, aceito pelo operador:** arquivar as sessões. Recomendo nada.',
    '**D6 — o diário congelado** (*assumida, a confirmar*). Recomendo manter.',
    '- **D29:** o painel não oferece o papel validador.',
    '- **IZA-Q9 = D36:** abrir um item.',
  ].join('\n');
  assert.deepEqual(blocosDeDecisao(texto), [{ d: 'D34' }, { d: 'D35' }, { sigla: 'IZA', id: 'Q9' }]);
});

test('fim de turno com Dn sem perguntas nova devolve o turno uma vez, pedindo gravar com o id IZA-Qn', () => {
  const cwd = projetoIzanagi();
  const entrada = { cwd, transcript_path: transcriptDoTurno('**D34 · Há job rodando em produção?**\nRecomendo esperar.') };
  const saida = cobrarRegistro(entrada);
  assert.equal(saida.decision, 'block');
  assert.match(saida.reason, /D34/);
  assert.doesNotMatch(saida.reason, /D9/, 'o turno anterior não entra');
  assert.match(saida.reason, /perguntas nova --titulo … --caso … --se-nao … --recomendacao … --item IZA-Fn/);
  assert.match(saida.reason, /IZA-Qn/);
  assert.equal(cobrarRegistro({ ...entrada, stop_hook_active: true }), null, 'cobra uma vez só');
});

test('fim de turno não cobra o que foi gravado: perguntas nova no turno ou IZA-Qn que existe', async () => {
  const cwd = projetoIzanagi();
  const gravou = transcriptDoTurno('**D34 · Há job rodando?** Recomendo esperar.', ['perguntas nova --titulo "Job" --caso c --se-nao s --recomendacao r']);
  assert.equal(cobrarRegistro({ cwd, transcript_path: gravou }), null);
  const gravouNoWindows = transcriptDoTurno('**D35 · Há job rodando?** Recomendo esperar.', ['perguntas.cmd nova --titulo "Job" --caso c --se-nao s --recomendacao r']);
  assert.equal(cobrarRegistro({ cwd, transcript_path: gravouNoWindows }), null, 'perguntas.cmd do Windows');
  const comId = transcriptDoTurno('**IZA-Q1 · IZA-F7 · Há job rodando?** Recomendo esperar.');
  assert.match(cobrarRegistro({ cwd, transcript_path: comId }).reason, /IZA-Q1/, 'id citado mas não gravado');
  await rodar('nova', '--projeto', 'izanagi', '--titulo', 'Job', '--caso', 'c', '--se-nao', 's', '--recomendacao', 'r');
  assert.equal(cobrarRegistro({ cwd, transcript_path: comId }), null);
  const outraSigla = transcriptDoTurno('**ABC-Q3 · de um projeto que o kit não conhece?** Recomendo.');
  assert.equal(cobrarRegistro({ cwd, transcript_path: outraSigla }), null);
  assert.equal(cobrarRegistro({ cwd, transcript_path: join(tmpdir(), 'nao-existe.jsonl') }), null);
});

test('o fim de turno usa a last_assistant_message quando o transcript ainda não a tem', () => {
  const cwd = projetoIzanagi();
  const saida = cobrarRegistro({ cwd, transcript_path: transcriptDoTurno('nada aqui'), last_assistant_message: '**D2 · Mergear a #380?** Recomendo.' });
  assert.match(saida.reason, /D2/);
});

test('toda caixa do app (wrap_up com ask) só passa com a pergunta gravada', async () => {
  const cwd = projetoIzanagi();
  const caixa = (ask, extra = {}, comandos = []) => ({
    cwd, session_id: SESSAO_DO_APP, transcript_path: transcriptDoTurno('texto do turno', comandos),
    tool_name: 'mcp__ccd_turn__wrap_up', tool_input: { recap: 'r', ask, ...extra },
  });
  assert.match(perguntaNaCaixa(caixa('D1: tiro o superpowers?', { blocked: true })), /perguntas nova .*--item IZA-Fn/);
  assert.equal(perguntaNaCaixa(caixa('D1: tiro o superpowers?', { blocked: true }, ['perguntas nova --titulo t --caso c --se-nao s --recomendacao r'])), null, 'gravou no turno');
  assert.match(perguntaNaCaixa(caixa('IZA-Q1: tiro o superpowers?', { blocked: true })), /IZA-Q1/, 'id citado mas não gravado');
  await rodar('nova', '--projeto', 'izanagi', '--titulo', 'Job', '--caso', 'c', '--se-nao', 's', '--recomendacao', 'r');
  assert.equal(perguntaNaCaixa(caixa('IZA-Q1: tiro o superpowers?', { blocked: true })), null, 'id gravado');
  assert.match(perguntaNaCaixa(caixa('Abro o PR?')), /perguntas nova/, 'sem blocked também espera o operador: vai ao Inari');
  assert.equal(perguntaNaCaixa(caixa('Abro o PR?', {}, ['perguntas.cmd nova --titulo t --caso c --se-nao s --recomendacao r'])), null, 'perguntas.cmd do Windows');
  assert.equal(perguntaNaCaixa(caixa(undefined, { blocked: true })), null, 'sem ask não há pergunta');
});

const OUTRA_SESSAO = 'local_aaaaaaaa-1234-1234-1234-123456789abc';
const ORQUESTRADORA = 'local_bbbbbbbb-1234-1234-1234-123456789abc';
const app = (sessoes, lidoEm = Date.now()) => ({ lidoEm, sessoes: sessoes.map((s) => ({ arquivada: false, projeto: 'p', titulo: 't', ...s })), erro: null });

test('perguntas nova grava como sessão quem pergunta; papel orquestradora grava a sessão do app do projeto', async () => {
  process.env.CLAUDE_CODE_HOST_SESSION_ID = OUTRA_SESSAO;
  await rodar('item', 'nova', 'Login', '--projeto', 'p', '--sessao', SESSAO_DO_APP);
  await rodar('nova', '--projeto', 'p', '--item', 'F1', '--titulo', 'T', '--caso', 'c', '--se-nao', 's', '--recomendacao', 'r');
  assert.equal(estado.ler('perguntas', 'p', 'Q1').sessao, OUTRA_SESSAO, 'a sessão que pergunta, não a dona do item');
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  await rodar('nova', '--projeto', 'p', '--item', 'F1', '--titulo', 'T', '--caso', 'c', '--se-nao', 's', '--recomendacao', 'r');
  assert.equal(estado.ler('perguntas', 'p', 'Q2').sessao, SESSAO_DO_APP, 'fora do app, a dona do item');
  process.env.CLAUDE_CODE_HOST_SESSION_ID = ORQUESTRADORA;
  await rodar('papel', 'orquestradora', '--sessao-id', 'transcript-1234', '--projeto', 'p');
  assert.equal(estado.orquestradoraDe('p'), ORQUESTRADORA);
});

test('a resposta dada no Inari vai à dona aberta; dona arquivada, apagada ou ausente manda à orquestradora', () => {
  estado.gravarOrquestradora('p', ORQUESTRADORA);
  const p = { id: 'Q3', titulo: 'T', item: 'F2', sessao: SESSAO_DO_APP };
  const orq = { sessionId: ORQUESTRADORA };
  assert.deepEqual(destinoDaResposta(p, 'p', app([{ sessionId: SESSAO_DO_APP }, orq])), { sessao: SESSAO_DO_APP, dona: true, reserva: ORQUESTRADORA });
  assert.deepEqual(destinoDaResposta(p, 'p', app([{ sessionId: SESSAO_DO_APP, arquivada: true }, orq])), { sessao: ORQUESTRADORA, dona: false, reserva: null }, 'arquivada');
  assert.deepEqual(destinoDaResposta(p, 'p', app([orq])), { sessao: ORQUESTRADORA, dona: false, reserva: null }, 'apagada');
  assert.deepEqual(destinoDaResposta({ ...p, sessao: null }, 'p', app([orq])).sessao, ORQUESTRADORA, 'pergunta sem sessão');
  assert.deepEqual(destinoDaResposta(p, 'p', app([], Date.now() - 10 * 60_000)), { sessao: SESSAO_DO_APP, dona: true, reserva: ORQUESTRADORA }, 'leitura velha: a dona, com a orquestradora de reserva');
  const pedido = entregarResposta(p, 'p', 'pode', app([orq]));
  assert.equal(pedido.sessao, ORQUESTRADORA);
  assert.match(pedido.texto, /^PXX-Q3 · resposta do operador pelo Inari à pergunta «T» \(item PXX-F2\)/);
  assert.match(pedido.texto, /não está mais aberta: pode/);
});

test('sem orquestradora gravada aberta, vale a sessão aberta do projeto com orquestradora no título; sem nenhuma, nada', () => {
  estado.gravarOrquestradora('p', ORQUESTRADORA);
  const p = { id: 'Q1', titulo: 'T', sessao: SESSAO_DO_APP };
  const pelaTela = { sessionId: OUTRA_SESSAO, titulo: '🎛 orquestradora — P' };
  assert.equal(destinoDaResposta(p, 'p', app([pelaTela])).sessao, OUTRA_SESSAO);
  assert.equal(destinoDaResposta(p, 'p', app([{ ...pelaTela, projeto: 'outro' }])), null);
  assert.equal(entregarResposta(p, 'p', 'pode', app([])), null);
});

test('nenhum comando das skills cola `:` logo depois de `$VAR` (no zsh, `$SHA:r…` vira o modificador :r e corta o valor)', () => {
  const pastaDosPlugins = join(import.meta.dirname, '..', '..');
  const achados = [];
  for (const plugin of readdirSync(pastaDosPlugins)) {
    const skills = join(pastaDosPlugins, plugin, 'skills');
    if (!existsSync(skills)) continue;
    for (const skill of readdirSync(skills)) {
      const arquivo = join(skills, skill, 'SKILL.md');
      if (!existsSync(arquivo)) continue;
      readFileSync(arquivo, 'utf8').split('\n').forEach((linha, i) => {
        if (/\$[A-Za-z_][A-Za-z0-9_]*:[A-Za-z]/.test(linha)) achados.push(`${plugin}/skills/${skill}/SKILL.md:${i + 1}`);
      });
    }
  }
  assert.deepEqual(achados, [], 'escreva ${VAR}: no lugar de $VAR:');
});


test('hooks.json registra os hooks novos', () => {
  const { hooks } = JSON.parse(readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8'));
  const comandos = (bloco) => bloco.hooks.map((h) => h.command);
  const doMatcher = (evento, matcher) => hooks[evento].find((b) => b.matcher === matcher);
  assert.ok(hooks.Stop.some((b) => comandos(b).some((c) => c.includes('custo-do-turno.mjs'))));
  assert.ok(comandos(doMatcher('PreToolUse', 'Read')).some((c) => c.includes('leitura-grande.mjs')));
  assert.ok(comandos(doMatcher('PreToolUse', 'Agent|Task')).some((c) => c.includes('subagente-no-modelo.mjs')));
  assert.ok(comandos(doMatcher('PostToolUse', 'Edit|Write|MultiEdit')).some((c) => c.includes('area-de-outro.mjs')));
  assert.ok(hooks.UserPromptSubmit.some((b) => comandos(b).some((c) => c.includes('novidades-das-donas.mjs'))));
  // No Windows o shell principal do Claude Code é a ferramenta PowerShell; no macOS ela não existe e o matcher não muda nada.
  for (const hook of ['sem-no-verify.mjs', 'segredo-em-arquivo.mjs', 'skill-antes-do-passo.mjs']) {
    assert.ok(comandos(doMatcher('PreToolUse', 'Bash|PowerShell')).some((c) => c.includes(hook)), hook);
  }
  // O laço que o hook entende é o do bash: no PowerShell ele nem roda.
  assert.deepEqual(comandos(doMatcher('PreToolUse', 'Bash')).map((c) => c.match(/hooks\/([\w-]+\.mjs)/)[1]), ['laco-sem-prazo.mjs']);
});

test('skill da orquestradora manda desligar a dona fora do modo ausente', () => {
  const skill = readFileSync(new URL('../skills/orquestradora/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /detach_session/);
  assert.match(skill, /modo ausente/);
  assert.match(skill, /novidades-das-donas/);
});
