# Modo ausente — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

## Desenho

Aprovado pelo operador em 01/12/2026 (ICH-Q28: "Aprovo, escreve o plano").

**Intenção.** Com o operador fora, o app recusa `start_session` em turno que ele não escreveu (mensagem de outra sessão, nota de dona, evento): a janela "Allow Claude to start the session" fica sem ninguém para aceitar. A orquestradora precisa de sessão vazia para dar trabalho novo, então **no modo ausente a dona não se arquiva**: fica livre, e a orquestradora a limpa e passa o item novo. Quando o operador volta, recebe o resumo de tudo que aconteceu e as donas livres são arquivadas.

**Hoje** (`origin/develop` em `a5ea8fd`): só a casca. A barra grava `~/.claude/ichikawa/ausente.json`; `inicio.mjs` avisa "pergunte pela página"; o Painel mostra a faixa; a skill da orquestradora diz "não abra sessão nova". A dona sempre se arquiva (`skills/dona/SKILL.md`, passo 5.4). Ao desligar, a barra sobrescreve o `desde` com a hora do desligar: o período se perde.

**Objetivos**
1. O desligar guarda o período (`desde` do ligar, `ate` do desligar), por qualquer via.
2. Dona que termina com o modo ligado grava a entrega, deixa o worktree destacado na `origin/develop` e **fica livre** (não se arquiva).
3. Item que precisa de dona num turno sem o operador: a orquestradora pega uma dona livre que ela abriu, limpa a conversa (`clear_session`), ajusta título, modelo e esforço, grava a sessão no item e manda o brief. Limpeza recusada → manda o brief sem limpar, dizendo para esquecer o item anterior. Nenhuma livre → o item fica na fila e entra no resumo.
4. Na volta: a orquestradora de cada projeto entrega o resumo do período (fatos do `perguntas` e do `git`, texto dela), arquiva as donas livres e marca o período como entregue. Cobrança pelo início da sessão e pela primeira mensagem do operador até a marca existir (vale 7 dias).
5. `/ausente on|off` no chat, além da barra. O `on` dito na sessão da orquestradora abre, nesse turno do operador, as donas dos itens que estão na fila (a última chance de abrir sem a janela).
6. Turno escrito pelo operador durante a ausência (pelo celular, por exemplo) abre sessão normalmente.

**Não-objetivos.** Donas de reserva abertas no `/ausente on` (abordagem C; *assumida, a confirmar*: fica de fora até faltar dona livre na prática). Botão de ausente no Painel (hoje é só a faixa). Resumo desenhado como cartão no Painel. Estado `assumida` nas perguntas (as decisões assumidas seguem no texto das entregas).

**Anti-objetivos.** Arquivar dona no meio da ausência. Abrir sessão fora do turno do operador. A orquestradora se limpar sozinha no modo ausente: o kit antigo deixava, mas a sessão limpa não recebe as notas das donas até a próxima mensagem do operador (`skills/orquestradora/SKILL.md`, "Limpeza"), e isso desligaria o reaproveitamento a noite inteira.

**Abordagens**
- **A — limpar e reaproveitar a dona livre** (escolhida). Contexto limpo e modelo do item novo. Troca: `clear_session` só alcança sessão parada que **esta** sessão abriu, não fixada nem aberta na tela.
- **B — brief sem limpar.** Vale para qualquer sessão, mas o contexto do item anterior acumula e vaza. Fica como reserva da A.
- **C — donas de reserva no `/ausente on`.** Garante vaga, mas enche a barra lateral de sessões paradas. Fora por ora.

**O que fica a critério de quem constrói.** Texto exato das mensagens dos hooks e do resumo em Markdown, dentro dos campos fixados abaixo.

**Decisões assumidas (*a confirmar*)**
- O resumo lista as entregas do período (`resultado`, `proximos`) em vez de um estado `assumida` novo. Custo se errado: as decisões assumidas ficam espalhadas no texto das entregas.
- O período vale 7 dias para cobrança, como no kit antigo. Custo: ausência maior que isso perde o resumo cobrado (o comando ainda roda com `--desde/--ate`).
- `ausente.json` segue global (um operador, vários projetos); a marca de entregue é por projeto.
- "Entrou no tronco" lê `origin/develop` (sem `develop`, `origin/main`), `--first-parent`.

