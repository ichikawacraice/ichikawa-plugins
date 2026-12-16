#!/usr/bin/env node
/**
 * **The contrast of a project's theme tokens against the base floor — read only.**
 *
 * Usage: `node measure-contrast.mjs <sheet.css> [<other.css> …] [--theme <folder>] [--json]`. The brand and the ratio
 * accepted over it (MARCA-01) come from the theme: `--theme <folder>`; without it, the `design/theme/` of the folder
 * where it runs (the project root), else the plugin default theme.
 *
 * Reads the variables of `:root` (light) and of `.dark` / `@media (prefers-color-scheme: dark)` (dark), in `#hex`,
 * `rgb()`, `hsl()`, loose shadcn channels (`222 84% 5%`) or `oklch()`, composites the alpha over the background and
 * returns the COR-12 matrix (the ink ramp on the worst of the four backgrounds, the text of each `x-foreground × x`
 * pair, the focus ring), COR-11 (the `--input` control outline at 3:1), CONV-03 (`transparent` token) and MARCA-01.
 * What can only be measured in the browser (text over glass, over an image, over blobs) stays out: say that it was not
 * measured.
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { opaque, ratio, readColor } from "./lib/contrast.mjs";
import { declarations, themeVars } from "./lib/source.mjs";
import { measureTheme, projectTheme } from "./lib/theme.mjs";
import { rejectUnknownFlags } from "./lib/cli.mjs";

/** The default theme: the brand color and the accepted ratio of the ink over it. */
export const THEME = measureTheme();
export const BRAND = THEME.brand;
export const BACKGROUNDS = ["--background", "--card", "--muted", "--accent"];
/** COR-12: the ink ramp and the floor of each step, measured on the worst background. */
export const RAMP = [
  ["--foreground", 14],
  ["--foreground-2", 5.9],
  ["--muted-foreground", 4.6],
];
// `muted-foreground × muted` is already in the ramp.
const PAIRS = ["primary", "secondary", "accent", "destructive", "card", "popover"];

/** The variables of each theme, from the sheets in the given order (the last one wins). */
export function themes(sheets) {
  const decl = sheets.flatMap((css) => declarations(css));
  const light = themeVars(decl, "light");
  const hasDark = decl.some((d) => d.theme === "dark");
  return { light, ...(hasDark ? { dark: themeVars(decl, "dark") } : {}) };
}

/** The matrix of a theme: `[{ rule, pair, ratio, floor, passes, note? }]`. */
export function matrix(vars, theme = THEME) {
  const rows = [];
  const color = (name) => (vars[name] === undefined ? null : readColor(vars[name], vars));
  const ground = color("--background");
  const base = ground ? opaque(ground, "#FFFFFF") : "#FFFFFF";
  const background = (name) => {
    const c = color(name);
    return c ? opaque(c, base) : null;
  };
  const backgrounds = BACKGROUNDS.map((f) => [f, background(f)]).filter(([, h]) => h);
  const pair = (rule, front, back, floor, note) => {
    const f = color(front);
    const t = background(back);
    if (!f || !t) return;
    const r = ratio(opaque(f, t), t);
    rows.push({ rule, pair: `${front} × ${back}`, ratio: r, floor, passes: r >= floor, ...(note ? { note } : {}) });
  };
  for (const [ink, floor] of RAMP) {
    if (!color(ink)) continue;
    for (const [f] of backgrounds) pair("COR-12", ink, f, floor, "ramp, on the worst background");
  }
  const isBrand = color("--primary")?.hex === theme.brand;
  for (const name of PAIRS) {
    // MARCA-01: the ink over the brand measures what the theme declares, and the base accepts that number, only that.
    if (name === "primary" && isBrand) pair("MARCA-01", "--primary-foreground", "--primary", theme.acceptedContrast, `the brand accepts its ${String(theme.acceptedContrast).replace(".", ",")}`);
    else pair("COR-12", `--${name}-foreground`, `--${name}`, 4.5);
  }
  for (const [f] of backgrounds) pair("COR-12", "--destructive", f, 4.5, "red writes the error sentence");
  pair("COR-12", "--ring", "--background", 3, "focus ring");
  for (const [f] of backgrounds) pair("COR-11", "--input", f, 3, "control outline");
  const transparent = Object.entries(vars).filter(([, v]) => /^\s*transparent\s*$/i.test(v)).map(([k]) => k);
  const primary = color("--primary");
  return {
    rows,
    worst: Object.fromEntries(RAMP.filter(([t]) => color(t)).map(([t, floor]) => {
      const rs = rows.filter((l) => l.pair.startsWith(`${t} ×`));
      const min = Math.min(...rs.map((l) => l.ratio));
      return [t, { ratio: min, floor, passes: min >= floor, background: rs.find((l) => l.ratio === min)?.pair.split(" × ")[1] }];
    })),
    transparent,
    brand: primary ? { primary: primary.hex, same: primary.hex === theme.brand && primary.alpha === 1, fromTheme: theme.brand, theme: theme.name } : null,
  };
}

