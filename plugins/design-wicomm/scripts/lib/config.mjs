/**
 * **The `design-wicomm` configuration of a project, read from disk.**
 *
 * The contract is a single file: `design/design-system.json` at the project root (system version, density, front
 * folder, installed components). The old name, `design/wicomm.json`, still counts in a project that already has it:
 * with both, the old one sits under the new one, key by key.
 *
 * The JSON keys of the project file (`pasta`, `densidade`, ...) are persisted in user projects, so they keep their names.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const PROJECT_FILE = join("design", "design-system.json");
export const LEGACY_FILE = join("design", "wicomm.json");

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * The configuration file of this project: the new name if it exists; otherwise the old one, if it exists; otherwise
 * the new one (to be created).
 */
export function projectFile(root) {
  if (existsSync(join(root, PROJECT_FILE))) return join(root, PROJECT_FILE);
  if (existsSync(join(root, LEGACY_FILE))) return join(root, LEGACY_FILE);
  return join(root, PROJECT_FILE);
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

/**
 * The project configuration, with the precedence between the two file names already applied. `hasFile` says whether
 * the project joined the system. An unreadable file is an error.
 */
export function projectConfig(root) {
  const legacy = readProjectJson(join(root, LEGACY_FILE));
  const current = readProjectJson(join(root, PROJECT_FILE));
  return { ...legacy, ...current, hasFile: existsSync(projectFile(root)) };
}
