---
name: standardization-plan
description: Turns the audit of an existing React app into the plan to standardize it on the base — slices in a fixed order (entry into the system, Tailwind v4 when the project is on v3, tokens with a bridge and a ratchet, primitives, shell and navigation, screen by screen by archetype, removing the bridge), each one a PR that doesn't change product logic, with a measured definition of done. Use after `audit-project` ("build the standardization plan", "how do we bring this app to the Wicomm standard", "standardize the project", `/design-wicomm:standardize`). It writes only the plan; each slice is executed later, one at a time.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# Standardization plan

From the audit to the slices. **Prerequisite:** an audit saved by `audit-project`: the path the person gives (the argument of `/design-wicomm:standardize`, or stated in the request — the audit may live in another folder, like `docs/padronizacao-wicomm/auditoria.md`); with no path, the most recent in `docs/design/audit-*.md` (or the older `docs/design/auditoria-*.md`); with none, run the audit first — don't plan from memory. The plan goes to the audit's folder: `plan.md` with the order and the status, and **one slice per file** in `slices/` (`slices/E-entry.md`, `slices/0-tailwind-v4.md`…), each with what goes in, the definition of done and what stays out — it's the file the session executing the slice reads. With no folder of its own, `docs/design/standardization-plan-YYYY-MM-DD.md` with the slices as sections.

## The plan's rules

- **Each slice is a PR**, and **none changes product logic**: what changes is the look, the anatomy and the screen code.
- **The order is fixed** (below, from E to 5); a skipped slice says why (e.g. the project is already on Tailwind v4, and slice 0 doesn't exist).
- **Every slice has a measured definition of done** (an audit number that drops, a critique at the threshold, a green build) and the **before/after** capture of the most used screens: a visual change that wasn't intended is a defect.
- **No rewriting a screen without a review:** from slice 4 on, each screen goes through `designer` → `ui-critic` → code → `ui-critic`.
- **System dependency:** tokens, registry and guards are packages of the Wicomm system. A slice that depends on a package not yet published is marked *blocked: <package>* and the plan carries on with the ones that don't.

## The slices, in this order

E. **Entry into the system** (always the first; changes nothing visible). Asks the three questions from step 2 of `new-project` (who uses it, on what screen and width, how often), writes `design/PRODUCT.md` and decides the **density** with them (DENS-01, DENS-02: it changes the critique threshold). A mixed app (instrumento inside, site on the public link for the customer) decides per route and writes `densidadePorRota` to `design/design-system.json` (`{ "/p/*": "site" }`), with `densidade` applying to the rest. Then it stamps the base and writes the configuration: `node "${CLAUDE_PLUGIN_ROOT}/scripts/project-base.mjs" stamp <root> --density <the decided one> --folder <front>`, completes `design/design-system.json` (`fontes`, `kit`, `revisoes`, `largura`) and switches the plugin on in the project's `.claude/settings.json` (the same step 3 as `new-project`). If `stamp` says it **kept** a document (the project already had its own `design/DESIGN.md`, for example), stop and take it to the person as a decision, recommending to rename the old one (`design/legacy/`) and stamp again: otherwise the designer reads the old document instead of the base. From here on the guard asks for the critique of every screen that changes, and `/design-wicomm:status` measures the project. *Done:* `status` shows the version and the density; no screen file changed.
0. **Tailwind v4** (only if the audit says `tailwindV3`; it comes right after E and before any token or component). The Wicomm system is Tailwind v4 only: there's no v3 preset of the tokens, and the registry components use v4 classes (`shadow-xs`, `outline-hidden`, `bg-(--x)`) that fail silently on v3. Official codemod (`npx @tailwindcss/upgrade@<pinned version>`), review of the diff and a before/after capture of the most used screens. No tokens or components before it. *Done:* green build, zero unintended visual difference.
1. **Tokens with a bridge.** Installs `@wicomm/tokens` and `@wicomm/guardas` from the public npm, by name (`npm install @wicomm/tokens @wicomm/guardas`, without `.npmrc` or a token; details in `design-system/docs/installing-packages.md` in the kit repository); the tokens are the theme CSS for Tailwind v4, and it maps the project's old variables to the new ones through an *alias* (nothing breaks on the day); switches on the guards of `@wicomm/guardas` **with a ratchet** (the audit's baseline: a new violation fails, a count that drops requires rewriting the baseline). *Done:* green build, before/after capture with no unintended difference, CI with the ratchet on.
2. **Primitives.** Replaces button, field, select, dialog, menu, toast (and the components marked *same* or *equivalent* in the audit) with the registry's, through `kit-component`: codemod where the API matches, by hand where it doesn't. *Done:* the ui folder has only registry components (or justified *no match* ones), the loose-value count of the primitives at zero.
3. **Shell and navigation.** The base's sidebar, header, breadcrumb and page title (CASCO-01 to CASCO-03, TIPO-04). This is where the customer feels it's the same company. *Done:* the shell's critique at the threshold, in both themes.
4. **Screen by screen, by archetype**, the most used first (the audit's route table). One slice per screen or per small group of the same archetype, each with a review and a critique. *Done:* critique at the threshold on each screen; that screen's ratchet count at zero.
5. **Remove the bridge.** Deletes the *aliases* from slice 1 and zeroes what's left in the ratchet (or justifies each remainder). *Done:* no old variable, ratchet at zero, `design/design-system.json` at the current version (`/design-wicomm:status`).

## The delivery

```markdown
# Standardization plan — <project> (YYYY-MM-DD)
Audit: <path> · Base: <version>

## Where we are   (the audit numbers the plan will bring down)
## Slices         (table: # · slice · file in slices/ · what goes in · definition of done · depends on · status)
## Slice 4 screens (table: screen · archetype · score today · order)
## Risks          (what can break and how the before/after capture catches it)
## Decisions for the operator (each one: the case · if nobody decides · recommendation)
```

The plan being **done** is the criterion for the whole standardization: ratchet at zero (or with the remainder justified), every screen with a critique at the threshold, `design/design-system.json` at the current version.
