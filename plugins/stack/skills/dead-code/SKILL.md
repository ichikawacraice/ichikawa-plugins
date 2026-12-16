---
name: dead-code
description: Find and delete dead code safely — unused exports, files and dependencies (knip, depcheck, ts-prune), duplicates and useless wrappers, deleting in small steps with tests at each step. Use when asked for a cleanup, "remove what isn't used", "is this file still used?", when slimming dependencies or the bundle, or after a feature was removed. Don't use it in the middle of a feature in progress or on the eve of a release.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Dead code

Deleting is refactoring: it takes the same care. **When in doubt, leave it.** Dead code costs little; deleting what was used by a dynamic route, a config or an external package costs production.

## When not to clean up

- In the middle of a feature (today's "dead" is tomorrow's used)
- On the eve of a release (`orchestration:release`)
- In code you don't understand, or without a test that would catch the breakage
- Mixed with refactoring: clean up in one PR, refactor in another

## 1. Detect

```bash
npx knip                                          # unused files, exports and dependencies
npx depcheck                                      # unused npm dependencies
npx ts-prune                                      # unused TypeScript exports
npx eslint . --report-unused-disable-directives   # useless eslint-disable comments
```

- `knip` is the main tool; `ts-prune` is older and less maintained, use it only if `knip` doesn't fit. `depcheck` confirms dependencies.
- Run it on what the project already has configured; `knip` needs to know the entry points (Next: `app/`, `pages/`, `middleware.ts`, `next.config.*`), otherwise it flags as dead what the framework calls by convention.
- No tool: search for each `export` and see whether anything `import`s it.

## 2. Classify

| Risk | Example | Action |
|---|---|---|
| **Safe** | utility function, test helper, unused internal export | delete |
| **Careful** | component, API route, middleware, dependency | prove nobody uses it (step 3) |
| **Danger** | config file, entry point, public type, what the framework calls by name (`page.tsx`, `route.ts`, `loading.tsx`, `instrumentation.ts`) | investigate; usually don't delete |

## 3. Prove it isn't used

For each Careful item:

- `grep` for the whole name **and** for pieces of it (route built from a string, `import()` with a dynamic path, `require`, name in JSON/YAML/config, Next's `dynamic()`)
- Is it exported outward (published package, public API, webhook someone calls)? Who consumes it?
- API route: is there a call from another app, a cron, a third-party webhook? Check the access logs, if there are any
- `git log -S'name'` shows why it exists

## 4. Delete in small steps

1. Run the affected tests and the typecheck: **it must be green before**.
2. One category at a time, in this order: dependencies → exports → files → duplicates.
3. Delete one item (or a batch of the same kind), run affected tests + typecheck + build.
4. Broke: undo that step (`git restore -- <file>`) and skip the item.
5. One commit per batch, with a message that says what went out (the branch and PR flow is that of `orchestration:finish-branch`).

Removed a dependency: check the lockfile, run a clean `npm ci` and the build; `depcheck` gets it wrong with plugins loaded by name (eslint, babel, postcss).

## 5. Duplicates

After the dead code: nearly identical functions (>80%) become one (the most complete and tested), redundant types merge, a wrapper that only passes through gets inlined, a re-export with no purpose goes. Update every import and run the tests.

## Report

Say what went out (functions, files, dependencies), what was skipped and why (test broke, risk), lines removed, and the result of the build and the tests.

Source: adapted from affaan-m/ECC (MIT) — `agents/refactor-cleaner` and `commands/refactor-clean`.
