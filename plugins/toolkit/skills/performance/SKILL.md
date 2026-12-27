---
name: performance
description: Investigates a concrete slowness with measurement before and after — baseline, one hypothesis at a time, Core Web Vitals (LCP, INP, CLS), bundle, React render, memory leak, API and slow queries. Use when someone says "it's slow" ("está lento"), "Lighthouse complained", "improve the LCP" ("melhora o LCP"), "this endpoint takes too long" ("esse endpoint demora"), when comparing before/after a PR or before optimizing anything. For general React/Next patterns while writing code, use react-best-practices.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Performance

**Don't optimize without a number.** Without the before measurement, don't propose a fix: propose how to measure.

**This skill or `react-best-practices`?**
- `react-best-practices`: patterns when writing or reviewing React/Next code (no concrete complaint).
- This one: there is a concrete slowness (a page, an endpoint, the build) and the cause has to be found by measurement and the gain proven.

## 1. Before touching anything (mandatory)

Write down, in the PR or the conversation:

1. **The operation**: route `/product/[slug]`, endpoint `GET /api/orders`, the build.
2. **The correctness gate**: the affected tests and the result that must not change.
3. **The metric and the measured baseline**: same machine, same data, more than one run.
4. **The budget**: how many variants, how much time, what cost.

Without all four, the work is measuring, not optimizing. An unrealistic request ("20x faster") gets a measurable limit.

## 2. Targets

| Metric | Good |
|---|---|
| LCP | < 2.5 s |
| INP | < 200 ms |
| CLS | < 0.1 |
| TTFB | < 800 ms |
| JS per page (gzip) | < 200 KB, as a starting point |
| API | p50, p95, p99 (the average hides the tail) |

This skill measures; which modern pattern to write is the framework's own documentation.
Measuring in a real browser (performance trace, LCP/INP/CLS, network, console): Playwright or the browser tools the session has.
Baseline target goes in the project's CLAUDE.md/AGENTS.md (`This project's Baseline target is …`); none means Widely available.

Lab (Lighthouse, the Performance panel with mobile throttling, against a production build) finds the cause; field (CrUX, Search Console, RUM) says whether it matters.

## 3. The loop

1. Measure the baseline.
2. Find the bottleneck **from evidence** (profile, `EXPLAIN`, waterfall, bundle analyzer), not from a hunch. Order of gain and tools: [references/where-to-look.md](references/where-to-look.md).
3. **One hypothesis per variant**; change one thing only.
4. Run with the same input as the baseline.
5. Discard what breaks the correctness gate or doesn't repeat.
6. Run the baseline and the winner again to confirm.

Record it in a table:

```text
Variant    | Hypothesis           | Command          | Time | Correct? | Note
baseline   | current path         | npm run job      | 120s | yes      |
batch-500  | fewer DB round trips | job --batch 500  | 42s  | yes      | winner
parallel-8 | more workers         | job --workers 8  | 31s  | no       | hits the rate limit
```

**Stop** when the gain falls within the noise, correctness fails, the cost goes over budget or you're changing more than you can explain. Say "best safe variant measured", not "optimal".

## 4. Hand back

- The before measurement (command and number).
- The bottlenecks in order of expected gain, each with `file:line`, cause and proposed change.
- How to measure afterwards and which number to expect.
- What is **not** worth touching (small gain, bigger risk).

Applied the change? Run the same measurement and show before/after. **Without the after, don't say "it improved".** A variant only becomes the default with green tests, a repeated gain, an obvious rollback and the numbers in the PR.

## 5. After shipping

A few days later, compare with the baseline in production (RUM, Search Console, latency logs). A regression that only shows up with real traffic doesn't show up in the lab.

Source: adapted from affaan-m/ECC (MIT) — `benchmark`, `benchmark-optimization-loop`, `react-performance`.
