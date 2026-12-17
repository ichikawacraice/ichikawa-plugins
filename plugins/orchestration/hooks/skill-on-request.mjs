#!/usr/bin/env node
// UserPromptSubmit: the request looks like a bug or something new/vague → reminds the right skill (Skill tool).
// Only reminds, never holds the turn. Deliberately broad regexes: the cost of one extra reminder is one line.
import { fileURLToPath } from 'node:url';
import { readInput, run } from './common.mjs';

// JS `\b` doesn't handle accented letters: the boundary is "non-letter" (or edge), with the `u` flag.
const words = (alternatives) => new RegExp(`(^|[^\\p{L}])(${alternatives})(?![\\p{L}])`, 'iu');

// The operator writes in Portuguese or English: each list carries both.
const BUG = words([
  'bug', 'bugs', 'erro', 'erros', 'quebr\\p{L}*', 'crash\\p{L}*', 'falh\\p{L}*', 'exception',
  'n[ãa]o\\s+(?:est[áa]\\s+)?(?:funciona\\p{L}*|abre|salva|carrega|roda|compila|passa)',
  'parou\\s+de', 'travou', 'regress[ãa]o', 'deu\\s+ruim',
  'errors?', 'broken', 'breaks?', 'fail\\p{L}*', 'regression',
  '(?:doesn\'t|does\\s+not|don\'t|won\'t|isn\'t|is\\s+not)\\s+(?:work\\p{L}*|open|save|load|run|compile|pass)', 'not\\s+working', 'stopped\\s+working',
].join('|'));

const NEW = words([
  '(?:criar|crie|cria|construir|montar|adicionar|implementar)\\s+(?:um|uma|o|a|uns|umas)?\\s*(?:nov[oa]s?\\s+)?\\p{L}+',
  'nov[oa]s?', 'e\\s+se', 'pensa\\s+comigo', 'pensar\\s+comigo', 'ideia', 'ideias', 'brainstorm\\p{L}*',
  'quero', 'queria', 'vamos\\s+(?:fazer|criar|pensar)', 'como\\s+(?:seria|poderia)',
  '(?:create|build|add|implement)\\s+(?:a|an|the|some)?\\s*(?:new\\s+)?\\p{L}+',
  'new', 'what\\s+if', 'think\\s+(?:it\\s+through\\s+)?with\\s+me', 'ideas?', 'I\\s+want', 'I\'d\\s+like', 'let\'s\\s+(?:make|create|think)', 'how\\s+(?:would|could)',
].join('|'));

// An Inari answer relayed by the bar: it answers a question already designed, it isn't a new request.
const AUTOMATIC = /<cross-session-message|<side-sessions-event|<task-notification|resposta do operador pel[ao] (?:página|Inari)|operator's answer via Inari/;

/** The reminder for the request, or null (automatic message, `/` command, or nothing that looks like a bug/new). */
export function reminder(prompt) {
  const text = String(prompt ?? '').trim();
  if (!text || text.startsWith('/') || AUTOMATIC.test(text)) return null;
  const lines = [];
  if (BUG.test(text)) lines.push('The request looks like a bug: call `superpowers:systematic-debugging` with the Skill tool before touching the code.');
  if (NEW.test(text)) lines.push('A request for something new or vague: call `superpowers:brainstorming` with the Skill tool before the plan (skip only if the request already decides everything, and say so).');
  return lines.length ? lines.join('\n') : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('skill-on-request', () => {
    const context = reminder(readInput().prompt);
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }));
  });
}
