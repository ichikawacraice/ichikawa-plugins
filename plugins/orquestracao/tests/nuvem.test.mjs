// A entrega da dona na nuvem viaja no corpo do PR e a vigia do Mac a importa (ICH-F70).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { main } from '../lib/cli.mjs';
import { blocoDaEntrega, corpoComBloco, importarDaNuvem, lerBlocos } from '../lib/nuvem.mjs';

const PROJETO = 'ichikawa-plugins';
const CINCO_MIN = 5 * 60 * 1000;
const PATH_ORIGINAL = process.env.PATH;
const NODE_OPTIONS_ORIGINAL = process.env.NODE_OPTIONS;
const NO_WINDOWS = process.platform === 'win32';
let saida;
let ghEstado;
const rodar = (...args) => { saida = []; return main(args, (s) => saida.push(s)); };

let pastaDoGhExe;

/**
 * No Windows o `execFileSync('gh')` sem shell só roda `gh.exe` (script com shebang e `.cmd` não): o gh falso de lá
 * é o próprio node com o nome `gh.exe` (link, ou cópia), que roda o script pelo `--require` do NODE_OPTIONS antes
 * de olhar os argumentos. O `pr` chega como o caminho do script principal: volta a ser o primeiro argumento.
 */
function ghFalsoNoWindows(pasta, corpo) {
  if (!pastaDoGhExe) {
    pastaDoGhExe = mkdtempSync(join(tmpdir(), 'gh-exe-'));
    try { linkSync(process.execPath, join(pastaDoGhExe, 'gh.exe')); } catch { copyFileSync(process.execPath, join(pastaDoGhExe, 'gh.exe')); }
  }
  const script = join(pasta, 'gh.cjs');
  writeFileSync(script, `if (require('node:path').basename(process.execPath).toLowerCase() === 'gh.exe') {
process.argv.splice(1, 1, 'gh', require('node:path').basename(process.argv[1]));
${corpo}
process.exit(0);
}
`);
  process.env.NODE_OPTIONS = `--require "${script.replace(/\\/g, '/')}"`;
  process.env.PATH = `${pastaDoGhExe};${PATH_ORIGINAL}`;
}

/** Um `gh` falso no PATH: `pr view/edit/list` sobre os PRs de um JSON, registrando cada chamada. */
function instalarGhFalso(prs, { falhar = false } = {}) {
  const pasta = mkdtempSync(join(tmpdir(), 'gh-falso-'));
  ghEstado = join(pasta, 'estado.json');
  writeFileSync(ghEstado, JSON.stringify({ prs, chamadas: [] }));
  const corpo = `const fs = require('node:fs');
const arq = ${JSON.stringify(ghEstado)};
const s = JSON.parse(fs.readFileSync(arq, 'utf8'));
const a = process.argv.slice(2);
s.chamadas.push(a);
fs.writeFileSync(arq, JSON.stringify(s));
if (${falhar}) { process.stderr.write('gh: sem login'); process.exit(1); }
const opc = (n) => a[a.indexOf(n) + 1];
if (a[0] === 'pr' && a[1] === 'view') { process.stdout.write(JSON.stringify({ body: s.prs[a[2]].body })); }
else if (a[0] === 'pr' && a[1] === 'edit') { s.prs[a[2]].body = opc('--body'); fs.writeFileSync(arq, JSON.stringify(s)); }
else if (a[0] === 'pr' && a[1] === 'list') { process.stdout.write(JSON.stringify(Object.entries(s.prs).map(([n, p]) => ({ number: Number(n), body: p.body })))); }
else process.exit(2);`;
  if (NO_WINDOWS) return ghFalsoNoWindows(pasta, corpo);
  writeFileSync(join(pasta, 'gh'), `#!/usr/bin/env node
${corpo}
`);
  chmodSync(join(pasta, 'gh'), 0o755);
  process.env.PATH = `${pasta}:${PATH_ORIGINAL}`;
}
const lerGh = () => JSON.parse(readFileSync(ghEstado, 'utf8'));

