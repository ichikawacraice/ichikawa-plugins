#!/usr/bin/env node
// The tests affected by the diff, by the read log — step 2 of the `orchestration:lean-tests` skill from the
// ichikawa-plugins kit. Extracted from Izanagi on 2026-11-18 (scripts/os-testes-afetados.mjs, ADRs 0556 and 0725).
//
// Copy it together with read-log.mjs and read-log.setup.mjs into `scripts/` (and, for the expensive-file cut, step 3's
// slowest.mjs); put `"test:affected": "node scripts/affected-tests-from-log.mjs"` in package.json and declare the
// command in the CLAUDE.md.
//
// A test file gets in, in this order, with the reason stated:
//   - `in-diff`      it's in the diff;
//   - `no-log`       it's new, or never ran on this machine;
//   - `reads:<path>` it loaded or read a path in the diff (or a `folder/**` above it);
//   - `lists:<dir>`  it listed the nearest existing folder of an added or deleted file;
//   - `subprocess`   it launches node/shell over the repository and the diff matches its `// child-reads: <glob>` — or
//                    it didn't declare one, and then it gets in on every PR, named;
//   - `blind-log`    the run that wrote it didn't see the modules (unknown vitest version).
// When it doesn't know, it runs more: a diff that touches the runner itself (package.json, lockfile, tsconfig, vitest
// config, these scripts) or an empty log runs the whole suite. An empty diff and an empty selection say so, not a mute green.
//
// Cuts that send to the release gate (what's cut doesn't vanish; the release runs everything):
//   - `expensive`: median ≥ EXPENSIVE_FROM_MS in step 3's `.timings/` and imports nothing in the diff directly. With no
//                  measurement, it isn't expensive.
//   - `barrel`:    the diff path is in a BARRELS folder and the test lives outside the owner package (the contract stays
//                  with the typecheck). Empty by default: turn it on only after measuring.
//   - `child`:     it declared what the child reads and the diff doesn't touch that.
//
// Usage: node scripts/affected-tests-from-log.mjs [--base <ref>] [--list-only]
//   VITEST_COMMAND  the vitest command (default: "npx vitest"; in a pnpm monorepo, "pnpm vitest")
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readsPath, readEntries, listsFolder, parentOf, logFolder } from './read-log.mjs';

/** What changes the runner itself: the log stops holding and everything runs. */
export const CHANGES_VITEST = [
  /(^|\/)package\.json$/,
  /(^|\/)(pnpm-lock\.yaml|pnpm-workspace\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?)$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)vitest\.[^/]*\.[cm]?[jt]s$/,
  /(^|\/)vite\.config\.[cm]?[jt]s$/,
  /(^|\/)vitest\.workspace\.[^/]+$/,
  /(^|\/)\.env(\.[^/]*)?$/,
  /(^|\/)\.(nvmrc|node-version|npmrc|tool-versions)$/,
  // The three step-2 scripts. Copied them to a folder other than `scripts/`? Adjust here.
  /(^|\/)scripts\/(read-log(\.setup)?|affected-tests-from-log)\.mjs$/,
];

/** A test file: the pattern vitest collects by default. Adjust to the project's `include`. */
export const isTestFile = (path) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);

/**
 * What matches `isTestFile` but vitest doesn't collect (the project's `exclude`): Playwright spec, fixture.
 * Without this, such a file never gets a log entry and gets in as `no-log` on every PR. E.g.: `/^e2e\//`.
 */
