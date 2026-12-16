---
name: performance
description: How to measure and optimize performance without guessing — baseline and correctness before touching anything, one hypothesis at a time, Core Web Vitals targets (LCP, INP, CLS), API p50/p95/p99 latency, bundle size, build and test time, and the map of which bad metric points to which cause in React/Next. Use when someone says "it's slow", "make it faster", "improve the LCP", when comparing before/after a PR, or before optimizing anything. To analyze code for a bottleneck, use the stack:performance agent.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Performance

**Don't optimize without a number.** Without a measurement, you trade an imaginary bottleneck for real complexity. The `stack:performance` agent applies this skill to code.

## Before touching anything (mandatory)

Write down, in the plan or the PR:

1. **The operation** (route `/product/[slug]`, endpoint `GET /api/orders`, the build).
2. **The correctness gate** that stays green (the affected tests, the result that must not change).
3. **The metric** (LCP, p95, rows/s, cost, memory) and **the measured baseline** — same machine, same data, more than one run.
4. **The budget**: how many variants, how much time, how much cost, what impact on data.

Without all four, the work is measuring, not optimizing. An unrealistic request ("20x faster") keeps its ambition and gets a measurable limit.

## The loop

1. Measure the baseline.
2. Find the bottleneck **from evidence** (profile, `EXPLAIN`, network waterfall, bundle analyzer), not from a hunch.
3. One hypothesis per variant; change **one** thing.
4. Run with the same input shape as the baseline.
5. Discard what breaks the correctness gate or doesn't repeat.
6. Keep the fastest safe variant; record it.
7. Run the baseline and the winner again to confirm the difference.

Record it in a table (the PR will do):

```text
Variant    | Hypothesis          | Command             | Time  | Correct? | Note
baseline   | current path        | npm run job         | 120s  | yes      |
batch-500  | fewer DB round trips| job --batch 500     | 42s   | yes      | winner
parallel-8 | more workers        | job --workers 8     | 31s   | no       | hits the rate limit
```

**Stop** when the gain falls within the noise, correctness fails, the cost goes over budget, or you're changing more things than you can explain. Say "best safe variant measured", not "optimal", unless the search was exhaustive.

A variant only becomes the default with: green tests, a gain that repeats or is explained, an obvious rollback, the change in the code (not just in your terminal), and the commands and numbers in the summary.

## What to measure

### Page (browser)

| Metric | Target (good) |
|---|---|
| LCP | < 2.5 s |
| INP | < 200 ms |
| CLS | < 0.1 |
| TTFB | < 800 ms |
| JS per page (gzip) | < 200 KB as a starting point |

Measure in the field (real data, Search Console/CrUX) **and** in the lab (Lighthouse, Chrome's Performance panel, mobile network/CPU throttling). The lab finds the cause; the field says whether it matters. Total weight, number of requests, render-blocking resources and third-party scripts count too.

### API

100 calls per endpoint, report **p50, p95, p99** (the average hides the tail), response size and status; repeat with concurrency (e.g. 10 in parallel). Compare with the agreed target (SLA). Slow query: `EXPLAIN (ANALYZE, BUFFERS)` (`stack:postgres`).

### Build and feedback

Cold build, HMR, `tsc`, lint, test suite, Docker build. Whoever waits on these all the time pays the highest interest.

## Which metric points where (React / Next)

| Bad metric | Look first at |
|---|---|
| LCP | request waterfalls, initial JS, main image without priority/`preload`, data fetched late |
| INP | excessive re-renders, long work on the main thread, heavy handler, hydration |
| CLS | image/video without dimensions, font swapping, content inserted above what is already on screen |
| TBT / slow load | bundle size, barrel imports, heavy library, third-party script |

Order of attack in React: **`await` waterfalls** and **bundle size** first (they pay the most); then server-side performance (Server Components, request cache); only then re-renders and JS micro-tweaks. Changing `useMemo`/`useCallback` without a profile almost never pays, and with the React Compiler it is noise. The React rules themselves live in this plugin's `react` skill.

Tools: `@next/bundle-analyzer`, React DevTools Profiler, Lighthouse, Chrome's Network panel, `EXPLAIN`, `pg_stat_statements`.

## After shipping

Compare against the baseline in production (RUM/Search Console/latency logs) a few days later. A regression that only shows up with real traffic doesn't show up in the lab.

Source: adapted from affaan-m/ECC (MIT) — `benchmark`, `benchmark-optimization-loop` and `react-performance` (the latter, in turn, from Vercel Labs `react-best-practices`, MIT).
