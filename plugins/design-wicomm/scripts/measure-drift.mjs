#!/usr/bin/env node
/**
 * **The drift numbers of a React app against the Wicomm base — read only.**
 *
 * Usage: `node measure-drift.mjs <project root> [--folder <front folder>] [--idiom <file>] [--json]`.
 *
 * Measures what the `audit-project` skill asks for in numbers, separating the ui folder (the components) from the screens:
 * - loose value (the patterns of `lib/loose-value.mjs`, plus the compound arbitrary), with the
 *   values that repeat most in each of the worst files;
 * - the Tailwind palette used directly (COR-05), outside and inside the color idiom;
 * - the color with alpha that generates no CSS in Tailwind v3 (theme color `var(--x)` without `<alpha-value>`, opacity
 *   outside the scale);
 * - font sizes, radii in px (resolved by the config and by `--radius`), control heights (CTRL-01) separated from
 *   squares and from bars, and the use of each size variant of the components;
 * - the icons: libraries, distinct icons and the size of each use (CTRL-09);
 * - animation without escape per occurrence, in the same class string, exempting `transition-colors` (MOV-02);
 * - the project tokens against the Wicomm ones, the unused variables, `transparent` (CONV-03) and the dark theme;
 * - the `tailwind.config.*` (font, colors without alpha, loose motion) and the stack;
 * - the components of the ui folder, with how many uses each has outside it.
 * Reads `.tsx/.jsx/.vue/.svelte/.html`, the CSS that some `import`/`@import`/`<link>` cites by name (the rest goes to a
 * separate list) and the `.ts/.js` that build classes. It writes nothing, installs nothing, runs no build and executes
 * no code of the project.
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { projectConfig } from "./lib/config.mjs";
import { DIRECT_PALETTE, FOREIGN_ICON, PATTERNS } from "./lib/loose-value.mjs";
import { readColor } from "./lib/contrast.mjs";
import { animationsWithoutEscape, declarations, openingTags, sourceLiterals, splitVariant, literalTokens } from "./lib/source.mjs";
import { readTailwindConfig } from "./lib/tailwind-config.mjs";
import { brandVariables, measureTheme, themeFolder } from "./lib/theme.mjs";
import { rejectUnknownFlags } from "./lib/cli.mjs";

const SCREEN = /\.(tsx|jsx|vue|svelte|css|scss|html)$/;
const LOGIC = /\.(ts|js|mjs|cjs)$/;
const CSS = /\.(css|scss)$/;
const SKIPPED = new Set(["node_modules", "dist", "build", ".next", ".git", "coverage", ".turbo", ".vercel", "out"]);
const TEST = /\.(test|spec|stories)\.|__tests__/;
const DECLARES_TOKEN = /^\s*--[\w-]+\s*:/;
const HERE = dirname(fileURLToPath(import.meta.url));

/** Relative path always with `/`, the same on Windows and macOS: the regexes and the output count on the slash. */
const relativeWithSlash = (from, to) => relative(from, to).split(sep).join("/");

/** A `.ts`/`.js` that builds classes: imports `cn`/`cva`/`clsx` or has `bg-`/`text-`/`border-` in a string. */
export const buildsClasses = (text) =>
  /from\s+["'][^"']*(?:\/utils|\/cn|class-variance-authority|clsx|tailwind-merge)["']/.test(text) || /["'`][^"'`\n]*(?<![\w-])(?:bg|text|border)-[\w[]/.test(text);

/** The screen files of the folder (and the candidate `.ts`/`.js`), without dependencies, build, tests and config. */
export function screenFiles(folder) {
  const list = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith(".") && e.name !== ".") continue;
      const path = join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIPPED.has(e.name)) walk(path);
      } else if ((SCREEN.test(e.name) || LOGIC.test(e.name)) && !TEST.test(path) && !/\.config\.|\.d\.ts$/.test(e.name)) list.push(path);
    }
  };
  walk(folder);
  return list.sort();
}

const count = (map, key, n = 1) => map.set(key, (map.get(key) ?? 0) + n);
const sorted = (map) => [...map.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));

/** A counter that separates the ui folder from the screens. */
function counter() {
  const total = new Map();
  const ui = new Map();
  const screen = new Map();
  return {
    add(key, side, n = 1) {
      count(total, key, n);
      count(side === "ui" ? ui : screen, key, n);
    },
    output: () => sorted(total).map(([k, n]) => [k, n, { ui: ui.get(k) ?? 0, screen: screen.get(k) ?? 0 }]),
    sum: () => [...total.values()].reduce((a, b) => a + b, 0),
  };
}

