#!/usr/bin/env node
/**
 * **The base in the project: copied with the version stamped, and updated by three-way merge.**
 *
 *   node project-base.mjs stamp  <root> [--density instrumento|site] [--folder <front>]
 *   node project-base.mjs update <root> [--resolved]
 *
 * `stamp` (bootstrap, skill `new-project`): copies `DESIGN.md`, `ANATOMY.md` and `CONVENTIONS.md` from the plugin base
 * into the project's `design/`, keeps the untouched copy in `design/.base/` (the ancestor of the next merge) and writes
 * or completes `design/design-system.json` with `versao`, `densidade`, `pasta` and the hash of each file. It never
 * overwrites a document the project already has: it stays, and the plugin base becomes its ancestor (`status` shows it
 * as "edited in project", and the next `update` merges from there).
 *
 * `update` (skill `update-system`): for each file, `git merge-file` between the project copy (with what the project
 * added), the ancestor (`design/.base/`) and the new plugin base. Without a conflict, it writes and raises the version;
 * with a conflict, it writes the file with the markers, lists the conflicts and does NOT raise the version (exit 1).
 * Once the markers are resolved by hand (including keeping the project side), `update --resolved` accepts the project
 * file as merged, swaps the ancestor for the new base and raises the version — without it the same passage would
 * conflict forever.
 *
 * A project stamped before the English names keeps `ANATOMIA.md` and `CONVENCOES.md`: they are read and updated under
 * those names (`docPath`), and never duplicated.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { projectFile } from "../hooks/config.mjs";
import { rejectUnknownFlags } from "./lib/cli.mjs";

export const PLUGIN_BASE = join(dirname(fileURLToPath(import.meta.url)), "..", "base");
export const FILES = ["DESIGN.md", "ANATOMY.md", "CONVENTIONS.md"];
/** The names the base documents had before the English rename; a project that has them keeps them. */
export const LEGACY_NAMES = { "ANATOMY.md": "ANATOMIA.md", "CONVENTIONS.md": "CONVENCOES.md" };
// The values are persisted in the project file (`densidade`), so they keep their names.
export const DENSITIES = ["instrumento", "site"];

/** The path of a base document inside `dir`: the current name; the legacy one when only it exists. */
export function docPath(dir, file) {
  const current = join(dir, file);
  if (existsSync(current)) return current;
  const legacy = LEGACY_NAMES[file] ? join(dir, LEGACY_NAMES[file]) : null;
  return legacy && existsSync(legacy) ? legacy : current;
}

export const hash = (text) => createHash("sha256").update(text).digest("hex");

/** The version in the frontmatter of a base document (`versao: 1.2.3`, or `version: 1.2.3`). */
export function versionOf(text) {
  return String(text).match(/^---\n[\s\S]*?^(?:versao|version):\s*([\w.-]+)\s*$/m)?.[1] ?? null;
}

/** The version of the plugin base; the three files must agree (the base changes the version in all three). */
export function baseVersion(base = PLUGIN_BASE) {
  const versions = new Set(FILES.map((f) => versionOf(readFileSync(join(base, f), "utf-8"))));
  if (versions.size !== 1 || versions.has(null)) throw new Error(`the plugin base has different or missing versions: ${[...versions].join(", ")}`);
  return [...versions][0];
}

const readConfig = (root) => {
  const c = projectFile(root);
  if (!existsSync(c)) return {};
  try {
    return JSON.parse(readFileSync(c, "utf-8"));
  } catch (e) {
    throw new Error(`${c} unreadable: ${e.message}`);
  }
};
const writeConfig = (root, config) => writeFileSync(projectFile(root), JSON.stringify(config, null, 2) + "\n");

/** Copies the base into `design/` and stamps the version. Returns `{ version, copied, kept }`. */
export function stamp(root, { density, folder } = {}, base = PLUGIN_BASE) {
  if (density !== undefined && !DENSITIES.includes(density)) throw new Error(`density must be ${DENSITIES.join(" or ")}, got ${density}`);
  const version = baseVersion(base);
  mkdirSync(join(root, "design", ".base"), { recursive: true });
  const config = readConfig(root);
  const copied = [];
  const kept = [];
  const hashes = { ...(config.base ?? {}) };
  for (const f of FILES) {
    const target = docPath(join(root, "design"), f);
    const ancestor = docPath(join(root, "design", ".base"), f);
    if (existsSync(target)) {
      if (!existsSync(ancestor)) {
        copyFileSync(join(base, f), ancestor);
        hashes[f] = hash(readFileSync(join(base, f), "utf-8"));
      }
      kept.push(f);
      continue;
    }
    copyFileSync(join(base, f), target);
    copyFileSync(join(base, f), join(root, "design", ".base", f));
    hashes[f] = hash(readFileSync(join(base, f), "utf-8"));
    copied.push(f);
  }
  // What the project already had wins over the default; what the command line says wins over the project.
  const next = { versao: version, densidade: "instrumento", ...config, base: hashes };
  if (density !== undefined) next.densidade = density;
  if (folder !== undefined) next.pasta = folder;
  writeConfig(root, next);
  return { version: next.versao, copied, kept };
}

const hasMarker = (path) => existsSync(path) && /^(<{7}|>{7}) /m.test(readFileSync(path, "utf-8"));
const ancestorHashes = (root) => Object.fromEntries(FILES.map((f) => [f, hash(readFileSync(docPath(join(root, "design", ".base"), f), "utf-8"))]));

