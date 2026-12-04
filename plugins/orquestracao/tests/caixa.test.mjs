import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pastaDaCaixa, gravarCartao, lerSaidas, limparCartao } from '../lib/caixa.mjs';

const PROJETO = 'ichikawa-plugins';
const PERGUNTA = { id: 'Q7', titulo: 'T', caso: 'C', seNaoDecidir: 'S', recomendacao: 'R', criadoEm: '2026-12-04T12:00:00.000Z' };
let tmp;
let caixa;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'caixa-'));
  process.env.ICHIKAWA_HOME = join(tmp, 'home');
  mkdirSync(process.env.ICHIKAWA_HOME);
  mkdirSync(join(tmp, 'Inari'));
  caixa = join(tmp, 'Inari', 'caixa');
  process.env.INARI_CAIXA = caixa;
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
});

const saida = (nome, conteudo) => {
  mkdirSync(join(caixa, 'saida'), { recursive: true });
  writeFileSync(join(caixa, 'saida', nome), typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
};

test('sem a pasta do Inari não grava nada', () => {
  process.env.INARI_CAIXA = join(tmp, 'nada', 'caixa');
  assert.equal(gravarCartao(PROJETO, PERGUNTA), null);
  assert.equal(existsSync(join(tmp, 'nada')), false);
});

test('com ICHIKAWA_HOME e sem INARI_CAIXA a caixa fica desligada', () => {
  assert.equal(pastaDaCaixa({ ICHIKAWA_HOME: '/x' }), null);
});

test('grava o cartão no formato do Inari', () => {
  const caminho = gravarCartao(PROJETO, PERGUNTA);
  assert.equal(caminho, join(caixa, 'entrada', 'ICH-Q7.json'));
  assert.equal(statSync(caminho).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(caminho, 'utf8')), {
    versao: 1, id: 'ICH-Q7', origem: 'kit-orquestracao', titulo: 'T', corpo: 'C', seNaoDecidir: 'S', recomendacao: 'R',
    projeto: PROJETO, resposta: { tipo: 'texto', padrao: 'Sim, siga a recomendação.' },
    criadoEm: '2026-12-04T12:00:00.000Z', expiraEm: null,
  });
  assert.deepEqual(readdirSync(join(caixa, 'entrada')), ['ICH-Q7.json']);
});

test('lê só saídas válidas', () => {
  gravarCartao(PROJETO, PERGUNTA);
  saida('ICH-Q7.json', { versao: 1, id: 'ICH-Q7', resposta: 'Sim', respondidoEm: '2026-12-04T13:00:00.000Z' });
  saida('.oculta.json', { id: '.oculta', resposta: 'x' });
  saida('torta.json', '{');
  saida('ICH-Q8.json', { id: 'OUTRO', resposta: 'x' });
  saida('ICH-Q9.json', { id: 'ICH-Q9' });
  saida('ICH-Q10.json', { id: 'ICH-Q10', resposta: 'sem entrada' });
  const lidas = lerSaidas().sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(lidas, [
    { id: 'ICH-Q10', resposta: 'sem entrada', respondidoEm: null, projeto: null },
    { id: 'ICH-Q7', resposta: 'Sim', respondidoEm: '2026-12-04T13:00:00.000Z', projeto: PROJETO },
  ]);
  assert.deepEqual(readdirSync(join(caixa, 'saida')).sort(), ['.oculta.json', 'ICH-Q10.json', 'ICH-Q7.json', 'ICH-Q8.json', 'ICH-Q9.json', 'torta.json']);
});

test('limpar apaga entrada e saída', () => {
  gravarCartao(PROJETO, PERGUNTA);
  saida('ICH-Q7.json', { id: 'ICH-Q7', resposta: 'Sim' });
  limparCartao(PROJETO, 'Q7');
  assert.equal(existsSync(join(caixa, 'entrada', 'ICH-Q7.json')), false);
  assert.equal(existsSync(join(caixa, 'saida', 'ICH-Q7.json')), false);
  assert.doesNotThrow(() => limparCartao(PROJETO, 'Q7'));
});
