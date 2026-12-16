import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as estado from '../lib/estado.mjs';
import { PASTA_DAS_MARCAS, chaveDaResposta, entregarRespostasPendentes } from '../lib/respostas.mjs';

const exec = promisify(execFile);
const CLI = fileURLToPath(new URL('../lib/cli.mjs', import.meta.url));
const PROJETO = 'projx';
const DONA = 'local_12345678-1234-1234-1234-123456789abc';
const PERGUNTA = { id: 'Q1', titulo: 'T', caso: 'C', seNaoDecidir: 'S', recomendacao: 'R', estado: 'aberta', sessao: DONA, criadoEm: '2026-12-04T12:00:00.000Z' };
let home;

const gravarApp = (sessoes = [{ sessionId: DONA, title: 'dona', cwd: '/x/projx', isArchived: false, isRunning: true }], lidoEm = new Date()) =>
  writeFileSync(join(home, 'sessoes-do-app.json'), JSON.stringify({ lidoEm: lidoEm.toISOString(), sessoes }));
const arquivo = (id = 'Q1') => join(home, 'perguntas', PROJETO, `${id}.json`);
const pedidos = () => { try { return readdirSync(join(home, 'pedidos')); } catch { return []; } };
const responder = (extra = {}, em = new Date()) => {
  const atual = JSON.parse(readFileSync(arquivo(), 'utf8'));
  writeFileSync(arquivo(), JSON.stringify({ ...atual, estado: 'respondida', resposta: 'pode', respondidaEm: em.toISOString(), lida: false, ...extra }));
};

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'respostas-'));
  process.env.ICHIKAWA_HOME = home;
  estado.criar('perguntas', PROJETO, PERGUNTA);
  gravarApp();
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

test('resposta gravada por outro programa chega à dona uma vez só', async () => {
  const roteiro = `import { renameSync, writeFileSync, readFileSync } from 'node:fs';
    const f = process.argv[1]; const p = JSON.parse(readFileSync(f, 'utf8'));
    writeFileSync(f + '.tmp', JSON.stringify({ ...p, estado: 'respondida', resposta: 'pode', respondidaEm: new Date().toISOString(), atualizadoEm: new Date().toISOString(), lida: false, campoDoInari: 'x' }));
    renameSync(f + '.tmp', f);`;
  await exec(process.execPath, ['--input-type=module', '-e', roteiro, arquivo()], { env: process.env, timeout: 20_000 });
  // O `perguntas contar` entrega como a vigia (`vigiar`), sem a janela de 25 s: duas sessões na mesma volta, e uma depois.
  const vigia = () => exec(process.execPath, [CLI, 'contar'], { env: process.env, timeout: 20_000 });
  await Promise.all([vigia(), vigia()]);
  await vigia();
  const feitos = pedidos();
  assert.equal(feitos.length, 1);
  const pedido = JSON.parse(readFileSync(join(home, 'pedidos', feitos[0]), 'utf8'));
  assert.equal(pedido.tipo, 'responder');
  assert.equal(pedido.sessao, DONA);
  assert.match(pedido.texto, /: pode$/);
  const p = JSON.parse(readFileSync(arquivo(), 'utf8'));
  assert.equal(p.campoDoInari, 'x');
  assert.equal(p.lida, false);
});

test('id fora do formato do kit não vira nome de arquivo', () => {
  responder({ id: '../../fora' });
  assert.deepEqual(entregarRespostasPendentes(), []);
  assert.equal(pedidos().length, 0);
});

test('devolve os rótulos entregues', () => {
  responder();
  assert.deepEqual(entregarRespostasPendentes(), [estado.rotulo(PROJETO, 'Q1')]);
  assert.deepEqual(entregarRespostasPendentes(), []);
});

test('resposta de mais de 30 min não é entregue', () => {
  responder({}, new Date(Date.now() - 31 * 60_000));
  assert.deepEqual(entregarRespostasPendentes(), []);
  assert.equal(pedidos().length, 0);
});

test('lida, aberta ou descartada não é entregue', () => {
  responder({ lida: true });
  assert.deepEqual(entregarRespostasPendentes(), []);
  responder({ lida: false, estado: 'aberta' });
  assert.deepEqual(entregarRespostasPendentes(), []);
  responder({ lida: false, estado: 'descartada' });
  assert.deepEqual(entregarRespostasPendentes(), []);
  responder({ resposta: '' });
  assert.deepEqual(entregarRespostasPendentes(), []);
  assert.equal(pedidos().length, 0);
});

test('sem destino não marca; com destino depois, entrega', () => {
  gravarApp([]);
  writeFileSync(arquivo(), JSON.stringify({ ...PERGUNTA, sessao: null }));
  responder();
  assert.deepEqual(entregarRespostasPendentes(), []);
  assert.equal(existsSync(join(home, PASTA_DAS_MARCAS, PROJETO)) ? readdirSync(join(home, PASTA_DAS_MARCAS, PROJETO)).length : 0, 0);
  gravarApp([{ sessionId: 'local_aaaaaaaa-1234-1234-1234-123456789abc', title: 'Orquestradora', cwd: '/x/projx', isArchived: false }]);
  assert.equal(entregarRespostasPendentes().length, 1);
  assert.equal(pedidos().length, 1);
});

test('resposta nova à mesma pergunta entrega de novo', () => {
  const antes = new Date(Date.now() - 60_000);
  responder({}, antes);
  assert.equal(entregarRespostasPendentes().length, 1);
  responder({ resposta: 'outra' }, new Date());
  assert.equal(entregarRespostasPendentes().length, 1);
  assert.equal(pedidos().length, 2);
  assert.notEqual(chaveDaResposta({ respondidaEm: 'a', resposta: 'b' }), chaveDaResposta({ respondidaEm: 'a', resposta: 'c' }));
});

test('marca de mais de 1 dia é apagada', () => {
  const pasta = join(home, PASTA_DAS_MARCAS, PROJETO);
  mkdirSync(pasta, { recursive: true });
  const velha = join(pasta, 'Q9-abc.json');
  const nova = join(pasta, 'Q8-abc.json');
  writeFileSync(velha, '{}');
  writeFileSync(nova, '{}');
  const ontem = new Date(Date.now() - 25 * 60 * 60_000);
  utimesSync(velha, ontem, ontem);
  entregarRespostasPendentes();
  assert.equal(existsSync(velha), false);
  assert.equal(existsSync(nova), true);
});
