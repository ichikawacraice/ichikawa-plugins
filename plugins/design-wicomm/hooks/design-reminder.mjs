#!/usr/bin/env node
/**
 * **The design process reminder, on the prompt.** `UserPromptSubmit` hook of the `design-wicomm` plugin.
 *
 * If the prompt is about design and the project says where the front is (`visual` or `pasta` in
 * `design/design-system.json`, or the `pasta_do_front` option), it injects one line of context: a new screen goes
 * through the `designer` before the code and through the `ui-critic` after it; an adjustment to a screen that already
 * exists goes straight to the code, with the critique optional (CONV-19).
 *
 * **It only reminds.** It does not deny a tool, hold the turn or write state. `lembrete: false` in the project file
 * turns it off. An error never traps: it exits 0 with no output and the message goes to stderr.
 */
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { projectScreens } from "./config.mjs";

/**
 * A prompt that talks about design. Wide on purpose: the cost of one extra reminder is one line. Operators write in
 * their own language, so the Portuguese words stay next to the English ones.
 */
export const DESIGN_PROMPT =
  /\b(design|ui|ux|layout|visual|screens?|interface|components?|animation|transition|hierarchy|density|panel|buttons?|colou?rs?|typography|spacing|redesign\w*|tela|telas|componente|componentes|anima[çc][ãa]o|transi[çc][ãa]o|hierarquia|densidade|painel|bot[ãa]o|cores?|tipografia|espa[çc]amento|redesenh\w*|desenh\w*)\b/i;

export const reminderText = (hasFile) =>
  "Design request on the front. **New screen** (route, view, tab, panel, dialog that did not exist) or redesign: before the code, " +
  "the `designer` agent runs the architecture review (skill `ui-architecture-review`); after the code, the `ui-critic` " +
  "judges in a separate context — mandatory for a new screen. **Adjustment to a screen that already exists** (text, order, field, state, button): " +
  "goes straight to the code, no designer; the critique is optional. Only the screen text: skill `ui-copy`. " +
  "Accessibility: skill `accessibility`. " +
  (hasFile
    ? "Sources: those in `fontes` of `design/design-system.json` (or `design/wicomm.json`); without them, the plugin base."
    : "This project has no `design/design-system.json`: the sources are its own, and the plugin base comes in as a reference (`/design-wicomm:new` or `/design-wicomm:audit` put it into the system).");

/** The reminder, or `null`. `ctx.screens(cwd)` is replaceable in tests. */
export function decide(event, ctx = { screens: (r) => projectScreens(r) }) {
  if (event?.hook_event_name !== "UserPromptSubmit") return null;
  if (!DESIGN_PROMPT.test(String(event?.prompt ?? ""))) return null;
  const screens = ctx.screens(event?.cwd || process.cwd());
  if (!screens || screens.project?.lembrete === false) return null;
  return { hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: reminderText(Boolean(screens.project?.hasFile)) } };
}

export function main(input) {
  try {
    const decision = decide(JSON.parse(input));
    if (decision) process.stdout.write(JSON.stringify(decision));
  } catch (e) {
    console.error(`[design-reminder] ${e?.message ?? e}`);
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
