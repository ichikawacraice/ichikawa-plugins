# Steps 1, 2 and 3 — the walkthrough

Read this when setting up the affected-tests selection or the time measurement in a project. The scripts mentioned are in `../scripts/`; copy them to the project's `scripts/`.

## Step 1 — by the import graph

Copy `scripts/affected-tests.mjs` and add `"test:affected": "node scripts/affected-tests.mjs"` to `package.json`.

- The script takes the diff from the merge-base with the trunk to the worktree (uncommitted and untracked included) and runs `vitest related`.
- When it doesn't know, it runs everything: `package.json`, lockfile, `tsconfig`, vitest config or the script itself touched, or code deleted.
- It always says what it chose and why. An empty diff says "nothing changed".
- The trunk is `--base`, else `origin/develop`, `origin/main`, `origin/master` or `origin/HEAD`. With none, it stops and asks for `--base`.
- `VITEST_COMMAND` swaps the command (default `npx vitest`; in a pnpm monorepo, `pnpm vitest`).
- With `node:test`, the equivalent selection is by folder (the tests of the package that changed). Write the table in the script itself and fall back to the whole suite for what the table doesn't know.

**Blind spot**, written in the project's instructions: the import graph doesn't see reads by path nor subprocesses.

**Move up to step 2** when the release gate catches a red that the PR test let through because of that blind spot, or when the PR test passes ~5 min even with the selection.

## Step 2 — by the read log

Each test file leaves, outside git, what it actually loaded, read, listed and launched. The selector crosses that log with the diff.

### Set it up

Copy to `scripts/` (and step 3's `slowest.mjs`, if you want the expensive cut):

- `read-log.mjs`: the format and the rules;
- `read-log.setup.mjs`: the `setupFiles` entry that records;
- `affected-tests-from-log.mjs`: the selector.

In the vitest config:

```js
import { readLog } from './scripts/read-log.mjs';
export default defineConfig({ test: { setupFiles: [...readLog().setupFiles] } });
```

Then `"test:affected": "node scripts/affected-tests-from-log.mjs"` in `package.json`. Run the whole suite once to write the log; without a log, the selector runs everything. Measured with vitest 2, 3, 4 and 5.

Adjust at the top of the selector what belongs to the project:

- `isTestFile` and `EXCLUDE`, matching vitest's `include` and `exclude`. A Playwright spec outside `EXCLUDE` gets in as `no-log` on every PR;
- `ALIASES` and `BARRELS`, for the cuts;
- `VITEST_COMMAND`, the command (in a pnpm monorepo, `"pnpm vitest"`);
- copied the scripts to a folder other than `scripts/`? Adjust `CHANGES_VITEST`.

### How the log is written

- The setup wraps `fs`, `fs/promises` and `child_process`, and calls `syncBuiltinESMExports()` (without it, `import { readFileSync } from 'node:fs'` doesn't see the wrapper).
- The loaded modules come from the vitest worker state; a version the template doesn't know writes the entry as `blind`, and the selector always runs that test.
- The state resets in the setup, before the test file is imported, because reads at the top of the module and in `it.each` count. Resetting in `beforeAll` loses those reads.
- The write happens in `afterAll`, one JSON per test in `<git-common-dir>/read-log/`, which serves every worktree.
- Each path keeps the date of the last run that saw it; what nobody saw in 14 days drops out.
- Off in CI and with `NO_READ_LOG=1`.
- The log never fails the test: a failure in it becomes a warning on stderr.

### Why a test gets in (always with the reason stated)

- it's in the diff (`in-diff`);
- it's new or never ran on this machine (`no-log`);
- it read or loaded a path in the diff (`reads:<path>`);
- it listed the folder of an added or deleted file (`lists:<folder>`);
- it launches a subprocess over the repository (`subprocess`);
- the run that wrote its entry didn't see the modules (`blind-log`).

**A subprocess declares what the child reads.** The log doesn't see what the child reads. A test that launches `node` or a shell over the repository writes in itself:

```js
// child-reads: scripts/**, {docs,guides}/*.md
```

With the declaration, the test gets in when the diff matches a glob. Without it, it gets in on every PR, and the selector names it. A glob that matches no file is flagged, because it would take the test out of the PR for good.

### When it doesn't know, it runs more

- A diff that touches the runner (`package.json`, lockfile, `tsconfig`, vitest config, `.env`, Node version, the three scripts) runs the whole suite.
- An empty log runs the whole suite.
- An import through an alias the selector doesn't know turns off the expensive cut.
- The subprocess mark doesn't expire while the test doesn't run again: a postponed test doesn't drop out of the selection.

### The selector talks

It says how many tests out of how many run and each one's reason, what's left for the release, the diff path no test reads and what made the selection expensive above the ceiling. `--list-only` prints the JSON without running. An empty diff and an empty selection are stated, not a mute green.

### Cuts that send to the release (only after measuring)

- `expensive`: median ≥ `EXPENSIVE_FROM_MS` in step 3's `.timings/` and doesn't import anything in the diff directly. With no measurement, it isn't expensive. Put the project's aliases in `ALIASES`.
- `barrel`: the test only reaches the diff through another package's barrel (`BARRELS`, empty by default). The contract stays with the typecheck.
- `child`: it declared what the child reads and the diff doesn't touch that.

### With `node:test`

There's no worker with the module list: the way would be an `--import` that wraps `fs`, `child_process` and the loader hooks. There is no template for that yet. Stay at step 1, by folder.

## Step 3 — time and parallelism

- **Record time per file on every run,** green or red, with `.timings/` in `.gitignore`:

  ```bash
  npx vitest run --reporter=default --reporter=json --outputFile.json=.timings/$(date +%s).json
  ```

  `scripts/slowest.mjs [--folder .timings] [--runs 10] [--top 15]` shows the median of the latest runs and how much of the total the top files take. It's usually 1% of the files taking half the time.
- **Measure before changing, and measure before and after on the same machine,** with the load noted. Use the median of several runs, never a single run: machine load varies more than a fix's gain.
- **Workers by the selection's cost:** `⌈measured cost / target per worker⌉`, with a floor and a ceiling. A small selection doesn't book the whole machine.
- **The worker ceiling belongs to the machine, not the process.** Several sessions and agents run tests at the same time, and each taking half the cores brings them all down.
- **In vitest, `maxWorkers` always goes with `minWorkers`.** Without the pair, some versions exit with "no tests".
- **In CI, shard by file** (`--shard=i/N`) in a matrix with `fail-fast: false` and an aggregator job with `if: always()` as the required check. Each shard pays the setup again: simulate before choosing N.
