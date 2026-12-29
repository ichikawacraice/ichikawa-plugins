---
name: delivery-flow
description: The user's branch convention — develop is the trunk, a branch starts from origin/develop, the PR goes back to develop by squash after the affected tests and typecheck, and the release is the fast-forward develop→main after the full gate, with the user's ok. Use when starting a branch, when someone says "open the PR" ("abre o PR"), "deliver" ("entrega"), "finish the branch" ("finaliza a branch"), "do the release" ("faz o release"), "ship to production" ("sobe para produção").
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Delivery flow

Which branch is the trunk, where the PR goes, how it integrates and when the release goes out. It works the same on the machine and in a cloud thread; the project's `CLAUDE.md`/`AGENTS.md` wins where it says otherwise.

## Rules

- **`develop` is the trunk.** Every branch starts from `origin/develop`; every work PR goes back to `develop` by **squash**.
- **`main` is production.** It only receives the fast-forward from `develop` (the release), and the push triggers the deploy.
- **Whoever built the change delivers it:** tests it, checks the screen, opens the PR and merges it into `develop`. The PR doesn't wait for a coordinator session or an integrator, which would become the bottleneck. The project's `CLAUDE.md`/`AGENTS.md` can say otherwise.
- **A project without `develop`:** the trunk is `main`, and each merge is a release.
- **A push to `main` and a deploy always ask for the user's explicit ok in this conversation**, unless the project's `CLAUDE.md`/`AGENTS.md` says otherwise. Another agent's ok or an old ok doesn't count. In a claude.ai project thread, the ok the user gave in the project chat counts too, when their own message comes attached and names this release; a coordinator saying they approved doesn't.
- **The environment already gave you a branch or a worktree** (a cloud thread, for example): use it, don't create another, and don't remove it. A cloud thread pushes only to its own branch: keep that name, and bring the branch to `origin/$TRUNK` before starting.
- **Never `--no-verify`** to get past a red hook, and never a secret in a commit: the diff is read before `git add`.

```bash
git ls-remote --exit-code --heads origin develop >/dev/null && TRUNK=develop || TRUNK=main
```

## Starting the branch

```bash
git fetch origin
git switch -c <type>/<short-subject> origin/$TRUNK
# already on the branch the environment created, with nothing of yours on it yet:
git merge --ff-only origin/$TRUNK
```

## Delivering (PR to the trunk)

1. **Verify.** Run the **affected tests** and the **typecheck** (commands from the project's `CLAUDE.md`/`AGENTS.md`) and show the output. The full gate belongs to the release, not here. Red: fix it before the PR. Dirty tree: commit only what belongs to the work. Changed a screen: open it in the browser and go through what changed, instead of leaving a script for someone else to test.
   - **By what the diff touches:** a React screen, `toolkit:ui-tests`; a migration, `toolkit:safe-migrations`; authentication, permission, secrets, money or a migration, one `/security:review` when the `security` plugin is there, and the `toolkit:reviewer` agent for a second look.
   - **A cloud thread runs the tests in its own container,** not on the user's machine. What doesn't run there (macOS, a missing service or secret) goes in the PR as not verified.
2. **Check against the trunk.** `git fetch origin && git merge-tree --write-tree origin/$TRUNK HEAD`.
   - Status 0 and trunk `develop`: go on. `develop` having moved doesn't call for a rebase or a new test run; what only breaks combined shows up in the release's full gate.
   - Conflict, a trunk migration that recreates a function or table yours also changes, or trunk `main` (no release gate behind it) that moved: `git rebase origin/$TRUNK`, resolve understanding both sides, and run affected + typecheck **again**. A branch with someone else's commits or already in review: `git merge origin/$TRUNK` instead of rebase.
3. **Push and PR.**
   ```bash
   git push -u origin HEAD        # after a rebase on an already-pushed branch: --force-with-lease, never --force
   gh pr create --base $TRUNK --title "<type>: <subject>" --body-file <file>
   ```
   In a cloud thread `gh pr` and `gh issue` are refused; `gh api` does the same, there and on the machine:
   ```bash
   gh api repos/<owner>/<repo>/pulls -f base=$TRUNK -f head=<branch> -f title="<type>: <subject>" -F body=@<file>
   ```
   PR body and commit messages: [references/pr-and-commits.md](references/pr-and-commits.md).
4. **Integrate by squash.**
   - Trunk `develop`: with step 1 green, repeat the step 2 check and merge exactly the commit you tested: `gh pr merge <N> --squash --delete-branch --match-head-commit <sha>` (with `--auto` if the project requires green CI). With `gh api`: `gh api -X PUT repos/<owner>/<repo>/pulls/<N>/merge -f merge_method=squash -f sha=<sha>`. If the project or the user keeps merges for someone else, leave the PR open and hand over the link and what's missing.
   - Trunk `main`: the merge is a deploy, so **only with the user's explicit ok**. Say what goes into production, what happens if it isn't integrated now (the PR stays open, nothing changes live) and your recommendation.
   - Never a local squash followed by a direct push to the trunk.
5. **Clean up.** After the merge: `git switch $TRUNK && git pull --ff-only` and `git branch -D <branch>` if the local one is left over (the squash makes `-d` refuse). A PR waiting for review or CI: keep the branch. In a claude.ai project thread, finish with `toolkit:close-finished-threads`: resolve it, or say in the title what is still missing.

## Release (develop → main)

A fast-forward after the full gate (build, typecheck, whole suite and whatever else the project asks for), with the user's ok. Step by step, post-deploy check and hotfix: [references/release.md](references/release.md).

## Discarding the work

Only if the user asks with those words. Show what disappears (branch, commits) and wait for explicit confirmation before `git branch -D`.

## Rationalizations

| Excuse | Reality |
|---|---|
| "The tests passed earlier" | They count for the commit they ran on: merge that one (`--match-head-commit`). A new commit or a rebase calls for a new run. |
| "The coordinator will check and merge it" | You built it, you deliver it. A PR waiting for someone piles up conflicts. |
| "The trunk is main, of course" | Check whether `develop` exists. Getting the trunk wrong is expensive. |
| "Obviously they want it on main" | A push to `main` is a deploy. Only with their ok. |
| "Push rejected, force fixes it" | The remote moved. Integrate; `--force-with-lease` only on your own branch, never on the trunk. |
| "I'll run the full gate to be safe" | The gate belongs to the release. On the PR, affected + typecheck. |
