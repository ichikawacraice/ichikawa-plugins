---
name: lean-tests
description: Builds and reviews the test strategy so it costs little and doesn't lie — only the test that pays for itself, on the PR only what the diff reaches, the whole suite at the release gate, time measured per file, parallelism by cost and no flaky tests. Use on a new project or one without an affected-tests command, when the suite or the PR test got slow ("a suíte está lenta"), when a test fails sometimes ("teste instável"), or before writing many tests at once.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Lean tests

A test is a cost: each file charges on every PR, on every machine, forever. The goal isn't to have many tests, it's to know in a few minutes whether the change broke something. That takes two things: writing fewer and better tests, and running only what the change calls for.

The rules come from a project that went from a 9-min PR and a 40-min suite: over the last 100 PRs, worker time fell from 37.9 h to 8.5 h and intermittent failures went from 6% to 0. The numbers are theirs. Reuse the shape and measure your own.

For the cycle of one test, use `mattpocock-skills:tdd`. For screen tests (React), `ui-tests`.

## The three layers

| Layer | What runs | When |
|---|---|---|
| **Fix** | The file or case you're working on (`vitest run path -t name`) | On every red-green cycle |
| **PR test** | The tests the diff reaches, plus the typecheck | Before the push; it's what goes in the PR body |
| **Release gate** | The whole suite, no cache | Before going to the production branch (CI or local, depending on the project) |

What the PR test skips doesn't vanish: the release gate catches it. That's why you can be lean on the PR without fear, and why the release gate is never skipped.

## Write fewer, better tests

- **One test per behavior someone outside can notice.** If the typecheck already catches the error (object shape, contract between packages), the test doesn't pay.
- **Don't test the mock.** Asserting a double was called N times tests the double.
- **Don't test the library.** Zod, the ORM and React already have tests.
- **Before writing, look for the test that already covers it.** A repeated test costs double and breaks double.
- **A test pays only for what it asserts.** An effect that runs but isn't asserted (starting a CLI, network, build, browser) is cost and variance. Either the test asserts the effect, or it stops running it. Raising the timeout hides the problem.
- **Production waits become options.** Delays, retries and polling intervals become a parameter with today's default, and the test passes the short one. One test pins the defaults; the exception is the case that measures the delay itself.
- **Reuse the expensive part within the file:** one browser per file, not per case; the test repository built once and copied per case; the large read memoized.
- **An expensive file imports the module it proves directly,** not the package's `index.ts`. Importing the barrel evaluates the whole package, and any change in it wakes the test.
- **Split the monster file.** A package's time floor is its longest file: 700 s in a single file don't parallelize. Split by flow, with a shared setup helper.
- **End-to-end is for the flow that only exists whole** (checkout, login). Business rules are proven below, in unit tests.
- **A big snapshot proves nothing.** Nobody reads its diff, and it breaks on every shape change.

## No flaky tests

- **Wait for the event or the state, never a clock interval.** Under load, 20 ms becomes 200 ms, and the event is still the event. Use `await vi.waitFor(...)`, `findBy*`, the code's own promise, or `vi.useFakeTimers()` when time is the subject.
- **The double doesn't advance on its own.** The fake server changes state when the test says so (`tick()`), not on every read.
- **The test timeout is for catching the hung test, not the slow one.** Use something like 15× the most expensive case. A tight timeout measures the machine, not the code.
- **Every test subprocess has `timeout` and `killSignal: 'SIGKILL'`,** including `git`, shell and browser. The runner's clock doesn't cut a synchronous call.
- **The test server listens on an explicit `127.0.0.1`.** `listen(0)` on `::` lets another process take the port.
- **The port is 0, never a random pick.** Picking from a range collides with another session's suite (`EADDRINUSE`) and can land on a port `fetch` refuses (5060, 5061, 6000…: `bad port`). Code that needs to know its own port reads `server.address().port`. Measured: the random pick brought down 12% of runs under load.
- **A dependency outside git is a declared and asserted precondition** before measuring (variable, binary, database). Without it, green means "this machine", not "this code".
- **Fixed a flaky test? Prove it under load, with a control:** N runs of the new version side by side with the old one. A flake fixed without a control was just luck.

## Set it up in the project, in steps

