#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): warns, without blocking, when the edit adds `console.log` to product code
// (.ts .tsx .js .jsx .mjs). Tests, scripts, config, bin and cli stay out: there the console is the output.
// Replaces ECC's Stop hook (check-console-log, MIT, affaan-m/ECC 2.2.3) with a warning at edit time.
import { fileURLToPath } from 'node:url';
import { notify, pathOf, readInput, run, withSlash, writtenText } from './common.mjs';

const CODE = /\.(?:tsx?|jsx?|mjs)$/;
const EXCLUDED = [/\.(?:test|spec)\./, /(?:^|\/)(?:scripts|bin|cli|__tests__)\//, /\.config\./, /(?:^|\/)cli[.-][^/]*$/];
const CONSOLE_LOG = /^(?!\s*(?:\/\/|\*)).*\bconsole\.log\s*\(/gm;

export function decide(input) {
  const p = withSlash(pathOf(input));
  if (!p || !CODE.test(p) || EXCLUDED.some((r) => r.test(p))) return null;
  const n = writtenText(input).reduce((sum, t) => sum + (t.match(CONSOLE_LOG)?.length ?? 0), 0);
  if (!n) return null;
  return `Warning: this edit left ${n} console.log in ${p.split('/').slice(-2).join('/')}. Remove it before the PR, or switch to the project's logger if the log is meant to stay.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('console-log-warning', () => {
    const warning = decide(readInput());
    if (warning) notify(warning);
  });
}
