// The log of what each test file reads — step 2 of the `orchestration:lean-tests` skill from the ichikawa-plugins kit.
// Extracted from Izanagi on 2026-11-18 (scripts/o-registro-de-leituras.mjs, ADRs 0556 and 0725), minus what was only theirs.
//
// The three step-2 files go together into the project's `scripts/`:
//   - read-log.mjs                 (this one) the format, the path rules, the subprocess classification and the
//                                  `readLog()` the vitest config calls;
//   - read-log.setup.mjs           the `setupFiles` entry that records, inside each worker;
//   - affected-tests-from-log.mjs  the selector, which crosses the log with the diff.
//
// In the vitest config (the `test` block of `vitest.config.ts`, or of each project):
//
//   import { readLog } from './scripts/read-log.mjs';
//   export default defineConfig({ test: { setupFiles: [...readLog().setupFiles] } });
//
// The format of an entry (`<git-common-dir>/read-log/<sha1 of the test>.json`, outside every worktree):
//
//   { test, commit, paths: {<rel>: <iso>}, folders: {<rel>: <iso>}, always: <iso>|null, blind: <iso>|null }
//
// `paths`: modules the file loaded, files read or copied, paths passed to a subprocess; `folder/**` says everything
// below the folder was read. `folders`: the listings (readdir, glob, git ls-files). `always`: the test launches
// node/shell/a package manager over the repository (what the child reads doesn't pass through here). `blind`: the run
// couldn't see the loaded modules (a vitest version this template doesn't know) — the selector always runs the test.
// Everything relative to the root, in POSIX; each path keeps the date of the last run that saw it, and what no run saw
// within RETENTION_MS drops out.
//
// Node only: no vitest here, so the config and the selector import it without loading the runner.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** How long a path stays valid without any run seeing it again. */
export const RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

/** The name of the log folder inside git's common directory. */
export const LOG_FOLDER = 'read-log';

/** The variables the config sets in the main process and the workers inherit (and the one that turns the log off). */
export const ENV_VARS = Object.freeze({
  off: 'NO_READ_LOG',
  dir: 'READ_LOG_DIR',
  root: 'READ_LOG_ROOT',
  commit: 'READ_LOG_COMMIT',
});

/** The setup each worker loads. */
export const LOG_SETUP = fileURLToPath(new URL('./read-log.setup.mjs', import.meta.url));

const GIT_TIMEOUT_MS = 10_000;

function gitOrNull(args, cwd) {
  try {
    return execFileSync('git', args, {
      cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL',
    }).trim();
  } catch {
    return null;
  }
}

/** `CI` on: any value other than empty, `false` or `0`. */
export const isCI = (env) => typeof env.CI === 'string' && !['', 'false', '0'].includes(env.CI.toLowerCase());

/**
 * The piece of the vitest config that turns the log on: `{ setupFiles: [LOG_SETUP] }`, or `{ setupFiles: [] }`.
 *
 * Off in CI (there's no earlier log to consult there) and with `NO_READ_LOG=1`. The config runs in vitest's main
 * process: that's where the root, the folder and the commit are written to the environment, and the workers inherit
 * them. A variable already set by the caller wins — that's what makes a vitest nested in a test (over a fixture outside
 * the root) inherit the real root and record nothing.
 */
export function readLog(env = process.env, { cwd = process.cwd(), git = gitOrNull } = {}) {
  if (isCI(env) || env[ENV_VARS.off] === '1') return { setupFiles: [] };
  const root = env[ENV_VARS.root] || git(['rev-parse', '--show-toplevel'], cwd);
  const common = env[ENV_VARS.dir] ? null : git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd);
  const dir = env[ENV_VARS.dir] || (common ? join(common, LOG_FOLDER) : null);
  if (!root || !dir) {
    console.error("[read-log] couldn't read git's root and common folder — the log is off for this run");
    return { setupFiles: [] };
  }
  env[ENV_VARS.root] = root;
  env[ENV_VARS.dir] = dir;
  env[ENV_VARS.commit] = env[ENV_VARS.commit] || git(['rev-parse', 'HEAD'], root) || '';
  return { setupFiles: [LOG_SETUP] };
}

