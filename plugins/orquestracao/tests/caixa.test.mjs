import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pastaDaCaixa, gravarCartao, lerSaidas, limparCartao } from '../lib/caixa.mjs';
import * as estado from '../lib/estado.mjs';
import { main } from '../lib/cli.mjs';
import { consumirRespostasDaCaixa, vigiarCaixa } from '../lib/pagina.mjs';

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

const SESSAO_DO_APP = 'local_12345678-1234-1234-1234-123456789abc';
const rodar = async (...args) => { const linhas = []; await main(args, (l) => linhas.push(l)); return linhas.join('\n'); };
const pedidos = () => {
  const pasta = join(process.env.ICHIKAWA_HOME, 'pedidos');
  return existsSync(pasta) ? readdirSync(pasta).map((n) => JSON.parse(readFileSync(join(pasta, n), 'utf8'))) : [];
};
// Pergunta aberta da dona do app, com cartão na caixa; devolve o rótulo.
const perguntaComCartao = (extra = {}) => {
  const p = estado.criar('perguntas', 'p', { titulo: 'T', caso: 'C', seNaoDecidir: 'S', recomendacao: 'R', sessao: SESSAO_DO_APP, estado: 'aberta', resposta: null, respondidaEm: null, ...extra });
  gravarCartao('p', p);
  return estado.rotulo('p', p.id);
};

test('perguntas nova grava o cartão e responder limpa', async () => {
  const r = (await rodar('nova', '--projeto', 'p', '--titulo', 'T', '--caso', 'C', '--se-nao', 'S', '--recomendacao', 'R')).trim();
  assert.equal(existsSync(join(caixa, 'entrada', `${r}.json`)), true);
  await rodar('responder', r, 'ok', '--projeto', 'p');
  assert.equal(existsSync(join(caixa, 'entrada', `${r}.json`)), false);
});

test('resposta do Inari vira resposta no arquivo e o contar a leva à sessão', async () => {
  const r = perguntaComCartao();
  saida(`${r}.json`, { versao: 1, id: r, resposta: 'pode', respondidoEm: '2026-12-04T13:00:00.000Z' });
  assert.equal((await rodar('contar')).trim(), '0');
  const p = estado.ler('perguntas', 'p', 'Q1');
  assert.equal(p.estado, 'respondida');
  assert.equal(p.via, 'inari');
  assert.equal(p.lida, false);
  const lista = pedidos();
  assert.equal(lista.length, 1);
  assert.equal(lista[0].sessao, SESSAO_DO_APP);
  assert.match(lista[0].texto, /: pode$/);
  assert.equal(existsSync(join(caixa, 'entrada', `${r}.json`)), false);
  assert.equal(existsSync(join(caixa, 'saida', `${r}.json`)), false);
});

test('saída de pergunta já respondida só limpa', () => {
  const r = perguntaComCartao({ estado: 'respondida', resposta: 'antes' });
  saida(`${r}.json`, { id: r, resposta: 'depois' });
  consumirRespostasDaCaixa();
  assert.equal(estado.ler('perguntas', 'p', 'Q1').resposta, 'antes');
  assert.equal(pedidos().length, 0);
  assert.equal(existsSync(join(caixa, 'saida', `${r}.json`)), false);
});

test('saída alheia fica intocada', () => {
  saida('OUTRA-COISA.json', { id: 'OUTRA-COISA', resposta: 'x' });
  saida('ZZZ-Q99.json', { id: 'ZZZ-Q99', resposta: 'x' });
  assert.doesNotThrow(() => consumirRespostasDaCaixa());
  assert.deepEqual(readdirSync(join(caixa, 'saida')).sort(), ['OUTRA-COISA.json', 'ZZZ-Q99.json']);
});

test('consumir duas vezes registra uma', () => {
  const r = perguntaComCartao();
  saida(`${r}.json`, { id: r, resposta: 'pode' });
  assert.deepEqual(consumirRespostasDaCaixa(), [r]);
  assert.deepEqual(consumirRespostasDaCaixa(), []);
  assert.equal(pedidos().length, 0, 'a caixa só grava o arquivo; quem entrega é o contar');
});

test('o Painel consome a saída por evento', async () => {
  const r = perguntaComCartao();
  const fechar = vigiarCaixa();
  try {
    // O FSEvents pode perder o evento logo depois de começar a vigiar: regrava a cada segundo, como o Inari faria de novo.
    const gravarSaida = () => {
      const temp = join(caixa, 'saida', `.${r}.tmp`);
      writeFileSync(temp, JSON.stringify({ versao: 1, id: r, resposta: 'pode' }));
      renameSync(temp, join(caixa, 'saida', `${r}.json`));
    };
    for (let i = 0; i < 50 && estado.ler('perguntas', 'p', 'Q1').estado !== 'respondida'; i += 1) {
      if (i % 10 === 0) gravarSaida();
      await new Promise((ok) => setTimeout(ok, 100));
    }
    assert.equal(estado.ler('perguntas', 'p', 'Q1').estado, 'respondida');
  } finally { fechar(); }
});