/** The complete measurement of the sheets: one block per theme. */
export function measureContrast(sheets, theme = THEME) {
  return Object.fromEntries(Object.entries(themes(sheets)).map(([name, vars]) => [name, matrix(vars, theme)]));
}

const num = (n) => String(n).replace(".", ",");

export function toMarkdown(m) {
  const out = ["## Token contrast (COR-12, COR-11)", ""];
  if (!m.dark) out.push("- **Dark theme:** no variable in `.dark` or in `prefers-color-scheme: dark`.", "");
  for (const [theme, t] of Object.entries(m)) {
    out.push(`### Theme ${theme}`, "", "| Rule | Pair | Ratio | Floor | Verdict |", "|---|---|---|---|---|");
    for (const l of t.rows) out.push(`| ${l.rule} | \`${l.pair}\`${l.note ? ` (${l.note})` : ""} | ${num(l.ratio)} | ${num(l.floor)} | ${l.passes ? "passes" : "**fails**"} |`);
    const ramp = Object.entries(t.worst).map(([k, v]) => `\`${k}\` ${num(v.ratio)} on \`${v.background}\` (${v.passes ? "passes" : `**fails**, floor ${num(v.floor)}`})`);
    out.push("", `- **Ramp on the worst background:** ${ramp.join(" · ") || "—"}`);
    if (t.transparent.length) out.push(`- **\`transparent\` token (CONV-03):** ${t.transparent.map((k) => `\`${k}\``).join(", ")}`);
    if (t.brand) out.push(`- **Brand (MARCA-01):** \`--primary\` ${t.brand.primary}${t.brand.same ? ` (it is the one of theme ${t.brand.theme})` : ` — the one of theme ${t.brand.theme} is ${t.brand.fromTheme}`}`);
    out.push("");
  }
  out.push("Outside this calculation: text over glass, image or blobs, and palette classes used directly — only in the browser (MED-01).");
  return out.join("\n");
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  try {
    rejectUnknownFlags(args, ["--theme", "--json"]);
  } catch (e) {
    console.error(`[measure-contrast] ${e.message}`);
    process.exit(2);
  }
  const i = args.indexOf("--theme");
  const themeFolderArg = i >= 0 ? args[i + 1] : undefined;
  const sheets = args.filter((a, j) => !a.startsWith("--") && !(i >= 0 && j === i + 1));
  if (sheets.length === 0 || sheets.some((f) => !existsSync(f)) || (i >= 0 && !themeFolderArg)) {
    console.error("usage: node measure-contrast.mjs <sheet.css> [<other.css> …] [--theme <folder>] [--json]");
    process.exitCode = 2;
  } else {
    const m = measureContrast(sheets.map((f) => readFileSync(f, "utf-8")), themeFolderArg ? measureTheme(themeFolderArg) : projectTheme(process.cwd()));
    process.stdout.write(args.includes("--json") ? JSON.stringify(m, null, 2) + "\n" : toMarkdown(m) + "\n");
  }
}
