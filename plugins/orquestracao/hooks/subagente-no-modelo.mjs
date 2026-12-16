#!/usr/bin/env node
// PreToolUse: subagente genérico (general-purpose, Explore ou sem tipo) sem `model` herda o modelo da sessão (Opus).
// Medido no Izanagi em 03/12/2026: 114 M tokens-equivalentes em 72h. Recusa e aponta o executor (Sonnet) ou o explorador (Haiku).
// `fork` herda por desenho; qualquer outro tipo traz o seu modelo.
import { fileURLToPath } from 'node:url';
import { lerEntrada, responder, rodar } from './comum.mjs';

const FERRAMENTAS = new Set(['Agent', 'Task']);
const TIPO_PADRAO = 'general-purpose';
const TIPOS_GENERICOS = new Set([TIPO_PADRAO, 'Explore']);

const preenchido = (v) => typeof v === 'string' && v.trim() !== '';

export function decidir(entrada) {
  if (!FERRAMENTAS.has(entrada.tool_name)) return null;
  const i = entrada.tool_input ?? {};
  const tipo = preenchido(i.subagent_type) ? i.subagent_type : TIPO_PADRAO;
  if (!TIPOS_GENERICOS.has(tipo)) return null;
  if (preenchido(i.model)) return null;
  return `subagente ${tipo} sem model roda em Opus (medido no Izanagi em 03/12: 114 M tokens-equivalentes em 72h). Para escrever código de plano fechado use subagent_type "orquestracao:executor" (Sonnet); para buscar e ler, "orquestracao:explorador" (Haiku). Se o genérico é o certo, passe model explicitamente.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('subagente-no-modelo', () => {
    const motivo = decidir(lerEntrada());
    if (motivo) responder('deny', motivo);
  });
}
