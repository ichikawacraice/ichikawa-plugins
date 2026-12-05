# ichikawa-plugins

**A team of Claude Code sessions working for you, with a proper engineering process and a dashboard where all you do is decide.**

Works best with **[Inari](https://github.com/ichikawacraice/inari)**: a macOS app that shows Claude Code (and Codex) alerts, questions and permission requests in an island at the top of the screen.

You ask once. The **orchestrator** splits the request into items and opens an **owner session** for each one. Each owner plans, executes in waves with up to 4 executors at the same time, checks against the real test output, opens the PR and merges it. A reviewer only steps in where there is risk. Whatever needs you becomes a complete question on a **local dashboard**: the case, what happens if you don't decide, and the recommendation. You answer with one click. At the end, the release takes `develop` to `main`.

It also ships the stack standards (React, TypeScript, Next, Postgres, Google Cloud), a bar above the prompt with the cache clock and the kit's buttons, and a dashboard to switch app accounts without signing out.

> The skills, pages and messages of the kit are written in Brazilian Portuguese. UI labels and phrases quoted below appear as they are on screen, with the English meaning next to them.

<p align="center">
  <img src="docs/imagens/painel-noite.jpg" alt="The dashboard on a phone, night theme: the Sessões (Sessions) section with six sessions from two projects, each with a code, a status badge, a title and the planning → execution → review → PR → delivered track; one waiting for you, one in review, one with an open PR, one planning and two stopped" width="300">
  <img src="docs/imagens/painel-dia.jpg" alt="The same Sessões (Sessions) section of the dashboard on a phone, day theme, with a blue sky and clouds" width="300">
</p>
<p align="center"><sub>Each project's sessions on the dashboard (<em>Painel</em>): who is planning, executing, in review or has an open PR, who is waiting for you and who is stopped. The dashboard (<code>http://127.0.0.1:4747</code>) in both skies, night and day; the ☀/☾ button switches the sky, and the choice also applies to the bar and the accounts dashboard; the drawer in the left corner turns the Claude theme and the dashboard theme on and off. Sample data.</sub></p>

---

## Contents

- [How the kit works](#how-the-kit-works)
- [The plugins](#the-plugins)
- [`orquestracao`: the orchestrator, the owners and the dashboard](#orquestracao)
- [`stack`: the stack standards and reviewers](#stack)
- [`barra`: the bar above the prompt](#barra)
- [`design-wicomm`: Wicomm's internal design system](#design-wicomm)
- [`contas`: several app accounts without signing out](#contas)
- [Install and update](#install-and-update)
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
   DASHBOARD ◀── question (case · if you don't · recommendation) ├─ checks     affected tests + typecheck, real output
  127.0.0.1:4747                                                 ├─ reviews    reviewer only on risky items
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
7. **Questions go to the dashboard.** What is yours to decide (irreversible, destructive, production, spending, anything published outside) becomes `perguntas nova`, with the case, what happens if nobody decides and the recommendation. A low-risk decision is assumed by the session, which marks it *assumida, a confirmar* (assumed, to be confirmed) and moves on. Two hooks make sure no question stays only in the chat. With the Inari app installed, the question also shows up on its island, and the answer given there comes back as if it came from the dashboard.
8. **Release.** The orchestrator suggests the moment. With your yes, `orquestracao:release` runs the full gate and fast-forwards `main` to `develop`. The push to `main` triggers the deploy.

---

## The plugins

The plugins don't import code from one another. They only meet through files in `~/.claude/ichikawa/` and through commands, described in [`docs/contratos.md`](docs/contratos.md). Each works on its own; together, the bar gains the dashboard and accounts buttons.

| Plugin | In one sentence | Where to enable |
|---|---|---|
| [`orquestracao`](#orquestracao) | Orchestrator, owners, dashboard of questions and deliveries, and the process: plan, TDD, debug, review, release | account (every project) |
| [`stack`](#stack) | Reference skills and reviewer agents for React/TS, Next, Vite, Tailwind, API, Postgres, deploy, Google Cloud, security, performance and SEO, with Context7 | account |
| [`barra`](#barra) | The bar above the prompt: 1 h cache, theme, away mode and the other plugins' buttons | account |
| [`design-wicomm`](#design-wicomm) | Design system for **Wicomm-internal** React apps: base, theme, designer, critic and audit | only in the internal project |
| [`contas`](#contas) | Local dashboard with each Claude app account's quota and account switching without Sign out (macOS) | account |

---

<a id="orquestracao"></a>
## `orquestracao`: the orchestrator, the owners and the dashboard

**What it does.** Turns one session into the orchestrator and each item into an owner session, keeps questions and deliveries outside the conversations (in `perguntas`) and brings the whole engineering process in short skills, written in Brazilian Portuguese.

### How to use it

<a id="when-to-use"></a>
#### Orchestrator or regular session?

The orchestrator is for **splitting big work across several sessions**, not for every request. Each item it opens becomes a new owner session, which starts with an empty context and reads the project from scratch. The owner writes a plan, executes, checks, opens a PR and merges. That costs minutes and tokens before the first line of code. On a ten-minute tweak, that cost is bigger than the work itself. Besides, the orchestrator doesn't write code: a hook asks before it edits any file. Asking it for a quick tweak only adds one more session in the middle.

**Use the orchestrator when:**

- the request breaks into **two or more independent deliveries**, each making sense on its own in a PR (for example, "new cart, checkout with Pix and order e-mail");
- you want **fronts moving in parallel** and to follow everything on the dashboard, without sitting inside each conversation;
- you are going to **delegate and leave**: the questions that are yours wait on the dashboard, with a recommendation, and the rest moves by itself;
- the work is long, with several stages (plan, execute, review, PR), and you want a record of each item: what was delivered, what was left unmeasured and what comes next.

**Don't use the orchestrator; use a regular session, when:**

- it is a **layout or visual tweak**: spacing, color, alignment, font, a button label, an icon;
- it is a **one-off bug** or a change that fits in one file or a few;
- you are going to **iterate while looking at the screen**, "change, look, adjust again". With the orchestrator, every round would go through another session;
- it is a **question, lookup or investigation**: "how does X work", "why did this break", "is Y worth using";
- the idea is still **being designed**, with no closed request. Talk it through in a regular session (`orquestracao:brainstorming`) and only take it to the orchestrator when you can say what "done" is;
- it is **a single delivery**, even a big one. In a regular session, ask *"planeja"* (plan it) and then *"executa o plano"* (execute the plan): the process is the same (plan, executors in waves, review, PR), without the layer on top.

**Adjusting something an owner is already doing:** talk to the owner itself, through the dashboard or by opening its session. Don't open a new item or go through the orchestrator: the owner already has the context.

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
- **The dashboard:** the **◫ Painel** button on the bar opens `http://127.0.0.1:4747` in the app's browser, with a badge showing how many questions are open. Without the bar: `perguntas pagina --abrir`.

### The dashboard

Two tabs right below the top: **Perguntas** (Questions), the default, with Perguntas, Sessões (Sessions) and Entregues (Delivered), and **Uso do computador** (Computer usage), which only reads the machine while selected. The chosen tab stays in the address (`#uso`): it survives a reload, and a freshly opened dashboard starts on Perguntas. Arrows, Home and End switch tabs from the keyboard.

| Section | What it shows |
|---|---|
| **Perguntas** (Questions) | The open ones from all projects: the case, what happens if nobody decides and the recommendation. A single button to answer: with an empty field it **accepts the recommendation**, with text it **sends the answer** (⌘/Ctrl+Enter also sends). The answer reaches the session that asked, through its bar, as a message with no sender; if that session was archived or deleted, it reaches the project's orchestrator. |
| **Uso do computador** (Computer usage) | Who is weighing on the machine right now: CPU (% of the whole machine) and memory added up per owner, largest first. The owner is the Claude session that owns the processes (code and title; this also covers the dev server the app started for it and any process it left running in the background), or Docker, an app, the system, the Claude app itself. Each line says what is running and for how long: dev server, test, build. Read only, with no kill button. It has its own tab. Read through `ps` every 5 s and only with this tab selected and the page visible: on the Perguntas tab, or with the browser hidden, nothing is collected, and no model is ever called. |
| **Sessões** (Sessions) | One group per project, with each item's stage (planejamento → execução → revisão → PR → entregue: planning → execution → review → PR → delivered), who is waiting for you and who is running now. Each state has its own color badge: waiting for you in amber, working in blue, in review in cyan, in PR in lilac, stopped in red and needs closing in green (the owner archived itself with the PR merged without recording the delivery: the orchestrator closes it, with `perguntas item entregar`). An item that never had an owner is not a card and doesn't count in the blue badge at the top: it sits under "Na fila · sem dona" (Queued · no owner), collapsed at the end of the project. Clicking a card opens it, like in Entregues: what is already done and what is left, in the owner's summary, and how long the item spent in each stage, with the total. With cost measured, the card shows the line `Custo: 50,5 M tokens-equivalentes · 18 compactações · contexto máx. 267k` (cost, token-equivalents, compactions, max context; token-equivalents: input ×1, cache write ×2 or ×1.25, cache read ×0.1, output ×5; it is not a price). The delivery card shows the same line. |
| **Entregues** (Delivered) | The deliveries of the last 30 days: result, what was measured, what was left unmeasured, next steps and the PR. |

The away mode notice sits at the top. Right below, only when some kit plugin installed on this machine is older than `main`, a discreet line appears, such as *Versão nova do plugin barra* (new version of the barra plugin). A project installation comes with the project name. **Atualizar** (Update) runs `claude plugin update` right there (it takes a few seconds); then restart the open sessions. If it fails, the notice shows the reason and the command to run in the terminal. The button in the left corner opens the theme drawer: it turns on and off the Claude theme (the sky behind the conversation), the dashboard theme (off, both pages go back to the old kit's flat layout) or both. Items delivered more than 30 days ago go to `arquivo/` and nothing is deleted. In the same drawer, **Efeitos do céu** (Sky effects) chooses how much the sky moves, in Claude and on both pages: **Mínimo** (Minimal: still, the lightest), **Poucos efeitos** (Few effects: twinkling stars and clouds in small steps; the default) or **Completo** (Full: shooting stars, halo and sparks, which use about half a CPU core all the time).

### The `perguntas` CLI

It is on the PATH of sessions with the plugin enabled. Ids carry the project's short code (`IZA-F7`, `IZA-Q12`); the CLI accepts them with or without it. Commands and flags are in Portuguese.

```bash
perguntas nova --titulo T --caso C --se-nao S --recomendacao R --item IZA-F7   # new question; prints IZA-Q12
perguntas responder IZA-Q12 "answer given in the chat"
perguntas listar | perguntas novidades | perguntas contar                      # list | news | count
perguntas item nova "title" | item etapa F7 execucao --feito "…" --falta "…" | item andamento F7 --feito "…" --falta "…" | item ver F7 | item listar
perguntas item entregar F7 --desfecho entregue --resultado "…" --medido "…" --nao-medido "…" --proximo "…" --pr 12
perguntas item area F7 --arquivos "a.ts,src/b/" | --do-plano docs/planos/x.md   # the item's area (no option: show it)
perguntas custo [F7] [--json]   # measured cost per item, largest first; with an id, cost per model
perguntas papel orquestradora --sessao-id ID | passar-papel --sessao-id ID      # take | hand over the role
perguntas sigla [SIG] | arquivar | pagina [--abrir | --subir] [--porta 4747]
perguntas ausente [on | off | livres [--json] | resumo [--md] [--desde ISO --ate ISO] | entregue]   # away mode: state and pending summary, on, off, free owners, summary, mark as delivered
```

### Skills

| Skill | What for |
|---|---|
| `orquestradora` | The role: split the request into items, open the owners, answer them, bring you only what is yours and suggest the release. When the context goes past ~150k tokens, it asks in a box whether it may clear itself and only clears when you say "limpa" (clear). Cleared by you in the app, it comes back as orchestrator with the whole skill: the session start recognizes the app session id recorded as the project's orchestrator. |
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
| Session start | `inicio` | Injects the kit rules, the inherited role with its whole skill (also after compacting or restarting, so the orchestrator doesn't lose its seals), away mode (while on, a finishing owner stays free instead of archiving itself) and the unread dashboard answers. In every session, shows the "Em andamento neste projeto" (In progress in this project) board (live items of other sessions and the area of each, up to 4,000 characters); a session with no item gets the line to create one and declare the area. In the orchestrator, lists the project queue (items with no owner) and the owners that are stopped or have a merged PR with no delivery, with the command to resume, close or discard; with a stale app status, only the queue. In a project with a test script whose `CLAUDE.md` doesn't declare the affected-tests command, reminds the session to follow the `testes-enxutos` diagnosis. |
| Session start | `prioridade-de-fundo` | On the Mac, lowers the priority of the Claude Code session (`renice 10`): the builds, tests and servers it opens inherit it, and the screen and keyboard go first with many sessions. It doesn't use `taskpolicy -b`, which pins to the efficiency cores and made the test 170× slower. `ICHIKAWA_PRIORIDADE_NORMAL=1` turns it off. |
| Prompt submit | `ausencia-na-volta` | In the orchestrator session, with a pending away summary (mode turned off up to 7 days ago, without the project's mark in `ausencias/`), reminds it to deliver the summary, archive the free owners and mark it as delivered (`perguntas ausente entregue`). |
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
| Before the next-step box | `pergunta-na-caixa` | Any box with a question (blocking or not) only goes through with the question recorded on the dashboard. |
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
- **☀ / ☾ Theme:** switches between day and night and writes `~/.claude/ichikawa/tema.json`, the same choice used by the dashboard and the accounts dashboard.
- **◌ Ficar ausente / ↩ Estou de volta** (Go away / I'm back): turns away mode on. While on, sessions ask through the dashboard and carry on with whatever doesn't depend on you; a finishing owner doesn't archive itself, it stays free, and the orchestrator reuses it for the next item. When turned off, the bar keeps the period, and on your return the orchestrator brings the summary of what happened and archives the free owners.
- **Other plugins' buttons:** it reads the `barra.json` of each enabled plugin and shows the buttons (◫ Painel from `orquestracao`, ◉ Contas from `contas`), with a counter badge.
- **Behind the scenes:** every 60 s it writes the status of the app sessions for the dashboard's Sessões section and, every 5 s, carries out what the dashboard asked (answer a session, open a session). None of this enters the model's context.

Any plugin gets a button with a `barra.json` at its root: `id`, `rotulo` (label), `comando` (argv, no shell), `ordem` (order); optionally `icone`, `contador` (counter) and `url` (local page, opened in the app's browser). Full contract in [`docs/contratos.md`](docs/contratos.md#botões-da-barra-barrajson).

**When not to use it:** if you don't want movement, choose **Mínimo** (Minimal) in Efeitos do céu (Sky effects), in the theme drawer of the dashboard or the accounts dashboard (or use `BARRA_SEM_ANIMACAO=1`, or macOS "Reduce motion"); without the plugin, the dashboard and the accounts dashboard still open through their own commands.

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

<a id="contas"></a>
## `contas`: several app accounts without signing out

<p align="center">
  <img src="docs/imagens/contas-noite.jpg" alt="The accounts dashboard on a phone, night theme: three accounts with their 5 h and weekly quotas" width="300">
  <img src="docs/imagens/contas-dia.jpg" alt="The accounts dashboard on a phone, day theme" width="300">
</p>
<p align="center"><sub>The accounts dashboard (<code>http://127.0.0.1:4791</code>) with sample accounts.</sub></p>

**What it does.** For people who use more than one account in the Claude desktop app on a Mac:

- **Each account's quota:** the 5 h and weekly windows side by side, with the time each one resets (on Ultra, which has no 5 h one, only the week).
- **Account switching without Sign out** and without an e-mail code at every switch. The app closes and reopens on the chosen account in about 5 s.
- **Code sessions carry over to the new account:** the conversation list comes along, and the ones that were responding when the app closed are resumed on their own.

Everything runs on `127.0.0.1`, with no npm dependencies (Node ≥ 20, macOS only).

### How to use it

- **◉ Contas** (Accounts) button on the bar, or `painel-de-contas` in the terminal (`node src/painel/cli.mjs` inside `plugins/contas`).
- On the dashboard: **Ler cota** (Read quota; asks once for the Keychain password "Claude Safe Storage"; click **Allow**, not Always Allow), **Adicionar conta** (Add account), **Trocar para esta** (Switch to this one), **Dar nome** (Name it), **Sincronizar lista** (Sync list).
- In the terminal: `trocar-conta`, `trocar-conta <account>`, `trocar-conta adicionar [--voltar]`, `trocar-conta sincronizar`, `trocar-conta enxugar [--aplicar]`, `trocar-conta importar-do-kit`.
- Inside a session, the `contas:trocar-conta` skill lists the accounts and opens the dashboard, but **never switches from inside the session**: switching closes the app.

### Warnings

- ⚠️ **Never use Sign out in the app to switch accounts.** It invalidates that account's saved login.
- ⚠️ **Switching closes the app.** Run the dashboard from a terminal, not from inside the app's Code tab.
- A saved login ages: if the app asks you to sign in again, sign in with the e-mail code and use **Adicionar conta** with that account open.
- If the app changes the format of `config.json` in an update, the switch refuses without writing anything.
- Terms of use: having several accounts is not forbidden, but using accounts to get around limits may break the plan's rules. That is why there is no automatic switching.

**When not to use it:** with only one account, or outside macOS. Logins live in `~/.claude-account-switcher/` (folders `0700`, files `0600`); the content of conversations is never touched. Details: [`plugins/contas/README.md`](plugins/contas/README.md). The switching logic is a port of [Claude Account Switcher](https://github.com/SnlperStripes/claude-account-switcher) (Apache-2.0).

---

## Install and update

```bash
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install orquestracao@ichikawa-plugins
claude plugin install stack@ichikawa-plugins
claude plugin install barra@ichikawa-plugins
claude plugin install contas@ichikawa-plugins
```

`design-wicomm` doesn't go on the account: it is enabled in the internal project's `.claude/settings.json` (see [above](#design-wicomm)).

**The kit's branches.** `develop` is the trunk, where PRs land by squash. `main` is what machines install. In this repository the release goes out right after each merged PR. There is no `version` in `plugin.json`: the version is the commit.

**Updating** after a release:

```bash
claude plugin marketplace update ichikawa-plugins
claude plugin update orquestracao@ichikawa-plugins   # and each plugin that changed
```

A session that was already open only picks up the new version when restarted. The dashboard warns at the top when an installed plugin has fallen behind, and the notice's **Atualizar** (Update) button does this for you, including project installations.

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
node --test plugins/orquestracao/tests/*.test.mjs
node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs
(cd plugins/contas && npm test)
claude plugin test plugins/barra
```

- Validate a plugin: `claude plugin validate plugins/<name>`.
- Release: with the gate green, `git push origin <develop sha>:refs/heads/main` (skill `orquestracao:release`).
- Changing a contract between plugins ([`docs/contratos.md`](docs/contratos.md)) means changing every side in the same PR. The local pages share the same look; `plugins/contas/src/painel/test/layout-comum.test.mjs` fails if the copies diverge.

## Support the project

If this project helps you, you can support the work:

- **GitHub Sponsors:** [github.com/sponsors/ichikawacraice](https://github.com/sponsors/ichikawacraice) (card, from any country; one-time or monthly).
- **Pix (Brazil):** random key `958e7deb-7a3b-4ebe-a67d-814492f398b7`.

Any amount helps. Thank you! 🧡

## License

MIT ([LICENSE](LICENSE)). Third-party material is listed in [`docs/terceiros.md`](docs/terceiros.md), in [`plugins/design-wicomm/TERCEIROS.md`](plugins/design-wicomm/TERCEIROS.md) and in [`plugins/contas/NOTICE`](plugins/contas/NOTICE) (Apache-2.0). The Wicomm brand is not licensed.
