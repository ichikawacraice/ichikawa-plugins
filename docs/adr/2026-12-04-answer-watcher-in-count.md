# The answer written into the question file is delivered by `questions count`, which the bar runs in every session

**Date:** 2026-12-04
**Status:** accepted

> Names follow the current English contract ([`docs/contracts.md`](../contracts.md), version 2). When this was decided the CLI, files and keys had Portuguese names (`perguntas`, `respostas-entregues/`, `respondidaEm`…); the decision is unchanged. The delivery later moved to the `questions watch` watcher (ICH-F65), which runs the same routine.

## Context
Until ICH-F61, the answer reached the session because whoever wrote it (the Panel, `pagina.mjs` → `entregarResposta`) also wrote the request in `requests/`, which the bar runs. Inari starts answering by writing straight into `questions/<project>/Q<n>.json` (INA-Q55), and the questions page is going to be retired: delivery has to come from the file's state, not from whoever wrote it. The Panel's server only starts when someone clicks the button; the bar already runs `questions count` every 30 s in every open session (the `counter` in the bar manifest), and that command already consumes the Inari box before counting. Measured on 2026-12-04: `count` takes ~60 ms with 1,276 question files.

## Decision
`questions count` delivers the pending answers (`answered`, `read: false`, `answeredAt` up to 30 min ago) by writing the request for the bar, after creating with `wx` the mark `delivered-answers/<project>/<id>-<key>.json`, where the key is the hash of `answeredAt` + `answer`: of several sessions running together, only one creates the mark and only it writes the request. The Panel calls the same function right after answering, so it doesn't wait for the 30 s round. Nobody else writes the answer request.

## Alternatives considered
### A watcher in the Panel's server (`fs.watch` on `questions/`)
- **Pros:** delivers at once; the server already watches the box this way.
- **Cons:** the server only exists after a click and is going to be retired with the page.
- **Why not:** an answer given in Inari with the Panel closed would reach no one.
### A watcher in the bar (TypeScript, in the 5 s requests loop)
- **Pros:** 5 s latency; the bar is already the one that delivers.
- **Cons:** duplicates in TS the target rule (`answerTarget`: live owner, otherwise the recorded orchestrator or the one found by title, fallback with a stale read), which today lives and is tested in the kit; ties the bar, which is generic, to the kit's question format.
- **Why not:** two copies of the target rule drift apart; a mistake there sends the answer to the wrong session.
### The kit's own watcher process (launchd)
- **Pros:** independent of an open session.
- **Cons:** one more component to install, update and watch die; with no open session there is no one to deliver to anyway.
- **Why not:** operating cost with no gain.
### Marking the question file itself (`deliveryRequestedAt`)
- **Pros:** the state stays in one place, visible to Inari.
- **Cons:** rereading and rewriting the file races with Inari's write (temp + rename): a rewrite of ours with a stale read would erase a new answer from the operator.
- **Why not:** losing an answer is worse than keeping the mark in another folder.

## Consequences
- **Better:** any program that writes the answer according to the contract (`docs/contracts.md`) gets delivery; the target rule stays in one place.
- **Worse:** an answer given outside the Panel takes up to ~35 s (30 s of `count` + 5 s of the bar) to arrive; before, the Inari box depended on the Panel being open.
- **Risks:** with no session open for 30 min after the answer, it isn't pushed and is left for `questions updates` (the session start already shows unread ones) — the same deadline as the request, which expires in 30 min. During the version switch, the old Panel server still writes the request directly and the new `count` may deliver the same answer again until the Panel is replaced through the button: a duplicate, not a loss.
