#!/usr/bin/env node
// Prints the path of the installed Impeccable detect.mjs, for the UI critic to run it.
// Order: `impeccable@*` plugin registered in ~/.claude/plugins/installed_plugins.json (project/local scope whose
// projectPath contains the cwd, then user); a plugin synced from the claude.ai account (~/.claude/plugins/synced); <project root>/.claude/skills/impeccable; ~/.claude/skills/impeccable.
// Exits 1, with the places checked on stderr, when it finds nothing.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';

const DETECTOR = join('skills', 'impeccable', 'scripts', 'detect.mjs');
const cwd = process.cwd();
const H = homedir();

function projectRoot(start) {
  for (let d = start; ; d = dirname(d)) {
    if (existsSync(join(d, '.git'))) return d;
    if (dirname(d) === d) return null;
  }
}

// On win32 the path is case-insensitive: the cwd comes with `C:`, installed_plugins.json may bring `c:`.
const normalize = (c) => (process.platform === 'win32' ? resolve(c).toLowerCase() : resolve(c));

function contains(folder, target) {
  const p = normalize(folder);
  const t = normalize(target);
  return t === p || t.startsWith(p.endsWith(sep) ? p : p + sep);
}

function installed() {
  try {
    const plugins = JSON.parse(readFileSync(join(H, '.claude', 'plugins', 'installed_plugins.json'), 'utf8').replace(/^﻿/, ''))?.plugins ?? {};
    const entries = Object.entries(plugins)
      .filter(([name]) => name.startsWith('impeccable@'))
      .flatMap(([, v]) => (Array.isArray(v) ? v : []))
      .filter((e) => e && typeof e.installPath === 'string');
    const ofProject = entries.filter((e) => e.scope !== 'user' && typeof e.projectPath === 'string' && contains(e.projectPath, cwd));
    return [...ofProject, ...entries.filter((e) => e.scope === 'user')].map((e) => join(e.installPath, DETECTOR));
  } catch {
    return [];
  }
}

// ~/.claude/plugins/synced/<account>/<plugin>: the plugin folder may be named by id, so the detector's presence decides.
function synced() {
  const list = (d) => {
    try {
      return readdirSync(d).sort().map((n) => join(d, n));
    } catch {
      return [];
    }
  };
  return list(join(H, '.claude', 'plugins', 'synced')).flatMap(list).map((p) => join(p, DETECTOR)).filter((f) => existsSync(f));
}

const root = projectRoot(cwd);
const candidates = [
  ...installed(),
  ...synced(),
  ...(root ? [join(root, '.claude', DETECTOR)] : []),
  join(H, '.claude', DETECTOR),
];
const found = candidates.find((c) => existsSync(c));
if (found) {
  process.stdout.write(found + '\n');
} else {
  process.stderr.write(`Impeccable was not found. Places checked:\n${candidates.map((c) => `  - ${c}`).join('\n')}\n`);
  process.exitCode = 1;
}
