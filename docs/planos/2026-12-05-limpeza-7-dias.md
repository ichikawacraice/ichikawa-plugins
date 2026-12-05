# Limpeza automática de 7 dias (ICH-F67) — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

Desenho: dispensado — o brief da orquestradora (`~/.claude/ichikawa/briefs/ichikawa-plugins/2026-12-05-ICH-F67.md`) e o pedido do operador fixam prazo, "apagar", o que entra e o que nunca entra; as escolhas que sobraram estão em Decisões assumidas.

**Objetivo:** a batida diária que já existe (o `perguntas contar` da vigia, uma vez por dia) passa a **apagar** perguntas respondidas ou descartadas e itens em etapa final com mais de 7 dias, e o que só serve a eles, sem custo de token.
**Arquitetura:** um módulo novo `plugins/orquestracao/lib/limpeza.mjs` decide o que venceu e apaga; `estado.mjs` ganha a marca de numeração (o próximo id nunca volta) e perde o `arquivar` de 30 dias; o `cli.mjs` troca `arquivarUmaVezPorDia` por `limparUmaVezPorDia` e o `perguntas arquivar` manual chama a mesma limpeza.
**Stack:** Node ESM, `node:test`, `node:fs` síncrono.
**Branch:** `f67-limpeza-7-dias` a partir de `origin/develop`
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (o gate do orquestracao leva ~1 s; não há typecheck)

## Restrições globais
- Prazo: `DIAS_DE_LIMPEZA = 7` (constante nomeada em `limpeza.mjs`), contado de `atualizadoEm` da pergunta e de `entrega.em ?? atualizadoEm` do item.
- Data ilegível ou ausente, estado ou etapa desconhecidos: **fica** (nunca apaga o que não sabe datar).
- Nunca apaga: pergunta `aberta`; item fora de etapa final (`feito`, `parado`, `descartado`); `ausente.json`, `ausencias/`, `orquestradoras.json`, `siglas.json`, temas, `efeitos.json`, `papeis/`, `custo/sessoes/`, `guardados/`, `respostas-entregues/` (já se limpa sozinha em 1 dia).
- Não tocar em `hooks/inicio.mjs` nem `lib/ausencia.mjs` (área do ICH-F66).
- Teste só com `ICHIKAWA_HOME` temporário (o `beforeEach` do `orquestracao.test.mjs` já faz).
- Nada de `console.log`; erro de um arquivo não derruba a limpeza dos outros (mesmo padrão do `entregarRespostasPendentes`).

## Foco de revisão
- O próximo id depois de apagar tudo: `Q1300` apagado → a próxima pergunta nasce `Q1301`, não `Q1`.
- Duas sessões limpando ao mesmo tempo (a marca do dia é por máquina, mas a corrida existe): a marca de numeração nunca desce.
- Pergunta respondida pelo Inari há 6 dias e 23 h fica; com 7 dias e 1 h, sai.
- Item vivo há 90 dias fica, mesmo velho.
- O brief de um item vivo com mais de 7 dias fica.

## Decisões assumidas (*assumidas, a confirmar*)
- **Apagar, não mover** (o operador disse "limpar"). Custo se errado: o histórico de mais de 7 dias some de vez; o Inari mostra só os últimos 7 dias de entregues.
- Pergunta `respondida` com `lida: false` há mais de 7 dias também sai (a dona que não leu em 7 dias não volta). Custo: perde-se uma resposta nunca lida.
- `papeis/` e `custo/sessoes/` ficam: são marcas de sessão viva (papel de orquestradora, posição de leitura do transcript); apagar faria a orquestradora perder o papel ou recontar o custo. Juntos têm ~1,3 MB.
- Brief sai quando tem mais de 7 dias (mtime) **e** o nome não cita um item vivo (o rótulo `SIG-F<n>` no nome do arquivo).
- O nome do arquivo de marca do dia segue `arquivado-em.json` (já no contrato; só o sentido muda para "limpo em").

