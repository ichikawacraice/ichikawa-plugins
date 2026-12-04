// Medidor de custo: soma incremental dos tokens dos transcripts da sessão, em tokens-equivalentes.
import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { lerJson, pastaDe } from './estado.mjs';

/** Pesos por tipo de token, os mesmos da medição. Não são preço: o texto ao operador diz "tokens-equivalentes". */
export const PESOS = { entrada: 1, escrita1h: 2, escrita5m: 1.25, leitura: 0.1, saida: 5 };

/** Teto de bytes lidos por rodada: um transcript enorme é consumido aos poucos, turno a turno. */
export const MAX_BYTES_POR_RODADA = 20 * 1024 * 1024;

const MODELO_DESCONHECIDO = 'desconhecido';
const QUEBRA_DE_LINHA = 0x0a;
const MARCA_INICIAL = { offset: 0, ultimoId: null };

const num = (valor) => (Number.isFinite(valor) ? valor : 0);

/** Separa os tokens do usage por tipo. Sem `cache_creation`, a escrita de cache conta como 5 min. */
function separar(usage) {
  const criacao = usage.cache_creation;
  const tem1h = criacao && typeof criacao === 'object';
  return {
    entrada: num(usage.input_tokens),
    escrita1h: tem1h ? num(criacao.ephemeral_1h_input_tokens) : 0,
    escrita5m: tem1h ? num(criacao.ephemeral_5m_input_tokens) : num(usage.cache_creation_input_tokens),
    leitura: num(usage.cache_read_input_tokens),
    saida: num(usage.output_tokens),
  };
}

const pesar = (t) =>
  t.entrada * PESOS.entrada + t.escrita1h * PESOS.escrita1h + t.escrita5m * PESOS.escrita5m
  + t.leitura * PESOS.leitura + t.saida * PESOS.saida;

export const equivalente = (usage) => pesar(separar(usage ?? {}));

export const totaisVazios = () => ({
  equivalente: 0, entrada: 0, escrita1h: 0, escrita5m: 0, leitura: 0, saida: 0,
  chamadas: 0, compactacoes: 0, contextoMax: 0, porModelo: {},
});

export function somarTotais(a, b) {
  const porModelo = { ...a.porModelo };
  for (const [modelo, valor] of Object.entries(b.porModelo)) porModelo[modelo] = (porModelo[modelo] ?? 0) + valor;
  return {
    equivalente: a.equivalente + b.equivalente,
    entrada: a.entrada + b.entrada,
    escrita1h: a.escrita1h + b.escrita1h,
    escrita5m: a.escrita5m + b.escrita5m,
    leitura: a.leitura + b.leitura,
    saida: a.saida + b.saida,
    chamadas: a.chamadas + b.chamadas,
    compactacoes: a.compactacoes + b.compactacoes,
    contextoMax: Math.max(a.contextoMax, b.contextoMax),
    porModelo,
  };
}

/** Lê o bloco [offset, offset+maxBytes) e devolve só até o último `\n` (linhas completas). */
function lerBloco(caminho, offset, maxBytes) {
  const tamanho = statSync(caminho).size;
  const quantos = Math.min(maxBytes, Math.max(0, tamanho - offset));
  if (quantos === 0) return Buffer.alloc(0);
  const buffer = Buffer.alloc(quantos);
  const fd = openSync(caminho, 'r');
  let lidos = 0;
  try {
    while (lidos < quantos) {
      const n = readSync(fd, buffer, lidos, quantos - lidos, offset + lidos);
      if (n === 0) break;
      lidos += n;
    }
  } finally {
    closeSync(fd);
  }
  const fim = buffer.subarray(0, lidos).lastIndexOf(QUEBRA_DE_LINHA);
  return fim < 0 ? Buffer.alloc(0) : buffer.subarray(0, fim + 1);
}

/** Soma o que há no transcript depois da marca; devolve os totais da rodada e a marca nova. */
export function lerDesde(caminho, marca = MARCA_INICIAL, { maxBytes = MAX_BYTES_POR_RODADA } = {}) {
  const totais = totaisVazios();
  if (!existsSync(caminho)) return { totais, marca };
  const bloco = lerBloco(caminho, marca.offset, maxBytes);
  let ultimoId = marca.ultimoId;
  for (const linha of bloco.toString('utf8').split('\n')) {
    let entrada;
    try { entrada = JSON.parse(linha); } catch { continue; }
    if (entrada?.type === 'system' && entrada.subtype === 'compact_boundary') {
      totais.compactacoes += 1;
      continue;
    }
    const mensagem = entrada?.message;
    if (entrada?.type !== 'assistant' || !mensagem?.usage) continue;
    if (mensagem.id != null && mensagem.id === ultimoId) continue;
    if (mensagem.id != null) ultimoId = mensagem.id;
    const tokens = separar(mensagem.usage);
    const peso = pesar(tokens);
    for (const campo of Object.keys(tokens)) totais[campo] += tokens[campo];
    totais.equivalente += peso;
    totais.chamadas += 1;
    totais.contextoMax = Math.max(totais.contextoMax, tokens.entrada + tokens.escrita1h + tokens.escrita5m + tokens.leitura);
    const modelo = mensagem.model || MODELO_DESCONHECIDO;
    totais.porModelo[modelo] = (totais.porModelo[modelo] ?? 0) + peso;
  }
  return { totais, marca: { offset: marca.offset + bloco.length, ultimoId } };
}

/** O transcript da sessão e os `*.jsonl` dos subagentes, em `<transcript sem .jsonl>/subagents/`. */
export function transcriptsDaSessao(transcriptPath) {
  const lista = [transcriptPath];
  const pastaSubagentes = join(transcriptPath.replace(/\.jsonl$/, ''), 'subagents');
  if (existsSync(pastaSubagentes)) {
    for (const nome of readdirSync(pastaSubagentes).sort()) {
      if (nome.endsWith('.jsonl')) lista.push(join(pastaSubagentes, nome));
    }
  }
  return lista;
}

/** O custo acumulado do item (`custo/<projeto>/<id>.json`), ou `null` se ainda não há medida. */
export function custoDoItem(projeto, id) {
  return lerJson(join(pastaDe('custo', projeto), `${String(id).toUpperCase()}.json`))?.totais ?? null;
}

const MILHAO = 1_000_000;
const MIL = 1_000;
const PT_BR = 'pt-BR';

/** `50,5 M` a partir de 1 M, senão `850k`. */
export function abreviar(n) {
  if (n >= MILHAO) return `${(n / MILHAO).toLocaleString(PT_BR, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M`;
  return `${Math.round(n / MIL).toLocaleString(PT_BR)}k`;
}

/**
 * `50,5 M tokens-equivalentes · 1.873 chamadas · 18 compactações · contexto máx. 267k`.
 * Com `{ chamadas: false }` omite a parte das chamadas (o cartão do Painel).
 */
export function formatarCusto(totais, { chamadas = true } = {}) {
  return [
    `${abreviar(totais.equivalente)} tokens-equivalentes`,
    chamadas ? `${totais.chamadas.toLocaleString(PT_BR)} chamadas` : null,
    `${totais.compactacoes.toLocaleString(PT_BR)} compactações`,
    `contexto máx. ${Math.round(totais.contextoMax / MIL).toLocaleString(PT_BR)}k`,
  ].filter(Boolean).join(' · ');
}
