#!/usr/bin/env node
/**
 * **The density of each route of a project, wherever it declares it.** It is what the UI critique and the UI
 * architecture review (skills `ui-critique` and `ui-architecture-review`) tell you to run, so that neither interprets
 * the declaration in its own way.
 *
 *   node density.mjs <root> [<route>] [--from <screen file>] [--json]
 *
 * **Where the density lives** (precedence per key; `densidade` and `densidadePorRota` each count on their own):
 * 1. `design/design-system.json`, then the old `design/wicomm.json` (the join `projectConfig` already does). The source
 *    of the key is the file that said it.
 * 2. The section `<a id="density"></a>` (or the old `<a id="densidade"></a>`) of a `DESIGN.md`, with a `Route | Density`
 *    table (or the old `Rota | Densidade`), only for the key neither of the two says. The `DESIGN.md` is found in this
 *    order: (a) the one `fontes` lists; (b) with `--from`, the first one with the section and the table going up from
 *    the folder of the file to the root (a `DESIGN.md` without the section on the way does not end the search);
 *    (c) a scan up to 3 levels below the root (outside `node_modules`, `.git` and folders that start with a dot), only
 *    of those that have the section with a table: only one counts; more than one, none counts and the warning asks for
 *    `--from`. The one from (a) counts even without a table (it is the declared source of the project): it declares
 *    nothing, does not fall to (c) and becomes a warning.
 *
 * **The table:** order counts (the first route that matches wins); `*` alone is the rest and becomes the project
 * `densidade`; in the pattern `*` matches any sequence, including `/`, and `/x/*` also matches `/x`; the backtick
 * around the route is optional; the density is the first word of the cell, lowercase. A value that is neither
 * `instrumento` nor `site` comes in anyway and becomes a warning, without breaking.
 *
 * With nothing declared: `density` and `densityByRoute` are `null`, source `null`. Relative paths always with `/`.
 * Output: short markdown, or `--json`. Without a root that exists: usage on stderr and `process.exitCode = 2`.
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { LEGACY_FILE, PROJECT_FILE, projectConfig, readProjectJson } from "../hooks/config.mjs";
import { rejectUnknownFlags } from "./lib/cli.mjs";

const VALID = ["instrumento", "site"];
const ANCHOR = /<a\s+id=["'](?:density|densidade)["']\s*>\s*<\/a>/i;
const MAX_DEPTH = 3;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const withSlash = (p) => p.split(sep).join("/");

const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const withoutBackticks = (c) => c.replace(/^`+|`+$/g, "").trim();

/**
 * The `Route | Density` table of the `<a id="density"></a>` section of the text of a `DESIGN.md`. `null` if there is no
 * anchor, no table with the two columns or no row. The section goes from the anchor to the next anchor or the next
 * heading of a level equal to or higher than the level of its own heading.
 */
