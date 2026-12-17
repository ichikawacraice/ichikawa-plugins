#!/usr/bin/env node
/**
 * **With `bloqueio` on, the turn waits once for the UI critic.**
 *
 * Opt-in (Q13): does nothing unless `bloqueio: true` is in `design/design-system.json`. Two events:
 *
 *   - `PostToolUse` (matcher `Agent|Task`): when the subagent is the `ui-critic`, stores the snapshot it saw.
 *   - `Stop`: if the screens changed since that snapshot, holds the turn **once per snapshot** with the reason; the
 *     second stop (`stop_hook_active`), or the same snapshot again, passes. A reminder with weight, never a prison.
 *
 * **The snapshot is the screen work, not a diff against a HEAD** (Izanagi `scripts/guarda-de-design.mjs`): the `+`/`-`
 * lines of the screen files from `merge-base HEAD origin/HEAD` to the working tree, without `@@` or context, plus the
 * untracked screen files. Rebase, pull or committing what was already dirty do not change it. `''` = no screen work.
 *
 * The state is `<git common dir>/design-wicomm-critique.json`, keyed by the worktree root: one file for every worktree,
 * outside all of them.
 *
 * **An error never holds the turn:** unreadable event or config, no git, no `origin/HEAD`, git past its deadline, state
 * that cannot be read or written: exit 0 with nothing on stdout, the message on stderr.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isBlocking, projectScreens } from "./config.mjs";

export const STATE_FILE = "design-wicomm-critique.json";

/** At most five git calls per event (root, merge-base, diff, ls-files, common dir): 5 × 1.5 s stays under the 10 s hook timeout. */
const git = (cwd, args) =>
  execFileSync("git", ["-C", cwd, ...args], { encoding: "utf-8", timeout: 1_500, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });

/** The screen globs as git pathspecs (`!x` excludes). */
export const pathspecs = (globs) => globs.map((g) => (g.startsWith("!") ? `:(exclude,glob)${g.slice(1)}` : `:(glob)${g}`));

/** Only what the work is: the file header and the lines that go in and out. */
export const normalizeDiff = (diff) =>
  diff.split("\n").filter((l) => /^(diff --git |\+|-)/.test(l) && !/^(\+\+\+|---) /.test(l)).join("\n");

/** sha256 of the screen work of this worktree, or `''` when there is none. Throws when git cannot say. */
export function snapshot(root) {
  const screens = projectScreens(root);
  if (!screens) return "";
  const specs = pathspecs(screens.visual);
  const base = git(root, ["merge-base", "HEAD", "origin/HEAD"]).trim();
  const work = normalizeDiff(git(root, ["diff", "--no-color", "--no-ext-diff", "-U0", base, "--", ...specs]));
  const untracked = git(root, ["ls-files", "--others", "--exclude-standard", "--", ...specs]).split("\n").filter(Boolean).sort();
  if (!work && untracked.length === 0) return "";
  const hash = createHash("sha256").update(work);
  for (const file of untracked) {
    hash.update(`\0${file}\0`);
    try {
      hash.update(readFileSync(join(root, file)));
    } catch {
      hash.update("<unreadable>");
    }
  }
  return hash.digest("hex");
}

const stateFile = (root) => join(git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim(), STATE_FILE);

/** The state: `{}` when missing; anything but a JSON object throws. */
function readState(file) {
  if (!existsSync(file)) return {};
  const parsed = JSON.parse(readFileSync(file, "utf-8"));
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${file} is not an object`);
  return parsed;
}

const REASON =
  "The screens changed since the ui-critic last saw them, and `bloqueio` is on in design/design-system.json. " +
  "Before ending, run the ui-critic agent on the current screens (in its own context), or say in one line why this change needs no critique. " +
  "This hold comes once per snapshot.";

/** The output for stdout, or `null` to let things go. Throws on any error; `main` turns that into "let it go". */
export function decide(event) {
  const name = event?.hook_event_name;
  if (name === "Stop" && event.stop_hook_active) return null;
  const isCritic = name === "PostToolUse" && String(event?.tool_input?.subagent_type ?? "").endsWith("ui-critic");
  if (name !== "Stop" && !isCritic) return null;
  const root = git(event?.cwd || process.cwd(), ["rev-parse", "--show-toplevel"]).trim();
  if (!isBlocking(root)) return null;
  const now = snapshot(root);
  const file = stateFile(root);
  if (isCritic) {
    let state;
    try {
      state = readState(file);
    } catch {
      state = {}; // recording a critique holds nothing, so a broken state is simply replaced
    }
    state[root] = { ...state[root], critiqued: now };
    writeFileSync(file, JSON.stringify(state));
    return null;
  }
  if (!now) return null;
  const state = readState(file);
  const mine = state[root] && typeof state[root] === "object" ? state[root] : {};
  if (now === mine.critiqued || now === mine.held) return null;
  state[root] = { ...mine, held: now };
  writeFileSync(file, JSON.stringify(state)); // before the hold: a state that cannot be written never holds twice
  return { decision: "block", reason: REASON };
}

export function main(input) {
  try {
    const decision = decide(JSON.parse(input));
    if (decision) process.stdout.write(JSON.stringify(decision));
  } catch (e) {
    console.error(`[critique-gate] ${e?.message ?? e}`);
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
