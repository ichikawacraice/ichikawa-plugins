# PR body and commit messages

## PR body

Write it in the language the user's instructions ask for. Use the repository's template if there is one. Otherwise:

- **What changes** and **why**, in 2–4 lines, in product words.
- **Verification:** the commands run and the result (affected + typecheck); what was **not** verified.
- **Risk:** which one (auth, money, migration, large diff) and whether it had review; or "no risk, self-review".
- **Decisions assumed** and **pending items postponed**, if any.
- **Migration:** the deploy order (migration before or after the code).
- **Docs:** the documentation files touched, or "docs: nothing to change" with the reason.

The title becomes the squash message: a conventional commit, with the subject in the same language as the body.

## Commit message

- `type(scope): subject`, with the type among `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `build`, `ci`, `chore`. A scope only if the history already uses one (`git log --no-merges --format=%s -30`), at the same average line length.
- A subject in the imperative and by the effect, not the mechanism: `fix(cart): add shipping to an empty cart`, not `add if`.
- A body only when the why isn't in the code. A change that breaks a contract gets `!` after the type and a `BREAKING CHANGE:` footer with what to do.
- Does the diff mix two unrelated things? Split it into two commits.
- No co-author or attribution line, unless the project asks for it.

Source: adapted from affaan-m/ECC (MIT) — `commit-reviewer`.