export function readDensityTable(text) {
  const m = ANCHOR.exec(String(text ?? ""));
  if (!m) return null;
  const lines = text.slice(m.index + m[0].length).split(/\r?\n/);
  const section = [];
  let level = null;
  for (const line of lines) {
    if (/<a\s+id=/i.test(line)) break;
    const h = /^(#{1,6})\s/.exec(line);
    if (h) {
      if (level === null && section.every((l) => !l.trim().startsWith("|"))) level = h[1].length;
      else if (h[1].length <= (level ?? 7)) break;
    }
    section.push(line);
  }
  const routeNames = ["route", "rota"];
  const densityNames = ["density", "densidade"];
  const i = section.findIndex((l) => {
    if (!l.trim().startsWith("|")) return false;
    const c = cells(l).map((x) => x.toLowerCase());
    return routeNames.some((n) => c.includes(n)) && densityNames.some((n) => c.includes(n));
  });
  if (i < 0) return null;
  const head = cells(section[i]).map((x) => x.toLowerCase());
  const iRoute = head.findIndex((x) => routeNames.includes(x));
  const iDensity = head.findIndex((x) => densityNames.includes(x));
  let density;
  const densityByRoute = {};
  const invalid = [];
  let rowsRead = 0;
  for (const line of section.slice(i + 1)) {
    if (!line.trim().startsWith("|")) break;
    const c = cells(line);
    if (c.every((x) => /^:?-{2,}:?$|^$/.test(x))) continue;
    const route = withoutBackticks(c[iRoute] ?? "");
    const value = (withoutBackticks(c[iDensity] ?? "").split(/\s+/)[0] ?? "").toLowerCase();
    if (!route) continue;
    rowsRead++;
    if (!VALID.includes(value)) invalid.push(route);
    if (route === "*") density ??= value;
    else if (!(route in densityByRoute)) densityByRoute[route] = value;
  }
  if (rowsRead === 0) return null;
  return { density, densityByRoute, invalid };
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
const fromPattern = (part) => part.split("*").map(escapeRegex).join(".*");

/** Whether the pattern matches the route: `*` matches any sequence (with `/`); `/x/*` also matches `/x`; the rest is literal. */
function matches(pattern, route) {
  const tail = pattern.endsWith("/*");
  const re = tail ? `^${fromPattern(pattern.slice(0, -2))}(?:/.*)?$` : `^${fromPattern(pattern)}$`;
  return new RegExp(re).test(route);
}

/**
 * The density of a route: the first key of `declared.densityByRoute` that matches it (`rule` is the pattern); without a
 * match, or without a route, the project `density` with `rule: null`.
 */
export function densityOfRoute(declared, route) {
  const map = isObject(declared?.densityByRoute) ? declared.densityByRoute : {};
  if (typeof route === "string" && route.length > 0) {
    for (const [pattern, value] of Object.entries(map)) {
      if (matches(pattern, route)) return { density: value, rule: pattern };
    }
  }
  return { density: declared?.density ?? null, rule: null };
}

const readTableOf = (path) => readDensityTable(readFileSync(path, "utf-8"));

/** The DESIGN.md files up to `MAX_DEPTH` levels below the root (in order), without following links or entering hidden folders. */
function scan(root) {
  const found = [];
  const visit = (dir, level) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    } catch {
      return;
    }
    for (const e of entries) if (e.isFile() && e.name === "DESIGN.md") found.push(join(dir, e.name));
    if (level >= MAX_DEPTH) return;
    for (const e of entries) {
      if (!e.isDirectory() || e.name === "node_modules" || e.name === ".git" || e.name.startsWith(".")) continue;
      visit(join(dir, e.name), level + 1);
    }
  };
  visit(root, 0);
  return found;
}

/** The real path of the deepest folder that exists (resolves a symlink even when the file does not exist yet). */
function realOfFolder(dir) {
  const rest = [];
  for (;;) {
    try {
      return join(realpathSync(dir), ...rest.reverse());
    } catch {
      const parent = dirname(dir);
      if (parent === dir) return dir;
      rest.push(basename(dir));
      dir = parent;
    }
  }
}

/**
 * The first `DESIGN.md` with the section and the table going up from the folder of `from` to the root, inclusive;
 * `null` if `from` falls outside the root or none has the table. `root` is already the real path.
 */