export const EXCLUDE = [/(^|\/)(node_modules|dist)\//];

/**
 * The PR's test files: the ones matching the pattern (outside EXCLUDE), plus the ones that have a log entry and still
 * exist — vitest collected them, so they're tests even if they escape the pattern. The deleted ones drop out.
 */
export function testUniverse({ files, entries, deleted = new Set() }) {
  const exists = new Set(files);
  const fromPattern = files.filter((c) => isTestFile(c) && !EXCLUDE.some((r) => r.test(c)));
  const fromLog = entries.map((e) => e.test).filter((t) => exists.has(t));
  return [...new Set([...fromPattern, ...fromLog])].filter((c) => !deleted.has(c)).sort();
}

/** The expensive file (measured at Izanagi; measure yours): it only gets in if it's in the diff or imports what changed directly. */
export const EXPENSIVE_FROM_MS = 60_000;

/** Above this worker cost, the selector says who made the selection expensive. */
export const SELECTION_CEILING_MS = 10 * 60_000;

/** A file with no measurement counts this much in the selection's cost. */
export const UNMEASURED_COST_MS = 1_000;

/**
 * Barrels: `{ folder, owner }`. A diff path in `folder` only selects tests inside `owner`; whoever reads from outside
 * (through the `index.ts`) is left for the release. E.g.: `{ folder: 'packages/shared/src/', owner: 'packages/shared/' }`.
 */
export const BARRELS = [];

/** The project's import aliases (`{ '@/': 'src/' }`), so the expensive cut knows what "importing directly" is. */
export const ALIASES = {};

/* ---------- glob ---------- */

/** A glob (`**`, `*`, `?`, `{a,b}`) as a RegExp, matching the whole path in POSIX. */
export function globToRegex(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      i++;
      if (glob[i + 1] === '/') {
        i++;
        re += '(?:.*/)?';
      } else re += '.*';
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = glob.indexOf('}', i);
      if (end < 0) re += '\\{';
      else {
        let level = 0;
        let close = i;
        for (; close < glob.length; close++) {
          if (glob[close] === '{') level++;
          else if (glob[close] === '}' && --level === 0) break;
        }
        const alternatives = splitOutsideBraces(glob.slice(i + 1, close));
        re += `(?:${alternatives.map((a) => globToRegex(a).source.slice(1, -1)).join('|')})`;
        i = close;
      }
    } else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export const matchesGlob = (path, glob) => globToRegex(glob).test(path);

/* ---------- the diff ---------- */

/** `git diff --name-status -z` as `[{ status, path }]`; `T` (type change) counts as `M`. */
export function parseDiff(text) {
  const parts = text.split('\0');
  const items = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    if (parts[i] === '') continue;
    items.push({ status: parts[i][0] === 'T' ? 'M' : parts[i][0], path: parts[i + 1] });
  }
  return items;
}

