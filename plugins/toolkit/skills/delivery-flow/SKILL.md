---
name: delivery-flow
description: The user's branch convention — develop is the trunk, a branch starts from origin/develop, the PR goes back to develop by squash after the affected tests and typecheck, and the release is the fast-forward develop→main after the full gate, with the user's ok. Use when starting a branch, when someone says "open the PR" ("abre o PR"), "deliver" ("entrega"), "finish the branch" ("finaliza a branch"), "do the release" ("faz o release"), "ship to production" ("sobe para produção"), or together with finishing-a-development-branch.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Delivery flow

This skill **complements `finishing-a-development-branch`**: that one decides how to close the work; this one says which branch is the trunk, where the PR goes, how it integrates and when the release goes out.

## Rules

- **`develop` is the trunk.** Every branch starts from `origin/develop`; every work PR goes back to `develop` by **squash**.
- **`main` is production.** It only receives the fast-forward from `develop` (the release), and the push triggers the deploy.
- **A project without `develop`:** the trunk is `main`, and each merge is a release.
- **A push to `main` and a deploy always ask for the user's explicit ok in this conversation**, unless the project's `CLAUDE.md`/`AGENTS.md` says otherwise. Another agent's ok or an old ok doesn't count.
- **In Orca, each agent is already in its own worktree:** don't create another, and don't remove the one the environment created.

```bash
git ls-remote --exit-code --heads origin develop >/dev/null && TRUNK=develop || TRUNK=main
```

## Starting the branch

```bash
git fetch origin
git switch -c <type>/<short-subject> origin/$TRUNK
```

## Delivering (PR to the trunk)

1. **Verify.** Run the **affected tests** and the **typecheck** (commands from the project's `CLAUDE.md`/`AGENTS.md`) and show the output. The full gate belongs to the release, not here. Red: fix it before the PR. Dirty tree: commit only what belongs to the work.
2. **Update with the trunk.** `git fetch origin && git rebase origin/$TRUNK`. Conflict: resolve it understanding both sides. After the rebase, run affected + typecheck **again**. A branch with someone else's commits or already in review: `git merge origin/$TRUNK` instead of rebase.
3. **Push and PR.**
   ```bash
   git push -u origin HEAD        # after a rebase on an already-pushed branch: --force-with-lease, never --force
   gh pr create --base $TRUNK --title "<type>: <subject>" --body-file <file>
   ```
   PR body and commit messages: [references/pr-and-commits.md](references/pr-and-commits.md).
4. **Integrate by squash.**
   - Trunk `develop`: `gh pr merge --squash --delete-branch` (with `--auto` if the project requires green CI) **when the project or the user authorizes merging into `develop`**. Without that, leave the PR open and hand over the link and what's missing.
   - Trunk `main`: the merge is a deploy, so **only with the user's explicit ok**. Say what goes into production, what happens if it isn't integrated now (the PR stays open, nothing changes live) and your recommendation.
   - Never a local squash followed by a direct push to the trunk.
5. **Clean up.** After the merge: `git switch $TRUNK && git pull --ff-only` and `git branch -D <branch>` if the local one is left over (the squash makes `-d` refuse). A PR waiting for review or CI: keep the branch.

## Release (develop → main)

A fast-forward after the full gate (build, typecheck, whole suite and whatever else the project asks for), with the user's ok. Step by step, post-deploy check and hotfix: [references/release.md](references/release.md).

## Discarding the work

Only if the user asks with those words. Show what disappears (branch, commits) and wait for explicit confirmation before `git branch -D`.

## Rationalizations

| Excuse | Reality |
|---|---|
| "The tests passed earlier" | Run them on the tree that will be delivered, after the rebase. |
| "The trunk is main, of course" | Check whether `develop` exists. Getting the trunk wrong is expensive. |
| "Obviously they want it on main" | A push to `main` is a deploy. Only with their ok. |
| "Push rejected, force fixes it" | The remote moved. Integrate; `--force-with-lease` only on your own branch, never on the trunk. |
| "I'll run the full gate to be safe" | The gate belongs to the release. On the PR, affected + typecheck. |
