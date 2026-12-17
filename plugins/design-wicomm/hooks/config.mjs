/**
 * **The `design-wicomm` plugin configuration of a project, read from disk.**
 *
 * The contract is a single file: `design/design-system.json` at the project root (system version, density, front
 * folder, installed components). The old name, `design/wicomm.json`, still counts in a project that already has it:
 * with both, the old one sits under the new one, key by key.
 *
 * Precedence of each key: `design/design-system.json` > `design/wicomm.json` > plugin option > default.
 *
 * This is also where "this is a screen" lives (`projectScreens`, `isScreenCode`): the reminder and the loose-value
 * warning use the same ruler.
 *
 * The JSON keys of the project file (`pasta`, `visual`, `densidade`, ...) and the plugin option keys
 * (`pasta_do_front`, `largura`) are persisted in user projects and settings, so they keep their names.
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const PLUGIN = "design-wicomm";
export const PROJECT_FILE = join("design", "design-system.json");
export const LEGACY_FILE = join("design", "wicomm.json");

/** The plugin options (`userConfig` in plugin.json); the test checks that both lists agree. */
export const PLUGIN_OPTIONS = ["pasta_do_front", "largura"];

/** The extensions that the pattern derived from `pasta` counts as screens. */
const SCREEN_EXTENSIONS = ["tsx", "jsx", "vue", "svelte", "css", "scss", "html"];

/** Exclusions of the pattern derived from `pasta`: a test is not a screen. */
const TEST_EXCLUDES = ["*.test.*", "*.spec.*", "__tests__/**"];

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const stringList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.length > 0) : []);

/**
 * The configuration file of this project: the new name if it exists; otherwise the old one, if it exists; otherwise
 * the new one (to be created).
 */
export function projectFile(root) {
  if (existsSync(join(root, PROJECT_FILE))) return join(root, PROJECT_FILE);
  if (existsSync(join(root, LEGACY_FILE))) return join(root, LEGACY_FILE);
  return join(root, PROJECT_FILE);
}

/** JSON of a settings file, or `null` if it is missing or unreadable (never throws: a read error means "no option"). */
export function readSettings(path) {
  try {
    if (!existsSync(path)) return null;
    const parsed = JSON.parse(readFileSync(path, "utf-8").replace(/^\uFEFF/, ""));
    return isObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** JSON of a project file: `{}` when missing; unreadable is an error (a broken config does not stay silent). */
export function readProjectJson(path) {
  if (!existsSync(path)) return {};
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, "utf-8").replace(/^\uFEFF/, ""));
  } catch (e) {
    throw new Error(`${path} unreadable: ${e.message}`);
  }
  return isObject(parsed) ? parsed : {};
}

/** The account configuration folder: `CLAUDE_CONFIG_DIR` when the env sets it, else `<home>/.claude`. */
export const configDir = (home = homedir(), env = process.env) => (env?.CLAUDE_CONFIG_DIR ? env.CLAUDE_CONFIG_DIR : join(home, ".claude"));

/** The options saved for `design-wicomm@*` in `pluginConfigs` of the account settings (`{}` when nothing is saved). */
export function pluginOptions(home = homedir(), env = process.env) {
  const configs = readSettings(join(configDir(home, env), "settings.json"))?.pluginConfigs;
  if (!isObject(configs)) return {};
  const key = Object.keys(configs).find((id) => id.split("@")[0] === PLUGIN && id.includes("@"));
  const options = key ? configs[key]?.options : null;
  return isObject(options) ? options : {};
}

/** Boolean of a value: `false`/"false" turns it off; missing or anything else keeps the default. */
export function optionBoolean(value, fallback = true) {
  if (value === false || /^(false|0|no|off)$/i.test(String(value ?? ""))) return false;
  if (value === true || /^(true|1|yes|on)$/i.test(String(value ?? ""))) return true;
  return fallback;
}

/**
 * The value of a plugin option: the `CLAUDE_PLUGIN_OPTION_<KEY>` variable the app exports to the hook; without it,
 * what the app saved in `pluginConfigs`; with neither, `undefined` (the reader's default applies).
 */
export function option(key, { home = homedir(), env = process.env } = {}) {
  const fromEnv = env[`CLAUDE_PLUGIN_OPTION_${key.toUpperCase()}`];
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  return pluginOptions(home, env)[key];
}

/**
 * The project configuration, with the precedence between the two file names already applied. `hasFile` says whether
 * the project joined the system. An unreadable file is an error.
 */
export function projectConfig(root) {
  const legacy = readProjectJson(join(root, LEGACY_FILE));
  const current = readProjectJson(join(root, PROJECT_FILE));
  return { ...legacy, ...current, hasFile: existsSync(projectFile(root)) };
}

/**
 * `bloqueio` of the project (Q13): `true` makes `loose-value` deny instead of warn and lets `critique-gate` hold the turn
 * once for the critic. Off by default; same file precedence as every project key. An unreadable file is an error.
 */
export const isBlocking = (root, project = projectConfig(root)) => optionBoolean(project?.bloqueio, false);

/**
 * The globs of what is a screen in this project: `visual` from the file; without it, derived from the front folder
 * (`pasta`, else the `pasta_do_front` option): screens by extension, without tests. `null` when the project does not say
 * where the front is. `environment`: `{ home, env }`, replaceable in tests.
 */
export function projectScreens(root, environment = {}) {
  const ctx = { home: environment.home ?? homedir(), env: environment.env ?? process.env };
  const project = projectConfig(root);
  const visual = stringList(project.visual);
  if (visual.length > 0) return { visual, project };
  const fromProject = typeof project.pasta === "string" ? project.pasta : "";
  const fromOption = typeof option("pasta_do_front", ctx) === "string" ? option("pasta_do_front", ctx) : "";
  if (!fromProject && !fromOption) return null;
  const folder = (fromProject || fromOption).replace(/^(?:\.\/)+(?=.)/, "").replace(/\/+$/, "") || ".";
  const derived = folder === "."
    ? [...SCREEN_EXTENSIONS.map((e) => `**/*.${e}`), ...TEST_EXCLUDES.map((g) => `!**/${g}`)]
    : [...SCREEN_EXTENSIONS.map((e) => `${folder}/**/*.${e}`), ...TEST_EXCLUDES.map((g) => `!${folder}/**/${g}`)];
  return { visual: derived, project };
}

/** Glob (`**`, `*`, `?`) to RegExp over a `/` path. */
export function globToRegex(glob) {
  let r = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          r += "(?:.*/)?";
        } else r += ".*";
      } else r += "[^/]*";
    } else if (c === "?") r += "[^/]";
    else r += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${r}$`);
}

/**
 * Screen code according to the globs. Matches at any point of the path (a suffix after a `/`), so it also catches the
 * absolute path of another worktree.
 */
export function isScreenCode(path, globs) {
  if (typeof path !== "string" || path.length === 0) return false;
  const parts = path.split("\\").join("/").split("/");
  const included = globs.filter((g) => !g.startsWith("!")).map(globToRegex);
  const excluded = globs.filter((g) => g.startsWith("!")).map((g) => globToRegex(g.slice(1)));
  for (let i = 0; i < parts.length; i++) {
    const suffix = parts.slice(i).join("/");
    if (included.some((r) => r.test(suffix)) && !excluded.some((r) => r.test(suffix))) return true;
  }
  return false;
}
