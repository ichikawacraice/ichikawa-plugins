# Skill antes do passo — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

## Desenho

**Problema medido (01/12/2026, transcritos de 14 dias):** 314 planos escritos, 6 pela skill `planejar`; 172 lançamentos do `orquestracao:executor`, 11 pela `executar-plano`; `brainstorming` 3 vezes no total, `tdd` e `verificar-antes-de-concluir` nenhuma. As sessões fazem o passo pelo resumo de uma linha das regras e da skill `dona` e pulam o roteiro.

**Decisão (ICH-Q32, operador: "pode fazer", com brainstorming e depuração incluídas):** duas camadas.
1. **Texto:** `regras.md` e a skill `dona` dizem "chame a skill pela ferramenta Skill antes do passo; o resumo não substitui".
2. **Travas** (hook `skill-antes-do-passo`, PreToolUse), que leem o transcrito da sessão:
   - plano novo em `docs/planos/` sem `planejar` chamada → recusa;
   - plano novo sem `## Desenho`, sem a linha `Desenho: dispensado — <motivo>` e sem `brainstorming` chamada → recusa;
   - `orquestracao:executor` sem `executar-plano` chamada → recusa;
   - `git commit` de tipo `fix` sem `depurar` (ou `receber-revisao`) chamada → recusa.
3. **Lembrete no pedido** (hook `skill-no-pedido`, UserPromptSubmit): pedido com cara de bug lembra `depurar`; com cara de coisa nova, `brainstorming`. Só contexto, não segura nada (mesmo padrão do `lembrete-de-design`).

**Anti-objetivos:** travar `tdd` e `verificar-antes-de-concluir` (não há ferramenta clara onde travar); travar subagente; segurar a sessão quando o hook falha (erro deixa passar, como todo hook do kit).

---

**Objetivo:** a sessão chama a skill do kit antes do passo que ela cobre, e os passos de maior valor são travados por hook.
**Arquitetura:** um hook PreToolUse com `decidir(entrada, chamadas)` puro e um leitor do transcrito (`skillsChamadas`); um hook UserPromptSubmit só de lembrete; registro em `hooks.json`; texto nas regras e nas skills.
**Stack:** Node ESM, `node:test`.
**Branch:** `feat/skill-antes-do-passo` a partir de `origin/develop`
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (gate inteiro do plugin, ~4 s; não há typecheck)

## Restrições globais
- PT-BR nas mensagens; código e nomes como nos hooks vizinhos (`comum.mjs`: `lerEntrada`, `responder`, `rodar`).
- Hook com erro deixa passar (`rodar`). Sem `transcript_path`, ou ilegível → passa.
- Entrada com `agent_id` (ferramenta chamada de dentro de subagente) → passa.
- Skill conta como chamada quando o transcrito tem `"name":"Skill","input":{"skill":"orquestracao:<nome>"` (ou `"skill":"<nome>"`) ou `<command-name>/orquestracao:<nome></command-name>`. Texto solto com o nome da skill (regras, brief) **não** conta.

## Foco de revisão
- Reescrever um plano que já existe (Write sobre arquivo existente) não pode ser travado: andamento e correções acontecem o tempo todo.
- O nome da skill citado nas regras injetadas não pode contar como chamada (falso verde).
- `git commit -m "feat: ... fix ..."` não é commit de fix; `git commit -m "fix(barra): ..."` e `fix!:` são.
- Mensagem automática (`<cross-session-message`, `<side-sessions-event>`, `<task-notification>`) e comando com `/` não ganham lembrete.

## Decisões assumidas
- `receber-revisao` também libera commit `fix`: o conserto de achado de revisão já tem causa (o achado) — *assumida, a confirmar*. Custo se errado: fix de revisão sem depuração.
- Plano com `## Desenho` passa sem `brainstorming` na sessão: o desenho pode vir do brief da orquestradora ou de outra sessão — *assumida, a confirmar*. Custo: desenho copiado sem conversa.

