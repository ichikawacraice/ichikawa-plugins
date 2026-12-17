---
name: finish-branch
description: Closes a work branch in the develop flow — checks affected tests and typecheck, updates with origin/develop, pushes, opens the PR to develop and merges it by squash when authorized; without develop, the trunk is main and the merge becomes a release, which only ships with the operator's ok. Use when the implementation is done and verified, when the operator says "open the PR", "deliver", "ship it", "finish the branch", or at the end of orchestration:execute-plan.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Finish the branch

**Path:** verify → update with the trunk → push → PR to the trunk → squash → clean up.

The trunk is `develop`: every branch was born from it and every work PR goes back to it by **squash**. `main` is production and only receives a release (a fast-forward of `develop`, which triggers the deploy) — the release isn't this skill's job. A project without `develop`: the trunk is `main`, and every merge is a release.

```bash
git ls-remote --exit-code --heads origin develop >/dev/null && TRUNK=develop || TRUNK=main
```

## 1. Verify

Run the **affected tests** for the branch and the **typecheck** (the commands in the project's `CLAUDE.md`) and paste the output (`orchestration:verify-before-done`). The full gate belongs to the release, not here. Failed: stop, show the failures, fix them (`orchestration:debug`) — the PR comes after green.

Dirty tree (`git status --porcelain`)? Commit what belongs to the work; drafts and stray files don't go in.

## 2. Update with the trunk

```bash
git fetch origin
git rebase origin/$TRUNK
```

Conflict: resolve it by understanding both sides, not by picking one wholesale. After the rebase, run affected tests + typecheck again — green before the rebase doesn't prove the tree after it.

A branch with someone else's commits or already under review by someone: instead of a rebase, `git merge origin/$TRUNK` (it doesn't rewrite what others have already seen).

## 3. Push and PR

```bash
git push -u origin HEAD          # after a rebase on an already-pushed branch: --force-with-lease, never --force
gh pr create --base $TRUNK --title "<type>: <subject>" --body-file <file>
```

The PR body follows the repository's template if there is one; otherwise:

- **What changes** and **why** (2–4 lines, product words).
- **Plan:** `docs/plans/YYYY-MM-DD-slug.md` and ADRs, if any.
- **Verification:** the commands run and the result (affected tests + typecheck); what was **not** verified.
- **Risk:** which (auth, money, migration, large diff) and whether it went through `orchestration:reviewer`; or "no risk, self-review".
- **Assumed decisions** and **deferred minors**, if any.
- Migration: the deploy order (`orchestration:safe-migrations`).

The title becomes the squash message: a conventional commit.

**Commit message** (from `commit-reviewer`, ECC, MIT) — it also applies to the branch's commits:
- `type(scope): subject`, with the type among `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `build`, `ci`, `chore`; a scope only if the history (`git log --no-merges --format=%s -30`) already uses one, and at the same average line length;
- the subject in the imperative and by the effect, not the mechanism: `fix(cart): add shipping on an empty cart`, not `add if`;
- a body only when the why isn't in the code; a change that breaks a contract or requires a migration gets `!` after the type and a `BREAKING CHANGE:` footer with what to do;
- the diff mixes two unrelated things (renaming config and fixing a bug)? Split it into two commits instead of picking a type that hides the other;
- no co-author or attribution line.

Push refused: the remote moved. Fetch and integrate; force-push only with `--force-with-lease` on your own branch, and never on the trunk.

## 4. Merge by squash

- **Trunk `develop`:** merge when the project's `CLAUDE.md` or the operator authorizes the session to merge into `develop` — `gh pr merge --squash --delete-branch` (with `--auto` if the project requires green CI first). Without that authorization, leave the PR open and tell the operator the link and what's missing.
- **Trunk `main` (a project without `develop`):** the merge triggers the deploy. **Only with the operator's explicit ok in this session.** Bring the whole question: what goes into production, in an outsider's words; what happens if it isn't merged now (the PR stays open, nothing changes live); your recommendation and the reason (e.g. "merge now: green, no migration, no risk").
- Never a local squash followed by a direct push to the trunk.

## 5. Clean up

- After the merge: `git switch $TRUNK && git pull --ff-only`, and `git branch -D <branch>` if `--delete-branch` didn't delete the local one (the squash makes `-d` refuse).
- **A worktree** created for this work (in `.worktrees/` or `worktrees/`): `git worktree remove <path>` from outside it. Removal refused ("contains modified or untracked files")? Those files only exist there: show the list to the operator and ask — never `--force` on your own. A worktree you didn't create belongs to the environment: leave it.
- A PR open waiting for review or CI: **keep** the branch and the worktree — the PR's feedback gets fixed there.

## Discarding the work

Only if the operator asks in those words. Show what goes away (branch, commits, worktree) and wait for their explicit confirmation before `git branch -D`. Never offer to discard on your own.

## Rationalizations

| Excuse | Reality |
|---|---|
| "The tests passed earlier" | Run them on the tree you'll deliver, after the rebase. |
| "Obviously they want it on main" | A merge to `main` is a deploy. Only with their ok. |
| "The trunk is main, of course" | Check whether `develop` exists. Getting the trunk wrong is expensive to undo. |
| "Push refused, force fixes it" | The remote moved. Integrate; `--force-with-lease` only on your branch. |
| "The PR is up, the worktree is clutter" | The PR's feedback gets fixed in it. It stays until merged. |
| "I'll run the full gate to be safe" | The gate belongs to the release. Here, affected tests + typecheck. |
