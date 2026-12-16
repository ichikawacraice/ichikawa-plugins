# `/seguranca:varrer`, níveis e relatório — plano de implementação

> **Para quem executa:** superpowers:executing-plans, nesta sessão. Passos com `- [ ]`.

**Objetivo:** varredura do repositório inteiro ou de um intervalo, com níveis leve/médio/forte, regras estáticas da casa, mapa da superfície, instalação das ferramentas e o relatório novo, também no `/seguranca:revisar`.

**Arquitetura:** scripts Node sem modelo montam tudo o que é determinístico (ferramentas, regras, mapa, alvo, lotes, marca) e devolvem JSON; os comandos (`varrer.md`, `revisar.md`) orquestram os agentes por nível e escrevem o relatório no formato único de `formato.md`.

**Stack:** Node ≥ 20 (só módulos nativos), `node --test`, Semgrep/Opengrep (YAML), gitleaks, TruffleHog, osv-scanner.

**Spec:** `docs/planos/2026-12-14-seguranca-varrer-design.md`

## Restrições globais

- Nada do repositório do cliente é executado; agentes só com `Read`, `Grep`, `Glob`.
- Valor de segredo nunca sai em stdout, relatório ou chat.
- Grava só em `.seguranca/` (com `.git/info/exclude`) e em `.git/seguranca/`.
- Semgrep sempre com `--metrics=off`.
- Lote: ≤ 25 arquivos e ≤ 150 KB. Confirmação antes da IA: forte, ou médio com > 10 lotes.
- Gancho: `revisar leve`. Manual: médio por padrão.

## Foco da revisão

- Repositório sem git remoto e sem `origin/*`: `varrer` sem escopo funciona (não precisa de base).
- `--desde ultima` sem marca: avisa e varre tudo, não falha.
- `--desde` com data anterior ao primeiro commit: usa a árvore inteira.
- Semgrep/osv-scanner ausentes: a seção sai "pulou" com o comando de instalar; o resto roda.
- Repositório grande (> 10 lotes no médio): pede confirmação, não sai gastando.

---

### Task 1: ferramentas e instalação

**Files:** Create `plugins/seguranca/scripts/ferramentas.mjs`; Test `plugins/seguranca/scripts/tests/ferramentas.test.mjs`

**Interfaces — Produces:** `conferirFerramentas(plataforma = process.platform): { nome, instalada, obrigatoria, instalar }[]` para `gitleaks`, `trufflehog`, `semgrep` (aceita `opengrep`), `osv-scanner`; CLI `node ferramentas.mjs` imprime o JSON. `instalar`: `brew install <f>` em darwin/linux; em win32 `winget install <id>` (gitleaks, trufflehog) e `pip install semgrep`/`winget install osv-scanner`. `temComando(nome)` exportada (sem shell).

- [ ] Teste: com `PATH` apontando para uma pasta com só `git` e `node`, todas saem `instalada: false` com o comando certo para `darwin` e para `win32`; com o PATH normal, `gitleaks` sai `true`.
- [ ] Implementar; teste verde.

### Task 2: regras estáticas da casa

**Files:** Create `plugins/seguranca/regras/casa.yaml`; Test `plugins/seguranca/scripts/tests/regras.test.mjs`

**Interfaces — Produces:** ids `casa-corpo-sensivel` (CASA-2), `casa-erro-cru` (CASA-5), `casa-appkey-front` (CASA-6), `casa-credencial-literal` (CASA-4), `casa-html-nao-literal`. A regra de rota sem sessão vem do mapa (Task 3), não do YAML.

- [ ] Teste (pula com aviso se `semgrep`/`opengrep` ausente): na fixture, `semgrep --config regras/casa.yaml --json --metrics=off` acha `casa-corpo-sensivel` em `clubeAutorizar.ts`, `casa-erro-cru` em `clubeAutorizar.ts`, `casa-credencial-literal` em `clients/clube.ts`; nada em `parcelas.ts`. A saída do JSON não contém o valor do segredo da fixture **depois** de passar por `resumirRegras` (Task 4).
- [ ] Escrever as regras; teste verde.

### Task 3: mapa da superfície

**Files:** Create `plugins/seguranca/scripts/superficie.mjs`; Test `plugins/seguranca/scripts/tests/superficie.test.mjs`; Modify `scripts/tests/fixture.mjs` (exporta também `montarFixtureNext(raiz)` com `pages/api/pedido.ts` sem sessão).

**Interfaces — Produces:** `mapearSuperficie(raiz): { stack: string[], entradas: { rota, metodos, publica, checaSessao, handler, declaradaEm }[] }`. `stack` ⊂ `vtex-io | next | express | supabase | cloud-functions`; vazio = não reconhecida. `checaSessao` é heurística: o arquivo do handler ou de um middleware da mesma cadeia contém `getShopperIdentity|vtexId|getAuthenticatedUser|VtexIdclientAutCookie|getUser\(|getSession\(|auth\(`.

