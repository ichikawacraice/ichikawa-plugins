#!/usr/bin/env node
// UserPromptSubmit: o pedido tem cara de bug ou de coisa nova/vaga → lembra a skill certa (ferramenta Skill).
// Só lembra, nunca segura o turno. Regex largas de propósito: o custo de um lembrete a mais é uma linha.
import { fileURLToPath } from 'node:url';
import { lerEntrada, rodar } from './comum.mjs';

// `\b` do JS não trata letra acentuada: o limite é "não-letra" (ou borda), com a flag `u`.
const palavras = (alternativas) => new RegExp(`(^|[^\\p{L}])(${alternativas})(?![\\p{L}])`, 'iu');

const BUG = palavras([
  'bug', 'bugs', 'erro', 'erros', 'quebr\\p{L}*', 'crash\\p{L}*', 'falh\\p{L}*', 'exception',
  'n[ãa]o\\s+(?:est[áa]\\s+)?(?:funciona\\p{L}*|abre|salva|carrega|roda|compila|passa)',
  'parou\\s+de', 'travou', 'regress[ãa]o', 'deu\\s+ruim',
].join('|'));

const NOVO = palavras([
  '(?:criar|crie|cria|construir|montar|adicionar|implementar)\\s+(?:um|uma|o|a|uns|umas)?\\s*(?:nov[oa]s?\\s+)?\\p{L}+',
  'nov[oa]s?', 'e\\s+se', 'pensa\\s+comigo', 'pensar\\s+comigo', 'ideia', 'ideias', 'brainstorm\\p{L}*',
  'quero', 'queria', 'vamos\\s+(?:fazer|criar|pensar)', 'como\\s+(?:seria|poderia)',
].join('|'));

// Resposta da página repassada pela barra (`lib/pagina.mjs`): é resposta a pergunta já desenhada, não pedido novo.
const AUTOMATICA = /<cross-session-message|<side-sessions-event|<task-notification|resposta do operador pela página/;

/** O lembrete para o pedido, ou null (mensagem automática, comando com `/`, ou nada com cara de bug/novo). */
export function lembrete(prompt) {
  const texto = String(prompt ?? '').trim();
  if (!texto || texto.startsWith('/') || AUTOMATICA.test(texto)) return null;
  const linhas = [];
  if (BUG.test(texto)) linhas.push('Pedido com cara de bug: chame `orquestracao:depurar` pela ferramenta Skill antes de mexer no código.');
  if (NOVO.test(texto)) linhas.push('Pedido de coisa nova ou vaga: chame `orquestracao:brainstorming` pela ferramenta Skill antes do plano (pule só se o pedido já decide tudo e diga isso).');
  return linhas.length ? linhas.join('\n') : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('skill-no-pedido', () => {
    const contexto = lembrete(lerEntrada().prompt);
    if (contexto) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: contexto } }));
  });
}