### Tarefa 1: a numeração não volta

**Risco:** sim — dado que não volta (id reusado mistura histórico, resposta e custo de registros diferentes)
**Depende de:** nenhuma
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/estado.mjs` (`criar`, novos `guardarNumeracao` e `maiorNumero`)
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs`

**Interfaces:**
- Produz: `export function maiorNumero(colecao, projeto): number` — o maior entre os arquivos da pasta, de `arquivo/` e a marca `numeracao/<colecao>/<projeto>.json` (`{ "maior": N, "em": ISO }`); 0 sem nada.
- Produz: `export function guardarNumeracao(colecao, projeto, agora = new Date()): number` — grava na marca `max(marca atual, maiorNumero)` (atômico, `gravarJson`) e devolve o valor; nunca grava valor menor que o da marca.
- `criar` passa a usar `maiorNumero` (comportamento igual quando não há marca).

- [x] **Passo 1: testes que falham** — `o número novo pula a marca de numeração mesmo sem nenhum arquivo`: grava `numeracao/perguntas/p.json` com `{"maior":1300}` → `estado.criar('perguntas','p',{}).id === 'Q1301'`. E `guardarNumeracao não desce`: cria Q1..Q3, `guardarNumeracao` → 3; apaga os três arquivos; grava marca `{"maior":10}` à mão; `guardarNumeracao` → 10 e a marca continua 10.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/orquestracao.test.mjs` → FAIL (`Q1` em vez de `Q1301`; `guardarNumeracao is not a function`)
- [x] **Passo 3: implementar** `maiorNumero` e `guardarNumeracao` em `estado.mjs`; `criar` usa `maiorNumero`.
- [x] **Passo 4: ver passar** — mesmo comando → todos passam.

### Tarefa 2: o que vence e a limpeza

**Risco:** sim — dado que não volta
**Depende de:** Tarefa 1
**Arquivos:**
- Criar: `plugins/orquestracao/lib/limpeza.mjs`
- Mudar: `plugins/orquestracao/lib/estado.mjs` (tirar `DIAS_DE_ENTREGAS`, `entregaVencida`, `arquivar`; exportar o que `limpeza.mjs` precisar, como `PREFIXO` e `PASTA_DO_ARQUIVO`)
- Mudar: `plugins/orquestracao/tests/orquestracao.test.mjs` (tirar o teste `arquivar move a entrega…`)
- Teste: `plugins/orquestracao/tests/limpeza.test.mjs` (novo, mesmo `beforeEach` de `ICHIKAWA_HOME` temporário)

**Interfaces:**
- Consome: `estado.guardarNumeracao`, `estado.projetos`, `estado.listar`, `estado.etapaFinal`, `estado.rotulo`, `estado.raiz`, `estado.pastaDe`.
- Produz:
  - `export const DIAS_DE_LIMPEZA = 7`
  - `export function perguntaVencida(p, agora = Date.now()): boolean` — `estado` em `respondida`/`descartada` e `agora - Date.parse(p.atualizadoEm) > 7 dias`; data ilegível → `false`.
  - `export function itemVencido(i, agora = Date.now()): boolean` — `etapaFinal(i.etapa)` e `agora - Date.parse(i.entrega?.em ?? i.atualizadoEm) > 7 dias`; data ilegível → `false`.
  - `export function limpar(agora = Date.now()): { perguntas: number, itens: number, custos: number, briefs: number, pedidos: number, avisos: number }` — por projeto: `guardarNumeracao` das duas coleções **antes** de apagar; apaga as perguntas e itens vencidos da pasta e de `arquivo/` (só arquivos `Q<n>.json`/`F<n>.json`); apaga `custo/<projeto>/F<n>.json` dos itens apagados nesta volta; apaga `briefs/*/*.md` com mtime > 7 dias cujo nome não contém o rótulo de nenhum item vivo (de qualquer projeto); apaga arquivos com mtime > 7 dias em `pedidos/` (raiz, `tomados/`, `falhos/`) e `avisos-de-area/`. Pasta `arquivo/` vazia é removida. Erro num arquivo vai ao `stderr` (`limpeza: <caminho>: <mensagem>`) e a volta segue.

- [x] **Passo 1: testes que falham** (um comportamento cada):
  - `vence só a pergunta respondida ou descartada com mais de 7 dias`: aberta de 30 dias, respondida de 6 d 23 h, respondida de 7 d 1 h, descartada de 8 d, respondida com `atualizadoEm` ilegível → `limpar` devolve `perguntas: 2` e sobram as outras três.
  - `vence só o item em etapa final com entrega de mais de 7 dias, também em arquivo/`: `execucao` de 90 d fica; `feito` com entrega de 8 d sai; `parado` sem entrega com `atualizadoEm` de 8 d sai; `feito` de 2 d fica; `arquivo/F9.json` (feito, 40 d) sai e a pasta `arquivo/` some.
  - `depois de apagar tudo o próximo id continua`: Q1..Q3 vencidas → `limpar` → `criar` dá `Q4`.
  - `custo e brief vão junto; o do item vivo fica`: custo de F1 (apagado) sai, de F2 (vivo) fica; brief `2026-11-01-<SIG>-F1.md` (mtime 8 d) sai, `2026-11-01-<SIG>-F2.md` (mtime 8 d, F2 vivo) fica, brief de 2 d fica (`<SIG>` = `estado.sigla('p')`; `utimesSync` para o mtime).
  - `pedidos e avisos velhos saem, os novos ficam`: `pedidos/tomados/a.json` e `avisos-de-area/x.json` com mtime de 8 d saem; os de 1 d ficam.
  - `nunca toca no que não é dela`: `papeis/x`, `custo/sessoes/x.json`, `ausencias/p/a.json`, `orquestradoras.json` com mtime de 30 d continuam.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/limpeza.test.mjs` → FAIL (`Cannot find module '../lib/limpeza.mjs'`, depois as afirmações)
- [x] **Passo 3: implementar** `limpeza.mjs`; tirar `DIAS_DE_ENTREGAS`, `entregaVencida` e `arquivar` de `estado.mjs` e o teste `arquivar move a entrega…`; o teste `o número novo pula o maior arquivado` fica. O `cli.mjs` ainda chama `estado.arquivar` até a Tarefa 3: troque `arquivarTudo` para chamar `limpar` já aqui só se a árvore não ficar verde de outro jeito.
- [x] **Passo 4: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → todos passam.

### Tarefa 3: a batida diária e o comando manual

**Risco:** não (só liga a Tarefa 2 no `contar` e no `arquivar`)
**Depende de:** Tarefa 2
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/cli.mjs` (`arquivarTudo`, `arquivarUmaVezPorDia` → `limparUmaVezPorDia`, o `cmd === 'arquivar'`, a linha do `AJUDA`)
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs` (os testes `contar arquiva…` e `perguntas arquivar…`)

**Interfaces:**
- Consome: `limpar(agora)` da Tarefa 2.
- `perguntas arquivar` imprime `apagados: N perguntas, M itens` e, se algum extra > 0, ` (mais C custos, B briefs, P pedidos, A avisos)` só com as partes > 0; nada apagado → `nada para limpar`. Linha da ajuda: `perguntas arquivar  apaga perguntas e entregues com mais de 7 dias (o contar faz uma vez por dia)`.

- [x] **Passo 1: ajustar os testes** — `contar limpa uma vez por dia`: entrega de 8 d some no primeiro `contar` e `arquivado-em.json` fica com a hora; com a marca de 1 h atrás, a segunda entrega de 8 d fica. `perguntas arquivar apaga de todos os projetos e diz quanto`: itens de 8 d em `Izanagi` e `WiControl` → `['apagados: 0 perguntas, 2 itens']`; de novo → `['nada para limpar']`.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/orquestracao.test.mjs` → FAIL nos dois
- [x] **Passo 3: implementar** em `cli.mjs`.
- [x] **Passo 4: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → todos passam.

### Tarefa 4: docs (a sessão que coordena)

**Risco:** não
**Depende de:** Tarefa 3
**Arquivos:** `docs/contratos.md` (tabela da pasta de estado, "Um arquivo por registro", contrato das perguntas: "ninguém apaga o arquivo" → só a limpeza apaga a não aberta de mais de 7 dias; seção "Arquivo." dos itens; `numeracao/`; `arquivado-em.json`), `README.md` da raiz e o do plugin onde citam arquivar/30 dias.

- [x] **Passo 1:** `grep -n "30 dias\|arquivo/\|arquivar\|ninguém apaga" docs/contratos.md README.md plugins/*/README.md` e corrigir cada um.

## Ondas
Onda 1: Tarefa 1 · Onda 2: Tarefa 2 · Onda 3: Tarefa 3 · Onda 4: Tarefa 4 (tudo em sequência: as três primeiras mexem em `estado.mjs`/`cli.mjs` e nos mesmos testes).

## Andamento
Tarefa 1: feita (onda 1, commit 28f1745, `node --test plugins/orquestracao/tests/*.test.mjs` → 238 pass, 0 fail; vermelho visto: 'Q1' !== 'Q1301')
Decisão: Tarefa 1 conferida por autorrevisão (44 linhas, sem apagar nada); o revisor vê a branch inteira no fim, junto com a limpeza — o risco de dado está na Tarefa 2 — custo se errado: um defeito de numeração só aparece na revisão final.
Decisão: os custos dos itens apagados vão junto, apesar da ressalva do Inari (aba Sessões perde o histórico de custo de mais de 7 dias) — o pedido é "limpar tudo" e custo órfão não tem item para mostrar — custo se errado: volta-se a guardar `custo/` numa linha da Tarefa 2.
Tarefa 2: feita (onda 2, commit 96127d9, executor; `node --test plugins/orquestracao/tests/limpeza.test.mjs` vermelho visto: ERR_MODULE_NOT_FOUND; revisada)
Tarefa 3: feita (onda 3, commit 96127d9, pela sessão que coordena; vermelho visto: 'nada para arquivar' ≠ 'apagados: 0 perguntas, 2 itens')
Decisão: Tarefas 2 e 3 num commit só — dividem `cli.mjs` e `orquestracao.test.mjs`, e a 2 sozinha deixa dois testes de cli vermelhos — custo se errado: não dá para reverter uma sem a outra.
Revisão (orquestracao:revisor) da Tarefa 2+3, corrigido no mesmo commit, cada um com teste que falhou antes:
- Crítico: a limpeza apagava o que o resumo da ausência ainda ia contar → com o modo ligado ou período pendente no projeto, o que é de `desde` em diante fica.
- Importante: o brief de item que continua no disco (parado, feito recente, JSON ilegível) era apagado → fica o brief de todo item que sobra.
- Menor: item reaberto e fechado vencia pela entrega antiga → conta a data mais nova.
- Menor: marca de numeração ilegível virava 0 → `guardarNumeracao` lança e a limpeza para antes de apagar.
Menor (adiado): `perguntas arquivar` agora apaga, mas o nome diz arquivar; um `perguntas limpar` com `--ver` (só conta) seria mais claro.
Menor (adiado): não há prévia (dry-run); a contagem antes/depois foi feita numa cópia (`cp -Rp`) da pasta real.
Tarefa 4: feita (commit 80219ce, `contratos.md` e `README.md`)
Contagem numa cópia de `~/.claude/ichikawa` (05/12, ~12:10 SP): perguntas 1296→349, itens 1259→411, briefs 565→374, pedidos 112→34; custo 230, avisos 7, papeis 88, ausencias 13 sem mudança; 17 MB→9,2 MB; a segunda rodada: `nada para limpar`; maior id de cada projeto igual antes e depois.