## Cabeçalho

**Objetivo:** modo ausente que reaproveita donas livres e entrega o resumo na volta.
**Arquitetura:** `lib/ausencia.mjs` concentra o período, as donas livres e o resumo (fatos); o CLI `perguntas ausente` expõe; um hook de entrada e o início da sessão cobram o resumo; as skills `dona`, `orquestradora` e a nova `ausente` levam o comportamento; a barra passa a guardar o período ao desligar.
**Stack:** Node ESM (`node:test`), mod TS da barra (`claude plugin test`).
**Branch:** `feat/modo-ausente` a partir de `origin/develop`.
**Verificação por tarefa:** o gate inteiro (degrau 0 do `CLAUDE.md`):

```bash
node --test plugins/orquestracao/tests/*.test.mjs
node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs
(cd plugins/contas && npm test)
claude plugin test plugins/barra
```

Sem typecheck no repositório.

## Restrições globais
- PT-BR em texto, nomes de função em português como o resto do `lib/`. Horários mostrados ao operador em SP (`horaSP` de `lib/pagina.mjs` ou o equivalente; ISO só no arquivo).
- Estado só em `ICHIKAWA_HOME` (`~/.claude/ichikawa`); nada grava no repositório do projeto. Gravação por `gravarJson` (escreve ao lado e renomeia).
- `git` por `execFileSync` com `timeout` e `killSignal: 'SIGKILL'`; branch validada por `/^[\w.][\w./-]*$/` antes de ir ao `git fetch`.
- Teste não toca o `~/.claude` real: `ICHIKAWA_HOME` em pasta temporária, como `orquestracao.test.mjs`.
- Sem bump de versão.
- Cada tarefa tem o seu arquivo de teste: duas tarefas da mesma onda nunca escrevem no mesmo arquivo.

## Foco de revisão
1. `ausente.json` antigo (`{ligado:false, desde}` sem `ate`) → nenhum período, nenhuma cobrança (não inventa período). Teste na Tarefa 1.
2. Desligar com o modo já desligado → não sobrescreve o período anterior. Teste na Tarefa 1 (lib) e Tarefa 4 (barra).
3. Sessão que é dona de item vivo **e** foi dona de item fechado → não é livre. Teste na Tarefa 1.
4. Período entregue em um projeto continua pendente no outro. Teste na Tarefa 1.
5. Repositório sem `origin/develop` ou sem rede → resumo sai com aviso, sem lançar. Teste na Tarefa 2.

## Tarefas

### Tarefa 0: medir o reaproveitamento no app

**Risco:** não
**Depende de:** nenhuma
**Arquivos:** só este plano (seção "Medição", ao fim)

Manual, pela sessão que coordena (o executor não tem as ferramentas do app). O `defaultMode` desta máquina é `auto`: o classificador decide cada `clear_session` e `archive_session`.

- [x] **Passo 1:** no turno do operador, `start_session` (`user_asked`, `fresh`, worktree, Haiku, título `ICH-teste · reaproveitar`) com o brief "responda OK e termine".
- [x] **Passo 2:** no turno acordado pela nota dela (`<side-sessions-event>`, não é turno do operador): `clear_session` nela; `set_session_model` para Sonnet; `set_session_title`; `SendMessage` "diga o seu modelo e se lembra do brief anterior, e termine".
- [x] **Passo 3:** anotar em "Medição": cada chamada passou ou foi recusada (texto da recusa), se a mensagem iniciou o turno, se a sessão limpa recebeu as regras do kit (início da sessão) e esqueceu o brief.
- [x] **Passo 4:** arquivar a sessão de teste.
- [x] **Passo 5:** se o `clear_session` for recusado fora do turno do operador, a Tarefa 6 troca o caminho principal para a abordagem B (brief sem limpar) e o resumo avisa o operador. Isso não muda as Tarefas 1–5.