### Tarefa 1: trava `skill-antes-do-passo`

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/skill-antes-do-passo.mjs`
- Teste: `plugins/orquestracao/tests/skill-antes-do-passo.test.mjs`

**Interfaces:**
- Produz: `skillsChamadas(transcriptPath: string): Set<string>` (nomes sem o prefixo `orquestracao:`; conjunto vazio se não lê); `decidir(entrada, chamadas: Set<string>): string | null` (motivo da recusa ou `null`). O `main` chama `responder('deny', motivo)`.

- [x] **Passo 1: testes que falham** (transcritos de fixture em `mkdtempSync`):
  - `skillsChamadas` acha `planejar` numa linha de tool_use `Skill` e `brainstorming` num `<command-name>/orquestracao:brainstorming</command-name>`; **não** acha `depurar` quando ele só aparece em texto (`"text":"... orquestracao:depurar ..."`).
  - Write de `docs/planos/2026-12-01-x.md` novo, sem `planejar` → motivo contém `orquestracao:planejar`.
  - Mesmo Write com `planejar`, conteúdo sem `## Desenho` e sem `brainstorming` → motivo contém `orquestracao:brainstorming` e `Desenho: dispensado`.
  - Com `planejar` e conteúdo com `Desenho: dispensado — bug de uma linha` → `null`; com `## Desenho` → `null`.
  - Write sobre plano que já existe (arquivo criado no tmp) → `null` mesmo sem `planejar`.
  - `Agent` com `subagent_type: 'orquestracao:executor'` sem `executar-plano` → motivo contém `orquestracao:executar-plano`; com → `null`; `subagent_type: 'orquestracao:explorador'` → `null`.
  - Bash `git commit -m "fix: x"`, `git commit -m 'fix(barra): x'`, `git commit -m "fix!: x"` sem `depurar` → motivo contém `orquestracao:depurar`; com `depurar` ou `receber-revisao` → `null`; `git commit -m "feat: fix x"` → `null`; heredoc com primeira linha `fix: x` → recusa.
  - Entrada com `agent_id` → `null`.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/skill-antes-do-passo.test.mjs` → FAIL (módulo não existe)
- [x] **Passo 3: implementar** — ler o transcrito inteiro (`readFileSync`), regex única com grupo do nome. Caminho do plano: `caminhoDe(entrada)` de `comum.mjs`, casa `/\/docs\/planos\/[^/]+\.md$/`, existe → passa. Mensagens dizem o que fazer: "chame `orquestracao:planejar` pela ferramenta Skill e escreva o plano pelo roteiro dela".
- [x] **Passo 4: ver passar** — mesmo comando → PASS
- [x] **Passo 5: commit** — `feat: trava o passo sem a skill do kit (plano, executor, fix)`

### Tarefa 2: lembrete `skill-no-pedido`

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/skill-no-pedido.mjs`
- Teste: `plugins/orquestracao/tests/skill-no-pedido.test.mjs`

**Interfaces:**
- Produz: `lembrete(prompt: string): string | null`. O `main` escreve `{hookSpecificOutput:{hookEventName:'UserPromptSubmit', additionalContext}}`.

