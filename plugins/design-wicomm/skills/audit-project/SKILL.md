---
name: audit-project
description: Measures, read only, how far an existing React app strays from the base and saves the audit with numbers — drift (literal colors, arbitrary values, font sizes, radii, heights, icons, animation without an escape), the anatomy, the map of its components to the registry's and a per-axis score on the main screens. Use whenever someone asks to measure, count or score how far an existing app deviates, even without the word "audit" — "audit the project", "measure the drift", "how many literal colors / font sizes / loose values does this front have", "this old project doesn't follow the design system, measure the size of the problem", "per-axis score of the screens against the base", "list what's off-standard before migrating", `/design-wicomm:audit`. Call it before searching files, because it brings the scripts that measure. It changes nothing; the plan is `standardization-plan`, the screen critique is the `ui-critic` subagent, accessibility is `accessibility`. To audit the design system, use this one, not `design:design-system`.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# Auditing an existing project

Measures how far a React app strays from the base (`${CLAUDE_PLUGIN_ROOT}/base/`), with numbers and file:line, so `standardization-plan` can decide the slices. **Read only**: no installing, running a build, a codemod or writing in the audited project — the audit is saved **in the repository of whoever asked** (by default `docs/design/audit-YYYY-MM-DD.md`; if the audited project can only be read, save it outside and say where).

The heavy lifting goes to the `pattern-auditor` subagent (read only, clean context); you save the file with what it returns. If you **are** the `pattern-auditor`, take the measures below and return the text in the delivery format, without saving.

## 0. Stop if it isn't a React app

A FastStore, VTEX or Wake store is out of scope (Q627): say so and stop. The step 1 script tells you (`stack.store`).