/** A repository's log folder (for the selector). */
export function logFolder(cwd = process.cwd(), env = process.env, git = gitOrNull) {
  if (env[ENV_VARS.dir]) return env[ENV_VARS.dir];
  const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd);
  return common ? join(common, LOG_FOLDER) : null;
}

/**
 * The modules the vitest worker loaded, as absolute paths; `null` when this vitest version doesn't show them.
 * Internal API, measured on 2026-11-18: vitest 2 and 3 have `moduleCache` (vite-node); 4 and 5 have
 * `evaluatedModules.fileToModulesMap` (Vite's module runner). By the KEY, not by "evaluated": `vi.resetModules()`
 * clears the evaluation state and leaves the key. An extra module (a `vi.mock` that never loaded the original) only widens.
 */
export function workerModules(workerState) {
  const map = workerState?.moduleCache ?? workerState?.evaluatedModules?.fileToModulesMap;
  if (map === null || map === undefined || typeof map.keys !== 'function') return null;
  const paths = [];
  for (const key of map.keys()) {
    // On Windows the key is `/@fs/C:/…` or `file:///C:/…`: the slash before the drive letter goes.
    const path = String(key).replace(/^file:\/\//, '').replace(/^\/@fs\//, '/').replace(/^\/([A-Za-z]:\/)/, '$1');
    paths.push(path.split(/[?#]/)[0]);
  }
  return paths;
}

/** Commands that, launched over the repository, run its code: the test that uses them always runs. */
export const COMMANDS_THAT_RUN_THE_REPO = Object.freeze([
  'node', 'tsx', 'ts-node', 'bun', 'deno', 'npm', 'pnpm', 'yarn', 'npx', 'vitest', 'tsc', 'make', 'python', 'python3',
  'bash', 'sh', 'zsh',
]);

const SHELLS = new Set(['bash', 'sh', 'zsh']);
/** The shell commands that run the file they get in the shell itself (`source x.sh`). */
const SOURCING = new Set(['source', '.']);
/** The words that only prefix the real command (`env X=1 node …`). */
const PREFIXES = new Set(['env', 'exec', 'command', 'nohup', 'time']);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

/**
 * The git subcommands that enumerate or read the tree. `reads`: the content counts too (`grep`, `diff`);
 * `skips`: the first loose argument isn't a pathspec (the `grep` pattern, unless `-e`/`-f`; the `ls-tree` tree-ish).
 */
const GIT_SCANNERS = Object.freeze({
  'ls-files': { reads: false, skips: null },
  'ls-tree': { reads: false, skips: 'always' },
  grep: { reads: true, skips: 'pattern' },
  diff: { reads: true, skips: null },
});
const GREP_WITH_VALUE = new Set(['-e', '-f']);
const GIT_GLOBAL_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env']);
/** The ones that read the `cwd` even without a script argument (`pnpm test`, `npx tsc`). */
const READ_THE_CWD = new Set(['tsx', 'ts-node', 'bun', 'deno', 'npm', 'pnpm', 'yarn', 'npx', 'vitest', 'tsc', 'make']);
/** Folders that never get in: third-party dependencies and git itself. */
const OUTSIDE_THE_LOG = new Set(['node_modules', '.git']);

const posix = (path) => path.split(sep).join('/');

/**
 * An absolute path, relative to the root and in POSIX; `""` is the root itself. `null` if it's outside every `roots`
 * entry (the raw one and the real one: `/var` → `/private/var` on macOS) or inside `node_modules` / `.git`.
 * Compares in POSIX: on Windows git gives the root with `/` (`C:/repo`) and Node gives the path with `\` (`C:\repo\a.ts`).
 */
export function relativeToRoot(absolute, roots) {
  if (typeof absolute !== 'string' || !isAbsolute(absolute)) return null;
  const asPosix = posix(absolute);
  const clean = asPosix.length > 1 && asPosix.endsWith('/') ? asPosix.slice(0, -1) : asPosix;
  for (const raw of roots) {
    if (!raw) continue;
    const root = posix(raw);
    if (clean === root) return '';
    if (!clean.startsWith(`${root}/`)) continue;
    const rel = clean.slice(root.length + 1);
    if (rel.split('/').some((part) => OUTSIDE_THE_LOG.has(part))) return null;
    return rel;
  }
  return null;
}

/** The absolute path of an `fs`/`child_process` argument: string, `Buffer` or file `URL`; anything else, `null`. */
export function absoluteOf(arg, cwd = process.cwd()) {
  try {
    if (typeof arg === 'string') return arg === '' ? null : resolve(cwd, arg);
    if (arg instanceof Uint8Array) return arg.length === 0 ? null : resolve(cwd, Buffer.from(arg).toString());
    // By shape, not by `instanceof URL`: in the jsdom environment the global `URL` is a different one.
    if (arg !== null && typeof arg === 'object' && typeof arg.href === 'string' && typeof arg.protocol === 'string') {
      return arg.protocol === 'file:' ? fileURLToPath(String(arg.href)) : null;
    }
  } catch {
    /* malformed URL: not a path */
  }
  return null;
}

/** The suffix of a folder read or listed in depth: `src/**` sees any file below it. */
export const RECURSIVE = '/**';

/** The parent folder of a relative path; the root is `.`. */
export const parentOf = (rel) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '.');

/** The `<ancestor>/**` key of `map` that covers this folder (itself or above), or `null`. */
export function deepAncestor(map, folder) {
  if (map === null || typeof map !== 'object') return null;
  for (let current = folder; ; current = parentOf(current)) {
    const mark = `${current}${RECURSIVE}`;
    if (Object.hasOwn(map, mark)) return mark;
    if (current === '.') return null;
  }
}

/** The `folders` key that sees this folder: itself (listed shallow) or an ancestor listed deep; `null` if none. */
export function listsFolder(folders, folder) {
  if (folders === null || typeof folders !== 'object') return null;
  if (Object.hasOwn(folders, folder)) return folder;
  return deepAncestor(folders, folder);
}

/** The `paths` key that says the test read this file: the file, or a folder above read whole; `null` if none. */
export function readsPath(paths, path) {
  if (paths === null || typeof paths !== 'object') return null;
  if (Object.hasOwn(paths, path)) return path;
  return deepAncestor(paths, parentOf(path));
}

/** An entry's file: the sha1 of the test's relative path. */
export const entryFile = (dir, test) => join(dir, `${createHash('sha1').update(test).digest('hex')}.json`);

function withoutStale(map, now, retentionMs) {
  const out = {};
  if (map === null || typeof map !== 'object') return out;
  for (const [path, iso] of Object.entries(map)) {
    const when = typeof iso === 'string' ? Date.parse(iso) : NaN;
    if (Number.isNaN(when) || now - when > retentionMs) continue;
    out[path] = iso;
  }
  return out;
}

function mergeMaps(a, b) {
  const out = { ...a };
  for (const [path, iso] of Object.entries(b)) {
    if (out[path] === undefined || Date.parse(iso) > Date.parse(out[path])) out[path] = iso;
  }
  return out;
}

const recentMark = (iso, now, retentionMs) => (typeof iso === 'string' && now - Date.parse(iso) <= retentionMs ? iso : null);

/**
 * The new entry: the union of the `previous` one (minus what's past the retention) with what this run saw, dated `now`.
 * Union, not replacement: a test that reads different files depending on the environment accumulates all of them.
 * A malformed `previous` is ignored.
 */
export function buildEntry({ test, commit, paths, folders, always, blind = false, previous = null, now = Date.now(), retentionMs = RETENTION_MS }) {
  const prev = previous !== null && typeof previous === 'object' ? previous : {};
  const iso = new Date(now).toISOString();
  const fromNow = (items) => Object.fromEntries([...items].map((item) => [item, iso]));
  return {
    test,
    commit,
    paths: mergeMaps(withoutStale(prev.paths, now, retentionMs), fromNow(paths)),
    folders: mergeMaps(withoutStale(prev.folders, now, retentionMs), fromNow(folders)),
    always: always ? iso : recentMark(prev.always, now, retentionMs),
    blind: blind ? iso : recentMark(prev.blind, now, retentionMs),
  };
}

/** Writes the entry atomically (temporary file + `rename`). Returns the file's path. */
export function writeEntry(dir, entry) {
  mkdirSync(dir, { recursive: true });
  const file = entryFile(dir, entry.test);
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(entry));
    renameSync(temporary, file);
  } catch (e) {
    rmSync(temporary, { force: true });
    throw e;
  }
  return file;
}

/** A test's entry, or `null` (missing or unreadable). */
export function readEntry(dir, test) {
  try {
    const entry = JSON.parse(readFileSync(entryFile(dir, test), 'utf8'));
    return entry !== null && typeof entry === 'object' && entry.test === test ? entry : null;
  } catch {
    return null;
  }
}

/** Every entry in the folder. An unreadable file is skipped: the next run rewrites it. */
export function readEntries(dir) {
  let names;
  try {
    names = readdirSync(dir).filter((name) => name.endsWith('.json'));
  } catch {
    return [];
  }
  const entries = [];
  for (const name of names) {
    try {
      const entry = JSON.parse(readFileSync(join(dir, name), 'utf8'));
      if (entry !== null && typeof entry === 'object' && typeof entry.test === 'string') entries.push(entry);
    } catch {
      /* half-written file */
    }
  }
  return entries;
}

/** The program's name: `/usr/bin/node` and `node.exe` become `node`. */
export const programOf = (command) => basename(String(command)).replace(/\.(exe|cmd)$/i, '');

/** An `exec` string as words, honoring single and double quotes. */
export function commandWords(text) {
  const words = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (let m = re.exec(String(text)); m !== null; m = re.exec(String(text))) words.push(m[1] ?? m[2] ?? m[3]);
  return words;
}

/**
 * A shell text as commands: `cd x && pnpm test` → `[["cd","x"],["pnpm","test"]]`. Honors quotes and backslash;
 * `;`, `&&`, `||`, `|`, `&`, parentheses, `$(`, backtick and newline split. It isn't a shell: what this split doesn't
 * understand stays covered by the word-by-word reading of the whole text.
 */
export function shellCommands(text) {
  const s = String(text);
  const commands = [];
  let current = [];
  let word = null;
  const closeWord = () => {
    if (word !== null) current.push(word);
    word = null;
  };
  const closeCommand = () => {
    closeWord();
    if (current.length > 0) commands.push(current);
    current = [];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'") {
      const end = s.indexOf(c, i + 1);
      const upTo = end < 0 ? s.length : end;
      word = (word ?? '') + s.slice(i + 1, upTo);
      i = upTo;
    } else if (c === '"') {
      word = word ?? '';
      for (i++; i < s.length && s[i] !== '"'; i++) {
        if (s[i] === '\\' && i + 1 < s.length && '"\\$`'.includes(s[i + 1])) i++;
        word += s[i];
      }
    } else if (c === '\\' && i + 1 < s.length) {
      word = (word ?? '') + s[++i];
    } else if (c === '$' && s[i + 1] === '(') {
      closeCommand();
      i++;
    } else if (';&|()`\n'.includes(c)) {
      closeCommand();
    } else if (/\s/.test(c)) {
      closeWord();
    } else {
      word = (word ?? '') + c;
    }
  }
  closeCommand();
  return commands;
}

