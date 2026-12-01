---
name: ausente
description: Liga ou desliga o modo ausente do operador (`/ausente on`, `/ausente off`) e mostra o estado sem argumento. Só o operador liga e desliga, pelo comando; nenhuma sessão chama por conta própria.
argument-hint: on | off
disable-model-invocation: true
---

# Modo ausente

Argumento recebido: `$ARGUMENTS`

## Sem argumento

`perguntas ausente`: imprime o estado. Diga numa linha se está ligado e desde quando.

## `on`

1. `perguntas ausente on`.
2. Se esta sessão é a orquestradora: este turno é do operador, a última chance de abrir sessão sem a janela. Abra agora as donas dos itens sem dona, pela seção "Pedido novo" (`perguntas item listar`, "Na fila · sem dona"). Responda numa linha: quantas abriu e o que ficou na fila.
3. Outra sessão: confirme que ligou, numa linha.

## `off`

1. `perguntas ausente off`.
2. Se esta sessão é a orquestradora: siga já a seção "Na volta" da skill `orquestracao:orquestradora`, neste turno.
3. Outra sessão: diga que a orquestradora entrega o resumo na próxima mensagem dela.

## Qualquer outro argumento

Não rode nada. Diga que os valores são `on` e `off`.
