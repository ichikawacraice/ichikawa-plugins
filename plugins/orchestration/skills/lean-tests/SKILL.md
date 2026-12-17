---
name: lean-tests
description: Tests that cost little and don't lie — write only the test that pays for itself, run on the PR only what the diff reaches and the whole suite at the release gate, measure time per file, parallelize by cost and get rid of the flaky test. Use when setting up or reviewing a project's test strategy (a new project, or a CLAUDE.md without an affected-tests command), when the suite or the PR test got slow, when a test fails sometimes, or before writing many tests at once. For the cycle of one test, `orchestration:tdd`; for screens, `orchestration:ui-tests`.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Lean tests

A test is a cost: each file charges on every PR, on every machine, forever. The goal isn't to have many tests, it's to know in a few minutes whether the change broke something. That takes two things: writing fewer and better tests, and running only what the change calls for.

The rules come from what one of the kit's projects (Izanagi) measured while going from a 9-min PR and a 40-min suite. Over the last 100 PRs, worker time fell from 37.9 h to 8.5 h and intermittent failures went from 6% to 0. Their numbers are theirs. Reuse the shape and measure your own.

## The three layers

| Layer | What runs | When |
|---|---|---|
| **Fix** | The file or case you're working on (`vitest run path -t name`) | On every `orchestration:tdd` cycle |
| **PR test** | The tests the diff reaches, plus the typecheck | Before the push, and it's what goes in the PR body |
| **Release gate** | The whole suite, no cache | Before `develop` goes to `main` (CI or local, depending on the project) |

What the PR test skips doesn't vanish: the release gate catches it. That's why you can be lean on the PR without fear. And that's why the release gate is never skipped.

## Write fewer, better tests

- **One test per behavior someone outside can notice.** If the typecheck already catches the error (object shape, contract between packages), the test doesn't pay.
- **Don't test the mock.** Asserting a double was called N times tests the double.
- **Don't test the library.** Zod, the ORM and React already have tests.
- **Before writing, look for the test that already covers it.** A repeated test costs double and breaks double.
- **A test pays only for what it asserts.** An effect that runs but isn't asserted (starting a CLI, network, build, browser) is cost and variance. Either the test asserts the effect, or it stops running it. Raising the timeout hides the problem.
- **Production waits become options.** Delays, retries and polling intervals become a parameter with today's default, and the test passes the short one. One test pins the defaults. The exception is the case that measures the delay itself.
- **Reuse the expensive part within the file:**
  - one browser per file, not per case;
  - the test repository built once and copied per case;
  - the large read memoized.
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
- **The port is 0, never a random pick.** Picking from a range collides with another session's suite (`EADDRINUSE`) and can land on a port `fetch` refuses (5060, 5061, 6000…: `bad port`). Code that needs to know its own port reads `server.address().port`. In the kit, this brought down 12% of runs under load.
- **A dependency outside git is a declared and asserted precondition** before measuring (variable, binary, database). Without it, green means "this machine", not "this code".
- **Fixed a flaky test? Prove it under load, with a control:** N runs of the new version side by side with the old one. A flake fixed without a control was just luck.

## Set it up in the project, in steps

Start at the step the project needs today and move up when measurement says so. At every step, the project's `CLAUDE.md` declares four commands and one blind spot: one file, the affected tests, the typecheck, the release gate, and what the affected-tests selection doesn't see. The kit's skills read these commands from there.

### Step 0 — small project (whole suite in under ~1 min)

The affected tests can be the whole suite. Declare it in the `CLAUDE.md`: "affected tests = `npm test` (the suite takes ~40 s)". Move up a step when it passes ~2 min.

### Step 1 — by the import graph

Copy [`templates/affected-tests.mjs`](templates/affected-tests.mjs) to `scripts/` and add `"test:affected": "node scripts/affected-tests.mjs"`.

- The script takes the diff from the merge-base with the trunk to the worktree (uncommitted included) and runs `vitest related`.
- When it doesn't know, it runs everything: `package.json`, lockfile, `tsconfig` or vitest config touched, or code deleted.
- It always says what it chose and why. An empty diff says "nothing changed".
- With `node:test`, the equivalent selection is by folder (the tests of the package that changed). Write the table in the script itself and fall back to the whole suite for what the table doesn't know.

**The blind spot, written in the `CLAUDE.md`:** the import graph doesn't see reads by path (`readFileSync`, `readdir`, glob, fixture, doc) nor subprocesses. If the project has a test that reads a doc or folder, a diff touching only that file doesn't wake the test.

**Move up to step 2** when:
- the release gate catches a red that the PR test let through because of that blind spot;
- or the PR test passes ~5 min even with the selection.

### Step 2 — by the read log

Each test file leaves, outside git, what it actually loaded, read, listed and launched. The selector crosses that log with the diff. It's what Izanagi uses (ADRs 0556 and 0725), extracted into the kit without what was only theirs.

