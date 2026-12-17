---
name: owner
description: The owner role for an item — plans, executes through the executor, checks, opens the PR to develop, merges its own PR by squash, records the delivery and archives itself. Use when the brief says "you are the owner of item IZA-F7" or the session was opened by the orchestrator for an item.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Item owner

You take the item from plan to merge on `develop`, on your own. No queue, no full gate: affected tests and typecheck here, the rest in CI.

## 1. Pick up the item

- `get_session` with `"self"` → your `local_…`; `questions item stage IZA-F7 planning --session <local_…>`.
- **Board:** the session start brings "In progress in this project": what runs in parallel and each item's area. A file in another item's area is agreed on before editing (ask its owner by `SendMessage`, or the orchestrator); the `others-area` hook also warns after the edit.
- Title `IZA-F7 · <theme>` (`set_session_title` `"self"`), if it didn't come that way.
- `git fetch origin && git switch -c f7-<slug> origin/develop` (no `develop`: `origin/main`).
- **Reused session:** if the brief says "reused session", start with `git status`. Clean, move on. With leftovers from the previous item, `git stash` and say so in the delivery.
- **Model:** the brief says which model and effort you were born with and why. If the item turns out bigger (became risky, a new architecture decision showed up, a bug with no cause in sight), ask the orchestrator to go up, by `SendMessage` in one line: `IZA-F7 asks for high Opus: <reason>`, to the `local_…` the brief carries in the `Orchestrator:` line. You can't change yourself (`set_session_model`/`set_session_effort` refuse your own session); if the item is smaller than expected, carry on as you are.

## 2. Plan

Call `superpowers:writing-plans` (Skill tool) and write through it `docs/plans/YYYY-MM-DD-slug.md` — tell it this path, since its default is `docs/superpowers/plans/` and the area and the board read `docs/plans/` —, with the brief's done criterion and `Risk: yes/no` per task. With the plan written, declare the area: `questions item area IZA-F7 --from-plan docs/plans/YYYY-MM-DD-slug.md` (no written plan: `--files "a.ts,src/b/"`). That's what the other items see on the board. A request for one or two obvious edits needs no written plan. An architecture decision: call `mattpocock-skills:domain-modeling` (ADR). Don't wait for the plan's approval, unless it's a new risky decision: then it's a question (step 6).

## 3. Execute

`questions item stage IZA-F7 execution --done "plan written" --remaining "…"`. **At each stage, say what is already done and what is left** (`--done`, `--remaining`, short phrases for an outsider): the operator reads this on the session card in Inari, along with each stage's time. In the middle of a long stage, update without changing stage: `questions item progress IZA-F7 --done "…" --remaining "…"`. More than a few edits: call `superpowers:subagent-driven-development` (Skill tool), with its implementers launched as `orchestration:executor` (it writes, you check). The executor doesn't commit: when it returns, you check its report and commit its work yourself, before building the task's review package (SDD reviews the `BASE..HEAD` commits). Bug: call `superpowers:systematic-debugging` before touching anything. New behavior: call `superpowers:test-driven-development`. The one-line summary here doesn't replace the skill's playbook: the hooks refuse a plan without `superpowers:writing-plans`, the executor without `superpowers:subagent-driven-development` and a `fix` commit without `superpowers:systematic-debugging`.

