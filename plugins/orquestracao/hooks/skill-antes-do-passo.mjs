#!/usr/bin/env node
// PreToolUse: o passo que uma skill do kit cobre só sai depois de a skill ter sido chamada na sessão.
// Medido em 01/12/2026 (transcritos de 14 dias): 314 planos escritos, 6 pela `planejar`; 172 lançamentos do executor,
// 11 pela `executar-plano`. As sessões faziam o passo pelo resumo de uma linha e pulavam o roteiro.
// Trava: plano novo em docs/planos/ (sem `planejar`; sem desenho e sem `brainstorming`), `orquestracao:executor`
// (sem `executar-plano`) e `git commit` de tipo fix, pelo Bash ou pelo PowerShell (sem `depurar` ou `receber-revisao`).
// Passa: sem transcript legível, chamada de dentro de subagente (`agent_id`) e Write sobre plano que já existe.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { caminhoDe, comBarra, ehShell, lerEntrada, responder, rodar } from './comum.mjs';

// Só a chamada de verdade conta: texto solto com o nome da skill (regras, brief) vem escapado (`\"name\"`) e não casa.
const CHAMADA = /"name":"Skill","input":\{"skill":"(?:orquestracao:)?([\w-]+)"|<command-name>\/orquestracao:([\w-]+)<\/command-name>/g;

export function skillsChamadas(transcriptPath) {
  const chamadas = new Set();
  try {
    const texto = readFileSync(transcriptPath, 'utf8');
    for (const m of texto.matchAll(CHAMADA)) chamadas.add(m[1] ?? m[2]);
  } catch { /* sem transcrito: conjunto vazio */ }
  return chamadas;
}

const PLANO = /\/docs\/planos\/[^/]+\.md$/;
const TEM_DESENHO = /^##\s+Desenho\b|^Desenho:\s*dispensado\s*[—-]/m;
const COMMIT = /\bgit\b[^|;&\n]*\bcommit\b/;
const TIPO_FIX = /^\s*fix(?:[:(!])/;
// No PowerShell a mensagem de várias linhas vai num here-string: `-m @'` e a primeira linha logo abaixo.
const HERE_STRING = /@(['"])[ \t]*\r?\n[ \t]*([^\r\n]*)/g;

const mensagensDoCommit = (cmd, powershell) => {
  const msgs = [];
  for (const m of cmd.matchAll(/<<-?\s*(['"]?)(\w+)\1[ \t]*\n[ \t]*([^\n]*)/g)) msgs.push(m[3]);
  for (const m of cmd.matchAll(/(?:^|\s)-[a-zA-Z]*m\s*(?:"([^"]*)|'([^']*)|([^\s"'$]+(?:\s+[^\s"'$-][^\s]*)?))/g)) msgs.push(m[1] ?? m[2] ?? m[3]);
  if (powershell) for (const m of cmd.matchAll(HERE_STRING)) msgs.push(m[2]);
  return msgs;
};

export const ehCommitFix = (cmd, { powershell = false } = {}) =>
  COMMIT.test(cmd) && mensagensDoCommit(cmd, powershell).some((m) => TIPO_FIX.test(m ?? ''));

/** `chamadas`: o conjunto, ou uma função que o lê — só chamada quando o passo interessa (o transcrito pode ter dezenas de MB). */
export function decidir(entrada, chamadas) {
  if (entrada.agent_id) return null;
  const i = entrada.tool_input ?? {};
  let lidas = typeof chamadas === 'function' ? null : chamadas;
  const tem = (nome) => { lidas ??= chamadas(); return lidas.has(nome); };

  if (entrada.tool_name === 'Write') {
    const p = caminhoDe(entrada);
    if (!PLANO.test(comBarra(p)) || existsSync(p)) return null;
    if (!tem('planejar')) {
      return 'plano novo sem a skill `planejar` chamada nesta sessão. Chame `orquestracao:planejar` pela ferramenta Skill e escreva o plano pelo roteiro dela; o resumo das regras não substitui.';
    }
    if (!tem('brainstorming') && !TEM_DESENHO.test(String(i.content ?? ''))) {
      return 'plano novo sem desenho. Chame `orquestracao:brainstorming` pela ferramenta Skill e ponha a seção `## Desenho` no plano; se o pedido já decide tudo, escreva a linha `Desenho: dispensado — <motivo>`.';
    }
    return null;
  }

  if (entrada.tool_name === 'Agent' || entrada.tool_name === 'Task') {
    if (i.subagent_type === 'orquestracao:executor' && !tem('executar-plano')) {
      return 'executor lançado sem a skill `executar-plano` chamada nesta sessão. Chame `orquestracao:executar-plano` pela ferramenta Skill e lance o executor pelo roteiro dela.';
    }
    return null;
  }

  if (ehShell(entrada.tool_name) && ehCommitFix(String(i.command ?? ''), { powershell: entrada.tool_name === 'PowerShell' })) {
    if (!tem('depurar') && !tem('receber-revisao')) {
      return 'commit `fix` sem a skill `depurar` chamada nesta sessão. Chame `orquestracao:depurar` pela ferramenta Skill e confirme a causa antes do conserto (conserto de achado de revisão: `orquestracao:receber-revisao`).';
    }
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('skill-antes-do-passo', () => {
    const entrada = lerEntrada();
    if (!entrada.transcript_path || entrada.agent_id) return;
    const t = entrada.transcript_path;
    if (!existsSync(t)) return;
    const motivo = decidir(entrada, () => skillsChamadas(t));
    if (motivo) responder('deny', motivo);
  });
}
