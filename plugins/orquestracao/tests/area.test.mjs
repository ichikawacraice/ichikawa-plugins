import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { main } from '../lib/cli.mjs';
import { areaDoPlano, normalizarArea, tocaArea } from '../lib/area.mjs';

let saida;
const rodar = (...args) => { saida = []; return main([...args, '--projeto', 'p'], (s) => saida.push(s)); };
const texto = () => saida.join('\n');

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-area-'));
});

test('areaDoPlano lê Criar, Mudar e Teste', () => {
  const plano = [
    '**Arquivos:**',
    '- Criar: `lib/novo.mjs`',
    '- Mudar: `lib/cli.mjs` (subcomando)',
    '- Mudar: `lib/estado.mjs:90-95`',
    '- Mudar: `lib/cli.mjs` (de novo)',
    '- Teste: `tests/novo.test.mjs`',
    '- Outra: `nao/entra.mjs`',
  ].join('\n');
  assert.deepEqual(areaDoPlano(plano), ['lib/novo.mjs', 'lib/cli.mjs', 'lib/estado.mjs', 'tests/novo.test.mjs']);
});

test('normalizarArea tira ./ e espaços e mantém pasta com /', () => {
  assert.deepEqual(normalizarArea([' ./a.ts ', 'src/b/', '']), ['a.ts', 'src/b/']);
  assert.deepEqual(normalizarArea(['src\\vtex-io\\', '.\\a.ts', 'src/vtex-io/']), ['src/vtex-io/', 'a.ts'], 'a \\ do Windows vira /');
});

test('tocaArea casa arquivo e pasta', () => {
  assert.equal(tocaArea('src/vtex-io/o-workspace.ts', ['src/vtex-io/']), 'src/vtex-io/');
  assert.equal(tocaArea('src/outro.ts', ['src/vtex-io/']), null);
  assert.equal(tocaArea('a.ts', ['a.ts']), 'a.ts');
  assert.equal(tocaArea('a.tsx', ['a.ts']), null);
});

test('perguntas item area grava por --arquivos e imprime a área atual sem opção', async () => {
  await rodar('item', 'nova', 'um item');
  await rodar('item', 'area', 'F1', '--arquivos', 'a.ts, src/b/');
  assert.match(texto(), /^\S+-F1 · área: a\.ts, src\/b\/$/);
  const it = estado.ler('itens', 'p', 'F1');
  assert.deepEqual(it.area.arquivos, ['a.ts', 'src/b/']);
  assert.ok(!Number.isNaN(Date.parse(it.area.em)));
  await rodar('item', 'area', 'F1');
  assert.match(texto(), /área: a\.ts, src\/b\/$/);
});

test('perguntas item area grava pelo plano', async () => {
  const cwd = process.cwd();
  const pasta = mkdtempSync(join(tmpdir(), 'ichikawa-plano-'));
  mkdirSync(join(pasta, 'docs'));
  writeFileSync(join(pasta, 'docs', 'p.md'), '- Criar: `lib/x.mjs`\n- Teste: `tests/x.test.mjs`\n');
  await rodar('item', 'nova', 'outro');
  process.chdir(pasta);
  try { await rodar('item', 'area', 'F1', '--do-plano', 'docs/p.md'); } finally { process.chdir(cwd); }
  assert.deepEqual(estado.ler('itens', 'p', 'F1').area.arquivos, ['lib/x.mjs', 'tests/x.test.mjs']);
});
