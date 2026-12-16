#!/usr/bin/env node
// PreToolUse (Bash): recusa o laço de espera sem prazo (`until|while … sleep` sem `timeout` por fora nem contador).
// O caso (ICH-F54, 01/12/2026): a dona IZA-F624 deixou dois `until …; do sleep 10; done` em segundo plano; a condição
// nunca virou verdadeira, os dois rodaram 4h28 depois do build acabar e o app recusou arquivar a sessão ("live work").
// Recusa em vez de perguntar: a dona roda sem o operador olhando, e o conserto é só pôr o prazo.
import { fileURLToPath } from 'node:url';
import { lerEntrada, responder, rodar } from './comum.mjs';

const SEP = Symbol('separador');
const ABRE_LACO = new Set(['while', 'until', 'for', 'select']);
// Depois destes, o próximo token é início de comando.
const ANTES_DE_COMANDO = new Set(['do', 'then', 'else', 'elif', '{', '!', 'time']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash']);
const TIMEOUTS = new Set(['timeout', 'gtimeout']);
// Sinal de contador ou relógio no laço: `[ $i -ge 60 ]`, `(( n++ < 60 ))`, `$SECONDS`, `date +%s`.
const PRAZO = /SECONDS|^-(lt|le|gt|ge)$|^\(\(|%s/;
const PROFUNDIDADE_MAXIMA = 2;

/**
 * Tokens do comando: palavras `{ v, aspas }` e separadores (`;`, `&`, `|`, nova linha, parênteses soltos).
 * Respeita aspas, pula comentário e o corpo de heredoc (é dado, não comando).
 */
export function tokens(comando) {
  const s = String(comando ?? '');
  const saida = [];
  let atual = '';
  let aberto = false;
  let citado = false;
  let aspas = null;
  const heredocs = [];
  const fecha = () => { if (aberto) saida.push({ v: atual, aspas: citado }); atual = ''; aberto = false; citado = false; };
  const separa = () => { fecha(); if (saida.at(-1) !== SEP) saida.push(SEP); };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (aspas) {
      if (c === aspas) aspas = null;
      else if (c === '\\' && aspas === '"' && i + 1 < s.length) atual += s[++i];
      else atual += c;
      continue;
    }
    if (c === "'" || c === '"') { aspas = c; aberto = true; citado = true; continue; }
    if (c === '\\' && i + 1 < s.length) { atual += s[++i]; aberto = true; continue; }
    if (c === '#' && !aberto) { while (i + 1 < s.length && s[i + 1] !== '\n') i++; continue; }
    if (c === '<' && s.startsWith('<<', i) && !s.startsWith('<<<', i)) {
      fecha();
      let j = i + 2;
      const tira = s[j] === '-';
      if (tira) j++;
      while (s[j] === ' ' || s[j] === '\t') j++;
      let delim = '';
      while (j < s.length && !/[\s;&|<>()]/.test(s[j])) { if (s[j] !== "'" && s[j] !== '"' && s[j] !== '\\') delim += s[j]; j++; }
      if (delim) heredocs.push({ delim, tira });
      i = j - 1;
      continue;
    }
    if (c === '\n') {
      separa();
      // Pula o corpo dos heredocs abertos nesta linha, até a linha do delimitador.
      while (heredocs.length) {
        const { delim, tira } = heredocs.shift();
        let fim = i;
        for (;;) {
          const prox = s.indexOf('\n', fim + 1);
          const linha = s.slice(fim + 1, prox < 0 ? s.length : prox);
          fim = prox < 0 ? s.length : prox;
          if ((tira ? linha.replace(/^\t+/, '') : linha) === delim || prox < 0) break;
        }
        i = fim;
      }
      continue;
    }
    if (c === ';' || c === '&' || c === '|') { separa(); continue; }
    if ((c === '(' && !aberto && s[i + 1] !== '(') || (c === ')' && !aberto)) { separa(); continue; }
    if (/\s/.test(c)) { fecha(); continue; }
    atual += c;
    aberto = true;
  }
  fecha();
  return saida;
}

const palavra = (t, v) => t !== SEP && !t.aspas && t.v === v;
const emPosicaoDeComando = (lista, i) => i === 0 || lista[i - 1] === SEP || (lista[i - 1] !== SEP && !lista[i - 1].aspas && ANTES_DE_COMANDO.has(lista[i - 1].v));

/** O `do` e o `done` do laço que abre em `i`, contando os laços de dentro. */
function limites(lista, i) {
  let fundo = 0;
  let iDo = -1;
  for (let j = i + 1; j < lista.length; j++) {
    const t = lista[j];
    if (t === SEP || t.aspas || !emPosicaoDeComando(lista, j)) continue;
    if (ABRE_LACO.has(t.v)) fundo++;
    else if (t.v === 'do' && fundo === 0 && iDo < 0) iDo = j;
    else if (t.v === 'done') { if (fundo === 0) return iDo < 0 ? null : { iDo, iDone: j }; fundo--; }
  }
  return null;
}

/** O segmento (do último separador até `i`) começa por `timeout`/`gtimeout`? */
function comTimeoutPorFora(lista, i) {
  let k = i;
  while (k > 0 && lista[k - 1] !== SEP) k--;
  for (; k < i; k++) {
    const t = lista[k];
    if (TIMEOUTS.has(t.v.split('/').pop())) return true;
    if (!/^(nice|nohup|caffeinate|env|-\S*|\d+|[A-Z_]+=.*)$/.test(t.v)) return false;
  }
  return false;
}

function lacoSemPrazo(lista, i) {
  const lim = limites(lista, i);
  if (!lim) return null;
  const condicao = lista.slice(i + 1, lim.iDo).filter((t) => t !== SEP);
  const corpo = lista.slice(lim.iDo + 1, lim.iDone).filter((t) => t !== SEP);
  const primeira = condicao.find((t) => !/^[A-Za-z_]\w*=/.test(t.v));
  if (primeira && !primeira.aspas && primeira.v === 'read') return null;
  const tudo = [...condicao, ...corpo];
  if (!tudo.some((t) => palavra(t, 'sleep'))) return null;
  if (tudo.some((t) => PRAZO.test(t.v))) return null;
  if (comTimeoutPorFora(lista, i)) return null;
  return lista[i].v;
}

/** O primeiro laço de espera sem prazo do comando (`until`/`while`), ou `null`. */
export function achar(comando, fundo = 0) {
  const lista = tokens(comando);
  for (let i = 0; i < lista.length; i++) {
    const t = lista[i];
    if (t === SEP) continue;
    if (!t.aspas && (t.v === 'until' || t.v === 'while') && emPosicaoDeComando(lista, i)) {
      const achado = lacoSemPrazo(lista, i);
      if (achado) return achado;
    }
    // `bash -c '<script>'`: o script é comando; sem timeout por fora, olha dentro.
    if (fundo < PROFUNDIDADE_MAXIMA && SHELLS.has(t.v.split('/').pop()) && palavra(lista[i + 1] ?? SEP, '-c')) {
      const script = lista[i + 2];
      if (script && script !== SEP && !comTimeoutPorFora(lista, i)) {
        const achado = achar(script.v, fundo + 1);
        if (achado) return achado;
      }
    }
  }
  return null;
}

export function decidir(entrada) {
  if (entrada.tool_name !== 'Bash') return null;
  const laco = achar(entrada.tool_input?.command);
  if (!laco) return null;
  return `Laço de espera sem prazo (\`${laco} … sleep\`): se a condição nunca virar verdadeira, ele roda até alguém matar o PID, e o app não arquiva a sessão com ele vivo (IZA-F624: dois laços rodaram 4h28 depois do build acabar). `
    + `Ponha prazo: \`timeout 600 bash -c '${laco} <condição>; do sleep 10; done'\`, um contador (\`for i in $(seq 60); do <condição> && break; sleep 10; done\`) ou o Monitor com prazo. `
    + 'Para esperar um fundo que você lançou, nem precisa de laço: o app avisa quando ele termina.';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rodar('laco-sem-prazo', () => {
    const motivo = decidir(lerEntrada());
    if (motivo) responder('deny', motivo);
  });
}
