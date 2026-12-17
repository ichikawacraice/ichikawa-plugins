# ichikawa-plugins

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/ichikawacraice) [![Pix](https://img.shields.io/badge/Pix-QR%20code-32bcad?logo=pix&logoColor=white)](#support-the-project)

**A team of Claude Code sessions working for you, with a proper engineering process and a question queue where all you do is decide.**

Works best with **[Inari](https://github.com/ichikawacraice/inari)**: a macOS app that shows Claude Code (and Codex) alerts, questions and permission requests in an island at the top of the screen. Inari is also where the kit's questions are answered (the **Questions** tab), where the sessions panel lives and where the app accounts are managed. Without it, the kit still records every question (`questions list`) and you can answer in the chat.

You ask once. The **orchestrator** splits the request into items and opens an **owner session** for each one. Each owner plans, executes in waves with up to 4 executors at the same time, checks against the real test output, opens the PR and merges it. A reviewer only steps in where there is risk. Whatever needs you becomes a complete question in **Inari**: the case, what happens if you don't decide, and the recommendation. You answer with one click. At the end, the release takes `develop` to `main`.

It also ships the stack standards (React, TypeScript, Next, Postgres, Google Cloud), and a bar above the prompt with the cache clock and the kit's buttons.

---

## Contents

- [How the kit works](#how-the-kit-works)
- [The plugins](#the-plugins)
- [`orchestration`: the orchestrator and the owners](#orchestration)
- [`stack`: the stack standards and reviewers](#stack)
- [`prompt-bar`: the bar above the prompt](#prompt-bar)
- [`design-wicomm`: Wicomm's internal design system](#design-wicomm)
- [`security`: security review and repository scan](#security)
- [Install and update](#install-and-update)
- [Using it on Windows](#using-it-on-windows)
- [Upgrading from the Portuguese names](#upgrading-from-the-portuguese-names)
- [Recommended third-party plugins](#recommended-third-party-plugins)
- [Developing the kit](#developing-the-kit)
- [Support the project](#support-the-project)

---

## How the kit works

```
 you ──request──▶ ORCHESTRATOR ──opens one session per item──▶ OWNER IZA-F7   OWNER IZA-F8   …
                     ▲     │                                     │
                     │     └── relays what is yours to decide    ├─ plans      docs/plans/YYYY-MM-DD-slug.md
                     │                                           ├─ executes   in waves, up to 4 executors together
   INARI     ◀── question (case · if undecided · recommendation) ├─ checks     affected tests + typecheck, real output
  (Questions tab)                                                ├─ reviews    reviewer only on risky items
     │                                                           ├─ PR to develop, squash merge
     └── you answer in one click; the answer reaches the owner   └─ records the delivery and archives itself
                                                                          │
                                         develop ──release (full gate, your ok)──▶ main
```

This flow is for work that splits into several deliveries. A layout tweak, a one-off bug or a single delivery belong in a regular session: see [Orchestrator or regular session?](#when-to-use).

1. **You ask.** The session with the orchestrator role (`orchestration:orchestrator`) understands the request. When there is a product decision, it designs it with you first (`orchestration:brainstorming`). Then it splits the request into independent items: an item is a delivery that makes sense on its own in a PR.
2. **One owner per item.** For each item, the orchestrator registers it (`questions item new` prints `IZA-F7`), puts the main folder on `origin/develop` and opens a new session, in its own worktree, with the item's model and effort (Opus high for risky, Opus medium for ordinary, Sonnet medium for mechanical) and a short brief (the detail goes in `~/.claude/ichikawa/briefs/`). The orchestrator does not write to the repository: a hook asks before it edits a file outside `~/.claude`.
3. **The owner plans** (`orchestration:plan`): files, interfaces and small test-first tasks, each marked `Risk: yes/no`, and the **waves**, that is, the tasks that can run together.
4. **Executes in waves** (`orchestration:execute-plan`). Each wave goes out at once: up to 4 executors (`orchestration:executor`, on Sonnet), one per task, in the same folder. Two tasks in the same wave never share a file. The owner (on Opus) checks the whole wave, runs the affected tests and the typecheck, and commits task by task.
5. **Checks and reviews.** Nothing is "done" without the command output (`orchestration:verify-before-done`). The reviewer (`orchestration:reviewer`, Opus, in a separate context) only steps in on risky items: authentication, permission or secrets; money; migrations or data that can't be recovered; diffs over ~400 lines. The rest goes through the self-review of the `orchestration:review` skill.
6. **PR and merge.** The owner opens the PR to `develop` (`orchestration:finish-branch`) and squash merges when CI passes. There is no queue: each owner takes care of its own PR. Then it records the delivery (result, what was measured, what wasn't, next steps) and archives itself.
7. **Questions go to Inari.** What is yours to decide (irreversible, destructive, production, spending, anything published outside) becomes `questions new`, with the case, what happens if nobody decides and the recommendation. A low-risk decision is assumed by the session, which marks it *assumed, to confirm* and moves on. Two hooks make sure no question stays only in the chat. With the Inari app installed, the question shows up on its island and in its **Questions** tab, and the answer given there comes back to the session that asked (the bar delivers it within ~30 s).
8. **Release.** The orchestrator suggests the moment. With your yes, `orchestration:release` runs the full gate and fast-forwards `main` to `develop`. The push to `main` triggers the deploy.

---

## The plugins

The plugins don't import code from one another. They only meet through files in `~/.claude/ichikawa/` and through commands, described in [`docs/contracts.md`](docs/contracts.md). Each works on its own; together, the bar also runs the `orchestration` watcher that delivers the answers given in Inari.

| Plugin | In one sentence | Where to enable |
|---|---|---|
| [`orchestration`](#orchestration) | Orchestrator, owners, questions and deliveries recorded for Inari, and the process: plan, TDD, debug, review, release | account (every project) |
| [`stack`](#stack) | Reference skills and reviewer agents for React/TS, Next, Vite, Tailwind, API, Postgres, deploy, Google Cloud, security, performance and SEO, with Context7 | account |
| [`prompt-bar`](#prompt-bar) | The bar above the prompt: 1 h cache, theme, away mode and the other plugins' buttons | account |
| [`design-wicomm`](#design-wicomm) | Design system for **Wicomm-internal** React apps: base, theme, designer, critic and audit | only in the internal project |
| [`security`](#security) | `/security:review`, `/security:scan` and `/security:scan-store`: security review of your PR's diff, the whole repository or the published store, without CI | account |

---

<a id="orchestration"></a>
## `orchestration`: the orchestrator and the owners

**Renamed from `orquestracao`:** uninstall `orquestracao@ichikawa-plugins` and install `orchestration@ichikawa-plugins`. Skills that used to be called as `orquestracao:<name>` are now `orchestration:<english-name>`, the CLI is `questions` and the plan folder in your projects is `docs/plans/` (the full map is in [`docs/glossary.md`](docs/glossary.md)). The state in `~/.claude/ichikawa` starts fresh in the new format: answer or finish what is open before upgrading.

**What it does.** Turns one session into the orchestrator and each item into an owner session, keeps questions and deliveries outside the conversations (in `questions`, shown in Inari) and brings the whole engineering process in short skills. Every file the skills produce (plans, ADRs, specs, code, comments) is in English; they talk to you, and write commits and PRs, in the language your own instructions ask for.

### How to use it

<a id="when-to-use"></a>
#### Orchestrator or regular session?

The orchestrator is for **splitting big work across several sessions**, not for every request. Each item it opens becomes a new owner session, which starts with an empty context and reads the project from scratch. The owner writes a plan, executes, checks, opens a PR and merges. That costs minutes and tokens before the first line of code. On a ten-minute tweak, that cost is bigger than the work itself. Besides, the orchestrator doesn't write code: a hook asks before it edits any file. Asking it for a quick tweak only adds one more session in the middle.

**Use the orchestrator when:**

- the request breaks into **two or more independent deliveries**, each making sense on its own in a PR (for example, "new cart, checkout with Pix and order e-mail");
- you want **fronts moving in parallel** and to follow everything in Inari, without sitting inside each conversation;
- you are going to **delegate and leave**: the questions that are yours wait in Inari, with a recommendation, and the rest moves by itself;
- the work is long, with several stages (plan, execute, review, PR), and you want a record of each item: what was delivered, what was left unmeasured and what comes next.

**Don't use the orchestrator; use a regular session, when:**

- it is a **layout or visual tweak**: spacing, color, alignment, font, a button label, an icon;
- it is a **one-off bug** or a change that fits in one file or a few;
- you are going to **iterate while looking at the screen**, "change, look, adjust again". With the orchestrator, every round would go through another session;
- it is a **question, lookup or investigation**: "how does X work", "why did this break", "is Y worth using";
- the idea is still **being designed**, with no closed request. Talk it through in a regular session (`orchestration:brainstorming`) and only take it to the orchestrator when you can say what "done" is;
- it is **a single delivery**, even a big one. In a regular session, ask *"plan it"* and then *"execute the plan"*: the process is the same (plan, executors in waves, review, PR), without the layer on top.

**Adjusting something an owner is already doing:** talk to the owner itself, through Inari or by opening its session. Don't open a new item or go through the orchestrator: the owner already has the context.

**Two limits that hold even with the orchestrator:**

- items that touch the same files don't run in parallel; it puts them in sequence;
- a session's "ok" never counts as yours: pushes to `main`, spending and anything published outside always come back to you.

**Rule of thumb:** if it fits in one PR and you will follow it closely, use a regular session. If it is several deliveries, or you want to hand over the work and leave, use the orchestrator.

| Request | Where |
|---|---|
| "Increase the space between the home page cards" | regular session |
| "The buy button disappears on mobile" | regular session |
| "Change the footer text and the link color" | regular session |
| "Redo the whole PDP: gallery, shipping and reviews" | orchestrator (three items) |
| "Migrate the project from Next 14 to 15 and update dependencies" | regular session with a plan, if it is one delivery; orchestrator, if it splits into independent fronts |
| "Integrate the ERP: orders, stock and invoices" | orchestrator |

#### Getting started

- **Orchestrate:** in a session on the project folder, say *"you are the orchestrator"* or *"orchestrate this"*. It marks the role (`questions role orchestrator`), sets the title `🎛 orchestrator — <project>` and shows what is alive.
- **Single-session work:** without an orchestrator, the skills work the same way. Ask *"plan it"*, *"execute the plan"*, *"open the PR"*, *"do the release"*.
- **Answering:** open questions appear in **Inari** (**Questions** tab, and the island). With an empty field, the button **accepts the recommendation**; with text, it **sends the answer**. The answer reaches the session that asked, with no sender, through the bar's watcher; if that session was archived or deleted, it reaches the project's orchestrator. Without Inari: `questions list` and `questions answer` in the terminal.

### The `questions` CLI

It is on the PATH of every session with the plugin enabled: in bash (macOS, Linux, Git Bash) through `bin/questions` and, on Windows, also in PowerShell and cmd through `bin/questions.cmd`. Ids carry the project's short code (`IZA-F7`, `IZA-Q12`); the CLI accepts them with or without it.

```bash
questions new --title T --case C --if-undecided S --recommendation R --item IZA-F7   # new question; prints IZA-Q12
questions answer IZA-Q12 "answer given in the chat"
questions list | questions updates | questions count
questions watch                                                                # the bar's watcher round (one per 25 s across sessions)
questions item new "title" | item stage F7 execution --done "…" --remaining "…" | item progress F7 --done "…" --remaining "…" | item show F7 | item list
questions item deliver F7 --outcome delivered --result "…" --measured "…" --not-measured "…" --next "…" --pr 12
# in a cloud session (claude.ai/code) --pr is required: the delivery goes into the PR body and the Mac's `questions watch` imports it within ~5 min
questions item area F7 --files "a.ts,src/b/" | --from-plan docs/plans/x.md   # the item's area (no option: show it)
questions cost [F7] [--json]   # measured cost per item, largest first; with an id, cost per model
questions role orchestrator --session-id ID | hand-off-role --session-id ID   # take | hand over the role
questions prefix [SIG] | archive   # archive: deletes answered questions and finished items older than 7 days (the bar's watcher, questions watch, does it once a day)
questions away [on | off | free [--json] | summary [--md] [--since ISO --until ISO] | delivered]   # away mode: state, on, off, free owners, summary, mark as delivered
```

### Skills

| Skill | What for |
|---|---|
| `orchestrator` | The role: split the request into items, open the owners, answer them, bring you only what is yours and suggest the release. When the context goes past ~150k tokens, it asks in a box whether it may clear itself and only clears when you say "clear". Cleared by you in the app, it comes back as orchestrator and is told to call its skill again: the session start recognizes the app session id recorded as the project's orchestrator. |
| `away` | `/away on` and `/away off`, only when you ask. `on` turns away mode on and, in the orchestrator, opens the owners of the queued items in the same turn; `off` turns it off and delivers the summary of the period. |
| `owner` | The role of an item's owner: plan, execute, check, PR, squash merge, record the delivery and archive itself. |
| `brainstorming` | Design before planning: two or three approaches with the recommended one, and the approved design at the top of the plan. |
| `interview` | A round-by-round interview until the plan has no blind spot (*"interview me"*, *"grill me"*). |
| `plan` | The plan in `docs/plans/YYYY-MM-DD-slug.md`: test-first tasks, risk per task and waves of up to 4. |
| `execute-plan` | Executes in waves, with one executor per task, a check per wave and progress recorded in the plan itself. |
| `parallel-agents` | Several subagents at once for problems that aren't connected. |
| `tdd` | A test that fails for the right reason, the minimum to pass, refactor on green. |
| `ui-tests` | Where each React test lives: component (Testing Library) or end to end (Playwright). |
| `lean-tests` | Tests that cost little and don't lie: write only what pays for itself, the PR runs what the diff reaches and the release runs the whole suite, in steps (whole suite, import graph, read log, time and parallelism), with templates to copy: `affected-tests.mjs` (import graph), the read log (`read-log.mjs`, the vitest setup, and the selector `affected-tests-from-log.mjs`) and `slowest.mjs`. Drawn from what Izanagi measured. |
| `debug` | Root cause before the fix, in four phases. |
| `click-audit` | Follows each click to the final state, to find the button that "does nothing". |
| `verify-before-done` | No "done" without the output of the command that proves it. |
| `review` / `receive-review` | Decides whether a reviewer is needed and runs the review; receives findings with rigor, without staged agreement. |
| `triage-issue` | GitHub issue triage checked against the code. Nothing is published without being asked. |
| `finish-branch` | Affected tests, update with `origin/develop`, push, PR and squash merge. |
| `release` | Full gate on the machine and fast-forward from `develop` to `main`, only with your ok. |
| `safe-migrations` | Postgres/Supabase migrations that don't lock the table or stop halfway. |
| `adr` / `spec` | Architecture decisions in `docs/adr/`; specs only in projects that already work with them. |
| `explore-project` | Get to know a new repository and propose its `CLAUDE.md`. |

### Agents

| Agent | Model | Role |
|---|---|---|
| `executor` | Sonnet | Carries out one task of a closed plan: code and tests, only the affected tests, a report with the real output. Doesn't commit. |
| `explorer` | Haiku | Quick search and reading: where is X, who calls Y. |
| `reviewer` | Opus | Reviews a risky change against the plan and returns Critical/Important/Minor with file:line. Doesn't edit. |
| `build-fixer` | Sonnet | Fixes a broken build, typecheck or lint with the smallest diff, without loosening rules. |

### Hooks

Most warn or ask first. These block: the wait loop with no deadline, the message carrying a secret to another session, the new session without the item code or without the chosen model, the new plan without the `plan` skill, the executor without `execute-plan`, the `fix` commit without `debug`, the box with a question that wasn't recorded and the end of turn with an unrecorded decision block (returned once).

| When | Hook | What it does |
|---|---|---|
| Session start | `session-start` | Injects the kit rules, the inherited role with one line telling the session to call the role's skill with the Skill tool (also after compacting or restarting, so the orchestrator doesn't lose its seals; the skill isn't pasted whole because the app cuts hook context over 10,000 characters), away mode (while on, a finishing owner stays free instead of archiving itself) and the unread answers given in Inari. In every session, shows the "In progress in this project" board (live items of other sessions and the area of each, up to 4,000 characters); a session with no item gets the line to create one and declare the area. In the orchestrator, lists the project queue (items with no owner) and the owners that are stopped or have a merged PR with no delivery, with the command to resume, close or discard; with a stale app status, only the queue. In a project with a test script whose `CLAUDE.md` doesn't declare the affected-tests command, reminds the session to follow the `lean-tests` diagnosis. |
| Session start | `background-priority` | On the Mac, lowers the priority of the Claude Code session (`renice 10`): the builds, tests and servers it opens inherit it, and the screen and keyboard go first with many sessions. It doesn't use `taskpolicy -b`, which pins to the efficiency cores and made the test 170× slower. `ICHIKAWA_NORMAL_PRIORITY=1` turns it off. |
| Prompt submit | `away-on-return` | In the orchestrator session, with a pending away summary (mode turned off up to 7 days ago, without the project's delivered mark), reminds it to deliver the summary, archive the free owners and mark it as delivered (`questions away delivered`). |
| Prompt submit | `owner-updates` | In the orchestrator session, adds to each of your messages what the owners delivered or asked since your previous one (one line each, up to 10). The owners stay detached and send no turn-end note; you get the same news in Inari, so the orchestrator keeps the context without spending a turn per note. The first message only sets the mark `roles/<session>.seen`. |
| Prompt submit | `orchestrator-clear-on-message` | With a clear pending, only your message asking for it ("clear", "you can clear", "/clear") makes the orchestrator clear itself at the end of the turn. |
| Prompt submit | `skill-on-request` | A request that looks like a bug gets a reminder of `orchestration:debug`; a request for something new or vague, of `orchestration:brainstorming`. Only reminds. |
| Before editing, running Bash or launching an agent | `skill-before-step` | Refuses the step without the skill having been called in the session: a new plan in `docs/plans/` without `plan` (and, with no `## Design` section, without `brainstorming` and without the line `Design: skipped — <reason>`), `orchestration:executor` without `execute-plan` and a `git commit` of type `fix` without `debug` (or `receive-review`). Measured on 2026-12-01: only 6 of 314 plans and 11 of 172 executors went through the skill. |
| Before editing | `orchestrator-no-edit` | The orchestrator doesn't write product code: asks first. |
| Before editing | `protected-config` | Touching lint, formatter or type configuration asks first (the right thing is to fix the code). |
| Before editing or running Bash | `secret-in-file` | Asks before writing a real secret to a file and before `git add .env`. Names the pattern, never the value. |
| Before running Bash | `no-no-verify` | `--no-verify` and the like ask first. |
| Before running Bash | `loop-without-deadline` | Refuses the wait loop with no deadline (`until`/`while … sleep` with no outer `timeout` or counter), which stays alive after the condition fails and keeps the app from archiving the session; the message brings the command with a deadline. |
| Before sending a message to another session | `secret-leaves` | Refuses a message carrying a secret to another session. |
| Before opening a session | `session-with-code` | Refuses a session whose title doesn't start with the item code (`IZA-F7 · `). |
| Before opening a session | `owner-model` | Refuses a `start_session` with a brief lacking explicit `model` and `effort` (without them the owner inherits Opus high from the global settings) or lacking the `Model:` line in the brief. The table is in the `orchestrator` skill: Opus high on risky items, Opus medium on ordinary ones, Sonnet medium on mechanical ones, Haiku on a read-only round. |
| Before the next-step box | `question-in-box` | Any box with a question (blocking or not) only goes through with the question recorded (`questions new`, which shows it in Inari). |
| Before reading | `large-read` | Refuses a `Read` of text over 60,000 bytes (~15k tokens) without `limit` or `offset`; the message says the size and asks for the slice. Images, PDFs and notebooks pass. |
| Before launching an agent | `subagent-model` | Refuses a generic subagent without `model`: without it, it inherits Opus from settings. |
| After editing | `others-area` | Warns (without refusing) when the edited file is in the area of another live item of the project (`questions item area`), once per file. |
| After editing | `console-log-warning`, `format-edited` | Warns about `console.log` in product code; formats only the edited file, if the project declares Biome or Prettier (`ICHIKAWA_FORMAT=0` turns it off). |
| End of turn | `turn-cost` | Adds up the transcript cost since the last mark and records it on the session's live item (`questions cost`). No output. |
| End of turn | `question-on-panel`, `owner-self-archive`, `orchestrator-clear` | Demands a record for a decision block (`**D…`, `**IZA-Q…`); returns the turn to the owner that recorded the delivery (`questions item deliver`) and is still open, asking for `archive_session` (up to three turns, never in away mode); asks whether it may clear when the orchestrator's context passes the limit. |

---

<a id="stack"></a>
## `stack`: the stack standards and reviewers

**What it does.** Reference material for the company stack (React/TypeScript, Next.js, Node, Supabase/Postgres and Google Cloud) in short skills, plus agents that review the diff in a separate context and the **Context7** MCP to read current documentation instead of relying on memory. No gate and no minimum coverage.

### Skills

| Skill | What for |
|---|---|
| `stack:react` | React 19: hooks, state, effects, forms with actions, server/client boundary, Suspense |
| `stack:typescript` | Strict TS: `unknown`, discriminated unions, schema at the edge, typed errors, async |
| `stack:nextjs` | Next 15/16 with App Router: cache, Server Actions, `proxy.ts`, hydration, metadata |
| `stack:vite` | `vite.config`, environment variables, proxy, chunks, SPA deploy |
| `stack:tailwind` | Tailwind v4 with tokens and shadcn/ui, dark mode, CVA, migration from v3 |
| `stack:animation` | `motion/react` and CSS: springs, `prefers-reduced-motion`, AnimatePresence, SSR without flash |
| `stack:api` | Next/Node routes: status, Zod, error envelope, pagination, N+1, transaction, retry |
| `stack:postgres` | Indexes, fast and safe RLS, types, UPSERT, cursor pagination, slow queries |
| `stack:deploy` | GitHub Actions, multi-stage Dockerfile, compose with Postgres, Cloud Run, rollback |
| `stack:google-cloud` | Service accounts, ADC/WIF without JSON keys, Secret Manager, Scheduler, Pub/Sub, cost |
| `stack:security` | Checklist while writing: secrets, input, XSS/CSRF, session, RLS, payment, OWASP 2025 |
| `stack:performance` | Measure before optimizing: Web Vitals, p95, bundle; bad metric → likely cause |
| `stack:technical-seo` | Indexing, canonical, sitemap, product JSON-LD (Next, FastStore, Wake) |
| `stack:dead-code` | Find and delete unused code (knip, depcheck), in steps with tests |
| `stack:current-docs` | Look up current docs through Context7, falling back to the web |

### Agents

| Agent | Model | Call it when |
|---|---|---|
| `stack:react-ts-reviewer` | Sonnet | A component, hook or TS module changed |
| `stack:db-reviewer` | Opus | Migration, RLS policy, SQL function or new query |
| `stack:security` | Opus | You touched auth, upload, payment, webhook, or before a sensitive release |
| `stack:performance` | Sonnet | Something is slow or Lighthouse complained |
| `stack:seo` | Sonnet | Audit the storefront (PLP/PDP), meta tags and JSON-LD |
| `stack:docs` | Haiku | "How do you use X in the current version?" |

The reviewers only read and return Critical/Important/Minor findings; `stack:performance` proposes changes and edits only when asked.

### When to use it and when not to

- ✅ When writing or reviewing code in these technologies, and whenever the answer depends on the current version of a library.
- ⛔ It is not a CI gate or a linter: it is reference. Migrations belong to `orchestration:safe-migrations`; Supabase specifics, to the `supabase@claude-plugins-official` plugin.
- Context7 needs Node ≥ 20.18.1 and internet access. The Context7 API key is optional and never goes in `.mcp.json`.

Details and sources: [`plugins/stack/README.md`](plugins/stack/README.md).

---

<a id="prompt-bar"></a>
## `prompt-bar`: the bar above the prompt

**What it does.** A strip above the Claude Code prompt (desktop app and terminal) with the theme's sky:

- **⧗ Cache:** how much is left of the 1 h cache since the last response. It turns amber at 20 min and becomes a red tag at 10.
- **☀ / ☾ Theme:** switches between day and night and writes `~/.claude/ichikawa/theme.json`; a choice made in another session shows up within 2 s.
- **◐ Turn sky off / ◑ Turn sky on:** turns the app's sky theme off and on (`app-theme.json`); the label shows the action.
- **✺ Effects: some / full / minimal:** cycles how much the sky moves (`effects.json`).
- **◌ Go away / ↩ I'm back:** turns away mode on (`away.json`). While on, sessions ask through Inari and carry on with whatever doesn't depend on you; a finishing owner doesn't archive itself, it stays free, and the orchestrator reuses it for the next item. When turned off, the bar keeps the period, and on your return the orchestrator brings the summary of what happened and archives the free owners.
- **Other plugins' buttons and watchers:** it reads the `bar.json` of each enabled plugin, shows its buttons (with a counter badge, if declared) and runs its watchers. `orchestration` declares only a watcher, `answers` (`questions watch`, every 30 s, one round per 25 s across all sessions), which delivers the answers given in Inari to the sessions that asked and, once a day, deletes answered questions and finished items older than 7 days (with their cost, old briefs and requests), without spending tokens; ids never repeat after a deletion.
- **Behind the scenes:** every 60 s it writes the status of the app sessions (`app-sessions.json`) and, every 5 s, carries out what the kit asked in `requests/` (answer a session, open a session). None of this enters the model's context.

Any plugin gets a button with a `bar.json` at its root: `id`, `label`, `command` (argv, no shell), `order`; optionally `icon`, `counter` and `url` (local page, opened in the app's browser). It can also declare `watchers`: `{ id, command }` commands the bar runs every 30 s with a 20 s deadline, output ignored. Full contract in [`docs/contracts.md`](docs/contracts.md#bar-buttons-and-watchers-barjson).

- **Renamed from `barra`:** uninstall `barra@ichikawa-plugins` and install `prompt-bar@ichikawa-plugins`. It reads and writes only the English names (`bar.json`, `away.json`, `theme.json`, `requests/`…); a plugin that still ships `barra.json` gets no button.

**When not to use it:** if you don't want movement, choose **minimal** on the **✺ Effects** button (or use `PROMPT_BAR_NO_ANIMATION=1`, or macOS "Reduce motion"), or turn the sky off with **◐ Turn sky off**.

---

<a id="design-wicomm"></a>
## `design-wicomm`: Wicomm's internal design system

> **Internal use.** This plugin carries the Wicomm brand, which is not licensed. It is enabled only in the `.claude/settings.json` of Wicomm-internal projects, never on the account or in a client app.

```json
{ "enabledPlugins": { "design-wicomm@ichikawa-plugins": true } }
```

**What it does.** Keeps internal React apps looking the same: the **base** says how a screen looks and what goes where, the **designer** designs before the code, the **critic** scores it afterwards, and scripts measure how far an app strays from the standard.

### The base everything follows

| Document | What it defines |
|---|---|
| [`DESIGN.md`](plugins/design-wicomm/base/DESIGN.md) | **How it looks:** brand, color (the hue answers *"what does this ask of you?"*), typography, density, layout and rhythm, motion. |
| [`ANATOMY.md`](plugins/design-wicomm/base/ANATOMY.md) | **What goes where:** six principles (one screen, one task; the canvas is sacred; data without an action is noise; a token or it doesn't exist…), the **shell** (sidebar, page top, content), the **five screen archetypes** (List, Desk, Editor, Entry, Form), where each message lives, the kit component for each function, weight and hierarchy, the seven states of each region and what moves. |
| [`CONVENTIONS.md`](plugins/design-wicomm/base/CONVENTIONS.md) | **How the code holds up both:** no loose values, view state in the URL, forms, interface copy, how a guard is written and the process for a screen (*whoever designs doesn't judge*, *the score is the gate*). |

Each rule has a code (`PRIN-01`, `ARQ-01`, `COR-12`, `CONV-19`) and the format **Rule · Why · Check**. The project picks the **density**: `instrumento` (instrument) for people who operate all day, `site` for occasional use.

### Commands

| Command | When |
|---|---|
| `/design-wicomm:new [front folder]` | **New app.** Short interview (becomes `design/PRODUCT.md` and the density), stamps the base into `design/`, writes `design/design-system.json`, enables the plugin and the `@wicomm` registry, and takes the **first screen through the designer and the critic**. |
| `/design-wicomm:audit [root] [front folder]` | **Existing app.** Measures, read only, the drift (literal colors, arbitrary values, fonts, radii, icons, animation), classifies each route into an archetype, maps the components to the registry ones and scores each screen. |
| `/design-wicomm:standardize [audit]` | Turns the audit into a plan of slices, each a PR that doesn't change logic: entering the system, Tailwind v4, tokens with a bridge, primitives, shell, screen by screen by archetype, removing the bridge. |
| `/design-wicomm:status` | System version in the project, drift from the base and the components, and the average of the latest critiques. |
| `/design-wicomm:update` | Moves the project to the current version: three-way merge of the base, tokens and installed components. |
| `/design-wicomm:ai-bar [app id]` | Installs the Wicomm AI bar from the registry in a Wicomm Station app. |

### The process for a new screen (and the review)

1. **Designer** (`designer` agent, Opus): before the code, does the screen's architecture review (the task, the inventory with the decision each piece of data drives, the archetype, the hierarchy, where each message lives, the kit components, the states) and saves it in `docs/design/revisoes`. It specifies; it doesn't implement.
2. **Code** with the registry components: the `kit-component` skill finds the component by function and installs it with `npx shadcn add @wicomm/<component>`. A component that doesn't exist becomes a proposal to the registry, not a workaround on the screen.
3. **Critic** (`ui-critic` agent, Opus, in a separate context): judges on six axes (hierarchy, density, consistency, visual noise, clarity of the primary action, adherence to DESIGN and ANATOMY), plus *site feel* at site density. Returns at most 5 problems, each with where and the fix. **The score is the gate:** from 24/30 (28/35 for site) up and with no high caveat, the screen is cleared. Mandatory on a new screen and optional when adjusting an existing one.

Other skills: `accessibility` (AA, contrast measured in both themes, keyboard, screen reader), `ui-copy` (button, error, empty, confirmation), `apply-theme` (colors, Archivo font, logo and `@wicomm` prefix) and the `pattern-auditor` agent. The hooks only warn: `design-reminder` recalls the process when the request mentions a screen, and `loose-value` points out `#hex`, `text-[15px]`, `duration-200` and icons outside `lucide-react`.

### When to use it and when not to

- ✅ **Wicomm-internal** React app, dashboard or system, new or existing.
- ⛔ Client app or anything outside the company: the brand is not licensed.
- ⛔ FastStore or Wake store: not the target of `new-project`.

Configuration and tests: [`plugins/design-wicomm/README.md`](plugins/design-wicomm/README.md).

---

<a id="security"></a>
## `security`: security review and repository scan

Runs on the developer's machine, in any repository (GitHub, Bitbucket, Wake's git), without CI, without commenting on the client's repository and without ever running the client's code.

| Command | What it reads | When |
|---|---|---|
| `/security:review [level] [base]` | your branch's diff | before the PR; also on its own before `git push` and `gh pr create` |
| `/security:scan [level] [scope]` | the whole repository, or what changed (`--since last\|<date>\|<sha>`, `--commits N`) | joining a project, before an important deploy, from time to time |
| `/security:scan-store <url>` | the published store: the HTML and JS sent to the browser, plus a read-only GET/OPTIONS check of every API it cites | after a deploy, when taking over a store |

- **Levels:**
  - `light`: rules plus a Sonnet read of what they flag;
  - `medium`, the default: Sonnet per batch, and Opus confirms;
  - `deep`: Opus throughout, plus a context map and a variant hunt.
- **Before any model:**
  - gitleaks, plus TruffleHog to tell whether a key still works;
  - the house rules in Semgrep;
  - an attack-surface map: public route × session check;
  - osv-scanner for dependencies.

  The first run offers to install these tools.
- **The report** goes to the chat and to `.security/` inside the repository. It has tables of findings by severity (🔴🟠🟡⚪), attack surface, secrets and dependencies, and it never prints a secret's value.
- **Renamed from `seguranca`:** uninstall `seguranca@ichikawa-plugins` and install `security@ichikawa-plugins`; a pre-push from the old name is replaced by `/security:enable-in-repo`.

**Full guide: [`plugins/security/README.md`](plugins/security/README.md)**. It covers install, each level, the scopes, the hooks, how to read the report, the house rules and what the plugin does not catch.

---

## Install and update

```bash
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install orchestration@ichikawa-plugins
claude plugin install stack@ichikawa-plugins
claude plugin install prompt-bar@ichikawa-plugins
claude plugin install security@ichikawa-plugins    # the first run offers to install gitleaks, trufflehog, semgrep, osv-scanner
```

`design-wicomm` doesn't go on the account: it is enabled in the internal project's `.claude/settings.json` (see [above](#design-wicomm)).

**The kit's branches.** `develop` is the trunk, where PRs land by squash. `main` is what machines install. In this repository the release goes out right after each merged PR. There is no `version` in `plugin.json`: the version is the commit.

**Updating** after a release:

```bash
claude plugin marketplace update ichikawa-plugins
claude plugin update orchestration@ichikawa-plugins   # and each plugin that changed
```

A session that was already open only picks up the new version when restarted.

**The `contas` plugin is gone.** The questions and sessions panel and the app accounts now live only in Inari. If you had it installed, first open Inari and check that switching accounts works there, then remove it: `claude plugin uninstall contas@ichikawa-plugins`.

---

## Upgrading from the Portuguese names

Every plugin now has English names: skills, agents, commands, hooks, files, the `questions` CLI and the state in `~/.claude/ichikawa`. The full old → new map is in [`docs/glossary.md`](docs/glossary.md).

| Plugin | What to do |
|---|---|
| `orquestracao` → `orchestration` | `claude plugin uninstall orquestracao@ichikawa-plugins`, then `claude plugin install orchestration@ichikawa-plugins`. Skills are `orchestration:<english-name>` (`orchestration:plan`, `orchestration:debug`…), the CLI is `questions` (`questions list`, `questions new`, `questions answer`…) and plans go to `docs/plans/` in your projects. |
| `seguranca` → `security` | Uninstall `seguranca@ichikawa-plugins`, install `security@ichikawa-plugins`. Commands are `/security:review`, `/security:scan`, `/security:scan-store`; reports go to `.security/`. Run `/security:enable-in-repo` again to replace an old pre-push hook. |
| `barra` → `prompt-bar` | Uninstall `barra@ichikawa-plugins`, install `prompt-bar@ichikawa-plugins`. A plugin manifest is now `bar.json` (`barra.json` is ignored). |
| `stack` | Same plugin name; update it. Skills and agents are renamed (`stack:seguranca` → `stack:security`, `stack:desempenho` → `stack:performance`, `stack:revisor-banco` → `stack:db-reviewer`…). |
| `design-wicomm` | Same plugin name; update it. Skills, agents and commands are renamed (`/design-wicomm:novo` → `/design-wicomm:new`, `auditar` → `audit`…). A project's `ANATOMIA.md`/`CONVENCOES.md` are still read as a fallback for `ANATOMY.md`/`CONVENTIONS.md`. |

**Old state is not migrated.** The state files in `~/.claude/ichikawa` changed to version 2 with English names and keys ([`docs/contracts.md`](docs/contracts.md)). Questions, items, prefixes, the orchestrator record, away mode, theme and effects saved under the old names are no longer read: answer or finish what is open before upgrading, and set the prefix again with `questions prefix` if you had a custom one. Question numbers start again at `Q1`, so also empty Inari's box (`entrada/` and `saida/`) when upgrading, or an old answer could be read as the answer to a new question.

---

## Using it on Windows

The kit is written and tested on macOS, and the same code runs on Windows 10/11. Nothing changes on macOS: each Windows fix is either the same code for both systems (`node` instead of `mv`/`sh`, paths normalized to `/`) or a branch taken only on Windows.

- **Node.js and Git for Windows on PATH** (`node --version`, `git --version`). The hooks, the `questions` CLI and the `prompt-bar` helpers run through `node`; no `sh`, `mv` or `rm` is needed.
- **Line endings.** `.gitattributes` keeps every text file in LF even with `core.autocrlf=true` (Git for Windows' default): the `design-wicomm` scripts read frontmatter with `\n` and `bin/questions` is bash. A clone made before this file existed is still CRLF; with no pending changes, `git rm --cached -r -q . && git reset --hard` checks it out again in LF. The copy Claude Code installs from the marketplace follows the file on its own.
- **`questions` in PowerShell and cmd** comes from `bin/questions.cmd`; Git Bash uses `bin/questions`, as on macOS.
- **The PowerShell tool.** On Windows, Claude Code's main shell tool is `PowerShell`. The `orchestration` hooks that read commands (`no-no-verify`, `secret-in-file`, `skill-before-step`) and the `security` review on `git push` listen to it too. `loop-without-deadline` still reads only Bash loops.
- **`security` tools:** `winget install --id Gitleaks.Gitleaks -e`, `winget install --id Google.OSVScanner -e`, `pip install semgrep` (or `uv tool install semgrep`). TruffleHog is not on winget: download the Windows release and put `trufflehog.exe` on PATH. The review the hook runs uses the `claude` CLI on PATH, which has its own login, separate from the desktop app's.
- **`prompt-bar`:** the app's process has no `HOME` on Windows, so the state folder comes from `USERPROFILE` (`C:\Users\<you>\.claude\ichikawa`). A button with `url` opens the system browser through `explorer.exe` when the app's browser pane isn't there. "Reduce motion" is read only on macOS; on Windows use `PROMPT_BAR_NO_ANIMATION=1`.
- **Running the gate:** use Git Bash. Windows PowerShell 5.1 turns a native program's stderr into errors and can report a failure that didn't happen.

---

## Recommended third-party plugins

They are not copied here; install them from their original marketplace.

```bash
# claude-plugins-official (already configured)
claude plugin install supabase@claude-plugins-official
claude plugin install frontend-design@claude-plugins-official
claude plugin install skill-creator@claude-plugins-official
claude plugin install claude-security@claude-plugins-official
claude plugin install hookify@claude-plugins-official

# Security auditing (Trail of Bits, CC BY-SA 4.0: that is why they stay out of the kit and come in as a dependency)
claude plugin marketplace add trailofbits/skills
for p in audit-context-building differential-review fp-check sharp-edges static-analysis supply-chain-risk-auditor variant-analysis; do
  claude plugin install "$p@trailofbits"
done
```

---

## Developing the kit

- Branch from `origin/develop`, PR to `develop` by squash.
- The full gate (there is no CI in this repository):

```bash
node --test plugins/orchestration/tests/*.test.mjs
node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs
node --test plugins/security/scripts/tests/*.test.mjs
claude plugin test plugins/prompt-bar
```

- Validate a plugin: `claude plugin validate plugins/<name>`.
- On Windows, run the gate from Git Bash (see [Using it on Windows](#using-it-on-windows)).
- Release: with the gate green, `git push origin <develop sha>:refs/heads/main` (skill `orchestration:release`).
- Changing a contract between plugins ([`docs/contracts.md`](docs/contracts.md)) means changing every side in the same PR.

## Support the project

If this project helps you, you can support the work:

- **GitHub Sponsors:** [github.com/sponsors/ichikawacraice](https://github.com/sponsors/ichikawacraice) (card, from any country; one-time or monthly).
- **Pix (Brazil):** random key `958e7deb-7a3b-4ebe-a67d-814492f398b7`.

  <img src="docs/images/pix-qr.png" alt="Pix QR code for the key 958e7deb-7a3b-4ebe-a67d-814492f398b7, open amount" width="180">

  Pix copy and paste: `00020126580014br.gov.bcb.pix0136958e7deb-7a3b-4ebe-a67d-814492f398b75204000053039865802BR5905INARI6009SAO PAULO62070503***6304B6AD`

Any amount helps. Thank you! 🧡

## License

MIT ([LICENSE](LICENSE)). Third-party material is listed in [`docs/third-party.md`](docs/third-party.md) and in [`plugins/design-wicomm/THIRD-PARTY.md`](plugins/design-wicomm/THIRD-PARTY.md). The Wicomm brand is not licensed.
