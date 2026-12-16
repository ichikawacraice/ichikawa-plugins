import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { equivalente, totaisVazios, somarTotais, lerDesde, transcriptsDaSessao } from '../lib/custo.mjs';

const pasta = () => mkdtempSync(join(tmpdir(), 'custo-'));
const msg = (id, entrada = 10, saida = 1, modelo = 'claude-x') => JSON.stringify({
  type: 'assistant',
  message: { id, model: modelo, usage: { input_tokens: entrada, output_tokens: saida } },
});
const gravar = (linhas) => {
  const caminho = join(pasta(), 't.jsonl');
  writeFileSync(caminho, linhas.join('\n') + '\n');
  return caminho;
};

test('equivalente pesa cada tipo de token', () => {
  const usage = {
    input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 2,
    cache_creation: { ephemeral_1h_input_tokens: 100, ephemeral_5m_input_tokens: 40 },
  };
  assert.equal(equivalente(usage), 370);
});

test('equivalente sem cache_creation conta a escrita como 5 min', () => {
  assert.equal(equivalente({ cache_creation_input_tokens: 80 }), 100);
});

test('conta a mesma message.id uma vez', () => {
  const { totais, marca } = lerDesde(gravar([msg('m1'), msg('m1'), msg('m1'), msg('m2')]));
  assert.equal(totais.chamadas, 2);
  assert.equal(marca.ultimoId, 'm2');
  assert.deepEqual(Object.keys(totais.porModelo), ['claude-x']);
});

test('modelo ausente vira desconhecido', () => {
  const linha = JSON.stringify({ type: 'assistant', message: { id: 'a', usage: { input_tokens: 1 } } });
  assert.equal(lerDesde(gravar([linha])).totais.porModelo.desconhecido, 1);
});

test('continua de onde parou sem perder nem dobrar', () => {
  const caminho = gravar([msg('m1', 10), msg('m2', 20), msg('m3', 30)]);
  const inteiro = lerDesde(caminho).totais;
  const tamanhoLinha = msg('m1', 10).length + 1;
  const maxBytes = Math.floor(tamanhoLinha * 1.5);
  let marca; let soma = totaisVazios(); let rodadas = 0;
  do {
    const r = lerDesde(caminho, marca, { maxBytes });
    if (rodadas === 0) assert.equal(r.totais.chamadas, 1, 'a linha cortada fica para a próxima');
    soma = somarTotais(soma, r.totais);
    marca = r.marca; rodadas++;
  } while (marca.offset < statSync(caminho).size && rodadas < 10);
  assert.equal(rodadas, 3);
  assert.deepEqual(soma, inteiro);
});

test('id cortado entre rodadas não conta duas vezes', () => {
  const caminho = gravar([msg('m1'), msg('m1'), msg('m2')]);
  const maxBytes = msg('m1').length + 1 + 5;
  const a = lerDesde(caminho, undefined, { maxBytes });
  const b = lerDesde(caminho, a.marca, { maxBytes: 1 << 20 });
  assert.equal(a.totais.chamadas + b.totais.chamadas, 2);
});

test('sem quebra de linha no bloco não avança', () => {
  const caminho = gravar([msg('m1')]);
  const r = lerDesde(caminho, undefined, { maxBytes: 5 });
  assert.equal(r.marca.offset, 0);
  assert.equal(r.totais.chamadas, 0);
});

test('arquivo inexistente devolve totais vazios e a marca como veio', () => {
  const marca = { offset: 7, ultimoId: 'x' };
  const r = lerDesde(join(pasta(), 'nao-existe.jsonl'), marca);
  assert.deepEqual(r.totais, totaisVazios());
  assert.deepEqual(r.marca, marca);
});

test('conta compactações, o maior contexto e ignora linha que não é JSON', () => {
  const grande = JSON.stringify({ type: 'assistant', message: { id: 'g', usage: { input_tokens: 5, cache_creation_input_tokens: 10, cache_read_input_tokens: 100 } } });
  const compacta = JSON.stringify({ type: 'system', subtype: 'compact_boundary' });
  const { totais } = lerDesde(gravar([msg('m1'), 'lixo {', compacta, grande, compacta]));
  assert.equal(totais.compactacoes, 2);
  assert.equal(totais.contextoMax, 115);
});

test('somarTotais soma tudo e toma o máximo do contexto', () => {
  const a = { ...totaisVazios(), chamadas: 1, contextoMax: 5, porModelo: { x: 1 } };
  const b = { ...totaisVazios(), chamadas: 2, contextoMax: 9, porModelo: { x: 2, y: 3 } };
  const s = somarTotais(a, b);
  assert.equal(s.chamadas, 3);
  assert.equal(s.contextoMax, 9);
  assert.deepEqual(s.porModelo, { x: 3, y: 3 });
});

test('acha os transcripts dos subagentes', () => {
  const dir = pasta();
  const principal = join(dir, 'x.jsonl');
  writeFileSync(principal, '');
  mkdirSync(join(dir, 'x', 'subagents'), { recursive: true });
  writeFileSync(join(dir, 'x', 'subagents', 'a.jsonl'), '');
  assert.deepEqual(transcriptsDaSessao(principal).sort(), [principal, join(dir, 'x', 'subagents', 'a.jsonl')].sort());
});
