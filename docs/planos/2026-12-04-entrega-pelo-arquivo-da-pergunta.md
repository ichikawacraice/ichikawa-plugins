# Resposta entregue a partir do arquivo da pergunta (ICH-F62) — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

Desenho: dispensado — o pedido do Inari (aprovado pelo operador na INA-Q55) fixa o comportamento; a única escolha aberta, onde o vigia mora, está no ADR `docs/adr/2026-12-04-vigia-das-respostas-no-contar.md`.

**Objetivo:** uma resposta gravada direto em `perguntas/<projeto>/Q<n>.json` por qualquer programa (Inari, Painel, caixa) chega uma vez só à dona viva (senão à orquestradora), sem depender da página.
**Arquitetura:** a entrega sai do estado do arquivo: `respondida` + `lida: false` + `respondidaEm` há até 30 min + sem marca. A marca é um arquivo criado com `wx` em `respostas-entregues/<projeto>/` (só um processo ganha). Quem roda é o `perguntas contar`, que a barra já chama a cada 30 s em toda sessão; o Painel chama o mesmo depois de responder, para não esperar.
**Stack:** Node ESM (`node:test`), sem dependência nova.
**Branch:** `f62-entrega-pelo-arquivo` a partir de `origin/develop`
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (sem typecheck no orquestracao)

## Restrições globais
- O vigia **nunca grava** o arquivo da pergunta: o Inari grava por temp+rename e uma releitura-regravação nossa poderia apagar a resposta dele. A marca mora fora (`respostas-entregues/`).
- Janela de entrega = 30 min (`PRAZO_DA_ENTREGA_MS = 30 * 60_000`), a mesma do pedido (`PEDIDO_VALE_MS` da barra). Mais velha fica para `perguntas novidades`.
- Destino segue `destinoDaResposta` (inalterado). Sem destino: não marca, tenta na próxima volta.
- Ordem: marca (`wx`) antes do pedido — no máximo uma vez.

## Foco de revisão
- Duas sessões rodando `contar` ao mesmo tempo → um pedido só (teste com dois processos em paralelo).
- Resposta antiga (`lida: false` de antes do release) não é reentregue (teste da janela de 30 min).
- Operador responde de novo a mesma pergunta (novo `respondidaEm`) → nova entrega (chave = hash de `respondidaEm` + `resposta`).
- Campo desconhecido gravado pelo Inari continua no arquivo depois da entrega (o vigia não regrava).
- Sem sessão de destino agora, com sessão depois: entrega na volta seguinte.

## Decisões assumidas
- *assumida, a confirmar:* o vigia mora no `contar` (kit), não na barra nem no servidor do Painel. Custo se errado: latência de até 30 s pelo Inari (o Painel entrega na hora).
- *assumida, a confirmar:* a marca vence em 1 dia (apagada na própria volta). Custo: nenhum, a janela é 30 min.
- *assumida, a confirmar:* transição — servidor do Painel antigo ainda no ar grava o pedido direto e o `contar` novo pode entregar de novo a mesma resposta (dupla, não perda) até o Painel ser trocado pelo botão. Documentado no PR.

