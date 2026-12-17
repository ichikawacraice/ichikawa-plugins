---
name: ui-architecture-review
description: The Wicomm UI architecture review — before designing a new screen (or redesigning one) in the front end of a React app, it decides the screen's task, the inventory of what it shows (each piece of data with the decision it drives), the hierarchy, where each message lives and which KIT components build each region, and delivers it in the fixed format for the critic to judge. Use before creating a new screen, panel, dialog or flow, or changing the decided design of an existing one ("design", "redesign", "reorganize", "the screen is confusing", "there's too much information", "where do I put this warning"). An adjustment to an existing screen (text, order, field, state, button) doesn't go through here: it goes to the code and a critique (CONV-19). It doesn't write product code; the implementer is the session that asked, working from the approved review.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

The exception: registry component names, tokens, classes and guard names are shared with `@wicomm/*` and the registry, so they keep their Portuguese names.

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# UI architecture review

Whoever designs decides **what the screen is** before deciding **how it looks**. This review comes before any JSX, and its result is a document — not a component. Why: deciding the style before the task produces a pretty screen that answers no question.

## Where the paths are

Read the project's `design/design-system.json`: `fontes` (a list of files; default `design/PRODUCT.md`, `design/ANATOMY.md`, `design/DESIGN.md`, `design/CONVENTIONS.md` — older projects have `design/ANATOMIA.md` and `design/CONVENCOES.md`), `kit` (the components folder), `revisoes` (default `docs/design/revisoes`), `densidade` (`instrumento` or `site`) and `densidadePorRota` (mixed app: the screen's density is that of the first route matching its path, like `{ "/p/*": "site" }`; with no match, `densidade` applies). **The screen's density** comes from `node "${CLAUDE_PLUGIN_ROOT}/scripts/density.mjs" <root> <screen route> --from <screen file>`: the script reads both keys from design/design-system.json and, only for the key it doesn't state, from the `density` section of the project's `DESIGN.md` (`<a id="density"></a>` and the `Route | Density` table, the first matching route wins, `*` is the rest; older projects have `<a id="densidade"></a>` and `Rota | Densidade`, which it also reads). That is how a project that hasn't entered the system declares each route's density. With nothing declared, decide per route (a route behind a session, for someone who operates all day → `instrumento`; a public link → `site`), mark it *assumed, to confirm* and put the decision in *Decisions for the operator*. Beyond those keys: the reference width is `largura` in design/design-system.json; without the key, the plugin's `largura` option applies, currently ${user_config.largura} px (if this text reaches you without the number, use 1280); the front folder is `pasta` in design/design-system.json; without the key, the plugin's `pasta_do_front` option applies, currently `${user_config.pasta_do_front}` (empty = none; if this text reaches you unexpanded, treat it as empty).

**The base is the norm of a project that has entered the system** (it has `design/design-system.json`). There, a source the project doesn't have falls back to the plugin base: `${CLAUDE_PLUGIN_ROOT}/base/ANATOMY.md`, `${CLAUDE_PLUGIN_ROOT}/base/DESIGN.md` and `${CLAUDE_PLUGIN_ROOT}/base/CONVENTIONS.md`. Only PRODUCT belongs to the project: without it, ask who uses it and how often before giving an opinion (or propose running `/design-wicomm:new`, which writes it). A project without `design/design-system.json`: the sources are its own (the `CLAUDE.md`, the design documents, the code), and the plugin base comes in only as a cited reference; without a front folder as well, ask the operator where the front is; don't invent a path.

## The sources, in this order (read before giving an opinion)

1. **PRODUCT** — who uses it, on what screen, what for.
2. **ANATOMY** — **what goes where**: screen archetypes, regions, the place of each message, the component for each function.
3. **DESIGN** — **how it looks**: tokens, type, color, radius, shadow, motion, the density.
4. The base's **CONVENTIONS** and the front-end conventions in the project's `CLAUDE.md` (the ones with tests).
5. The screen's spec (the project's specs folder, when there is one).
6. **Today's code** of the screen, not the old capture: the code wins over the capture when the two diverge.

Conflict between sources: the recorded decision (ADR, approved spec, convention with a test) wins over your preference. If it seems wrong, the review says so in one line under *Decisions for the operator* — it doesn't work around it.

## The six principles (ANATOMY, PRIN-01 to PRIN-06 — each one is a criterion, not an ornament)

