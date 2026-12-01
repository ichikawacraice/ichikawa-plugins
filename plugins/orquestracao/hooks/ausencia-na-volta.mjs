#!/usr/bin/env node
// UserPromptSubmit: o operador voltou do modo ausente e o resumo do período ainda não saiu neste projeto.
// Só a orquestradora é lembrada; a marca de entrega (`perguntas ausente entregue`) encerra a cobrança.
import { fileURLToPath } from 'node:url';
import * as estado from '../lib/estado.mjs';
import { horaSP, pendente } from '../lib/ausencia.mjs';
import { lerEntrada, papelDe, rodar } from './comum.mjs';

/** O texto da cobrança para um período pendente. */
export function textoDoResumo({ desde, ate }) {
  return `O operador voltou do modo ausente (de ${horaSP(desde)} a ${horaSP(ate)}, horário de SP) e o resumo deste projeto ainda não saiu. `
    + 'Neste turno, antes do resto: `perguntas ausente resumo --md` → escreva o resumo ao operador (começando por "Pede você"); '
    + 'arquive cada dona de `perguntas ausente livres` que `list_sessions` mostra parada e sem item vivo; '
    + 'feche com `perguntas ausente entregue`.';
}

/** O contexto a injetar, ou null (sem papel de orquestradora ou sem período pendente). */
export function lembrarResumo(entrada) {
  if (papelDe(entrada.session_id) !== 'orquestradora') return null;
  const periodo = pendente(estado.nomeDoProjeto(entrada.cwd || process.cwd()));
  return periodo ? textoDoResumo(periodo) : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('ausencia-na-volta', () => {
    const contexto = lembrarResumo(lerEntrada());
    if (contexto) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: contexto } }));
  });
}