### Tarefa 1: módulo `respostas.mjs` e o vigia

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/lib/respostas.mjs`
- Mudar: `plugins/orquestracao/lib/pagina.mjs` (tirar `gravarPedido`, `destinoDaResposta`, textos, `entregarResposta`, `ehSessaoDoApp`; importar de `respostas.mjs`)
- Mudar: `plugins/orquestracao/tests/orquestracao.test.mjs:8` (importar `destinoDaResposta`, `entregarResposta` de `../lib/respostas.mjs`)
- Teste: `plugins/orquestracao/tests/respostas.test.mjs`

**Interfaces:**
- Produz (movidas sem mudança): `gravarPedido(tipo, sessao, texto, reserva)`, `destinoDaResposta(p, projeto, app, agora)`, `entregarResposta(p, projeto, resposta, app, agora)`.
- Produz: `PRAZO_DA_ENTREGA_MS = 1_800_000`; `PASTA_DAS_MARCAS = 'respostas-entregues'`; `chaveDaResposta(p): string` (sha256 de `` `${p.respondidaEm}\n${p.resposta}` ``, 16 hex); `entregarRespostasPendentes(agora = Date.now(), app = null): string[]` (rótulos `ICH-Q7` entregues).

- [ ] **Passo 1: testes que falham** em `respostas.test.mjs` (ICHIKAWA_HOME temporário por teste; `sessoes-do-app.json` fresco com a dona aberta, formato de `lerSessoesDoApp`):
  - `resposta gravada por outro programa chega à dona uma vez só`: um processo `node -e` à parte lê o Q1 aberto, grava `{...p, estado:'respondida', resposta:'pode', respondidaEm:<agora>, atualizadoEm, lida:false, campoDoInari:'x'}` em temp e renomeia; depois dois `node cli.mjs contar` em paralelo e um terceiro em seguida → `pedidos/` tem exatamente 1 arquivo, `tipo:'responder'`, `sessao` = dona, `texto` termina em `: pode`; Q1 ainda tem `campoDoInari:'x'` e `lida:false`.
  - `resposta de mais de 30 min não é entregue`: `respondidaEm` = agora − 31 min → `entregarRespostasPendentes()` devolve `[]`, sem pedido.
  - `lida, aberta ou descartada não é entregue`.
  - `sem destino não marca; com destino depois, entrega`.
  - `resposta nova à mesma pergunta entrega de novo`.
  - `marca de mais de 1 dia é apagada`.
- [ ] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/respostas.test.mjs` → FAIL (módulo não existe).
- [ ] **Passo 3: implementar** — mover as funções; `entregarRespostasPendentes` percorre `estado.projetos()` (nome `/^[\w.-]+$/`), `estado.listar('perguntas', projeto)`, filtra, calcula o destino (lê `app` uma vez, preguiçoso), cria `respostas-entregues/<projeto>/<id>-<chave>.json` com `flag:'wx'` (`EEXIST` = outro já entregou: pula) e chama `entregarResposta`. Limpeza: apaga marcas com `mtime` > 1 dia, na mesma volta. Erro de uma pergunta não para as outras (`stderr`).
- [ ] **Passo 4: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → PASS.

### Tarefa 2: quem chama o vigia

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/cli.mjs` (`contar`: depois de `consumirDaCaixa()`, `entregarRespostasPendentes()` em try/catch com `stderr`)
- Mudar: `plugins/orquestracao/lib/pagina.mjs` (`responder` e `consumirRespostasDaCaixa` deixam de chamar `entregarResposta`; `responder` chama `entregarRespostasPendentes()` depois de gravar; o `consumir` de `vigiarCaixa` chama os dois)
- Mudar: `plugins/orquestracao/tests/caixa.test.mjs`

- [ ] **Passo 1:** ajustar os testes de caixa: `rodar('contar')` depois da saída → 1 pedido para a dona; `novidades` sozinho → nenhum pedido.
- [ ] **Passo 2: ver falhar.**
- [ ] **Passo 3: implementar** as chamadas acima.
- [ ] **Passo 4: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → PASS.

### Tarefa 3: contrato versionado, ADR e docs

**Risco:** não
**Depende de:** Tarefa 2
**Arquivos:**
- Criar: `docs/adr/2026-12-04-vigia-das-respostas-no-contar.md`
- Mudar: `docs/contratos.md` (tabela; `perguntas/<projeto>/Q<n>.json` e `siglas.json` com **versão 1**, campos, estados, quem grava cada campo, regra de mudança incompatível; `respostas-entregues/`; `pedidos/`; caixa do Inari)
- Mudar: `README.md` (se o texto da entrega mudar)

- [ ] **Passo 1:** escrever; `grep` nos READMEs e no contrato pelo que mudou.

## Ondas
Onda 1: Tarefa 1 · Onda 2: Tarefa 2 · Onda 3: Tarefa 3

## Andamento
- Tarefa 1: feita (executor; conferida: `node --test plugins/orquestracao/tests/*.test.mjs` → 288/288).
- Decisão: o `id` lido do arquivo só vira nome de marca se casar `^Q\d+$` — o arquivo é gravado por outro programa — custo se errado: nenhum, id fora do formato nunca foi do kit.
- Decisão: o texto do pedido segue "resposta do operador pela página" mesmo quando veio do Inari — o hook `skill-no-pedido` reconhece a resposta por esse texto — custo: rótulo impreciso para respostas do Inari.
- Tarefa 2: feita (feita na sessão; o teste principal usa o `cli.mjs contar` de verdade em três processos).
- Tarefa 3: feita (ADR, contrato v1 da pergunta e do `siglas.json`, README da barra).