/** The diff with the untracked files, which get in as added. */
export function joinUntracked(diff, untracked) {
  const seen = new Set(diff.map((d) => d.path));
  return [...diff, ...untracked.filter((c) => c !== '' && !seen.has(c)).map((path) => ({ status: 'A', path }))]
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The nearest existing folder of a file (a new folder didn't exist in the base: the one above counts). */
export function nearestExistingFolder(path, exists) {
  for (let folder = parentOf(path); ; folder = parentOf(folder)) {
    if (folder === '.' || exists(folder)) return folder;
  }
}

/* ---------- the selection ---------- */

/** Splits on commas outside braces: `a/**, {b,c}/*.md` → `['a/**', ' {b,c}/*.md']`. */
export function splitOutsideBraces(text) {
  const parts = [];
  let level = 0;
  let current = '';
  for (const c of text) {
    if (c === '{') level++;
    else if (c === '}') level = Math.max(0, level - 1);
    if (c === ',' && level === 0) {
      parts.push(current);
      current = '';
    } else current += c;
  }
  parts.push(current);
  return parts;
}

/** What the test's CHILD reads, declared in the file: `// child-reads: <glob>, <glob>`. `null` = no declaration. */
export function childReads(text) {
  if (typeof text !== 'string') return null;
  const globs = [...text.matchAll(/^[ \t]*(?:\/\/|\*)[ \t]*child-reads:[ \t]*(.+)$/gm)]
    .flatMap((m) => splitOutsideBraces(m[1]).map((g) => g.trim()).filter((g) => g !== ''));
  return globs.length > 0 ? globs : null;
}

/**
 * The paths the test imports DIRECTLY (relative or through an alias in `aliases`), with the extension candidates.
 * `uncertain`: there's an alias import `aliases` doesn't know — then the expensive cut doesn't apply (it doesn't know, it runs).
 */
export function importsDirectly(test, text, aliases = ALIASES) {
  const direct = new Set();
  let uncertain = false;
  if (typeof text !== 'string') return { direct, uncertain: true };
  const folder = posix.dirname(test);
  for (const m of text.matchAll(/(?:from|import|mock|importActual)\s*\(?\s*["']([^"']+)["']/g)) {
    const specifier = m[1];
    let target = null;
    if (specifier.startsWith('./') || specifier.startsWith('../')) target = posix.join(folder, specifier);
    else {
      const alias = Object.keys(aliases).find((a) => specifier.startsWith(a));
      if (alias !== undefined) target = posix.join(aliases[alias], specifier.slice(alias.length));
      else if (/^[@~#]\//.test(specifier)) uncertain = true;
    }
    if (target === null) continue;
    const noJs = target.replace(/\.[cm]?js$/, '');
    for (const c of [target, noJs, ...['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx'].map((e) => noJs + e), `${noJs}/index.ts`]) direct.add(c);
  }
  return { direct, uncertain };
}

// `always` and `blind` already leave the entry when they pass the retention, and only on write (when the test runs again).
// The selector doesn't age them again by the current clock: otherwise a postponed test (which doesn't run) would lose
// the mark after RETENTION_MS and silently drop out of the selection.
const marked = (iso) => typeof iso === 'string';

const readsFromOutsideTheBarrel = (test, path, barrels) =>
  barrels.some((b) => path.startsWith(b.folder) && !test.startsWith(b.owner));

/**
 * The reason a test file gets in (`{ reason }`, with `undeclared` when it's a subprocess without `child-reads`),
 * the reason it's left for the release (`{ postponed: { reason, why } }`) or `null`.
 */
export function reasonForTest(test, { entry, inDiff, diffPaths, searched, costMs, text, barrels = BARRELS, aliases = ALIASES, now = Date.now() }) {
  if (inDiff.has(test)) return { reason: 'in-diff' };
  if (entry === undefined) return { reason: 'no-log' };
  const blind = marked(entry.blind);
  const expensive = typeof costMs === 'number' && costMs >= EXPENSIVE_FROM_MS;
  const imp = expensive ? importsDirectly(test, text, aliases) : null;
  const expensiveAndNotImporting = (path) => expensive && !imp.uncertain && !imp.direct.has(path);
  let postponed = null;
  const postpone = (reason, why) => void (postponed ??= { reason, why });
  for (const path of diffPaths) {
    const key = readsPath(entry.paths, path);
    if (key === null) continue;
    if (expensiveAndNotImporting(path)) postpone(`reads:${key}`, 'expensive');
    else if (readsFromOutsideTheBarrel(test, path, barrels)) postpone(`reads:${key}`, 'barrel');
    else return { reason: `reads:${key}` };
  }
  for (const folder of searched) {
    const key = listsFolder(entry.folders, folder);
    if (key === null) continue;
    if (expensive && !imp.uncertain) postpone(`lists:${key}`, 'expensive');
    else return { reason: `lists:${key}` };
  }
  if (blind) return { reason: 'blind-log' };
  if (marked(entry.always)) {
    const globs = childReads(text);
    if (globs === null) return expensive ? (postpone('subprocess', 'expensive'), { postponed }) : { reason: 'subprocess', undeclared: true };
    if (diffPaths.some((c) => globs.some((g) => matchesGlob(c, g)))) return { reason: 'subprocess' };
    postpone('subprocess', 'child');
  }
  return postponed === null ? null : { postponed };
}

/**
 * The selection: `{ files: [{file, reason}], postponed, undeclared, unread }`.
 * `diff`: `[{status, path}]`; `universe`: the test files (without the deleted ones); `entries`: the log;
 * `folderExists(folder)`: it existed in the base; `cost`: `Map file → ms`; `textOf(file)`: the test's text.
 */
export function select({ diff, universe, entries, folderExists, cost = new Map(), textOf = () => null, barrels = BARRELS, aliases = ALIASES, now = Date.now() }) {
  const diffPaths = [...new Set(diff.map((d) => d.path))].sort();
  const inDiff = new Set(diff.filter((d) => d.status !== 'D').map((d) => d.path));
  const searched = [...new Set(diff.filter((d) => d.status === 'A' || d.status === 'D')
    .map((d) => nearestExistingFolder(d.path, folderExists)))].sort();
  const byTest = new Map(entries.map((e) => [e.test, e]));
  const files = [];
  const postponed = [];
  const undeclared = [];
  for (const file of [...universe].sort()) {
    const entry = byTest.get(file);
    const costMs = cost.get(file);
    // The text is only read for those who need it: the expensive one (imports directly?) and the subprocess one (declared?).
    const needsText = (typeof costMs === 'number' && costMs >= EXPENSIVE_FROM_MS) || typeof entry?.always === 'string';
    const r = reasonForTest(file, {
      entry, inDiff, diffPaths, searched, costMs, text: needsText ? textOf(file) : null, barrels, aliases, now,
    });
    if (r === null) continue;
    if (r.postponed) postponed.push({ file, ...r.postponed });
    else {
      files.push({ file, reason: r.reason });
      if (r.undeclared) undeclared.push(file);
    }
  }
  const unread = diffPaths.filter((c) => {
    if (isTestFile(c) || entries.some((e) => readsPath(e.paths, c) !== null)) return false;
    const folder = nearestExistingFolder(c, folderExists);
    return !entries.some((e) => listsFolder(e.folders, folder) !== null);
  });
  return { files, postponed, undeclared, unread };
}

/** The cost summed by reason, from largest to smallest: `[{ reason, files, costMs }]`. */
export function selectionTriggers(files, cost) {
  const byReason = new Map();
  for (const { file, reason } of files) {
    const g = byReason.get(reason) ?? { reason, files: 0, costMs: 0 };
    g.files += 1;
    g.costMs += cost.get(file) ?? UNMEASURED_COST_MS;
    byReason.set(reason, g);
  }
  return [...byReason.values()].sort((a, b) => b.costMs - a.costMs || a.reason.localeCompare(b.reason));
}

/** The `child-reads` declarations whose glob matches no tracked file: `[{ file, glob }]`. */
export function deadGlobs(texts, tracked) {
  const dead = [];
  for (const [file, text] of texts) {
    for (const glob of childReads(text) ?? []) {
      const re = globToRegex(glob);
      if (!tracked.some((c) => re.test(c))) dead.push({ file, glob });
    }
  }
  return dead;
}

/* ---------- the edge: git, disk, vitest ---------- */

const GIT_TIMEOUT_MS = 30_000;

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 256 * 1024 * 1024,
  });
}

const refExists = (ref) => {
  try {
    git(['rev-parse', '--verify', '--quiet', ref]);
    return true;
  } catch {
    return false;
  }
};

/** The trunk: `--base`, else origin/develop, origin/main, origin/master, origin/HEAD. With none, `null`. */
export const diffBase = (requested, exists = refExists) => requested || (['origin/develop', 'origin/main', 'origin/master', 'origin/HEAD'].find(exists) ?? null);

/** Each file's cost by the median in step 3's `.timings/`; empty if slowest.mjs or the runs aren't there. */
async function costFromTimings(root, folder = '.timings', runs = 10) {
  try {
    const { slowest, reportTimes } = await import('./slowest.mjs');
    const names = readdirSync(join(root, folder)).filter((a) => a.endsWith('.json')).sort().reverse().slice(0, runs);
    const read = names.map((a) => reportTimes(JSON.parse(readFileSync(join(root, folder, a), 'utf8')), root));
    return new Map(slowest(read).map((x) => [x.file, x.median]));
  } catch {
    return new Map();
  }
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

const say = (text) => process.stderr.write(`[affected] ${text}\n`);
const minutes = (ms) => `${Math.floor(ms / 60_000)}m${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')}s`;
const WHYS = {
  expensive: `cost ${EXPENSIVE_FROM_MS / 1000} s or more and don't import the diff directly`,
  barrel: "only read the diff through another package's barrel",
  child: "have a declared child that doesn't read the diff",
};

function parseArgs(argv) {
  const r = { base: null, listOnly: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base') {
      r.base = argv[++i];
      if (!r.base) throw new Error('--base needs a git ref');
    } else if (argv[i] === '--list-only') r.listOnly = true;
    else throw new Error(`unknown argument: ${argv[i]} — use --base <ref> and --list-only`);
  }
  return r;
}

function run(files, listOnly, report) {
  if (listOnly) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }
  const [command, ...before] = (process.env.VITEST_COMMAND || 'npx vitest').split(' ');
  // In the selection, `--passWithNoTests`: a chosen file that vitest's `exclude` drops doesn't turn into a false red.
  const args = files === null ? [...before, 'run'] : [...before, 'run', '--passWithNoTests', ...files];
  const r = spawnSync(...withoutShell(command, args), { stdio: 'inherit' });
  if (r.error) say(`couldn't run \`${command}\` (${r.error.message}) — check VITEST_COMMAND`);
  return r.status ?? 1;
}

async function main() {
  const { base: requested, listOnly } = parseArgs(process.argv.slice(2));
  const root = git(['rev-parse', '--show-toplevel']).trim();
  process.chdir(root);
  const base = diffBase(requested);
  // Without a trunk no diff is worth anything: comparing with HEAD would say "nothing changed" about what was committed.
  if (base === null) throw new Error("couldn't find the trunk (origin/develop, origin/main, origin/master): pass --base <ref>");
  const mergeBase = git(['merge-base', 'HEAD', base]).trim();
  const diff = joinUntracked(
    parseDiff(git(['diff', '--name-status', '--no-renames', '-z', mergeBase])),
    git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0'),
  );
  if (diff.length === 0) {
    say(`nothing changed against ${base} — nothing to run`);
    return listOnly ? run([], true, { base, mode: 'none' }) : 0;
  }
  const paths = diff.map((d) => d.path);
  const runner = paths.filter((c) => CHANGES_VITEST.some((r) => r.test(c)));
  if (runner.length > 0) {
    say(`the diff touches the runner itself (${runner.slice(0, 3).join(', ')}${runner.length > 3 ? ', …' : ''}) — the log doesn't hold: running the whole suite`);
    return run(null, listOnly, { base, mode: 'all', reason: 'changes-the-runner', paths: runner });
  }
  const dir = logFolder(root);
  const entries = dir ? readEntries(dir) : [];
  if (entries.length === 0) {
    say(`no test has a log entry on this machine (${dir}) — running the whole suite, which writes the log`);
    return run(null, listOnly, { base, mode: 'all', reason: 'no-log' });
  }
  const deleted = new Set(diff.filter((d) => d.status === 'D').map((d) => d.path));
  const tracked = git(['ls-files', '-z']).split('\0').filter(Boolean);
  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
  const universe = testUniverse({ files: [...tracked, ...untracked], entries, deleted });
  const baseFolders = diff.some((d) => d.status === 'A' || d.status === 'D')
    ? new Set(git(['ls-tree', '-d', '-r', '--name-only', '-z', mergeBase]).split('\0').filter(Boolean))
    : null;
  const cost = await costFromTimings(root);
  const texts = new Map();
  const textOf = (file) => {
    if (!texts.has(file)) {
      try {
        texts.set(file, readFileSync(file, 'utf8'));
      } catch {
        texts.set(file, null);
      }
    }
    return texts.get(file);
  };
  const sel = select({ diff, universe, entries, folderExists: baseFolders ? (p) => baseFolders.has(p) : () => true, cost, textOf });

  say(`against ${base}: ${diff.length} path(s) in the diff, ${sel.files.length} of ${universe.length} test files`);
  for (const { file, reason } of sel.files.slice(0, 8)) say(`  ${file} (${reason})`);
  if (sel.files.length > 8) say(`  … and ${sel.files.length - 8} more`);
  if (sel.unread.length > 0) say(`no test reads or lists: ${sel.unread.slice(0, 8).join(', ')}${sel.unread.length > 8 ? ', …' : ''}`);
  for (const [why, phrase] of Object.entries(WHYS)) {
    const theirs = sel.postponed.filter((a) => a.why === why);
    if (theirs.length > 0) say(`left for the release gate: ${theirs.length} file(s) that ${phrase} (e.g. ${theirs[0].file})`);
  }
  if (sel.undeclared.length > 0) {
    say(`${sel.undeclared.length} file(s) run on EVERY PR because they launch a subprocess without \`// child-reads: <glob>\`: ${sel.undeclared.slice(0, 4).join(', ')}${sel.undeclared.length > 4 ? ', …' : ''}`);
  }
  for (const { file, glob } of deadGlobs([...texts].filter(([, t]) => t !== null), tracked)) {
    say(`dead glob: \`child-reads: ${glob}\` in ${file} matches no file — the test never gets in through the child`);
  }
  const triggers = selectionTriggers(sel.files, cost);
  const total = triggers.reduce((s, g) => s + g.costMs, 0);
  if (total > SELECTION_CEILING_MS) {
    say(`the selection is over the ceiling: ~${minutes(total)} of worker time (ceiling ${minutes(SELECTION_CEILING_MS)}). What made it expensive:`);
    for (const g of triggers.slice(0, 5)) say(`  ~${minutes(g.costMs)} in ${g.files} file(s) — ${g.reason}`);
  }
  const report = { base, mergeBase, mode: 'log', log: { dir, entries: entries.length }, diff, ...sel };
  if (sel.files.length === 0) {
    say('the selection came out empty: no test reads, lists or loads what the diff touches — nothing to run');
    return listOnly ? run([], true, report) : 0;
  }
  return run(sel.files.map((a) => a.file), listOnly, report);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main();
  } catch (err) {
    process.stderr.write(`affected-tests-from-log: ${err.message}\n`);
    process.exitCode = 2;
  }
}
