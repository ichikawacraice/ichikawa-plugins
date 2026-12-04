#!/usr/bin/env node
// SessionStart: injeta as regras do kit, o papel da sessão (herdado da passagem depois de um /clear), o modo ausente e as respostas da página
// ainda não lidas. Só lê; nada aqui trava.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as estado from '../lib/estado.mjs';
import { textoDoResumo } from './ausencia-na-volta.mjs';
import { pendente } from '../lib/ausencia.mjs';
import { lerSessoesDoApp, sessoesDaPagina } from '../lib/sessoes.mjs';
import { herdarPapel, lerEntrada, marcadorDe, papelDe, rodar } from './comum.mjs';

const REGRAS = fileURLToPath(new URL('../regras.md', import.meta.url));

/** A raiz do repositório (a pasta com `.git`, arquivo ou pasta) subindo de `cwd`; `null` fora de um. */
function raizDoRepositorio(cwd) {
  for (let pasta = cwd; ; pasta = dirname(pasta)) {
    if (existsSync(join(pasta, '.git'))) return pasta;
    if (dirname(pasta) === pasta) return null;
  }
}

const lerOuVazio = (caminho) => { try { return readFileSync(caminho, 'utf8'); } catch { return ''; } };
const FRONTMATTER = /^---\n[\s\S]*?\n---\n/;

/**
 * O corpo da skill do papel, sem o frontmatter, para colar no início da sessão. Citar o nome não basta: a skill
 * carregada some na compactação e no reinício, e a sessão seguia sem ela (medido: orquestradora sem os selos depois
 * de cada compactação de 25/11). `null` se o papel não tem skill no kit.
 */
export function skillDoPapel(papel) {
  if (!/^[a-z-]+$/.test(papel ?? '')) return null;
  const texto = lerOuVazio(fileURLToPath(new URL(`../skills/${papel}/SKILL.md`, import.meta.url)));
  return texto ? texto.replace(FRONTMATTER, '').trim() : null;
}
const SEM_TESTE = /no test specified/;
const DECLARA_AFETADOS = /afetad|affected|vitest related|--changed|test:changed/i;

/**
 * Projeto com script de teste no `package.json` da raiz e `CLAUDE.md` que não declara o comando de testes afetados:
 * a linha que manda a sessão à `orquestracao:testes-enxutos` antes de rodar teste. `null` em qualquer outro caso.
 */
export function avisoDeTestes(cwd) {
  const raiz = raizDoRepositorio(cwd);
  if (!raiz) return null;
  let scripts;
  try { scripts = JSON.parse(lerOuVazio(join(raiz, 'package.json')))?.scripts; } catch { return null; }
  const teste = scripts?.test;
  if (typeof teste !== 'string' || SEM_TESTE.test(teste)) return null;
  const instrucoes = lerOuVazio(join(raiz, 'CLAUDE.md')) + lerOuVazio(join(raiz, '.claude', 'CLAUDE.md'));
  if (DECLARA_AFETADOS.test(instrucoes)) return null;
  return 'Este projeto tem testes, mas o `CLAUDE.md` não declara o comando de testes afetados: antes de rodar a suíte inteira durante o trabalho, siga o Diagnóstico de `orquestracao:testes-enxutos` e proponha ao operador o degrau que cabe (e as linhas do `CLAUDE.md`).';
}

/**
 * Para a orquestradora: os itens do projeto sem dona (a fila) e as donas paradas, com o comando para agir. O Painel já os
 * mostra, mas ninguém agia (auditoria de 01/12: ESL-F209, F223, F230 e SEW-F1 parados). Com o status do app velho, só a
 * fila: dizer que uma dona parou sem ler o app seria chute. `null` sem nada a listar.
 */