- [x] **Passo 1: testes que falham:**
  - "o botão de salvar não funciona" → contém `orquestracao:depurar`; "deu erro no build", "o teste quebrou", "bug no carrinho" idem.
  - "quero criar uma tela de relatório", "e se a gente mudasse o fluxo", "pensa comigo", "nova função de exportar" → contém `orquestracao:brainstorming`.
  - Pedido com os dois tipos → contém os dois.
  - "ok, pode seguir", "/orquestracao:ausente on", texto com `<cross-session-message`, `<side-sessions-event>` ou `<task-notification>` → `null`.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/skill-no-pedido.test.mjs` → FAIL
- [x] **Passo 3: implementar** — duas regex largas (o custo de um lembrete a mais é uma linha). Texto: "Pedido com cara de bug: chame `orquestracao:depurar` pela ferramenta Skill antes de mexer no código." / "Pedido de coisa nova ou vaga: chame `orquestracao:brainstorming` pela ferramenta Skill antes do plano (pule só se o pedido já decide tudo e diga isso)."
- [x] **Passo 4: ver passar** — mesmo comando → PASS
- [x] **Passo 5: commit** — `feat: lembra depurar e brainstorming no pedido`

### Tarefa 3: registro, regras, skills e docs

**Risco:** não
**Depende de:** Tarefas 1 e 2
**Arquivos:**
- Mudar: `plugins/orquestracao/hooks/hooks.json`, `plugins/orquestracao/regras.md`, `plugins/orquestracao/skills/dona/SKILL.md`, `plugins/orquestracao/skills/orquestradora/SKILL.md`, `README.md`
- Teste: `plugins/orquestracao/tests/skill-antes-do-passo.test.mjs` (acrescenta os testes de texto)

- [x] **Passo 1: testes que falham:** `hooks.json` registra `skill-antes-do-passo` em `Write`, `Bash` e `Agent|Task`, e `skill-no-pedido` no UserPromptSubmit; `regras.md` contém `ferramenta Skill`; a `dona` contém `ferramenta Skill` e não tem mais a seta `` `orquestracao:planejar` → ``; o `README.md` cita os dois hooks.
- [x] **Passo 2: ver falhar.**
- [x] **Passo 3: escrever:**
  - `regras.md`, em "Qualidade", primeiro item: **Skill é chamada, não lembrada.** Passo que cita `orquestracao:<skill>` começa chamando a skill pela ferramenta Skill; o resumo aqui não substitui o roteiro. Pedido novo ou vago → `brainstorming`; bug → `depurar` antes de mexer; plano → `planejar`; executor → `executar-plano`; comportamento novo → `tdd`; "pronto" → `verificar-antes-de-concluir`. Hooks recusam plano sem `planejar`, executor sem `executar-plano` e commit `fix` sem `depurar`.
  - `dona`: as setas viram "chame `orquestracao:X` (ferramenta Skill)", nos passos de plano, execução, bug, tdd, verificação, revisão e entrega.
  - `orquestradora`, passo "Entenda antes de abrir": "chame `orquestracao:brainstorming` (ferramenta Skill)".
  - `README.md`, tabela de Hooks: as duas linhas novas; a frase "Seguram:" ganha o plano sem `planejar`, o executor sem `executar-plano` e o commit `fix` sem `depurar`.
- [x] **Passo 4: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → PASS
- [x] **Passo 5: commit** — `feat: regras e skills mandam chamar a skill antes do passo`

## Ondas

Onda 1: Tarefas 1, 2 · Onda 2: Tarefa 3

## Andamento

- Pré-voo: as Tarefas 1 e 2 não dividem interface; a 3 só registra os nomes dos arquivos.
- Tarefa 1: feita (onda 1, commit 975e5ae, node --test …/skill-antes-do-passo.test.mjs → 10/10)
- Tarefa 2: feita (onda 1, commit 2b93652, node --test …/skill-no-pedido.test.mjs → 16/16)
- Decisão: os testes da Tarefa 3 foram para `tests/skill-antes-do-passo-registro.test.mjs`, e não para o arquivo da Tarefa 1 — para eu escrever o texto enquanto a executora da 1 ainda usava o arquivo — custo: nenhum.
- Decisão: o texto da Tarefa 3 foi escrito antes do teste; o vermelho foi visto tirando só o `hooks.json` (2 de 4 falharam) — custo: os testes de texto (regras, dona, README) não foram vistos falhando.
- Decisão: a regex de pedido novo inclui "quero" — a própria skill `brainstorming` lista "quero que…" como gatilho — custo: lembrete a mais em pedido pequeno.
- Tarefa 3: feita (onda 2, commit 39b8f92, node --test plugins/orquestracao/tests/*.test.mjs → 200/200)
- Conferido à mão: contra o transcrito desta sessão, `skillsChamadas` acha `brainstorming planejar executar-plano ausente` e não acha `depurar` (só citado em texto); o executor passa.
- Autorrevisão: o hook lia o transcrito inteiro em todo Write e Bash; passou a ler sob demanda (commit 788d514, teste novo, 201/201).
