# Contracts between the plugins

The plugins don't import one another. They meet only through these files and commands. Changing a contract means changing every side in the same PR.

**Version 2 (2026-12-16).** Version 2 replaced the Portuguese version 1: every file, folder, key and value below is English (`perguntas/` → `questions/`, `titulo` → `title`, `aberta` → `open`, `ausente.json` → `away.json`…; the full map is in [`glossary.md`](glossary.md)). **Old state is not migrated**: files under the old names are no longer read by `orchestration` or `prompt-bar`. Open questions, items, configured prefixes, recorded orchestrators and the numbering marks start fresh; the first id after the upgrade is `F1`/`Q1` again unless the old `siglas.json` and `numeracao/` are copied by hand to `prefixes.json` and `numbering/` (with `maior` renamed to `max`).

`toolkit` reads and writes none of these files; it is skills (plus `bin/codex.mjs` for Codex) and one read-only `SessionStart` hook that reads the transcript and the project's `MEMORY.md`. `bin/questions.cmd` is the Windows launcher of the `questions` command and keeps the same arguments and output.

## State folder

Everything that belongs to the machine (not to a project) lives in `~/.claude/ichikawa/` (`$ICHIKAWA_HOME` overrides it, for tests). No plugin writes state inside the project's repository. The `~` is `HOME`; on Windows, where the app's process has no `HOME`, it is `USERPROFILE` (`C:\Users\<you>`). With neither, the bar writes nothing and says so in the log.