export function filaEParadas(projeto, agora = Date.now()) {
  const itens = estado.listar('itens', projeto).filter((i) => !i.entrega && !estado.etapaFinal(i.etapa)).map((i) => ({ projeto, i }));
  if (!itens.length) return null;
  const perguntas = estado.listar('perguntas', projeto).filter((p) => p.estado === 'aberta').map((p) => ({ projeto, p }));
  const { grupos, fresca } = sessoesDaPagina({ itens, perguntas, app: lerSessoesDoApp(estado.raiz()), projetos: [projeto], sigla: estado.sigla, agora });
  const g = grupos.find((x) => x.projeto === projeto);
  const sig = estado.sigla(projeto);
  const codigo = (id) => (sig ? `${sig}-${id}` : id);
  const fila = g?.fila ?? [];
  const paradas = fresca ? (g?.sessoes ?? []).filter((s) => s.estado === 'parada' || s.estado === 'falta-fechar') : [];
  if (!fila.length && !paradas.length) return null;
  const partes = [];
  if (fila.length) partes.push(`Fila do projeto (itens sem dona): ${fila.map((f) => `${codigo(f.item)} · ${f.titulo}`).join('; ')}. Abra a dona de cada um ou marque \`perguntas item etapa F7 descartado\`.`);
  if (paradas.length) partes.push(`Donas paradas: ${paradas.map((s) => `${codigo(s.item)} · ${s.titulo} — ${s.motivo.replace(/\.$/, '')}`).join('; ')}. Retome (nova dona e \`perguntas item etapa F7 <etapa> --sessao local_…\`), feche (\`perguntas item entregar F7 …\`) ou descarte (\`perguntas item etapa F7 descartado\`).`);
  else if (!fresca) partes.push('Donas paradas: sem o status do app recente (a barra grava a cada minuto), não conferidas; veja o Painel.');
  return partes.join('\n');
}

export const LIMITE_DO_MURAL = 4000;
const ENTRADAS_DA_AREA_NO_MURAL = 5;
const CABECALHO_DO_MURAL = 'Em andamento neste projeto (não edite a área de outro item sem combinar):';

function linhaDoMural(projeto, i) {
  const arquivos = i.area?.arquivos ?? [];
  const resto = arquivos.length - ENTRADAS_DA_AREA_NO_MURAL;
  const area = arquivos.length
    ? `área: ${arquivos.slice(0, ENTRADAS_DA_AREA_NO_MURAL).join(', ')}${resto > 0 ? ` (+${resto})` : ''}`
    : 'área não declarada';
  return `${estado.rotulo(projeto, i.id)} · ${i.titulo} — ${i.etapa}${i.pr ? ` · PR #${i.pr}` : ''} · ${area}`;
}

/** Itens vivos (sem entrega, etapa não final) do projeto. */
const itensVivos = (projeto) => estado.listar('itens', projeto).filter((i) => !i.entrega && !estado.etapaFinal(i.etapa));

/**
 * O que está em andamento no projeto em OUTRAS sessões, um item por linha com a área que declarou, para quem começa
 * saber onde não mexer sem combinar. Corta em `LIMITE_DO_MURAL` na última linha inteira. `null` sem item de outra sessão.
 */
export function muralDoProjeto(projeto, sessaoAtual) {
  // Item sem `sessao` está na fila, sem dona: não está em andamento (a orquestradora o vê na fila).
  const itens = itensVivos(projeto).filter((i) => i.sessao && i.sessao !== sessaoAtual);
  if (!itens.length) return null;
  const linhas = itens.map((i) => linhaDoMural(projeto, i));
  const completo = [CABECALHO_DO_MURAL, ...linhas].join('\n');
  if (completo.length <= LIMITE_DO_MURAL) return completo;
  const fecho = (faltam) => `… e mais ${faltam} itens (perguntas item listar)`;
  const saida = [CABECALHO_DO_MURAL];
  let usado = CABECALHO_DO_MURAL.length;
  let cabem = 0;
  for (const l of linhas) {
    // reserva o fecho com o maior número possível de itens faltando
    if (usado + 1 + l.length + 1 + fecho(linhas.length).length > LIMITE_DO_MURAL) break;
    saida.push(l);
    usado += 1 + l.length;
    cabem += 1;
  }
  saida.push(fecho(linhas.length - cabem));
  return saida.join('\n');
}

