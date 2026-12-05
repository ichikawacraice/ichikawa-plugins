import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { DIAS_DE_LIMPEZA, itemVencido, limpar, perguntaVencida } from '../lib/limpeza.mjs';

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
});

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
const agora = Date.UTC(2026, 11, 5, 12);
const antes = (ms) => new Date(agora - ms);
const raiz = (...p) => join(process.env.ICHIKAWA_HOME, ...p);
const arquivoComMtime = (caminho, ms) => {
  mkdirSync(join(caminho, '..'), { recursive: true });
  writeFileSync(caminho, '{}');
  utimesSync(caminho, antes(ms), antes(ms));
};
const pergunta = (estadoDaPergunta, quando) => estado.criar('perguntas', 'p', { estado: estadoDaPergunta, titulo: 't' }, quando);
const item = (etapa, quando, entrega) => estado.criar('itens', 'p', { etapa, titulo: 't', ...(entrega ? { entrega } : {}) }, quando);

test('o prazo é de 7 dias', () => {
  assert.equal(DIAS_DE_LIMPEZA, 7);
});

test('vence só a pergunta respondida ou descartada com mais de 7 dias', () => {
  pergunta('aberta', antes(30 * DIA));
  pergunta('respondida', antes(6 * DIA + 23 * HORA));
  pergunta('respondida', antes(7 * DIA + HORA));
  pergunta('descartada', antes(8 * DIA));
  const ilegivel = pergunta('respondida', antes(10 * DIA));
  estado.atualizar('perguntas', 'p', ilegivel.id, { atualizadoEm: 'ontem' });
  assert.equal(limpar(agora).perguntas, 2);
  assert.deepEqual(estado.listar('perguntas', 'p').map((q) => q.id).sort(), ['Q1', 'Q2', 'Q5']);
  assert.equal(perguntaVencida({ estado: 'respondida', atualizadoEm: 'x' }, agora), false);
});

test('vence só o item em etapa final com entrega de mais de 7 dias, também em arquivo/', () => {
  item('execucao', antes(90 * DIA));
  item('feito', antes(20 * DIA), { desfecho: 'entregue', em: antes(8 * DIA).toISOString() });
  item('parado', antes(8 * DIA));
  item('feito', antes(2 * DIA), { desfecho: 'entregue', em: antes(2 * DIA).toISOString() });
  const pasta = join(estado.pastaDe('itens', 'p'), 'arquivo');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'F9.json'), JSON.stringify({ id: 'F9', etapa: 'feito', atualizadoEm: antes(40 * DIA).toISOString() }));
  assert.equal(limpar(agora).itens, 3);
  assert.deepEqual(estado.listar('itens', 'p').map((i) => i.id).sort(), ['F1', 'F4']);
  assert.equal(existsSync(pasta), false);
  assert.equal(itemVencido({ etapa: 'execucao', atualizadoEm: antes(90 * DIA).toISOString() }, agora), false);
});

test('depois de apagar tudo o próximo id continua', () => {
  for (let i = 0; i < 3; i += 1) pergunta('respondida', antes(9 * DIA));
  limpar(agora);
  assert.deepEqual(estado.listar('perguntas', 'p'), []);
  assert.equal(estado.criar('perguntas', 'p', {}).id, 'Q4');
});

test('custo e brief vão junto; o do item vivo fica', () => {
  item('feito', antes(9 * DIA));
  item('execucao', antes(9 * DIA));
  item('execucao', antes(9 * DIA));
  const sig = estado.sigla('p');
  arquivoComMtime(raiz('custo', 'p', 'F1.json'), DIA);
  arquivoComMtime(raiz('custo', 'p', 'F2.json'), DIA);
  arquivoComMtime(raiz('briefs', 'p', `2026-11-01-${sig}-F1.md`), 8 * DIA);
  arquivoComMtime(raiz('briefs', 'p', `2026-11-01-${sig}-F2.md`), 8 * DIA);
  arquivoComMtime(raiz('briefs', 'p', `2026-11-01-${sig}-F20.md`), 8 * DIA);
  arquivoComMtime(raiz('briefs', 'p', `2026-12-04-${sig}-F1.md`), 2 * DIA);
  const r = limpar(agora);
  assert.equal(r.custos, 1);
  assert.equal(r.briefs, 2);
  assert.deepEqual(readdirSync(raiz('custo', 'p')), ['F2.json']);
  assert.deepEqual(readdirSync(raiz('briefs', 'p')).sort(), [`2026-11-01-${sig}-F2.md`, `2026-12-04-${sig}-F1.md`]);
});

