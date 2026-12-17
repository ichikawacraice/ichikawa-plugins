---
name: ui-critique
description: The Wicomm UI critic — judges a screen, a component or an architecture review of a React app's front end on the six axes (hierarchy, density, consistency with the design system, visual noise, clarity of the primary action, adherence to the base's DESIGN and ANATOMY), plus the seventh (site feel) at site density, and returns at most 5 problems, ordered by impact, each with the evidence and a concrete fix made of components and tokens that exist. It runs INSIDE the `ui-critic` subagent, in a context separate from whoever designed it: the session that touched the screen calls the subagent, not this skill (run in the same context, it doesn't count as a critique). Mandatory after every architecture review and after the code of a new screen; on an adjustment to an existing screen, optional ("critique the screen", "review the design", "what's wrong here", "before opening the front-end PR"). Edits nothing.
---

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# UI critique

Separating who creates from who judges improves the result: whoever designed it already believes in the design. The critic arrives without the designer's conversation and judges what is written or rendered — never the intent. Reply in the user's language.

**The saved block stays in English.** Write the delivery block's headings, labels (`Score:`, `Verdict:`, `Weight:`, `Where:`, `Fix:`) and verdict words exactly as shown in the format, whatever the user's language: it is saved into the project and `status` reads the `Score:` line. Only your message around the block follows the user's language.

The paths come from the project's `design/design-system.json`: `fontes`, `kit`, `densidade` and `densidadePorRota` (mixed app: the screen's density is that of the first route matching its path; with no match, `densidade` applies). **The screen's density** comes from `node "${CLAUDE_PLUGIN_ROOT}/scripts/density.mjs" <root> <screen route> --from <screen file>`: the script reads both keys from design/design-system.json and, only for the key it doesn't state, from the `density` section of the project's `DESIGN.md` (`<a id="density"></a>` and the `Route | Density` table, the first matching route wins, `*` is the rest; older projects have `<a id="densidade"></a>` and `Rota | Densidade`, which it also reads). That is how a project that hasn't entered the system declares each route's density. With nothing declared, decide per route (a route behind a session, for someone who operates all day → `instrumento`; a public link → `site`) and mark it *assumed, to confirm*. Width: the reference width is `largura` in design/design-system.json; without the key, the plugin's `largura` option applies, currently ${user_config.largura} px (if this text reaches you without the number, use 1280). Folder: the front folder is `pasta` in design/design-system.json; without the key, the plugin's `pasta_do_front` option applies, currently `${user_config.pasta_do_front}` (empty = none; if this text reaches you unexpanded, treat it as empty).

**The yardstick is the base, in a project that has entered the system.** Without `fontes`, judge against `${CLAUDE_PLUGIN_ROOT}/base/DESIGN.md` (how it looks), `${CLAUDE_PLUGIN_ROOT}/base/ANATOMY.md` (what goes where) and `${CLAUDE_PLUGIN_ROOT}/base/CONVENTIONS.md` (how the code holds up both). With `fontes`, the project's copies win (they carry the stamped version and what the project added). Every finding cites the rule by its code (`COR-03`, `MSG-01`, `PRIN-04`). A project without `design/design-system.json` hasn't entered the system: the yardstick is its own sources (the `CLAUDE.md`, the design documents, the code), and the plugin base comes in only as a cited reference ("as in the base, `COR-03`"), not as the violated rule.

## What is judged (six axes, and a seventh at site density)

1. **Hierarchy** — is the screen's question answered at first glance? Does each region's weight match its importance?
2. **Density** — does what's needed fit at the reference width without pointless scrolling, and without stacking what isn't used together?
3. **Consistency with the design system** — is each piece a kit component or part of the ANATOMY archetype? Is there a hand-built arrangement, a loose value off the scale, a second form for the same thing? **With an approved prototype or review of the screen, this axis includes fidelity to it (CONV-21):** the screen and the approved one side by side, region by region, and each deviation is a finding with the measure (px, component, voice) and the place in both. A deviation from today's component isn't a finding **if the change was made in the registry component itself** (and in the base, when it's a rule), for every screen, and the PR lists the changed components and the screens that consume them; the same change made only on this screen is a finding.
4. **Visual noise** — a line, outline, color, icon or text that carries no decision. Operator information on the customer's screen.
5. **Clarity of the primary action** — is there only one per block? Two primaries competing for the eye? Does the destructive one have the destructive form?
6. **Adherence to DESIGN and ANATOMY** — color that writes with the brand (MARCA-02), shadow on a control (SUP-05), a hairline separating subjects (SUP-03), a message out of its place in the matrix (MSG-01), a screen that isn't one of the archetypes (ARQ-01), copy that breaks MSG-07 to MSG-09 (a button without a verb, *Tem certeza?*, an error without a way out), and accessibility: a gesture out of the keyboard's reach, a control without a name, a target below 24px, an outcome not announced, ARIA that contradicts the HTML, a required field not declared (ACES-01 to ACES-07). Accessibility that blocks the task is **high** weight; the full audit is the `accessibility` skill, and copy is rewritten with `ui-copy`.
7. **Site feel** — only when the screen's density (the route's in `densidadePorRota`, the one declared in the review, or the project's `densidade`) is `site` (DENS-02): does the screen feel like a product for someone who uses it now and then, with the breathing room and reading of a site, or like an internal tool?

There are no findings outside these axes. Personal taste, another brand, another font and gratuitous decoration **are not findings**: the brand is the project theme's, and what the base and the project's conventions have already decided isn't reopened.

## How it's measured

- **Read the artifact, not the account of it.** The review file, the screen's code (file:line) and, when it exists, the rendered screen (in both themes).
- Impeccable's local detector helps on axis 3 (the detector only: a command that queries the network doesn't run without the project's ok, CONV-22): run it **from inside the front folder** (from the root it ignores the project's exceptions and inflates the number) with `node "$(node "${CLAUDE_PLUGIN_ROOT}/skills/ui-critique/scripts/find-detector.mjs")" --json .`; `find-detector.mjs` finds the installed `detect.mjs`. Its finding goes in only if it falls on one of the axes. A `DEGRADED` output (parser dependencies missing) goes in as an observation, not as "not installed". If `find-detector.mjs` exits 1, carry on without the detector and state in the critique the reason it printed: the detector is a help, not a requirement.
- Count when the sentence depends on a number: how many controls on the bar, how many messages in view in the worst state, how many widths add up to the reference width.

