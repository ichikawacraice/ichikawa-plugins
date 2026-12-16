---
name: update-system
description: Brings a project up to the current version of the Wicomm system — compares the version stamped in design/design-system.json with the plugin's, does the three-way merge of the base (DESIGN, ANATOMY, CONVENTIONS) keeping what the project added, reads the migration note, updates the tokens and shows the diff of each installed component against the registry. Use when `/design-wicomm:status` says the project is outdated, or when the base or the registry get a new version ("update the design system", "move to the new version of the base", "the project is on the old version", `/design-wicomm:update`). Not for installing the system the first time (that's `new-project`).
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# Update the system in the project

A single version ties together base, tokens, registry and guards (semver: MAJOR breaks screens, MINOR adds a component or a rule with a ratchet, PATCH fixes). Updating means bringing the four layers to the current version without losing what the project added.

## 1. Where we are

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>
```

It shows the project's version × the plugin's, the base edited in the project and the components with drift. A project without `design/design-system.json` isn't updated: it's `new-project` (a new project) or `audit-project` (an existing one).

## 2. The base — three-way merge

First, a clean working tree (`git status`): the merge writes to `design/`.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/project-base.mjs" update <root>
```

For each document, it merges the project's copy, the ancestor (`design/.base/`, the base the project received) and the plugin's new base. Projects created before this version may have `ANATOMIA.md` and `CONVENCOES.md` instead of `ANATOMY.md` and `CONVENTIONS.md`; the script maps the old names and merges into the file the project has.
- **No conflict:** it writes, swaps the ancestor and bumps `versao` in `design/design-system.json`.
- **With conflict** (exits 1): the file keeps the `<<<<<<< project` / `>>>>>>> new base` markers and the version does **not** go up. Show each conflict to the person with your recommendation (as a rule, the new base wins; a project addition that contradicts the base becomes a *Decision for the operator*), resolve the markers and run `node "${CLAUDE_PLUGIN_ROOT}/scripts/project-base.mjs" update <root> --resolved` — it checks that no marker is left, accepts the file as merged (the project's side included) and bumps the version.

## 3. The migration note

Read the system's release notes between the old version and the new one (the `CHANGELOG.md` of the `ichikawacraice/wicomm-atelie` repository: one entry per base version, with *What changes* and *Migration*). A MAJOR brings screen migration steps: list them as work, don't apply them silently.

## 4. Tokens and guards

If the project uses `@wicomm/tokens` and `@wicomm/guardas`, move both to the new version, from the public npm (`npm install @wicomm/tokens@<version> @wicomm/guardas@<version>`) and run the guards: a new rule comes in with a ratchet, so the current count becomes the baseline and only what's new fails. Package not published: say so and carry on.

**Project installed from GitHub Packages** (`package.json` with `npm:@wicomm-projects/…` or `.npmrc` with `@wicomm-projects:registry`): the packages moved from there to the public npm, and the old registry gets no new versions. Switch to the name, in the same `npm install` above, always with the version (`@<version>` or `@latest`: without it, npm reuses the alias in `package.json`); remove the two `npm.pkg.github.com` lines from `.npmrc` (an empty file goes); remove `NODE_AUTH_TOKEN` and `packages: read` from the project's CI, if they only served the packages. If `docs/deploy.md` says to build on the machine (`vercel build --prebuilt`), tell the person the reason is gone (the rule that asked for it was revoked) and that the deploy can go back to Vercel's: recommend it, without switching silently, because it touches their release.

## 5. The installed components

For each component in `pecas` of `design/design-system.json`:
- **As installed** (same hash): `npx shadcn@<pinned version> add @wicomm/<component> --overwrite` at the new version, and record the new hash.
- **Edited in project:** **don't overwrite.** Show the diff (`npx shadcn@<pinned version> add @wicomm/<component> --diff`) and recommend: the edit goes back to the registry as a proposal (skill `kit-component`, step 4) or is discarded.

## 6. Done when

`/design-wicomm:status` shows the current version, no pending conflict in `design/`, build and guards green. Tell the person what changed (version from → to, documents merged, components updated, components with drift and the recommendation for each).