**Set it up.** Copy the three templates to `scripts/` (and step 3's `slowest.mjs`, if you want the expensive cut):
- [`templates/read-log.mjs`](templates/read-log.mjs): the format and the rules;
- [`templates/read-log.setup.mjs`](templates/read-log.setup.mjs): the `setupFiles` entry that records;
- [`templates/affected-tests-from-log.mjs`](templates/affected-tests-from-log.mjs): the selector.

In the vitest config:

```js
import { readLog } from './scripts/read-log.mjs';
export default defineConfig({ test: { setupFiles: [...readLog().setupFiles] } });
```

Then `"test:affected": "node scripts/affected-tests-from-log.mjs"` in `package.json`. Run the whole suite once to write the log; without a log, the selector runs everything. Measured with vitest 2, 3, 4 and 5.

Adjust at the top of the selector what belongs to the project:
- `isTestFile` and `EXCLUDE`, matching vitest's `include` and `exclude`. A Playwright spec outside `EXCLUDE` gets in as `no-log` on every PR;
- `ALIASES` and `BARRELS`, for the cuts;
- `VITEST_COMMAND`, the command (in a pnpm monorepo, `"pnpm vitest"`). On Windows the default `npx` runs through the npm next to node; `pnpm` is a `.cmd`, which the selector doesn't run without a shell: there use `"node node_modules/vitest/vitest.mjs"`.

The trunk is `origin/develop`, `origin/main` or `origin/master`. With none of them, the selector stops and asks for `--base`, instead of comparing with `HEAD` and saying "nothing changed".

**How the log is written:**
- the setup wraps `fs`, `fs/promises` and `child_process`, and calls `syncBuiltinESMExports()`;
- the loaded modules come from the vitest worker state; a version the template doesn't know writes the entry as `blind`, and the selector always runs that test;
- the state resets in the setup, before the test file is imported, because reads at the top of the module and in `it.each` count;
- the write happens in `afterAll`, one JSON per test in `<git-common-dir>/read-log/`, which serves every worktree;
- off in CI and with `NO_READ_LOG=1`;
- the log never fails the test: a failure in it becomes a warning on stderr.

**Why a test gets in**, always with the reason stated:
- it's in the diff (`in-diff`);
- it's new or never ran on this machine (`no-log`);
- it read or loaded a path in the diff (`reads:<path>`);
- it listed the folder of an added or deleted file (`lists:<folder>`);
- it launches a subprocess over the repository (`subprocess`).

**A subprocess declares what the child reads.** The log doesn't see what the child reads. A test that launches `node` or a shell over the repository writes in itself `// child-reads: scripts/**, {docs,guides}/*.md`. With the declaration, the test gets in when the diff matches a glob. Without it, it gets in on every PR, and the selector names it. A glob that matches no file is flagged, because it would take the test out of the PR for good.

**When it doesn't know, it runs more:**
- a diff that touches the runner (`package.json`, lockfile, `tsconfig`, vitest config, the three scripts) runs the whole suite;
- an empty log runs the whole suite;
- an import through an alias the selector doesn't know turns off the expensive cut;
- the subprocess mark doesn't expire while the test doesn't run again: a postponed test doesn't drop out of the selection.

**The selector talks.** It says how many tests out of how many run and each one's reason, what's left for the release, the diff path no test reads and what made the selection expensive above the ceiling. `--list-only` prints the JSON without running. An empty diff and an empty selection are stated, not a mute green.

**Cuts that send to the release** (only after measuring):
- the expensive test (median ≥ `EXPENSIVE_FROM_MS` in step 3's `.timings/`) that doesn't import what changed directly. Put the project's aliases in `ALIASES`;
- the test that only reaches the diff through another package's barrel (`BARRELS`, empty by default). The contract stays with the typecheck.

**With `node:test`** there's no worker with the module list: the way is an `--import` that wraps `fs`, `child_process` and the loader hooks. The kit doesn't have that template yet. Stay at step 1, by folder.

### Step 3 — time and parallelism

- **Record time per file on every run,** green or red: `--reporter=json --outputFile.json=.timings/<ts>.json`, with `.timings/` in `.gitignore`. [`templates/slowest.mjs`](templates/slowest.mjs) shows the median of the latest runs and how much of the total the top files take. It's usually 1% of the files taking half the time.
- **Measure before changing, and measure before and after on the same machine,** with the load noted. Use the median of several runs, never a single run.
- **Workers by the selection's cost:** `⌈measured cost / target per worker⌉`, with a floor and a ceiling. A small selection doesn't book the whole machine.
- **The worker ceiling belongs to the machine, not the process.** Several sessions and agents run tests at the same time, and each taking half the cores brings them all down.
- **In vitest, `maxWorkers` always goes with `minWorkers`.** Without the pair, some versions exit with "no tests".
- **In CI, shard by file** (`--shard=i/N`) in a matrix with `fail-fast: false` and an aggregator job with `if: always()` as the required check. Each shard pays the setup again: simulate before choosing N.

## Local database (Supabase/Postgres)

- **On the local database shared between worktrees, apply only migrations already on the trunk.** A migration from an open PR blinds the other branches' tests.
- **A database test skips only when the database is behind the tree.** With the database ahead, it measures and says which migrations are extra.
- **A database test doesn't depend on order or on another test's data.** Each creates what it uses, with a unique prefix, and doesn't delete what it didn't create.

## Diagnosis of an existing project

1. **Read the `CLAUDE.md` and the `package.json`.** Is there an affected-tests command? How long does the suite take? Where does the full gate run?
2. **Measure one suite run with the JSON reporter.** Run `slowest` and note: the total time, the 10 worst files and the fraction they take.
3. **For each of the worst, find the cause:**
   - `sleep` or a production wait;
   - real network or CLI;
   - browser or repository built per case;
   - monster file;
   - barrel import (collection time shows up high);
   - database recreated per test.
4. **Write the plan** (`orchestration:plan`):
   - the selection step to set up;
   - the fixes for the worst, one per task, each with the time before and after;
   - the `CLAUDE.md` lines with the four commands and the blind spot.
5. **Changing the test strategy is an architecture decision:** it becomes an ADR (`orchestration:adr`), with the measured numbers.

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
| "It failed once, I reran it and it passed" | A flaky test is a bug. Find the clock it's waiting on. |
| "I'll write one test per function" | One per behavior. An internal function is proven through the outside behavior. |
| "The selection found nothing, so it's green" | "Nothing to run" and "ran and passed" must come out different. |
| "The slow test is just slow" | Measure collection and setup separately: it's almost always an import, a browser or a wait. |
