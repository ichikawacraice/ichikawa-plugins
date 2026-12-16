import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { main } from '../lib/cli.mjs';
import { custoDoItem, formatarCusto, totaisVazios } from '../lib/custo.mjs';
import { registrarTurno } from '../hooks/custo-do-turno.mjs';

const SESSAO = 'local_11111111-2222-3333-4444-555555555555';
const PROJETO = 'p';
let transcript;
let saida;
const rodar = async (...args) => { saida = []; return main([...args, '--projeto', PROJETO], (s) => saida.push(s)); };
const texto = () => saida.join('\n');

const msg = (id, modelo = 'claude-opus-5-5', saidaTokens = 1) => `${JSON.stringify({
  type: 'assistant',
  message: { id, model: modelo, usage: { input_tokens: 10, output_tokens: saidaTokens } },
})}\n`;
const turno = (sessaoApp = SESSAO) => registrarTurno({ transcriptPath: transcript, sessaoApp, projeto: PROJETO });
const item = (dados) => estado.criar('itens', PROJETO, { titulo: 'Item', etapa: 'execucao', sessao: SESSAO, ...dados });

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-custo-'));
  transcript = join(mkdtempSync(join(tmpdir(), 'transcript-')), 's.jsonl');
  writeFileSync(transcript, msg('m1') + msg('m2'));
});

test('soma o turno no item vivo da sessão', async () => {
  item({});
  const r = turno();
  assert.equal(r.item, 'F1');
  assert.equal(r.delta.chamadas, 2);
  assert.equal(custoDoItem(PROJETO, 'F1').chamadas, 2);
});

test('turno seguinte soma só o novo', async () => {
  item({});
  turno();
  appendFileSync(transcript, msg('m3'));
  turno();
  assert.equal(custoDoItem(PROJETO, 'F1').chamadas, 3);
});

test('sessão reaproveitada: o turno novo vai para o item novo', async () => {
  item({ etapa: 'feito', entrega: { desfecho: 'entregue' } });
  item({});
  turno();
  assert.equal(custoDoItem(PROJETO, 'F2').chamadas, 2);
  assert.equal(custoDoItem(PROJETO, 'F1'), null);
});

test('o turno da entrega soma no item entregue nele; o turno seguinte, não', async () => {
  const f1 = item({});
  const em = (min) => new Date(Date.parse('2026-12-03T10:00:00.000Z') + min * 60_000);
  registrarTurno({ transcriptPath: transcript, sessaoApp: SESSAO, projeto: PROJETO }, em(0));
  estado.atualizar('itens', PROJETO, f1.id, { etapa: 'feito', entrega: { desfecho: 'entregue', em: em(5).toISOString() } });
  appendFileSync(transcript, msg('m3'));
  assert.equal(registrarTurno({ transcriptPath: transcript, sessaoApp: SESSAO, projeto: PROJETO }, em(6)).item, 'F1');
  assert.equal(custoDoItem(PROJETO, 'F1').chamadas, 3);
  appendFileSync(transcript, msg('m4'));
  assert.equal(registrarTurno({ transcriptPath: transcript, sessaoApp: SESSAO, projeto: PROJETO }, em(9)).item, null);
  assert.equal(custoDoItem(PROJETO, 'F1').chamadas, 3);
});

test('mais de um vivo na mesma sessão: o mais recente', async () => {
  item({});
  item({});
  assert.equal(turno().item, 'F2');
});

test('fora do app não grava', async () => {
  item({});
  const r = turno(null);
  assert.equal(r.item, null);
  assert.equal(r.delta.chamadas, 2);
  assert.equal(custoDoItem(PROJETO, 'F1'), null);
});

test('formatarCusto usa M com uma casa e vírgula', async () => {
  const t = { ...totaisVazios(), equivalente: 50_500_000, chamadas: 1873, compactacoes: 18, contextoMax: 267_400 };
  assert.equal(formatarCusto(t), '50,5 M tokens-equivalentes · 1.873 chamadas · 18 compactações · contexto máx. 267k');
  assert.equal(formatarCusto(t, { chamadas: false }), '50,5 M tokens-equivalentes · 18 compactações · contexto máx. 267k');
  assert.match(formatarCusto({ ...t, equivalente: 850_000 }), /^850k tokens-equivalentes/);
});

test('perguntas custo lista do maior ao menor', async () => {
  item({ titulo: 'Pequeno' });
  item({ titulo: 'Grande', sessao: null });
  turno();
  const grande = { ...totaisVazios(), equivalente: 9_000_000, chamadas: 5, porModelo: { 'claude-opus-5-5': 9_000_000 } };
  estado.gravarJson(join(estado.raiz(), 'custo', PROJETO, 'F2.json'), { item: 'F2', totais: grande });
  assert.equal(await rodar('custo'), 0);
  const linhas = texto().split("\n");
  assert.equal(linhas.length, 2);
  assert.match(linhas[0], /^\S+-F2 · Grande — 9,0 M eq · 5 chamadas/);
  assert.match(linhas[1], /-F1 · Pequeno — /);
});

test('perguntas custo F1 mostra por modelo', async () => {
  item({});
  appendFileSync(transcript, msg('m3', 'claude-sonnet-5-5', 1000));
  turno();
  assert.equal(await rodar('custo', 'F1'), 0);
  assert.match(texto(), /-F1 · Item — .* eq · 3 chamadas/);
  assert.match(texto(), /por modelo: claude-sonnet-5-5 \d+%, claude-opus-5-5 \d+%/);
  assert.equal(await rodar('custo', 'F1', '--json'), 0);
  assert.equal(JSON.parse(texto()).chamadas, 3);
});
