#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit): touching existing lint, formatter or type config asks first.
// The agent tends to loosen the rule to make the error go away; the right thing is to fix the code.
// List absorbed from ECC (config-protection.js, MIT, affaan-m/ECC 2.2.3); here it asks instead of blocking.
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathOf, readInput, respond, run } from './common.mjs';

const EXTENSIONS = '(?:js|cjs|mjs|ts|cts|mts|json|jsonc|yml|yaml|toml)';
const PROTECTED = [
  new RegExp(`^\\.eslintrc(?:\\.${EXTENSIONS})?$`),
  new RegExp(`^eslint\\.config\\.${EXTENSIONS}$`),
  new RegExp(`^\\.prettierrc(?:\\.${EXTENSIONS})?$`),
  new RegExp(`^prettier\\.config\\.${EXTENSIONS}$`),
  /^\.?biome\.jsonc?$/,
  /^\.?ruff\.toml$/,
  /^\.shellcheckrc$/,
  new RegExp(`^\\.stylelintrc(?:\\.${EXTENSIONS})?$`),
  new RegExp(`^stylelint\\.config\\.${EXTENSIONS}$`),
  new RegExp(`^\\.markdownlint(?:\\.${EXTENSIONS})?$`),
  /^\.(?:eslint|prettier|stylelint|markdownlint)ignore$/,
  /^tsconfig(?:\.[\w-]+)?\.json$/,
];

export function decide(input) {
  const p = pathOf(input);
  if (!p || !existsSync(p)) return null;
  const name = basename(p);
  if (!PROTECTED.some((r) => r.test(name))) return null;
  return `${name} is check configuration. Fix the code instead of loosening the rule; approve only if changing the rule is the request.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('protected-config', () => {
    const reason = decide(readInput());
    if (reason) respond('ask', reason);
  });
}
