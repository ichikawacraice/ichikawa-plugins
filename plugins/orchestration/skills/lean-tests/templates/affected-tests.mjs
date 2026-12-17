#!/usr/bin/env node
// The tests affected by the diff — step 1 of the `orchestration:lean-tests` skill from the ichikawa-plugins kit.
// Copy it to `scripts/affected-tests.mjs`, put `"test:affected": "node scripts/affected-tests.mjs"` in package.json and
// declare the command (and the blind spot below) in the project's CLAUDE.md.
//
// What it does: takes the diff from the merge-base with the trunk to the worktree (uncommitted and untracked included)
// and runs `vitest related`, which follows the import graph (aliases included). When it doesn't know, it runs more: a
// diff that touches what changes vitest itself (package.json, lockfile, tsconfig, vitest config, this script) or that
// deletes code runs the whole suite. It always says what it chose and why; an empty diff says "nothing changed".
//
// Blind spot (say it in the CLAUDE.md): the import graph doesn't see reads by path (readFileSync, readdir, glob) nor
// subprocesses. A test that reads a doc, fixture or folder by path doesn't wake up when the read file changes. When that
// lets a red slip through to the release gate, move up to step 2 (the read log).
//
// Usage: node scripts/affected-tests.mjs [--base <ref>] [--list-only]
//   VITEST_COMMAND  the vitest command (default: "npx vitest"; in a pnpm monorepo, "pnpm vitest")
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** What changes the test runner itself: touched, the graph selection doesn't hold and everything runs. */
export const CHANGES_VITEST = [
  /(^|\/)package\.json$/,
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)vitest\.[^/]*\.[cm]?[jt]s$/,
  /(^|\/)vite\.config\.[cm]?[jt]s$/,
  /(^|\/)scripts\/affected-tests\.mjs$/,
];
const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', timeout: 30_000 }).trim();
}

/** The trunk: `--base`, else origin/develop, origin/main, origin/master, origin/HEAD. With none, `null`. */
export function diffBase(requested, exists = (ref) => { try { git(['rev-parse', '--verify', '--quiet', ref]); return true; } catch { return false; } }) {
  if (requested) return requested;
  return ['origin/develop', 'origin/main', 'origin/master', 'origin/HEAD'].find(exists) ?? null;
}

/** `{ changed, deleted }` from the merge-base with the base to the worktree, with the untracked files. */
export function worktreeDiff(base, run = git) {
  const since = run(['merge-base', base, 'HEAD']);
  const lines = run(['diff', '--name-status', '--no-renames', since]).split('\n').filter(Boolean);
  const untracked = run(['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean);
  const changed = new Set(untracked);
  const deleted = new Set();
  for (const line of lines) {
    const [status, path] = line.split('\t');
    (status === 'D' ? deleted : changed).add(path);
  }
  return { changed: [...changed].sort(), deleted: [...deleted].sort() };
}

/**
 * The plan: `{ mode: 'none' | 'all' | 'related', reason, files, warnings }`.
 * `warnings` lists what the import graph doesn't reach (files that aren't code), so the reader knows the blind spot.
 */
export function plan({ changed, deleted }, { changesVitest = CHANGES_VITEST } = {}) {
  const all = [...changed, ...deleted];
  if (!all.length) return { mode: 'none', reason: 'nothing changed against the trunk', files: [], warnings: [] };
  const config = all.find((c) => changesVitest.some((r) => r.test(c)));
  if (config) return { mode: 'all', reason: `${config} changes vitest itself`, files: [], warnings: [] };
  const deletedCode = deleted.find((c) => CODE.test(c) && !TEST.test(c));
  if (deletedCode) return { mode: 'all', reason: `${deletedCode} was deleted and the import graph doesn't say who used it`, files: [], warnings: [] };
  const warnings = changed.filter((c) => !CODE.test(c));
  const files = changed.filter((c) => CODE.test(c));
  if (!files.length) return { mode: 'none', reason: 'the diff has no code; the import graph has nowhere to start', files, warnings };
  return { mode: 'related', reason: `${files.length} code file(s) in the diff`, files, warnings };
}

/**
 * `[command, args]` as `spawnSync` runs it without a shell. On Windows `npx` is an `npx.cmd`, which Node doesn't run without a shell
 * (ENOENT/EINVAL): the npm `npx-cli.js` that sits next to node goes, with node itself. The rest stays as it came.
 */
export function withoutShell(command, args, { platform = process.platform, node = process.execPath, exists = existsSync } = {}) {
  if (platform !== 'win32' || command !== 'npx') return [command, args];
  const npx = join(dirname(node), 'node_modules', 'npm', 'bin', 'npx-cli.js');
  return exists(npx) ? [node, [npx, ...args]] : [command, args];
}

function parseArgs(argv) {
  const r = { base: null, listOnly: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base') r.base = argv[++i];
    else if (argv[i] === '--list-only') r.listOnly = true;
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  return r;
}

function main() {
  const { base: requested, listOnly } = parseArgs(process.argv.slice(2));
  const base = diffBase(requested);
  // Without a trunk no diff is worth anything: comparing with HEAD would say "nothing changed" about what was committed.
  if (base === null) throw new Error("couldn't find the trunk (origin/develop, origin/main, origin/master): pass --base <ref>");
  const p = plan(worktreeDiff(base));
  process.stderr.write(`affected tests against ${base}: ${p.mode} — ${p.reason}\n`);
  if (p.warnings.length) {
    process.stderr.write(`the import graph doesn't see who reads: ${p.warnings.slice(0, 5).join(', ')}${p.warnings.length > 5 ? ` and ${p.warnings.length - 5} more` : ''}\n`);
  }
  if (listOnly) { process.stdout.write(`${JSON.stringify(p, null, 2)}\n`); return 0; }
  if (p.mode === 'none') return 0;
  const [command, ...before] = (process.env.VITEST_COMMAND || 'npx vitest').split(' ');
  const args = p.mode === 'all'
    ? [...before, 'run']
    : [...before, 'related', '--run', '--passWithNoTests', ...p.files.filter((c) => existsSync(c))];
  const r = spawnSync(...withoutShell(command, args), { stdio: 'inherit' });
  if (r.error) process.stderr.write(`affected-tests: couldn't run \`${command}\` (${r.error.message}) — check VITEST_COMMAND\n`);
  return r.status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (err) {
    process.stderr.write(`affected-tests: ${err.message}\n`);
    process.exitCode = 2;
  }
}
