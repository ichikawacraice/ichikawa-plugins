#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): formats ONLY the edited file, and only when the project declares a formatter
// (biome.json(c) or .prettierrc*/prettier.config.*). Uses the local binary in node_modules/.bin, never `npx` (which would download).
// 10 s timeout and silence on any error. Turn it off with ICHIKAWA_FORMAT=0.
// Replaces ECC's Stop hook (stop-format-typecheck, MIT, affaan-m/ECC 2.2.3), which ran the formatter and tsc at the end of every turn.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pathOf, readInput, run } from './common.mjs';

const MAX_TIME_MS = 10_000;
const BIOME = /\.(?:[cm]?[jt]sx?|jsonc?|css)$/;
const PRETTIER = /\.(?:[cm]?[jt]sx?|jsonc?|css|scss|less|html|md|mdx|ya?ml|vue)$/;
const BIOME_CONFIG = /^biome\.jsonc?$/;
const PRETTIER_CONFIG = /^(?:\.prettierrc(?:\..+)?|prettier\.config\..+)$/;

/** Walks up from the file's folder until it finds the config; returns { tool, root } or null. */
function findConfig(file) {
  for (let folder = dirname(file); ; folder = dirname(folder)) {
    let names = [];
    try { names = readdirSync(folder); } catch { /* unreadable folder: keep walking up */ }
    if (names.some((n) => BIOME_CONFIG.test(n))) return { tool: 'biome', root: folder };
    if (names.some((n) => PRETTIER_CONFIG.test(n))) return { tool: 'prettier', root: folder };
    if (dirname(folder) === folder || names.includes('.git')) return null;
  }
}

function findBinary(root, tool) {
  for (let folder = root; ; folder = dirname(folder)) {
    const bin = join(folder, 'node_modules', '.bin', tool);
    if (existsSync(bin)) return bin;
    if (dirname(folder) === folder) return null;
  }
}

/** The command that formats the edited file, or null when there's nothing to do. */
export function plan(input, env = process.env) {
  if (env.ICHIKAWA_FORMAT === '0') return null;
  const file = pathOf(input);
  if (!file || file.includes('/node_modules/') || !existsSync(file)) return null;
  const config = findConfig(file);
  if (!config) return null;
  if (!(config.tool === 'biome' ? BIOME : PRETTIER).test(file)) return null;
  const bin = findBinary(config.root, config.tool);
  if (!bin) return null;
  const target = relative(config.root, file);
  const args = config.tool === 'biome' ? ['format', '--write', target] : ['--write', target];
  return { bin, args, cwd: config.root };
}

export function format(input, env = process.env) {
  const p = plan(input, env);
  if (!p) return false;
  const r = spawnSync(p.bin, p.args, { cwd: p.cwd, timeout: MAX_TIME_MS, stdio: 'ignore' });
  return r.status === 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('format-edited', () => { format(readInput()); });
}