/**
 * Three-way merge of the new base into the project. Returns `{ from, to, clean, conflicts, same }`.
 * With a conflict, it writes `atualizacaoPendente: { para, arquivos }` in design/design-system.json; `resolved: true`
 * only closes that pending update, and only if it is for the base the plugin has now (otherwise the newer version rule
 * would be silently lost).
 */
export function update(root, base = PLUGIN_BASE, mergeFile = gitMergeFile, { resolved = false } = {}) {
  const config = readConfig(root);
  const to = baseVersion(base);
  const result = { from: config.versao ?? null, to, clean: [], conflicts: [], same: [] };
  const pending = config.atualizacaoPendente;
  if (resolved) {
    if (!pending || !Array.isArray(pending.arquivos)) throw new Error("there is no pending update: --resolved only closes the conflict of a previous update");
    if (pending.para !== to) throw new Error(`the pending update was for ${pending.para}, and the plugin base is now ${to}: run update again (without --resolved) over the already resolved files`);
    // A pending update written before the English names lists ANATOMIA.md/CONVENCOES.md: read the plugin base under the current name.
    const files = pending.arquivos.map((f) => Object.keys(LEGACY_NAMES).find((k) => LEGACY_NAMES[k] === f) ?? f);
    const withMarker = files.filter((f) => hasMarker(docPath(join(root, "design"), f)));
    if (withMarker.length) throw new Error(`there are still conflict markers in ${withMarker.join(", ")}`);
    for (const f of files) {
      writeFileSync(docPath(join(root, "design", ".base"), f), readFileSync(join(base, f), "utf-8"));
      result.clean.push(f);
    }
    const { atualizacaoPendente, ...rest } = config;
    writeConfig(root, { ...rest, versao: to, base: ancestorHashes(root) });
    return result;
  }
  const withMarker = FILES.filter((f) => hasMarker(docPath(join(root, "design"), f)));
  if (withMarker.length) throw new Error(`there are still conflict markers in ${withMarker.join(", ")}: resolve them and run with --resolved`);
  for (const f of FILES) {
    const projectCopy = docPath(join(root, "design"), f);
    const ancestor = docPath(join(root, "design", ".base"), f);
    const incoming = readFileSync(join(base, f), "utf-8");
    if (!existsSync(projectCopy) || !existsSync(ancestor)) throw new Error(`${f}: the project copy or the ancestor in design/.base/ is missing — run stamp first`);
    if (readFileSync(ancestor, "utf-8") === incoming) {
      result.same.push(f);
      continue;
    }
    const { text, conflicts } = mergeFile(projectCopy, ancestor, join(base, f));
    writeFileSync(projectCopy, text);
    if (conflicts > 0) {
      result.conflicts.push({ file: f, conflicts });
    } else {
      writeFileSync(ancestor, incoming);
      result.clean.push(f);
    }
  }
  const { atualizacaoPendente, ...rest } = config;
  if (result.conflicts.length === 0) writeConfig(root, { ...rest, versao: to, base: ancestorHashes(root) });
  else writeConfig(root, { ...rest, atualizacaoPendente: { para: to, arquivos: result.conflicts.map((c) => c.file) } });
  return result;
}

/** `git merge-file -p`: the merged text and the number of conflicts (the exit status). */
export function gitMergeFile(current, ancestor, incoming) {
  try {
    const text = execFileSync("git", ["merge-file", "-p", "-L", "project", "-L", "previous base", "-L", "new base", current, ancestor, incoming], { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
    return { text, conflicts: 0 };
  } catch (e) {
    // 1..127 = number of conflicts; above that (git's -1 becomes 255) is an error, and nothing is written.
    if (typeof e?.status === "number" && e.status > 0 && e.status < 128 && typeof e.stdout === "string") return { text: e.stdout, conflicts: e.status };
    throw e;
  }
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const [command, root, ...rest] = process.argv.slice(2);
  const flag = (name) => (rest.indexOf(name) >= 0 ? rest[rest.indexOf(name) + 1] : undefined);
  try {
    rejectUnknownFlags(rest, ["--density", "--folder", "--resolved"]);
    if (!root || !existsSync(root)) throw new Error("usage: node project-base.mjs stamp|update <root> [--density instrumento|site] [--folder <front>] [--resolved]");
    if (command === "stamp") {
      const folder = flag("--folder")?.replace(/^(?:\.\/)+(?=.)/, "").replace(/\/+$/, "");
      const r = stamp(root, { density: flag("--density"), folder: folder === "" ? "." : folder });
      console.log(`base ${r.version} stamped in design/ — copied: ${r.copied.join(", ") || "none"}; kept (the project already had them): ${r.kept.join(", ") || "none"}`);
    } else if (command === "update") {
      const r = update(root, PLUGIN_BASE, gitMergeFile, { resolved: rest.includes("--resolved") });
      console.log(`base ${r.from ?? "?"} → ${r.to} — unchanged: ${r.same.join(", ") || "none"}; merged: ${r.clean.join(", ") || "none"}`);
      if (r.conflicts.length) {
        console.log(`CONFLICTS (version not bumped): ${r.conflicts.map((c) => `${c.file} (${c.conflicts})`).join(", ")} — resolve the <<<<<<< markers and run \`update --resolved\``);
        process.exitCode = 1;
      }
    } else throw new Error(`unknown command: ${command ?? "(none)"} — use stamp or update`);
  } catch (e) {
    console.error(`[project-base] ${e.message}`);
    process.exitCode = 2;
  }
}
