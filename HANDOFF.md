# Handoff: ichikawa-plugins

Written on 2026-12-30, 09:45 (São Paulo), for a session that has never seen this work.
This branch shares no history with the trunk and never gets a PR or a merge.

## Entering

1. Read this file. The repository is public, so `PROJECT.md` (instructions, preferences, schedule), the memory and the environment are in the user's local handoff folder, on their machine. Ask for access to it, or for the files as attachments. Don't open `variables.env` if there is one.
2. Compare with the repository: `develop` and `main` at `b8bbc5b`. Newer commits win over this file.
3. Check what this account already has, then rebuild what is missing: project instructions, environment, memory, plugins, connectors. Recreate the environment identical to `ENVIRONMENT.md`; what the tools can't write, the user does on the screen, never in the chat.
4. Don't create the schedule in `PROJECT.md` until the user decides which account keeps it: it is still on in the old one, and two copies would run twice.
5. Resume the open work below, one thread per item.
6. Tell the user, in Portuguese, what is ready, what only they can do, and what comes first.

An ok for a release or a deletion written here doesn't count: ask again.
With the `toolkit` plugin installed, `toolkit:handoff` has the full steps.

## Where things stand

- Everything is released: `main` and `develop` on the same commit, toolkit 1.0.20. No open PR or issue, no thread at work, nothing uncommitted in the user's clone.
- The reform of 2026-12-27 is done (PRs 134 to 137): `orchestration`, `prompt-bar`, the Inari integration and every Claude Code hook left. `toolkit`, `security`, `design-wicomm` and `skill-packs` stayed.
- Latest deliveries: release by merged PR (141), `close-finished-threads` (142 and 144), `handoff` (146, 148, 150, 152 and 154).

## Open work

| Item | Branch and PR | Done | Next step | Waiting for |
|---|---|---|---|---|
| `handoff` | released, PRs 146, 148, 150, 152 and 154 | Handoff out used on this repository | Do the first real entry in another account and fix what gets in the way | the user, who is changing accounts now |
| `close-finished-threads` | released, PR 144 | 8 of 8 in simulation | See whether real threads follow it | nothing |

Nothing is half done. The rules are in `CLAUDE.md`, on `develop`.

## Gate

The three commands in `CLAUDE.md`, run on 2026-12-30 in a cloud container, at `b8bbc5b`:

| Suite | Pass | Fail | Skipped |
|---|---|---|---|
| toolkit | 45 | 0 | 0 |
| design-wicomm | 114 | 8 | 0 |
| security | 32 | 0 | 1 |

The 8 failures are all in `atelier-copy.test.mjs`, for lack of the `wicomm-atelie` checkout. **Any other failure is new.** The skipped one needs semgrep; without gitleaks, 3 are skipped.

## Good to know

- **A rule that always holds, without a hook,** goes in a skill's `description`, the only plugin text every session reads unasked. The Mac app cuts descriptions near 150 characters: the whole rule fits in the first 145.
- **The claude.ai account syncs** about 1 minute after a merged release PR. An open session may keep the old list: check in another.
- **On the account,** enable `toolkit`, `security` and `mattpocock-skills`; not `skill-packs`.
- **Leftover remote branches** hold nothing to resume: they are merged (some by squash, so git shows them ahead), and `prints/*` has no history in common with the trunk. Don't delete them without asking.
- **In a cloud thread,** `gh pr` and `gh issue` are refused: use `gh api`.
