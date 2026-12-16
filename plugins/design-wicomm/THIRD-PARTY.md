# Third-party material in the `design-wicomm` plugin

The plugin merges `design-system` and `tema-wicomm` from `kit-de-orquestracao` (formerly the `wicomm` plugin). The attribution below came with them.

## The Wicomm brand

The Wicomm name, the logo (`theme/logo/`), the brand color and the theme font (`theme/`) belong to Wicomm and are not licensed under MIT or any other license in this repository. They are used only in the company's own projects.

## anthropics/knowledge-work-plugins — `design` plugin

- **Source:** [github.com/anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins), folder `design/skills/`, checked on 02/11/2026 (`main @ 2574e29`).
- **License:** Apache License 2.0 — copy in [`licenses/knowledge-work-plugins-APACHE-2.0.txt`](licenses/knowledge-work-plugins-APACHE-2.0.txt). The repository has no `NOTICE` file.
- **What was used, and what changed:**

| Original | Here | Changes |
|---|---|---|
| `design/skills/accessibility-review` | skill [`accessibility`](skills/accessibility/SKILL.md) and rules `ACES-01` to `ACES-05` of the base (CONVENTIONS §8) | rewritten; each criterion tied to a base rule; contrast measured through the tokens in both themes; touch target corrected to AA criterion 2.5.8 (24px) — the original gave 2.5.5 (44px, AAA) as AA; no connectors (Figma, task manager) |
| `design/skills/ux-copy` | skill [`ui-copy`](skills/ui-copy/SKILL.md) and rules `MSG-07` to `MSG-09` of the base (ANATOMY §4) | rewritten; tied to the message matrix (MSG-01) and the project glossary (CONV-12); error in two parts; *Cancelar* kept as the kit default; no localization notes |
| `design/skills/design-system` (the audit only) | skill `audit-project` (states of each component with no match) | one more column in the components table; the rest already existed (tokens, drift, registry components) |

The rest of the `design` plugin (`design-critique`, `design-handoff`, `research-synthesis`, `user-research`) didn't come in: the plugin's critique (`ui-critic`) covers the first one, and the others are outside today's process.

## affaan-m/ECC — `frontend-a11y` and `accessibility` skills

- **Source:** [github.com/affaan-m/ECC](https://github.com/affaan-m/ECC), files `skills/frontend-a11y/SKILL.md` and `skills/accessibility/SKILL.md`, read in a read-only clone on 12/11/2026 (commit `d2ef268`). Nothing was installed or run.
- **License:** MIT, Copyright (c) 2026 Affaan Mustafa — notice and permission text in [`licenses/ECC-MIT.txt`](licenses/ECC-MIT.txt).
- **What was used, and what changed:**

| Original | Here | Changes |
|---|---|---|
| `frontend-a11y` (semantic HTML, ARIA, anti-patterns, required field) | rules `ACES-06` and `ACES-07` of the base (CONVENTIONS §8) and the step 5 searches of the [`accessibility`](skills/accessibility/SKILL.md) skill | rewritten, without the code examples: the kit component carries the pattern; native `required` and `role="alert"` on each field were left out (CONV-10, CONV-09); `StatusMessage` contradicts ACES-05 and didn't come in |
| `accessibility` (redundant alt; WCAG 2.2, criteria 2.5.7 and 3.3.7) | the "Image of" `alt` search and the two criteria under *Notes* in the `accessibility` skill | web only; iOS, Android and 400% reflow were left out (the base is React web, desktop first) |

The rest of `frontend-a11y` didn't come in: the hand-written combobox (the kit has `Select` and `Menu`), the modal with `focus-trap-react` (a new dependency; the kit's `Dialog` traps and returns focus) and the `useReducedMotion` hook (MOV-02 solves it in CSS).
