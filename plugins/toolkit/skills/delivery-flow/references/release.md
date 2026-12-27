# Release: develop → main

`main` is production. It only receives the fast-forward from `develop`, and the push triggers the deploy. **Pushing `main` requires the user's explicit ok in this conversation**, unless the project's `CLAUDE.md`/`AGENTS.md` says otherwise. Another agent's ok or an old ok doesn't count. In a claude.ai project thread, the ok the user gave in the project chat counts too, when their own message comes attached and names this release; a coordinator saying they approved doesn't.

If the project has its own release script, use it. Otherwise:

1. **The tree that goes up is the one that passes.**
   ```bash
   git fetch origin
   git switch develop && git pull --ff-only
   git status --porcelain              # must come out empty
   git merge-base --is-ancestor origin/main origin/develop || echo "main is not an ancestor: stop"
   SHA=$(git rev-parse origin/develop)
   ```
   In a worktree where `develop` is in use by another, work straight from `origin/develop` instead of switching branches.
2. **What goes up:** `git log --oneline origin/main..origin/develop`. Write the list in product words: one item per PR, with what changes for whoever uses it. A migration, a new environment variable or a manual deploy step go highlighted.
3. **Full gate:** build, typecheck, the whole suite and whatever else the project asks for, with the output in a `.log`. Red: stop and fix it through a normal branch, never on `main`.
4. **`develop` didn't move:** `git fetch origin && test "$(git rev-parse origin/develop)" = "$SHA"`. If it moved, go back to step 2.
5. **Ask the user for the ok**, the way the user's own rules say a question reaches them (with no such rule, through the session's clickable question or decision tool), with: what goes into production (the list from step 2); what happens if it isn't released now (nothing changes live, the deliveries wait); your recommendation and the reason.
6. **With the yes:** `git push origin "${SHA}:refs/heads/main"`. Keep the braces: in zsh, `$SHA:r` becomes a modifier and cuts the value. The server refuses anything that isn't a fast-forward; never `--force`.
7. **Follow the deploy:** `gh run list --branch main --limit 3` and `gh run watch <id>` (in a cloud thread: `gh api "repos/<owner>/<repo>/actions/runs?branch=main&per_page=3"`). Failed: tell the user the step, the error and whether what's live changed.

## Post-deploy check (one pass, no loop)

With the deploy green, open the production URL and check, with the output in view:

- the main page answers 200, and the `h1`, navigation and the main action button are there;
- the browser console shows no new error;
- the page's API calls return 2xx (no 5xx), and the health route, if there is one, answers;
- JS, CSS, images and fonts return 2xx/3xx with the right content type;
- the approximate LCP shows no clear regression against the one before.

A red item: tell the user what broke and propose reverting or fixing forward.

## Release notes

If the project has `docs/releases/`, the text from step 2 becomes `docs/releases/YYYY-MM-DD.md` through a normal PR into `develop`.

## Hotfix (production broken)

A branch from `origin/main`, a PR to `main` with the user's ok, and then `git switch develop && git merge origin/main` so `develop` doesn't lose the fix.

Source of the post-deploy check: adapted from affaan-m/ECC (MIT) — `canary-watch`.