function goingUp(root, from) {
  let dir = realOfFolder(dirname(resolve(root, from)));
  const rel = relative(root, dir);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  for (;;) {
    const candidate = join(dir, "DESIGN.md");
    if (existsSync(candidate) && readTableOf(candidate) !== null) return candidate;
    if (dir === root) return null;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * The declared density of the project: `{ density, densityByRoute, source: { density, densityByRoute }, warnings }`.
 * See the header for the precedence. `from` is the screen file (relative to the root or absolute), to choose the `DESIGN.md`.
 */
export function projectDensity(root, { from } = {}) {
  root = realOfFolder(resolve(root));
  const config = projectConfig(root);
  const files = [
    [PROJECT_FILE, readProjectJson(join(root, PROJECT_FILE))],
    [LEGACY_FILE, readProjectJson(join(root, LEGACY_FILE))],
  ];
  const result = { density: null, densityByRoute: null, source: { density: null, densityByRoute: null }, warnings: [] };
  // The keys of the project file are persisted in user projects and keep their names.
  const jsonKey = { density: "densidade", densityByRoute: "densidadePorRota" };
  const valid = { density: (v) => typeof v === "string" && v.length > 0, densityByRoute: isObject };
  for (const key of ["density", "densityByRoute"]) {
    if (!valid[key](config[jsonKey[key]])) continue;
    result[key] = config[jsonKey[key]];
    const owner = files.find(([, content]) => valid[key](content[jsonKey[key]]));
    result.source[key] = owner ? withSlash(owner[0]) : null;
  }
  if (result.density !== null && result.densityByRoute !== null) return result;

  // The DESIGN.md: only for the key neither json says.
  let file = null;
  let table = null;
  const fromSources = Array.isArray(config.fontes) ? config.fontes.find((f) => typeof f === "string" && basename(f) === "DESIGN.md" && existsSync(resolve(root, f))) : null;
  if (fromSources) file = resolve(root, fromSources);
  else if (from && (file = goingUp(root, from))) {
    // found going up from the screen
  } else {
    const withTable = scan(root).filter((c) => readTableOf(c) !== null);
    if (withTable.length === 1) file = withTable[0];
    else if (withTable.length > 1) {
      const list = withTable.map((c) => withSlash(relative(root, c))).join(", ");
      result.warnings.push(`More than one DESIGN.md declares the density section (${list}): none counts; pass --from <screen file> to choose.`);
    }
  }
  if (file) table = readTableOf(file);
  if (!table) {
    if (fromSources) result.warnings.push(`The DESIGN.md from sources (${withSlash(relative(root, file))}) does not have the density section with the Route | Density table.`);
    return result;
  }
  const source = `${withSlash(relative(root, file))}#density`;
  if (result.density === null && table.density) {
    result.density = table.density;
    result.source.density = source;
  }
  if (result.densityByRoute === null && Object.keys(table.densityByRoute).length > 0) {
    result.densityByRoute = table.densityByRoute;
    result.source.densityByRoute = source;
  }
  for (const route of table.invalid) {
    const value = route === "*" ? table.density : table.densityByRoute[route];
    result.warnings.push(`Invalid density in ${source}: route \`${route}\` says "${value}"; use instrumento or site.`);
  }
  return result;
}

const EMPTY_SENTENCE = "Density not declared (neither design/design-system.json nor the `density` section of a DESIGN.md): decide per route and mark it *assumed, to confirm*.";

function toMarkdown(p, route, forRoute) {
  const lines = [];
  if (p.density === null && p.densityByRoute === null) lines.push(EMPTY_SENTENCE);
  else {
    if (p.density !== null) lines.push(`Project density: ${p.density} (source: \`${p.source.density}\`)`);
    if (p.densityByRoute !== null) {
      lines.push(`Routes (source: \`${p.source.densityByRoute}\`):`);
      for (const [pattern, value] of Object.entries(p.densityByRoute)) lines.push(`- \`${pattern}\`: ${value}`);
    }
    if (forRoute) lines.push("", `Route \`${route}\`: ${forRoute.density ?? "no density declared"} (${forRoute.rule ? `rule \`${forRoute.rule}\`` : "project density"})`);
  }
  if (p.warnings.length > 0) lines.push("", "Warnings:", ...p.warnings.map((a) => `- ${a}`));
  return lines.join("\n");
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  try {
    const args = process.argv.slice(2);
    rejectUnknownFlags(args, ["--json", "--from"]);
    const positional = [];
    let from;
    let asJson = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--json") asJson = true;
      else if (args[i] === "--from") from = args[++i];
      else positional.push(args[i]);
    }
    const [root, route] = positional;
    if (!root || !existsSync(root)) throw new Error("usage: node density.mjs <project root> [<route>] [--from <file>] [--json]");
    const p = projectDensity(root, { from });
    const forRoute = route ? densityOfRoute(p, route) : undefined;
    process.stdout.write(asJson ? JSON.stringify({ ...p, route: route ?? null, ...(forRoute ? { forRoute } : {}) }, null, 2) + "\n" : toMarkdown(p, route, forRoute) + "\n");
  } catch (err) {
    console.error(`[density] ${err.message}`);
    process.exitCode = 2;
  }
}