/**
 * A limpeza feita pelo operador no app não passa pelo `passar-papel`: a sessão nova nasce com outro id de transcript
 * e sem marcador, mas com o mesmo id do app. Se esse id é a orquestradora gravada do projeto, ela volta a ser
 * orquestradora (medido em 04/12/2026 no inari: sem isto, nascia sem papel nem skill).
 */
function orquestradoraLimpaPeloApp(entrada, projeto) {
  const marcador = marcadorDe(entrada.session_id);
  if (!marcador || existsSync(marcador)) return null;
  const doApp = estado.sessaoDoAppAtual();
  if (!doApp || doApp !== estado.orquestradoraDe(projeto)) return null;
  mkdirSync(dirname(marcador), { recursive: true });
  writeFileSync(marcador, 'orquestradora\n');
  return 'orquestradora';
}

export function contexto(entrada) {
  const partes = [readFileSync(REGRAS, 'utf8').trim()];
  if (entrada.session_id) partes.push(`ID desta sessão para \`perguntas papel\`: ${entrada.session_id}`);
  const projeto = estado.nomeDoProjeto(entrada.cwd || process.cwd());
  partes.push(`Sigla do projeto: **${estado.sigla(projeto)}** — itens e perguntas se escrevem \`${estado.sigla(projeto)}-F7\`, \`${estado.sigla(projeto)}-Q12\` em títulos e mensagens (o CLI aceita os dois).`);
  const herdado = herdarPapel(entrada) ?? orquestradoraLimpaPeloApp(entrada, projeto);
  const papel = herdado ?? papelDe(entrada.session_id);
  if (papel) {
    const skill = skillDoPapel(papel);
    partes.push(skill
      ? `Papel desta sessão: **${papel}**. A skill \`orquestracao:${papel}\` vai abaixo, inteira, e vale a cada mensagem (não precisa carregá-la de novo):\n\n${skill}`
      : `Papel desta sessão: **${papel}** (siga a skill \`orquestracao:${papel}\`).`);
  }
  // A cada início (e depois de um /clear), a orquestradora se regrava: é para ela que vai a resposta de dona arquivada.
  if (papel === 'orquestradora') estado.gravarOrquestradora(projeto, estado.sessaoDoAppAtual());
  if (herdado) partes.push('Você acabou de ser limpa: o andamento está em `perguntas item listar` e `perguntas listar`. Não releia transcripts; responda ao que chegar.');
  const sessaoAtual = estado.sessaoDoAppAtual();
  const mural = muralDoProjeto(projeto, sessaoAtual);
  if (mural) {
    partes.push(mural);
    if (sessaoAtual && !itensVivos(projeto).some((i) => i.sessao === sessaoAtual)) {
      partes.push(`Esta sessão não tem item: antes de editar código, \`perguntas item nova "<título>" --sessao ${sessaoAtual}\` e, com o plano escrito, \`perguntas item area <F> --do-plano <plano>\`.`);
    }
  }
  const testes = avisoDeTestes(entrada.cwd || process.cwd());
  if (testes) partes.push(testes);
  const ausente = estado.lerAusente();
  if (ausente) partes.push(`O operador está AUSENTE desde ${ausente.desde ?? '?'}: pergunte pela página (\`perguntas nova\`), não pare esperando no chat; siga com o que não depende dele. Dona que termina não se arquiva: fica livre para a orquestradora.`);
  const volta = papel === 'orquestradora' && !ausente ? pendente(projeto) : null;
  if (volta) partes.push(textoDoResumo(volta));
  const fila = papel === 'orquestradora' ? filaEParadas(projeto) : null;
  if (fila) partes.push(fila);
  const novas = estado.listar('perguntas', projeto).filter((p) => p.estado === 'respondida' && p.lida === false);
  if (novas.length) partes.push(`Há ${novas.length} resposta(s) dada(s) pela página e não lida(s): rode \`perguntas novidades\`.`);
  return partes.join('\n\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('inicio', () => {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: contexto(lerEntrada()) },
    }));
  });
}
