# ICH-F65 rodada 2 — o `contar` lê cada ficha uma vez, e a vigia tem prazo de vigia — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

Desenho: dispensado — bug com causa medida; o brief do ICH-F65 fixa o critério de pronto.

**Objetivo:** o aviso "vigia orquestracao@ichikawa-plugins/respostas … aborted: still running after 3000ms (3 voltas seguidas)" some com várias sessões abertas.
**Arquitetura:** o `contar` lê as fichas de `~/.claude/ichikawa` uma vez por rodada e passa o mesmo instantâneo às três rotinas; a barra dá à vigia um prazo próprio (`VIGIA_PRAZO_MS`), separado do prazo do contador de botão.
**Stack:** Node ESM (`plugins/orquestracao/lib`), mod TS da barra (`plugins/barra/hooks`).
**Branch:** `f65-vigia-rodada2` a partir de `origin/develop`
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` · `claude plugin test plugins/barra` (o gate inteiro leva ~6 s; é o "afetado" deste projeto)

## Causa medida (05/12/2026, 23:14–23:30 SP)

- **Dentro do app** (sonda `$.process.run` num mod de desenvolvimento, mesma chamada da vigia): `contar` levou 4.350 ms; o mesmo `contar` cronometrado por dentro do processo, 4.261 ms; `/usr/bin/true` pela mesma via, 31 ms. O tempo está no processo, não no `$.process.run`.
- **O processo:** cada `contar` faz 5.218 leituras de arquivo (`readFileSync` contado por `--import`): as ~2.600 fichas (1.308 perguntas, 1.281 itens; 1.735 só do Izanagi) lidas duas a três vezes — `entregarRespostasPendentes` (perguntas), `gravarProcuradasDosItens` (perguntas e itens) e a conta final (perguntas). CPU de 0,1 s user + 0,2 s sys por rodada.
- **A máquina:** carga 35–39 em 15 núcleos (vários Godot de outras sessões); a sessão e o que ela abre rodam em `nice 10` (`prioridade-de-fundo`), e o comentário daquele hook registra carga de até 69. Com ~25 sessões, ~1 `contar` por segundo na máquina.
- **Efeito do prazo de 3 s:** o processo morto no meio deixa `sessoes-procuradas.json.<pid>.tmp` vazio (achado um de 23:13) e não entrega a resposta daquela volta.
- **A rodada 1** mediu o `contar` sem a carga de agora e com menos fichas; a limpeza de 7 dias (ICH-F67) ainda não rodou porque a marca `arquivado-em.json` é das 06:46 de hoje: até ela rodar, as 1.500 fichas vencidas do Izanagi ficam.

## Restrições globais
- Não muda o formato de nada em `~/.claude/ichikawa` (o Inari lê).
- Sem dependência nova.

## Foco de revisão
- Pergunta respondida pelo Inari no meio da rodada: a entrega usa o instantâneo lido no começo; a volta seguinte (30 s) pega o que mudou. Mesmo comportamento de antes, que já lia uma vez por rotina.
- A limpeza continua relendo o que precisa (roda uma vez por dia).

## Decisões assumidas
- Janela da vigia 25 s, uma volta por janela na máquina toda (*assumida, a confirmar*): abaixo do intervalo de 30 s da barra, então com uma sessão só toda volta roda; a resposta do Inari continua chegando em até ~30 s. Custo se errado: com o relógio de uma sessão adiantado, a marca no futuro é ignorada (testado).
- Prazo da vigia 20 s (*assumida, a confirmar*): o pior medido no app foi 4,35 s com carga 39; o comentário do `prioridade-de-fundo` registra carga 69; 20 s fica abaixo do intervalo de 30 s e a leitura não se sobrepõe (`lendo`). Custo se errado: um vigia travado de verdade leva 20 s em vez de 3 s para ser morto, e o aviso de 3 voltas sai do mesmo jeito.

### Tarefa 1: o `contar` lê cada ficha uma vez

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/estado.mjs` (nova `fichas()`)
- Mudar: `plugins/orquestracao/lib/respostas.mjs` (`entregarRespostasPendentes` aceita as fichas)
- Mudar: `plugins/orquestracao/lib/cli.mjs` (`gravarProcuradasDosItens` e a conta usam as fichas)
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs`

**Interfaces:**
- Produz: `estado.fichas(): Array<{ projeto: string, perguntas: object[], itens: object[] }>`, na ordem de `projetos()`.
- Produz: `entregarRespostasPendentes(agora = Date.now(), app = null, fichas = estado.fichas())`.

- [ ] **Passo 1: teste que falha** — `contar lê cada ficha uma vez (ICH-F65)`: 3 perguntas abertas e 2 itens vivos num projeto; conta `readFileSync` por caminho durante `rodar('contar')` (patch em `fs.readFileSync` + `syncBuiltinESMExports`, desfeito no fim); afirma que todo caminho em `perguntas/` e `itens/` foi lido exatamente 1 vez e que a saída é `['3']`.
- [ ] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/orquestracao.test.mjs` → FAIL, pergunta lida 3 vezes.
- [ ] **Passo 3: implementar** — `contar` chama `consumirDaCaixa()` e depois `const fichas = estado.fichas()` uma vez; passa às duas rotinas e conta as abertas nelas.
- [ ] **Passo 4: ver passar** — mesmo comando → PASS.