/** The arbitrary that is not a simple number (`shadow-[0_1px_rgba(…)]`, `grid-cols-[1fr_2fr]`, `w-[min(…)]`). */
const ARBITRARY = /(?<![\w&/[-])!?-?[a-z][\w:-]*?-\[([^\]\s"'`]+)\](?![\w:-])/g;
const SIMPLE = /^-?\d*\.?\d+(?:px|rem|em|%|vh|vw|dvh|ms|s)?$/;
const COLOR_IN_BRACKET = /^(?:#|var\(|--|(?:rgba?|hsla?|oklch|oklab)\()/;
// Compound PRIN-06: the color alone in the bracket is already a literal color; `var(--x)` is a token.
const compound = (content) => !SIMPLE.test(content) && !COLOR_IN_BRACKET.test(content) || /^(?:rgba?|hsla?)\(.*\)_|_(?:rgba?|hsla?)\(/.test(content);

/** The Tailwind v3 opacity scale (`bg-x/NN` outside it generates no CSS). */
const V3_SCALE = new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]);
const COLOR_UTILITY = "bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow";

/** The default radius of each version, in px. */
const RADIUS = {
  3: { none: 0, sm: 2, "": 4, md: 6, lg: 8, xl: 12, "2xl": 16, "3xl": 24, full: 9999 },
  4: { none: 0, xs: 2, sm: 4, "": 4, md: 6, lg: 8, xl: 12, "2xl": 16, "3xl": 24, "4xl": 32, full: 9999 },
};
const RADIUS_RE = /(?<![\w-])rounded(?:-(t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee))?(?:-(none|xs|sm|md|lg|xl|2xl|3xl|4xl|full|\[[^\]]+\]))?(?![\w-])/g;

/** A CSS length in px: `.625rem`, `10px`, `calc(var(--radius) - 2px)`. `null` when it does not resolve. */
export function toPx(value, vars = {}, hops = 0) {
  let v = String(value ?? "").trim();
  if (hops > 8) return null;
  v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, (_, n, fallback) => vars[n] ?? fallback ?? "NaN");
  const c = /^calc\((.+)\)$/.exec(v);
  if (c) {
    const parts = c[1].split(/\s+([+-])\s+/);
    let total = toPx(parts[0], vars, hops + 1);
    for (let i = 1; i < parts.length && total !== null; i += 2) {
      const n = toPx(parts[i + 1], vars, hops + 1);
      total = n === null ? null : parts[i] === "+" ? total + n : total - n;
    }
    return total;
  }
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(v);
  if (!m) return v === "9999px" ? 9999 : null;
  return Math.round(parseFloat(m[1]) * (m[2] === "rem" || m[2] === "em" ? 16 : 1) * 100) / 100;
}

/** The Tailwind scale (`4` → 16px, `3.5` → 14px, `[18px]` → 18px). */
const scalePx = (s) => (s.startsWith("[") ? toPx(s.slice(1, -1)) : s === "px" ? 1 : Number.isFinite(Number(s)) ? Number(s) * 4 : null);

/** The animation of a class string without the escape in the same string (MOV-02), one per occurrence. */
export function motionWithoutEscape(text) {
  const tokens = literalTokens(text);
  const missing = [];
  for (const token of tokens) {
    const { variants, base } = splitVariant(token);
    if (variants.includes("motion-reduce") || variants.includes("motion-safe")) continue;
    // MOV-02 exempts `transition-colors` (a state change only swaps the color); the rest of the family pays the escape.
    const kind = /^animate-(?!none$)/.test(base) ? "animate" : /^transition(?:-(?!colors$|none$)[\w-]+|-\[.+\])?$/.test(base) ? "transition" : null;
    if (!kind) continue;
    const strong = `motion-reduce:!${kind}-none`;
    const ok = variants.length > 0 ? tokens.includes(strong) : tokens.includes(`motion-reduce:${kind}-none`) || tokens.includes(strong);
    if (!ok) missing.push(base);
  }
  return missing;
}

const CONTROL_COMPONENTS = ["button", "input", "select", "textarea", "Button", "Input", "Textarea", "SelectTrigger", "TabsTrigger", "Toggle"];

/**
 * The drift numbers of a list of files (`{ path, text }`). `options`: `uiFolder` (path prefix), `idiom` (the path of
 * the color idiom), `tailwind` (3 or 4), `withoutAlpha` (theme colors without `<alpha-value>`), `radii` (name → px).
 */
export function measure(files, options = {}) {
  const { uiFolder = null, idiom = null, tailwind = null, withoutAlpha = [], radii: radiiPx = RADIUS[tailwind === 4 ? 4 : 3] } = options;
  const side = (p) => (uiFolder && (p === uiFolder || p.startsWith(`${uiFolder}/`)) ? "ui" : "screen");
  const isCode = (p) => !CSS.test(p);
  const value = counter();
  const byFile = new Map();
  const repeated = new Map();
  const overlapping = { ui: 0, screen: 0 };
  const palette = counter();
  const families = new Map();
  const paletteByFile = new Map();
  let inIdiom = 0;
  const whiteBlack = counter();
  const alpha = counter();
  const icons = new Map();
  const distinctIcons = new Set();
  const iconSize = new Map();
  const sizes = new Map();
  const radii = new Map();
  const heights = { control: new Map(), square: new Map(), other: new Map() };
  const variants = {};
  const motion = counter();
  const motionByFile = new Map();
  const withoutAlphaRe = withoutAlpha.length ? new RegExp(`(?<![\\w-])!?(?:${COLOR_UTILITY})-(${withoutAlpha.map((s) => s.replace(/[-]/g, "\\-")).join("|")})\\/(\\d+|\\[[^\\]]+\\])(?![\\w-])`, "g") : null;

  for (const { path, text } of files) {
    const l = side(path);
    let ofFile = 0;
    const rep = new Map();
    const isIdiom = idiom && path === idiom;
    for (const line of text.split("\n")) {
      if (DECLARES_TOKEN.test(line)) continue;
      const spans = [];
      for (const m of line.matchAll(ARBITRARY)) {
        if (!compound(m[1])) continue;
        spans.push([m.index, m.index + m[0].length]);
        value.add("compound arbitrary (PRIN-06)", l);
        ofFile += 1;
        count(rep, m[0]);
      }
      for (const p of PATTERNS) {
        for (const m of line.matchAll(p.re)) {
          value.add(`${p.name} (${p.rule})`, l);
          // The color inside a compound counts in the category and only once in the total.
          if (spans.some(([a, b]) => m.index >= a && m.index < b)) overlapping[l] += 1;
          else {
            ofFile += 1;
            count(rep, m[0]);
          }
        }
      }
      for (const m of line.matchAll(FOREIGN_ICON)) {
        value.add("icon from another library (CTRL-09)", l);
        ofFile += 1;
        count(icons, m[1].split("/").slice(0, m[1].startsWith("@") ? 2 : 1).join("/"));
      }
      if (/from\s+['"]lucide-react['"]/.test(line)) count(icons, "lucide-react");
      for (const m of line.matchAll(DIRECT_PALETTE)) {
        if (isIdiom) {
          inIdiom += 1;
          continue;
        }
        palette.add(m[1].replace(/-[trblxyse]$/, ""), l);
        count(families, m[2]);
        count(paletteByFile, path);
      }
      for (const m of line.matchAll(/(?<![\w-])!?(bg|text|border)-(white|black)(?:\/\d+)?(?![\w-])/g)) whiteBlack.add(`${m[1]}-${m[2]}`, l);
      if (tailwind === 3) {
        if (withoutAlphaRe) for (const m of line.matchAll(withoutAlphaRe)) alpha.add(`theme color without <alpha-value>: ${m[0].replace(/^!/, "")}`, l);
        for (const m of line.matchAll(new RegExp(`(?<![\\w-])!?(?:${COLOR_UTILITY})-(?:[a-z]+-\\d{2,3}|white|black)\\/(\\d+)(?![\\w-])`, "g"))) {
          if (!V3_SCALE.has(Number(m[1]))) alpha.add(`opacity outside the v3 scale: /${m[1]}`, l);
        }
      }
      for (const m of line.matchAll(/(?<![\w-])text-(xs|sm|base|lg|[2-9]?xl|\[\d[^\]]*\])(?![\w-])/g)) count(sizes, `text-${m[1]}`);
      for (const m of line.matchAll(RADIUS_RE)) {
        const size = m[2] ?? "";
        const px = size.startsWith("[") ? toPx(size.slice(1, -1)) : radiiPx[size];
        const current = radii.get(m[0]) ?? { n: 0, px: px ?? null };
        current.n += 1;
        radii.set(m[0], current);
      }
    }
    if (ofFile) {
      byFile.set(path, ofFile);
      repeated.set(path, sorted(rep).filter(([, n]) => n > 1).slice(0, 3));
    }

    if (isCode(path)) {
      const sizeDeclarations = new Set();
      // The size variant of the components: the declaration (`size: { sm: "h-9 …" }` in a cva) and the uses (`<Button size="sm">`).
      if (side(path) === "ui" && /size\s*:\s*\{/.test(text)) {
        const name = path.split("/").pop().replace(/\.(tsx|jsx)$/, "").replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
        const block = /size\s*:\s*\{([\s\S]*?)\n\s*\}/.exec(text)?.[1] ?? "";
        const decl = {};
        // The variant declaration is not a use: it leaves the height count, and the uses are counted by component (`<Button size>`).
        for (const d of block.matchAll(/["'`]([^"'`]*)["'`]/g)) sizeDeclarations.add(d[1]);
        for (const d of block.matchAll(/["']?([\w-]+)["']?\s*:\s*["'`]([^"'`]*)["'`]/g)) {
          const h = /(?<![\w:-])h-(\d+(?:\.5)?|\[[^\]]+\])/.exec(d[2]);
          decl[d[1]] = { px: h ? scalePx(h[1]) : null, uses: 0 };
        }
        if (Object.keys(decl).length) variants[name] = decl;
      }
      // Heights and motion: by class string, with the variant (`md:h-10`) accepted.
      const controls = new Set();
      for (const name of CONTROL_COMPONENTS) for (const { tag } of openingTags(text, name)) controls.add(tag);
      const inControl = (t) => [...controls].some((tag) => tag.includes(t));
      for (const { text: lit } of sourceLiterals(text)) {
        const tokens = literalTokens(lit).map((t) => ({ t, ...splitVariant(t) }));
        const hs = sizeDeclarations.has(lit) ? [] : tokens.filter((x) => /^(?:min-)?h-(?:\d+(?:\.5)?|px|\[[^\]]+\])$/.test(x.base));
        const sides = new Set(tokens.filter((x) => /^w-/.test(x.base)).map((x) => x.base.slice(2)));
        const square = tokens.some((x) => /^size-/.test(x.base)) || hs.some((x) => x.base.startsWith("h-") && sides.has(x.base.slice(2)));
        for (const x of [...hs, ...(sizeDeclarations.has(lit) ? [] : tokens.filter((y) => /^size-/.test(y.base)))]) {
          const group = square ? "square" : inControl(lit) ? "control" : "other";
          count(heights[group], x.base);
        }
        for (const base of motionWithoutEscape(lit)) {
          motion.add(base, l);
          count(motionByFile, path);
        }
      }
      // The lucide icons: each one imported, and the size of each use (`size={N}`, `size-N`, `h-N w-N`).
      for (const m of text.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']lucide-react["']/g)) {
        for (const part of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
          const [orig, local = orig] = part.split(/\s+as\s+/);
          distinctIcons.add(orig.replace(/Icon$/, ""));
          for (const { tag } of openingTags(text, local)) {
            const prop = /\bsize=\{?\s*["']?(\d+)/.exec(tag);
            const cls = /(?<![\w:-])(?:size|h)-(\d+(?:\.5)?|\[\d+px\])(?![\w-])/.exec(tag);
            const px = prop ? Number(prop[1]) : cls ? scalePx(cls[1]) : 24;
            count(iconSize, prop || cls ? px : "24 (default)");
          }
        }
      }
    }
  }
  // The uses of each size variant, outside the ui folder.
  for (const [name, decl] of Object.entries(variants)) {
    for (const { path, text } of files) {
      if (side(path) === "ui" || !isCode(path)) continue;
      for (const { tag } of openingTags(text, name)) {
        const v = /\bsize=["'{]+([\w-]+)/.exec(tag)?.[1] ?? "default";
        if (decl[v]) decl[v].uses += 1;
        else decl[v] = { px: null, uses: 1 };
      }
    }
  }
  const css = files.filter((a) => CSS.test(a.path));
  for (const { path, text } of css) {
    for (const selector of animationsWithoutEscape(text)) {
      motion.add(`css: ${selector}`, side(path));
      count(motionByFile, path);
    }
  }
  const shape = (m) => sorted(m);
  const iconSizes = shape(iconSize);
  return {
    files: files.length,
    looseValue: {
      total: value.sum() - overlapping.ui - overlapping.screen,
      ui: value.output().reduce((a, [, , d]) => a + d.ui, 0) - overlapping.ui,
      screen: value.output().reduce((a, [, , d]) => a + d.screen, 0) - overlapping.screen,
      byCategory: value.output(),
      worst: sorted(byFile).slice(0, 10).map(([c, n]) => [c, n, repeated.get(c) ?? []]),
    },
    palette: {
      total: palette.sum(),
      byUtility: palette.output(),
      byFamily: sorted(families),
      byFile: sorted(paletteByFile).slice(0, 10),
      inIdiom,
      idiom,
      whiteBlack: { total: whiteBlack.sum(), byClass: whiteBlack.output() },
    },
    alphaWithoutCss: tailwind === 3 ? { total: alpha.sum(), byClass: alpha.output() } : null,
    icons: sorted(icons),
    lucideIcons: {
      distinct: distinctIcons.size,
      sizes: iconSizes,
      offScale: iconSizes.filter(([px]) => ![14, 16, 18].includes(px)).reduce((a, [, n]) => a + n, 0),
    },
    fontSizes: sorted(sizes),
    radii: [...radii.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).map(([k, v]) => [k, v.n, v.px]),
    heights: { control: shape(heights.control), square: shape(heights.square), other: shape(heights.other), variants },
    motionWithoutEscape: { occurrences: motion.sum(), byType: motion.output(), files: sorted(motionByFile) },
  };
}

const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf-8"));
  } catch {
    return null;
  }
};

const major = (version) => Number(/(\d+)/.exec(String(version ?? ""))?.[1] ?? NaN);

/** The front stack: framework, Tailwind (version from the package; the config alone is a warning), shadcn and the components folder. */
export function stack(frontRoot) {
  const pkg = readJson(join(frontRoot, "package.json")) ?? {};
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  const framework = deps.next ? `next ${deps.next}` : deps.vite ? `vite ${deps.vite}` : deps["react-scripts"] ? `cra ${deps["react-scripts"]}` : "unknown";
  const tailwind = deps.tailwindcss ?? deps["@tailwindcss/vite"] ?? deps["@tailwindcss/postcss"] ?? null;
  const v = deps["@tailwindcss/vite"] || deps["@tailwindcss/postcss"] ? 4 : major(deps.tailwindcss);
  const twConfig = ["tailwind.config.ts", "tailwind.config.js", "tailwind.config.mjs", "tailwind.config.cjs"].find((f) => existsSync(join(frontRoot, f))) ?? null;
  const warnings = [];
  if (twConfig && !tailwind) warnings.push(`${twConfig} without the tailwindcss package in package.json: unknown version`);
  if (twConfig && v === 4) warnings.push(`${twConfig} in a v4 project: only counts if a sheet loads it with @config`);
  const shadcn = readJson(join(frontRoot, "components.json"));
  const uiFolder = ["src/components/ui", "components/ui", "app/components/ui"].map((p) => join(frontRoot, p)).find((p) => existsSync(p)) ?? null;
  const components = uiFolder ? readdirSync(uiFolder).filter((f) => /\.(tsx|jsx)$/.test(f) && !TEST.test(f)).map((f) => f.replace(/\.(tsx|jsx)$/, "")).sort() : [];
  return {
    react: deps.react ?? null,
    framework,
    store: Boolean(deps["@faststore/core"] || deps["@faststore/ui"] || Object.keys(deps).some((d) => d.startsWith("@vtex/") || d.startsWith("@wake"))),
    tailwind,
    tailwindVersion: Number.isFinite(v) ? v : null,
    tailwindV3: Number.isFinite(v) ? v === 3 : null,
    tailwindConfig: twConfig,
    warnings,
    shadcn: shadcn ? { style: shadcn.style ?? null, registries: Object.keys(shadcn.registries ?? {}) } : null,
    uiFolder: uiFolder ? relativeWithSlash(frontRoot, uiFolder) : null,
    components,
  };
}

/**
 * The sheets that someone cites: the file name appears in an `import`, an `@import` or a `<link>` (`./app.css?url`,
 * `@/app/globals.css`, `@import "theme.css"`). By name, and not resolving the path: the alias and convention of each
 * framework vary, and the token sheet that vanishes from the measurement costs more than the dead file that stays.
 */
export function reachableCss(files, front) {
  const texts = files.map((a) => a.text);
  const html = join(front, "index.html");
  if (existsSync(html)) texts.push(readFileSync(html, "utf-8"));
  const cited = new Set();
  for (const t of texts) for (const m of t.matchAll(/["'(]([^"'()\s]*?([\w.-]+\.s?css))(?:\?[^"')]*)?["')]/g)) cited.add(m[2]);
  return new Set(files.filter((a) => CSS.test(a.path) && cited.has(a.path.split("/").pop())).map((a) => a.path));
}

/**
 * The reference tokens of a project (`{ light, dark }`): the system ones (`data/tokens-wicomm.json`), with the brand
 * variables swapped for those of its theme (`design/theme/`, else the default). The brand color drift is measured
 * against the theme the project applied, not against a fixed brand.
 */
export function projectReference(root) {
  const system = readJson(join(HERE, "data", "tokens-wicomm.json"))?.variaveis;
  if (!system) return null;
  const brand = brandVariables(themeFolder(root));
  return { light: { ...system.claro, ...brand.light }, dark: { ...system.escuro, ...brand.dark } };
}

/** The project tokens against the reference ones (system + theme), the unused variables, `transparent` and the dark theme. */
export function projectTokens(sheets, code, configText = "", wicomm = projectReference(".")) {
  const decl = sheets.flatMap((f) => declarations(f.text));
  const ofTheme = (theme) => Object.fromEntries(decl.filter((d) => d.theme === theme).map((d) => [d.name, d.value]));
  const light = ofTheme("light");
  const dark = ofTheme("dark");
  const names = [...new Set(decl.map((d) => d.name))];
  const all = [...sheets.map((f) => f.text), ...code.map((c) => c.text), configText].join("\n");
  const used = new Set([...all.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  // Only `:root` and `.dark` come in: the v4 `@theme` is not read, and what it references by `var()` counts as use.
  const unused = names.filter((n) => !used.has(n));
  const differences = [];
  if (wicomm) {
    for (const [theme, vars] of [["light", light], ["dark", { ...light, ...dark }]]) {
      for (const [name, value] of Object.entries(vars)) {
        const theirs = wicomm[theme]?.[name];
        if (theirs === undefined) continue;
        const a = readColor(value, vars);
        const b = readColor(theirs, wicomm[theme]);
        // Only colors are compared: gradient, shadow and font change shape, not value.
        if (!a || !b) continue;
        if (a.hex !== b.hex || Math.abs(a.alpha - b.alpha) >= 0.01) differences.push({ theme, name, project: a && a.alpha === 1 ? a.hex : value, wicomm: theirs });
      }
    }
  }
  const hasDark = decl.some((d) => d.theme === "dark");
  const wired = /classList\.(?:add|toggle)\(\s*["']dark["']|setTheme|next-themes|ThemeProvider|data-theme|matchMedia\(\s*["']\(prefers-color-scheme/.test(code.map((c) => c.text).join("\n"));
  const byMedia = sheets.some((f) => /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/.test(f.text)) || /darkMode\s*:\s*["']media["']/.test(configText);
  return {
    declared: names.length,
    inRoot: Object.keys(light).length,
    unused,
    transparent: Object.entries({ ...light, ...dark }).filter(([, v]) => /^\s*transparent\s*$/i.test(v)).map(([k]) => k),
    differences,
    missing: wicomm ? Object.keys(wicomm.light).filter((n) => !(n in light)).length : null,
    darkTheme: !hasDark && !byMedia ? "absent" : wired || byMedia ? "reachable" : "declared",
    darkVariants: (all.match(/(?<![\w-])dark:[\w[!-]/g) ?? []).length,
  };
}

/** The Wicomm configuration in the project, if any: density, density by route and the color idiom. */
function wicommConfig(root) {
  let c;
  try {
    c = projectConfig(root);
  } catch {
    return null; // an unreadable config does not stop the measurement: it only loses the density and the idiom
  }
  if (!c.hasFile) return null;
  return { density: c.densidade ?? null, densityByRoute: c.densidadePorRota ?? null, idiom: c.guardas?.regras?.["o-carimbo-tem-forma"]?.idioma ?? null };
}

/** The complete measurement of a front. `idiom`: the color idiom, relative to the root (wins over the one in design/design-system.json). */
export function measureProject(root, folder = ".", { idiom } = {}) {
  const front = join(root, folder);
  const st = stack(front);
  // With `src/`, the framework folders beside it hold screens too (Next's `app/` and `pages/`, a shared `components/`).
  const folders = existsSync(join(front, "src")) ? ["src", "app", "pages", "components"] : [""];
  const all = folders.flatMap((f) => screenFiles(join(front, f))).map((c) => ({ path: relativeWithSlash(root, c), text: readFileSync(c, "utf-8") }));
  const logic = all.filter((a) => LOGIC.test(a.path));
  const screens = all.filter((a) => !LOGIC.test(a.path));
  const withClasses = logic.filter((a) => buildsClasses(a.text));
  const reachable = reachableCss(all, front);
  const deadCss = screens.filter((a) => CSS.test(a.path) && !reachable.has(a.path)).map((a) => a.path);
  const measured = [...screens.filter((a) => !deadCss.includes(a.path)), ...withClasses].sort((a, b) => a.path.localeCompare(b.path));
  const configText = st.tailwindConfig ? readFileSync(join(front, st.tailwindConfig), "utf-8") : "";
  const config = configText ? readTailwindConfig(configText) : null;
  const sheets = measured.filter((a) => CSS.test(a.path));
  const vars = Object.fromEntries(sheets.flatMap((f) => declarations(f.text)).filter((d) => d.theme === "light").map((d) => [d.name, d.value]));
  const version = st.tailwindVersion ?? 3;
  const radii = { ...RADIUS[version === 4 ? 4 : 3] };
  for (const [k, v] of Object.entries(config?.radii ?? {})) radii[k === "DEFAULT" ? "" : k] = toPx(v, vars);
  if (version === 4) for (const [k, v] of Object.entries(vars)) if (k.startsWith("--radius-")) radii[k.slice(9)] = toPx(v, vars);
  const wicomm = wicommConfig(root);
  // Relative to the root, where design/design-system.json lives: as the guard and the write-time warning read it.
  const finalIdiom = (idiom ?? wicomm?.idiom ?? null)?.replace(/^\.\//, "") ?? null;
  const uiFolder = st.uiFolder ? join(folder, st.uiFolder).split(sep).join("/").replace(/^\.\//, "") : null;
  const m = measure(measured, { uiFolder, idiom: finalIdiom, tailwind: st.tailwindVersion ?? (config ? 3 : null), withoutAlpha: config?.withoutAlpha ?? [], radii });
  // The uses of each component of the ui folder, counted outside it: by the main component (`command` → `<Command`), or
  // by the sum of the parts when the file does not export the main name.
  const outside = measured.filter((a) => !CSS.test(a.path) && !(uiFolder && a.path.startsWith(`${uiFolder}/`)));
  const uses = st.components.map((p) => {
    const text = readFileSync(join(front, st.uiFolder, `${p}${existsSync(join(front, st.uiFolder, `${p}.tsx`)) ? ".tsx" : ".jsx"}`), "utf-8");
    const exported = new Set([...text.matchAll(/export\s+(?:const|function)\s+([A-Z]\w*)/g)].map((x) => x[1]));
    for (const x of text.matchAll(/export\s*\{([^}]+)\}/g)) for (const n of x[1].split(",")) if (/^[A-Z]/.test(n.trim().split(/\s+as\s+/).pop())) exported.add(n.trim().split(/\s+as\s+/).pop());
    const main = p.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
    const names = exported.has(main) ? [main] : [...exported];
    const n = names.reduce((sum, name) => sum + outside.reduce((s, a) => s + (a.text.match(new RegExp(`<${name}(?=[\\s>/])`, "g")) ?? []).length, 0), 0);
    return [p, n];
  });
  return {
    root,
    folder,
    stack: { ...st, components: st.components },
    wicomm,
    ...m,
    componentsInUse: uses,
    read: { screens: screens.length - deadCss.length, logicWithClasses: withClasses.map((a) => a.path), unimportedCss: deadCss },
    theme: measureTheme(themeFolder(root)).name,
    tokens: projectTokens(sheets, measured.filter((a) => !CSS.test(a.path)), configText, projectReference(root)),
    tailwindConfig: config ? { file: st.tailwindConfig, fonts: config.fonts, colorsWithoutAlpha: config.withoutAlpha, radii: config.radii, motion: config.motion, darkMode: config.darkMode, plugins: config.plugins } : null,
  };
}

const lines = (pairs, empty = "—") => (pairs.length ? pairs.map(([k, v]) => `\`${k}\` ${v}`).join(" · ") : empty);
const withSide = (list) => (list.length ? list.map(([k, n, d]) => `\`${k}\` ${n} (ui ${d.ui} · screen ${d.screen})`).join(" · ") : "—");
const sumSide = (list, l) => list.reduce((s, [, , d]) => s + d[l], 0);

/** The report in markdown, to paste into the audit. */
export function toMarkdown(m) {
  const s = m.stack;
  const vs = m.looseValue;
  const al = m.heights;
  const variants = Object.entries(al.variants).map(([component, d]) => `\`${component}\` ${Object.entries(d).map(([k, v]) => `${k}${v.px !== null ? ` ${v.px}px` : ""} ×${v.uses}`).join(", ")}`);
  const t = m.tokens;
  const cfg = m.tailwindConfig;
  return [
    `## Drift numbers — ${m.folder}`,
    "",
    `- **Stack:** React ${s.react ?? "?"} · ${s.framework} · Tailwind ${s.tailwind ?? "absent"}${s.tailwindVersion ? ` (v${s.tailwindVersion})` : ""}${s.tailwindConfig ? ` · ${s.tailwindConfig}` : ""} · shadcn ${s.shadcn ? `style ${s.shadcn.style ?? "?"}` : "without components.json"}${s.warnings.length ? ` · **warning:** ${s.warnings.join("; ")}` : ""}`,
    `- **Density (design/design-system.json):** ${m.wicomm ? `${m.wicomm.density ?? "not declared"}${m.wicomm.densityByRoute ? ` · by route: ${Object.entries(m.wicomm.densityByRoute).map(([r, d]) => `\`${r}\` ${d}`).join(", ")}` : ""}` : "without design/design-system.json — decide per route (skill, step 2)"}`,
    `- **Files measured:** ${m.files} (${m.read.screens} screen and reachable CSS · ${m.read.logicWithClasses.length} \`.ts/.js\` that build classes${m.read.logicWithClasses.length ? `: ${m.read.logicWithClasses.slice(0, 8).map((c) => `\`${c}\``).join(", ")}` : ""})`,
    `- **CSS that nobody imports (outside the measurement):** ${m.read.unimportedCss.length ? m.read.unimportedCss.map((c) => `\`${c}\``).join(", ") : "none"}`,
    `- **Loose value:** ${vs.total} (ui ${vs.ui} · screen ${vs.screen}; a color inside a compound counts once in the total) — ${withSide(vs.byCategory)}`,
    `- **Worst files (and what repeats most):** ${vs.worst.length ? vs.worst.map(([c, n, rep]) => `\`${c}\` ${n}${rep.length ? ` (${rep.map(([k, x]) => `\`${k}\` ×${x}`).join(", ")})` : ""}`).join(" · ") : "—"}`,
    `- **Tailwind palette used directly (COR-05):** ${m.palette.total} (ui ${sumSide(m.palette.byUtility, "ui")} · screen ${sumSide(m.palette.byUtility, "screen")})${m.palette.idiom ? ` · in the color idiom \`${m.palette.idiom}\`: ${m.palette.inIdiom}, allowed` : " · no color idiom declared"} — by family: ${lines(m.palette.byFamily)} — by file: ${lines(m.palette.byFile)}`,
    `- **White and black used directly:** ${m.palette.whiteBlack.total} — ${withSide(m.palette.whiteBlack.byClass)}`,
    m.alphaWithoutCss ? `- **Color with alpha that generates no CSS (Tailwind v3):** ${m.alphaWithoutCss.total} — ${withSide(m.alphaWithoutCss.byClass.slice(0, 12))}` : `- **Color with alpha that generates no CSS:** does not apply (Tailwind ${s.tailwindVersion ?? "?"})`,
    `- **Icons by library (files that import):** ${lines(m.icons)} · **lucide:** ${m.lucideIcons.distinct} distinct; size per use: ${lines(m.lucideIcons.sizes.map(([k, n]) => [typeof k === "number" ? `${k}px` : k, n]))}; **outside 14/16/18: ${m.lucideIcons.offScale}** (CTRL-09)`,
    `- **Distinct font sizes:** ${m.fontSizes.length} — ${lines(m.fontSizes)}`,
    `- **Distinct radii:** ${new Set(m.radii.map(([, , px]) => px)).size} values in px, ${m.radii.length} classes — ${m.radii.map(([k, n, px]) => `\`${k}\` ${n}${px !== null && px !== undefined ? ` (${px}px)` : ""}`).join(" · ") || "—"}`,
    `- **Control height (CTRL-01):** ${al.control.length} distinct — ${lines(al.control)}`,
    `- **Size variants of the components (declared → uses outside the ui):** ${variants.join(" · ") || "—"}`,
    `- **Squares (icon, avatar: \`size-*\`, \`h-N w-N\`):** ${lines(al.square.slice(0, 10))}`,
    `- **Other heights (bar, area):** ${al.other.length} distinct — ${lines(al.other.slice(0, 12))}`,
    `- **Animation without escape (MOV-02):** ${m.motionWithoutEscape.occurrences} occurrences in ${m.motionWithoutEscape.files.length} files (\`transition-colors\` exempt; the escape in the same string) — ${withSide(m.motionWithoutEscape.byType.slice(0, 10))}${m.motionWithoutEscape.files.length ? ` — ${m.motionWithoutEscape.files.slice(0, 10).map(([c, n]) => `\`${c}\` ${n}`).join(", ")}` : ""}`,
    `- **Project tokens:** ${t.declared} variables (${t.inRoot} in \`:root\`), **${t.unused.length} unused**${t.unused.length ? ` (${t.unused.slice(0, 12).map((n) => `\`${n}\``).join(", ")}${t.unused.length > 12 ? "…" : ""})` : ""} · \`transparent\` (CONV-03): ${t.transparent.map((n) => `\`${n}\``).join(", ") || "none"} · different from the reference (system + theme ${m.theme ?? "default"}): ${t.differences.length}${t.differences.length ? ` (${t.differences.slice(0, 8).map((d) => `\`${d.name}\` ${d.theme} ${d.project} × ${d.wicomm}`).join(", ")}${t.differences.length > 8 ? "…" : ""})` : ""} · from the reference that the project does not have: ${t.missing ?? "?"}`,
    `- **Dark theme:** ${t.darkTheme}${t.darkTheme === "declared" ? " (there are dark variables, but nothing turns the theme on)" : ""} · \`dark:\` variants in the code: ${t.darkVariants}`,
    cfg
      ? `- **Tailwind config (\`${cfg.file}\`):** fonts ${lines(Object.entries(cfg.fonts))} · theme colors without \`<alpha-value>\`: ${cfg.colorsWithoutAlpha.length} · radii ${lines(Object.entries(cfg.radii))} · loose motion: ${cfg.motion.length ? cfg.motion.map((x) => `${x.where} ${x.type} \`${x.value}\``).join(", ") : "none"} · darkMode ${cfg.darkMode ?? "default"} · plugins ${cfg.plugins.join(", ") || "—"}`
      : "- **Tailwind config:** none",
    `- **Components in ${s.uiFolder ?? "(no ui folder)"} (uses outside it):** ${s.components.length} — ${m.componentsInUse.map(([p, n]) => `${p} ${n}`).join(", ") || "—"}`,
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
  const args = process.argv.slice(2);
  try {
    rejectUnknownFlags(args, ["--folder", "--idiom", "--json"]);
  } catch (e) {
    console.error(`[measure-drift] ${e.message}`);
    process.exit(2);
  }
  const withValue = new Set(["--folder", "--idiom"]);
  const root = args.find((a, i) => !a.startsWith("--") && !withValue.has(args[i - 1]));
  if (!root || !existsSync(root)) {
    console.error("usage: node measure-drift.mjs <project root> [--folder <front folder>] [--idiom <file>] [--json]");
    process.exitCode = 2;
  } else {
    const flag = (n) => (args.indexOf(n) >= 0 ? args[args.indexOf(n) + 1] : undefined);
    const m = measureProject(root, flag("--folder") ?? ".", { idiom: flag("--idiom") });
    process.stdout.write(args.includes("--json") ? JSON.stringify(m, null, 2) + "\n" : toMarkdown(m) + "\n");
  }
}
