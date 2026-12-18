---
name: design-system
version: 1.8.0
description: The front-end engineering conventions of the system's React apps — what the code does so the design direction and the anatomy stay true.
---

# Front-end conventions

> [`DESIGN.md`](DESIGN.md) says how the screen looks and [`ANATOMY.md`](ANATOMY.md) says what goes where. This file says **how the code holds up both**: Tailwind and CSS, screen state, forms, interface text, how a guard is written and how a screen goes through the design process. Same rule format: **Rule · Why · Check** ([how to read](DESIGN.md#how-to-read-a-rule)).
>
> These conventions apply to every React app of the system (Next or Vite) with **Tailwind v4**. The system is v4 only: a v3 project migrates before receiving tokens and components (slice 0 of the standardization plan).

<a id="css"></a>
## 1. Tailwind and CSS

### CONV-01 · A theme color accepts alpha
- **Rule.** Every theme color works with an alpha modifier (`bg-background/80`). The color goes into `@theme inline` pointing at the theme var (`--color-background: var(--background)`), and v4 composes the alpha through `color-mix`. Never a theme color only in `:root`; a test checks that the class with alpha generates a rule.
- **Why.** A color outside `@theme` doesn't generate a utility: `bg-background/80` doesn't exist, the element ends up with no background, and the build and the jsdom test pass. Without `inline`, the var is resolved at `:root`, and a theme switched on a container (dark, density) doesn't reach the class.
- **Check.** Theme `guard` (reads the CSS and fails a theme color outside `@theme inline`) · `browser`.

### CONV-02 · The product font is the `sans` key, and the var lives where the rule reads it
- **Rule.** The brand font replaces the `sans` family (`--font-sans` in `@theme inline`, pointing at the font var) — never a new key in `@theme` (the theme variable, like `--font-<family>`, only creates the `font-<family>` utility there); the right way is `--font-sans: var(--font-<family>)`, with the variable the theme declares (`fonte.variavel`). The font's CSS variable is declared on **`<html>`**, not on `<body>`.
- **Why.** A new key only creates a utility, and preflight keeps writing the system font on `<html>`. A `var(--x)` missing on the element where the declaration is resolved invalidates the whole declaration, and the page turns serif. Neither shows up in the build or in jsdom.
- **Check.** Font `guard` · `browser` (family computed on `<html>`).

### CONV-03 · A color token is never `transparent`
- **Rule.** No theme token has the value `transparent`. If the component shouldn't have an outline, don't ask for an outline.
- **Why.** `transparent` is valid, computes to `rgba(0,0,0,0)` and still overrides the border reset: the element ends up with **less** outline than without the class, and the token looks like it exists.
- **Check.** `tokens` (no `transparent` value).

### CONV-04 · No loose values
- **Rule.** In screen code: no literal `#hex`/`rgb()`, `text-[Npx]`, `h-[Npx]`, `rounded-[Npx]`, `duration-NNN`, `z-[N]` outside the scale. What's missing from the scale goes into a token, with a reason. A local exception is listed in the project, with a reason, and the guard reads it.
- **Why.** A loose value doesn't follow the next scale adjustment or the theme; it is the slow drift that makes two apps stop looking like they come from the same company.
- **Check.** The plugin's warning hook (at write time) · `guard:nenhum-valor-solto`, with a ratchet (in CI).

### CONV-05 · A scale taken from a measured width reads the content box
- **Rule.** Every scale, fraction or position taken from a measured node reads `clientWidth`/`clientLeft` — never `getBoundingClientRect()`/`offsetWidth` —, and the element whose width the scale assumes declares `box-content`. A width of 0 (jsdom, before paint) doesn't become a divisor: it returns "can't conclude".
- **Why.** With `border-box`, a 1px outline eats 2px of the inside: the scale comes out 0.48% ahead (29px at the end of a long image), and the naive check approves the defect, because the border box returns the expected number.
- **Check.** Code review · a test with an outline.

### CONV-27 · What is hidden with `hidden` carries no display class
- **Rule.** An element that gets hidden (by the `hidden` attribute or class) doesn't carry a display utility (`flex`, `grid`, `block`, not even with a screen prefix, `md:grid`) in the same class. The component hides a **wrapper** that has only the `id` and `hidden`, and the caller's class goes on an inner element. The test passes a `className` with a responsive display and asserts the wrapper is hidden (`toHaveClass("hidden")` or the attribute), because jsdom doesn't apply CSS and `toBeVisible` passes with the body in view.
- **Why.** The class beats the attribute: `[hidden]` is a low-weight browser rule, and Tailwind's `flex` overrides it. The closed body of a collapsible block stayed open, with the test green. Putting `hidden` last in `cn` isn't enough: `tailwind-merge` only discards the unprefixed display, and `md:grid` reopens the body from 768px.
- **Check.** Code review · the collapsing component's test.

### CONV-28 · The palette steps the kit uses are pinned
- **Rule.** Every palette step a kit component uses (`emerald-700`, `amber-800`…) is pinned in `@theme` with the Tailwind v3 hex (`--color-<tone>-<step>`), and `@wicomm/tokens` ships it. A test locks it: a step used and not pinned, or pinned with another hex, fails. A project doesn't redeclare a pinned step.
- **Why.** Tailwind v4 writes its palette in oklch, close to the v3 hex but not the same color: the contrast of each voice (COR-06) was measured on values that would no longer be on the screen, and no test would notice.
- **Check.** `tokens` (the pinned palette uses the v3 hex and covers every step the registry uses).

<a id="state"></a>
## 2. Screen state

### CONV-06 · View state lives in the URL and asks nothing of the server
- **Rule.** What only governs the drawing — selected item, open tab, expanded column — lives in the URL to survive F5, but it is written with `history.replaceState(null, '', url)` by a single project function, never by a navigation that re-renders on the server (`router.replace` in Next). Real navigation is still `router.push`.
- **Why.** Measured: a click to change the highlighted row cost 1.6 s and downloaded 954 KB the browser already had. The defect compiles, works and is only slow — that's why only a scan catches it. The state passed must be `null`: with the current `history.state`, Next hands the call back to the original method.
- **Check.** `guard:estado-de-vista-nao-vai-ao-servidor` (Next projects).

### CONV-07 · An async action has a visible state and survives F5
- **Rule.** See ANATOMY, EST-03. In code: the run's state lives on the server (database or file), never in a module variable; the screen observes **the action** (its own id and state), never a side effect of it; it revalidates on `visibilitychange`; whoever enqueues work observes what it enqueued.
- **Why.** A module variable evaporates on recompile; observing a side effect leaves the screen spinning when the action failed without an effect.
- **Check.** `guard:quem-dispara-observa` (per project: the `dispara` and `observa` lists).

### CONV-08 · The effect shows at once, and a refusal undoes it
- **Rule.** A gesture that saves may show its effect at once (optimistic); if the server refuses, the screen **undoes** it and states the reason in the gesture's block. An optimistic effect with no refusal path is a defect.
- **Why.** An effect that stays on the screen after the refusal asserts a state the database doesn't have.
- **Check.** Click audit · code review.

### CONV-26 · A List filter remembered in the browser comes back as the person left it
- **Rule.** The List may remember in the browser the segment the person chose, and then: (1) the key has a version and an owner: the screen, the parent record when there is one (its id, never a token, session or email) and who is viewing, because the same browser opens as different profiles; with no way to say who is viewing, it doesn't save; (2) it saves only on the person's gesture (changing a filter, the chip that filters, *Limpar filtros*); reading what was saved doesn't save, and a segment equal to the default deletes the key; (3) it saves only the durable segment (state, priority, place, assignee); text search and a fixed date never; (4) on reading, it checks field by field: an invalid one goes back to the default and the others stay, an unreadable saved value is deleted, and a value that wouldn't have a trigger in view (an option that went away, a filter this profile doesn't see) is discarded; (5) the return isn't announced, no band or toast: each trigger shows its own value, *Limpar filtros* appears with the segment off the default and deletes the key, and the empty-by-filter state (EST-02) brings the same exit (MSG-06); (6) without storage (private tab, full quota), the filter holds only in memory, with no warning (MSG-03); (7) while it hasn't read, the region is in *loading*: the list never appears unfiltered only to be filtered right after; reading happens after hydration (LAY-01); (8) the filter in the URL (CONV-06) beats the remembered one: the screen opens at the default plus the URL's, without reading or saving the key, and only the next gesture saves the segment the person sees; there is no sync between tabs.
- **Why.** Whoever goes back to the queue redoes the same segment several times a day, and remembering it saves that work. But what is remembered wrong costs more than what is forgotten: yesterday's date hiding today's list looks like a frozen screen, a filter with no trigger hides items without saying why, and a profile that inherits another's segment sees a queue that isn't theirs.
- **Check.** Tests of `filtro-lembrado` in the registry (the edge cases) · code review (saves only on the gesture; nothing outside the schema) · `browser` (F5 with a filter; private tab; two profiles in the same browser).

<a id="forms"></a>
## 3. Forms

### CONV-09 · The submission error reaches the eyes
- **Rule.** A validation failure is an outcome and appears at the point of the click: the button goes into work and comes back **together with** a summary in its block that says **how many** fields need fixing (never "error saving") and takes you to the first — `.focus()` and then `scrollIntoView` on the first invalid one **in DOM order**. Every field has an `id` and every `<label>` its `htmlFor`; a failed field declares `aria-invalid` and points to the message through `aria-describedby`. A list field carries the index in its id, derived from the error path (`campo-itens-2-nome`).
- **Why.** An error key with no JSX reading it gave a click with zero effect on the screen; a thousand-line form didn't have a single `id`. A toast was rejected: it says it failed and doesn't say where.
- **Check.** `guard:o-erro-de-submissao-alcanca-os-olhos` covers the error key with something that renders it and the outcome that doesn't come out in gray; `id`, `htmlFor`, `aria-invalid` and focus on the first invalid one are left to review and `browser` until the dedicated guard (guards slice).

### CONV-10 · Confirmation and tooltip are never native
- **Rule.** No `window.confirm` (use `useConfirm`) and no native `title` for something important (use `Ajuda`, `DicaDeAjuda` or `ComMotivo`).
- **Why.** The native one follows neither theme, focus nor touch, and `title` doesn't show on the keyboard or on a phone.
- **Check.** `guard:o-irreversivel-pede-confirmacao` · `guard:confirmacao-e-dica-nunca-nativas`.

<a id="copy"></a>
## 4. Interface text

### CONV-11 · Interface text cites no document or internal identifier
- **Rule.** See ANATOMY, MSG-05. It also applies to logs, state details and errors that originate on the server and reach the screen. A database field name (`item_id`) is not interface text either.
- **Why.** A markup guard proves the text cites no document; it doesn't prove it's readable — and green shouldn't be read as if it proved that.
- **Check.** `guard:o-texto-da-tela-nao-cita-documento` (with `citacoes`, the project adds its own internal ids, such as roadmap items) · copy review.

### CONV-12 · The screen's glossary may differ from the code's, and the mismatch is declared
- **Rule.** When the word the person sees differs from the name in the code (table, route, type), the project writes the pair in its `CLAUDE.md` or `PRODUCT.md`. Interface text uses the screen's glossary; code uses the database's.
- **Why.** Without the pair written down, the code's word leaks to the screen (and vice versa) with every new screen.
- **Check.** Copy review.

### CONV-13 · An agent doesn't suggest an action the screen doesn't have
- **Rule.** Every AI-generated text that recommends something to the app's user lists the actions that actually exist on the screen and forbids the rest. When what the screen does changes, the prompt changes with it.
- **Why.** An AI that suggests a button that doesn't exist teaches the person to distrust the screen.
- **Check.** Review of the prompt together with the screen.

<a id="guards"></a>
## 5. How a guard is written

The package's guards (`@wicomm/guardas`) and each project's follow these rules. They apply to any test that asserts a design rule.

### CONV-14 · A guard proves it found something to examine
- **Rule.** Every test that inspects a value or a list of files first asserts that the input **exists and isn't empty** — and the floor sits close to the real measured total, not at "greater than zero".
- **Why.** Empty doesn't fail, it slips through: `[].filter(bad)` returns `[]`, which is what the test expects. One guard claimed to examine anchors and examined 59 of 464.
- **Check.** Guard review (every guard in the package has the "the input isn't empty" case).

### CONV-15 · Two things that must agree have something that forces it
- **Rule.** When the same truth is in two places (list of screens × screens with a breadcrumb, registry × atelier, tokens × generated CSS), either one **derives** from the other, or a test reads both from the real files and fails the divergence. Agreeing to "keep them in sync" is not a mechanism.
- **Why.** Adding to the second list isn't needed to compile or to pass the test — only to work. The catalog that exists to check what jsdom doesn't see is itself a twin list, and the most treacherous one: absence looks like a complete catalog.
- **Check.** Guard review.

### CONV-16 · A guard proves it bites
- **Rule.** A new guard is proven by mutation: mutate the real value and see red **on the right line**. Read the target before mutating.
- **Why.** Green against a target that doesn't exist is indistinguishable from proof.
- **Check.** The guard's PR shows the mutation and the red.

### CONV-17 · A number that decides is finite and positive
- **Rule.** A measure that decides a verdict is only accepted with `Number.isFinite(x) && x > 0` (or the declared range).
- **Why.** `NaN <= 0` is false and `Infinity > 0` is true: a single-polarity guard lets through the number nobody measured.
- **Check.** Guard review.

### CONV-18 · Contrast is measured by compositing the stack
- **Rule.** The contrast measurement in the browser composites the **real** background under the text (the hit-test stack, with alpha), stops and declares "not measurable" when facing `background-image` or `filter`, applies the right floor (DESIGN, COR-12), and before it counts proves that it sees: a known bad case it must flag and a good one it must ignore. Before and after in the same viewport.
- **Why.** A token computes to `color(srgb …)`, not `rgb()`; the text's point may not belong to the element; the viewport may come out zeroed. Without proof in both directions, "zero defects" is indistinguishable from "didn't examine".
- **Check.** The atelier's contrast probe runs the two proof cases before measuring.

### CONV-24 · A test that measures an absence declares that absence
- **Rule.** When a test's outcome depends on something git doesn't version — an ignored binary, a CLI on the PATH, a shell variable —, the test declares that thing as a precondition and **asserts it before measuring**, through the injection point the code already has; the assertion covers the branch, not just the outcome.
- **Why.** Green comes to mean "this machine" and not "this code", and the failure is asymmetric: it only fails for whoever has the extra file, and nothing in the report names what decided it.
- **Check.** Guard review.

<a id="process"></a>
## 6. The process for a screen

### CONV-19 · Whoever designs doesn't judge
- **Rule.** A new screen (a route, view, tab, panel or dialog that didn't exist), a requested redesign or a change to a recorded design decision (`DESIGN.md`, `ANATOMY.md`, an approved review) starts with the `designer` agent, which writes the **architecture review** (task, inventory with the decision each piece of data drives, archetype, hierarchy, place of each message, kit components, states, motion, what goes) and **doesn't edit screen code**. An adjustment to an existing screen (text, order, field, state, button, a new component from the registry) goes without the designer, straight to the code. The `ui-critic` judges in a separate context, with at most 5 problems, each with *Where* and *Fix*. On a new screen, the critique is **mandatory** after the review and again after the code; on an adjustment to an existing screen, it is **optional**.
- **Why.** Whoever designed defends the design; judgment needs another context. An existing screen already has its design decided: on an adjustment, the review costs more than what it would catch.
- **Check.** The plugin's reminder on a design request (only reminds, doesn't block) · PR review: a new screen without a critique saved in the reviews folder goes back.

### CONV-20 · The score is the gate
- **Rule.** The critique scores six axes from 0 to 5 — hierarchy, density, consistency with the design system, visual noise, clarity of the primary action, adherence to DESIGN and ANATOMY. **24/30 with no high caveat** clears the screen's PR; at most two re-critiques on a new screen and one on an adjustment. At site density, the seventh axis, *site feel*, comes in, and the threshold becomes 28/35 (80%).
- **Why.** A number gives the product owner a way to compare screens and projects; a fixed scale avoids a score that changes yardstick from screen to screen.
- **Check.** The critique skill (shape of the delivery) · the plugin's `status` command (average of the latest critiques).

### CONV-21 · The approved prototype is the contract
- **Rule.** A screen with an approved prototype or review is implemented **as approved**. A design change during implementation goes back to the review; it isn't decided in the code. **When the approved prototype changes a kit component** (the relayout), it beats today's component, and the deviation is not a finding **if the change goes into the registry component itself** (and, when it is a rule, into the base), for every screen; a local variation, only on that screen, is still a finding. The relayout PR lists the components that changed and the screens that consume them, so the propagation becomes an item.
- **Why.** A design that changes in the code loses the critique that approved it. And a component fixed on only one screen becomes two components for the same function (PECA-01).
- **Check.** The post-code critique compares the screen with the approved review (prototype fidelity axis).

### CONV-22 · Third-party tools are auxiliary, and offline by default
- **Rule.** A third-party anti-pattern detector may run **locally** as input to the critic. A command that queries the network or sends telemetry only runs with the project's explicit ok. Third-party style catalogs don't go in (they propose another brand, another font and landing-page patterns).
- **Why.** The plugin runs in client repositories.
- **Check.** Plugin configuration.
- *Assumed, to confirm:* only the local detector.

### CONV-23 · Check in the atelier before asserting
- **Rule.** Every app in the system has the `/atelie` route with the real components, sample data, both themes side by side and `data-vitrine="<name>"` on each component. A change of color, type or component is checked there before the PR (DESIGN, MED-01). The kit's list of components and the atelier's agree by a test (CONV-15).
- **Why.** The worst visual defects don't show up in the build or in jsdom.
- **Check.** Atelier × kit `guard` · critique.

<a id="distribution"></a>
## 7. Distribution and installation

### CONV-25 · *Revoked in 0.16.0* — the production build with a private `@wicomm` package was done on the machine
- **Rule.** *Revoked.* It used to say: a project that installed the private `@wicomm` packages (tokens, guards) did the production build on the publisher's machine (`vercel build --prod && vercel deploy --prebuilt --prod`), and Vercel didn't receive the packages' token. The packages moved to the public npm: `install` anywhere downloads them without a token, and the production build goes back to being Vercel's, like any app's. What remains of the rule holds without it: no package token (`NPM_RC`, `NPM_TOKEN`, `NODE_AUTH_TOKEN`) in the repository or on Vercel, because none is needed.
- **Why.** The reason was the private registry's 401 on Vercel; without a private registry, building on the machine only takes the deploy away from the push and leaves the release in one person's hands. The code isn't reused (the base doesn't renumber).
- **Check.** Nothing to check. A project that still builds on the machine can go back to Vercel's build (the plugin's `update` command says how).


<a id="accessibility"></a>
## 8. Accessibility

Contrast, the focus ring and the motion escape are already DESIGN rules (COR-11, COR-12, COR-13, SUP-06, MOV-02) and are measured with the composited alpha (CONV-18). This section covers what the code decides: keyboard, name, target, structure, announcement, ARIA and required fields. The yardstick is level AA; the `accessibility` skill audits a screen by these rules and by DESIGN's.

### ACES-01 · Everything clickable can be reached and triggered from the keyboard
- **Rule.** Every gesture on the screen works with the keyboard alone: Tab reaches it in reading order, Enter or Space triggers it, Esc closes what floats and **returns focus** to whatever opened it. A gesture lives in a `button`, an `a` or a kit component — never in a `div` or `span` with `onClick`. What floats (dialog, menu, drawer) traps focus while open, and no other place traps it. A positive `tabIndex` is a defect. Every element Tab reaches shows focus: the SUP-06 ring, or, on a menu or select item, the active item's background. `outline-none` or `outline-hidden` without one of the two is a defect; an element that only receives focus programmatically (`tabIndex={-1}`, the title navigation focuses) is exempt.
- **Why.** People who don't use a mouse — by choice, injury or screen reader — stop at the first clickable `div`; and focus lost when a dialog closes sends the person back to the top of the page.
- **Check.** skill `accessibility` (search for `onClick` on `div`/`span`, positive `tabIndex`, `outline-none`/`outline-hidden` without `focus-visible:ring`, `focus-visible:after:ring`, `focus:bg-` or `data-[highlighted]:bg-`) · browser (go through the screen with only Tab, Enter and Esc).

### ACES-02 · Every control has a name, and nothing is said by color alone
- **Rule.** An icon-only button carries an `aria-label` with the verb (MSG-07) and the kit's tooltip with the same text (CTRL-09); a field has a `<label>` tied through `htmlFor` — a placeholder is not a label; an informative image has an `alt` with what it shows, and a decorative one has `alt=""` (the decorative icon, `aria-hidden`, COR-13). State, voice and stage never depend on color alone: the badge has the word, the stage dot has the name next to it (COR-08), the field with an error has the sentence (MSG-04).
- **Why.** The screen reader announces "button" with no name and the person doesn't know what it does; the placeholder disappears on typing and takes the label with it; whoever can't tell red from green can't read a state only the color says.
- **Check.** skill `accessibility` (search for `<img` without `alt`, icon button without `aria-label`, field without `label`) · browser (the accessibility tree).

### ACES-03 · The click target measures 24×24px, or has clearance to its neighbor
- **Rule.** The area that receives the click on every control measures at least **24×24px**. A smaller target only passes if the 24px circle centered on it touches neither another target nor the circle of another small target; running text and a link inside a sentence are exempt. A clickable icon on its own (14 or 16px, CTRL-09) lives in the kit's `icon` button (30px); where the box doesn't fit, the clearance above applies, or a pseudo-element (`after:absolute after:-inset-*`) that extends the click without touching the drawing (the notice's close, the badge that opens) — what never passes is the click only on the icon itself, right next to its neighbor. The mode bar (CTRL-06) measures 24px and complies; the Entry screen uses the large target (CTRL-02).
- **Why.** A loose 14px icon is the target the person misses on a touchpad and on a phone. 24px, or the equivalent clearance, is the AA minimum (WCAG 2.2, criterion 2.5.8); the 44px target is AAA and the base only asks for it on Entry.
- **Check.** skill `accessibility` (icon with `onClick` outside the kit button; button with a `className` that shrinks the box below `size-6`; small targets side by side) · browser (the target's box and the distance to the neighbor).

### ACES-04 · The page states its language, regions and headings
- **Rule.** `<html lang="pt-BR">` (the product locale). The shell marks the regions with their element — `nav` on the sidebar, `header` on the top, `main` on the archetype region (CASCO-01) —, and headings go down from the single `h1` (TIPO-04) without skipping a level.
- **Why.** People who use a screen reader move through regions and headings, not by scrolling; without `lang`, the synthesized voice reads Portuguese with another language's pronunciation.
- **Check.** skill `accessibility` (search for `lang=`, `<main`, `<nav` in the shell) · `guard:o-titulo-da-pagina-e-um-so` · browser.

### ACES-05 · What appears without moving focus is announced
- **Rule.** An outcome that appears without the person moving focus — the text in the block (MSG-01), the toast, the summary of submission errors (CONV-09), the end of a wait (EST-03) — is announced. Outcomes and waits go in a `role="status"` region that **already exists, empty**, when the text arrives (`Faixa` and the notice stack mount the region on first render; the row and the card enter it, and `aria-atomic="false"` announces only what arrived). An error that interrupts the task goes in `role="alert"`, which may be born together with the text — and be reborn, to announce the same failure again.
- **Why.** Without the announcement, whoever can't see the screen presses the button and doesn't know whether it worked. A `status` region created together with the text isn't announced by most screen readers; `alert` is announced on entering.
- **Check.** skill `accessibility` (search for `role="status"`, `role="alert"` and `aria-live` in the outcome components, and where the region mounts) · browser with a screen reader.

### ACES-06 · ARIA only completes the HTML, and never contradicts it
- **Rule.** The native element comes first: `a href` takes you elsewhere, `button` does something on the screen, and ARIA only comes in where the HTML doesn't say what the component is. `aria-label` only on an element that has a role — a control, a region (`nav`, a `section` with a heading) or a declared `role`; on a `div` or `span` with no role, the screen reader ignores it. `aria-hidden` never on an element Tab reaches, nor on what contains it. `role="button"` without Enter, Space and `tabIndex={0}` is a defect (but the right thing is the `button`, ACES-01). A hand-written trigger that opens and closes a section carries `aria-expanded` and `aria-controls` pointing at the section, like the kit's `Dobra`.
- **Why.** Wrong ARIA is worse than none: the screen reader believes it. A hidden element that still receives focus makes Tab stop in a silent place; a link made from a button doesn't open in a new tab nor appear in the links list; a trigger without `aria-expanded` doesn't say whether the section opened.
- **Check.** skill `accessibility` (search for `aria-hidden` on `button`, `a`, `input` or their parent; `aria-label` on `div`/`span` without `role`; `role="button"`; an `onClick` that navigates) · browser (the accessibility tree).

### ACES-07 · A required field declares itself in the code
- **Rule.** A required field carries `aria-required="true"`; the screen reader announces "required" before the person makes a mistake. The native `required` doesn't go in: the house form validates on its own (CONV-09) and carries `noValidate`, because the browser's bubble is a native tooltip (CONV-10) and runs before the error summary. The visual sign is optional; if there is one (the asterisk), it goes in `aria-hidden` and the form says once what it means — the announced name is the label's, without the sign.
- **Why.** Without the declaration, whoever can't see the screen only finds out the field was required at the error; a loose asterisk is read as "asterisk" in the middle of the label, and the native bubble escapes the theme and the keyboard.
- **Check.** skill `accessibility` (a field with a "required" message or an asterisk in the label without `aria-required`; `required` without `noValidate` on the `<form>`; an asterisk without `aria-hidden`) · browser with a screen reader.

---

## Rule index

| Code | Rule | Check |
|---|---|---|
| CONV-01 | A theme color accepts alpha | guard, browser |
| CONV-02 | The font is the `sans` key, var on `<html>` | guard, browser |
| CONV-03 | A token is never `transparent` | tokens |
| CONV-04 | No loose values | hook, guard |
| CONV-05 | The scale reads the content box | review |
| CONV-27 | `hidden` without a display class | review, tests |
| CONV-28 | The palette is pinned in v3 hex | tokens |
| CONV-06 | View state in the URL, no server | guard |
| CONV-07 | Visible async action | guard |
| CONV-08 | Effect at once, refusal undoes | audit, review |
| CONV-26 | A remembered filter comes back as the person left it | tests, review, browser |
| CONV-09 | The submission error reaches the eyes | guard |
| CONV-10 | Confirmation and tooltip never native | guard |
| CONV-11 | Text doesn't cite documents | guard, review |
| CONV-12 | Screen glossary declared | review |
| CONV-13 | An agent doesn't suggest a missing action | review |
| CONV-14 | A guard proves it found | review |
| CONV-15 | Two things agree by force | review |
| CONV-16 | A guard proves it bites | PR |
| CONV-17 | Finite and positive number | review |
| CONV-18 | Contrast composites the stack | probe |
| CONV-24 | An absence test declares the absence | review |
| CONV-19 | Whoever designs doesn't judge | reminder, PR review |
| CONV-20 | The score is the gate | skill |
| CONV-21 | The approved prototype is the contract; a relayout goes into the component | critique |
| CONV-22 | Third parties offline by default | config |
| CONV-23 | Check in the atelier | guard, critique |
| CONV-25 | *Revoked:* production build on the machine | — |
| ACES-01 | Everything reachable and triggerable from the keyboard | skill, browser |
| ACES-02 | Every control has a name; nothing by color alone | skill, browser |
| ACES-03 | A 24×24px click target | skill, browser |
| ACES-04 | Language, regions and headings | skill, guard, browser |
| ACES-05 | What appears without focus is announced | skill, browser |
| ACES-06 | ARIA completes the HTML, without contradicting it | skill, browser |
| ACES-07 | A required field declared in the code | skill, browser |
