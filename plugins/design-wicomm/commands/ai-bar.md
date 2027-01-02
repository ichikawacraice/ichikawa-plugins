---
description: '[artemis|empiria|izanagi|octo|prometheus|talos] Installs the Wicomm AI bar (the Wicomm Station frame) in a Next app of the family, from the registry, the same in every app (ANATOMY, CASCO-05).'
argument-hint: "[artemis|empiria|izanagi|octo|prometheus|talos]"
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

Install the Wicomm AI bar in this app, from the `@wicomm` registry, without redesigning anything (ANATOMY, CASCO-05). This app's id as given: `$ARGUMENTS` (empty = infer it from the repository name and confirm with me).

1. **Check first.** The app is Next with the App Router and already uses the registry: `components.json` with `"registries": { "@wicomm": "https://wicomm-atelie.vercel.app/r/v0.2.0/{name}.json" }`. Without that, run `/design-wicomm:new` first (new project) or its step 1. The id must be on the registry's list (`artemis`, `empiria`, `izanagi`, `octo`, `prometheus`, `talos`); a new AI goes into the atelier theme first (`temas/wicomm/ias/` in `wicomm-atelie`, with its figure), not into the app.
2. **Install:** `npx -y shadcn@4.21.5 add @wicomm/barra-das-ias --yes`. It writes `components/barra-das-ias.tsx`, `lib/ias-da-wicomm.ts`, `lib/barra-das-ias-no-next.tsx` and `lib/barra-aberta-no-servidor.ts`, and brings the logo and the monogram.
3. **Wire it into the root layout** (`app/layout.tsx`, an `async` server component): wrap all the content of `<body>`, the shell included, with
   ```tsx
   <BarraDasIasNoNext atual="<id>" comBarra={…} foraDaBarra={[…]} abertaInicial={await barraAbertaNoServidor()} pessoa={{ id, nome, foto }}>
   ```
   - `pessoa`: who is logged in (`foto` is an `https` URL or `null`; without it, the initials show).
   - `comBarra`: the logged-in person may see the AIs (the role decides); on screens without login, `false`.
   - `foraDaBarra`: prefixes of the full-screen routes (the Editor, for example), as strings: the server layout can't pass a RegExp to the client.
4. **Old copy:** if the app already had its own bar (component, list of AIs, figures in `public/`), delete it and switch the imports to the registry's. The cookie is now called `barra-das-ias`: whoever had the bar hidden sees it open once — say so in the PR.
5. **Don't adapt.** Class, measure, motion and text are the registry's. If something doesn't fit, say what and stop: the fix goes to the registry (`wicomm-atelie`), not to the app's copy.
6. **Check:** typecheck, tests, `wicomm-guardas` and build, with the output in view; open the app in both themes, with the bar open and hidden. The guide and the prompt are at `https://wicomm-atelie.vercel.app/catalogo/barra-das-ias/`.
