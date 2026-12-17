# ichikawa-plugins

[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/ichikawacraice) [![Pix](https://img.shields.io/badge/Pix-QR%20code-32bcad?logo=pix&logoColor=white)](#support-the-project)

**A team of Claude Code sessions working for you, with a proper engineering process and a question queue where all you do is decide.**

Works best with **[Inari](https://github.com/ichikawacraice/inari)**: a macOS app that shows Claude Code (and Codex) alerts, questions and permission requests in an island at the top of the screen. Inari is also where the kit's questions are answered (the **Perguntas** tab), where the sessions panel lives and where the app accounts are managed. Without it, the kit still records every question (`perguntas listar`) and you can answer in the chat.

You ask once. The **orchestrator** splits the request into items and opens an **owner session** for each one. Each owner plans, executes in waves with up to 4 executors at the same time, checks against the real test output, opens the PR and merges it. A reviewer only steps in where there is risk. Whatever needs you becomes a complete question in **Inari**: the case, what happens if you don't decide, and the recommendation. You answer with one click. At the end, the release takes `develop` to `main`.

It also ships the stack standards (React, TypeScript, Next, Postgres, Google Cloud), and a bar above the prompt with the cache clock and the kit's buttons.

> The skills and messages of the kit are written in Brazilian Portuguese. UI labels and phrases quoted below appear as they are on screen, with the English meaning next to them.

---

## Contents

- [How the kit works](#how-the-kit-works)
- [The plugins](#the-plugins)
- [`orquestracao`: the orchestrator and the owners](#orquestracao)
- [`stack`: the stack standards and reviewers](#stack)
- [`barra`: the bar above the prompt](#barra)
- [`design-wicomm`: Wicomm's internal design system](#design-wicomm)
- [`seguranca`: security review and repository scan](#seguranca)
- [Install and update](#install-and-update)
- [Using it on Windows](#using-it-on-windows)
- [Recommended third-party plugins](#recommended-third-party-plugins)
- [Developing the kit](#developing-the-kit)
- [Support the project](#support-the-project)

---

## How the kit works

```
 you ──request──▶ ORCHESTRATOR ──opens one session per item──▶ OWNER IZA-F7   OWNER IZA-F8   …
                     ▲     │                                     │
                     │     └── relays what is yours to decide    ├─ plans      docs/planos/AAAA-MM-DD-slug.md
                     │                                           ├─ executes   in waves, up to 4 executors together
   INARI     ◀── question (case · if you don't · recommendation) ├─ checks     affected tests + typecheck, real output
  (Perguntas tab)                                                ├─ reviews    reviewer only on risky items
     │                                                           ├─ PR to develop, squash merge
     └── you answer in one click; the answer reaches the owner   └─ records the delivery and archives itself
                                                                          │
                                         develop ──release (full gate, your ok)──▶ main
```

This flow is for work that splits into several deliveries. A layout tweak, a one-off bug or a single delivery belong in a regular session: see [Orchestrator or regular session?](#when-to-use).

1. **You ask.** The session with the orchestrator role (`orquestracao:orquestradora`) understands the request. When there is a product decision, it designs it with you first (`orquestracao:brainstorming`). Then it splits the request into independent items: an item is a delivery that makes sense on its own in a PR.
2. **One owner per item.** For each item, the orchestrator registers it (`perguntas item nova` prints `IZA-F7`), puts the main folder on `origin/develop` and opens a new session, in its own worktree, with the item's model and effort (Opus high for risky, Opus medium for ordinary, Sonnet medium for mechanical) and a short brief (the detail goes in `~/.claude/ichikawa/briefs/`). The orchestrator does not write to the repository: a hook asks before it edits a file outside `~/.claude`.
3. **The owner plans** (`orquestracao:planejar`): files, interfaces and small test-first tasks, each marked `Risco: sim/não` (risk: yes/no), and the **waves**, that is, the tasks that can run together.
4. **Executes in waves** (`orquestracao:executar-plano`). Each wave goes out at once: up to 4 executors (`orquestracao:executor`, on Sonnet), one per task, in the same folder. Two tasks in the same wave never share a file. The owner (on Opus) checks the whole wave, runs the affected tests and the typecheck, and commits task by task.
5. **Checks and reviews.** Nothing is "done" without the command output (`orquestracao:verificar-antes-de-concluir`). The reviewer (`orquestracao:revisor`, Opus, in a separate context) only steps in on risky items: authentication, permission or secrets; money; migrations or data that can't be recovered; diffs over ~400 lines. The rest goes through the self-review of the `orquestracao:revisar` skill.
6. **PR and merge.** The owner opens the PR to `develop` (`orquestracao:entregar-branch`) and squash merges when CI passes. There is no queue: each owner takes care of its own PR. Then it records the delivery (result, what was measured, what wasn't, next steps) and archives itself.
7. **Questions go to Inari.** What is yours to decide (irreversible, destructive, production, spending, anything published outside) becomes `perguntas nova`, with the case, what happens if nobody decides and the recommendation. A low-risk decision is assumed by the session, which marks it *assumida, a confirmar* (assumed, to be confirmed) and moves on. Two hooks make sure no question stays only in the chat. With the Inari app installed, the question shows up on its island and in its **Perguntas** tab, and the answer given there comes back to the session that asked (the bar delivers it within ~30 s).
8. **Release.** The orchestrator suggests the moment. With your yes, `orquestracao:release` runs the full gate and fast-forwards `main` to `develop`. The push to `main` triggers the deploy.

---

## The plugins

The plugins don't import code from one another. They only meet through files in `~/.claude/ichikawa/` and through commands, described in [`docs/contratos.md`](docs/contratos.md). Each works on its own; together, the bar also runs the `orquestracao` watcher that delivers the answers given in Inari.

| Plugin | In one sentence | Where to enable |
|---|---|---|
| [`orquestracao`](#orquestracao) | Orchestrator, owners, questions and deliveries recorded for Inari, and the process: plan, TDD, debug, review, release | account (every project) |
| [`stack`](#stack) | Reference skills and reviewer agents for React/TS, Next, Vite, Tailwind, API, Postgres, deploy, Google Cloud, security, performance and SEO, with Context7 | account |
| [`barra`](#barra) | The bar above the prompt: 1 h cache, theme, away mode and the other plugins' buttons | account |
| [`design-wicomm`](#design-wicomm) | Design system for **Wicomm-internal** React apps: base, theme, designer, critic and audit | only in the internal project |
| [`seguranca`](#seguranca) | `/seguranca:revisar`, `/seguranca:varrer` and `/seguranca:varrer-loja`: security review of your PR's diff, the whole repository or the published store, without CI | account |

---

<a id="orquestracao"></a>
## `orquestracao`: the orchestrator and the owners

**What it does.** Turns one session into the orchestrator and each item into an owner session, keeps questions and deliveries outside the conversations (in `perguntas`, shown in Inari) and brings the whole engineering process in short skills, written in Brazilian Portuguese.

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
- the idea is still **being designed**, with no closed request. Talk it through in a regular session (`orquestracao:brainstorming`) and only take it to the orchestrator when you can say what "done" is;
- it is **a single delivery**, even a big one. In a regular session, ask *"planeja"* (plan it) and then *"executa o plano"* (execute the plan): the process is the same (plan, executors in waves, review, PR), without the layer on top.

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

- **Orchestrate:** in a session on the project folder, say *"você é a orquestradora"* (you are the orchestrator) or *"orquestra isso"* (orchestrate this). It marks the role (`perguntas papel orquestradora`), sets the title `🎛 orquestradora — <project>` and shows what is alive.
- **Single-session work:** without an orchestrator, the skills work the same way. Ask *"planeja"* (plan), *"executa o plano"* (execute the plan), *"abre o PR"* (open the PR), *"faz o release"* (do the release).
- **Answering:** open questions appear in **Inari** (**Perguntas** tab, and the island). With an empty field, the button **accepts the recommendation**; with text, it **sends the answer**. The answer reaches the session that asked, with no sender, through the bar's watcher; if that session was archived or deleted, it reaches the project's orchestrator. Without Inari: `perguntas listar` and `perguntas responder` in the terminal.

### The `perguntas` CLI

It is on the PATH of every session with the plugin enabled: in bash (macOS, Linux, Git Bash) through `bin/perguntas` and, on Windows, also in PowerShell and cmd through `bin/perguntas.cmd`. Ids carry the project's short code (`IZA-F7`, `IZA-Q12`); the CLI accepts them with or without it. Commands and flags are in Portuguese.

```bash
perguntas nova --titulo T --caso C --se-nao S --recomendacao R --item IZA-F7   # new question; prints IZA-Q12
perguntas responder IZA-Q12 "answer given in the chat"
perguntas listar | perguntas novidades | perguntas contar                      # list | news | count
perguntas vigiar                                                               # the bar's watcher round (one per 25 s across sessions)
perguntas item nova "title" | item etapa F7 execucao --feito "…" --falta "…" | item andamento F7 --feito "…" --falta "…" | item ver F7 | item listar
perguntas item entregar F7 --desfecho entregue --resultado "…" --medido "…" --nao-medido "…" --proximo "…" --pr 12
# in a cloud session (claude.ai/code) --pr is required: the delivery goes into the PR body and the Mac's `perguntas vigiar` imports it within ~5 min
perguntas item area F7 --arquivos "a.ts,src/b/" | --do-plano docs/planos/x.md   # the item's area (no option: show it)
perguntas custo [F7] [--json]   # measured cost per item, largest first; with an id, cost per model
perguntas papel orquestradora --sessao-id ID | passar-papel --sessao-id ID      # take | hand over the role
perguntas sigla [SIG] | arquivar   # arquivar: deletes answered questions and finished items older than 7 days (the bar's watcher, perguntas vigiar, does it once a day)
perguntas ausente [on | off | livres [--json] | resumo [--md] [--desde ISO --ate ISO] | entregue]   # away mode: state and pending summary, on, off, free owners, summary, mark as delivered
```

### Skills

| Skill | What for |
|---|---|
| `orquestradora` | The role: split the request into items, open the owners, answer them, bring you only what is yours and suggest the release. When the context goes past ~150k tokens, it asks in a box whether it may clear itself and only clears when you say "limpa" (clear). Cleared by you in the app, it comes back as orchestrator and is told to call its skill again: the session start recognizes the app session id recorded as the project's orchestrator. |
| `ausente` | `/ausente on` and `/ausente off`, only when you ask. `on` turns away mode on and, in the orchestrator, opens the owners of the queued items in the same turn; `off` turns it off and delivers the summary of the period. |
| `dona` | The role of an item's owner: plan, execute, check, PR, squash merge, record the delivery and archive itself. |
| `brainstorming` | Design before planning: two or three approaches with the recommended one, and the approved design at the top of the plan. |
| `entrevistar` | A round-by-round interview until the plan has no blind spot (*"me entrevista"*, interview me; *"grill me"*). |
| `planejar` | The plan in `docs/planos/AAAA-MM-DD-slug.md`: test-first tasks, risk per task and waves of up to 4. |
| `executar-plano` | Executes in waves, with one executor per task, a check per wave and progress recorded in the plan itself. |
| `paralelizar-agentes` | Several subagents at once for problems that aren't connected. |
| `tdd` | A test that fails for the right reason, the minimum to pass, refactor on green. |
| `testes-de-tela` | Where each React test lives: component (Testing Library) or end to end (Playwright). |
| `testes-enxutos` | Tests that cost little and don't lie: write only what pays for itself, the PR runs what the diff reaches and the release runs the whole suite, in steps (whole suite, import graph, read log, time and parallelism), with templates to copy: `testes-afetados.mjs` (import graph), the read log (`registro-de-leituras.mjs`, the vitest setup, and the selector `testes-afetados-pelo-registro.mjs`) and `os-lentos.mjs`. Drawn from what Izanagi measured. |
| `depurar` | Root cause before the fix, in four phases. |
| `auditoria-de-clique` | Follows each click to the final state, to find the button that "does nothing". |
| `verificar-antes-de-concluir` | No "done" without the output of the command that proves it. |
| `revisar` / `receber-revisao` | Decides whether a reviewer is needed and runs the review; receives findings with rigor, without staged agreement. |
| `revisar-chamado` | GitHub issue triage checked against the code. Nothing is published without being asked. |
| `entregar-branch` | Affected tests, update with `origin/develop`, push, PR and squash merge. |
| `release` | Full gate on the machine and fast-forward from `develop` to `main`, only with your ok. |
| `migrations-seguras` | Postgres/Supabase migrations that don't lock the table or stop halfway. |
| `adr` / `spec` | Architecture decisions in `docs/adr/`; specs only in projects that already work with them. |
| `conhecer-projeto` | Get to know a new repository and propose its `CLAUDE.md`. |

### Agents

| Agent | Model | Role |
|---|---|---|
| `executor` | Sonnet | Carries out one task of a closed plan: code and tests, only the affected tests, a report with the real output. Doesn't commit. |
| `explorador` | Haiku | Quick search and reading: where is X, who calls Y. |
| `revisor` | Opus | Reviews a risky change against the plan and returns Critical/Important/Minor with file:line. Doesn't edit. |
| `conserta-build` | Sonnet | Fixes a broken build, typecheck or lint with the smallest diff, without loosening rules. |

### Hooks

Most warn or ask first. These block: the wait loop with no deadline, the message carrying a secret to another session, the new session without the item code or without the chosen model, the new plan without the `planejar` skill, the executor without `executar-plano`, the `fix` commit without `depurar`, the box with a question that wasn't recorded and the end of turn with an unrecorded decision block (returned once).

| When | Hook | What it does |
|---|---|---|
| Session start | `inicio` | Injects the kit rules, the inherited role with one line telling the session to call the role's skill with the Skill tool (also after compacting or restarting, so the orchestrator doesn't lose its seals; the skill isn't pasted whole because the app cuts hook context over 10,000 characters), away mode (while on, a finishing owner stays free instead of archiving itself) and the unread answers given in Inari. In every session, shows the "Em andamento neste projeto" (In progress in this project) board (live items of other sessions and the area of each, up to 4,000 characters); a session with no item gets the line to create one and declare the area. In the orchestrator, lists the project queue (items with no owner) and the owners that are stopped or have a merged PR with no delivery, with the command to resume, close or discard; with a stale app status, only the queue. In a project with a test script whose `CLAUDE.md` doesn't declare the affected-tests command, reminds the session to follow the `testes-enxutos` diagnosis. |
| Session start | `prioridade-de-fundo` | On the Mac, lowers the priority of the Claude Code session (`renice 10`): the builds, tests and servers it opens inherit it, and the screen and keyboard go first with many sessions. It doesn't use `taskpolicy -b`, which pins to the efficiency cores and made the test 170× slower. `ICHIKAWA_PRIORIDADE_NORMAL=1` turns it off. |
| Prompt submit | `ausencia-na-volta` | In the orchestrator session, with a pending away summary (mode turned off up to 7 days ago, without the project's mark in `ausencias/`), reminds it to deliver the summary, archive the free owners and mark it as delivered (`perguntas ausente entregue`). |
| Prompt submit | `novidades-das-donas` | In the orchestrator session, adds to each of your messages what the owners delivered or asked since your previous one (one line each, up to 10). The owners stay detached and send no turn-end note; you get the same news in Inari, so the orchestrator keeps the context without spending a turn per note. The first message only sets the mark `papeis/<session>.visto`. |
| Prompt submit | `skill-no-pedido` | A request that looks like a bug gets a reminder of `orquestracao:depurar`; a request for something new or vague, of `orquestracao:brainstorming`. Only reminds. |
| Before editing, running Bash or launching an agent | `skill-antes-do-passo` | Refuses the step without the skill having been called in the session: a new plan in `docs/planos/` without `planejar` (and, with no `## Desenho` section, without `brainstorming` and without the line `Desenho: dispensado — <reason>`), `orquestracao:executor` without `executar-plano` and a `git commit` of type `fix` without `depurar` (or `receber-revisao`). Measured on 2026-12-01: only 6 of 314 plans and 11 of 172 executors went through the skill. |
| Before editing | `orquestradora-nao-edita` | The orchestrator doesn't write product code: asks first. |
| Before editing | `config-protegida` | Touching lint, formatter or type configuration asks first (the right thing is to fix the code). |
| Before editing or running Bash | `segredo-em-arquivo` | Asks before writing a real secret to a file and before `git add .env`. Names the pattern, never the value. |
| Before running Bash | `sem-no-verify` | `--no-verify` and the like ask first. |
| Before running Bash | `laco-sem-prazo` | Refuses the wait loop with no deadline (`until`/`while … sleep` with no outer `timeout` or counter), which stays alive after the condition fails and keeps the app from archiving the session; the message brings the command with a deadline. |
| Before sending a message to another session | `segredo-sai` | Refuses a message carrying a secret to another session. |
| Before opening a session | `sessao-com-codigo` | Refuses a session whose title doesn't start with the item code (`IZA-F7 · `). |
| Before opening a session | `modelo-da-dona` | Refuses a `start_session` with a brief lacking explicit `model` and `effort` (without them the owner inherits Opus high from the global settings) or lacking the `Modelo:` line in the brief. The table is in the `orquestradora` skill: Opus high on risky items, Opus medium on ordinary ones, Sonnet medium on mechanical ones, Haiku on a read-only round. |
| Before the next-step box | `pergunta-na-caixa` | Any box with a question (blocking or not) only goes through with the question recorded (`perguntas nova`, which shows it in Inari). |
| Before reading | `leitura-grande` | Refuses a `Read` of text over 60,000 bytes (~15k tokens) without `limit` or `offset`; the message says the size and asks for the slice. Images, PDFs and notebooks pass. |
| Before launching an agent | `subagente-no-modelo` | Refuses a generic subagent without `model`: without it, it inherits Opus from settings. |
| After editing | `area-de-outro` | Warns (without refusing) when the edited file is in the area of another live item of the project (`perguntas item area`), once per file. |
| After editing | `aviso-console-log`, `formatar-editado` | Warns about `console.log` in product code; formats only the edited file, if the project declares Biome or Prettier (`ICHIKAWA_FORMATAR=0` turns it off). |
| End of turn | `custo-do-turno` | Adds up the transcript cost since the last mark and records it on the session's live item (`perguntas custo`). No output. |
| End of turn | `pergunta-no-painel`, `dona-se-arquiva`, `orquestradora-limpa` | Demands a record for a decision block (`**D…`, `**IZA-Q…`); returns the turn to the owner that recorded the delivery (`perguntas item entregar`) and is still open, asking for `archive_session` (up to three turns, never in away mode); asks whether it may clear when the orchestrator's context passes the limit. |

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
| `stack:animacao` | `motion/react` and CSS: springs, `prefers-reduced-motion`, AnimatePresence, SSR without flash |
| `stack:api` | Next/Node routes: status, Zod, error envelope, pagination, N+1, transaction, retry |
| `stack:postgres` | Indexes, fast and safe RLS, types, UPSERT, cursor pagination, slow queries |
| `stack:deploy` | GitHub Actions, multi-stage Dockerfile, compose with Postgres, Cloud Run, rollback |
| `stack:google-cloud` | Service accounts, ADC/WIF without JSON keys, Secret Manager, Scheduler, Pub/Sub, cost |
| `stack:seguranca` | Checklist while writing: secrets, input, XSS/CSRF, session, RLS, payment, OWASP 2025 |
| `stack:desempenho` | Measure before optimizing: Web Vitals, p95, bundle; bad metric → likely cause |
| `stack:seo-tecnico` | Indexing, canonical, sitemap, product JSON-LD (Next, FastStore, Wake) |
| `stack:codigo-morto` | Find and delete unused code (knip, depcheck), in steps with tests |
| `stack:docs-atuais` | Look up current docs through Context7, falling back to the web |

### Agents

| Agent | Model | Call it when |
|---|---|---|
| `stack:revisor-react-ts` | Sonnet | A component, hook or TS module changed |
| `stack:revisor-banco` | Opus | Migration, RLS policy, SQL function or new query |
| `stack:seguranca` | Opus | You touched auth, upload, payment, webhook, or before a sensitive release |
| `stack:desempenho` | Sonnet | Something is slow or Lighthouse complained |
| `stack:seo` | Sonnet | Audit the storefront (PLP/PDP), meta tags and JSON-LD |
| `stack:docs` | Haiku | "How do you use X in the current version?" |

Reviewers only read and return Critical/Important/Minor findings; none of them edits.

### When to use it and when not to

- ✅ When writing or reviewing code in these technologies, and whenever the answer depends on the current version of a library.
- ⛔ It is not a CI gate or a linter: it is reference. Migrations belong to `orquestracao:migrations-seguras`; Supabase specifics, to the `supabase@claude-plugins-official` plugin.
- Context7 needs Node ≥ 20.18.1 and internet access. The Context7 API key is optional and never goes in `.mcp.json`.

Details and sources: [`plugins/stack/README.md`](plugins/stack/README.md).

---

<a id="barra"></a>
## `barra`: the bar above the prompt

**What it does.** A strip above the Claude Code prompt (desktop app and terminal) with the theme's sky:

- **⧗ Cache:** how much is left of the 1 h cache since the last response. It turns amber at 20 min and becomes a red tag at 10.
- **☀ / ☾ Theme:** switches between day and night and writes `~/.claude/ichikawa/tema.json`; a choice made in another session shows up within 2 s.
- **◐ Desligar céu / ◑ Ligar céu** (Turn the sky off / on): turns the app's sky theme off and on (`tema-do-app.json`); the label shows the action.
- **✺ Efeitos: poucos / completo / mínimo** (Effects: few / full / minimal): cycles how much the sky moves (`efeitos.json`).
- **◌ Ficar ausente / ↩ Estou de volta** (Go away / I'm back): turns away mode on. While on, sessions ask through Inari and carry on with whatever doesn't depend on you; a finishing owner doesn't archive itself, it stays free, and the orchestrator reuses it for the next item. When turned off, the bar keeps the period, and on your return the orchestrator brings the summary of what happened and archives the free owners.
- **Other plugins' buttons and watchers:** it reads the `barra.json` of each enabled plugin, shows its buttons (with a counter badge, if declared) and runs its watchers. `orquestracao` declares only a watcher, `respostas` (`perguntas vigiar`, every 30 s, one round per 25 s across all sessions), which delivers the answers given in Inari to the sessions that asked and, once a day, deletes answered questions and finished items older than 7 days (with their cost, old briefs and requests), without spending tokens; ids never repeat after a deletion.
- **Behind the scenes:** every 60 s it writes the status of the app sessions (`sessoes-do-app.json`) and, every 5 s, carries out what the kit asked (answer a session, open a session). None of this enters the model's context.

Any plugin gets a button with a `barra.json` at its root: `id`, `rotulo` (label), `comando` (argv, no shell), `ordem` (order); optionally `icone`, `contador` (counter) and `url` (local page, opened in the app's browser). It can also declare `vigias` (watchers): `{ id, comando }` commands the bar runs every 30 s with a 20 s deadline, output ignored. Full contract in [`docs/contratos.md`](docs/contratos.md#botões-e-vigias-da-barra-barrajson).

**When not to use it:** if you don't want movement, choose **mínimo** (minimal) on the **✺ Efeitos** button (or use `BARRA_SEM_ANIMACAO=1`, or macOS "Reduce motion"), or turn the sky off with **◐ Desligar céu**.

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
| [`ANATOMIA.md`](plugins/design-wicomm/base/ANATOMIA.md) | **What goes where:** six principles (one screen, one task; the canvas is sacred; data without an action is noise; a token or it doesn't exist…), the **shell** (sidebar, page top, content), the **five screen archetypes** (Lista/List, Mesa/Desk, Editor, Entrada/Entry, Formulário/Form), where each message lives, the kit piece for each function, weight and hierarchy, the seven states of each region and what moves. |
| [`CONVENCOES.md`](plugins/design-wicomm/base/CONVENCOES.md) | **How the code holds up both:** no loose values, view state in the URL, forms, interface copy, how a guard is written and the process for a screen (*whoever designs doesn't judge*, *the score is the door*). |

Each rule has a code (`PRIN-01`, `ARQ-01`, `COR-12`, `CONV-19`) and the format **Rule · Why · Check**. The project picks the **density**: `instrumento` (instrument) for people who operate all day, `site` for occasional use.

### Commands

| Command | When |
|---|---|
| `/design-wicomm:novo [front folder]` | **New app.** Short interview (becomes `design/PRODUCT.md` and the density), stamps the base into `design/`, writes `design/design-system.json`, enables the plugin and the `@wicomm` registry, and takes the **first screen through the designer and the critic**. |
| `/design-wicomm:auditar [root] [front folder]` | **Existing app.** Measures, read only, the drift (literal colors, arbitrary values, fonts, radii, icons, animation), classifies each route into an archetype, maps the pieces to the registry ones and scores each screen. |
| `/design-wicomm:padronizar [audit]` | Turns the audit into a plan of slices, each a PR that doesn't change logic: entering the system, Tailwind v4, tokens with a bridge, primitives, shell, screen by screen by archetype, removing the bridge. |
| `/design-wicomm:estado` | System version in the project, drift from the base and the pieces, and the average of the latest critiques. |
| `/design-wicomm:atualizar` | Moves the project to the current version: three-way merge of the base, tokens and installed pieces. |

### The process for a new screen (and the review)

1. **Designer** (`designer` agent, Opus): before the code, does the screen's architecture review (the task, the inventory with the decision each piece of data drives, the archetype, the hierarchy, where each message lives, the kit pieces, the states) and saves it in `docs/design/revisoes`. It specifies; it doesn't implement.
2. **Code** with the registry pieces: the `peca-do-kit` skill finds the piece by function and installs it with `npx shadcn add @wicomm/<piece>`. A piece that doesn't exist becomes a proposal to the registry, not a workaround on the screen.
3. **Critic** (`critico-de-ui` agent, Opus, in a separate context): judges on six axes (hierarchy, density, consistency, visual noise, clarity of the primary action, adherence to DESIGN and ANATOMIA), plus *site look* at site density. Returns at most 5 problems, each with where and the fix. **The score is the door:** from 24/30 (28/35 for site) up and with no high caveat, the screen is cleared. Mandatory on a new screen and optional when adjusting an existing one.

Other skills: `acessibilidade` (AA, contrast measured in both themes, keyboard, screen reader), `textos-de-interface` (button, error, empty, confirmation), `aplicar-tema` (colors, Archivo font, logo and `@wicomm` prefix) and the `auditor-de-padrao` agent. The hooks only warn: `lembrete-de-design` recalls the process when the request mentions a screen, and `valor-solto` points out `#hex`, `text-[15px]`, `duration-200` and icons outside `lucide-react`.

### When to use it and when not to

- ✅ **Wicomm-internal** React app, dashboard or system, new or existing.
- ⛔ Client app or anything outside the company: the brand is not licensed.
- ⛔ FastStore or Wake store: not the target of `novo-projeto`.

Configuration and tests: [`plugins/design-wicomm/README.md`](plugins/design-wicomm/README.md).

---

<a id="seguranca"></a>
## `seguranca`: security review and repository scan

Runs on the developer's machine, in any repository (GitHub, Bitbucket, Wake's git), without CI, without commenting on the client's repository and without ever running the client's code.

| Command | What it reads | When |
|---|---|---|
| `/seguranca:revisar [level] [base]` | your branch's diff | before the PR; also on its own before `git push` and `gh pr create` |
| `/seguranca:varrer [level] [scope]` | the whole repository, or what changed (`--desde ultima\|<date>\|<sha>`, `--commits N`) | joining a project, before an important deploy, from time to time |
| `/seguranca:varrer-loja <url>` | the published store: the HTML and JS sent to the browser, plus a read-only GET/OPTIONS check of every API it cites | after a deploy, when taking over a store |

- **Levels:**
  - `leve`: rules plus a Sonnet read of what they flag;
  - `medio`, the default: Sonnet per batch, and Opus confirms;
  - `forte`: Opus throughout, plus a context map and a variant hunt.
- **Before any model:**
  - gitleaks, plus TruffleHog to tell whether a key still works;
  - the house rules in Semgrep;
  - an attack-surface map: public route × session check;
  - osv-scanner for dependencies.

  The first run offers to install these tools.
- **The report** goes to the chat and to `.seguranca/` inside the repository. It has tables of findings by criticality (🔴🟠🟡⚪), attack surface, secrets and dependencies, and it never prints a secret's value.

**Full guide (PT-BR): [`plugins/seguranca/README.md`](plugins/seguranca/README.md)**. It covers install, each level, the scopes, the hooks, how to read the report, the house rules and what the plugin does not catch.

---

## Install and update

```bash
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install orquestracao@ichikawa-plugins
claude plugin install stack@ichikawa-plugins
claude plugin install barra@ichikawa-plugins
claude plugin install seguranca@ichikawa-plugins   # the first run offers to install gitleaks, trufflehog, semgrep, osv-scanner
```

`design-wicomm` doesn't go on the account: it is enabled in the internal project's `.claude/settings.json` (see [above](#design-wicomm)).

**The kit's branches.** `develop` is the trunk, where PRs land by squash. `main` is what machines install. In this repository the release goes out right after each merged PR. There is no `version` in `plugin.json`: the version is the commit.

**Updating** after a release:

```bash
claude plugin marketplace update ichikawa-plugins
claude plugin update orquestracao@ichikawa-plugins   # and each plugin that changed
```

A session that was already open only picks up the new version when restarted.

**The `contas` plugin is gone.** The questions and sessions panel and the app accounts now live only in Inari. If you had it installed, first open Inari and check that switching accounts works there, then remove it: `claude plugin uninstall contas@ichikawa-plugins`.

---

## Using it on Windows

The kit is written and tested on macOS, and the same code runs on Windows 10/11. Nothing changes on macOS: each Windows fix is either the same code for both systems (`node` instead of `mv`/`sh`, paths normalized to `/`) or a branch taken only on Windows.

- **Node.js and Git for Windows on PATH** (`node --version`, `git --version`). The hooks, the `perguntas` CLI and the `barra` helpers run through `node`; no `sh`, `mv` or `rm` is needed.
- **Line endings.** `.gitattributes` keeps every text file in LF even with `core.autocrlf=true` (Git for Windows' default): the `design-wicomm` scripts read frontmatter with `\n` and `bin/perguntas` is bash. A clone made before this file existed is still CRLF; with no pending changes, `git rm --cached -r -q . && git reset --hard` checks it out again in LF. The copy Claude Code installs from the marketplace follows the file on its own.
- **`perguntas` in PowerShell and cmd** comes from `bin/perguntas.cmd`; Git Bash uses `bin/perguntas`, as on macOS.
- **The PowerShell tool.** On Windows, Claude Code's main shell tool is `PowerShell`. The `orquestracao` hooks that read commands (`sem-no-verify`, `segredo-em-arquivo`, `skill-antes-do-passo`) and the `seguranca` review on `git push` listen to it too. `laco-sem-prazo` still reads only Bash loops.
- **`seguranca` tools:** `winget install --id Gitleaks.Gitleaks -e`, `winget install --id Google.OSVScanner -e`, `pip install semgrep` (or `uv tool install semgrep`). TruffleHog is not on winget: download the Windows release and put `trufflehog.exe` on PATH. The review the hook runs uses the `claude` CLI on PATH, which has its own login, separate from the desktop app's.
- **`barra`:** the app's process has no `HOME` on Windows, so the state folder comes from `USERPROFILE` (`C:\Users\<you>\.claude\ichikawa`). A button with `url` opens the system browser through `explorer.exe` when the app's browser pane isn't there. "Reduce motion" is read only on macOS; on Windows use `BARRA_SEM_ANIMACAO=1`.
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

- Contributing from outside: fork and PR, step by step in [`CONTRIBUTING.md`](CONTRIBUTING.md) (in Portuguese).
- Branch from `origin/develop`, PR to `develop` by squash.
- The full gate (there is no CI in this repository):

```bash
node --test plugins/orquestracao/tests/*.test.mjs
node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs
node --test plugins/seguranca/scripts/tests/*.test.mjs
claude plugin test plugins/barra
```

- Validate a plugin: `claude plugin validate plugins/<name>`.
- On Windows, run the gate from Git Bash (see [Using it on Windows](#using-it-on-windows)).
- Release: with the gate green, `git push origin <develop sha>:refs/heads/main` (skill `orquestracao:release`).
- Changing a contract between plugins ([`docs/contratos.md`](docs/contratos.md)) means changing every side in the same PR.

## Support the project

If this project helps you, you can support the work:

- **GitHub Sponsors:** [github.com/sponsors/ichikawacraice](https://github.com/sponsors/ichikawacraice) (card, from any country; one-time or monthly).
- **Pix (Brazil):** random key `958e7deb-7a3b-4ebe-a67d-814492f398b7`.

  <img src="docs/imagens/pix-qr.png" alt="Pix QR code for the key 958e7deb-7a3b-4ebe-a67d-814492f398b7, open amount" width="180">

  Pix copy and paste: `00020126580014br.gov.bcb.pix0136958e7deb-7a3b-4ebe-a67d-814492f398b75204000053039865802BR5905INARI6009SAO PAULO62070503***6304B6AD`

Any amount helps. Thank you! 🧡

## License

MIT ([LICENSE](LICENSE)). Third-party material is listed in [`docs/terceiros.md`](docs/terceiros.md) and in [`plugins/design-wicomm/TERCEIROS.md`](plugins/design-wicomm/TERCEIROS.md). The Wicomm brand is not licensed.
