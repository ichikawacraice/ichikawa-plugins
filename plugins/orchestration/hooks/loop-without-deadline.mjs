#!/usr/bin/env node
// PreToolUse (Bash): refuses a wait loop without a deadline (`until|while … sleep` without an outer `timeout` or a counter).
// The case (ICH-F54, 01/12/2026): owner IZA-F624 left two `until …; do sleep 10; done` in the background; the condition
// never became true, both ran 4h28 after the build finished and the app refused to archive the session ("live work").
// Refuses instead of asking: the owner runs without the operator watching, and the fix is just adding the deadline.
import { fileURLToPath } from 'node:url';
import { readInput, respond, run } from './common.mjs';

const SEP = Symbol('separator');
const OPENS_LOOP = new Set(['while', 'until', 'for', 'select']);
// After these, the next token starts a command.
const BEFORE_COMMAND = new Set(['do', 'then', 'else', 'elif', '{', '!', 'time']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash']);
const TIMEOUTS = new Set(['timeout', 'gtimeout']);
// A counter or clock sign in the loop: `[ $i -ge 60 ]`, `(( n++ < 60 ))`, `$SECONDS`, `date +%s`.
const DEADLINE = /SECONDS|^-(lt|le|gt|ge)$|^\(\(|%s/;
const MAX_DEPTH = 2;

/**
 * The command's tokens: words `{ v, quoted }` and separators (`;`, `&`, `|`, newline, loose parentheses).
 * Honors quotes, skips comments and the heredoc body (it's data, not a command).
 */
export function tokens(command) {
  const s = String(command ?? '');
  const out = [];
  let current = '';
  let open = false;
  let quoted = false;
  let quote = null;
  const heredocs = [];
  const close = () => { if (open) out.push({ v: current, quoted }); current = ''; open = false; quoted = false; };
  const split = () => { close(); if (out.at(-1) !== SEP) out.push(SEP); };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < s.length) current += s[++i];
      else current += c;
      continue;
    }
    if (c === "'" || c === '"') { quote = c; open = true; quoted = true; continue; }
    if (c === '\\' && i + 1 < s.length) { current += s[++i]; open = true; continue; }
    if (c === '#' && !open) { while (i + 1 < s.length && s[i + 1] !== '\n') i++; continue; }
    if (c === '<' && s.startsWith('<<', i) && !s.startsWith('<<<', i)) {
      close();
      let j = i + 2;
      const strip = s[j] === '-';
      if (strip) j++;
      while (s[j] === ' ' || s[j] === '\t') j++;
      let delim = '';
      while (j < s.length && !/[\s;&|<>()]/.test(s[j])) { if (s[j] !== "'" && s[j] !== '"' && s[j] !== '\\') delim += s[j]; j++; }
      if (delim) heredocs.push({ delim, strip });
      i = j - 1;
      continue;
    }
    if (c === '\n') {
      split();
      // Skips the body of the heredocs opened on this line, up to the delimiter line.
      while (heredocs.length) {
        const { delim, strip } = heredocs.shift();
        let end = i;
        for (;;) {
          const next = s.indexOf('\n', end + 1);
          const line = s.slice(end + 1, next < 0 ? s.length : next);
          end = next < 0 ? s.length : next;
          if ((strip ? line.replace(/^\t+/, '') : line) === delim || next < 0) break;
        }
        i = end;
      }
      continue;
    }
    if (c === ';' || c === '&' || c === '|') { split(); continue; }
    if ((c === '(' && !open && s[i + 1] !== '(') || (c === ')' && !open)) { split(); continue; }
    if (/\s/.test(c)) { close(); continue; }
    current += c;
    open = true;
  }
  close();
  return out;
}

const word = (t, v) => t !== SEP && !t.quoted && t.v === v;
const atCommandPosition = (list, i) => i === 0 || list[i - 1] === SEP || (list[i - 1] !== SEP && !list[i - 1].quoted && BEFORE_COMMAND.has(list[i - 1].v));

/** The `do` and `done` of the loop that opens at `i`, counting the inner loops. */
function bounds(list, i) {
  let depth = 0;
  let iDo = -1;
  for (let j = i + 1; j < list.length; j++) {
    const t = list[j];
    if (t === SEP || t.quoted || !atCommandPosition(list, j)) continue;
    if (OPENS_LOOP.has(t.v)) depth++;
    else if (t.v === 'do' && depth === 0 && iDo < 0) iDo = j;
    else if (t.v === 'done') { if (depth === 0) return iDo < 0 ? null : { iDo, iDone: j }; depth--; }
  }
  return null;
}

/** Does the segment (from the last separator up to `i`) start with `timeout`/`gtimeout`? */
function outerTimeout(list, i) {
  let k = i;
  while (k > 0 && list[k - 1] !== SEP) k--;
  for (; k < i; k++) {
    const t = list[k];
    if (TIMEOUTS.has(t.v.split('/').pop())) return true;
    if (!/^(nice|nohup|caffeinate|env|-\S*|\d+|[A-Z_]+=.*)$/.test(t.v)) return false;
  }
  return false;
}

function loopWithoutDeadline(list, i) {
  const lim = bounds(list, i);
  if (!lim) return null;
  const condition = list.slice(i + 1, lim.iDo).filter((t) => t !== SEP);
  const body = list.slice(lim.iDo + 1, lim.iDone).filter((t) => t !== SEP);
  const first = condition.find((t) => !/^[A-Za-z_]\w*=/.test(t.v));
  if (first && !first.quoted && first.v === 'read') return null;
  const all = [...condition, ...body];
  if (!all.some((t) => word(t, 'sleep'))) return null;
  if (all.some((t) => DEADLINE.test(t.v))) return null;
  if (outerTimeout(list, i)) return null;
  return list[i].v;
}

/** The command's first wait loop without a deadline (`until`/`while`), or `null`. */
export function find(command, depth = 0) {
  const list = tokens(command);
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t === SEP) continue;
    if (!t.quoted && (t.v === 'until' || t.v === 'while') && atCommandPosition(list, i)) {
      const found = loopWithoutDeadline(list, i);
      if (found) return found;
    }
    // `bash -c '<script>'`: the script is a command; without an outer timeout, look inside.
    if (depth < MAX_DEPTH && SHELLS.has(t.v.split('/').pop()) && word(list[i + 1] ?? SEP, '-c')) {
      const script = list[i + 2];
      if (script && script !== SEP && !outerTimeout(list, i)) {
        const found = find(script.v, depth + 1);
        if (found) return found;
      }
    }
  }
  return null;
}

export function decide(input) {
  if (input.tool_name !== 'Bash') return null;
  const loop = find(input.tool_input?.command);
  if (!loop) return null;
  return `A wait loop without a deadline (\`${loop} … sleep\`): if the condition never becomes true, it runs until someone kills the PID, and the app won't archive the session with it alive (IZA-F624: two loops ran 4h28 after the build finished). `
    + `Add a deadline: \`timeout 600 bash -c '${loop} <condition>; do sleep 10; done'\`, a counter (\`for i in $(seq 60); do <condition> && break; sleep 10; done\`) or the Monitor with a deadline. `
    + "To wait on a background task you launched, you don't even need a loop: the app tells you when it finishes.";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('loop-without-deadline', () => {
    const reason = decide(readInput());
    if (reason) respond('deny', reason);
  });
}