Start at the step the project needs today and move up when measurement says so. At every step, the project's instructions (`CLAUDE.md` or `AGENTS.md`) declare four commands and one blind spot:

- the one-file command;
- the affected-tests command;
- the typecheck;
- the release-gate command;
- the blind spot: what the affected-tests selection doesn't see.

| Step | When | How |
|---|---|---|
| **0** | Whole suite in under ~1 min | Affected tests = the whole suite. Write that in the instructions ("affected tests = `npm test`, ~40 s"). Move up when it passes ~2 min. |
| **1** | Suite too slow for every PR | Selection by import graph: [`scripts/affected-tests.mjs`](scripts/affected-tests.mjs) (`vitest related` over the diff). |
| **2** | The gate caught a red that slipped through step 1's blind spot, or the PR test passes ~5 min even with the selection | Selection by the log of what each test actually read: the three `scripts/read-log*.mjs` and `scripts/affected-tests-from-log.mjs`. |
| **3** | Any time, as soon as there is a suite to measure | Time per file ([`scripts/slowest.mjs`](scripts/slowest.mjs)) and workers by cost. |

**Step 1's blind spot, written in the instructions:** the import graph doesn't see reads by path (`readFileSync`, `readdir`, glob, fixture, doc) nor subprocesses. If the project has a test that reads a doc or folder, a diff touching only that file doesn't wake the test.

Read [`references/steps.md`](references/steps.md) before setting up step 1, 2 or 3: the walkthrough of each, what to adjust at the top of the scripts, why each test gets into the selection, the cuts and the worker and CI rules.

The scripts in `scripts/` are templates: copy them to the project's `scripts/` and adjust the top. Steps 1 and 2 run with `--list-only` to show the selection without running it.

## Local database (Supabase/Postgres)

- **On the local database shared between worktrees, apply only migrations already on the trunk.** A migration from an open PR blinds the other branches' tests.
- **A database test skips only when the database is behind the tree.** With the database ahead, it measures and says which migrations are extra.
- **A database test doesn't depend on order or on another test's data.** Each creates what it uses, with a unique prefix, and doesn't delete what it didn't create.

## Diagnosis of an existing project

1. **Read the project's instructions and the `package.json`.** Is there an affected-tests command? How long does the suite take? Where does the full gate run?
2. **Measure one suite run with the JSON reporter** and run `slowest`. Note the total time, the 10 worst files and the fraction they take (usually 1% of the files taking half the time).
3. **For each of the worst, find the cause:** `sleep` or a production wait; real network or CLI; browser or repository built per case; monster file; barrel import (collection time shows up high); database recreated per test.
4. **Write the plan** (`mattpocock-skills:grilling` if a decision is still open): the selection step to set up; the fixes for the worst, one per task, each with the time before and after; the instruction lines with the four commands and the blind spot.
5. **Changing the test strategy is an architecture decision:** record it as an ADR, with the measured numbers.

## Every rule with a guard

A written rule doesn't hold the next session. The rule that matters gets a test that reads the test files and fails whoever breaks it. Examples:

- `setTimeout` or `sleep` with a number in a test file;
- `execFileSync` without `timeout`;
- `listen(0)` without a host;
- a port picked with `Math.random()`;
- a `child-reads` declaration whose glob matches nothing.

Two lists that must agree (the expensive ones and the CI's, the setup and the configs) also get a test that reads both.

## Pitfalls

| Thought | Reality |
|---|---|
| "It's just a doc, no tests run" | If some test reads that doc, it runs. Let the selection decide; don't skip by hand. |
| "I'll run the whole suite to be safe" | That's the release gate's job. On the PR, the affected tests and the typecheck. |
| "I'll raise the timeout and it passes" | The timeout catches the hung test. A slow test is fixed at its cause. |
| "It failed once, I reran it and it passed" | A flaky test is a bug. Find the clock it's waiting on (`mattpocock-skills:diagnosing-bugs`). |
| "I'll write one test per function" | One per behavior. An internal function is proven through the outside behavior. |
| "The selection found nothing, so it's green" | "Nothing to run" and "ran and passed" must come out different. |
| "The slow test is just slow" | Measure collection and setup separately: it's almost always an import, a browser or a wait. |
