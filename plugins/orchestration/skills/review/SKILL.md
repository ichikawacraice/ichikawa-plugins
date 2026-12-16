---
name: review
description: Decides whether a change needs a subagent review and runs the review — orchestration:reviewer with the plan and git diff origin/develop...HEAD only for a risky item (auth/permission/secret, money, a migration or data that does not come back, a diff above ~400 lines of code), and the short self-review playbook for everything else. Use when finishing a risky plan task, when finishing the branch before the PR, when the operator asks "review it", "review before the PR", "take a look at the diff", or when stuck and wanting fresh eyes.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Review

A subagent review costs a whole new context and time. It pays off where a mistake is expensive; outside that, the self-review with a playbook and the tests are enough.

## When to call the reviewer

Call `orchestration:reviewer` if **any** of these holds for the diff:

- **Auth, permission or secret:** login, session, role, RLS, access policy, token, key, sensitive environment variable.
- **Money:** price, billing, payment, refund, balance, invoice.
- **A migration or data that does not come back:** schema, backfill, bulk `delete`/`update`, sending an email/message, a call to an external system that writes.
- **A large diff:** more than ~400 lines of code (not counting lockfiles, generated files, snapshots and tests) — `git diff --shortstat origin/develop...HEAD -- . ':!*.lock' ':!*lock.json'`.

Optional: stuck and wanting fresh eyes; the operator asked.

None holds → self-review (below). Don't call a reviewer "just in case".

## How to launch the reviewer

1. `git fetch origin` and save the diff to a file, so it doesn't pass through your context:
   ```bash
   BASE=origin/develop   # no develop: origin/main; for a single task: the BASE noted before it
   git log --oneline $BASE..HEAD > "$SCRATCH/review.diff"
   git diff --stat $BASE...HEAD >> "$SCRATCH/review.diff"
   git diff -U10 $BASE...HEAD >> "$SCRATCH/review.diff"
   ```
   (`$SCRATCH` = the session's temp folder.)
2. Launch it, without pasting the session's history:
   ```
   Agent(subagent_type: "orchestration:reviewer", description: "Review <theme>")

   Review the change described below. Read only: don't change the tree, the index or the branch.
   - What was done: <2–3 lines>
   - Plan/design: <docs/plans/YYYY-MM-DD-slug.md> (task N, if it's a single task)
   - Diff: <file path> — commits, stat and diff with context
   - Why it's risky: <which of the criteria>
   - The plan's review focus: <paste the section, if any>
   - Decisions I took: <the `Decision:` lines from the progress>
   Check: adherence to the plan; correctness (edges, errors, concurrency); the risk
   named above with double attention; tests that assert real behavior.
   For what the plan doesn't say, judge by what a reasonable person using the
   software would expect. Also list what you considered and left out, with the reason.
   Return: findings with file:line, severity (Critical | Important | Minor),
   what breaks and the fix; and the verdict (good to go | fix first).
   ```
3. Don't prejudge: never write "don't flag X" or "this is Minor at most". If you think a finding will be false, let it come and weigh it afterwards.

## Acting on the findings

Use `orchestration:receive-review`. In short: reassess the severity by the effect on users (not by the plan's silence); **Critical and Important** in a single fix round, each with a test that fails before and passes after; **Minor** goes into the report as deferred. A finding you decide not to fix becomes a `Decision:` in the progress, with the cost if wrong. No second review to check the fixes: the red→green test and the green affected tests already answer that.

## Self-review (everything else)

Read your own `git diff origin/develop...HEAD` with this playbook, in one go:

1. **Does it do what the plan asks?** Each requirement has code and a test. Nothing more (YAGNI).
2. **Edges and errors:** empty, null, repeated, huge input; network failure; out-of-order response. Errors handled with a useful message, never silently swallowed.
3. **Tests:** was each one seen failing? Does it assert behavior, not a mock?
4. **Secrets and input:** no key, token or password in the code or the log; external input validated at the boundary.
5. **Leftovers:** `console.log`, commented-out code, a TODO without an owner, a dead import, a scratch file.
6. **The project's `CLAUDE.md` conventions:** names, folders, UI text, house pattern.
7. **Did it slip into risk?** Did the change end up touching auth, money, a migration or pass ~400 lines? Then call the reviewer.

Found something, fix it and run affected tests + typecheck. Record it in the progress: `Self-review: <n> fixes` or `Self-review: clean`.