### Tarefa 1: período e donas livres

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/lib/ausencia.mjs`
- Mudar: `plugins/orquestracao/lib/estado.mjs` (exportar `lerJson` e `gravarJson`, sem mudar o comportamento)
- Teste: `plugins/orquestracao/tests/ausencia.test.mjs`

**Interfaces:**
- Produz (em `ausencia.mjs`):
  - `ligar({ por, agora = new Date() }) → { ligado: true, desde, por }`: grava `ausente.json`. Já ligado: devolve o atual sem regravar.
  - `desligar({ por, agora = new Date() }) → { ligado: false, desde, ate, por } | null`: com o modo ligado, grava o período (`desde` = o do ligar, `ate` = agora); desligado ou sem arquivo, `null` e não grava nada.
  - `periodo() → { desde, ate } | null`: o último período desligado; `null` sem `ate` válido.
  - `pendente(projeto, agora = Date.now()) → { desde, ate } | null`: período com `ate` há ≤ 7 dias (`VALIDADE_MS`) e sem marca de entregue do projeto.
  - `marcarEntregue(projeto, { desde, ate }, agora = new Date()) → caminho`: grava `ausencias/<projeto>/<desde sem ':'>.json` com `{ periodo, entregueEm }`.
  - `donasLivres(projeto) → [{ sessao, itens: ['F7', …], ultimaEntrega }]`: sessões de itens em etapa final (`estado.etapaFinal`) que não são `sessao` de item vivo; ordem pela `entrega.em` mais recente primeiro.
  - `isoSP(data) → string`: ISO em SP sem milissegundos (`2026-12-01T21:00:00-03:00`), o mesmo formato da barra; `ligar` e `desligar` gravam com ele.

- [ ] **Passo 1: testes que falham** (`ausencia.test.mjs`, `ICHIKAWA_HOME` temporário):
  - `desligar guarda o período do ligar`: `ligar` às 21:00, `desligar` às 23:00 → `ausente.json` com `ligado:false`, `desde` 21:00, `ate` 23:00; `periodo()` devolve os dois.
  - `desligar com o modo já desligado não mexe no período`: segundo `desligar` → `null`, arquivo igual.
  - `ausente.json antigo sem ate não vira período`: arquivo `{"ligado":false,"desde":"…"}` → `periodo()` `null`, `pendente()` `null`.
  - `pendente some com a marca do projeto e só dele`: `marcarEntregue('a', p)` → `pendente('a')` `null`, `pendente('b')` igual a `p`.
  - `pendente vence em 7 dias`: `agora` = `ate` + 8 dias → `null`.
  - `dona livre: sessão de item fechado que não toca item vivo`: F1 feito (`sessao: local_a`), F2 feito (`local_b`), F3 em execução (`local_b`) → `[{ sessao: 'local_a', itens: ['F1'] }]`.
- [ ] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/ausencia.test.mjs` → FAIL, módulo não existe.
- [ ] **Passo 3: implementar** as funções acima em `ausencia.mjs`, lendo itens por `estado.listar('itens', projeto)`.
- [ ] **Passo 4: ver passar** — o mesmo comando, depois o gate → PASS.
- [ ] **Passo 5: commit** — `feat: modo ausente guarda o período e acha as donas livres`