- [ ] Teste: na fixture VTEX, `/_v/api/clube/authorize` sai `publica: true, checaSessao: false, metodos: ['POST'], handler: 'node/middlewares/clubeAutorizar.ts'` e `/_v/api/parcelas` sai `checaSessao: true`; na fixture Next, `pages/api/pedido.ts` sai com `stack: ['next']`; numa pasta só com `README.md`, `stack: []`.
- [ ] Implementar (VTEX: `service.json` → `index.ts` `method({ VERBO: [mw...] })` → import do mw); teste verde.

### Task 4: alvo, lotes e marca (`varrer.mjs`)

**Files:** Create `plugins/seguranca/scripts/varrer.mjs`; Test `plugins/seguranca/scripts/tests/varrer.test.mjs`; Modify `scripts/preparar.mjs` (exporta `diffCompleto`, `gitleaks`, `tirar`, `triagem`, `lerDiff`, `trufflehog`, `excluirDoGit`, `dataDeSaoPaulo`).

**Interfaces — Consumes:** Tasks 1–3. **Produces:** CLI `node varrer.mjs <leve|medio|forte> [--desde ultima|AAAA-MM-DD|<ref>] [--commits N]` → JSON `{ nivel, escopo, alvo: { de, ate, arquivos }, ferramentas, segredos[], regras[], dependencias[], superficie, lotes: { area, arquivos[] }[], confirmar: boolean, relatorio, marcaAnterior }`; `node varrer.mjs --marcar <nivel> <sha> <relatorio>` grava a marca. Marca em `.git/seguranca/ultima-varredura.json`: `{ leve?, medio?, forte? }`, cada um `{ sha, data, escopo, relatorio }`. `resolverDesde(raiz, valor, nivel)` exportada.

- [ ] Testes: `resolverDesde` com `ultima` sem marca → `null` + aviso; com marca de `forte` e pedido `medio` → sha do forte; com só marca `leve` e pedido `forte` → `null`; data → `git rev-list -1 --before`; `--commits 1` → `HEAD~1`. Repositório inteiro na fixture: `lotes` cobre os 5 arquivos de código, `confirmar` false no médio e true no forte; segredos sem valor; gitleaks de histórico só quando médio/forte sem escopo. Intervalo `--commits 1` com só o handler mudado inclui o `service.json` que o declara.
- [ ] Implementar; testes verdes.

### Task 5: níveis no revisar e gancho no leve

**Files:** Modify `scripts/preparar.mjs` (aceita `leve|medio|forte` como 1º argumento opcional; `relatorio` = `.seguranca/AAAA-MM-DD-<sha>-revisao-<nivel>.md`; inclui `regras` e `nivel` no JSON), `scripts/sozinho.mjs` (passa `leve`; regex do veredito `corrigir antes do (merge|deploy)`), testes existentes.

- [ ] Ajustar testes de `preparar` e `sozinho` aos nomes novos; teste novo: `preparar.mjs leve HEAD~1` traz `nivel: 'leve'` e `regras` com `casa-corpo-sensivel`.
- [ ] Implementar; gate do plugin verde.

### Task 6: formato, agentes e comandos

**Files:** Create `plugins/seguranca/formato.md` (o relatório do design, com a escala de criticidade e a regra do veredito), `agents/mapeador.md` (Opus), `agents/variantes.md` (Opus), `commands/varrer.md`; Modify `agents/revisor.md` e `agents/verificador.md` (criticidade 🔴🟠🟡⚪, modo repositório com lista de arquivos, recebem mapa e regras), `commands/revisar.md` (níveis e formato), `commands/*` passam a oferecer instalar (Q2) via `ferramentas.mjs`.

Roteiro por nível no `varrer.md`: leve = Sonnet `revisor` só em arquivos com regra/triagem, sem verificador; médio = `revisor` (Sonnet) por lote em paralelo + `verificador` (Opus) nos ≥ 7; forte = `mapeador` → `revisor` com `model: opus` por lote → `verificador` → `variantes` por achado confirmado. Ao terminar, `--conferir` no relatório e `varrer.mjs --marcar`.

- [ ] `claude plugin validate plugins/seguranca` passa.
- [ ] Teste estático: `formato.md` e os comandos citam os quatro níveis de criticidade e o nome de arquivo do relatório (um `readFileSync` + `match`).

### Task 7: docs e regressões com modelo

- [ ] `plugins/seguranca/README.md` (varrer, níveis, escopos, relatório, instalar), `README.md` da raiz.
- [ ] Rodar no caso real em `7545269`: `revisar leve 7545269^`, `varrer leve`, `varrer medio`; cada um acha a rota sem sessão e o plano do corpo. Medir tempo.
- [ ] Gate completo; commit; push; atualizar o corpo do #105.
