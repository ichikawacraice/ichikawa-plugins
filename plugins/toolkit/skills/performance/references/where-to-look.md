# Where to look for the bottleneck

## How to measure each thing

- **Page:** `npx lighthouse <url> --only-categories=performance --output=json`, preferably against a production build; LCP, INP, CLS, TBT. Total weight, number of requests, render-blocking resources and third-party scripts count too.
- **Bundle:** `@next/bundle-analyzer` (Next), `rollup-plugin-visualizer` (Vite), `source-map-explorer`. Find what weighs before cutting.
- **Render:** React DevTools Profiler (what re-renders and why).
- **Memory:** two heap snapshots in Chrome DevTools, before and after the action; look for detached DOM nodes and listeners.
- **API:** 100 calls per endpoint; report p50, p95, p99, response size and status; repeat with concurrency (e.g. 10 in parallel).
- **Database:** `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_statements`.
- **Build and feedback:** cold build, HMR, `tsc`, lint, test suite, Docker build. Whoever waits on these all the time pays the highest interest.

## Which metric points where (React / Next)

| Bad metric | Look first at |
|---|---|
| LCP | request waterfalls, initial JS, main image without priority/`preload`, data fetched late |
| INP | excessive re-renders, long task on the main thread, heavy handler, hydration |
| CLS | image/video without dimensions, font swapping, content inserted above what is already on screen |
| TBT / slow load | bundle size, barrel imports, heavy library, third-party script |

## Where it usually is (in order of gain)

1. **Network and server:** sequential `await`s that would fit in `Promise.all`; N+1 (a query in a loop); a query without an index or without `limit`; a response without cache (`Cache-Control`, the framework's cache); no compression.
2. **Initial load:** image without dimensions, without `next/image` or `srcset`, without priority on the LCP image; font without `font-display`/preload; third-party JS (tag manager, chat) loaded early; the whole route in one bundle (`lazy`, `dynamic`); a whole library imported (`lodash`, `moment`, icons).
3. **Server in React:** Server Components, request cache.
4. **React render:** heavy work in render; a long list without virtualization; a context whose value changes all the time; an unstable `key`; state too high up. `memo`/`useMemo`/`useCallback` only where the Profiler shows a gain; with React Compiler on, almost never by hand.
5. **Leak:** a listener, interval, subscription or `fetch` without cleanup; a closure holding large data.
6. **Algorithm:** array search inside a loop (use `Map`/`Set`); `sort` in a loop; string concatenation in a loop.

## E-commerce

The LCP of a PDP and PLP is usually the product's main image: no `loading="lazy"` on it, with priority/`preload`, the right size and a modern format. Price, stock and badges loaded later can't push the layout (CLS).
