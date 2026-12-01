// Modo ausente: o período (ausente.json), a marca de resumo entregue e as donas livres.
import { join } from 'node:path';
import * as estado from './estado.mjs';

export const VALIDADE_MS = 7 * 24 * 3600 * 1000;

const arquivoDoModo = () => join(estado.raiz(), 'ausente.json');

/** São Paulo não tem horário de verão desde 2019: o fuso é fixo em −03:00, como na barra. */
const SP_OFFSET_MS = 3 * 3_600_000;

/** ISO em São Paulo sem milissegundos, o mesmo formato da barra: 2026-12-01T21:00:00-03:00. */
export const isoSP = (data) => `${new Date(data.getTime() - SP_OFFSET_MS).toISOString().slice(0, 19)}-03:00`;

export function ligar({ por, agora = new Date() }) {
  const atual = estado.lerAusente();
  if (atual) return atual;
  const novo = { ligado: true, desde: isoSP(agora), por };
  estado.gravarJson(arquivoDoModo(), novo);
  return novo;
}

export function desligar({ por, agora = new Date() }) {
  const atual = estado.lerAusente();
  if (!atual) return null;
  const novo = { ligado: false, desde: atual.desde, ate: isoSP(agora), por };
  estado.gravarJson(arquivoDoModo(), novo);
  return novo;
}

/** O último período desligado; sem `ate` válido (arquivo antigo) não há período. */
export function periodo() {
  const a = estado.lerJson(arquivoDoModo());
  if (!a || a.ligado !== false) return null;
  if (!Number.isFinite(Date.parse(a.desde)) || !Number.isFinite(Date.parse(a.ate))) return null;
  return { desde: a.desde, ate: a.ate };
}

const marcaDe = (projeto, p) => join(estado.raiz(), 'ausencias', projeto, `${p.desde.replaceAll(':', '-')}.json`);

export function pendente(projeto, agora = Date.now()) {
  const p = periodo();
  if (!p || agora - Date.parse(p.ate) > VALIDADE_MS) return null;
  return estado.lerJson(marcaDe(projeto, p)) ? null : p;
}

export function marcarEntregue(projeto, { desde, ate }, agora = new Date()) {
  const caminho = marcaDe(projeto, { desde });
  estado.gravarJson(caminho, { periodo: { desde, ate }, entregueEm: isoSP(agora) });
  return caminho;
}

const quando = (i) => i.entrega?.em ?? i.atualizadoEm ?? '';

/** Sessões de itens em etapa final que não são a sessão de nenhum item vivo; a entrega mais recente primeiro. */
export function donasLivres(projeto) {
  const itens = estado.listar('itens', projeto).filter((i) => i.sessao);
  const vivas = new Set(itens.filter((i) => !estado.etapaFinal(i.etapa)).map((i) => i.sessao));
  const porSessao = new Map();
  for (const i of itens) {
    if (!estado.etapaFinal(i.etapa) || vivas.has(i.sessao)) continue;
    const d = porSessao.get(i.sessao) ?? { sessao: i.sessao, itens: [], ultimaEntrega: '' };
    d.itens.push(i.id);
    if (!d.ultimaEntrega || Date.parse(quando(i)) > Date.parse(d.ultimaEntrega)) d.ultimaEntrega = quando(i);
    porSessao.set(i.sessao, d);
  }
  return [...porSessao.values()].sort((a, b) => Date.parse(b.ultimaEntrega) - Date.parse(a.ultimaEntrega));
}