test('pedidos e avisos velhos saem, os novos ficam', () => {
  arquivoComMtime(raiz('pedidos', 'tomados', 'a.json'), 8 * DIA);
  arquivoComMtime(raiz('pedidos', 'tomados', 'b.json'), DIA);
  arquivoComMtime(raiz('pedidos', 'c.json'), 8 * DIA);
  arquivoComMtime(raiz('pedidos', 'falhos', 'd.json'), 8 * DIA);
  arquivoComMtime(raiz('avisos-de-area', 'x.json'), 8 * DIA);
  arquivoComMtime(raiz('avisos-de-area', 'y.json'), DIA);
  const r = limpar(agora);
  assert.equal(r.pedidos, 3);
  assert.equal(r.avisos, 1);
  assert.ok(existsSync(raiz('pedidos', 'tomados', 'b.json')));
  assert.ok(existsSync(raiz('avisos-de-area', 'y.json')));
});

test('nunca toca no que não é dela', () => {
  const intocaveis = [['papeis', 'x'], ['custo', 'sessoes', 'x.json'], ['ausencias', 'p', 'a.json'], ['orquestradoras.json'], ['ausente.json'], ['siglas.json'], ['guardados', 'g.json'], ['respostas-entregues', 'r.json']];
  for (const p of intocaveis) arquivoComMtime(raiz(...p), 30 * DIA);
  limpar(agora);
  for (const p of intocaveis) assert.ok(existsSync(raiz(...p)), p.join('/'));
});

test('com o modo ausente ligado, o que é do período fica; o de antes dele sai (revisão ICH-F67)', () => {
  estado.gravarJson(raiz('ausente.json'), { ligado: true, desde: antes(10 * DIA).toISOString(), por: 'barra' });
  item('feito', antes(8 * DIA));
  item('feito', antes(12 * DIA));
  pergunta('respondida', antes(9 * DIA));
  assert.deepEqual(limpar(agora), { perguntas: 0, itens: 1, custos: 0, briefs: 0, pedidos: 0, avisos: 0 });
  assert.deepEqual(estado.listar('itens', 'p').map((i) => i.id), ['F1']);
});

test('período de ausência sem resumo entregue segura o projeto; com a marca de entregue, sai', () => {
  const desde = antes(10 * DIA).toISOString();
  estado.gravarJson(raiz('ausente.json'), { ligado: false, desde, ate: antes(DIA).toISOString(), por: 'barra' });
  item('feito', antes(8 * DIA));
  assert.equal(limpar(agora).itens, 0, 'pendente: fica para o resumo');
  estado.gravarJson(raiz('ausencias', 'p', `${desde.replaceAll(':', '-')}.json`), { periodo: { desde }, entregueEm: desde });
  assert.equal(limpar(agora).itens, 1, 'resumo entregue: sai');
});

test('o brief de item que continua no disco fica, mesmo parado ou ilegível', () => {
  const parado = item('parado', antes(2 * DIA));
  const ilegivel = item('feito', antes(2 * DIA));
  writeFileSync(join(estado.pastaDe('itens', 'p'), `${ilegivel.id}.json`), 'lixo');
  const sig = estado.sigla('p');
  for (const id of [parado.id, ilegivel.id]) arquivoComMtime(raiz('briefs', 'p', `2026-11-20-${sig}-${id}.md`), 9 * DIA);
  assert.equal(limpar(agora).briefs, 0);
});

test('item reaberto e fechado de novo conta da última mudança, não da entrega antiga', () => {
  assert.equal(itemVencido({ etapa: 'descartado', entrega: { em: antes(20 * DIA).toISOString() }, atualizadoEm: antes(HORA).toISOString() }, agora), false);
});

test('marca de numeração ilegível para a limpeza antes de apagar', () => {
  pergunta('respondida', antes(8 * DIA));
  estado.gravarJson(raiz('numeracao', 'perguntas', 'p.json'), { maior: 1 });
  writeFileSync(raiz('numeracao', 'perguntas', 'p.json'), 'lixo');
  assert.throws(() => limpar(agora), /numeração/);
  assert.equal(estado.listar('perguntas', 'p').length, 1);
});
