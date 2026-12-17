---
name: nextjs
description: Next.js 15/16 with the App Router — server/client boundary, async params and cookies, cache (fetch, "use cache", revalidate), Server Actions, proxy.ts, Turbopack, hydration, metadata and environment variables. Use when writing or debugging app/, route handlers, middleware/proxy, a hydration error, a page that doesn't update or got slow, or when upgrading Next.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Next.js (App Router, 15 and 16)

Text adapted from affaan-m/ECC (MIT). **First find out the version** (`next` in `package.json`) and whether the project uses `app/` or `pages/`: almost every mistake here is advice for one version applied to another. API question: the `docs` agent (context7) instead of memory. **VTEX FastStore** is Next underneath, but pins its own version and structure (`@faststore/core`); don't assume the App Router or `proxy.ts` there, read what is installed.

## What changed (check the version before applying)

**Next 15**
- `params`, `searchParams`, `cookies()`, `headers()`, `draftMode()` are **async**: `const { id } = await params;`. In a client component, `use(params)`. Codemod: `npx @next/codemod@canary upgrade latest`.
- `fetch`, GET routes and the client Router Cache **no longer cache by default**. Caching is now opt-in: `fetch(url, { cache: "force-cache" })`, `next: { revalidate: 60, tags: ["product"] }`, `export const dynamic = "force-static"`.
- `after()` runs work after the response. `<Form>` from `next/form`. React 19.

**Next 16**
- **Turbopack is the default** in `dev` and `build`. Webpack plugins only exist with `--webpack`.
- **`middleware.ts` became `proxy.ts`** (exported function `proxy`, Node runtime). **Don't flag `proxy.ts` as an error in Next 16**, and don't rename it back: it breaks.
- **Cache Components**: `cacheComponents: true` in `next.config`. Everything is dynamic by default and you mark what gets cached with the **`"use cache"`** directive (function, component or file), with `cacheLife("hours")` and `cacheTag("product")`. Replaces `experimental.ppr`, `dynamicIO` and, in practice, `unstable_cache`. Request data (`cookies()`, `headers()`, `searchParams`) stays **outside** the `"use cache"` scope: read it outside and pass it as an argument.
- `revalidateTag(tag, "max")` now takes the cache profile as its 2nd argument. In a Server Action that needs to read what it just wrote, `updateTag(tag)`; `refresh()` refreshes the route.
- React Compiler stable (`reactCompiler: true`). `next lint` removed (run ESLint/Biome directly). Node 20.9+. A parallel route requires `default.js`.

## Server and Client (the golden rule)

1. Everything in `app/` is a Server Component until there is a `"use client"`. Put the directive on the **leaf** (the button, not the page).
2. A third-party library that uses state/effects without `"use client"` breaks on the server: wrap it in your own component with the directive.
3. A context provider (theme, Query, auth) is a Client Component that receives `children` and sits in the layout; the rest stays server.
4. Pass a Server Component into a Client Component **as `children`/a prop**, never by importing it.
5. `import "server-only"` in a database/secret module; `client-only` for the reverse.
6. Props to the client: only what's needed and serializable.

## Cache: who is serving stale data?

Diagnosis in order:
1. Which version? (15 = opt-in; 16 with `cacheComponents` = `"use cache"`; 14 or earlier = aggressive caching by default.)
2. Is the route static or dynamic? `next build` lists `○` (static) and `ƒ` (dynamic). Using `cookies()`/`headers()`/`searchParams` makes it dynamic.
3. Is there a tag/`revalidate` where the data changes? A Server Action that writes calls `revalidatePath("/products")` or `revalidateTag(...)`/`updateTag(...)`.
4. CDN/edge in front (Vercel, Cloudflare, VTEX): look at the response's `Cache-Control`; Next's cache isn't the only one.
5. The client Router Cache: `router.refresh()` or `refresh()` in the action.

`React.cache` only dedupes within one request; it isn't a cache across users.

## Server Actions

- `"use server"` in **its own file** (or inline in a Server Component). It can't be defined in a `"use client"` file; import it from there.
- It is a public endpoint: validate with a schema, **authenticate inside** and check the record's owner. A variable captured by a closure is encrypted, but that isn't authorization.
- Return errors as data (`useActionState`); don't throw for form validation.
- `redirect()` outside the `try/catch` (it throws on purpose).

## Route handlers and proxy

- `app/api/x/route.ts` exports `GET`, `POST`…; async `params`: `ctx: { params: Promise<{ id: string }> }`.
- Webhook: read the raw body (`await req.text()`) to check the signature before `JSON.parse`; handle repeated events with idempotency.
- `proxy.ts` (16) / `middleware.ts` (≤15): light auth, redirects, rewrites, headers. Don't run heavy database queries in it. The `matcher` excludes `_next/static`, images and `favicon`.
- Real authorization lives at the **data source** (Server Component, action, RLS), not only in the proxy.

## Hydration (`Hydration failed…`)

Causes, from most to least common:
1. A value that differs between server and client: `Date.now()`, `Math.random()`, `new Date().toLocaleString()` (time zone/locale), `window`/`localStorage` read in render. Fix: read it in `useEffect`/`useSyncExternalStore`, or render the same and adjust afterwards.
2. Invalid HTML: `<div>` inside `<p>`, `<a>` inside `<a>`, `<tr>` outside `<tbody>`.
3. A browser extension touching the DOM (confirm in an incognito window).
4. `suppressHydrationWarning` only on a leaf with an expected difference (a clock), never on a subtree.
5. `next/dynamic` with `ssr: false` only inside a Client Component.

## Metadata, SEO and images

- `export const metadata` / `generateMetadata` (async, with `await params`); data shared with the page: `React.cache`. Canonical in `alternates.canonical`; `app/sitemap.ts`, `app/robots.ts`; JSON-LD in a `<script type="application/ld+json">` (serialize with `JSON.stringify(data).replace(/</g, "\\u003c")` so product data can't close the `</script>` tag).
- `next/image` with `width`/`height` (or `fill` + `sizes`), `priority` on the LCP image; `remotePatterns` in the config for an external domain (VTEX CDN, Supabase Storage).
- `next/font` self-hosts and avoids CLS.
- `useSearchParams` in a static route needs a `<Suspense>` above it, or the build complains.

## Special files

`loading.tsx` (the route's Suspense), `error.tsx` (**Client Component**; catches errors from the tree below, not from the same segment's `layout.tsx`; for the root layout use `global-error.tsx`), `not-found.tsx` + `notFound()`, `template.tsx` (remounts on every navigation, `layout.tsx` doesn't).

## Environment variables

- `NEXT_PUBLIC_*` is **replaced at build time** and goes to the browser: never a secret, and changing the value at runtime doesn't change the bundle (rebuild).
- Without the prefix it only exists on the server. Validate at startup (`zod` over `process.env`) to fail early.

## Turbopack and build

- Slow dev: check that it's on Turbopack (the default in 16), that `.next` isn't being wiped every time, and whether there is an import from a huge barrel.
- Bundle weight: `@next/bundle-analyzer` (or the experimental analyzer in 16.1+).
- A webpack plugin with no equivalent: `next dev --webpack` / `next build --webpack` as a temporary way out, and open a task to migrate.
- Docker: `output: "standalone"`.

Source: adapted from affaan-m/ECC (MIT)