function withoutPrefix(words) {
  let i = 0;
  for (;;) {
    if (i < words.length && ASSIGNMENT.test(words[i])) i++;
    else if (i < words.length && PREFIXES.has(words[i])) {
      i++;
      while (i < words.length && words[i].startsWith('-')) i++;
    } else break;
  }
  return words.slice(i);
}

function gitOptions(texts, base) {
  let i = 0;
  while (i < texts.length && texts[i].startsWith('-')) {
    const t = texts[i];
    const equals = t.startsWith('--') ? t.indexOf('=') : -1;
    const key = equals > 0 ? t.slice(0, equals) : t;
    const separate = equals < 0 && GIT_GLOBAL_WITH_VALUE.has(key);
    const value = equals > 0 ? t.slice(equals + 1) : separate ? texts[i + 1] : undefined;
    if ((key === '-C' || key === '--work-tree') && value !== undefined) base = absoluteOf(value, base) ?? base;
    i += separate ? 2 : 1;
  }
  return { base, start: i };
}

function textIndex(texts) {
  for (let i = 0; i < texts.length && texts[i].startsWith('-') && !texts[i].startsWith('--'); i++) {
    if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(texts[i])) return i + 1;
  }
  return 0;
}

/**
 * What a subprocess says about the repository: `{ reads, folders, always }`.
 *
 * - `reads`: each argument that resolves (against the `cwd`) to a path that EXISTS inside the root
 *   (`--config=x.mjs` counts by what comes after the `=`). A folder given to any program counts whole (`folder/**`).
 * - `folders`: what `git ls-files` / `ls-tree` / `grep` / `diff` scans, in depth; a glob pattern or a missing pathspec
 *   counts the whole `cwd`. `grep` and `diff` also read what they scan.
 * - `always`: the program runs repository code (node, shell, package manager) over an argument or a `cwd` inside the
 *   root. A program that is itself a repository file (shebang) is read and always runs.
 * - Shell with `-c`: the text is split into commands, each classified as its own subprocess (without `FOO=1`, `env`,
 *   `exec`; `cd` changes the `cwd` of the following ones; `source`/`.` runs the file as shell).
 *
 * `exists` and `isDir` are injected: the setup passes the original `statSync`; the test, a double.
 */
