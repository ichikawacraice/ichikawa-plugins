---
name: plan
description: Writes the implementation plan in docs/plans/YYYY-MM-DD-slug.md — files, interfaces, small test-first tasks, commands and expected output, each task's risk — so the executor can do it without deciding anything. Use after the approved design (orchestration:brainstorming), or when there's already a spec or a requirement for a multi-step task, BEFORE touching the code. Also when the operator says "plan it", "make the plan", "break this into tasks".
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Plan

Write the plan for an engineer who hasn't seen this code or this conversation. They write idiomatic code when they know the exact interface and the exact test, and choose sensibly where the plan leaves things open. What they can't know is **what you decided**: which files, which names and signatures, which values from the spec, which tests prove each task. That's what goes in the plan. DRY, YAGNI, TDD, frequent commits.

Whoever plans decides: the plan is written on Opus. Whoever executes is `orchestration:executor` (Sonnet), which receives one task at a time.

**Where it lives:** `docs/plans/YYYY-MM-DD-slug.md` (the date in the operator's time zone), in the same file as the design (`## Design` at the top, when it came from `orchestration:brainstorming`). If the request already decides everything and there's no design, write the line `Design: skipped — <reason>` at the top. The project's preference wins.

## Before the tasks

- **Scope:** if the design covers independent subsystems, propose one plan per subsystem. Each plan delivers software that works and is testable on its own.
- **File map:** which files are created or change and each one's responsibility. A file with one clear responsibility; what changes together lives together; in existing code, follow the house pattern (a file that's already large and you're going to touch may get a split in the plan).
- **Project commands:** read in the project's `CLAUDE.md` the **affected tests** command and the **typecheck** one. Those are what the plan uses in every task. The full gate doesn't run during the work; only at the release.
- **Trunk:** the branch is born from `origin/develop` (no `develop`, from `origin/main`). State the branch name in the header.

**Build order** (from `code-architect`, ECC, MIT): order the tasks by what depends on what, bottom up — types and interfaces; core logic; integration layer (route, query, client); interface; docs. Each task leaves the tree green on its own. Design it to fit the pattern the code already uses (read first how it organizes files, names and tests), and don't invent an abstraction the repository doesn't have yet.

## Task size

The task is the smallest unit with its own test cycle and a delivery that's testable on its own. Fold setup, configuration and docs into the task whose result needs them; split only where it would make sense to reject one and approve its neighbor. Each step is one action with a checkable result: write the failing test · run it and see it fail · implement the minimum · run it and see it pass · commit.

## Plan header

```markdown
# <Name> — plan

> For whoever executes: use orchestration:execute-plan. Steps as checkboxes (`- [ ]`).

**Goal:** <one sentence>
**Architecture:** <2–3 sentences>
**Stack:** <technologies that matter>
**Branch:** `<type>/<slug>` from `origin/develop`
**Per-task verification:** `<affected tests>` + `<typecheck>` (from the CLAUDE.md)

## Global constraints
<what holds for the whole project — minimum version, dependency limit, text and naming rules — one line each, values copied from the spec. Every task inherits this section.>

## Review focus
<up to five inputs or failures the design implies, that no test exercises and that would bite users the most — one line each, the input and the behavior a reasonable person would expect. For each line, add the test to the task that owns the code.>

## Assumed decisions
<what you decided on your own for being low risk, *assumed, to confirm*, with the cost if it's wrong.>
```

## Task structure

````markdown
### Task N: <component>

**Risk:** no | yes — <auth/permission/secret · money · migration or data that does not come back · large diff>
**Depends on:** none | Task N, Task M
**Files:**
- Create: `exact/path/file.ts`
- Modify: `exact/path/existing.ts:123-145`
- Test: `exact/path/file.test.ts`

**Interfaces:**
- Consumes: <what it uses from earlier tasks — exact signatures>
- Produces: <what the next ones use — exact names, parameters and returns>

- [ ] **Step 1: failing test** — `should reject an empty email`: `expect(result.error).toBe('Email required')`
- [ ] **Step 2: see it fail** — `npm run test:affected -- path/file.test.ts` → expected: FAIL, "validateEmail is not defined"
- [ ] **Step 3: implement `validateEmail(email: string): Result` in `path/file.ts`** — one line on the approach, if the signature and the test leave a choice
- [ ] **Step 4: see it pass** — same command + typecheck → expected: PASS, 0 errors
- [ ] **Step 5: commit (by the coordinating session, only the task's files)** — `feat: validate email on sign-up`
````

**Waves.** After the tasks, a `## Waves` section groups what runs at the same time: `Wave 1: Tasks 1, 3, 4` · `Wave 2: Tasks 2, 5`. A wave only holds tasks that don't depend on each other and share no file, up to 4 per wave. A task that touches what everyone uses goes **alone** in its wave: a dependency or lockfile, a generated file (types, catalog, compendium), global configuration, a migration or numbering (ADR, spec). A task that reads another's interface goes into the next wave. Each task's **Files:** must be complete: it's what keeps two executors from writing to the same file.

**Risk** decides the review: only a task marked "yes" gets `orchestration:reviewer` (see `orchestration:review`). Mark it by the criterion, not out of caution: auth, permission or secret; money; a migration or data that does not come back; an expected diff above ~400 lines of code.

## What a step contains

A step is ready when the executor can only write **one** reasonable thing from it. Unambiguous, not complete:

- **Test step:** the test name and the assertions, with the exact values from the spec.
- **Code step:** the exact signature, file, values the spec fixes. The body is the executor's to write. A body in the plan only for an algorithm the signature and the test don't determine, or exact text the spec fixes.
- **Verification step:** the command and the output that means it passed.
- **Reference to another task:** through the Interfaces block; don't repeat its code.

A plan longer than the code it describes wrote the code. A line that decides nothing ("TBD", "handle edge cases", "validate properly", "tests for the above", a type no task defines) is the opposite failure.

Migration: follow `orchestration:safe-migrations` (each file in a step, separate deploys when it breaks the code that's live). Screen: `orchestration:ui-tests` says where each test lives.

## Self-review of the plan

Reread the design/spec with fresh eyes and check, yourself (not a subagent):

1. **Coverage:** does every requirement have a task? Missing, add it.
2. **Steps:** does any allow two readings? Does any transcribe a body the test already determines? Fix both.
3. **Types:** do names and signatures match across tasks? `clearLayers()` in 3 and `clearAllLayers()` in 7 is a bug.
4. **Review focus:** does each line have a test in a task? An empty section = you checked and found nothing, not that you skipped it.
5. **Proportion:** is the plan several times bigger than the spec? Swap bodies for signatures and assertions.
6. **Risk:** does each task have the `Risk:` line by the criterion?

Found something, fix it in the text and move on; no need to re-review.

## Delivering the plan

Save the file and tell the operator in a few lines: the path, how many tasks, which ones are risky (and why), the assumed decisions. If the design was already approved and the plan invented nothing outside it, move on to `orchestration:execute-plan` without waiting — the operator's review of the plan happens in parallel, and they correct the course if they want. Stop and ask only if the plan brought a new decision that is irreversible, destructive, touches production or spends.
