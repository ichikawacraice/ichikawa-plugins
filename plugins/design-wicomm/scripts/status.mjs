#!/usr/bin/env node
/**
 * **The state of a project in the Wicomm system: version, drift and score.** It is what `/design-wicomm:status` shows.
 *
 *   node status.mjs <root> [--json]
 *
 * - **Version:** that of `design/design-system.json` against that of the installed plugin base.
 * - **Base in the project:** was each document of `design/` edited in the project (differs from the ancestor in
 *   `design/.base/`)? A project that still has `ANATOMIA.md` / `CONVENCOES.md` is read under those names.
 * - **Components:** does each component noted in `pecas` (`{ "<name>": { "arquivo": "...", "hash": "<sha256>", "versao": "..." } }`)
 *   still have the hash it was installed with? A component edited in the project is drift (it should have gone back to
 *   the registry).
 * - **Score:** the average of the last 10 critiques saved in the reviews folder (line `Nota: N/30` or `N/35`, or
 *   `Score: N/30`), as a % of the target.
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { FILES, docPath, hash, baseVersion } from "./project-base.mjs";
import { projectConfig, projectFile } from "../hooks/config.mjs";
import { rejectUnknownFlags } from "./lib/cli.mjs";

/** The review scores: the last `Nota: N/M` (or `Score: N/M`) of each file, in name order (the date comes first in the name). */
export function scores(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => {
      const all = [...readFileSync(join(folder, f), "utf-8").matchAll(/^(?:Nota|Score):\s*\*{0,2}(\d+(?:[.,]\d+)?)\s*\/\s*(30|35)\b/gm)];
      const last = all.at(-1);
      return last ? { file: f, score: Number(last[1].replace(",", ".")), outOf: Number(last[2]) } : null;
    })
    .filter(Boolean);
}

export function status(root, pluginVersion = baseVersion()) {
  const config = projectConfig(root);
  const version = typeof config.versao === "string" ? config.versao : null;
  const base = FILES.map((f) => {
    const projectCopy = docPath(join(root, "design"), f);
    const ancestor = docPath(join(root, "design", ".base"), f);
    if (!existsSync(projectCopy)) return { file: f, situation: "missing" };
    if (!existsSync(ancestor)) return { file: f, situation: "no ancestor" };
    return { file: f, situation: readFileSync(projectCopy, "utf-8") === readFileSync(ancestor, "utf-8") ? "same as base" : "edited in project" };
  });
  const components = Object.entries(config.pecas && typeof config.pecas === "object" ? config.pecas : {}).map(([name, p]) => {
    const file = typeof p?.arquivo === "string" ? join(root, p.arquivo) : null;
    if (!file || !existsSync(file)) return { name, situation: "file missing" };
    return { name, version: p.versao ?? null, situation: hash(readFileSync(file, "utf-8")) === p.hash ? "as installed" : "edited in project" };
  });
  const reviews = join(root, typeof config.revisoes === "string" ? config.revisoes : join("docs", "design", "revisoes"));
  const latest = scores(reviews).slice(-10);
  const average = latest.length ? latest.reduce((s, n) => s + n.score / n.outOf, 0) / latest.length : null;
  return {
    configured: config.hasFile,
    // The configuration file that counts (the new name, or the old `design/wicomm.json` in a project that only has that one).
    file: relative(root, projectFile(root)).split(sep).join("/"),
    version,
    pluginVersion,
    outdated: Boolean(version && version !== pluginVersion),
    density: config.densidade ?? null,
    // Mixed app (instrument inside, site on the public link): the density of each route, by path pattern.
    densityByRoute: config.densidadePorRota && typeof config.densidadePorRota === "object" ? config.densidadePorRota : null,
    base,
    components,
    scores: latest,
    averagePct: average === null ? null : Math.round(average * 1000) / 10,
    aboveTarget: average === null ? null : average >= 0.8,
  };
}

export function toMarkdown(e) {
  if (!e.configured) return "This project has no `design/design-system.json` (nor the old name, `design/wicomm.json`): it has not joined the Wicomm system yet. New project → `/design-wicomm:new`; existing → `/design-wicomm:audit`.";
  const edited = e.components.filter((p) => p.situation !== "as installed");
  return [
    "## State in the Wicomm system",
    "",
    `- **Configuration:** \`${e.file}\` (it is where things are read and written)`,
    `- **Version:** ${e.version ?? "not stamped"} (plugin: ${e.pluginVersion})${e.outdated ? " — **outdated**: run `/design-wicomm:update`" : ""}`,
    `- **Density:** ${e.density ?? "not declared"}${e.densityByRoute ? ` · by route: ${Object.entries(e.densityByRoute).map(([route, d]) => `\`${route}\` ${["instrumento", "site"].includes(d) ? d : `**${d}** (invalid: instrumento or site)`}`).join(", ")}` : ""}`,
    `- **Base in the project:** ${e.base.map((b) => `${b.file} ${b.situation}`).join(" · ")}`,
    `- **Components noted:** ${e.components.length}${edited.length ? ` — **${edited.length} with drift:** ${edited.map((p) => `${p.name} (${p.situation})`).join(", ")}` : e.components.length ? " — all as installed" : ""}`,
    `- **Score of the last ${e.scores.length} critiques:** ${e.averagePct === null ? "no critique saved" : `${e.averagePct}% (target 80%) ${e.aboveTarget ? "— at or above the target" : "— **below the target**"}`}`,
  ].join("\n");
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const [root, flag] = process.argv.slice(2);
  try {
    rejectUnknownFlags(process.argv.slice(2), ["--json"]);
    if (!root || !existsSync(root)) throw new Error("usage: node status.mjs <project root> [--json]");
    const e = status(root);
    process.stdout.write(flag === "--json" ? JSON.stringify(e, null, 2) + "\n" : toMarkdown(e) + "\n");
  } catch (err) {
    console.error(`[status] ${err.message}`);
    process.exitCode = 2;
  }
}