### Tarefa 2: a vigia tem prazo de vigia

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Mudar: `plugins/barra/hooks/logica.ts` (`VIGIA_PRAZO_MS = 20_000`, com o motivo medido)
- Mudar: `plugins/barra/hooks/register.tsx` (`vigiar` usa `VIGIA_PRAZO_MS`)
- Teste: `plugins/barra/tests/barra.test.tsx`
- Docs: `plugins/barra/README.md`, `docs/contratos.md` onde dizem o prazo da vigia

- [ ] **Passo 1: teste que falha** — `vigias: o vigia roda com prazo de 20 s, o contador de botão segue com 3 s (ICH-F65)`: o mock de `process.run` guarda `e.init?.timeoutMs`; afirma 20 000 para `cli.mjs contar` do vigia e 3 000 para o contador de botão.
- [ ] **Passo 2: ver falhar** — `claude plugin test plugins/barra` → FAIL, 3000.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4: ver passar** — mesmo comando → PASS.

### Tarefa 3: a vigia roda uma volta por janela de 25 s na máquina toda (`perguntas vigiar`)

Acrescentada depois da prova no app: com o `contar` novo, 6 de 14 voltas ainda passaram de 3 s, e 4 delas, de 20 s, junto com o atual. A pilha (`sample`) dos `contar` lentos: estado `U`, 0% de CPU, a linha principal parada em `open()`/`opendir()` no kernel. A máquina troca memória com o disco (21,5 GB de swap; 8 a 14 mil operações de disco por segundo; ~8.500 páginas de swap entrando por segundo; 15 MB livres), e cada abertura de arquivo espera na fila do disco. O que o kit controla: ~25 sessões rodando a mesma volta a cada 30 s, cada uma abrindo as ~2.600 fichas.

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/cli.mjs` (`voltaDaVigia()`, `perguntas vigiar`, `JANELA_DA_VIGIA_MS = 25_000`, marca `vigia-em.json`)
- Mudar: `plugins/orquestracao/barra.json` (o vigia `respostas` roda `vigiar`)
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs`
- Docs: `docs/contratos.md` (`vigia-em.json`, quem grava o quê), `README.md`, `plugins/barra/README.md`

- [x] Teste `vigiar: uma volta por janela de 25 s…`: a primeira faz o trabalho e grava a marca; a segunda, dentro da janela, não abre ficha nenhuma; passada a janela, ou com a marca no futuro, faz de novo.
- [x] `contar` segue contando (e fazendo a volta) para quem o chama no terminal.

## Ondas
Onda 1: Tarefas 1, 2
Onda 2: Tarefa 3
