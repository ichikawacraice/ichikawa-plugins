#!/usr/bin/env node
// PreToolUse (Bash and PowerShell): skipping git hooks asks first. `--no-verify`, commit's `-n` and `-c core.hooksPath=`
// turn off the check the project set up; the agent tends to use them to get the commit through instead of fixing what failed.
// Idea absorbed from ECC (block-no-verify, MIT, affaan-m/ECC 2.2.3); here it asks instead of blocking.
import { fileURLToPath } from 'node:url';
import { isGit, isShell, readInput, respond, run } from './common.mjs';

const MAX_DEPTH = 2;
// `git commit` options that take a value: what comes glued after them in a bundle (`-am`) is the value, not more options.
const COMMIT_WITH_VALUE = new Set(['m', 'F', 'C', 'c', 'S', 'u', 't']);
// git's global options that take the value in the next token.
const GLOBALS_WITH_VALUE = new Set(['-C', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env']);

/**
 * Splits the command into token segments, honoring single and double quotes. In PowerShell the escape is the backtick
 * and the backslash is a plain letter (`C:\repo\.env`); in bash, the backslash escapes.
 */
export function segments(command, { powershell = false } = {}) {
  const escape = powershell ? '`' : '\\';
  const out = [];
  let seg = [];
  let current = '';
  let open = false;
  let quote = null;
  const closeToken = () => { if (open) seg.push(current); current = ''; open = false; };
  const closeSegment = () => { closeToken(); if (seg.length) out.push(seg); seg = []; };
  const s = String(command ?? '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === escape && quote === '"' && i + 1 < s.length) current += s[++i];
      else current += c;
    } else if (c === "'" || c === '"') { quote = c; open = true; }
    else if (c === escape && i + 1 < s.length) { current += s[++i]; open = true; }
    else if (/\s/.test(c) && c !== '\n') closeToken();
    else if (c === '\n' || c === ';' || c === '|' || c === '&') {
      closeSegment();
    } else { current += c; open = true; }
  }
  closeSegment();
  return out;
}

const bundleWithN = (token) => {
  if (!/^-[A-Za-z]+$/.test(token)) return false;
  for (const letter of token.slice(1)) {
    if (letter === 'n') return true;
    if (COMMIT_WITH_VALUE.has(letter)) return false;
  }
  return false;
};

function checkGit(tokens, gitIndex) {
  let hooksPath = false;
  let i = gitIndex + 1;
  for (; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '-c') { if (/^core\.hookspath=/i.test(tokens[i + 1] ?? '')) hooksPath = true; i++; continue; }
    if (/^--config-env=core\.hookspath=/i.test(t)) { hooksPath = true; continue; }
    if (GLOBALS_WITH_VALUE.has(t)) { i++; continue; }
    if (t.startsWith('-')) continue;
    break;
  }
  const sub = tokens[i];
  if (sub !== 'commit' && sub !== 'push') return null;
  if (hooksPath) return '`-c core.hooksPath=` turns off the git hooks';
  for (const t of tokens.slice(i + 1)) {
    if (t === '--no-verify') return `\`git ${sub} --no-verify\` skips the git hooks`;
    if (sub === 'commit' && bundleWithN(t)) return '`git commit -n` skips the git hooks (same as --no-verify)';
  }
  return null;
}

export function find(command, depth = 0, options = {}) {
  for (const tokens of segments(command, options)) {
    for (let i = 0; i < tokens.length; i++) {
      if (isGit(tokens[i])) {
        const found = checkGit(tokens, i);
        if (found) return found;
      }
    }
    if (depth < MAX_DEPTH) {
      for (const t of tokens) {
        if (/\bgit\b/.test(t) && /\s/.test(t)) {
          const found = find(t, depth + 1, options);
          if (found) return found;
        }
      }
    }
  }
  return null;
}

export function decide(input) {
  if (!isShell(input.tool_name)) return null;
  const found = find(input.tool_input?.command, 0, { powershell: input.tool_name === 'PowerShell' });
  return found ? `${found}. The hooks exist to catch the error before CI: fix what failed. Approve only if skipping is the request.` : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('no-no-verify', () => {
    const reason = decide(readInput());
    if (reason) respond('ask', reason);
  });
}
