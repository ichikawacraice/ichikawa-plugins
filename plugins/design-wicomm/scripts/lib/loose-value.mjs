/**
 * **What counts as a loose value in a screen (CONV-04, PRIN-06, MOV-01, COR-05, CTRL-09).** Used by `measure-drift`.
 *
 * A line that declares a token (`--name: #fff`) is not a loose value: it is where the value lives.
 */

/** Each pattern: what it matches, what it is called in the report and the base rule that forbids it. */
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

/** A line that declares a CSS variable: it is where the token lives, not a loose value. */
const DECLARES_TOKEN = /^\s*--[\w-]+\s*:/;

/**
 * The findings of the text: `[{ name, rule, value }]`, without repeating the same value. `inIdiom`: the text is the
 * color idiom one, where the palette lives by rule (COR-05).
 */
export function findings(text, { inIdiom = false } = {}) {
  const seen = new Map();
  for (const line of String(text ?? "").split("\n")) {
    if (DECLARES_TOKEN.test(line)) continue;
    for (const p of PATTERNS) {
      for (const m of line.matchAll(p.re)) seen.set(`${p.rule}\0${m[0]}`, { name: p.name, rule: p.rule, value: m[0] });
    }
    if (!inIdiom) for (const m of line.matchAll(DIRECT_PALETTE)) seen.set(`COR-05\0${m[0]}`, { name: "direct palette", rule: "COR-05", value: m[0] });
    for (const m of line.matchAll(FOREIGN_ICON)) seen.set(`CTRL-09\0${m[1]}`, { name: "icon from another library", rule: "CTRL-09", value: m[1] });
  }
  return [...seen.values()];
}
