---
name: new-project
description: Starts a new Wicomm React app already inside the design system — detects the project type, runs the short interview that becomes PRODUCT and sets the density, stamps the base (DESIGN, ANATOMY, CONVENTIONS) into design/, writes design/design-system.json, connects the plugin and the registry in the project and takes the first screen through the designer and the critic. Use when the person is about to create or start a new Wicomm React app, panel or system ("new project", "start an app from scratch", "bootstrap", "set up the base of a new system", `/design-wicomm:new`). Not for a project that already exists (that's `audit-project`) nor for a FastStore or Wake store.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# New project in the Wicomm system

The project is born with the base copied and stamped, with the process switched on and with the first screen decided by the designer and judged by the critic. What counts here is the plugin base: `${CLAUDE_PLUGIN_ROOT}/base/` (DESIGN = how it looks, ANATOMY = what goes where, CONVENTIONS = how the code holds up both).

## 1. Detect the type (stop if it isn't a React app)

Read the root `package.json` (and the front's, in a monorepo). Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/measure-drift.mjs" <root> --folder <front> --json` and look at `stack`.
- **React app (Next or Vite)** → go on.
- **Store** (`stack.store: true`: FastStore, VTEX, Wake) → stop and say it's out of scope: a store carries the client's brand and another component kit (Q627).
- **Project that already has screens** (more than a handful of screen files, or a full `components/ui`) → it isn't a new project: propose `audit-project`.
- **Tailwind v3** (`stack.tailwindV3`) → the system is Tailwind v4 only: migrate first (`npx @tailwindcss/upgrade@<pinned version>`, with the person's ok) and only then install tokens and components.
- **Empty folder** (or with only `.git` and `.claude`) → create the app first, with the person's ok for the command. Next, at the version the registry proves (`num-next-vazio`): `npx -y create-next-app@16.4.3 . --ts --tailwind --app --no-eslint --no-src-dir --import-alias "@/*" --use-npm --turbopack --yes`. Vite: `npm create vite@<pinned version> -- --template react-ts` plus Tailwind v4. The system is Tailwind v4 only.

## 2. Short interview (becomes `design/PRODUCT.md`)

Four questions, in a single message, each with your recommendation:
1. **Who uses it** (roles) and **what for** (the main task of each role).
2. **On what screen and width** (office laptop? phone in the field?) and **how often** (all day × now and then).
3. **The first screen** to build and its archetype (ANATOMY, ARQ-01).
4. **Is it a Wicomm Station app** (one of the Wicomm AIs: Ártemis, Empiria, Izanagi, Octo, Prometheus, Talos)? Recommend *yes* when the name or the request is one of theirs; a *yes* brings the AI bar (step 4).

The frequency sets the **density** (DESIGN): someone who operates it all day → `instrumento` (DENS-01); someone who uses it now and then, the end customer included → `site` (DENS-02). The brand is Wicomm, which ships with this plugin (`theme/`): don't ask about color or font. Write `design/PRODUCT.md` with the answers (roles, usage scenes, reference width, density and why).

## 3. Stamp the base and write the configuration

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/project-base.mjs" stamp <root> --density <instrumento|site> --folder <front>
```

This copies DESIGN, ANATOMY and CONVENTIONS to `design/` (and the untouched copy to `design/.base/`, the ancestor for updates) and writes `design/design-system.json` with `versao`, `densidade`, `pasta` and the hashes. If it says it **kept** a document that already existed, stop and ask the person (recommendation: move the old one to `design/legacy/` and stamp again). Complete `design/design-system.json` with:
- `fontes`: `["design/PRODUCT.md", "design/ANATOMY.md", "design/DESIGN.md", "design/CONVENTIONS.md"]`
- `kit`: the components folder (e.g. `<front>/src/components/ui`)
- `revisoes`: `docs/design/revisoes`
- `largura`: the reference width from the interview (default 1280)
- `pecas`: `{}` (`kit-component` records each installed component)

And in the project:
- **`.claude/settings.json`**: `extraKnownMarketplaces` with the `ichikawa-plugins` marketplace and `enabledPlugins: { "design-wicomm@ichikawa-plugins": true }` — the plugin is switched on only in Wicomm's internal project, through this file, never on the account. Whoever opens the project in Claude Code gets the invitation to install it. Then the `design-wicomm:apply-theme` skill connects the project to the theme.
- **`CLAUDE.md`**: a short "Wicomm design system" block saying that every new screen goes through the `designer` and the `ui-critic` (on an adjustment to an existing screen, the critique is optional), that the norm is in `design/`, and that the 24/30 score (28/35 at site) is the PR gate (CONV-19, CONV-20).
- **`docs/deploy.md`**: copy `${CLAUDE_PLUGIN_ROOT}/skills/new-project/templates/deploy.md` and replace `<app>`, `<folder>` and `<team>` with the project's. It says the production deploy is Vercel's on every push to `main` (the `@wicomm` packages come from the public npm, without a token) and how to check it and roll back.
- **`components.json`** with the `@wicomm` registry in `registries`, when the registry is published (see step 4).

## 4. Tokens, components, shell and guards — what already exists

Check before promising: the `@wicomm/tokens` package, the `@wicomm` shadcn registry and the `@wicomm/guardas` package are separate slices of the system and may not be published yet.
- **Published:** install the tokens and the guards from the public npm, by name (`npm install @wicomm/tokens @wicomm/guardas`, without `.npmrc` or a token; details in `design-system/docs/installing-packages.md` in the kit repository) — the tokens are the CSS for Tailwind v4 —, bring the Wicomm style from the registry (step 1), bring the primitives and the **shell** (sidebar, header, breadcrumb, title — ANATOMY, CASCO-01) with `kit-component`, switch the guards on in the test with a zero baseline and create the `/atelie` route (CONV-23). In the order the pilot proved:
  0. **The registry.** The published registry is `https://wicomm-atelie.vercel.app/r/v0.1.0/{name}.json` and it is **public**: `shadcn` downloads it without a password, header or environment variable (since 13/11/2026; only the atelier showcase asks for a password). Check before going on: `curl -s -o /dev/null -w "%{http_code}" https://wicomm-atelie.vercel.app/r/v0.1.0/registry.json` must give `200`.
  1. **The style.** First write `components.json` (the one from `shadcn init`, with `"style": "new-york"`, `"tailwind": { "css": "app/globals.css", "cssVariables": true, … }` and the `@/` `aliases`) already with the registry: `"registries": { "@wicomm": "<registry url>/{name}.json" }`. Then `npx -y shadcn@4.21.5 add @wicomm/estilo --yes`: it gives the same `globals.css` as `init` (checked in F319). `init @wicomm/estilo` asks whether to overwrite `components.json` and, if accepted, loses `registries`. An older project with `"headers": { "x-vercel-protection-bypass": … }` in `registries` keeps working; the header can go.
  2. In a single `add`, all the components (`registry:ui` and `registry:lib` from the registry's `registry.json`), the `casco` and the block for the first screen's archetype: `npx -y shadcn@4.21.5 add @wicomm/button @wicomm/card … @wicomm/casco @wicomm/lista --yes`. Every name takes the `@wicomm/`: `toast` without the prefix is shadcn's, which the CLI refuses. `casco` also installs the header (`cabecalho-do-app.tsx`) and the context switcher (`menu-do-contexto.tsx`): `casco-no-next.tsx` mounts them. An app with nothing to put there (a single team, nothing to switch) removes `cabecalho` from `casco-no-next.tsx` and **then** deletes the two files (deleting first breaks the build through the import; removing without deleting leaves `componente-que-ninguem-monta` failing); they come back through `add` when the app needs them.
  2b. **The `create-next-app` page** (`app/page.tsx`) is Next's showcase, with literal color, the palette directly and glass: on its own it fails four guards. Replace it with a `redirect` to the first screen.
  3. **The root layout** (`app/layout.tsx`): the Archivo font with the width axis through `next/font` (`variable: "--font-archivo"`, TIPO-01), `<ScriptsAntesDoDesenho />` from `@/lib/antes-do-desenho` in `<head>`, `lang="pt-BR"` and `suppressHydrationWarning` on `<html>`. Without this the text falls back to the system font and the theme flickers.
  3a. **Wicomm Station app:** with the root layout ready, follow the `/design-wicomm:ai-bar <id>` command (`${CLAUDE_PLUGIN_ROOT}/commands/ai-bar.md`): the registry's AI bar, around the shell (ANATOMY, CASCO-05). An app outside the Station doesn't get it.
  4. **The guards:** `"test": "wicomm-guardas"` in `package.json` and a CI workflow that runs `npm ci && npm test` (the packages are public: the job needs no token). The `guardas` key in `design/design-system.json` needs: the `glossario` for `o-vocabulario-da-tela` (code word → screen word; the registry block speaks the example's word, like "pedido"); `ignorar: ["<app>/atelie/"]` (the atelier is a catalog, not a product screen); and, switched off with the reason, the guards whose subject the app doesn't have yet (`a-tela-de-entrada-tem-o-botao-grande` without an Entry screen, `o-erro-de-submissao-alcanca-os-olhos` without a form), which come back with it. A guard that found nothing to examine is an error (CONV-14), not green.
  5. **The `/atelie`:** the registry doesn't have the atelier item yet. Until it does, the route shows each installed component live, with `data-vitrine="<name>"`, on one stage per theme (one iframe for light and another for dark: `.dark` on `<html>` can't be undone inside a container).
  6. Record each component in `pecas` of `design/design-system.json` (`kit-component`, section 3).
- **Not published yet:** don't copy a component by hand or invent a token. Write what was left out in a "Missing from the system" list in `design/PRODUCT.md` (which package, which step) and carry on: the base and the process already apply without them.

## 5. The first screen through the process

1. `designer` subagent: architecture review of the first screen (skill `ui-architecture-review`), saved in `docs/design/revisoes/`.
2. `ui-critic` subagent on the review. Below the threshold or with a high caveat: back to the designer (at most 2 re-critiques).
3. The screen's code **as the review approved it** (CONV-21), with kit components and tokens.
4. `ui-critic` subagent on the code.

You save each critique at the end of the review file (skill `ui-critique`, *Saving the critique*): without it `/design-wicomm:status` has no score.

## 6. Done when

- The app starts (`npm run dev` without errors) and the build passes.
- `design/` has the four documents and `design/design-system.json` has the version; `node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` shows the version and "same as base".
- The first screen has a critique at or above the threshold (24/30; 28/35 at site), saved in the review file (`status` shows the score).
- `docs/deploy.md` exists and describes the deploy, the check and the rollback.
- Whatever depended on an unpublished package is on the "Missing from the system" list.

At the end, tell the person: what was created, the first screen's score, and what is on the "Missing from the system" list.
