#!/usr/bin/env node
// UserPromptSubmit: as donas ficam desligadas da orquestradora (sem nota a cada fim de turno) e o operador é avisado
// pelo Inari. Para a orquestradora ter o contexto sem gastar turno, cada mensagem do operador traz o que mudou nos itens
// do projeto desde a mensagem anterior: entrega gravada e pergunta aberta nova, uma linha cada (ICH-F68, 06/12/2026).
// A marca `papeis/<session_id>.visto` guarda o instante da última mensagem; a primeira só marca, sem despejar histórico.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as estado from '../lib/estado.mjs';
import { lerEntrada, marcadorDe, papelDe, rodar } from './comum.mjs';

const MAXIMO_DE_LINHAS = 10;
const TAMANHO_DO_MOTIVO = 80;

const depois = (em, desde) => typeof em === 'string' && em > desde;
const curto = (t) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > TAMANHO_DO_MOTIVO ? `${s.slice(0, TAMANHO_DO_MOTIVO)}…` : s; };

function linhaDaEntrega(projeto, item) {
  const id = estado.rotulo(projeto, item.id);
  const pr = item.pr ? ` · PR #${item.pr}` : '';
  const { desfecho, resultado } = item.entrega;
  if (desfecho === 'parado') return `${id} · 🔴 parada · ${curto(resultado)}`;
  if (desfecho === 'parcial') return `${id} · 🟢 entregou em parte${pr}`;
  return `${id} · 🟢 entregou${pr}`;
}

/** As linhas do que mudou depois de `desde`; `sessao` é o id do app da orquestradora (as perguntas dela não voltam). */
export function linhasDeNovidade({ itens, perguntas, projeto, desde, sessao }) {
  const entregas = itens.filter((i) => i?.entrega && depois(i.entrega.em, desde)).map((i) => linhaDaEntrega(projeto, i));
  const novas = perguntas
    .filter((q) => q?.item && q.estado === 'aberta' && depois(q.criadoEm, desde) && (!sessao || q.sessao !== sessao))
    .map((q) => `${estado.rotulo(projeto, q.item)} · 🟡 aguarda · ${estado.rotulo(projeto, q.id)} ${q.titulo}`);
  const todas = [...entregas, ...novas];
  return todas.length > MAXIMO_DE_LINHAS ? [...todas.slice(0, MAXIMO_DE_LINHAS), `+${todas.length - MAXIMO_DE_LINHAS}`] : todas;
}

/** O contexto a injetar na mensagem do operador, ou null (sem papel, primeira mensagem ou nada novo). */
export function novidadesDasDonas(entrada, agora = new Date()) {
  if (papelDe(entrada.session_id) !== 'orquestradora') return null;
  const marca = `${marcadorDe(entrada.session_id)}.visto`;
  const desde = existsSync(marca) ? readFileSync(marca, 'utf8').trim() : null;
  writeFileSync(marca, agora.toISOString());
  if (!desde) return null;
  const projeto = estado.nomeDoProjeto(entrada.cwd || process.cwd());
  const linhas = linhasDeNovidade({
    itens: estado.listar('itens', projeto),
    perguntas: estado.listar('perguntas', projeto),
    projeto,
    desde,
    sessao: estado.orquestradoraDe(projeto),
  });
  if (linhas.length === 0) return null;
  return 'Novidades das donas desde a mensagem anterior do operador (as donas não mandam nota; ele já foi avisado pelo Inari, '
    + 'então cite só o que ajudar a responder):\n' + linhas.map((l) => `- ${l}`).join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('novidades-das-donas', () => {
    const contexto = novidadesDasDonas(lerEntrada());
    if (contexto) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: contexto } }));
  });
}