const ENTREGA = { desfecho: 'entregue', resultado: 'a entrega chega ao Mac --> sem quebrar', medido: 'gate', naoMedido: null, proximos: [], em: '2026-12-06T22:00:00.000Z' };

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  delete process.env.CLAUDE_CODE_REMOTE;
});
afterEach(() => {
  process.env.PATH = PATH_ORIGINAL;
  if (NODE_OPTIONS_ORIGINAL === undefined) delete process.env.NODE_OPTIONS;
  else process.env.NODE_OPTIONS = NODE_OPTIONS_ORIGINAL;
  delete process.env.CLAUDE_CODE_REMOTE;
});

test('o bloco vai e volta mesmo com --> no resultado, e entregar de novo troca o bloco do mesmo item', () => {
  const bloco = blocoDaEntrega({ item: 'F9', sigla: 'ICH', pr: 5, entrega: ENTREGA });
  assert.doesNotMatch(bloco.slice(4, -3), /-->/);
  const corpo = corpoComBloco('## Resumo\ntexto', bloco, 'F9');
  assert.deepEqual(lerBlocos(corpo), [{ item: 'F9', sigla: 'ICH', pr: 5, entrega: ENTREGA }]);
  const outra = blocoDaEntrega({ item: 'F9', sigla: 'ICH', pr: 5, entrega: { ...ENTREGA, desfecho: 'parcial' } });
  const trocado = corpoComBloco(corpo, outra, 'F9');
  assert.equal(lerBlocos(trocado).length, 1);
  assert.equal(lerBlocos(trocado)[0].entrega.desfecho, 'parcial');
  assert.match(trocado, /^## Resumo\ntexto/);
  assert.equal(lerBlocos(corpoComBloco(null, bloco, 'F9')).length, 1);
});

test('blocos malformados no corpo são ignorados', () => {
  const corpo = '<!-- entrega-do-kit\n{nao é json\n-->\n<!-- entrega-do-kit\n{"versao":1,"item":"F1","entrega":{"desfecho":"talvez","resultado":"x"}}\n-->';
  assert.deepEqual(lerBlocos(corpo), []);
});

test('na nuvem, entregar sem o item local põe o bloco no corpo do PR', async () => {
  process.env.CLAUDE_CODE_REMOTE = 'true';
  instalarGhFalso({ 5: { body: 'corpo do PR' } });
  await rodar('item', 'entregar', 'ICH-F9', '--projeto', PROJETO, '--desfecho', 'entregue', '--resultado', 'pronto', '--pr', '5');
  const [b] = lerBlocos(lerGh().prs[5].body);
  assert.equal(b.item, 'F9');
  assert.equal(b.sigla, 'ICH');
  assert.equal(b.pr, 5);
  assert.equal(b.entrega.resultado, 'pronto');
  assert.match(lerGh().prs[5].body, /^corpo do PR/);
  assert.match(saida.join('\n'), /PR #5/);
});

test('na nuvem, entregar sem --pr recusa e diz que a entrega viaja no PR', async () => {
  process.env.CLAUDE_CODE_REMOTE = 'true';
  await assert.rejects(rodar('item', 'entregar', 'ICH-F9', '--projeto', PROJETO, '--desfecho', 'parado', '--resultado', 'sem acesso'), /--pr/);
});

test('na nuvem, gh falhando devolve o bloco na mensagem para a dona colar no PR', async () => {
  process.env.CLAUDE_CODE_REMOTE = 'true';
  instalarGhFalso({ 5: { body: '' } }, { falhar: true });
  await assert.rejects(rodar('item', 'entregar', 'ICH-F9', '--projeto', PROJETO, '--desfecho', 'entregue', '--resultado', 'pronto', '--pr', '5'), /entrega-do-kit/);
});

test('fora da nuvem, entregar não toca no PR', async () => {
  instalarGhFalso({ 5: { body: '' } });
  estado.criar('itens', PROJETO, { titulo: 't', etapa: 'execucao' });
  await rodar('item', 'entregar', 'F1', '--projeto', PROJETO, '--desfecho', 'entregue', '--resultado', 'ok', '--pr', '5');
  assert.deepEqual(lerGh().chamadas, []);
});

function itemAbertoComPrNaNuvem(entrega = ENTREGA, sigla = 'ICH') {
  const it = estado.criar('itens', PROJETO, { titulo: 'nuvem', etapa: 'planejamento', historico: [] });
  const repo = mkdtempSync(join(tmpdir(), 'repo-'));
  estado.gravarPasta(PROJETO, repo);
  instalarGhFalso({ 104: { body: corpoComBloco('PR da nuvem', blocoDaEntrega({ item: it.id, sigla, pr: 104, entrega }), it.id) } });
  return it;
}

test('a vigia do Mac grava a entrega do bloco no item e a segunda volta não duplica', async () => {
  const it = itemAbertoComPrNaNuvem();
  await rodar('vigiar');
  const gravado = estado.ler('itens', PROJETO, it.id);
  assert.equal(gravado.etapa, 'feito');
  assert.equal(gravado.pr, 104);
  assert.equal(gravado.entrega.desfecho, 'entregue');
  assert.equal(gravado.entrega.resultado, ENTREGA.resultado);
  assert.equal(gravado.entrega.origem, 'nuvem');
  assert.equal(gravado.entrega.naNuvemEm, ENTREGA.em);
  const depois = Date.now() + CINCO_MIN + 1000;
  assert.deepEqual(importarDaNuvem(estado.fichas(), { agora: depois }), []);
  assert.deepEqual(estado.ler('itens', PROJETO, it.id).entrega, gravado.entrega);
});

test('dentro de 5 min a importação não chama o gh de novo', () => {
  itemAbertoComPrNaNuvem({ ...ENTREGA }, 'XYZ');
  const agora = Date.now();
  importarDaNuvem(estado.fichas(), { agora });
  importarDaNuvem(estado.fichas(), { agora: agora + 60_000 });
  assert.equal(lerGh().chamadas.length, 1);
});

test('bloco de outra sigla não entra no item', () => {
  const it = itemAbertoComPrNaNuvem(ENTREGA, 'XYZ');
  assert.deepEqual(importarDaNuvem(estado.fichas()), []);
  assert.equal(estado.ler('itens', PROJETO, it.id).entrega, undefined);
});

test('sem gh no PATH a importação não derruba a vigia', () => {
  itemAbertoComPrNaNuvem();
  const vazia = mkdtempSync(join(tmpdir(), 'sem-gh-'));
  mkdirSync(vazia, { recursive: true });
  process.env.PATH = vazia;
  assert.deepEqual(importarDaNuvem(estado.fichas()), []);
});

test('perguntas rodado no repositório grava a pasta do projeto em pastas.json', async () => {
  await rodar('item', 'listar');
  const pastas = estado.lerJson(join(estado.raiz(), 'pastas.json'));
  assert.equal(pastas[estado.nomeDoProjeto()], estado.raizDoRepositorio(process.cwd()));
});

test('uma volta consulta um projeto só, o que espera há mais tempo', () => {
  instalarGhFalso({});
  for (const projeto of ['a-proj', 'b-proj']) {
    estado.criar('itens', projeto, { titulo: 't', etapa: 'execucao' });
    estado.gravarPasta(projeto, mkdtempSync(join(tmpdir(), 'repo-')));
  }
  const agora = Date.now();
  importarDaNuvem(estado.fichas(), { agora });
  assert.equal(lerGh().chamadas.length, 1);
  importarDaNuvem(estado.fichas(), { agora: agora + 1000 });
  assert.equal(lerGh().chamadas.length, 2);
  importarDaNuvem(estado.fichas(), { agora: agora + 2000 });
  assert.equal(lerGh().chamadas.length, 2);
});
