# English Everywhere Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Translate every file of the repo to English and make every skill tell agents to write artifacts in English, one PR (and one release) per plugin.

**Architecture:** Six PRs into `develop`, in order: `design-wicomm` → `seguranca` → `barra` → `stack` → `orquestracao` → repo root. Each PR renames per `docs/glossary.md`, rewrites prose, identifiers, messages and tests of one plugin, passes the full gate, merges by squash and ships a release (`develop` → `main`).

**Tech Stack:** Markdown skills/agents/commands, Node `.mjs` hooks/scripts with `node --test`, the `barra` mod in TS tested by `claude plugin test`.

**Spec:** `docs/superpowers/specs/2026-12-15-english-everywhere-design.md` · names: `docs/glossary.md`

## Global Constraints

- Names come from `docs/glossary.md`; a name not there is translated literally and added to the glossary in the same PR.
- Plain, native English; keep each skill's intent, rules, rule IDs (`ACES-01`, `CASCO-05` stay unchanged: user projects cite them) and structure. No behavior change beyond renames.
- Every `SKILL.md`, agent and command that produces files carries this exact rule (own line, near the top of the body):
  > **Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.
- Agents/skills that only report: replace "em PT-BR" / "Responda em PT-BR" with "in the user's language". No skill sets a language for commits or PRs (remove "assunto em PT-BR", "corpo do PR em PT-BR").
- Product copy stays in the product's locale: `design-wicomm` writes PT-BR UI copy for Wicomm apps because Wicomm apps are Brazilian — the `ui-copy` skill keeps PT-BR *examples and output*, with its instructions in English.
- Versioned state contracts (`questions/<project>/Q<n>.json`, `prefixes.json`) bump to version 2 with English keys; no migration of old state files for `orchestration`, `prompt-bar`, `security`.
- `design-wicomm` `update-system` accepts both `ANATOMIA.md`/`CONVENCOES.md` and `ANATOMY.md`/`CONVENTIONS.md` in a user's project (old name as fallback).
- Delete `docs/planos/`; keep and translate `docs/adr/*` (remove internal client details if any).
- Every PR: full gate green with output shown (commands in the repo `CLAUDE.md`, updated to the new paths in the same PR), README sections of the touched plugin updated, PR body lists docs touched and whether `docs/imagens` went stale.
- Commit and PR text follow the operator's own instructions (PT-BR), not this plan.

## Review Focus

- Dangling reference to an old name (skill invoked as `orquestracao:depurar`, `readFileSync` of an old path, `hooks.json` pointing at a renamed file) → plugin must still load and the gate stay green; check with the leftover grep in each task.
- A test that asserted a Portuguese string the code emits → translate the string and the assertion together; never delete the test.
- Leftover Portuguese in prose → the leftover grep returns nothing outside the allowlist (licenses, PT-BR UI copy examples in `ui-copy` and its evals, fixture data that imitates a Brazilian app).
- A cross-plugin contract renamed on one side only (`barra.json` → `bar.json` read by `prompt-bar`, written by `orchestration`) → the reader accepts both names until the writer's PR lands; the last PR removes the fallback.
- `claude plugin marketplace` entries and `plugin.json` names out of sync → `claude plugin test plugins/<name>` / marketplace validation passes after each rename.

**Leftover grep** (run per plugin; expected: only allowlisted hits):

```bash
grep -rnIiE '\b(não|você|também|então|está|isso|quando|para o|para a|sem o|com o)\b|ção\b|ções\b' plugins/<plugin>
grep -rnE '<old plugin name>:|<each old skill name>' . --exclude-dir=.git --exclude=glossary.md
```

---

### Task 1: `design-wicomm` — renames, code and tests

**Files:** `plugins/design-wicomm/**` except `skills/*/SKILL.md` prose, `agents/`, `commands/`, `base/`, `evals/`; `.claude-plugin/marketplace.json` entry; repo `CLAUDE.md` gate paths.

**Interfaces:** Produces the renamed paths of the glossary's `design-wicomm` section; Tasks 2–3 rely on them.