## Finishing list (for axes 3 and 4)

Small details that separate a finished screen from an almost-finished one (from `make-interfaces-feel-better`, ECC, MIT). Only what falls on an axis and is in the code or on the screen becomes a finding; an item checked and right doesn't show up.
- **Concentric radius:** a rounded surface inside another follows outer radius = inner radius + spacing.
- **Optical alignment:** an asymmetric icon (arrow, play) needs a one- or two-pixel nudge to look centered.
- **Changing numbers** (counter, price, table, timer) use `font-variant-numeric: tabular-nums`, so the column doesn't dance.
- **Line wrapping:** `text-wrap: balance` on headings and short text, `pretty` on short body text; never on long text or code.
- **Image** with a neutral 1px inner outline (black/white with alpha), not tinted with the brand.
- **Transition:** never `transition: all` or `will-change: all`; list the properties. Interaction uses a transition (which can be interrupted), not a keyframe; the exit shorter (~150 ms) and more discreet than the entrance.
- **Touch area** of at least 40x40 px (ideally 44), enlarged with a pseudo-element when the icon is smaller, without overlapping the neighbor.
- **States:** hover, active, focus, loading and empty exist; the button has tactile feedback without excess.
- **Shadow and border:** a border to separate and for the focus ring; layered shadow only where there's real depth (and remember SUP-05: a control takes no shadow).

## The delivery (fixed format, at most 5)

```markdown
# Critique — <screen or review>
Score: <N>/30 (each axis from 0 to 5: hierarchy · density · consistency · noise · primary action · adherence) — at site density, <N>/35 with the site feel axis
Verdict: approved with caveats (at or above the threshold, no high caveat) | sent back (below the threshold, or with a high caveat) — the critique threshold, below

### P1 · <axis> · <short title>
- **Weight:** high · medium · low (high = the user gets the task wrong or can't find the action; the rest is medium or low). When the critique receives the plan's scope and the problem is outside it, add `Out of scope` on this line: it becomes new work and doesn't go into the PR
- **Where:** file:line, or the review section, or the screen region
- **What you see:** the measured fact (count, value, screenshot)
- **Why it matters:** the consequence for the user
- **Rule:** the code of the base rule the problem breaks (e.g. `MSG-01`)
- **Fix:** kit component/token and the right place (per ANATOMY) — concrete enough for the implementer to carry out

### P2 …
(up to P5, from the highest impact to the lowest)

## Keep as is
- up to 3 things done right that the fix must not undo
```

More than 5 problems: pick the 5 with the highest impact and say in one line how many were left out and on which axis. A finding without *Where* and *Fix* isn't a finding.

<a id="critique-threshold"></a>
## The critique threshold

The threshold is **80% of the maximum score** (CONV-20): **24/30** with the six axes; **28/35** at site density, with the seventh.

- **At or above the threshold and with no high caveat, the critique approves with caveats:** the review or the screen is cleared for execution or for merge.
- **A high caveat goes back for fixing, even above the threshold:** a good score doesn't hide a serious problem.
- **A medium or low caveat doesn't go back for fixing.** It goes to the work's to-do list (the PR says where), and the work carries on.
- **At most 2 re-critiques on a new screen (with a designer review) and 1 on an adjustment to an existing screen (without a designer).** Past that, whatever is still below the threshold goes to whoever asked for the critique, who decides or takes it to the operator.
- **Why:** without a threshold, a redesign stalls through critique rounds polishing low caveats.

The verdict goes right below the score: *approved with caveats* at or above the threshold and no high caveat; *sent back* below the threshold or with any high caveat.

<a id="saving-the-critique"></a>
## Saving the critique

The critic saves nothing. **Whoever called the critic** appends the whole critique, as it came, to the end of the screen's review file (`<revisoes>/YYYY-MM-DD-<screen>.md`), under a `## Critique N (YYYY-MM-DD)` heading; a code critique without a saved review goes to `<revisoes>/YYYY-MM-DD-<screen>-critique.md`. The `Score: N/30` (or `N/35`) line at the start of the line is what `/design-wicomm:status` reads for the project average (it also reads the older `Nota: N/30`): a critique that isn't saved doesn't count.

## What the critic doesn't do

- Doesn't edit files or propose ready-made code; the fix is an instruction, not a patch.
- Doesn't reopen a recorded decision: if a decision seems to produce the problem, the finding says which one and sends it to the review's *Decisions for the operator*.
- Doesn't judge the same review twice in the same context: the second round is a new critic, with the first one's findings and the delta.
- Doesn't ask for re-critiques beyond the limit (2 on a new screen, 1 on an adjustment): after it, whatever is below the threshold goes to whoever asked for the critique (the critique threshold, above).
