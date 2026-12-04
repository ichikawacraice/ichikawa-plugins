import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decidir, LIMITE_DE_LEITURA_BYTES } from '../hooks/leitura-grande.mjs';

const pasta = mkdtempSync(join(tmpdir(), 'leitura-grande-'));
const grande = join(pasta, 'grande.txt');
// 70 000 bytes em 700 linhas de 100 bytes
writeFileSync(grande, `${'x'.repeat(99)}\n`.repeat(700));
const pequeno = join(pasta, 'pequeno.txt');
writeFileSync(pequeno, 'y'.repeat(10_000));
const imagem = join(pasta, 'foto.PNG');
writeFileSync(imagem, Buffer.alloc(70_000));

const ler = (file_path, extra = {}, cwd = pasta) => decidir({ tool_name: 'Read', cwd, tool_input: { file_path, ...extra } });

test('texto grande sem limite é recusado, com KB, tokens e linhas', () => {
  assert.equal(LIMITE_DE_LEITURA_BYTES, 60_000);
  const motivo = ler(grande);
  assert.ok(motivo.startsWith(`${grande} tem 70 KB (~18 mil tokens)`));
  assert.match(motivo, /Grep pelo que procura e Read com offset\/limit \(o arquivo tem 700 linhas\)\./);
});

test('com limit ou offset passa', () => {
  assert.equal(ler(grande, { limit: 200 }), null);
  assert.equal(ler(grande, { offset: 10 }), null);
  assert.notEqual(ler(grande, { limit: null }), null);
});

test('arquivo pequeno passa', () => assert.equal(ler(pequeno), null));
test('imagem grande passa', () => assert.equal(ler(imagem), null));
test('arquivo inexistente passa', () => assert.equal(ler(join(pasta, 'nao-existe.txt')), null));
test('diretório passa', () => { mkdirSync(join(pasta, 'd'), { recursive: true }); assert.equal(ler(join(pasta, 'd')), null); });
test('caminho relativo resolve contra o cwd e aparece como veio', () => {
  assert.match(ler('grande.txt'), /^grande\.txt tem 70 KB/);
});
test('outra ferramenta passa', () => assert.equal(decidir({ tool_name: 'Grep', tool_input: { file_path: grande } }), null));