- [ ] **Step 1:** Work on branch `docs/english-everywhere` (already holds the spec, glossary and this plan; they ship in this first PR).
- [ ] **Step 2:** `git mv` every file/folder the glossary renames (skills, agents, commands, `base/ANATOMY.md`, `base/CONVENTIONS.md`, `tema/` → `theme/`, `licencas/` → `licenses/`, `TERCEIROS.md` → `THIRD-PARTY.md`). Rename hook/script files and exported identifiers (`ARQUIVO_DO_PROJETO` → `PROJECT_FILE`, `ARQUIVO_ANTIGO` → `LEGACY_FILE`, `temaDoProjeto` → `projectTheme`, …), comments and emitted messages to English.
- [ ] **Step 3:** In `update-system` support code (if any) and in `hooks/config.mjs`, read the old base names as fallback; add one test in `hooks/tests` or `scripts/tests`: a project with `design/ANATOMIA.md` is found as the anatomy file.
- [ ] **Step 4:** Translate tests and fixtures' test names/assertions; keep fixture *app* data in PT-BR where it imitates a Wicomm app.
- [ ] **Step 5:** Run `node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs` → all pass.
- [ ] **Step 6:** Commit.

### Task 2: `design-wicomm` — skills, agents, commands, base prose

**Files:** `plugins/design-wicomm/{skills,agents,commands,base}/**`, `README.md`, `THIRD-PARTY.md`.

- [ ] **Step 1:** Translate every `SKILL.md` (frontmatter `name` = new folder name, `description` in English keeping its trigger phrases translated), agent, command and `base/*.md`; add the Language rule; agents "PT-BR por padrão" → "in the user's language".
- [ ] **Step 2:** `ui-copy`: instructions in English, rules state UI copy follows the product locale (PT-BR for Wicomm apps); PT-BR examples stay.
- [ ] **Step 3:** Update every cross-reference (`ANATOMIA §`, `CONVENCOES §`, skill links) to the new names.
- [ ] **Step 4:** Leftover grep → only allowlisted hits. Gate green.
- [ ] **Step 5:** Commit.

### Task 3: `design-wicomm` — evals, then PR and release

**Files:** `plugins/design-wicomm/evals/**`.

- [ ] **Step 1:** Rename eval folders to the new skill names; translate prompts and grading criteria; `ui-copy` evals keep PT-BR expected copy.
- [ ] **Step 2:** Update the eval runner constants (`SKILLS`, `PASTA` → `FOLDER`, …).
- [ ] **Step 3:** Full gate (all commands in repo `CLAUDE.md`) → green, output shown.
- [ ] **Step 4:** PR to `develop` (body: docs touched; reinstall note: skill names changed), merge by squash, release per `orquestracao:release` (`git push origin "${SHA}:refs/heads/main"`, `claude plugin marketplace update ichikawa-plugins`, `claude plugin update design-wicomm@ichikawa-plugins`).

### Task 4: `seguranca` → `security`

**Files:** `plugins/seguranca/**` → `plugins/security/**`, marketplace entry, repo `CLAUDE.md` gate path, root README section.

- [ ] **Step 1:** Branch from `origin/develop`; `git mv plugins/seguranca plugins/security`; rename per glossary (agents, commands, `rules/house.yaml`, `rules.md`, `format.md`, scripts).
- [ ] **Step 2:** Translate scripts (identifiers, messages, comments), tests, prose; Language rule; agents report "in the user's language".
- [ ] **Step 3:** `plugin.json` name `security`; marketplace entry; leftover grep.
- [ ] **Step 4:** `node --test plugins/security/scripts/tests/*.test.mjs` → pass; full gate → green.
- [ ] **Step 5:** PR, merge, release (`claude plugin update security@ichikawa-plugins`; note the old `seguranca` install must be removed).

### Task 5: `barra` → `prompt-bar`

**Files:** `plugins/barra/**` → `plugins/prompt-bar/**`, marketplace, gate path, README section.

- [ ] **Step 1:** Branch; `git mv`; rename files per glossary; translate identifiers (`svgDoDia` → `daySvg`, `CORES_NOITE` → `NIGHT_COLORS`, …), UI labels of its buttons (`Ficar ausente` → `Go away`, `Estou de volta` → `I'm back`, `Efeitos` → `Effects`), state file names (glossary), and the `barra.json` reader → reads `bar.json`, falling back to `barra.json` (removed in Task 8).
- [ ] **Step 2:** Translate tests; `claude plugin test plugins/prompt-bar` → pass; full gate green.
- [ ] **Step 3:** Leftover grep; PR (note `docs/imagens` stale: button labels changed), merge, release.

### Task 6: `stack`

**Files:** `plugins/stack/**`, README section.

