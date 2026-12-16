---
name: execute-plan
description: Executes a plan from docs/plans/ in waves — each wave's independent tasks go out together, one executor per task in the same folder; the session coordinates on Opus and sends each task's code to the orchestration:executor subagent (Sonnet), checks affected tests and typecheck, records progress in the plan itself and only calls a reviewer on risky tasks. Use when there's a plan ready to implement, when the operator says "execute the plan", "go ahead", "follow the plan", or when resuming a half-done plan after compacting or clearing the context.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Execute the plan

The main session **coordinates**; each task's code goes to `orchestration:executor`, a fresh subagent per task, with clean context. You keep the plan, the decisions and the checking — not every task's whole diff in memory.

**Principle:** the plan already did the thinking. Execute it to the letter, prove each task with a test you saw fail and then pass, and leave a record that survives your own forgetting.

**Continuous execution:** don't stop between tasks to ask "may I continue?". Narrate at most one short line between calls.

**Decide, don't stall.** A conflict, an ambiguity, a defect in the plan: decide. The design/spec rules, the plan argues, and your judgment settles what neither answers. Record it as `Decision: <what you decided> — <why> — <cost if wrong>` and move on.

**Only four things stop you:** an irreversible or destructive operation; a security-sensitive action; an effect outside the branch that gets asked first (merging to `main`, publishing, spending); a plan so broken that every path is a guess. Then ask whole: the case in an outsider's words, what happens if nobody decides, your recommendation with the reason. While you wait, carry on with the tasks that don't depend on the answer.

## Setup

1. **A branch from the trunk:** `git fetch origin && git switch -c <the plan's branch> origin/develop` (no `develop`, `origin/main`). Never implement directly on `develop` or `main`. A worktree only if another session uses the same folder.
2. **Read the plan once** (and the `## Design`/spec it cites): global constraints, review focus, assumed decisions. One task in the session's task list per plan task.
3. **Resuming:** is there a `## Progress` at the end of the plan? A task with a `Task N: done` line is DONE — the commits exist in `git log` even if you don't remember. Trust the progress and `git log`, not memory. Start at the first one without a line.
4. **Conflicts between tasks:** for each task that consumes what another produces (Interfaces blocks), check that they match. They don't: decide by the spec, record the `Decision:`. Nothing shared: `Preflight: no shared interfaces`.

The `## Progress` is your logbook, **in the plan itself**: one line per task and one per decision, written in the same round as the commit, never in a call just for that.

## Per task

## Waves (the default)

The plan groups the tasks into `## Waves`. **Each wave goes out at once:** one executor per task, all in the same message and **in the same folder** (no worktree). That works because the wave's tasks share no file and the executor doesn't commit, doesn't run the project's typecheck or formatter (they would see the others' half-done work): it runs only its own tests. A one-task wave is the usual case. A plan without `## Waves`: build the waves yourself from **Depends on:** and **Files:** before starting, and record them in `## Progress`.

When the whole wave comes back, steps 2 to 5 below apply to the wave: handle the reports, check the whole wave at once, review the risky tasks (the wave's reviewers also go out together, they're read-only) and commit task by task.

### 1. Send to the executor

Note `BASE=$(git rev-parse HEAD)` once per wave. Launch `orchestration:executor` with the template in [executor-prompt.md](executor-prompt.md): where the task fits (one line), the plan's path and **which task** (the executor reads only its own), the interfaces and decisions from earlier tasks that its text doesn't know, your resolution of any ambiguity you noticed, and the verification commands.

- Don't paste the history of earlier tasks. The task, the interfaces it touches, the global constraints. Nothing else.
- **In a wave**, each executor receives the exact list of its task's files and the notice that others are working in the same folder (the template's *In a wave* block). Never send two executors to the same file.
- A mechanical one-line task, or a small fix after a review: you can do it yourself — sending costs more than doing.

### 2. Handle the report

The executor returns one of four statuses:

- **DONE:** go to the check.
- **DONE_WITH_CONCERNS:** read the concern. A doubt about correctness or scope, resolve it before checking; an observation ("the file got large"), note it and move on.
- **NEEDS_CONTEXT:** give what's missing and relaunch.
- **BLOCKED:** missing context → give it and relaunch; the task needs reasoning → relaunch with a stronger model; the task is too big → split it; the plan is wrong → decide and record, or stop if it falls into the four cases above. Never relaunch unchanged hoping for a different result.

### 3. Check (always, by you)

The executor's report is a claim, not evidence (`orchestration:verify-before-done`):

- `git status --porcelain` and `git diff --stat`: each changed file belongs to the **Files:** of a task in the wave. A file outside every list: stop and find out who touched it before moving on.
- Run **yourself**, once for the wave, the tasks' affected tests and the plan's typecheck. Read the output. Red: find from the file which task it belongs to and send it back only to that executor, with the failing line.
- Does the report bring the red seen before the green? Without it, the test proved nothing (`orchestration:tdd`).

### 4. Review — only if the task is risky

`Risk: yes` in the plan (auth/permission/secret, money, a migration or data that does not come back, diff > ~400 lines) → `orchestration:review` with `git diff -- <task files>` (before the commit) or its commit. A Critical or Important finding: have the executor fix it (with the findings, not your interpretation), check again. Use `orchestration:receive-review` to weigh each finding.

No risk: the check in step 3 is enough. Don't launch a reviewer "just in case".

### 5. Record

Commit **yourself**, one task per commit, only its files: `git add -- <task files>` and `git commit -m "<Step 5 message>"`. Never `git add -A` or `git add .`: it sweeps another task's file into the wrong commit.

In the same round, tick the task's checkboxes and append to `## Progress`:

`Task N: done (wave K, commit <hash7>, <command> → <result>[, reviewed])`

## End of the plan

1. **Run the branch verification:** tests affected by the whole branch (against `origin/develop`) + typecheck. Paste the output. The full gate is left for the release.
2. **Final review, just one:** the branch has a risky task, or the total diff passes ~400 lines of code → `orchestration:review` on `git diff origin/develop...HEAD` with the plan. Otherwise, the same skill's self-review playbook.
3. **Findings:** Critical and Important in a single fix round, each with a test that fails before and passes after. Minor goes to `## Progress` as `Minor (deferred): …` and to the final report — don't fix it without the operator asking.
4. **Report to the operator:** what was done; every `Decision:` line, in order, with the cost if wrong; the deferred minors; what wasn't verified.
5. `orchestration:finish-branch`.

## Rationalizations

| Excuse | Reality |
|---|---|
| "I remember what Task N says" | You remember a summary. The plan has the exact values. |
| "The executor said it passed" | Run it yourself. A report isn't evidence. |
| "One task at a time is safer" | With disjoint files and no commit by the executor, the wave is just as safe and takes the time of the slowest task, not the sum. |
| "`git add -A` and I'll split it later" | Splitting later is rewriting history. `git add -- <files>` per task. |
| "I'll review everything, just in case" | Review is for risk. Outside it, check + self-review. |
| "The plan is wrong here, I'll just do it right" | Do it right **and record the decision**. An unrecorded deviation is a hidden decision. |
| "I'll write the progress after a few tasks" | Compaction doesn't wait. One line per task, with the commit. |
| "I'll fix the minors while I'm here" | Each minor is a test, code and a round nobody asked for. Record it; the operator decides. |
