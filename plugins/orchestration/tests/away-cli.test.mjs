import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { main } from '../lib/cli.mjs';

let saida;
const rodar = (...args) => { saida = []; return main([...args, '--projeto', 'p'], (s) => saida.push(s)); };
const texto = () => saida.join('\n');

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-ausente-'));
});

test('ausente on liga e o estado diz desde quando, em SP', async () => {
  await rodar('ausente', 'on');
  assert.match(texto(), /^ligado desde \d\d:\d\d \(SP\)/);
  await rodar('ausente');
  assert.match(texto(), /^ligado desde \d\d:\d\d \(SP\)/);
});

test('ausente off sem modo ligado: já estava desligado', async () => {
  await rodar('ausente', 'off');
  assert.equal(texto(), 'já estava desligado');
});

test('ausente off guarda o período; resumo --md abre com o título', async () => {
  await rodar('ausente', 'on');
  await rodar('ausente', 'off');
  assert.match(texto(), /^desligado/);
  await rodar('ausente', 'resumo', '--md');
  assert.ok(texto().startsWith('## Enquanto você esteve fora'), texto());
});

test('ausente entregue tira o resumo pendente', async () => {
  await rodar('ausente', 'on');
  await rodar('ausente', 'off');
  await rodar('ausente');
  assert.match(texto(), /resumo pendente de \d\d:\d\d \(SP\) → \d\d:\d\d \(SP\)/);
  await rodar('ausente', 'entregue');
  assert.match(texto(), /^resumo entregue: /);
  await rodar('ausente');
  assert.doesNotMatch(texto(), /resumo pendente/);
  await rodar('ausente', 'entregue');
  assert.equal(texto(), 'nada pendente');
});

test('ausente resumo sem período lança', async () => {
  await assert.rejects(rodar('ausente', 'resumo'), /sem período/);
});

test('ausente livres lista a dona livre', async () => {
  estado.criar('itens', 'p', { titulo: 'x', etapa: 'feito', sessao: 'local_abc', historico: [] });
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'sessoes-do-app.json'), JSON.stringify({ lidoEm: new Date().toISOString(), sessoes: [{ sessionId: 'local_abc' }] }));
  await rodar('ausente', 'livres');
  assert.match(texto(), /^local_abc · .*F\d+/);
  await rodar('ausente', 'livres', '--json');
  assert.equal(JSON.parse(texto())[0].sessao, 'local_abc');
});

test('ação desconhecida: ajuda e 1', async () => {
  assert.equal(await rodar('ausente', 'xyz'), 1);
});