## 1. Drift and contrast numbers (scripts)

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure-drift.mjs" <root> --folder <front> [--idiom <color idiom file>]
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure-contrast.mjs" <the stylesheet with the theme tokens, e.g. src/index.css> [--theme design/theme]
```

`measure-drift` gives, in markdown, separating the **ui folder** (the components) from the **screens** in each category:
- the **stack** (React, framework, the Tailwind version from the package — the system is v4 only, so v3 becomes the plan's first slice —, shadcn and the style) and the density from `design/design-system.json`, if any;
- what went into the measure: the screens, the CSS **reachable by import** (what nobody imports goes into a separate list) and the `.ts/.js` files that build classes (the color idiom usually lives in a `.ts`);
- **loose values by category** (literal color CONV-04, arbitrary and composite arbitrary value PRIN-06, loose duration and curve MOV-01, foreign icon CTRL-09) with the worst files and the most repeated value in each (50 uses of the same width call for a token, not 50 fixes);
- the **Tailwind palette used directly** (`text-zinc-700`, COR-05), by family and by file — outside the color idiom; the idiom comes from `design/design-system.json` (`guardas.regras.o-carimbo-tem-forma.idioma`) or from `--idiom`; with neither, everything counts and the file that concentrates the palette shows up at the top of the list;
- the **alpha color that generates no CSS** on Tailwind v3 (theme color `var(--x)` without `<alpha-value>`, opacity off the scale): it's a visible defect today and sizes the migration;
- **icons** (library, distinct ones and the size of each use against 14/16/18, CTRL-09), **font sizes**, **radii in px** (resolved through the config and `--radius`, with per-side radius), **control height** (CTRL-01: 26/30/36/44) apart from icon and bar, and the use of each **size variant** of the components;
- **animation without an escape** per occurrence (MOV-02: the escape in the same string, `transition-colors` exempt);
- the **project's tokens** against Wicomm's, the unused variables, `transparent` (CONV-03) and whether the **dark theme** is reachable;
- the **`tailwind.config`** (font, colors without alpha, loose motion) and the **components in the ui folder with their uses** (a component with 0 uses is a dead component).

Paste the whole output; `--json` is for comparing two audits. `measure-contrast` gives the COR-12 matrix (the ramp on the worst of the four backgrounds, each `x-foreground × x` pair, the focus ring) and COR-11 (the control outline), in both themes, with alpha composited: paste the table in the Contrast section.

## 2. What the script doesn't measure (the auditor measures by reading)

- **Contrast outside the tokens:** the script measures the tokens; what weighs outside them (a hand-made badge with the color at 15%, palette text on white) is measured with the functions in `${CLAUDE_PLUGIN_ROOT}/scripts/lib/contrast.mjs` (`readColor`, `over`, `ratio`). Text over glass, an image or a blob only in the browser: say you didn't measure it.
- **Shell** (CASCO-01): is there a sidebar? a header? a breadcrumb on detail screens (CASCO-03)? a single menu (CASCO-02)? where is the primary action?
- **Anatomy:** each route classified into an ANATOMY archetype (ARQ-01), in a *route · archetype · note* table. A route that fits none gets "none (closest: <archetype>)" and the note says what the closest one lacks: the plan needs an archetype to design the slice, and "none" alone doesn't give one.
- **Density:** from `design/design-system.json` (`densidade`, and `densidadePorRota` in a mixed app) or from the `density` section of the project's `DESIGN.md`: `node "${CLAUDE_PLUGIN_ROOT}/scripts/density.mjs" <root> --json` resolves both. Without it, decide **per route**, marking *assumed, to confirm*: a route behind a session, for someone who operates all day → `instrumento` (DENS-01); a route opened by a public link, for the customer or someone who comes now and then → `site` (DENS-02). Each screen's density decides whether the score is out of 30 or 35.
- **Messages:** where error, success, warning and wait live (MSG-01): a toast for everything? an error far from the block (MSG-04)? more than one band (MSG-02)?
- **Components:** each component in the ui folder (and the repeated ones outside it) mapped to the base component (ANATOMY, PECA-01): **same** · **equivalent** (different API) · **no match**. A **no match** or **equivalent** component declares the states it has (default, hover, focus, disabled, loading, error) and what it lacks against the base component: that's what the swap slice will have to cover.
- **Accessibility:** steps 2 to 7 of the `accessibility` skill (`${CLAUDE_PLUGIN_ROOT}/skills/accessibility/SKILL.md`) (keyboard, name, target, ARIA and required field, structure, announcement: ACES-01 to ACES-07) on the same 5 scored screens, with the count of each search and the high-weight findings with file:line. Contrast is already in the Contrast section.
- **Per-axis score** on the **5 most used screens** (ask which; with no answer, the 5 routes with the most code): the critique axes (skill `ui-critique`: six, and the seventh, site feel, on a site-density screen), from 0 to 5, with one line of evidence per axis. It's a sample: say so.
  - **Where the score comes from.** With the screen in view (a capture someone sent, or the app opened by whoever asked), the *Source* column says `screen`. Without it — the auditor only reads and has no browser —, the score comes **from reading the code** and the column says `code`: alignment, line wrapping and what fits in 1280px go unchecked, and the *What wasn't measured* section says so. A score without the *Source* column doesn't count.

## 3. The delivery (fixed format)

**The saved block stays in English.** Write the audit's headings, column names and labels (`Source`, `screen`, `code`) exactly as shown in the skill's format, whatever the user's language: it is saved into the project as a file. Only your message around it follows the user's language.

```markdown
# Wicomm audit — <project> (YYYY-MM-DD)
Base: <plugin base version> · Front: <folder> · Read only

## Summary            (3 to 5 lines: the size of the drift and what weighs most)
## Stack              (React, framework, Tailwind v3/v4, shadcn, icons)
## Drift numbers      (the measure-drift output)
## Contrast
## Shell
## Routes and archetypes (table; "none (closest: X)")
## Messages
## Components         (table: project component · base component · same/equivalent/no match · missing states)
## Accessibility      (count per ACES rule and the high-weight findings, on the sample screens)
## Per-screen scores  (table: screen · mode (instrumento | site) · source (screen | code) · hierarchy · density · consistency · noise · action · adherence · [site feel] · total/30 or /35)
## What wasn't measured, and why
```

End by proposing `standardization-plan` on this audit.
