# English everywhere — design

## Intent

Open the kit to the public (users outside Brazil, contributors, possible sponsors). Today the README is in English but plugin names, skill names, skill prose, agents, commands, code identifiers, tests and docs are in Brazilian Portuguese. Everything in the repository moves to English, and the skills instruct agents to write every artifact in English.

## Goals

- Every file in the repo is in English: plugin, skill, agent and command names; skill/agent/command prose; code identifiers, comments and messages; tests and fixtures; READMEs, `docs/contratos.md` (→ `docs/contracts.md`), ADRs, the repo `CLAUDE.md`, marketplace descriptions.
- All plugins are translated, including the ones the operator no longer uses (`orquestracao`, `stack`, `barra`): others may use them.
- Skills tell the agent: every artifact that becomes a file (code, identifiers, comments, docs, specs, plans, ADRs, skill names) is written in English.
- Skills carry **no** language rule for chat, commits or PRs: those follow the user's own instructions (their CLAUDE.md). Existing rules that force PT-BR there are removed.

## Non-goals

- The operator's personal `~/.claude/CLAUDE.md` and the local skills in `~/.agents/skills` (outside the repo).
- A public roadmap (later, as GitHub Issues/Discussions).
- New features or behavior changes.

## Anti-goals

- Broken tests or a plugin that stops loading after its PR.
- Mixed naming: the same concept named two ways across plugins.
- Machine-translation tone: skill prose must read as natively written, plain English, keeping each skill's intent and rules.

## Constraints

- Release after every PR merged into `develop` (repo CLAUDE.md); the gate must be green each time.
- `design-wicomm` is installed per project on the operator's machines: its renamed state file keeps reading the old name as a fallback (existing `ARQUIVO_ANTIGO` pattern). The three uninstalled plugins rename state files under `~/.claude/ichikawa` without migration.
- Tests read docs and skills by path (`readFileSync`): renames must update those paths.
- Installed users must reinstall after a plugin rename; the release notes / README say so.

## Approaches

- **A. One PR with everything:** fastest to open, unreviewable (~700 files), one failure blocks all.
- **B. One PR per plugin** (chosen): `design-wicomm` → `seguranca` → `barra` → `stack` → `orquestracao` → root (README, docs, CLAUDE.md, marketplace). Each PR translates names, prose, identifiers and tests of one plugin, passes the gate, ships a release. Cost: the README is mixed until the last PR.
- **C. Surface first, code later:** public sees English sooner, but every file is renamed twice.

Operator picked B.

## Decided

- A shared glossary (`docs/glossary.md`) maps every Portuguese name (plugin, skill, agent, command, state file, key identifier) to its English name before any PR; every PR follows it. Proposed: `orquestracao` → `orchestration`, `seguranca` → `security`, `barra` → `bar`; `stack` and `design-wicomm` keep their names.
- Paths the skills tell users to write in their own projects become English (`docs/planos` → `docs/plans`, etc.).
- Keep and translate the 2 ADRs in `docs/adr`; delete the 26 finished plans in `docs/planos` (history stays in git and PRs).
- Each PR updates the docs it touches (repo rule) and says whether `docs/imagens` (→ `docs/images`) screenshots became stale.

## Left to the builder

- Exact English names in the glossary (operator reviews it once).
- Order of files inside each plugin PR.
- Whether images with Portuguese UI text are re-shot or flagged stale.
