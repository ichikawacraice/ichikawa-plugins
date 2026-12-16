// The kit's machine state: questions, items and away mode, one file per record
// (contract in docs/contratos.md). Nothing here writes inside the project's repository.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const GIT_TIMEOUT_MS = 5_000;
const NUMBER_ATTEMPTS = 50;

export const root = () => process.env.ICHIKAWA_HOME || join(homedir(), '.claude', 'ichikawa');

/** The main repository's folder (the same in every worktree), or `null` outside a repository. */
export function repoRoot(cwd = process.cwd()) {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd, encoding: 'utf8', timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return dirname(common);
  } catch {
    return null;
  }
}

/** The project's name: the main repository's folder, the same in every worktree. */
export function projectName(cwd = process.cwd()) {
  const folder = repoRoot(cwd);
  return basename(folder ?? cwd);
}

// Where each project's repository lives, so the watcher can read its PRs (ICH-F70): `{ "<project>": "<path>" }`.
const foldersFile = () => join(root(), 'folders.json');

/** The recorded folder of the project's repository, or `null`. */
export function repoFolder(project) {
  const p = readJson(foldersFile())?.[project];
  return typeof p === 'string' && p ? p : null;
}

/** Records the project's repository folder only when it changes; returns whether it wrote. */
export function saveFolder(project, folder) {
  if (!project || !folder) return false;
  const all = readJson(foldersFile());
  const base = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  if (base[project] === folder) return false;
  writeJson(foldersFile(), { ...base, [project]: folder });
  return true;
}

export const PREFIX = { questions: 'Q', items: 'F' };

export const folderOf = (collection, project) => join(root(), collection, project);

export function readJson(path) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
}

/** Overwrites without leaving a half-written file: writes alongside and renames. */
export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temp, path);
}

/** The owners `count` didn't find in `app-sessions.json` (`list_sessions` leaves archived ones out): the bar asks for them (ICH-F52). */
export const SOUGHT_FILE = 'sought-sessions.json';

/** Writes the sought sessions only when the list changes (`count` runs every 30 s); returns whether it wrote. */
export function writeSought(sessions, now = new Date()) {
  const path = join(root(), SOUGHT_FILE);
  const current = readJson(path);
  if (Array.isArray(current?.sessions) && current.sessions.join('\n') === sessions.join('\n')) return false;
  writeJson(path, { at: now.toISOString(), sessions });
  return true;
}

export const ARCHIVE_FOLDER = 'archive';
const FINAL_STAGES = ['done', 'stopped', 'dismissed'];
export const isFinalStage = (stage) => FINAL_STAGES.includes(stage);

const archiveOf = (collection, project) => join(folderOf(collection, project), ARCHIVE_FOLDER);
function archivedNames(collection, project) {
  try { return readdirSync(archiveOf(collection, project)); } catch { return []; }
}

export const numberOf = (name, prefix) => {
  const m = new RegExp(`^${prefix}(\\d+)\\.json$`).exec(name);
  return m ? Number(m[1]) : null;
};

const numberingMark = (collection, project) => join(root(), 'numbering', collection, `${project}.json`);

function readNumberingMark(collection, project) {
  const max = readJson(numberingMark(collection, project))?.max;
  return Number.isInteger(max) && max >= 0 ? max : 0;
}

/** The highest number already used: the highest of the folder, `archive/` and the numbering mark (0 with none). */
export function highestNumber(collection, project) {
  const prefix = PREFIX[collection];
  let names = [];
  try { names = readdirSync(folderOf(collection, project)); } catch { /* folder doesn't exist yet */ }
  return [...names, ...archivedNames(collection, project)]
    .reduce((m, n) => Math.max(m, numberOf(n, prefix) ?? 0), readNumberingMark(collection, project));
}

/** Records the highest number used in the mark, so the id doesn't come back after cleanup deletes the files; never goes down. */
export function saveNumbering(collection, project, now = new Date()) {
  const path = numberingMark(collection, project);
  // A mark that exists but can't be read would stop protecting the id: whoever is about to delete stops here, before deleting.
  if (existsSync(path) && !Number.isInteger(readJson(path)?.max)) throw new Error(`unreadable numbering mark: ${path}`);
  const current = readNumberingMark(collection, project);
  const max = Math.max(current, highestNumber(collection, project));
  if (max > current) writeJson(numberingMark(collection, project), { max, at: now.toISOString() });
  return max;
}

/** Every record in the collection, newest to oldest. */
export function list(collection, project) {
  const prefix = PREFIX[collection];
  let names = [];
  try { names = readdirSync(folderOf(collection, project)); } catch { return []; }
  return names
    .map((n) => ({ n, num: numberOf(n, prefix) }))
    .filter((x) => x.num !== null)
    .sort((a, b) => b.num - a.num)
    .map((x) => readJson(join(folderOf(collection, project), x.n)))
    .filter(Boolean);
}

/**
 * Creates the next record. The number comes from scanning the folder and creating with `wx`:
 * if another session created the same number in between, it tries the next one.
 */
