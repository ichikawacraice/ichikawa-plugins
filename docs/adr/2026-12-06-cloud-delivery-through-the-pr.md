# A cloud owner's delivery travels in the PR body

**Date:** 2026-12-06
**Status:** accepted

> Names follow the current English contract ([`docs/contracts.md`](../contracts.md), version 2). When this was decided the CLI, files and the block had Portuguese names (`perguntas`, `itens/`, `pastas.json`, `<!-- entrega-do-kit -->` version 1); the decision is unchanged. Version 2 of the block is `<!-- kit-delivery -->`.

## Context
Owners start running on Claude Code on the web (claude.ai/code, its own VM) to take the tests off the Mac. The kit's state lives on the Mac (`~/.claude/ichikawa`): Inari, the `owner-updates` hook and the orchestrator read the delivery from `items/<project>/F<n>.json`. In the cloud, `questions item deliver` wrote to the VM's disk (and failed, because the item doesn't even exist there), and the cloud session sends no end-of-turn note to the session that opened it. The delivery was lost (ICH-F70). Every owner ends in a PR, and the Mac has `gh` logged in.

## Decision
In the cloud (`CLAUDE_CODE_REMOTE=true`), `questions item deliver` requires `--pr` and puts the delivery in a `<!-- kit-delivery {json} -->` block in the PR body (`gh pr edit`; without `gh`, it prints the block for the owner to paste through the GitHub MCP). On the Mac, `questions watch` (the bar's watcher, every 30 s) lists the 30 most recent PRs of one project per round, each project at most every 5 min and only with an open item without a delivery, and records the block's delivery on the item. Each project's repository folder comes from `folders.json`, written by any `questions` run in the repository. Contract in `docs/contracts.md`.

## Alternatives considered
### A "cloud session runs a command on the Mac" bridge
- **Pros:** the delivery lands straight in the file, with no delay and no `gh`.
- **Cons:** requires the operator to turn on a broad security option and keep the app open; the ICH-F69 pilot is still measuring whether it works.
- **Why not:** high security cost for a text message.
### An issue as the carrier when there is no PR
- **Pros:** `stopped` with no code doesn't need a PR.
- **Cons:** a second search on the Mac (issues), a second format to maintain.
- **Why not:** a draft PR with the plan carries the delivery the same way.
### GitHub search (`gh search` / `--search`) by item code
- **Pros:** finds old PRs.
- **Cons:** the search index lags by minutes; one call per item instead of one per project.
- **Why not:** listing the 30 most recent is fresh and a single call.

## Consequences
- A cloud delivery reaches the Mac within ~5 min per project (plus the 30 s round), and only with the Mac on and some session with the bar open.
- ~12 `gh` calls per hour per project with an open item; at most one per round, within the watcher's 20 s deadline.
- A PR older than the latest 30 isn't read: its delivery is left for a manual `questions item deliver` on the Mac.
- Whoever can edit the PR body can record a delivery; accepted, because the repository is the operator's and the block is validated.
- `CLAUDE_CODE_REMOTE` hasn't been checked in a cloud session yet; if it is missing, the cloud goes back to writing only locally, as before.
