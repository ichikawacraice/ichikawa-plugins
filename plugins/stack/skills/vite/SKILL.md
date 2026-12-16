---
name: vite
description: Vite for React/TypeScript apps — vite.config, environment variables (VITE_ is not a secret), dev proxy, chunks, a build that doesn't type-check, library mode, pre-bundling, SPA deploy and common errors (stale chunk after deploy, Docker, monorepo, allowedHosts). Use when touching vite.config.ts, .env, a slow or broken build, HMR trouble, or when upgrading Vite.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Vite

Text adapted from affaan-m/ECC (MIT). Check the version: **Vite 7** uses Rollup/esbuild; **Vite 8** switches to Rolldown and Oxc (options become `build.rolldownOptions`, `minify: "oxc"`; if something in the config doesn't exist, look up your version's migration guide with the `docs` agent). Node 20.19+ or 22.12+.

## Minimal config

```ts
// vite.config.ts
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ["VITE_"]); // explicit prefix
  return {
    plugins: [react(), tailwindcss(), tsconfigPaths()],
    server: command === "serve" ? { port: 3000, proxy: { "/api": { target: env.VITE_API_URL, changeOrigin: true } } } : undefined,
    build: { sourcemap: false },
  };
});
```

- Always `defineConfig` (type inference). An alias already in `tsconfig.json` comes in through `vite-tsconfig-paths`, not 30 lines of `resolve.alias`.
- React Compiler: `react({ babel: { plugins: ["babel-plugin-react-compiler"] } })`.
- Tailwind v4: the `@tailwindcss/vite` plugin, no PostCSS and no `tailwind.config`.

## Environment variables

- Only what starts with `VITE_` reaches browser code, via `import.meta.env.VITE_X`. Types in `vite-env.d.ts` (`/// <reference types="vite/client" />`; declare yours in `ImportMetaEnv`).
- **`VITE_` is not a security boundary.** The value is written as plain text into the bundle; minifying doesn't hide it. Only a public URL, a flag, a public key. An API token, a database URL, Supabase's `service_role` live on a server (function, Edge Function) that the app calls.
- **Pitfalls:** `loadEnv(mode, root, "")` loads **everything**, secrets included, and a `define` inlines them into the client; use a prefix list. `envPrefix: ""` exposes everything.
- Files: `.env`, `.env.local`, `.env.[mode]`, `.env.[mode].local` (the `.local` ones in `.gitignore`). `import.meta.env.MODE/DEV/PROD/BASE_URL`.
- Changed `.env` with the server running? Restart it.

## `vite build` doesn't type-check

It only transpiles: a TypeScript error reaches production. Run `tsc --noEmit` (or `tsc -b`) in CI and in the gate, or use `vite-plugin-checker` in dev. In a Tailwind/React app this is the cheapest mistake to avoid.

## Dev server

- **Proxy** to the back end: `server.proxy` (`changeOrigin: true` for a virtual host; `rewrite` to strip the prefix; `ws: true` for websockets). Avoids CORS in dev; in production CORS/rewrites belong to the server or the hosting.
- **Docker/container/tunnel:** `server.host: true` (0.0.0.0). Access through a tunnel domain (ngrok, Cloudflare) gives "Blocked request": add it to `server.allowedHosts`. Behind a reverse proxy: `server.hmr.clientPort`.
- **Monorepo:** a package outside the root is blocked; `server.fs.allow: [".."]` (or the workspace root).
- Slow dev: avoid a barrel `index.ts` (it loads everything it re-exports), write the extension in imports when the project allows, `server.warmup.clientFiles` for the hot routes, `vite --profile` + Speedscope to find the slow plugin.
- The pre-bundle cache lives in `node_modules/.vite`; a phantom error after switching branches or patching a dependency: delete the folder (or `vite --force`).
- CJS that gives an interop error in dev: `optimizeDeps.include: ["package"]`.

## Build and chunks

- Split by **route** with `React.lazy` + `import()`, which is what shrinks the entry the most. `manualChunks` only to split out a large, stable vendor (`react`, `react-dom`); never one chunk per package (hundreds of files).
- Analyze before cutting: `rollup-plugin-visualizer` (with `enforce: "post"`).
- `@vitejs/plugin-legacy` only with real data on old browsers: it bloats the bundle.
- A source map in production exposes the source code. Only upload it to Sentry and delete it from the deploy.
- `vite preview` tests the build; it is **not a production server**. Publish `dist/` to static hosting (Vercel, Cloudflare Pages, Nginx).

## SPA deploy

- A client route (`/product/123`) gives a 404 if the hosting doesn't rewrite everything to `index.html`: configure the rewrite (Vercel `rewrites`, Cloudflare `_redirects`, Nginx `try_files`).
- `base` when the app isn't at the domain root.
- **Stale chunk after deploy:** a user with the tab open requests `Page-abc123.js`, which no longer exists. Listen for the event and reload: `window.addEventListener("vite:preloadError", () => window.location.reload())`. Keep the old `assets/` online for a while, if you can.
- Headers: `assets/*` with `Cache-Control: public, max-age=31536000, immutable`; `index.html` with `no-cache`.

## Library mode

`build.lib` with `entry` and `formats`. Two cautions: (1) Vite **doesn't emit types**: use `vite-plugin-dts` or `tsc --emitDeclarationOnly`; (2) **externalize** peer dependencies (`react`, `react-dom`, `react/jsx-runtime`) in `rollupOptions.external` (`rolldownOptions` in 8), otherwise the consumer ends up with two Reacts.

## SSR

Building an SSR server by hand is framework-author work. In an app, use Next, React Router, TanStack Start or Astro. What you do touch: `ssr.noExternal` (forces an ESM-only package that breaks into the bundle) and `ssr.external`.

## Useful plugins

`@vitejs/plugin-react` (Babel; accepts the React Compiler), `@tailwindcss/vite`, `vite-tsconfig-paths`, `vite-plugin-checker`, `vite-plugin-svgr`, `vite-plugin-pwa`, `vite-plugin-dts`. Your own plugin is rare: start inline in the config (`name`, `enforce`, `apply`, `transform`/`resolveId`/`load` hooks; a virtual module with the `\0` prefix).

## Anti-patterns

`require()` in app code (Vite is ESM); `envPrefix: ""`; one chunk per package; expecting the build to type-check; treating `preview` as production; deleting `node_modules/.vite` only when "it errors" without knowing why; reassigning `import.meta.hot.data` (mutate its properties).

Source: adapted from affaan-m/ECC (MIT)
