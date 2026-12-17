---
name: release
description: Ships the release — takes develop to main by fast-forward after the full gate on the machine; the push to main triggers the deploy. Use when the operator says "do the release", "ship to production", "send it to main", or when the orchestrator suggests the release and the operator says yes.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Release

`main` is production. It only receives a fast-forward of `develop`, and the push triggers the deploy. **Pushing `main` requires the operator's explicit ok in this session** — neither another session's "ok" nor an old ok counts.

If the project has its own release script (e.g. `scripts/o-release.mjs` in Izanagi), use it: it already does the steps below. Otherwise:

1. **The tree that ships is the one that passes.**
   ```bash
   git fetch origin
   git switch develop && git pull --ff-only
   git status --porcelain              # must come back empty
   git merge-base --is-ancestor origin/main origin/develop || echo "main is not an ancestor: stop"
   SHA=$(git rev-parse origin/develop)
   ```
2. **What ships:** `git log --oneline origin/main..origin/develop`. Write the list in product words: one item per PR, with what changes for whoever uses it. A migration, an environment variable change or a manual deploy step get highlighted.
3. **The full gate**, on the machine: build, typecheck, the whole suite and whatever else the `CLAUDE.md` asks. Output in a `.log`. Red: stop and fix it through a normal branch (not on `main`).
4. **`develop` didn't move:** `git fetch origin && test "$(git rev-parse origin/develop)" = "$SHA"`. If it moved, go back to step 2.
5. **Ask the operator**, whole: what goes into production (the list from step 2); what happens if it doesn't ship now (nothing changes live, the deliveries wait); your recommendation and the reason.
6. **With the yes:** `git push origin "${SHA}:refs/heads/main"` (with the braces: in zsh, `:r` glued to `$SHA` becomes a modifier that cuts the value, and the push fails). The server refuses anything that isn't a fast-forward; never `--force`.
7. **Follow the deploy:** `gh run list --branch main --limit 3`, and `gh run watch <id>` in the background. Failed: tell the operator the step and the error, and whether what is live changed.
   **Post-deploy check** (from `canary-watch`, ECC, MIT; a single pass, no monitoring loop): with the deploy green, open the production URL and check, with the output in view:
   - the main page answers 200, and the `h1`, the navigation and the main action's button are there;
   - the browser console brings no new error (compare with the page from before, if you can);
   - the API calls the page makes come back 2xx (no 5xx), and the health route, if any, answers;
   - JS, CSS, images and fonts come back 2xx/3xx with the right content type;
   - approximate LCP (Lighthouse or DevTools) with no clear regression against the value from before.
   Any red item: tell the operator what broke and propose reverting or fixing forward; don't keep repeating the check.
8. **Notes:** if the project has `docs/releases/`, the text from step 2 becomes `docs/releases/YYYY-MM-DD.md` through a normal PR on `develop`.

Hotfix (production broken): a branch from `origin/main`, a PR to `main` with the operator's ok, and then `git switch develop && git merge origin/main` so `develop` doesn't lose the fix.