- [ ] **Step 1:** Branch; rename skills/agents per glossary; translate all prose; Language rule; agents report "in the user's language"; remove "Adaptations in Portuguese" line in `plugins/stack/README.md`.
- [ ] **Step 2:** Update every `stack:<old>` reference repo-wide (orquestracao skills mention `stack:desempenho`, `stack:seguranca`, …).
- [ ] **Step 3:** Leftover grep; full gate green; PR, merge, release.

### Task 7: `orquestracao` → `orchestration` — code, CLI, state, tests

**Files:** `plugins/orquestracao/{lib,hooks,bin,tests,barra.json,.claude-plugin}` → `plugins/orchestration/...`, `docs/contratos.md` state sections.

**Interfaces:** Produces CLI `questions <command>` with the glossary's subcommands; state files and JSON keys per glossary (contract version 2: `id, title, case, ifUndecided, recommendation, session, item, createdAt, status: open|answered|dismissed, answer, answeredAt, read, via, updatedAt`); `bar.json` with English keys (`watchers`, `command`, `label`, `icon`, `order`, `counter`, `url`).

- [ ] **Step 1:** Branch; `git mv plugins/orquestracao plugins/orchestration`; `bin/perguntas` → `bin/questions`; rename hooks/lib/tests files and identifiers; translate messages, hook reminders and comments.
- [ ] **Step 2:** Translate tests with their assertions; `guardas-de-teste` → `test-guards` keeps its port-0 rule.
- [ ] **Step 3:** `node --test plugins/orchestration/tests/*.test.mjs` → pass.
- [ ] **Step 4:** Commit.

### Task 8: `orchestration` — skills, agents, rules; PR and release

**Files:** `plugins/orchestration/{skills,agents,rules.md}`, `prompt-bar` fallback removal.

- [ ] **Step 1:** Rename skills/agents per glossary; translate prose; Language rule; remove PT-BR for commits/PRs in `finish-branch` and the question format ("in plain words for an outsider" without a language); user-project paths `docs/planos` → `docs/plans`.
- [ ] **Step 2:** Update every `orquestracao:<old>` reference repo-wide (README, design-wicomm, stack).
- [ ] **Step 3:** Remove the `barra.json` fallback in `prompt-bar` (its test with it).
- [ ] **Step 4:** Leftover grep across the whole repo for old plugin/skill names; full gate green.
- [ ] **Step 5:** PR, merge, release (`orchestration`, `prompt-bar`).

### Task 9: Repo root

**Files:** `README.md`, `CLAUDE.md`, `.claude-plugin/marketplace.json` descriptions, `docs/contratos.md` → `docs/contracts.md`, `docs/terceiros.md` → `docs/third-party.md`, `docs/imagens/` → `docs/images/`, `docs/adr/*`, delete `docs/planos/`, new `plugins/orchestration/tests/language-rule.test.mjs`.

- [ ] **Step 1: Write the failing test** `language-rule.test.mjs`: for every `plugins/*/skills/*/SKILL.md`, `plugins/*/agents/*.md`, `plugins/*/commands/*.md` that is not report-only, assert it contains `Write every artifact in English`; assert no file under `plugins/` contains `PT-BR` outside the `ui-copy` skill and its evals.
- [ ] **Step 2:** Run → fails only where the rule is missing; fix those files; run → pass.
- [ ] **Step 3:** Translate README (drop the note "skills and messages are written in Brazilian Portuguese", UI labels now English), `CLAUDE.md`, marketplace descriptions, contracts (v2), ADRs; delete `docs/planos`; fix every link to renamed docs.
- [ ] **Step 4:** Leftover grep over the whole repo → only allowlist; full gate green.
- [ ] **Step 5:** PR, merge, release.

### Task 10: Operator's local skills (`~/.agents/skills`, outside the repo)

Operator approved (Q8). No PR: these live on the operator's machine. Back up first (`~/.claude/backups/local-skills-<date>`).

- [ ] **Step 1:** For each of `testes-enxutos`, `testes-de-tela`, `migrations-seguras`, `auditoria-de-clique`, `desempenho`, `seo-tecnico`, `fluxo-de-entrega`, `google-cloud`: if the repo has the same skill (glossary name), replace the local copy with the English one from the repo, keeping any local-only additions (diff first); otherwise translate in place.
- [ ] **Step 2:** Rename the folders per glossary (`fluxo-de-entrega` → `delivery-flow`) and fix the symlinks in `~/.claude/skills`; update the skill names cited in `~/.claude/CLAUDE.md` ("Our own skills" line).
