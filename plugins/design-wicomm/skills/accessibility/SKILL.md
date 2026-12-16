---
name: accessibility
description: Audits, read only, the accessibility (level AA) of a Wicomm React screen, component or app against the base — contrast measured with the tokens in both themes and alpha composited, keyboard and visible focus, the name of each control, the 24px click target, language, regions and headings, what the screen reader announces — and returns the findings with the rule (`ACES-02`, `COR-12`), the WCAG criterion, file:line and the fix made of kit components and tokens. Use when someone asks to "audit the accessibility", "check a11y", "is this accessible?", "does the contrast pass?", "does it work with the keyboard?", "screen reader", "WCAG". Use this one, not `design:accessibility-review`: this one measures against the Wicomm tokens and rules. Edits nothing.
---

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# Accessibility audit

Measures a Wicomm React screen, component or app against level **AA** and returns what blocks someone from using the screen, with numbers and file:line. The yardstick is the base (`${CLAUDE_PLUGIN_ROOT}/base/`; with `fontes` in `design/design-system.json`, the project's copies win; in a project without that file, the base is a cited reference and the norm is the project's): contrast, focus and motion live in DESIGN; keyboard, name, target, structure and announcement, in section 8 of CONVENTIONS (`ACES-01` to `ACES-07`).

**Read only.** No editing, installing or running a build. The fix is an instruction, not a patch: whoever asked does the fixing. A FastStore, VTEX or Wake store is out of scope: say so and stop. Reply in the user's language.

## WCAG → base rule

Each finding cites the base rule and the criterion. A criterion with no rule here doesn't become a high-weight finding: it goes under *Notes*.

| AA criterion | What it asks | Wicomm rule |
|---|---|---|
| 1.1.1 | an image that informs has text; decoration stays silent | ACES-02 · COR-13 |
| 1.3.1 · 2.4.6 | structure in the code: regions, headings, label tied to the field, the right element for each gesture | ACES-04 · ACES-02 · ACES-06 · TIPO-04 |
| 1.4.1 | nothing is said by color alone | ACES-02 · COR-08 |
| 1.4.3 | text 4.5:1 (large 3:1) | COR-12 · CONV-18 |
| 1.4.11 | control outline and informative icon 3:1 | COR-11 · COR-13 |
| 2.1.1 · 2.1.2 | everything by keyboard, no focus trap | ACES-01 |
| 2.3.3 (AAA, required by the base) · 2.2.2 | motion has an escape | MOV-02 |
| 2.4.3 · 2.4.7 | focus order; focus in view | ACES-01 · SUP-06 |
| 2.5.8 (WCAG 2.2) | 24×24px target, or spacing to the neighbor | ACES-03 |
| 3.1.1 | page language | ACES-04 |
| 3.3.1 · 3.3.2 | error identified in text; field with a label; required declared | MSG-04 · MSG-09 · CONV-09 · ACES-02 · ACES-07 |
| 4.1.2 | name, role and value of every control; ARIA that doesn't contradict the HTML | ACES-02 · ACES-01 · ACES-06 · ACES-07 |
| 4.1.3 | status message announced | ACES-05 |

The **44×44px** target (criterion 2.5.5) is level AAA: it isn't a finding, except on the Entry screen (CTRL-02). Two WCAG 2.2 AA criteria have no rule in the base and go under *Notes*: **2.5.7**, what is dragged has a single-click alternative (the board also drags by keyboard, but the simple click wasn't measured), and **3.3.7**, data already given in the same flow isn't asked again.

## How it's measured, in order

Run from inside the front folder (`pasta` in `design/design-system.json`). Every search below is a starting point: open each occurrence before calling it a finding — the kit component usually solves what the search flags.

