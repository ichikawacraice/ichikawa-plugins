#!/usr/bin/env node
/**
 * **The cheap warning at write time: loose value and icon from another library.**
 *
 * `PreToolUse` hook (`Edit|Write|MultiEdit`) of the `design-wicomm` plugin. When the new text of a screen file carries
 * what the base forbids — a literal color (`#hex`, `rgb(…)`), an arbitrary Tailwind value (`text-[15px]`, `h-[34px]`,
 * `z-[60]`), a loose duration or curve (`duration-200`, `ease-in-out`), a palette class used directly outside the color
 * idiom (`text-zinc-700`, COR-05), an icon that is not `lucide-react` or a raw `<img>` outside the kit (EST-01) — it
 * returns an `additionalContext` with the finding and the rule (CONV-04, PRIN-06, MOV-01, COR-05, CTRL-09, EST-01).
 * **By default it warns and does not deny:** the write follows the normal permission flow; what rejects is the CI guard (`@wicomm/guardas`, with a ratchet). With
 * `bloqueio: true` in the project (Q13), the same finding denies the write, with the finding as the reason.
 *
 * Screen file = `visual` of the configuration (`design/design-system.json`, or the front folder). Outside it, silent.
 * A line that declares a token (`--name: #fff`) is not a loose value: it is where the value lives. `valorSolto: false`
 * in the project turns the warning off; `valorSolto.ignorar` (globs) lists the local exceptions with a reason (CONV-04).
 *
 * An error never traps the write: it exits 0 with no decision and the message goes to stderr.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isBlocking, isScreenCode, projectConfig, projectScreens } from "./config.mjs";

/** Each pattern: what it matches, what it is called in the warning and the base rule that forbids it. */
export const PATTERNS = [
  { name: "literal color", rule: "CONV-04", re: /(?<![\w&/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g },
  // `(?<![A-Za-z])` and not `\b`: inside an arbitrary value the function comes after `_` (`shadow-[0_2px_rgba(…)]`), and
  // `_` is a letter to `\b`.
  { name: "literal color", rule: "CONV-04", re: /(?<![A-Za-z])(?:rgba?|hsla?|oklch|oklab)\(\s*[\d.]/g },
  { name: "arbitrary value", rule: "PRIN-06", re: /(?<![\w-])-?[a-z][\w:-]*-\[(?:-?\d*\.?\d+)(?:px|rem|em|%|vh|vw|dvh|ms|s)?\]/g },
  { name: "loose duration", rule: "MOV-01", re: /(?<![\w-])(?:duration|delay)-\d+(?![\w-])/g },
  { name: "loose curve", rule: "MOV-01", re: /(?<![\w-])ease-(?:linear|in|out|in-out)(?![\w-])/g },
];

/**
 * A Tailwind palette class used directly (`text-zinc-700`, `hover:bg-emerald-500/10`): the voice color comes from the
 * color idiom, a single file (COR-05); outside it, it is drift. Group 2 is the family.
 */
export const DIRECT_PALETTE =
  /(?<![\w-])!?-?(bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|divide|placeholder|decoration|accent|caret|shadow)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|[1-9]00|950)(?:\/(?:\d+|\[[^\]]+\]))?(?![\w-])/g;

/** An icon library that is not the base one (CTRL-09: `lucide-react`). */
export const FOREIGN_ICON = /from\s+['"]((?:react-icons|@heroicons|@fortawesome|@mui\/icons-material|@tabler\/icons|@phosphor-icons|phosphor-react|react-feather|@radix-ui\/react-icons|@iconify|lucide(?!-react))[^'"]*)['"]/g;

/**
 * A raw image (EST-01): the `<img>` tag, or the same element by call (`createElement('img')`, `jsx("img")`, `h(`img`)`).
 * The kit's `Imagem` pulses until it arrives and declares the failure; a raw one stays mute. Same patterns as the
 * `imagem-em-todo-lugar` guard of `@wicomm/guardas`.
 */
export const RAW_IMAGE = [/<img(?=[\s/>]|$)/, /\b(?:createElement|jsxs?|jsxDEV|h)\(\s*(['"`])img\1/];

/**
 * Whether this file may draw a raw `<img>`, as the guard says: the kit itself (`guardas.kit`) and the components in
 * `guardas.regras["imagem-em-todo-lugar"].permitidos` (paths relative to `guardas.componentes`). Without the keys, the
 * guard defaults of an app with and without `src/`. `rel`: the file path relative to the root, with `/`.
 */
export function rawImageAllowed(project, rel) {
  const g = project?.guardas ?? {};
  const kits = typeof g.kit === "string" ? [g.kit] : ["src/components/ui", "components/ui"];
  if (kits.some((k) => rel.startsWith(`${k.replace(/\/$/, "")}/`))) return true;
  const allowed = g.regras?.["imagem-em-todo-lugar"]?.permitidos;
  if (!Array.isArray(allowed)) return false;
  const bases = typeof g.componentes === "string" ? [g.componentes] : ["src/components", "components"];
  return allowed.some((c) => typeof c === "string" && bases.some((b) => posix.join(b, c) === rel));
}

/** A line that declares a CSS variable: it is where the token lives, not a loose value. */
const DECLARES_TOKEN = /^\s*--[\w-]+\s*:/;

/** The text the tool is going to write. */
export function newText(input) {
  if (!input || typeof input !== "object") return "";
  if (typeof input.content === "string") return input.content;
  if (typeof input.new_string === "string") return input.new_string;
  if (Array.isArray(input.edits)) return input.edits.map((e) => (typeof e?.new_string === "string" ? e.new_string : "")).join("\n");
  return "";
}

/**
 * The project color idiom file: the `idioma` of the `o-carimbo-tem-forma` guard in `design/design-system.json` (the
 * same one the guard reads), relative to the root. Without the key, none: every palette class is a warning.
 */
export const colorIdiom = (project) => {
  const v = project?.guardas?.regras?.["o-carimbo-tem-forma"]?.idioma;
  return typeof v === "string" && v ? v.replace(/^\.\//, "") : null;
};

/**
 * The findings of the text: `[{ name, rule, value }]`, without repeating the same value. `inIdiom`: the text is the
 * color idiom one, where the palette lives by rule (COR-05). `imageAllowed`: the file may draw a raw `<img>` (EST-01).
 */
export function findings(text, { inIdiom = false, imageAllowed = false } = {}) {
  const seen = new Map();
  for (const line of String(text ?? "").split("\n")) {
    if (DECLARES_TOKEN.test(line)) continue;
    for (const p of PATTERNS) {
      for (const m of line.matchAll(p.re)) seen.set(`${p.rule}\0${m[0]}`, { name: p.name, rule: p.rule, value: m[0] });
    }
    if (!inIdiom) for (const m of line.matchAll(DIRECT_PALETTE)) seen.set(`COR-05\0${m[0]}`, { name: "direct palette", rule: "COR-05", value: m[0] });
    for (const m of line.matchAll(FOREIGN_ICON)) seen.set(`CTRL-09\0${m[1]}`, { name: "icon from another library", rule: "CTRL-09", value: m[1] });
    // shortcut: line by line like the rest of this hook, so an `<img` inside a comment warns too; the CI guard strips comments.
    if (!imageAllowed && RAW_IMAGE.some((re) => re.test(line))) seen.set("EST-01", { name: "raw image", rule: "EST-01", value: "<img>" });
  }
  return [...seen.values()];
}

/** The warning, or `null`. `ctx`: `{ root(cwd), config(root), project(root) }`, replaceable in tests. */
export function decide(event, ctx) {
  if (event?.hook_event_name !== "PreToolUse") return null;
  const path = event?.tool_input?.file_path;
  if (typeof path !== "string" || !path) return null;
  const root = ctx.root(event?.cwd || process.cwd());
  if (!root) return null;
  const config = ctx.config(root);
  if (!config) return null;
  const project = ctx.project(root);
  if (project?.valorSolto === false) return null;
  if (!isScreenCode(path, config.visual)) return null;
  const ignore = Array.isArray(project?.valorSolto?.ignorar) ? project.valorSolto.ignorar.filter((g) => typeof g === "string") : [];
  if (ignore.length > 0 && isScreenCode(path, ignore)) return null;
  const idiom = colorIdiom(project);
  const rel = relative(root, resolve(root, path)).split(sep).join("/");
  const inIdiom = Boolean(idiom) && rel === idiom;
  const list = findings(newText(event.tool_input), { inIdiom, imageAllowed: rawImageAllowed(project, rel) });
  if (list.length === 0) return null;
  const shown = list.slice(0, 8).map((a) => `\`${a.value}\` (${a.name}, ${a.rule})`).join("; ");
  const rest = list.length > 8 ? ` and ${list.length - 8} more` : "";
  const text =
    `Loose value in the screen being written (${path.split(sep).join("/").split("/").pop()}): ${shown}${rest}. ` +
    "The base asks for a token: color, space, type, radius, shadow and duration come from the DESIGN scale, the voice color comes from the color idiom (COR-05), icons only from `lucide-react`, and an image through the kit's `Imagem` (EST-01). " +
    "Swap in the token; if the scale does not have the value, it goes into the token with a reason (or into the local exception `valorSolto.ignorar` of design/design-system.json). ";
  if (isBlocking(root, project)) {
    return {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `${text}The write is denied: \`bloqueio\` is on in design/design-system.json.`,
      },
    };
  }
  return { hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: `${text}This is a warning: the CI guard is what rejects.` } };
}

function gitRoot(cwd) {
  try {
    return execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf-8", timeout: 1_500, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

export function main(input) {
  let event;
  try {
    event = JSON.parse(input);
  } catch (e) {
    console.error(`[loose-value] unreadable event: ${e.message}`);
    return 0;
  }
  try {
    const decision = decide(event, { root: gitRoot, config: (r) => projectScreens(r), project: (r) => projectConfig(r) });
    if (decision) process.stdout.write(JSON.stringify(decision));
  } catch (e) {
    console.error(`[loose-value] ${e?.message ?? e}`);
  }
  return 0;
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  process.exitCode = main(readFileSync(0, "utf-8"));
}