| Path | Owner (who writes) | Who reads |
|---|---|---|
| `away.json` | `prompt-bar` (the away button), `orchestration` (`questions away on\|off`) | `orchestration` (session start, `away-on-return` hook, `questions away`), `prompt-bar` |
| `absences/<project>/<since>.json` | `orchestration` (`questions away delivered`) | `orchestration` (`away-on-return` hook, `questions away`, cleanup) |
| `theme.json` | `prompt-bar` (the theme button) | `prompt-bar` |
| `app-theme.json` | `prompt-bar` (the app sky button) | `prompt-bar` |
| `effects.json` | `prompt-bar` (the effects button) | `prompt-bar` |
| `questions/<project>/Q<n>.json` | `orchestration` (creates; `questions updates` sets `read`), Inari (answer and dismiss) — versioned contract, below | `orchestration` (`questions watch` and `count` deliver the answer), Inari |
| `items/<project>/F<n>.json` | `orchestration` — versioned contract, below | `orchestration`, Inari |
| `prefixes.json` | `orchestration` (`questions prefix`) — versioned contract, below | `orchestration`, Inari |
| `requests/<uuid>.json` | `orchestration` (the answer delivery, in `questions watch` and `count`) | `prompt-bar` (the mod takes, runs and deletes it) |
| `delivered-answers/<project>/Q<n>-<key>.json` | `orchestration` (the mark that the answer was already delivered) | `orchestration` |
| `orchestrators.json` | `orchestration` (`questions role orchestrator` and the start of a session with the role) | `orchestration` (where an archived owner's answer goes) |
| `app-sessions.json` | `prompt-bar` (every 60 s) | `orchestration` (session start, answer delivery, `questions away free`) |
| `sought-sessions.json` | `orchestration` (`questions watch` and `count`, when the list changes) | `prompt-bar` (asks the app about each one) |
| `archived-at.json` | `orchestration` (`questions watch` and `count`, once a day: `{ "at": "ISO-8601" }`, the time of the last cleanup) | `orchestration` |
| `watched-at.json` | `orchestration` (`questions watch`: `{ "at": "ISO-8601" }`, the time of the last round) | `orchestration` (another round only after 25 s, ICH-F65) |
| `folders.json` | `orchestration` (any `questions` run inside a repository, only when it changes: `{ "<project>": "<main repository folder>" }`) | `orchestration` (the cloud delivery import runs `gh` in that folder) |
| `cloud-import.json` | `orchestration` (`questions watch`: `{ "<project>": "ISO-8601" }`, the last read of the project's PRs) | `orchestration` (another read only after 5 min, ICH-F70) |
| `numbering/<collection>/<project>.json` | `orchestration` (the cleanup, before deleting) | `orchestration` (the next number) |
| `roles/<session_id>` and markers | `orchestration` (`questions role`, hooks) | `orchestration` |
| `cost/sessions/<session>.json`, `cost/<project>/F<n>.json` | `orchestration` (`turn-cost` hook) | `orchestration` (`questions cost`) |
| `area-warnings/<session>.json` | `orchestration` (`others-area` hook) | `orchestration` |
| `briefs/<project>/<date>-<item>.md` | the orchestrator session | the owner session |

- **`<project>`** is the name of the main repository's root folder (the parent of `git rev-parse --path-format=absolute --git-common-dir`), so every worktree gives the same name.
- **Project prefix**: 3 letters or digits shown before the id (`IZA-F3`, `IZA-Q12`). It comes from the first 3 letters or digits of the name, uppercased, or from `prefixes.json` (`{ "<project>": "IZA" }`, written by `questions prefix`). The file and the `id` field stay without the prefix (`F3.json`, `"id": "F3"`); the CLI accepts both forms.
- **One file per record.** Nobody appends lines to a shared file. The next number is one above the highest of the folder, `archive/` and the mark `numbering/<collection>/<project>.json` (`{ "max": N, "at": "ISO-8601" }`, which the cleanup writes before deleting and which never goes down); the record is created with the `wx` flag, and if the file already exists (another session won) it tries the next one. Deleting `Q1300` doesn't make the next one go back to `Q1`.

### `away.json`

```json
{ "on": true, "since": "2026-11-13T21:15:00-03:00", "by": "prompt-bar" }
```

No file, or `on` other than `true`: the operator is present. `since` is when it was turned on, in São Paulo time; `by` is `prompt-bar` or `chat`. Turning off after a period keeps the period:

```json
{ "on": false, "since": "2026-12-01T21:00:00-03:00", "until": "2026-12-02T08:30:00-03:00", "by": "prompt-bar" }
```

Turned off with no previous period: `{ "on": false, "by": "prompt-bar" }`. A file without `until` is not a period. Writers: `prompt-bar` (the button) and `orchestration` (`questions away on|off`).

### `absences/<project>/<since>.json`

```json
{ "period": { "since": "2026-12-01T21:00:00-03:00", "until": "2026-12-02T08:30:00-03:00" }, "deliveredAt": "2026-12-02T08:35:00-03:00" }
```

The file name is the period's `since` with `:` replaced by `-`. It marks that the summary of that period already went out in that project, written by `questions away delivered`. **Pending period** = turned off up to 7 days ago, without the project's mark. The `away-on-return` hook (`UserPromptSubmit`) reads the pending period and, in the orchestrator session, reminds it to deliver the summary (`questions away summary --md`), archive the free owners (`questions away free`: sessions of closed items that aren't a live item's session nor the orchestrator, and that `app-sessions.json` shows unarchived; without that file, none) and mark it delivered. While away mode is on, a finishing owner doesn't archive itself: it stays free and the orchestrator reuses it (clears the conversation, adjusts the model, sends the brief; when it can't clear, it sends the brief without clearing).

### `theme.json`

```json
{ "theme": "light", "at": "2026-11-13T21:15:00-03:00", "by": "prompt-bar" }
```

The bar's theme button choice. `theme` equal to `"light"` is light (the day sky); no file, unreadable or any other value is dark (night, the default). `by` says who wrote it; `at` is ISO-8601. The bar writes it directly and rereads it every 2 s (a choice written by another session arrives within 2 s). Neither the time of day nor `away.json` changes the theme. Inari doesn't read this file.

### `app-theme.json`

```json
{ "on": false, "at": "2026-12-05T03:30:00-03:00", "by": "prompt-bar" }
```

The app theme (the sky behind the conversation in Claude desktop and mobile, with the palette pulled toward it): only `on` equal to `false` turns it off; no file, unreadable or any other value is on (the default, shipped with the kit). One per machine. The bar writes it through the `◐ Turn sky off` / `◑ Turn sky on` button (the label shows the action). The bar rereads this file and `theme.json` every 2 s and applies `$.theme.set` with the night scene (`kit-night-<level>`, dark) or the day scene (`kit-day-<level>`, light), with the level from `effects.json`, only when it changes; turned off after it was applied, `$.theme.clear`. A session that opens with the theme off clears nothing (it doesn't erase another plugin's theme). Inari doesn't read this file.

### `effects.json`

```json
{ "effects": "some", "at": "2026-12-05T18:30:00-03:00", "by": "prompt-bar" }
```

How much the sky moves in the app and in the bar. `none` (`minimal` on the button): the sky is still. `some` (the default; also with no file, unreadable or an unknown value): only stars twinkling in 1 s steps and clouds in 0.5 s steps, with no shooting stars, halo, sparks or glints. `full`: everything (measured on 2026-11-18: with the app theme on full, the app used ~68% CPU against ~18% with the theme off). The bar writes it through the `✺ Effects: some|full|minimal` button, which cycles some → full → minimal → some. The bar rereads it every 2 s with `app-theme.json`, switches the app scene and, on `none`, also stops its own stars. Inari doesn't read this file.

### `questions/<project>/Q<n>.json` — version 2

**Versioned contract** (version 2, 2026-12-16; version 1 of 2026-12-04, ICH-F62, had Portuguese keys): another program (Inari) reads and writes this file. Adding an optional field doesn't change the version; removing or renaming a field, changing the meaning of a value or adding a status is an **incompatible change**: it bumps the version and Inari's orchestrator is told before the merge. Whoever writes keeps the fields it doesn't know and writes atomically (temp file in the same folder + `rename`). Only the 7-day cleanup deletes the file, and only for an `answered` or `dismissed` question (see **Cleanup**, under items); an open question never. Readers tolerate the file vanishing between listing and reading.

```json
{
  "id": "Q12",
  "title": "Delete the old orders table?",
  "case": "the concrete case, in plain words for an outsider",
  "ifUndecided": "what happens if nobody answers",
  "recommendation": "the recommendation and why",
  "item": "F7",
  "session": "local_…",
  "status": "open",
  "answer": null,
  "answeredAt": null,
  "read": true,
  "via": "inari",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

| Field | Who writes | Meaning |
|---|---|---|
| `id`, `title`, `case`, `ifUndecided`, `recommendation`, `item`, `session`, `createdAt` | `orchestration` (`questions new`), only on creation | `id` without the prefix (`Q12`, same as the file name); `item` without the prefix or `null`; `session` `local_…` or `null` |
| `status` | `orchestration`, Inari | `open` · `answered` · `dismissed` |
| `answer`, `answeredAt` | whoever answers (`questions answer`, Inari) | non-empty text and ISO-8601; `null` while open |
| `read` | whoever answers writes `false` (Inari) or `true` (the CLI: the session answered itself); `questions updates` writes `true` | `false` = the session hasn't read the answer yet |
| `via` | whoever answers, optional | `"inari"` when it came from Inari; absent, from the CLI |
| `updatedAt` | everyone who writes | ISO-8601 of the last write |

`session` is who asked and gets the answer: `--session`, otherwise the app session that ran `questions new` (`CLAUDE_CODE_HOST_SESSION_ID`), otherwise the owner recorded on the item.

**Answering** (Inari): `status: "answered"`, `answer`, `answeredAt`, `updatedAt`, `read: false`. Accepting the recommendation writes the answer `"Yes, follow the recommendation."`. **Dismissing:** `status: "dismissed"`, `updatedAt`. Only an `open` question is answered or dismissed.

**Answer delivery** (ICH-F62, [ADR](adr/2026-12-04-answer-watcher-in-count.md)): whoever writes the answer sends nothing to anyone; delivery comes from the file's state. An `answered` question with `read: false`, a non-empty `answer` and an `answeredAt` up to 30 min old goes to the session (target rule under `requests/`, below) exactly once: the deliverer first creates, with `wx`, the mark `delivered-answers/<project>/Q<n>-<key>.json` (`{ id, key, session, at }`; `key` = the first 16 hex of the sha256 of `answeredAt` + `\n` + `answer`), and only whoever created it writes the request. It runs in `questions watch`, which the bar runs every 30 s in every session as a watcher, and in `questions count` (`watchers` in `bar.json`, below). With no target, nothing is marked and the next round tries again; after 30 min, the answer is left for `questions updates` (the session start shows the unread ones). A new answer to the same question (another `answeredAt`) is another delivery. The deliverer never rewrites the question file; marks older than a day are deleted in the round itself.

### `prefixes.json` — version 2

Versioned together with the question (version 2, 2026-12-16; same incompatible-change rule; version 1 was `siglas.json`). An object `{ "<project>": "<PREFIX>" }`: `<project>` as in `questions/<project>/`, `<PREFIX>` 3 uppercase letters or digits (`^[A-Z0-9]{3}$`), unique across projects. Only `orchestration` writes it (`questions prefix`, which refuses an invalid format and another project's prefix); the others only read. A project missing from the file, or with an invalid value, uses the computed prefix: the first 3 letters or digits of the name, uppercased, padded with `X` (`p` → `PXX`). The label the operator reads is `<PREFIX>-<id>` (`ICH-Q12`).

### `items/<project>/F<n>.json` — version 2

Versioned with the question (version 2, 2026-12-16; Inari reads it).

```json
{
  "id": "F7",
  "title": "the request in product words",
  "stage": "planning",
  "session": "local_…",
  "pr": null,
  "delivery": null,
  "history": [{ "stage": "planning", "at": "ISO-8601" }],
  "progress": { "done": "text", "remaining": "text", "at": "ISO-8601" },
  "area": { "files": ["src/a.ts", "src/b/"], "at": "ISO-8601" },
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

`stage`: `planning` · `execution` · `review` · `pr` · `done` · `stopped` · `dismissed`.

`history` gets a line only when the stage changes (`item new`, `item stage`, `item deliver`); Inari adds up the time of each stage (a repeated stage adds up; the current one counts until now). An item without `history` gets the card "No stage record" until the next change. `progress` is the summary the owner passes with `--done`/`--remaining` on `item stage` or `item progress` (what isn't passed keeps the previous value); absent, the card asks for the summary. `area` is what the item will touch (`questions item area`, by hand or `--from-plan`): paths relative to the repository root, a file or a folder ending in `/`. The session-start board and the `others-area` hook read it; absent, the item has no declared area.

**Cleanup (7 days).** Once a day `questions watch` (the bar's watcher, no token cost) or `count` deletes, across every project, what expired; `questions archive` does the same at once. The time of the last one is in `archived-at.json` (`{ "at": "ISO-8601" }`; with no mark or an unreadable one, it cleans at once). Expired:
- an `answered` or `dismissed` question whose `updatedAt` is over 7 days old (read or not);
- an item in a final stage (`done`, `stopped`, `dismissed`) whose `delivery.at` (no delivery: `updatedAt`) is over 7 days old, in the folder or in `archive/`, together with its `cost/<project>/F<n>.json`;
- a brief in `briefs/` older than 7 days whose name doesn't cite a live item; a file older than 7 days in `requests/` (root, `taken/`, `failed/`) and `area-warnings/`.

The newest date of the record counts (an item reopened and closed again doesn't expire by its old delivery). With away mode on, or with a period whose summary hasn't gone out in the project yet (`absences/`), anything from `since` on stays, for the return summary. An unreadable or missing date stays; an unreadable numbering mark stops the cleanup before it deletes. It never deletes an open question, a live item, `away.json`, `absences/`, `orchestrators.json`, `prefixes.json`, the theme files, `effects.json`, `roles/` or `cost/sessions/`. Deleting can't be undone; before deleting, the cleanup writes the numbering mark (above), so no id repeats.

**The delivery** is what the owner records when it finishes, done or not, right before archiving itself (`questions item deliver`). Whoever shows it only reads:

```json
"delivery": {
  "outcome": "delivered",
  "result": "what changed for the people who use it",
  "measured": "what was measured and how",
  "notMeasured": "what was left unmeasured",
  "next": ["next step"],
  "at": "ISO-8601"
}
```

`outcome`: `delivered` (PR open or merged) · `partial` (part delivered, the rest in `next`) · `stopped` (it didn't work out, with the reason in `result`). With `delivered` or `partial` the stage goes to `done`; with `stopped`, to `stopped`.

**Cloud delivery** (ICH-F70, [ADR](adr/2026-12-06-cloud-delivery-through-the-pr.md)). In a Claude Code on the web session (`CLAUDE_CODE_REMOTE=true` in the environment) the kit's state belongs to the Mac, not to the cloud machine. There, `questions item deliver` requires `--pr N` (for any outcome; `stopped` with no code opens a draft PR with the plan), writes locally if the item exists and puts at the end of the PR body the block, one per item (delivering again replaces the same item's block):

```
<!-- kit-delivery
{"version":2,"item":"F70","prefix":"ICH","pr":104,"delivery":{ …the object above… }}
-->
```

The JSON stays on one line, with `>` written `\u003e` (`-->` never appears inside). Without `gh` (or with it failing) the command exits with an error and prints the block, for the owner to paste through the GitHub MCP. On the Mac, `questions watch` reads, for one project per round and each project at most every 5 min (`cloud-import.json`), `gh pr list --state all --limit 30 --json number,body` in the folder from `folders.json`, only for projects with an open item without a delivery. A valid block (version 2, `item` open and without a delivery in the project, `prefix` equal to the project's when present, a known `outcome`, a non-empty `result`; texts cut at 4,000 characters) becomes the item's delivery as in `deliver`, with `pr` = the number of the PR holding the block and three differences in `delivery`: `at` is the import time (the orchestrator's updates compare against it), `cloudAt` is the time recorded in the cloud and `origin` is `"cloud"`. An item already delivered isn't reread: the second round doesn't duplicate. `count` doesn't import (its deadline on the bar is 3 s). A version 1 block (`<!-- entrega-do-kit -->`) is not read.

### `cost/sessions/<local_…>.json`

```json
{ "marks": { "<transcript path>": { "offset": 123456, "lastId": "msg_…" } }, "totals": { }, "updatedAt": "ISO-8601" }
```

The read mark of each session's transcript, written by the `turn-cost` hook at the end of the turn. `offset` is the byte right after the last complete `\n` read; `lastId` is the `message.id` of the last response counted (the same `message.id` on consecutive lines counts once, even when split between two rounds). A round reads up to a byte ceiling and continues on the next turn. `totals` has the format below.

### `cost/<project>/F<n>.json`

```json
{
  "item": "F7",
  "totals": { "equivalent": 0, "input": 0, "write1h": 0, "write5m": 0, "read": 0, "output": 0, "calls": 0, "compactions": 0, "maxContext": 0, "byModel": { "<model>": 0 } },
  "updatedAt": "ISO-8601"
}
```

The item's measured cost, summed over the sessions that carried it (each turn's cost goes only to the session's live item at that moment, so a reused session doesn't mix items). `equivalent` is token-equivalents: input ×1, 1 h cache write ×2, 5 min cache write ×1.25, cache read ×0.1, output ×5. It isn't a per-model price, and text for the operator never uses a currency. Read by `questions cost`. It goes with the item when the 7-day cleanup deletes the item.

### `area-warnings/<local_…>.json`

```json
{ "files": { "src/a.ts": "ISO-8601" } }
```

The files the `others-area` hook already warned this session about (path relative to the repository root, time of the warning): each file is warned about only once per session.

### `app-sessions.json`

```json
{ "readAt": "ISO-8601", "by": "local_…", "sessions": [ { "sessionId": "local_…", "title": "ICH-F7 · theme", "cwd": "…", "originCwd": "…", "isArchived": false, "isRunning": true, "prNumber": 12, "prState": "OPEN", "lastActivityAt": "ISO-8601", "link": "claude://…" } ] }
```

The live status of the sessions, which only the app sees. The bar mod of every open session, every 60 s, reads `list_sessions` (up to 50) and the session itself (`get_session self`, which the list doesn't bring, comes first) and overwrites the file atomically (`.tmp` and a rename, through `node`: the mod has no rename of its own and Windows has no `mv`). A file with `readAt` less than 50 s old: it doesn't read again (another session just wrote it). A failed read doesn't delete the file. The session entries keep the app's own field names (`sessionId`, `isArchived`, `prNumber`…). Readers match a session to an item by the item's `session`; when that id isn't in the list or is archived (recorded with the transcript id, or the owner was reopened), the open session of the same project whose title starts with the item code (`IZA-F48 · …`, ICH-F38) counts. With `readAt` over 3 min old, nothing is deduced about stopped or running. The app's list doesn't include archived sessions: an owner that archived itself disappears from the file. None of this enters the model's context. Read by `orchestration` (session start, answer delivery); the bar only writes it.

**Item status (ICH-F52).** An item without `session` and without a session found by title is **queued · no owner**: the orchestrator's session start lists it as the queue. With a fresh read, an archived owner whose `prState` is `MERGED` is **needs closing** (the PR number is the session's latest and may not be the item's; nothing closes the item by itself); archived without a merged PR, **stopped** ("archived without recording the delivery"); missing from the file, **stopped** ("not open in the app"). With a stale read, only the queue is shown.

### `sought-sessions.json`

```json
{ "at": "ISO-8601", "sessions": ["local_…"] }
```

The list doesn't include archived sessions, so an owner that archived itself disappears from `app-sessions.json`. `questions watch` (the bar runs it every 30 s) and `count` write here, atomically and only when the list changes, the app ids (`local_` + 36) of live items' owners that aren't in the file. The bar, when writing `app-sessions.json`, reads this file and calls `get_session` for each id the list didn't bring (up to 20, no repeats); what comes back goes at the end of `sessions`, with `isArchived` and `prState`; a refusal or a deleted session is left out.

### `orchestrators.json`

```json
{ "<project>": { "session": "local_…", "at": "ISO-8601" } }
```

The app session holding the orchestrator role in each project. `questions role orchestrator` writes it (with the `CLAUDE_CODE_HOST_SESSION_ID` of whoever runs it), and the start of every session with the role rewrites it, including after /clear.

### `roles/`

Only `orchestration` reads and writes these.

- **`roles/<session_id>`**: the session's role (content `orchestrator`), written by `questions role orchestrator`; `questions role none` deletes it.
- **`roles/<session_id>.seen`** (ICH-F68): the ISO-8601 instant of the operator's last message to the orchestrator. The `owner-updates` hook (`UserPromptSubmit`) reads it, adds to the message the deliveries (`delivery.at`) and the new open questions (`createdAt`, with an item, except the orchestrator's own) after it, and rewrites it. Without the file, it only writes.
- **`roles/<session_id>.archive`**: the `owner-self-archive` hook's count of turns returned to an owner that recorded its delivery and is still open.
- **`roles/<session_id>.clear-pending`** and **`.clear-warned`**: the orchestrator's clear request (the `orchestrator-clear` and `orchestrator-clear-on-message` hooks).
- **`roles/handoff.json`**: `{ "role", "from", "cwd", "at" }`, written by `questions hand-off-role`; the next session that starts in the same folder within 15 min inherits the role, and the file is deleted.

### `briefs/<project>/<date>-<item>.md`

The detail of the brief the orchestrator sends the owner (the `start_session` brief stays under 150 words and carries this path). Free text, written only by the orchestrator, read by the owner. It lives here, not in the project's `docs/plans/`, so no loose file is left in the main folder and so the `orchestrator-no-edit` guard (which allows anything in `~/.claude`) doesn't ask. The cleanup deletes a brief older than 7 days whose name doesn't cite a live item.

### `requests/<uuid>.json`

The kit (Node) can't reach the app's tools; the `prompt-bar` mod can. The answer delivery (`questions watch`, above) writes the request and the target session's mod runs it at once; the others only step in as a fallback after a delay (below).

```json
{ "type": "open-session", "session": "local_…", "text": null, "createdAt": "ISO-8601" }
{ "type": "reply", "session": "local_…", "text": "…", "fallback": { "session": "local_…", "text": "…" }, "createdAt": "ISO-8601" }
```

**Where the answer goes.** The session that asked, if `app-sessions.json` (fresh) shows it open. Archived, deleted or a question without a session: the project's orchestrator, the one in `orchestrators.json` if open, otherwise the project's open session with "orchestrator" in its title; the text says the owner won't receive it and asks the orchestrator to act. With a stale app read, it goes to the one that asked, with the orchestrator as `fallback`: if the app refuses the delivery because the session is archived or doesn't exist, the bar sends the fallback's `text` to it. With no one, no request: the answer is left for `questions updates`.

`type`: `reply` (sends `text` to the session as a message) · `open-session` (focuses the question's session; the kit hasn't written this request since ICH-F34, because the app only focuses its own session — the bar still accepts it). **Who takes it.** The target session's mod (`session`) takes it at once and delivers `text` as a prompt in its own session, with no sender. The fallback orchestrator's mod takes it 20 s after `createdAt`, and any other live session's after 40 s (the owner closed or stopped). What goes out through `send_message` (from one session to another) starts with the notice that the operator's answer came "via Inari" and that the sender the app shows doesn't know what it is about, so nobody replies to it (ICH-F47). The mod takes the request by renaming it into `requests/taken/` (only one mod wins; the rename and the delete go through `node`, the same on macOS and Windows), runs it and deletes it; a failure goes to `requests/failed/` as `{ "request", "reason", "failedAt" }`. A request older than 30 min is discarded.

An expired or invalid request also goes to `failed/` with the reason (the trail stays for 7 days: the cleanup deletes the oldest). The file name follows `[A-Za-z0-9_-]+.json` and `session` follows `local_[A-Za-z0-9-]+`. **App limit:** `open-session` uses `open_session_in` with `target: "focus"`, which only shows the session itself (`self`) or one the session that took the request opened, and only acts with that session on screen; otherwise the app says nothing changed and the mod logs the text.

### The Inari box (outside the state folder)

With the Inari app installed, `questions new` also leaves a card on its island. The contract belongs to Inari (in the inari repository's contracts doc, "Card box"), so the folder names, the environment variable and the card fields stay in Portuguese, as Inari reads them; here, only what the kit does.

| File | Who writes | Who deletes |
|---|---|---|
| `<box>/entrada/<LABEL>.json` (`ICH-Q34`) | `orchestration` (`questions new`) | `orchestration` (on answer, dismiss or consuming the output) |
| `<box>/saida/<LABEL>.json` | Inari (the answer given on the island) | `orchestration` (Inari never deletes) |

- **`<box>`** is `$INARI_CAIXA`; without it, `~/Library/Application Support/Inari/caixa`. With `ICHIKAWA_HOME` set and `INARI_CAIXA` not (the tests), the box is off: nothing is read or written. Without Inari's folder (`Application Support/Inari`) nothing happens and no folder is created. A disk failure in the box becomes one line on stderr; the question is recorded anyway.
- **Input** (temp file starting with `.` + `rename`, mode 0600, up to 64 KiB), card field ← question: `id` ← label with prefix · `origem` ← `kit-orquestracao` · `titulo` ← `title` · `corpo` ← `case` · `seNaoDecidir` ← `ifUndecided` · `recomendacao` ← `recommendation` · `projeto` ← project · `criadoEm` ← `createdAt` · `resposta` ← `{ "tipo": "texto", "padrao": "Yes, follow the recommendation." }` · `versao` 1, `expiraEm` null.
- **Output:** `{ "versao": 1, "id", "resposta", "respondidoEm" }`. Invalid or half-written, it is ignored and left in place; an id that isn't an existing kit question is also left untouched.
- **When it is consumed:** `questions updates`, `list`, `count` and `watch` consume it before reading (the bar runs `watch` every 30 s, so an answer given on the island arrives within ~30 s). A question still `open` becomes `answered` with `read: false` and `via: "inari"` (it shows up in `questions updates`, and the file-based delivery, above, takes the answer to the session); answered some other way, the output is only deleted, without rewriting the answer.
- Answering or dismissing by any route deletes the input and the output.

## Bar buttons and watchers: `bar.json`

Each plugin that wants a button or a watcher on the bar ships a `bar.json` at its root (next to `.claude-plugin/`). `prompt-bar` reads the file of every plugin **installed and enabled**. A disabled or missing plugin doesn't show up. `buttons` and `watchers` are optional, but the file needs at least one of them. A plugin that still ships the old `barra.json` gets nothing.

```json
{
  "buttons": [
    {
      "id": "open",
      "label": "Open",
      "icon": "◫",
      "hint": "Opens the plugin's local page",
      "command": ["node", "${CLAUDE_PLUGIN_ROOT}/bin/open.mjs"],
      "url": "http://127.0.0.1:4000",
      "counter": ["node", "${CLAUDE_PLUGIN_ROOT}/bin/count.mjs"],
      "order": 20
    }
  ],
  "watchers": [
    { "id": "answers", "command": ["node", "${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs", "watch"] }
  ]
}
```

- `command`: argv run without a shell, with `${CLAUDE_PLUGIN_ROOT}` replaced by the folder of the plugin that owns the file. It runs detached (`node -e <release> <argv>`: node `spawn`s the argv with `detached` and the output discarded, with no shell, and exits; the same on macOS and Windows, which has no `sh`; the `CLAUDE_PLUGIN_ROOT` variable is passed too); the bar doesn't wait for it.
- `url` (optional): a local page (`http://127.0.0.1…` or `http://localhost…`; any other URL is refused) that the click opens in the **app's browser** (Claude's browser pane, through the `mcp__Claude_Browser__preview_start` tool). With `url`, `command` runs attached, with a 10 s deadline, and the bar waits for it to finish (it is what starts the page) before opening. Without the tool (terminal), it opens in the system browser (`open` on macOS, `explorer.exe` on Windows); a refusal or app error becomes a warning.
- `counter` (optional): argv that prints an integer on stdout, shown as a badge on the button. The bar runs it at most every 30 s, with a 3 s deadline; failure, `0` or non-numeric output = no badge. `hint` doesn't show on the bar (the engine has no button tooltip); it is there for documentation.
- `icon` (optional): a glyph (up to 2 characters, no whitespace) drawn before the label, such as `◫`. The app draws a native, text-only button: hence a glyph, not SVG. Without it, or invalid, the bar uses `✦`.
- `order`: lower goes left. The bar's own buttons come before all others, in this order: theme (`☀`/`☾`), app sky (`◐ Turn sky off` / `◑ Turn sky on`), effects (`✺ Effects: some|full|minimal`) and away (`◌ Go away` / `↩ I'm back`).
- **`watchers`** (optional): a list of `{ id, command }` (`id` in the same format as a button's `id`, unique in the file; `command` is argv, with `${CLAUDE_PLUGIN_ROOT}` replaced). The bar runs each watcher every 30 s, along with the counter reads, with a 20 s deadline (a button counter keeps 3 s) and no shell. The deadline is longer because nobody waits on it: `count` under load 39, at `nice 10`, took 4.35 s inside the app, and killed at 3 s it wouldn't deliver the round's answer (ICH-F65). The output is ignored: what matters is the command's side effect. A failure (non-zero exit or deadline overrun) only reaches the bar's log when it repeats for 3 rounds in a row (~90 s), once per text, and the count resets after a good round: a single overrun while the app starts, with every session starting together, doesn't warn (ICH-F65). It is for periodic work with no button: `orchestration` declares the `answers` watcher (`questions watch`: one round every 25 s across the machine, marked in `watched-at.json`; the other sessions exit without opening any record), which delivers the answer given in Inari to the session ([ADR](adr/2026-12-04-answer-watcher-in-count.md)). An invalid watcher (bad or repeated `id`, `command` that isn't a list of strings) is refused with one line in the bar's log, without bringing down the rest of the file.

## Project branches

- `develop` is the working trunk: every branch starts from it and every work PR lands on it, by squash.
- `main` is production. It only receives the release (a fast-forward from `develop`), and the push to `main` triggers the deploy.
- A project without `develop`: the trunk is `main`, and every merge is a release.
