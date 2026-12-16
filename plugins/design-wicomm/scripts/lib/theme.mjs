/**
 * **The theme the measurements use** — what belongs to the brand: its color and the accepted ratio of the ink over it
 * (MARCA-01).
 *
 * A project that applied the theme has the copy in `design/theme/` (the `apply-theme` skill writes it); without it, the
 * Wicomm theme the plugin carries in `theme/` applies. The plugin installs on its own: it does not read the tokens
 * package or another plugin. A project that applied the theme before the English names keeps `design/tema/` with
 * `tema.json` and `tema.tokens.json`: those are read as a fallback.
 *
 * The keys inside the theme JSON files (`nome`, `marca`, `contrasteAceitoSobreAMarca`, …) are data shared with the
 * tokens package and keep their names.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_THEME = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "theme");

/** The first of the names that exists in the folder, or the first name when none does. */
const fileIn = (folder, names) => join(folder, names.find((n) => existsSync(join(folder, n))) ?? names[0]);

/** `{ id, name, brand, acceptedContrast }` of a theme folder (or the default). A folder without the two files is an error. */
export function measureTheme(folder = DEFAULT_THEME) {
  const metaFile = fileIn(folder, ["theme.json", "tema.json"]);
  const tokensFile = fileIn(folder, ["theme.tokens.json", "tema.tokens.json"]);
  for (const f of [metaFile, tokensFile]) {
    if (!existsSync(f)) throw new Error(`the theme in ${folder} does not have ${f.split("/").pop()}`);
  }
  const meta = JSON.parse(readFileSync(metaFile, "utf-8"));
  const colors = JSON.parse(readFileSync(tokensFile, "utf-8"));
  return { id: meta.id, name: meta.nome, brand: String(colors.marca?.cor?.$value ?? "").toUpperCase(), acceptedContrast: meta.contrasteAceitoSobreAMarca };
}

/** The project theme: `design/theme/` when it exists, else the default. */
export const projectTheme = (root) => measureTheme(themeFolder(root));

/** The value of a theme token in the given theme: the `$value`, or the dark variant in `$extensions` when there is one. */
const valueOf = (token, theme) => String((theme === "dark" && token?.$extensions?.["com.wicomm"]?.escuro) || token?.$value || "").toUpperCase();

/**
 * The CSS variables that come from the theme brand, per theme (`{ light, dark }`): what the drift measurement compares
 * with the theme color, and not with the system one. The names are the system ones (what the tokens package generates
 * from the slot).
 */
export function brandVariables(folder = DEFAULT_THEME) {
  const m = JSON.parse(readFileSync(fileIn(folder, ["theme.tokens.json", "tema.tokens.json"]), "utf-8")).marca ?? {};
  const forTheme = (theme) => {
    const v = {};
    for (const n of ["--primary", "--marca-viva", "--ring", "--sidebar-primary", "--sidebar-ring", "--chart-1"]) v[n] = valueOf(m.cor, theme);
    v["--primary-hover"] = valueOf(m.hover, theme);
    for (const n of ["--primary-foreground", "--sidebar-primary-foreground"]) v[n] = valueOf(m.sobre, theme);
    v["--marca-tinta"] = valueOf(m.tinta, theme);
    v["--primary-gradient-start"] = valueOf(m.gradiente?.inicio, theme);
    v["--primary-gradient-mid"] = valueOf(m.gradiente?.meio, theme);
    v["--primary-gradient-end"] = valueOf(m.gradiente?.fim, theme);
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x));
  };
  return { light: forTheme("light"), dark: forTheme("dark") };
}

/** The project theme folder: `design/theme/` when it exists, else the legacy `design/tema/`, else the default one. */
export function themeFolder(root) {
  for (const [dir, file] of [["theme", "theme.json"], ["tema", "tema.json"]]) {
    if (existsSync(join(root, "design", dir, file))) return join(root, "design", dir);
  }
  return DEFAULT_THEME;
}
