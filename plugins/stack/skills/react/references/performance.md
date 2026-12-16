# Performance in React and Next

In order of gain. Measure before and after (Lighthouse, Profiler, bundle analyzer). Adapted from vercel-labs/agent-skills, `react-best-practices` (MIT, © Vercel), and from affaan-m/ECC (MIT).

## 1. Request waterfalls (biggest gain)

Every sequential `await` adds its full latency.

```ts
// bad
const user = await getUser(id);
const posts = await getPosts(id);

// good: independent calls in parallel
const [user, posts] = await Promise.all([getUser(id), getPosts(id)]);

// partial dependency: fire early, await late
const userP = getUser(id);
const postsP = getPosts(id);
const profile = await getProfile(id);
if (profile.private) return null;
const [user, posts] = await Promise.all([userP, postsP]);
```

- Check the cheap condition (prop, flag) **before** the remote `await`; move the `await` into the branch that uses the data.
- In a Server Component, two `await`s in the same component run in sequence. Split them into children (`<UserSection/>`, `<CartSection/>`) and React runs them in parallel, each behind its own `<Suspense>`.
- A loop with `await` inside: `Promise.all(items.map(...))`, with a concurrency limit if there are hundreds.

## 2. Entry bundle

- **No barrel (`index.ts`) in your own code**: import from the file (`@/components/Button`). For third-party libraries, Next has `optimizePackageImports` (icons, `lodash-es`, `date-fns` are already on the list); outside it, import by path.
- Heavy, non-critical component: `React.lazy` (Vite) or `next/dynamic` (Next). `ssr: false` only inside a Client Component.
- Third parties (tag manager, chat, analytics): after hydration. `next/script` with `strategy="afterInteractive"` or `"lazyOnload"`.
- `import()` with a path built from a variable defeats the bundler's analysis; list the branches.
- Find out what weighs before cutting: `@next/bundle-analyzer`, `rollup-plugin-visualizer`, `source-map-explorer`. Moment, all of lodash and an entire icon library are the usual suspects.

## 3. Server (RSC, actions, routes)

- `React.cache(fn)` dedupes within **one** request: three components calling `getUser(id)` make one query. Across requests, use the framework's cache (in Next 16: `"use cache"`; see the `nextjs` skill).
- Don't keep mutable state in a server module: it is shared across all users. Use `cookies()`/`headers()` or `AsyncLocalStorage`.
- Work that doesn't need to hold the response (logging, analytics, cache warming): Next's `after()`.
- Reading a static file/font: at module scope, once.
- Pass the client only the fields it uses; the same data passed to several Client Components is serialized several times.

## 4. Client-side data

- Data shared between components: TanStack Query or SWR (one request, one cache). Never `useEffect` + `fetch` for this.
- Global listener (scroll, resize) only once, with `{ passive: true }` on scroll.
- `localStorage` is synchronous: small payload, with a `version` field to migrate or discard the old format.

## 5. Re-renders

Only after measuring (and with the React Compiler on, almost all of this is automatic).

- Subscribe to the derived value, not the raw one: `useStore(s => s.cart.length > 0)`, not `useStore(s => s.cart)`.
- State read only inside a callback: read it on the spot (`store.getState()`), don't subscribe.
- Effect dependencies on primitives (`[id, name]`), not on an object recreated every render.
- Non-primitive default at module scope (`const EMPTY: Item[] = []`), otherwise it breaks the child's `memo`.
- `useTransition`/`startTransition` for non-urgent updates (filter, tab); `useDeferredValue` for expensive rendering that follows typing.
- Expensive initial state: `useState(() => parse(large))`.
- A value that changes all the time and shouldn't render (timestamp, last key pressed): `useRef`.

## 6. Rendering and CWV

- **LCP:** above-the-fold image with `width`/`height`, high priority (`priority`/`fetchpriority="high"`), no `loading="lazy"`; font with `font-display: swap` and only the critical weight preloaded; don't animate the LCP element from `opacity: 0`.
- **CLS:** dimensions on every image and embed, space reserved for what arrives later (price, badge, banner), skeleton with the final height.
- **INP:** break up long tasks; light handlers; `startTransition` for the click's heavy work; virtualize long lists.
- A list of hundreds of off-screen rows: `content-visibility: auto` with `contain-intrinsic-size`.
- Theme/language needed before hydration: a minimal inline script that sets `data-theme` on `<html>`; `suppressHydrationWarning` only on that node.
- Showing/hiding a tab or panel that keeps state: `<Activity>` (19.2) instead of unmounting.
- Animate `transform`/`opacity`; animated SVG: animate the wrapping `div`.
- Resource hints: `preconnect`/`preload` from `react-dom` for what the route always uses.

## 7. JavaScript in a hot loop

`Map`/`Set` for repeated lookups instead of `array.find`/`includes`; `toSorted()`; one `flatMap` instead of `filter().map()`; regex outside the loop; min/max with one loop, not `sort()`.

## Metric → where to look

| Metric | Look first at |
|---|---|
| LCP | waterfalls, entry bundle, above-the-fold image/font |
| INP | re-renders, long tasks, list without virtualization |
| CLS | dimensions, Suspense without a skeleton, late content |
| TBT | bundle, third parties, client JS |

Source: adapted from vercel-labs/agent-skills (MIT) and affaan-m/ECC (MIT)