export function create(collection, project, data, now = new Date()) {
  const prefix = PREFIX[collection];
  const folder = folderOf(collection, project);
  mkdirSync(folder, { recursive: true });
  const max = highestNumber(collection, project);
  for (let i = 1; i <= NUMBER_ATTEMPTS; i += 1) {
    const id = `${prefix}${max + i}`;
    const record = { id, ...data, createdAt: now.toISOString(), updatedAt: now.toISOString() };
    try {
      writeFileSync(join(folder, `${id}.json`), `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx' });
      return record;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
  throw new Error(`couldn't get a free number in ${folder}`);
}

export function read(collection, project, id) {
  return readJson(join(folderOf(collection, project), `${id.toUpperCase()}.json`));
}

/** Merges the fields into the record and returns the new version; null if the record doesn't exist. */
export function update(collection, project, id, fields, now = new Date()) {
  const current = read(collection, project, id);
  if (!current) return null;
  const next = { ...current, ...fields, id: current.id, updatedAt: now.toISOString() };
  writeJson(join(folderOf(collection, project), `${current.id}.json`), next);
  return next;
}

export function readAway() {
  const a = readJson(join(root(), 'away.json'));
  return a?.on === true ? a : null;
}

const PREFIX_LENGTH = 3;
const VALID_PREFIX = /^[A-Z0-9]{3}$/;
const ID_WITH_PREFIX = /^(?:([A-Za-z0-9]{3})-)?([QFqf]\d+)$/;
const prefixesFile = () => join(root(), 'prefixes.json');

/** The prefixes set by hand (`questions prefix`), per project. */
export function configuredPrefixes() {
  const s = readJson(prefixesFile());
  return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
}

/** The project's prefix: the configured one, or the first 3 letters or digits of the name (`Izanagi` → `IZA`). */
export function prefix(project) {
  const configured = configuredPrefixes()[project];
  if (typeof configured === 'string' && VALID_PREFIX.test(configured)) return configured;
  return String(project).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, PREFIX_LENGTH).padEnd(PREFIX_LENGTH, 'X');
}

/** The id as the operator reads it: `IZA-F3`. The file and the `id` field stay `F3`. */
export const label = (project, id) => (id ? `${prefix(project)}-${String(id).toUpperCase()}` : '');

/** `IZA-F3` → { prefix: 'IZA', id: 'F3' }; `f3` → { prefix: null, id: 'F3' }; anything else → null. */
export function splitId(text) {
  const m = ID_WITH_PREFIX.exec(String(text ?? '').trim());
  return m ? { prefix: m[1]?.toUpperCase() ?? null, id: m[2].toUpperCase() } : null;
}

/** The known projects that answer to this prefix. */
export const projectsWithPrefix = (s, extras = []) => [...new Set([...projects(), ...extras])].filter((p) => prefix(p) === s);

/** Records the project's prefix; refuses an invalid format and a prefix another project already uses. */
export function savePrefix(project, value) {
  const s = String(value ?? '').toUpperCase();
  if (!VALID_PREFIX.test(s)) throw new Error('the prefix is 3 letters or digits (e.g. IZA)');
  const owner = projectsWithPrefix(s).find((p) => p !== project);
  if (owner) throw new Error(`${s} already belongs to ${owner}`);
  writeJson(prefixesFile(), { ...configuredPrefixes(), [project]: s });
  return s;
}

/** The projects that have any question or item. */
export function projects() {
  const names = new Set();
  for (const collection of Object.keys(PREFIX)) {
    try { for (const n of readdirSync(join(root(), collection))) names.add(n); } catch { /* collection still empty */ }
  }
  return [...names].sort();
}

/**
 * Every project's questions and items, read once: `count` runs every 30 s in every session, and rereading the
 * records for each routine went past the watcher's deadline on a loaded machine (ICH-F65: 5,218 reads per round).
 */
export function records() {
  return projects().map((project) => ({ project, questions: list('questions', project), items: list('items', project) }));
}

// The app session (`local_…`) that is each project's orchestrator: an answer given in Inari whose owner session
// was archived or deleted goes there. Written by `questions role orchestrator` and by the role handoff after /clear.
export const APP_SESSION = /^local_[0-9a-f-]{36}$/;
const orchestratorsFile = () => join(root(), 'orchestrators.json');

/** The app id of the session running this process (the app puts it in the environment); `null` outside the app. */
export function currentAppSession(env = process.env) {
  const s = env.CLAUDE_CODE_HOST_SESSION_ID;
  return APP_SESSION.test(s ?? '') ? s : null;
}

/** The project's recorded orchestrator, or `null`. */
export function orchestratorOf(project) {
  const s = readJson(orchestratorsFile())?.[project]?.session;
  return APP_SESSION.test(s ?? '') ? s : null;
}

/** Records the project's orchestrator; an id that isn't from the app isn't recorded. Returns the recorded id or `null`. */
export function saveOrchestrator(project, session, now = new Date()) {
  if (!project || !APP_SESSION.test(session ?? '')) return null;
  const all = readJson(orchestratorsFile());
  const base = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  writeJson(orchestratorsFile(), { ...base, [project]: { session, at: now.toISOString() } });
  return session;
}
