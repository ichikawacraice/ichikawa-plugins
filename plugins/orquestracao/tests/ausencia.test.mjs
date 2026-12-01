import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { ligar, desligar, periodo, pendente, marcarEntregue, donasLivres, isoSP } from '../lib/ausencia.mjs';

const arquivo = () => join(estado.raiz(), 'ausente.json');
const DIA = 24 * 3600 * 1000;

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ausencia-'));
});

test('isoSP escreve em São Paulo sem milissegundos', () => {
  assert.equal(isoSP(new Date('2026-12-02T00:00:00.123Z')), '2026-12-01T21:00:00-03:00');
});

test('ligar grava e, já ligado, devolve o atual sem regravar', () => {
  const a = ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  assert.deepEqual(a, { ligado: true, desde: '2026-12-01T21:00:00-03:00', por: 'barra' });
  const b = ligar({ por: 'chat', agora: new Date('2026-12-02T05:00:00Z') });
  assert.deepEqual(b, a);
});

test('desligar guarda o período do ligar', () => {
  ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  const r = desligar({ por: 'barra', agora: new Date('2026-12-02T02:00:00Z') });
  const p = { desde: '2026-12-01T21:00:00-03:00', ate: '2026-12-01T23:00:00-03:00' };
  assert.deepEqual(r, { ligado: false, ...p, por: 'barra' });
  assert.equal(JSON.parse(readFileSync(arquivo(), 'utf8')).ligado, false);
  assert.deepEqual(periodo(), p);
});

test('desligar com o modo já desligado não mexe no período', () => {
  ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  desligar({ por: 'barra', agora: new Date('2026-12-02T02:00:00Z') });
  const antes = readFileSync(arquivo(), 'utf8');
  assert.equal(desligar({ por: 'chat', agora: new Date('2026-12-03T02:00:00Z') }), null);
  assert.equal(readFileSync(arquivo(), 'utf8'), antes);
});

test('desligar sem arquivo devolve null e não grava', () => {
  assert.equal(desligar({ por: 'x' }), null);
  assert.equal(estado.lerJson(arquivo()), null);
});

test('ausente.json antigo sem ate não vira período', () => {
  writeFileSync(arquivo(), '{"ligado":false,"desde":"2026-12-01T21:00:00-03:00"}');
  assert.equal(periodo(), null);
  assert.equal(pendente('a'), null);
});

test('periodo é null com o modo ligado', () => {
  ligar({ por: 'barra' });
  assert.equal(periodo(), null);
});

function periodoDesligado() {
  ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  desligar({ por: 'barra', agora: new Date('2026-12-02T02:00:00Z') });
  return periodo();
}

test('pendente some com a marca do projeto e só dele', () => {
  const p = periodoDesligado();
  const agora = Date.parse('2026-12-02T03:00:00Z');
  assert.deepEqual(pendente('a', agora), p);
  const caminho = marcarEntregue('a', p, new Date(agora));
  assert.equal(caminho, join(estado.raiz(), 'ausencias', 'a', '2026-12-01T21-00-00-03-00.json'));
  assert.deepEqual(estado.lerJson(caminho).periodo, p);
  assert.equal(pendente('a', agora), null);
  assert.deepEqual(pendente('b', agora), p);
});

test('pendente vence em 7 dias', () => {
  const p = periodoDesligado();
  assert.deepEqual(pendente('a', Date.parse(p.ate) + 6 * DIA), p);
  assert.equal(pendente('a', Date.parse(p.ate) + 8 * DIA), null);
});

function item(projeto, id, campos) {
  estado.criar('itens', projeto, { titulo: id, ...campos }, new Date('2026-12-01T10:00:00Z'));
}

test('dona livre: sessão de item fechado que não toca item vivo', () => {
  item('p', 'F1', { sessao: 'local_a', etapa: 'feito', entrega: { em: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { sessao: 'local_b', etapa: 'feito', entrega: { em: '2026-12-01T13:00:00Z' } });
  item('p', 'F3', { sessao: 'local_b', etapa: 'execucao' });
  item('p', 'F4', { etapa: 'feito' });
  const livres = donasLivres('p');
  assert.equal(livres.length, 1);
  assert.equal(livres[0].sessao, 'local_a');
  assert.deepEqual(livres[0].itens, ['F1']);
});

test('donas livres: a entrega mais recente vem primeiro', () => {
  item('p', 'F1', { sessao: 'local_a', etapa: 'feito', entrega: { em: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { sessao: 'local_b', etapa: 'feito', entrega: { em: '2026-12-01T13:00:00Z' } });
  assert.deepEqual(donasLivres('p').map((d) => d.sessao), ['local_b', 'local_a']);
  assert.equal(donasLivres('p')[0].ultimaEntrega, '2026-12-01T13:00:00Z');
});