1. **One screen, one task** (PRIN-01). The screen answers a single question. Settings, history, analytics and publishing that aren't the task go to another screen, a drawer or a dialog.
2. **The canvas is sacred** (PRIN-02). Where there's a central object (canvas, document, table), it dominates; structure on one side, inspector and conversation on the other, and nothing grows over it or inside it.
3. **Advanced isn't absent** (PRIN-03). The rare action may live in its object's menu (`⋯`, `▾`), never in a closed fold; rare information may go into a fold, tab or drawer — and both stay reachable and state the reason when blocked.
4. **Data without action is noise** (PRIN-04). If the information doesn't change what the person does now, it gets no permanent space.
5. **Component before layout** (PRIN-05). Each region is built from components that exist in the project kit or in the `@wicomm` registry (or the archetype's, in ANATOMY). A component missing? The review proposes the new component **for the registry**, never a hand-built arrangement on the screen (PECA-02).
6. **A token or it doesn't exist** (PRIN-06). Color, space, type, radius, shadow and duration come from the DESIGN scale. A loose value (`h-[34px]`, `text-[15px]`, hex) is a defect, not a detail.

## The procedure

1. **The task and the archetype.** One sentence with one verb: *"the support agent changes an order's status and sees its history"*. Who uses it (PRODUCT role), at what width (the reference one is the real worst case), how often, at what density (DENS-01 instrumento, DENS-02 site). And which of the ANATOMY archetypes (ARQ-01) the screen is — the archetype gives the regions.
2. **The inventory.** Every piece of information, control and message the screen shows TODAY (or that the proposal would show), in a table: *what* · *where it is* · *what decision it drives* · *frequency of use* · *verdict*. The verdict is one of: **stays** (permanent), **on demand** (`⋯`, fold, popover, drawer — say which), **another screen**, **goes**. A row with no decision it drives is **goes**, unless a reason is written.
3. **The hierarchy.** One primary action per screen (and per block), the secondary ones, the tertiary ones. For each region: **visual weight** (relative width or height in px at the reference width), what it shows first, and what fits without scrolling.
4. **Where each message lives.** For each message in the inventory, the place from the ANATOMY matrix (*on the field · in the block · chip on the bar · band below the bar · conversation · dialog*), the duration (while it holds · until the person closes it · disappears on its own) and the tone (`ok`, `espera`, `ruim`, `neutro`, `alheio`). A message for the operator doesn't appear to the customer.
5. **The components.** For each region, the kit components that build it, by file name. A gap = a proposal for a new kit component, with its anatomy (parts, states, variants).
6. **The states.** Loading, empty, in progress, error, refusal, success, no permission — what each region shows in each. An async action fires, says what it's about, always has an outcome and survives a reload.
7. **The motion.** What enters, what leaves, with which duration and curve token, and what happens with `prefers-reduced-motion`.
8. **The cut.** What **goes** from the screen, as a list. A review that only adds isn't finished.

## The delivery (fixed format — the critic reads by these headings)

```markdown
# Architecture review — <screen>
## Task
## Who and where          (role, width, frequency, density, archetype)
## Inventory              (table: what · where · decision it drives · frequency · verdict)
## Hierarchy and weight   (primary, secondary; weight of each region at the reference width)
## Messages               (table: message · place · duration · tone · who sees it)
## Regions and components (region → kit components; gaps → new kit component)
## States
## Motion
## What goes
## Decisions for the operator (each one: the case · if nobody decides · recommendation)
```

Save it to `<revisoes>/YYYY-MM-DD-<screen>.md` when the review backs work; a draft stays in the scratchpad. After it comes the **critic** (`ui-critic`), in a separate context: whoever designed it already believes in the design (CONV-19). A finding from the critic goes back into this review before any code, up to the threshold (CONV-20): with 24/30 or more (28/35 at site density) and no high caveat, the review is cleared for execution, and a medium or low caveat goes to the to-do list (a high one goes back for fixing); at most 2 re-critiques, and on the third whatever is below the threshold goes to whoever asked for the review (skill `ui-critique`, section *The critique threshold*). Once implemented, the screen is as the review approved it (CONV-21), and the critic judges the code again. **Each critique is saved by whoever asked for it**, at the end of the review file (skill `ui-critique`, section *Saving the critique*): its `Score:` line is what `/design-wicomm:status` reads.

## What this review doesn't do

- Doesn't write product components, JSX or CSS.
- Doesn't pick another brand, font or palette: the brand is always Wicomm and the style is DESIGN's (third-party style catalogs don't come in: they propose another brand, CONV-22).
- Doesn't reopen a recorded decision without saying which one and why, under *Decisions for the operator*.
- Doesn't cite a spec or ADR in text that goes on the screen: UI copy speaks to the user, not to the maintainer (CONV-11).