export function classifySubprocess({ program, args, cwd = null }, environment) {
  const { roots, exists, isDir = () => false, workerCwd = process.cwd() } = environment;
  const name = programOf(program);
  let base = cwd === null ? workerCwd : (absoluteOf(cwd, workerCwd) ?? workerCwd);
  const texts = args.map((arg) => (typeof arg === 'string' ? arg : String(arg)));
  let start = 0;
  if (name === 'git') ({ base, start } = gitOptions(texts, base));
  const sub = name === 'git' ? texts[start] : undefined;
  const listOnly = name === 'git' && Object.hasOwn(GIT_SCANNERS, sub ?? '') && GIT_SCANNERS[sub].reads === false;
  const reads = new Set();
  const folders = new Set();
  let always = false;

  const readPath = (candidate, { deep }) => {
    if (candidate === '' || candidate.startsWith('-')) return;
    const abs = absoluteOf(candidate, base);
    if (abs === null) return;
    const rel = relativeToRoot(abs, roots);
    if (rel === null || !exists(abs)) return;
    if (rel !== '') reads.add(rel);
    if (deep && isDir(abs)) {
      const mark = `${rel === '' ? '.' : rel}${RECURSIVE}`;
      folders.add(mark);
      if (!listOnly) reads.add(mark);
    }
  };
  const readArgument = (text, options) => {
    const equals = text.indexOf('=');
    readPath(text, options);
    if (text.startsWith('-') && equals > 0) readPath(text.slice(equals + 1), options);
  };
  const add = (other) => {
    for (const rel of other.reads) reads.add(rel);
    for (const rel of other.folders) folders.add(rel);
    if (other.always) always = true;
  };

  if (String(program).includes('/') || String(program).includes(sep)) {
    const abs = absoluteOf(String(program), base);
    const rel = abs === null ? null : relativeToRoot(abs, roots);
    if (rel !== null && rel !== '' && exists(abs)) {
      reads.add(rel);
      always = true;
    }
  }

  const iText = SHELLS.has(name) ? textIndex(texts) : 0;
  if (iText > 0 && iText < texts.length) {
    const text = texts[iText];
    texts.forEach((t, i) => i !== iText && readArgument(t, { deep: true }));
    for (const word of commandWords(text)) readPath(word, { deep: false });
    let textBase = base;
    let textCwd = cwd === null ? null : base;
    for (const command of shellCommands(text)) {
      const [prog, ...rest] = withoutPrefix(command);
      if (prog === undefined) continue;
      if (prog === 'cd') {
        const target = rest.find((p) => !p.startsWith('-'));
        if (target !== undefined) textBase = absoluteOf(target, textBase) ?? textBase;
        textCwd = textBase;
        continue;
      }
      const child = { program: SOURCING.has(prog) ? 'sh' : prog, args: rest, cwd: textCwd };
      add(classifySubprocess(child, { ...environment, workerCwd: textBase }));
    }
    // The shell itself runs the repository: the split into commands only adds (it doesn't understand `if …; then node x; fi`).
    if (reads.size > 0 || (cwd !== null && relativeToRoot(base, roots) !== null)) always = true;
    return { reads: [...reads].sort(), folders: [...folders].sort(), always };
  }

  for (const text of texts.slice(start)) readArgument(text, { deep: true });
  if (name === 'git') {
    const scan = gitScan(sub, texts.slice(start + 1), { base, roots, exists, isDir });
    for (const rel of scan.files) reads.add(rel);
    for (const mark of scan.marks) {
      folders.add(mark);
      if (GIT_SCANNERS[sub].reads) reads.add(mark);
    }
  }
  const cwdInRoot = relativeToRoot(base, roots) !== null;
  const runsTheRepo = COMMANDS_THAT_RUN_THE_REPO.includes(name);
  const cwdCounts = cwd !== null || READ_THE_CWD.has(name);
  if (runsTheRepo && (reads.size > 0 || (cwdCounts && cwdInRoot))) always = true;
  return { reads: [...reads].sort(), folders: [...folders].sort(), always };
}

