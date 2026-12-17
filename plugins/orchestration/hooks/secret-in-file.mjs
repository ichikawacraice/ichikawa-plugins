#!/usr/bin/env node
// PreToolUse (Write|Edit|MultiEdit, Bash and PowerShell): asks before writing a real secret to a file and before
// `git add .env`.
// Only high-confidence patterns (AWS key, GitHub token, private key, JWT...): `password = ...`, `Bearer ...` and URLs
// with credentials stay out, since they make noise in fixtures and docs. `.env.example` is the right place for an example and passes.
// The question names the pattern, never the value. Idea from ECC (governance-capture, MIT, affaan-m/ECC 2.2.3), which only
// logged the finding; here it asks. The expressions come from cross-session-scan.mjs.
import { basename, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isGit, isShell, pathOf, readInput, respond, run, writtenText } from './common.mjs';
import { SECRETS, secretsIn, namesOf } from './cross-session-scan.mjs';
import { segments } from './no-no-verify.mjs';

const WEAK = new Set(['key-value', 'bearer-token', 'url-with-credential']);
const STRONG = new Set(SECRETS.map(([name]) => name).filter((name) => !WEAK.has(name)));
const REAL_ENV = /^\.env(?:\.[\w.-]+)?$/;
const EXAMPLE_ENV = /\.(?:example|sample|template|dist)$/i;

const isRealEnv = (name) => REAL_ENV.test(name) && !EXAMPLE_ENV.test(name);

function writingSecret(input) {
  const p = pathOf(input);
  if (!p || (basename(p).startsWith('.env') && EXAMPLE_ENV.test(basename(p)))) return null;
  const found = writtenText(input).flatMap((t) => secretsIn(t)).filter(({ pattern }) => STRONG.has(pattern));
  return found.length ? `${basename(p)} would receive a secret (${namesOf(found)}). A secret goes in an environment variable or the secret manager, not in a repository file; the example goes in .env.example.` : null;
}

function envAdd(command, options) {
  // The PowerShell path is a Windows one (`C:\repo\.env`): the name comes out by its rules, on any system.
  const nameOf = options.powershell ? win32.basename : basename;
  for (const tokens of segments(command, options)) {
    const g = tokens.findIndex(isGit);
    if (g < 0) continue;
    const i = tokens.indexOf('add', g);
    if (i < 0) continue;
    const env = tokens.slice(i + 1).filter((t) => !t.startsWith('-')).map((t) => nameOf(t)).find(isRealEnv);
    if (env) return `git add of ${env}: a .env file holds secrets and doesn't go in the repository. For an example, use .env.example.`;
  }
  return null;
}

export function decide(input) {
  if (isShell(input.tool_name)) return envAdd(input.tool_input?.command, { powershell: input.tool_name === 'PowerShell' });
  return writingSecret(input);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('secret-in-file', () => {
    const reason = decide(readInput());
    if (reason) respond('ask', reason);
  });
}
