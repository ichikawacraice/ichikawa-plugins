// The read-log setup: what this test file loaded, read, listed and launched.
// Step 2 of the `orchestration:lean-tests` skill (ichikawa-plugins kit); extracted from Izanagi on 2026-11-18.
// What turns it on is `readLog()` (read-log.mjs), in the vitest config. Don't import it directly.
//
// How: wraps `fs`, `fs/promises` and `child_process` once per process (guarded by `Symbol.for`: with
// `isolate: false` the setup runs again for each file, and a wrapper over a wrapper would count double) and calls
// `syncBuiltinESMExports()` — without it, `import { readFileSync } from 'node:fs'` doesn't see the wrapper. The modules
// come from the vitest worker state (`workerModules`); a version that doesn't show them writes the entry as `blind`.
//
// Resets HERE, when the setup runs — before the test file is imported —, never in `beforeAll`: what the test reads at
// the top of the module and during collection (`it.each(listReadFromDisk)`) happens before any `beforeAll`. Writes in
// `afterAll`.
//
// Never fails the test: every log failure becomes a warning on stderr, and the wrapper passes the call through intact.
// A test file outside the root (vitest nested over a temporary fixture) records nothing.
import childProcess from 'node:child_process';
import fs, { realpathSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { afterAll } from 'vitest';
import {
  RECURSIVE, ENV_VARS, absoluteOf, classifySubprocess, writeEntry, readEntry, workerModules, buildEntry,
  relativeToRoot,
} from './read-log.mjs';

/** Straight to stderr: vitest captures the test's console and sometimes drops it. */
const warn = (text) => process.stderr.write(`${text}\n`);

// The real `Date`, kept before any test: a `vi.setSystemTime` not restored by `afterAll` would write the entry with a
// fake date, and the mark would be born expired.
const RealDate = Date;

const KEY = Symbol.for('kit.read-log.state');
const THIS_SETUP = fileURLToPath(import.meta.url);
// Via `fileURLToPath` of `import.meta.url` and text, never `new URL(...)`: in jsdom the global `URL` is a different one.
const THE_FORMAT = THIS_SETUP.replace(/read-log\.setup\.mjs$/, 'read-log.mjs');

const givenRoot = process.env[ENV_VARS.root];
const dir = process.env[ENV_VARS.dir];

if (givenRoot && dir) {
  try {
    prepare(givenRoot, dir);
  } catch (e) {
    warn(`[read-log] couldn't prepare the log (${e?.message ?? e}) — the test is unchanged`);
  }
}

function prepare(givenRoot, dir) {
  let state = globalThis[KEY];
  if (state === undefined) {
    const roots = [givenRoot];
    try {
      const real = realpathSync(givenRoot);
      if (real !== givenRoot) roots.push(real);
    } catch {
      /* only the raw one stays */
    }
    state = globalThis[KEY] = { roots, reads: new Set(), folders: new Set(), always: false };
    install(state);
  }
  state.reads.clear();
  state.folders.clear();
  state.always = false;

  // No parameter: in vitest 4 and 5 an `afterAll((suite) => …)` is read as a fixture and brings the test file down.
  // The file comes from the worker state (`filepath`, in every measured version: 2 to 5).
  afterAll(() => {
    const filepath = globalThis.__vitest_worker__?.filepath;
    try {
      record(state, filepath, dir);
    } catch (e) {
      warn(`[read-log] couldn't write the entry for ${filepath} (${e?.message ?? e}) — the test is unchanged`);
    }
  });
}

let warnedBlind = false;

function record(state, filepath, dir) {
  if (typeof filepath !== 'string') return;
  const test = relativeToRoot(filepath, state.roots);
  if (test === null || test === '') return;
  const paths = new Set(state.reads);
  const modules = workerModules(globalThis.__vitest_worker__);
  if (modules === null && !warnedBlind) {
    warnedBlind = true;
    warn("[read-log] this vitest version doesn't show the loaded modules — the entries come out \"blind\" and the selector always runs those tests; adjust `workerModules`");
  }
  for (const absolute of modules ?? []) {
    if (absolute === THIS_SETUP || absolute === THE_FORMAT) continue;
    const rel = relativeToRoot(absolute, state.roots);
    if (rel !== null && rel !== '') paths.add(rel);
  }
  paths.delete(test); // the test itself already gets in by being in the diff
  writeEntry(dir, buildEntry({
    test,
    commit: process.env[ENV_VARS.commit] ?? '',
    paths,
    folders: state.folders,
    always: state.always,
    blind: modules === null,
    previous: readEntry(dir, test),
    now: RealDate.now(),
  }));
}

/** Replaces `target[name]` with a function that records and passes through, keeping properties and `promisify.custom`. */
function wrap(target, name, recordCall) {
  const original = target[name];
  if (typeof original !== 'function') return;
  const wrapper = function (...args) {
    try {
      recordCall(args);
    } catch {
      /* the log never brings the call down */
    }
    return Reflect.apply(original, this, args);
  };
  for (const key of Reflect.ownKeys(original)) {
    if (key === 'length' || key === 'name' || key === 'prototype' || key === promisify.custom) continue;
    const descriptor = Object.getOwnPropertyDescriptor(original, key);
    if (descriptor !== undefined) Object.defineProperty(wrapper, key, descriptor);
  }
  Object.defineProperty(wrapper, 'name', { value: original.name, configurable: true });
  const custom = original[promisify.custom];
  if (typeof custom === 'function') {
    Object.defineProperty(wrapper, promisify.custom, {
      configurable: true,
      writable: true,
      value: function (...args) {
        try {
          recordCall(args);
        } catch {
          /* same */
        }
        return Reflect.apply(custom, this, args);
      },
    });
  }
  target[name] = wrapper;
}

function install(state) {
  // The ORIGINAL `statSync`, captured before the wrapper: the log doesn't read itself.
  const originalStat = fs.statSync;
  const inside = (absolute) => relativeToRoot(absolute, state.roots);
  const readPath = (arg) => {
    const abs = absoluteOf(arg);
    if (abs === null) return;
    const rel = inside(abs);
    if (rel !== null && rel !== '') state.reads.add(rel);
  };
  const listFolder = (arg, deep = false) => {
    const abs = absoluteOf(arg);
    if (abs === null) return;
    const rel = inside(abs);
    if (rel !== null) state.folders.add(`${rel === '' ? '.' : rel}${deep ? RECURSIVE : ''}`);
  };
  const isOptions = (a) => a !== null && typeof a === 'object' && !Array.isArray(a) && typeof a.href !== 'string' && !(a instanceof Uint8Array);
  const fromFirst = (fn) => (args) => fn(args[0]);
  const fromListing = (args) => listFolder(args[0], args.find(isOptions)?.recursive === true);
  const fromOptionsCwd = (args) => listFolder(args.find(isOptions)?.cwd ?? process.cwd(), true);
  const exists = (absolute) => {
    try {
      return originalStat(absolute, { throwIfNoEntry: false }) !== undefined;
    } catch {
      return false;
    }
  };
  const isDir = (absolute) => {
    try {
      return originalStat(absolute, { throwIfNoEntry: false })?.isDirectory() === true;
    } catch {
      return false;
    }
  };
  /** The SOURCE of a copy is read: a file counts as itself; a folder counts as `folder/**` (content and listing). */
  const fromCopySource = (args) => {
    const abs = absoluteOf(args[0]);
    if (abs === null) return;
    const rel = inside(abs);
    if (rel === null) return;
    if (!isDir(abs)) {
      if (rel !== '') state.reads.add(rel);
      return;
    }
    const mark = `${rel === '' ? '.' : rel}${RECURSIVE}`;
    state.reads.add(mark);
    state.folders.add(mark);
  };

  // `access`/`open`/`stat` count as reads: whoever asks whether it exists depends on the file.
  // `realpath` stays out: Vite's resolver calls it on every import, and the module already gets in through the worker.
  const readers = [
    'readFileSync', 'readFile', 'createReadStream', 'existsSync', 'statSync', 'lstatSync', 'stat', 'lstat', 'exists',
    'accessSync', 'access', 'openSync', 'open',
  ];
  for (const name of readers) wrap(fs, name, fromFirst(readPath));
  for (const name of ['readdirSync', 'readdir', 'opendir', 'opendirSync']) wrap(fs, name, fromListing);
  for (const name of ['glob', 'globSync']) wrap(fs, name, fromOptionsCwd);
  for (const name of ['copyFileSync', 'copyFile', 'cpSync', 'cp']) wrap(fs, name, fromCopySource);
  for (const name of ['readFile', 'stat', 'lstat', 'access', 'open']) wrap(fs.promises, name, fromFirst(readPath));
  for (const name of ['readdir', 'opendir']) wrap(fs.promises, name, fromListing);
  for (const name of ['copyFile', 'cp']) wrap(fs.promises, name, fromCopySource);
  wrap(fs.promises, 'glob', fromOptionsCwd);

  const recordChild = (program, args, options) => {
    const cwd = options?.cwd === undefined || options?.cwd === null ? null : options.cwd;
    const r = classifySubprocess({ program, args, cwd }, { roots: state.roots, exists, isDir });
    for (const rel of r.reads) state.reads.add(rel);
    for (const rel of r.folders) state.folders.add(rel);
    if (r.always) state.always = true;
  };
  /** `spawn(cmd, args?, options?)`; with `shell`, the line goes to a shell. */
  const withArguments = (args) => {
    const [program, second, third] = args;
    const list = Array.isArray(second) ? second : [];
    const options = Array.isArray(second) ? third : second;
    if (options?.shell) return recordChild('sh', ['-c', [program, ...list].map(String).join(' ')], options);
    return recordChild(program, list, options);
  };
  /** `exec(cmd, options?)`: the whole string goes to a shell. */
  const asText = (args) => {
    const options = args[1] !== null && typeof args[1] === 'object' ? args[1] : undefined;
    recordChild('sh', ['-c', String(args[0])], options);
  };
  /** `fork(module, args?, options?)`: `node` over the module. */
  const asFork = (args) => {
    const [module, second, third] = args;
    if (Array.isArray(second)) return recordChild('node', [module, ...second], third);
    return recordChild('node', [module], second);
  };
  for (const name of ['spawn', 'spawnSync', 'execFile', 'execFileSync']) wrap(childProcess, name, withArguments);
  for (const name of ['exec', 'execSync']) wrap(childProcess, name, asText);
  wrap(childProcess, 'fork', asFork);

  syncBuiltinESMExports();
}
