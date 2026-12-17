# Glossary — Portuguese → English names

Every translation PR follows this table. A name not listed here is translated literally, in plain English, and added here in the same PR.

## Concepts

| Portuguese | English |
|---|---|
| operador | operator |
| orquestradora | orchestrator |
| dona (de um item) | owner |
| item (`F<n>`) | item |
| pergunta (`Q<n>`) | question |
| sigla (`IZA`, `ICH`) | prefix |
| modo ausente | away mode |
| barra | bar |
| vigia | watcher |
| brief | brief |
| entrega | delivery |
| área (de outro) | area |
| casa (regras da casa) | house (house rules) |
| varrer / varredura | scan |
| tema | theme |
| peça (do kit) | component |
| base (do design system) | base |
| casco | shell |

## Plugins

| Today | English |
|---|---|
| `orquestracao` | `orchestration` |
| `seguranca` | `security` |
| `barra` | `prompt-bar` |
| `stack` | removed (see [`stack` (removed)](#stack-removed)) |
| — | `toolkit` (new) |
| `design-wicomm` | `design-wicomm` |

## `orchestration` (ex-`orquestracao`)

**Skills:** `adr` → `adr` · `auditoria-de-clique` → `click-audit` · `ausente` → `away` · `brainstorming` → `brainstorming` · `conhecer-projeto` → `explore-project` · `depurar` → `debug` · `dona` → `owner` · `entregar-branch` → `finish-branch` · `entrevistar` → `interview` · `executar-plano` → `execute-plan` · `migrations-seguras` → `safe-migrations` · `orquestradora` → `orchestrator` · `paralelizar-agentes` → `parallel-agents` · `planejar` → `plan` · `receber-revisao` → `receive-review` · `release` → `release` · `revisar` → `review` · `revisar-chamado` → `triage-issue` · `spec` → `spec` · `tdd` → `tdd` · `testes-de-tela` → `ui-tests` · `testes-enxutos` → `lean-tests` · `verificar-antes-de-concluir` → `verify-before-done`

**Skills removed from `orchestration` (2026-12-17), by replacement:** `brainstorming` → `superpowers:brainstorming` · `interview` → `mattpocock-skills:grilling` · `plan` → `superpowers:writing-plans` · `execute-plan` → `superpowers:subagent-driven-development` · `parallel-agents` → `superpowers:dispatching-parallel-agents` · `tdd` → `superpowers:test-driven-development` · `debug` → `superpowers:systematic-debugging` · `verify-before-done` → `superpowers:verification-before-completion` · `review` → `superpowers:requesting-code-review` · `receive-review` → `superpowers:receiving-code-review` · `finish-branch` → `superpowers:finishing-a-development-branch` + `toolkit:delivery-flow` · `release` → `toolkit:delivery-flow` · `adr` → `mattpocock-skills:domain-modeling` · `lean-tests`, `ui-tests`, `safe-migrations`, `click-audit` → `toolkit:<same name>`. Kept: `orchestrator`, `owner`, `away`, `explore-project`, `triage-issue`, `spec`.

**CLI launchers:** `bin/questions` (bash) and `bin/questions.cmd` (Windows PowerShell and cmd; it calls `node` on the same script).

**Agents:** `conserta-build` → `build-fixer` · `executor` → `executor` · `explorador` → `explorer` · `revisor` → `reviewer`

**CLI `perguntas` → `questions`.** Commands: `nova` → `new` · `responder` → `answer` · `descartar` → `dismiss` · `listar` → `list` · `novidades` → `updates` · `contar` → `count` · `vigiar` → `watch` · `etapa` → `stage` · `andamento` → `progress` · `area` → `area` · `entregar` → `deliver` · `ver` → `show` · `livres` → `free` · `resumo` → `summary` · `entregue` → `delivered` · `ajuda` → `help` · `papel` → `role` · `passar-papel` → `hand-off-role` · `sigla` → `prefix` · `arquivar` → `archive` · `item` → `item` · `custo` → `cost` · `ausente` → `away`

**Flags:** `--titulo` → `--title` · `--caso` → `--case` · `--se-nao` → `--if-undecided` · `--recomendacao` → `--recommendation` · `--sessao` → `--session` · `--projeto` → `--project` · `--todas` → `--all` · `--desfecho` → `--outcome` (`entregue|parcial|parado` → `delivered|partial|stopped`) · `--resultado` → `--result` · `--medido` → `--measured` · `--nao-medido` → `--not-measured` · `--proximo` → `--next` · `--sessao-id` → `--session-id` · `--feito` → `--done` · `--falta` → `--remaining` · `--arquivos` → `--files` · `--do-plano` → `--from-plan` · `--desde` → `--since` · `--ate` → `--until`; `--item`, `--pr`, `--json`, `--md` stay. Roles `orquestradora|nenhum` → `orchestrator|none`; stages `planejamento|execucao|revisao|pr|feito|parado|descartado` → `planning|execution|review|pr|done|stopped|dismissed`.

**Folders:** `lib`, `hooks`, `tests` keep names; `licencas` → `licenses`; `regras.md` → `rules.md`; `barra.json` → `bar.json`. Lib: `estado` → `state` · `sessoes` → `sessions` · `ausencia` → `away` · `custo` → `cost` · `limpeza` → `cleanup` · `respostas` → `answers` · `nuvem` → `cloud` · `caixa` → `inari-box`. Hooks: `inicio` → `session-start` · `comum` → `common` · `ausencia-na-volta` → `away-on-return` · `prioridade-de-fundo` → `background-priority` · `aviso-console-log` → `console-log-warning` · `varredura-entre-sessoes` → `cross-session-scan` · `formatar-editado` → `format-edited` · `leitura-grande` → `large-read` · `laco-sem-prazo` → `loop-without-deadline` · `sem-no-verify` → `no-no-verify` · `orquestradora-limpa` → `orchestrator-clear` · `orquestradora-limpa-na-mensagem` → `orchestrator-clear-on-message` · `orquestradora-nao-edita` → `orchestrator-no-edit` · `area-de-outro` → `others-area` · `modelo-da-dona` → `owner-model` · `dona-se-arquiva` → `owner-self-archive` · `novidades-das-donas` → `owner-updates` · `config-protegida` → `protected-config` · `pergunta-na-caixa` → `question-in-box` · `pergunta-no-painel` → `question-on-panel` · `segredo-em-arquivo` → `secret-in-file` · `segredo-sai` → `secret-leaves` · `sessao-com-codigo` → `session-with-code` · `skill-antes-do-passo` → `skill-before-step` · `skill-no-pedido` → `skill-on-request` · `subagente-no-modelo` → `subagent-model` · `custo-do-turno` → `turn-cost`. Tests follow (`guardas-de-teste` → `test-guards`, `mural` → `board`, `fila-no-inicio` → `queue-at-start`).

**State in `~/.claude/ichikawa` (contract v2, no migration):** folders `perguntas/` → `questions/` · `itens/` → `items/` · `arquivo/` → `archive/` · `numeracao/` (`{maior}`) → `numbering/` (`{max}`) · `papeis/` → `roles/` (markers `.visto|.arquivar|.limpeza-pendente|.limpeza` → `.seen|.archive|.clear-pending|.clear-warned`, `passagem.json` → `handoff.json`) · `pedidos/` → `requests/` · `custo/` → `cost/` (`sessoes/` → `sessions/`) · `avisos-de-area/` → `area-warnings/` · `respostas-entregues/` → `delivered-answers/`; files `siglas.json` → `prefixes.json` · `pastas.json` → `folders.json` · `orquestradoras.json` → `orchestrators.json` · `ausente.json` → `away.json` · `sessoes-do-app.json` → `app-sessions.json` · `sessoes-procuradas.json` → `sought-sessions.json` · `arquivado-em.json` → `archived-at.json` · `vigia-em.json` → `watched-at.json` · `importacao-da-nuvem.json` → `cloud-import.json`. Question keys: `titulo, caso, seNaoDecidir, recomendacao, sessao, estado (aberta|respondida|descartada), resposta, respondidaEm, lida` → `title, case, ifUndecided, recommendation, session, status (open|answered|dismissed), answer, answeredAt, read`. Item keys: `titulo, etapa, sessao, historico[{etapa,em}], andamento{feito,falta,em}, area{arquivos,em}, entrega{desfecho,resultado,medido,naoMedido,proximos,em}` → `title, stage, session, history[{stage,at}], progress{done,remaining,at}, area{files,at}, delivery{outcome,result,measured,notMeasured,next,at}`. The PR block `<!-- entrega-do-kit -->` (v1) → `<!-- kit-delivery -->` (v2). Env vars: `ORQUESTRADORA_LIMPA_EM` → `ORCHESTRATOR_CLEAR_AT` · `ICHIKAWA_FORMATAR` → `ICHIKAWA_FORMAT` · `ICHIKAWA_PRIORIDADE_NORMAL` → `ICHIKAWA_NORMAL_PRIORITY`. The Inari box (`caixa/`, `INARI_CAIXA`, the card fields) is Inari's format and stays.

**Paths in the user's project:** `docs/planos` → `docs/plans`; `docs/chamados` → `docs/issues`; `docs/adr` stays.

**Skill vocabulary written into the user's files:** executor statuses `FEITO|FEITO_COM_RESSALVAS|PRECISA_DE_CONTEXTO|TRAVADO` → `DONE|DONE_WITH_CONCERNS|NEEDS_CONTEXT|BLOCKED` · plan lines `Risco: sim/não` → `Risk: yes/no`, `Criar|Mudar|Teste` → `Create|Modify|Test`, `## Ondas` → `## Waves`, `## Desenho` → `## Design`, `Desenho: dispensado —` → `Design: skipped —` (`skill-before-step` and `questions item area --from-plan` still accept the `## Desenho` and `Criar|Mudar|Teste` of old plans) · click-audit findings `CLIQUE-NN` → `CLICK-NN` (`CRITICO|ALTO|MEDIO|BAIXO` → `CRITICAL|HIGH|MEDIUM|LOW`) · spec statuses `Rascunho|Em revisão|Aprovada|Implementada|Substituída` → `Draft|In review|Approved|Implemented|Superseded`, `Pendências:` → `Pending:` · question labels → **The case / If undecided / Recommendation**.

**`lean-tests` templates:** `modelos/` → `plugins/toolkit/skills/lean-tests/scripts/` (no longer `templates/`) · `testes-afetados.mjs` → `affected-tests.mjs` · `os-lentos.mjs` → `slowest.mjs` · `registro-de-leituras.mjs` → `read-log.mjs` · `registro-de-leituras.setup.mjs` → `read-log.setup.mjs` · `testes-afetados-pelo-registro.mjs` → `affected-tests-from-log.mjs`. Script `test:afetados` → `test:affected`; flags `--so-listar` → `--list-only`, `--pasta|--rodadas` → `--folder|--runs`; env vars `TESTES_VITEST` → `VITEST_COMMAND`, `SEM_REGISTRO_DE_LEITURAS` → `NO_READ_LOG`, `REGISTRO_DE_LEITURAS_DIR|RAIZ|COMMIT` → `READ_LOG_DIR|ROOT|COMMIT`; folders `.tempos/` → `.timings/`, `<git-common-dir>/registro-de-leituras/` → `<git-common-dir>/read-log/`; the test declaration `// o-filho-le: <glob>` → `// child-reads: <glob>`; entry keys `{teste, commit, caminhos, pastas, sempre, cega}` → `{test, commit, paths, folders, always, blind}`; selection reasons `no-diff|sem-registro|le:|lista:|subprocesso|registro-cego` → `in-diff|no-log|reads:|lists:|subprocess|blind-log`, postponed `caro|barril|filho` → `expensive|barrel|child`. A project that copied the old templates keeps them working; the log under the old folder is simply not read by the new ones (no log: the selector runs everything once).

## `stack` (removed)

The plugin is gone (2026-12-17). Its old Portuguese and English names map to the `toolkit` and its dependencies: `desempenho`/`performance` → `toolkit:performance` · `seo-tecnico`/`technical-seo` → `toolkit:technical-seo` · `google-cloud` → `toolkit:google-cloud` · `react` → `vercel-skills` (`react-best-practices`, `composition-patterns`) · `tailwind` → `tailwind-design-system` · `nextjs`, `vite`, `api`, `docs-atuais`/`current-docs` → `modern-web-guidance` · `postgres` → `supabase` · `seguranca`/`security` → Trail of Bits plugins · agents (`react-ts-reviewer`, `db-reviewer`, `security`, `performance`, `seo`, `docs`) have no replacement.

## `toolkit` (new)

Skills: `lean-tests`, `ui-tests`, `safe-migrations`, `click-audit`, `performance`, `technical-seo`, `delivery-flow`, `google-cloud` (the first four and `delivery-flow` came from `orchestration`: `testes-enxutos` → `lean-tests`, `testes-de-tela` → `ui-tests`, `migrations-seguras` → `safe-migrations`, `auditoria-de-clique` → `click-audit`, `release` + `entregar-branch` → `delivery-flow`). Folder `bin/codex.mjs` installs it on Codex.

## `prompt-bar` (ex-`barra`)

Files: `ceu.ts` → `sky.ts` · `fundo-dia.ts` → `day-background.ts` · `fundo-noite.ts` → `night-background.ts` · `logica.ts` → `logic.ts` · `paleta.ts` → `palette.ts` · `pedidos.ts` → `requests.ts` · `sessoes.ts` → `sessions.ts`; tests follow (`barra.test.tsx` → `prompt-bar.test.tsx`).

**`bar.json` keys (ex-`barra.json`):** `botoes` → `buttons` · `vigias` → `watchers` · `rotulo` → `label` · `comando` → `command` · `contador` → `counter` · `icone` → `icon` · `dica` → `hint` · `ordem` → `order`; `id` and `url` stay.

**State keys and values it writes:** `away.json` `ligado/desde/ate/por` → `on/since/until/by` · `theme.json` `tema: claro|escuro` → `theme: light|dark`, `em` → `at` · `app-theme.json` `ligado` → `on` · `effects.json` `efeitos: nenhum|poucos|completo` → `effects: none|some|full` (the button says `minimal|some|full`) · `requests/` `tipo: responder|abrir-sessao` → `type: reply|open-session`, `sessao` → `session`, `texto` → `text`, `criadoEm` → `createdAt`, `reserva` → `fallback`, subfolders `tomados/` → `taken/`, `falhos/` → `failed/`, the failed record `{pedido, motivo, falhouEm}` → `{request, reason, failedAt}` · `app-sessions.json` `lidoEm/por/sessoes` → `readAt/by/sessions` · `sought-sessions.json` `em/sessoes` → `at/sessions` · the `by` value `barra` → `prompt-bar`.

**Other:** env var `BARRA_SEM_ANIMACAO` → `PROMPT_BAR_NO_ANIMATION` · app scenes `noite-do-kit-<nível>` / `dia-do-kit-<nível>` → `kit-night-<level>` / `kit-day-<level>` · labels `Ficar ausente` → `Go away`, `Estou de volta` → `I'm back`, `Desligar céu` / `Ligar céu` → `Turn sky off` / `Turn sky on`, `Efeitos` → `Effects`, `ativo` → `active`. Since the orchestration PR, the old file names and keys are no longer read.

## `design-wicomm`

**Skills:** `acessibilidade` → `accessibility` · `aplicar-tema` → `apply-theme` · `atualizar-sistema` → `update-system` · `auditar-projeto` → `audit-project` · `critica-de-ui` → `ui-critique` · `novo-projeto` → `new-project` · `peca-do-kit` → `kit-component` · `plano-de-padronizacao` → `standardization-plan` · `revisao-de-arquitetura-de-ui` → `ui-architecture-review` · `textos-de-interface` → `ui-copy`

**Agents:** `auditor-de-padrao` → `pattern-auditor` · `critico-de-ui` → `ui-critic` · `designer`

**Commands:** `novo` → `new` · `estado` → `status` · `auditar` → `audit` · `padronizar` → `standardize` · `atualizar` → `update` · `barra-das-ias` → `ai-bar`

**Files:** `base/ANATOMIA.md` → `ANATOMY.md` · `base/CONVENCOES.md` → `CONVENTIONS.md` · `tema/` → `theme/` · `licencas/` → `licenses/` · `TERCEIROS.md` → `THIRD-PARTY.md`. The project state file is already English (`design/design-system.json`).

**Hooks:** `lembrete-de-design` → `design-reminder` · `valor-solto` → `loose-value`; tests follow (`achar-detector` → `find-detector`).

**Scripts:** `base-do-projeto` → `project-base` · `dados/` → `data/` · `densidade` → `density` · `estado` → `status` · `medir-contraste` → `measure-contrast` · `medir-deriva` → `measure-drift` · `lib/contraste` → `lib/contrast` · `lib/fonte` → `lib/source` · `lib/tema` → `lib/theme`. CLI verbs `estampar` → `stamp`, `atualizar` → `update`; flags `--densidade` → `--density` · `--pasta` → `--folder` · `--resolvido` → `--resolved` · `--tema` → `--theme` · `--idioma` → `--idiom` · `--de` → `--from`.

**Folders and files:** `modelos/` → `templates/` · `tema/logotipo/` → `theme/logo/` · `sobre-claro` → `on-light` · `sobre-escuro` → `on-dark` · `simbolo-sobre-claro` → `symbol-on-light` · `tema.json` → `theme.json` · `tema.tokens.json` → `theme.tokens.json` · `fixtures/temas/outro` → `fixtures/themes/other`. Old names `ANATOMIA.md`, `CONVENCOES.md`, `design/tema/` are still read as a fallback.

**Kept (persisted contracts in user projects and settings):** the keys of `design/design-system.json` (`pasta`, `visual`, `densidade`, `densidadePorRota`, `fontes`, `lembrete`, `valorSolto`, `bloqueio`, `guardas`, `pecas`, `revisoes`, `base`, `versao`), the plugin options `pasta_do_front` and `largura`, the density values `instrumento|site`, and the keys inside the theme data files.

**Files written into user projects:** the audit `docs/design/auditoria-*.md` → `docs/design/audit-*.md` (the old name is still found) · the plan `plano.md` → `plan.md` · `fatias/` → `slices/` (`E-entrada` → `E-entry`) · `plano-de-padronizacao-*.md` → `standardization-plan-*.md` · the critique file `*-critica.md` → `*-critique.md` and its line `Nota: N/30` → `Score: N/30` (`status` reads both) · the base frontmatter `versao:` → `version:` (the scripts read both) · anchors `#densidade` → `#density`, `#teto-da-critica` → `#critique-threshold`, `#gravar-a-critica` → `#saving-the-critique`. The reviews folder `docs/design/revisoes` stays (it's the default of the persisted `revisoes` key).

**Evals:** `evals/casos.mjs` → `evals/cases.mjs` (`--conferir` → `--check`; `PASTA` → `FOLDER`, `alvo.casa` → `target.match`, `sim`/`nao` → `yes`/`no`, `CONTEXTO` → `CONTEXT`) · case folders `<skill>--sim-NN`/`--nao-NN` → `--yes-NN`/`--no-NN` · grader `disparo.md` → `trigger.md`.

**Prose terms (base, skills and agents):** voz → voice · tom → tone · carimbo → badge · tinta → ink (text) / tint (fill) · degrau de tinta → tint step · chão → floor · peça → component · casco → shell · dobra → fold · faixa → band · trilha → breadcrumb (navigation) / track · trilho do percurso → journey rail · quadro → board · fita → strip · bandeja → tray · filete → hairline · régua → rule line · recorte → segment · arquétipo → archetype (Lista/Mesa/Editor/Entrada/Formulário → List/Desk/Editor/Entry/Form) · ateliê → atelier · guarda → guard · catraca → ratchet · fatia → slice · registro → registry · espera → placeholder (loading shape) / wait · desfecho → outcome · ressalva → caveat · teto da crítica → critique threshold · nota → score · cara de site → site feel · revisão de arquitetura → architecture review · recrítica → re-critique · Decisões ao operador → Decisions for the operator · Falta do sistema → Missing from the system · assumida, a confirmar → assumed, to confirm · editada no projeto → edited in project · igual à base → same as base · volta (verdict) → sent back · a nota é a porta → the score is the gate · ar (spacing) → padding / gap · `design/legado/` → `design/legacy/`.

**Kept in Portuguese (shared with `@wicomm/tokens`, `@wicomm/guardas`, the registry and `wicomm-atelie`):** rule IDs (`ACES-01`, `CASCO-05`, `MSG-07`…), component names (`PontoDaEtapa`, `TopoDaPagina`, `BarraDasIasNoNext`…), classes and tokens (`t-titulo`, `rounded-cartao`), guard names, voice values (`ok|espera|ruim|alheio|neutro`), the DESIGN.md frontmatter keys, the theme JSON keys and the atelier paths (`temas/<id>/`, `/atelie`). UI copy examples stay in PT-BR, the locale of Wicomm apps.

## `security` (ex-`seguranca`)

**Agents:** `mapeador` → `mapper` · `revisor` → `reviewer` · `variantes` → `variants` · `verificador` → `verifier`

**Commands:** `revisar` → `review` · `varrer` → `scan` · `varrer-loja` → `scan-store` · `ligar-no-repo` → `enable-in-repo` · `desligar-do-repo` → `disable-in-repo`

**Files:** `regras/` → `rules/` · `regras/casa.yaml` → `rules/house.yaml` · `regras.md` → `rules.md` · `formato.md` → `format.md` · scripts: `ferramentas` → `tools` · `preparar` → `prepare` · `regras` → `rules` · `sozinho` → `standalone` · `superficie` → `surface` · `varrer` → `scan` · `varrer-loja` → `scan-store`

**Levels:** `leve` → `light` · `medio` → `medium` · `forte` → `deep`

**Flags:** `--desde ultima` → `--since last` · `--commits` (same) · `--conferir` → `--check` · `--marcar` → `--mark` · `--sem-instalar` → `--no-install` · `--gancho-claude` → `--claude-hook` · `--ligar` / `--desligar` → `--enable` / `--disable`

**State in the analyzed repository:** `.seguranca/` → `.security/` (reports, `estado.json` → `state.json`) · `.git/seguranca/` → `.git/security/` (`ultima-varredura.json` → `last-scan.json`, `revisado-<sha>.json` → `reviewed-<sha>.json`, `avisou-gitleaks` → `warned-gitleaks`, `pre-push.mjs`, `plugin-root`) · pre-push marker `seguranca:pre-push` → `security:pre-push` (the old one is still recognized) · report names `-revisao-`/`-varredura-`/`-loja` → `-review-`/`-scan-`/`-store`

**Env vars:** `SEGURANCA_CLAUDE` → `SECURITY_CLAUDE` · `SEGURANCA_SEM_DEPENDENCIAS` → `SECURITY_SKIP_DEPENDENCIES` · `SEGURANCA_LOJA_PAUSA_MS` → `SECURITY_STORE_PAUSE_MS`

**Rule IDs (unchanged, so existing `nosemgrep:` and `.gitleaksignore` suppressions keep working):** `CASA-1`…`CASA-6`, `FRONT-*`, the Semgrep ids `casa-corpo-sensivel`, `casa-erro-cru`, `casa-credencial-literal`, `casa-appkey-front`, `casa-html-nao-literal` and the gitleaks id `credencial-em-constante`; only their messages are translated

**Report words:** `achado` → finding (`A<n>` → `F<n>`) · `criticidade` → severity (`crítica/alta/média/baixa` → `critical/high/medium/low`) · `confirmado/derrubado` → `confirmed/dismissed` · `lote` → batch · `laudo` → report · verdicts `corrigir antes do merge` → `fix before merge`, `corrigir antes do próximo deploy` → `fix before the next deploy`, `pode seguir` → `good to go`, `sem urgência` → `no urgency`

## State folder `~/.claude/ichikawa`

The folder keeps its name. Files: `ausente.json` → `away.json` · `ausencias/` → `absences/` · `tema.json` → `theme.json` · `tema-do-app.json` → `app-theme.json` · `efeitos.json` → `effects.json` · `perguntas/` → `questions/` · `itens/` → `items/` · `siglas.json` → `prefixes.json` · `pedidos/` → `requests/` · `respostas-entregues/` → `delivered-answers/` · `orquestradoras.json` → `orchestrators.json` · `sessoes-do-app.json` → `app-sessions.json` · `sessoes-procuradas.json` → `sought-sessions.json` · `arquivado-em.json` → `archived-at.json` · `vigia-em.json` → `watched-at.json` · `pastas.json` → `folders.json` · `importacao-da-nuvem.json` → `cloud-import.json` · `numeracao/` → `numbering/` · `custo/` → `cost/` · `avisos-de-area/` → `area-warnings/` · `briefs/` stays.

JSON keys inside these files are translated too (`titulo` → `title`, `seNaoDecidir` → `ifUndecided`, `estado: aberta|respondida|descartada` → `status: open|answered|dismissed`, …); versioned contracts bump to version 2.

## Repo root

`docs/contratos.md` → `docs/contracts.md` · `docs/imagens/` → `docs/images/` · `docs/terceiros.md` → `docs/third-party.md` · `docs/planos/` → deleted. ADRs: `2026-12-04-vigia-das-respostas-no-contar.md` → `2026-12-04-answer-watcher-in-count.md` · `2026-12-06-entrega-da-nuvem-pelo-pr.md` → `2026-12-06-cloud-delivery-through-the-pr.md`.