### Tarefa 2: o resumo da ausência

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/ausencia.mjs`
- Teste: `plugins/orquestracao/tests/ausencia.test.mjs`

**Interfaces:**
- Consome: `periodo`, `donasLivres` (Tarefa 1).
- Produz:
  - `montarResumo({ projeto, desde, ate, repo, branch }) → { projeto, periodo, tronco: [{ sha, titulo, pr }], entregues: [{ id, titulo, desfecho, resultado, proximos, pr }], andaram: [{ id, titulo, de, para }], parados: [{ id, titulo, etapa, motivo }], semDona: [{ id, titulo }], reaproveitadas: [{ sessao, de: ['F7'], para: 'F9' }], perguntas: { abertas: [...], respondidas: [...] }, livres: [...donasLivres], avisos: [] }`
    - `tronco`: `git fetch -q origin <branch>` e `git log origin/<branch> --first-parent --since --until --format=%h%x09%s`; PR do último `(#N)` do título. `branch` padrão: `develop` se `origin/develop` existe, senão `main`. Falha do git → `avisos`, nunca lança.
    - `entregues`: itens com `entrega.em` dentro do período. `andaram`: vivos com linha de `historico` dentro do período (`de` = etapa anterior à primeira do período). `parados`: vivos sem movimento no período, `motivo` = `pergunta aberta ICH-Qn` quando há, senão `sem movimento`. `semDona`: vivos sem `sessao`.
    - `reaproveitadas`: item com `historico` de `planejamento` dentro do período cuja `sessao` já foi `sessao` de item anterior.
    - `perguntas`: criadas ou respondidas no período, do projeto.
  - `emMarkdown(resumo) → string`: título `## Enquanto você esteve fora — <projeto>`, linha do período em SP (`21:00 → 07:30 (SP)`; dia junto quando muda), e uma seção por campo, na ordem: Pede você (abertas + `semDona`), Entrou no tronco, Entregues, Andaram, Parados, Sessões reaproveitadas, Donas livres a arquivar, Avisos. Seção vazia some, exceto "Pede você", que diz "nada".

- [ ] **Passo 1: testes que falham:**
  - `resumo separa entregue, andou, parado e sem dona`: quatro itens com datas fixas dentro e fora do período → cada um no campo certo.
  - `resumo acha a sessão reaproveitada`: F1 feito com `local_a`; F2 com `planejamento` no período e `sessao: local_a` → `reaproveitadas: [{ sessao: 'local_a', de: ['F1'], para: 'F2' }]`.
  - `resumo sem git não lança`: `repo` numa pasta sem repositório → `tronco: []`, `avisos.length === 1`.
  - `resumo lê o tronco do repositório`: repositório temporário com remoto local (`git init --bare`), um commit `feat: x (#5)` dentro do período em `develop` → `tronco[0].pr === 5`.
  - `markdown mostra o período em SP e diz nada quando não pede você`: `desde` `2026-12-01T00:00:00Z` → contém `21:00`, contém `Pede você` e `nada`.
- [ ] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/ausencia.test.mjs` → FAIL, `montarResumo` indefinida.
- [ ] **Passo 3: implementar** `montarResumo` e `emMarkdown`.
- [ ] **Passo 4: ver passar** — o mesmo comando e o gate → PASS.
- [ ] **Passo 5: commit** — `feat: resumo do que aconteceu no modo ausente`

### Tarefa 3: `perguntas ausente`

**Risco:** não
**Depende de:** Tarefa 2
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/cli.mjs` (AJUDA, `OPCOES` com `md`, `desde`, `ate`; `cmdAusente`)
- Criar (teste): `plugins/orquestracao/tests/ausencia-cli.test.mjs`

**Interfaces:**
- Consome: Tarefas 1 e 2.
- Produz (linha de comando):
  - `perguntas ausente` → `ligado desde 21:00 (SP)` ou `desligado` (+ `· resumo pendente de 21:00 → 07:30` quando há).
  - `perguntas ausente on|off` → grava com `por: 'chat'`; imprime o estado novo. `off` sem modo ligado: `já estava desligado`.
  - `perguntas ausente livres [--json]` → uma linha por dona livre: `local_… · ICH-F7, ICH-F8`.
  - `perguntas ausente resumo [--md] [--desde ISO --ate ISO]` → JSON ou Markdown do período pendente (ou do informado). Sem período: erro `sem período: passe --desde e --ate`.
  - `perguntas ausente entregue` → marca o período pendente; sem pendente: `nada pendente`.

- [ ] **Passo 1: testes que falham** (pelo `main` do `cli.mjs`, como `orquestracao.test.mjs`): `ausente on` depois `ausente` imprime `ligado desde`; `ausente off` → `ausente resumo --md` começa com `## Enquanto você esteve fora`; `ausente entregue` → `ausente` não diz `resumo pendente`; `ausente resumo` sem período → lança com `sem período`.
- [ ] **Passo 2: ver falhar** → FAIL.
- [ ] **Passo 3: implementar** `cmdAusente` e ligar em `main` antes de `cmdPergunta`.
- [ ] **Passo 4: ver passar** → PASS no gate.
- [ ] **Passo 5: commit** — `feat: perguntas ausente liga, desliga e entrega o resumo`

### Tarefa 4: a barra guarda o período

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Mudar: `plugins/barra/hooks/logica.ts` (`textoDoAusente`), `plugins/barra/hooks/register.tsx` (`alternarAusente` passa o anterior), `plugins/barra/types/index.d.ts` (`Ausente` ganha `ate?: string`)
- Teste: `plugins/barra/tests/logica.test.ts`, `plugins/barra/tests/barra.test.tsx`

**Interfaces:**
- Produz: `textoDoAusente(ligado: boolean, agora: number, anterior?: Ausente): string` — ligando: `{ ligado: true, desde: <agora SP>, por: 'barra' }`; desligando com `anterior?.ligado && anterior.desde`: `{ ligado: false, desde: anterior.desde, ate: <agora SP>, por: 'barra' }`; desligando sem anterior ligado: `{ ligado: false, por: 'barra' }` (sem período).

- [ ] **Passo 1: testes que falham:** em `logica.test.ts`, `desligar guarda o desde do ligar e o ate`; em `barra.test.tsx`, o teste `ausente: o clique liga gravando o contrato, e o seguinte desliga` passa a afirmar `desde` igual ao do primeiro clique e `ate` igual à hora do segundo.
- [ ] **Passo 2: ver falhar** — `claude plugin test plugins/barra` → FAIL.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4: ver passar** — `claude plugin test plugins/barra` → PASS.
- [ ] **Passo 5: commit** — `fix: barra guarda o período do modo ausente ao desligar`

### Tarefa 5: cobrança do resumo

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/ausencia-na-volta.mjs`
- Mudar: `plugins/orquestracao/hooks/hooks.json` (UserPromptSubmit), `plugins/orquestracao/hooks/inicio.mjs` (linha do ausente)
- Criar (teste): `plugins/orquestracao/tests/ausencia-na-volta.test.mjs`

**Interfaces:**
- Consome: `pendente`, `estado.lerAusente`.
- Produz: `lembrarResumo(entrada) → string | null` (exportada de `ausencia-na-volta.mjs`): só com `papelDe(entrada.session_id) === 'orquestradora'` e `pendente(projeto)`; o texto manda rodar `perguntas ausente resumo --md`, escrever o resumo ao operador, arquivar as livres (`perguntas ausente livres`, conferindo cada uma em `list_sessions`) e fechar com `perguntas ausente entregue`.
- `inicio.mjs`: com o modo ligado, a linha atual ganha "dona que termina não se arquiva: fica livre para a orquestradora"; com resumo pendente e papel orquestradora, a mesma frase de `lembrarResumo`.

- [ ] **Passo 1: testes que falham:** `lembrarResumo` devolve texto com `perguntas ausente resumo` para a orquestradora com período pendente; `null` para sessão sem papel; `null` depois do `marcarEntregue`. `contexto()` com modo ligado contém `fica livre`.
- [ ] **Passo 2: ver falhar** → FAIL.
- [ ] **Passo 3: implementar** e registrar o hook no `hooks.json` (mesmo bloco UserPromptSubmit, `timeout: 10`).
- [ ] **Passo 4: ver passar** → PASS no gate.
- [ ] **Passo 5: commit** — `feat: orquestradora é lembrada do resumo da ausência na volta do operador`

### Tarefa 6: as skills

**Risco:** não
**Depende de:** Tarefa 0 (caminho principal A ou B), Tarefa 3 (comandos)
**Arquivos:**
- Criar: `plugins/orquestracao/skills/ausente/SKILL.md`
- Mudar: `plugins/orquestracao/skills/dona/SKILL.md` (passo 5.4 e passo 1), `plugins/orquestracao/skills/orquestradora/SKILL.md` (substitui a linha "Modo ausente" por uma seção), `plugins/orquestracao/regras.md` (linha **Entrega**)
- Criar (teste): `plugins/orquestracao/tests/ausencia-skills.test.mjs` (lê os textos por `readFileSync`)

Conteúdo fixado:
- **`ausente/SKILL.md`**: `disable-model-invocation: true`, `argument-hint: on | off`. Sem argumento: `perguntas ausente`. `on`: `perguntas ausente on`; se a sessão é a orquestradora, abre agora (turno do operador) as donas dos itens sem dona, pela seção "Pedido novo"; responde quantas abriu e o que ficou na fila. `off`: `perguntas ausente off`; se orquestradora, segue a seção "Na volta" já neste turno; senão, diz que a orquestradora entrega na próxima mensagem dela.
- **Dona, passo 5.4**: com o modo ausente ligado (o início da sessão diz, ou `perguntas ausente`), não se arquive: encerre os fundos, `git fetch origin && git switch --detach origin/develop`, `wrap_up` começando por `ICH-F7 entregue · livre (modo ausente)` e termine o turno. **Passo 1**: brief que diz "sessão reaproveitada" começa por `git status` limpo; com sujeira do item anterior, `git stash` e diga na entrega.
- **Orquestradora, seção "Modo ausente"**: (1) turno do operador abre sessão normalmente; (2) item que precisa de dona em turno que não é dele → `perguntas ausente livres` cruzado com `list_sessions {"linked": true}` (parada, não arquivada); escolha a de entrega mais recente; `clear_session` nela, `set_session_model`/`set_session_effort` pela tabela, `set_session_title` `ICH-F9 · <tema>`, `perguntas item etapa ICH-F9 planejamento --sessao <local_…>`, `SendMessage` com o brief + "sessão reaproveitada"; (3) limpeza recusada → o mesmo brief sem limpar, com "esqueça o item anterior"; (4) nenhuma livre → item na fila, sem cartão; (5) nada se arquiva; (6) não se limpe sozinha (motivo: as notas param de chegar); (7) só o operador liga e desliga o modo: `perguntas ausente on|off` roda só pela skill `/ausente`, nunca por iniciativa da sessão. Seção **"Na volta"**: `perguntas ausente resumo --md` → mensagem ao operador no formato de "Mensagem ao operador" (selos), começando por "Pede você"; arquivar cada livre (`archive_session`, conferindo que segue parada e sem item vivo); `perguntas ausente entregue`.
- **regras.md, Entrega**: "…grava a entrega e se arquiva (no modo ausente, fica livre para a orquestradora)".

- [ ] **Passo 1: testes que falham:** a skill `ausente` existe com `disable-model-invocation: true`; a `dona` cita `livre (modo ausente)` e `switch --detach`; a `orquestradora` cita `perguntas ausente livres`, `clear_session` e `perguntas ausente entregue`; `regras.md` cita `fica livre`.
- [ ] **Passo 2: ver falhar** → FAIL.
- [ ] **Passo 3: escrever os textos.** Se a Tarefa 0 mediu recusa do `clear_session`, inverta (2) e (3): brief sem limpar é o caminho principal, e o resumo diz quantas sessões foram reaproveitadas sem limpeza.
- [ ] **Passo 4: ver passar** → PASS no gate.
- [ ] **Passo 5: commit** — `feat: no modo ausente a dona fica livre e a orquestradora a reaproveita`

### Tarefa 7: documentação

**Risco:** não
**Depende de:** Tarefas 3–6
**Arquivos:**
- Mudar: `docs/contratos.md` (`ausente.json` com `ate`; `ausencias/<projeto>/<desde>.json` na tabela e com seção própria), `README.md` (seção do plugin orquestracao: `/ausente`, `perguntas ausente`, hook `ausencia-na-volta` na tabela de hooks; linha do botão da barra, ~264), `plugins/barra/README.md` (o desligar guarda o período)

- [ ] **Passo 1:** `grep -n -i "ausente" README.md docs/contratos.md plugins/barra/README.md` e atualizar cada menção que ficou velha.
- [ ] **Passo 2:** gate → PASS (testes que leem docs).
- [ ] **Passo 3: commit** — `docs: modo ausente com período, donas livres e resumo`

## Ondas
- Onda 1: Tarefas 0, 1, 4
- Onda 2: Tarefa 2
- Onda 3: Tarefas 3, 5
- Onda 4: Tarefa 6
- Onda 5: Tarefa 7

## Medição

Medido em 01/12/2026, sessão de teste ICH-F55 (Haiku), em turnos acordados pela nota dela (`<side-sessions-event>`, não do operador):

- `start_session` num turno submetido pela barra (resposta da página) foi **recusado**: "Start sessions only on the user's own words". A sessão saiu como card (`own_initiative`) e o operador a iniciou.
- `clear_session`: **passou**. A primeira chamada voltou sem veredito do classificador do modo `auto` (um hook acrescenta o rótulo `session` ao input); repetida com o input devolvido, limpou.
- `set_session_model` para Sonnet: **passou** sem pergunta.
- `SendMessage`: **entregue e iniciou o turno**; a sessão respondeu o eco já em `claude-sonnet-5-5`.
- Conclusão: o caminho A (limpar e reaproveitar) vale; o B segue só como reserva. A pegadinha do `clear_session` entrou na skill da orquestradora.

## Andamento
- Decisão: Tarefa 0 adiada para o próximo turno do operador — o turno que mandou executar veio pela página (mensagem de outra sessão), e nele o app recusa start_session — não bloqueia 1–5, só a 6.
- Decisão: isoSP com fuso fixo −03:00, como a barra (a executora usou Intl) — mesmo formato nos dois gravadores — custo: nenhum enquanto SP não voltar ao horário de verão.
- Tarefa 1: feita (onda 1, commit 78ff2df, node --test plugins/orquestracao/tests/*.test.mjs → 151/151)
- Tarefa 4: feita (onda 1, commit 082a24b, claude plugin test plugins/barra → 78/78)
- Decisão: "Pede você" traz toda pergunta aberta do projeto, não só as do período — quem volta precisa ver tudo o que o espera — custo: lista maior em projeto com pergunta velha esquecida.
- Tarefa 2: feita (onda 2, commit ff5ae7c, node --test plugins/orquestracao/tests/*.test.mjs → 156/156)
- Tarefa 3: feita (onda 3, commit c4aaf69, node --test plugins/orquestracao/tests/*.test.mjs → 166/166; perguntas ausente on/off/resumo --md rodado à mão)
- Tarefa 5: feita (onda 3, commit 01ced46, mesmo comando → 166/166)
- Decisão: Tarefa 6 escrita sem a Tarefa 0 — o texto já trata a recusa do clear_session na hora (brief sem limpar), então a medição só confirma — custo: se o clear_session for sempre recusado, toda reaproveitada leva o contexto antigo até ajustarmos o texto.
- Decisão: o caminho livre da dona entrou como passo 5.5 (o plano dizia 5.4; a numeração da skill mudou com a ICH-F54).
- Tarefa 6: feita (onda 4, commit 4a15274, node --test plugins/orquestracao/tests/*.test.mjs → 170/170)
- Tarefa 7: feita (onda 4, commit 259b108, mesmo comando → 170/170)
- Gate inteiro: orquestracao 170/170, design-wicomm 121/121, contas 257+1/0 falhas, barra 78/78.
- Tarefa 0: feita (ICH-F55, 01/12/2026): clear_session, set_session_model e SendMessage passaram fora do turno do operador; caminho A confirmado (ver "Medição").