function gitScan(sub, rest, { base, roots, exists, isDir }) {
  const rule = Object.hasOwn(GIT_SCANNERS, sub ?? '') ? GIT_SCANNERS[sub] : undefined;
  const marks = new Set();
  const files = new Set();
  if (rule === undefined) return { marks, files };
  const separator = rest.indexOf('--');
  let pathspec = [];
  if (separator >= 0) {
    pathspec = rest.slice(separator + 1);
  } else {
    let patternByOption = false;
    for (let j = 0; j < rest.length; j++) {
      const t = rest[j];
      if (sub === 'grep' && GREP_WITH_VALUE.has(t)) {
        patternByOption = true;
        j++;
      } else if (t.startsWith('-')) {
        if (sub === 'grep' && /^-[ef]/.test(t)) patternByOption = true;
      } else pathspec.push(t);
    }
    if (rule.skips === 'always' || (rule.skips === 'pattern' && !patternByOption)) pathspec = pathspec.slice(1);
  }
  const mark = (abs) => {
    const rel = abs === null ? null : relativeToRoot(abs, roots);
    if (rel !== null) marks.add(`${rel === '' ? '.' : rel}${RECURSIVE}`);
  };
  const top = roots.find((r) => r && (posix(base) === posix(r) || posix(base).startsWith(`${posix(r)}/`))) ?? null;
  if (pathspec.length === 0) mark(base);
  for (const spec of pathspec) {
    let target = spec;
    let against = base;
    if (spec.startsWith(':')) {
      const magic = /^:(?:\(([^)]*)\)|([/!^]*))/.exec(spec);
      const long = magic[1] !== undefined ? magic[1].split(',').map((p) => p.trim()) : [];
      const short = magic[2] ?? '';
      if (long.includes('top') || short.includes('/')) against = top;
      if (against === null) continue;
      if (long.includes('exclude') || short.includes('!') || short.includes('^') || long.some((p) => p.startsWith('glob') || p === 'icase')) {
        mark(against);
        continue;
      }
      target = spec.slice(magic[0].length);
      if (target === '') {
        mark(against);
        continue;
      }
    }
    const abs = absoluteOf(target, against);
    if (abs !== null && exists(abs)) {
      if (isDir(abs)) mark(abs);
      else if (target !== spec) {
        const rel = relativeToRoot(abs, roots);
        if (rel !== null && rel !== '') files.add(rel);
      }
      continue;
    }
    mark(against); // a glob pattern, or a path that doesn't exist: it may match anything below
  }
  return { marks: [...marks].sort(), files: [...files].sort() };
}
