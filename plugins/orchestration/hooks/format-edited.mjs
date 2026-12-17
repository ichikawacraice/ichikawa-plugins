#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): formats ONLY the edited file, and only when the project declares a formatter
// (biome.json(c) or .prettierrc*/prettier.config.*). Uses the local binary in node_modules/.bin (on Windows, the package's
// JS script run with node), never `npx` (which would download).
// 10 s timeout and silence on any error. Turn it off with ICHIKAWA_FORMAT=0.
// Replaces ECC's Stop hook (stop-format-typecheck, MIT, affaan-m/ECC 2.2.3), which ran the formatter and tsc at the end of every turn.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

// On Windows npm puts a .cmd and an sh script in node_modules/.bin, and Node runs neither without a shell
// (EINVAL/ENOENT). Without opening a shell (the file path comes from the tool): run with node the JS script the
// package's `bin` in package.json points to (the same one the .cmd would call).
const PACKAGE = { biome: '@biomejs/biome', prettier: 'prettier' };

function packageScript(modules, tool) {
  const folder = join(modules, ...PACKAGE[tool].split('/'));
  try {
    const { bin } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    const rel = typeof bin === 'string' ? bin : bin?.[tool];
    return typeof rel === 'string' && existsSync(join(folder, rel)) ? join(folder, rel) : null;
  } catch { return null; }
}

/** `{ bin, prefix }`: the local binary and what goes before the arguments; null without the tool installed in the project. */
function findBinary(root, tool, platform) {
  for (let folder = root; ; folder = dirname(folder)) {
    const modules = join(folder, 'node_modules');
    if (platform === 'win32') {
      const script = packageScript(modules, tool);
      if (script) return { bin: process.execPath, prefix: [script] };
    } else {
      const bin = join(modules, '.bin', tool);
      if (existsSync(bin)) return { bin, prefix: [] };
    }
    if (dirname(folder) === folder) return null;
  }
}

/** The command that formats the edited file, or null when there's nothing to do. */
export function plan(input, env = process.env, platform = process.platform) {
  if (env.ICHIKAWA_FORMAT === '0') return null;
  const file = pathOf(input);
  if (!file || /[\\/]node_modules[\\/]/.test(file) || !existsSync(file)) return null;
  const config = findConfig(file);
  if (!config) return null;
  if (!(config.tool === 'biome' ? BIOME : PRETTIER).test(file)) return null;
  const found = findBinary(config.root, config.tool, platform);
  if (!found) return null;
  const target = relative(config.root, file);
  const args = config.tool === 'biome' ? ['format', '--write', target] : ['--write', target];
  return { bin: found.bin, args: [...found.prefix, ...args], cwd: config.root };
}

export function format(input, env = process.env, platform = process.platform) {
  const p = plan(input, env, platform);
  if (!p) return false;
  const r = spawnSync(p.bin, p.args, { cwd: p.cwd, timeout: MAX_TIME_MS, stdio: 'ignore' });
  return r.status === 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('format-edited', () => { format(readInput()); });
}
