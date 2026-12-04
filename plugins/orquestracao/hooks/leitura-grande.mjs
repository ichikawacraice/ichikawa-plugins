#!/usr/bin/env node
// PreToolUse (Read): texto grande lido inteiro, sem `limit` nem `offset`, é recusado.
// O arquivo inteiro entra no contexto e toda chamada seguinte o relê (cache). A recusa manda ler o trecho.
// Passa: com limit/offset, imagem/PDF/notebook, arquivo inexistente, diretório e arquivo até o limite.
import { fileURLToPath } from 'node:url';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { lerEntrada, responder, rodar } from './comum.mjs';

export const LIMITE_DE_LEITURA_BYTES = 60_000;
export const SEM_LIMITE = /\.(png|jpe?g|gif|webp|svg|pdf|ipynb)$/i;
const BYTES_POR_TOKEN = 4;
const BYTES_POR_KB = 1000;

const informado = (v) => v !== undefined && v !== null;
const numero = (n) => n.toLocaleString('pt-BR');

function contarLinhas(caminho) {
  const texto = readFileSync(caminho, 'utf8');
  if (!texto) return 0;
  const quebras = texto.split('\n').length - 1;
  return texto.endsWith('\n') ? quebras : quebras + 1;
}

export function decidir(entrada) {
  if (entrada.tool_name !== 'Read') return null;
  const i = entrada.tool_input ?? {};
  const arquivo = i.file_path;
  if (typeof arquivo !== 'string' || arquivo === '') return null;
  if (informado(i.limit) || informado(i.offset)) return null;
  if (SEM_LIMITE.test(arquivo)) return null;

  let bytes;
  let caminho;
  try {
    caminho = resolve(entrada.cwd ?? process.cwd(), arquivo);
    const st = statSync(caminho);
    if (st.isDirectory()) return null;
    bytes = st.size;
  } catch {
    return null;
  }
  if (bytes <= LIMITE_DE_LEITURA_BYTES) return null;

  const kb = numero(Math.round(bytes / BYTES_POR_KB));
  const mil = numero(Math.round(bytes / BYTES_POR_TOKEN / BYTES_POR_KB));
  const linhas = numero(contarLinhas(caminho));
  return `${arquivo} tem ${kb} KB (~${mil} mil tokens) e iria inteiro para o contexto, que toda chamada seguinte relê. Leia o trecho: Grep pelo que procura e Read com offset/limit (o arquivo tem ${linhas} linhas).`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('leitura-grande', () => {
    const motivo = decidir(lerEntrada());
    if (motivo) responder('deny', motivo);
  });
}