1. **Contrast (COR-11, COR-12, COR-13).** `node "${CLAUDE_PLUGIN_ROOT}/scripts/measure-contrast.mjs" <the stylesheet with the tokens, e.g. src/index.css>` gives the matrix in both themes, with alpha composited. A project with a theme applied (`design/theme/`, or the older `design/tema/`): add `--theme design/theme` (or `--theme design/tema`), otherwise the brand and the accepted ratio over it are the default theme's. Outside the tokens (palette text on a card, a hand-made badge at 15%), measure with `readColor`, `over` and `ratio` from `${CLAUDE_PLUGIN_ROOT}/scripts/lib/contrast.mjs`. Text over an image or glass only in the browser: say you didn't measure it.
2. **Keyboard and focus (ACES-01, SUP-06).** `rg -nU '<(div|span|li|td)\b[^>]*?onClick' -g '*.tsx'` (a gesture outside `button`/`a`; `-U` catches a tag broken across lines); `grep -rn 'tabIndex={[1-9]' --include='*.tsx'`; `outline-none`/`outline-hidden` without `focus-visible:ring`, `focus-visible:after:ring`, `focus:bg-` or `data-[highlighted]:bg-` in the same class (programmatic-only focus, `tabIndex={-1}`, is exempt); a dialog, menu or drawer written by hand instead of the kit component (the component traps and returns focus).
3. **Name and color (ACES-02).** `<img` without `alt`; a button whose only child is a `lucide-react` icon without `aria-label`; `<input`/`<textarea`/`<select` without `<label htmlFor>` or `aria-label` (placeholder doesn't count); a state that only changes color (red border without a sentence, a dot without a name); `alt` starting with "Image of" or "Photo of", or the locale's equivalent such as "Imagem de" (the reader already says it's an image).
4. **Target (ACES-03).** An icon with `onClick` outside the kit's `icon` button; an icon button with a `className` that shrinks the box below `size-6`; small targets side by side (the 24px circle centered on the small target can't touch another target, nor another small target's circle). Running text is exempt.
5. **ARIA and required (ACES-06, ACES-07).** `rg -n 'aria-hidden' -g '*.tsx'` and open each one: on `button`, `a`, `input` or their parent it's a finding; `rg -nU '<(div|span)\b[^>]*?aria-label' -g '*.tsx'` without `role` on the same tag; `rg -n 'role="button"' -g '*.tsx'` (swap for `button`); an `onClick` that only navigates (`navigate(`, `router.push(`, `location.href`) instead of `a href`; a hand-made open/close trigger without `aria-expanded`. A required field ("required" message in validation, asterisk on the label) without `aria-required`; `required` on a `<form>` field without `noValidate`; an asterisk without `aria-hidden`.
6. **Structure (ACES-04).** `lang=` on `<html>` (root layout); `<main`, `<nav`, `<header` in the shell; one `h1` per screen and headings without skipping a level.
7. **Announcement (ACES-05).** The outcome components (block text, toast, error summary, end of a wait) have `role="status"`, `role="alert"` or `aria-live`; the `status` region is already mounted before the text, and the `alert` may be born with it.
8. **Motion (MOV-02).** The output of `node "${CLAUDE_PLUGIN_ROOT}/scripts/measure-drift.mjs" <root> --folder <front>` brings animation without an escape per occurrence; use only that line.
9. **What only the screen shows.** With the app or the atelier open: go through the screen with Tab, Enter, Space and Esc only (where does focus go when each thing closes?); read the accessibility tree (name and role of each control); if possible, a pass with VoiceOver. **200% zoom** is checked and reported under *Notes*, with no weight: the base is desktop first (LAY-04) and has no reflow rule yet. With no screen in view, the items of this step go under *What wasn't measured*.

## The weight

- **High:** someone can't do the task — a gesture out of the keyboard's reach, a control without a name, text below 4.5:1, focus that disappears, an error only color tells.
- **Medium:** they can, at a cost — focus order swapped, a target below 24px with a neighbor right next to it, an outcome not announced, a heading that skips a level.
- **Low:** the rest that breaks the rule without getting in the way of the task today.

## The delivery (fixed format)

```markdown
# Accessibility — <screen, component or app> (YYYY-MM-DD)
Level: AA · Base: <version> · Source: screen | code · Read only

## Summary
Findings: <N> (high <h> · medium <m> · low <l>). <One sentence: what blocks the most people.>

## Findings
| # | Weight | Rule · criterion | Where | What you see | Fix |
|---|---|---|---|---|---|
| 1 | high | ACES-01 · 2.1.1 | `web/app/orders/row.tsx:42` | a `div` with `onClick` opens the order; Tab skips it | swap for the kit's `Button variant="ghost"`, with the order's name in the label |

## Contrast
(the measure-contrast matrix, in both themes, and the measures outside the tokens)

## Keyboard
| Element | Reached by Tab? | Enter/Space | Esc | Focus returns to |
|---|---|---|---|---|

## Screen reader
| Element | Announced as | Problem |
|---|---|---|

## Notes
(200% zoom, criteria with no rule in the base, what the kit component already solves)

## What wasn't measured, and why
```

End with the three fixes that unblock the most people, in order. When this work is called from a critique, `ui-critic` uses the same rules on the *adherence* axis; this skill is the full audit.

---
Adapted from `accessibility-review`, from the `design` plugin of [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) (Apache-2.0): rewritten, tied to the base, with the target corrected to the AA criterion (2.5.8) and the contrast measured through the tokens. The ARIA and required-field searches (ACES-06, ACES-07) come from `frontend-a11y` of [affaan-m/ECC](https://github.com/affaan-m/ECC) (MIT), rewritten against the kit components. Attribution in [`THIRD-PARTY.md`](../../THIRD-PARTY.md).