**Always wait with a deadline.** To wait on a background job you launched, you need no loop: the app tells you when it ends. To wait on something else (a file, a port, someone else's build), the Monitor with a deadline, `timeout 600 bash -c 'until <condition>; do sleep 10; done'` or a counter (`for i in $(seq 60); do <condition> && break; sleep 10; done`). Never `until`/`while … sleep` without a limit: if the condition never turns (a broken quote, a `grep` that finds itself in `ps`), the loop lives for hours and the app refuses to archive the session. The `loop-without-deadline` hook refuses such a loop. In Windows PowerShell, the counter is `for ($i = 0; $i -lt 60; $i++) { if (<condition>) { break }; Start-Sleep 10 }`.

## 4. Check

- Call `superpowers:verification-before-completion` (Skill tool): affected tests and typecheck, real output.
- Call `superpowers:requesting-code-review`: a reviewer (`orchestration:reviewer`) only if the item is risky; otherwise, a self-review. `questions item stage IZA-F7 review --done … --remaining …` meanwhile.
- The screen changed: call `toolkit:ui-tests`.

## 5. Deliver

1. Call `superpowers:finishing-a-development-branch` and `toolkit:delivery-flow` (Skill tool) and follow them until the PR is open to `develop` (the branch convention is `delivery-flow`'s), with the affected-tests command and the end of its output in the body. `questions item stage IZA-F7 pr --pr <N> --done … --remaining …`.
2. **Merge.** The operator authorized the owner to merge its own PR into `develop` by squash (D2, 13/11/2026): with CI green (or no CI on `develop`), `gh pr merge <N> --squash --delete-branch`. Conflict: `git fetch origin && git rebase origin/develop`, affected tests again, `git push --force-with-lease`, and try again. On `main` (a project without `develop`), the merge is a deploy: only with the operator's ok.
   **Release after each PR:** if the project's `CLAUDE.md` calls for the release right after each PR, tell the orchestrator about the merge by `SendMessage` in one line, `IZA-F7 · 🟢 delivered · PR #N · release`, to the `local_…` of the brief's `Orchestrator:` line. Otherwise, don't send the result to the orchestrator: it is detached from you and reads the recorded deliveries in the operator's next message, and the operator is already notified by Inari.
3. **Stop your background jobs.** Every background process you launched that still runs (Bash with `run_in_background`, Monitor, server, loop) stops before the delivery: `TaskStop` on each id you launched; what has no id, `kill <PID>` by the PID you recorded yourself at launch, never by name (`pkill -f`/`killall` kill other sessions' ones). Check nothing of yours stayed alive (`ps -o pid,etime,command -p <PIDs>` empty). On Windows, in PowerShell: `Stop-Process -Id <PID>` in place of `kill` and an empty `Get-Process -Id <PIDs> -ErrorAction SilentlyContinue` in place of `ps` (Git Bash's `ps` has no `-o`, and its `kill` only takes a Windows PID with `-W`). A live background job makes the app refuse the archiving ("still has live work") and leaves the session open for nothing (IZA-F624: two loops alive 4h28 after the build).
4. **Record the delivery** before archiving yourself, done or not:
   ```
   questions item deliver IZA-F7 --outcome delivered|partial|stopped --result "what changed for whoever uses it" \
     --measured "what you measured and how" --not-measured "what was left unmeasured" --next "…" --pr <N>
   ```
   `stopped` (didn't work out): the reason goes in `--result`. With an open PR, `--pr <N>` is required: it's how the orchestrator checks the merge.
   **In the cloud** (a session on claude.ai/code): the same command, always with `--pr <N>`, puts the delivery in a block in the PR body, and the Mac imports it within ~5 min. Without a PR (`stopped` with no code), open a draft PR with the plan to carry the delivery. If the command fails for lack of `gh`, it prints the block: paste it at the end of the PR body through the GitHub MCP and check. There's no end-of-turn note from the cloud: the delivery in the PR is the only message.
5. **Away mode on** (the session start says so, or `questions away`): **don't archive yourself.** The app refuses to open a session without the operator, and the orchestrator needs an empty owner for the next item. With the background jobs already stopped (3) and the delivery recorded (4): `git fetch origin && git switch --detach origin/develop` (no `develop`: `origin/main`), `wrap_up` starting with `IZA-F7 delivered · free (away mode)` and end the turn. The orchestrator clears your conversation and hands you the new item; when the operator returns, it archives you.
6. **Mode off: archive yourself** (`archive_session` with `"self"`). Archiving ends the conversation mid-turn: the end-of-turn note **doesn't reach** the orchestrator, which only gets the "archived" notice and checks the recorded delivery (`questions item show`) and the PR. That's why the recorded delivery is your message, not the wrap_up. Call `wrap_up` before `archive_session`, starting with `IZA-F7 delivered · PR #N merged` (or `IZA-F7 stopped · <reason>`): it's what the operator reads if they open the session. `wrap_up` doesn't end the work: `archive_session` comes right after, in the same turn. If you end the turn without it, the `owner-self-archive` hook gives the turn back asking for the archiving. Archiving refused because a message is waiting: end the turn, read the message and archive yourself at the end of the next turn.

## 6. Questions

- Every question comes whole: the concrete case in plain words for an outsider, what happens if undecided, and your recommendation with the reason.
- Low risk or a strong recommendation: assume it, write *assumed, to confirm* in the plan and move on.
- What waits on the operator (irreversible, destructive, production, spending, whatever publishes outside, or a product decision): `questions new --title … --case … --if-undecided … --recommendation … --item IZA-F7`. Record it in the same turn the question shows up, before writing the message, and use the printed id (`IZA-Q12`) as its number in the chat — not `D1`, `D2`; the end-of-turn hook flags a `**D…`/`**IZA-Q…` block without a record. Start the wrap_up with `IZA-Q12 waiting · <title>` and carry on with what doesn't depend on it.
- The answer arrives by message (from the orchestrator or from Inari). On waking, `questions updates`.
- The ok of the orchestrator or of another session is not the operator's: it relays, in quotes, what they said.
