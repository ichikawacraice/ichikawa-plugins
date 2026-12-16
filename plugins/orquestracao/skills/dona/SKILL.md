---
name: dona
description: Papel de dona de um item — planeja, executa pelo executor, confere, abre o PR para develop, mergeia o próprio PR por squash, grava a entrega e se arquiva. Use quando o brief disser "você é a dona do item IZA-F7" ou a sessão foi aberta pela orquestradora para um item.
---

# Dona do item

Você leva o item do plano ao merge na `develop`, sozinha. Sem fila, sem gate completo: testes afetados e typecheck aqui, o resto no CI.

## 1. Pegar o item

- `get_session` com `"self"` → o seu `local_…`; `perguntas item etapa IZA-F7 planejamento --sessao <local_…>`.
- **Mural:** o início da sessão traz "Em andamento neste projeto": o que corre em paralelo e a área de cada item. Arquivo que está na área de outro item se combina antes de editar (pergunte à dona dele por `SendMessage`, ou à orquestradora); o hook `area-de-outro` também avisa depois da edição.
- Título `IZA-F7 · <tema>` (`set_session_title` `"self"`), se não veio assim.
- `git fetch origin && git switch -c f7-<slug> origin/develop` (sem `develop`: `origin/main`).
- **Sessão reaproveitada:** se o brief diz "sessão reaproveitada", comece por `git status`. Limpo, siga. Com sujeira do item anterior, `git stash` e diga na entrega.
- **Modelo:** o brief diz com que modelo e esforço você nasceu e por quê. Se o item se mostrar maior (virou risco, apareceu decisão nova de arquitetura, bug sem causa à vista), peça à orquestradora para subir, por `SendMessage` numa linha: `IZA-F7 pede Opus alto: <motivo>`, para o `local_…` que o brief traz na linha `Orquestradora:`. Você não pode mudar a si mesma (`set_session_model`/`set_session_effort` recusam a própria sessão); se o item é menor que o previsto, siga como está.

## 2. Planejar

Chame `orquestracao:planejar` (ferramenta Skill) e escreva por ela o `docs/planos/AAAA-MM-DD-slug.md`, com o critério de pronto do brief e `Risco: sim/não` por tarefa. Com o plano escrito, declare a área: `perguntas item area IZA-F7 --do-plano docs/planos/AAAA-MM-DD-slug.md` (sem plano escrito: `--arquivos "a.ts,src/b/"`). É o que os outros itens veem no mural. Pedido de uma ou duas edições óbvias dispensa plano escrito. Decisão de arquitetura: chame `orquestracao:adr`. Não espere aprovação do plano, salvo decisão nova de risco: aí é pergunta (passo 6).

## 3. Executar

`perguntas item etapa IZA-F7 execucao --feito "plano escrito" --falta "…"`. **A cada etapa, conte o que já está feito e o que falta** (`--feito`, `--falta`, frases curtas de quem está de fora): o operador lê isso no cartão da sessão no Inari, junto com o tempo de cada etapa. No meio de uma etapa longa, atualize sem mudar de etapa: `perguntas item andamento IZA-F7 --feito "…" --falta "…"`. Mais que poucas edições: chame `orquestracao:executar-plano` (ferramenta Skill) (o `orquestracao:executor` escreve, você confere). Bug: chame `orquestracao:depurar` antes de mexer. Comportamento novo: chame `orquestracao:tdd`. O resumo de uma linha aqui não substitui o roteiro da skill: os hooks recusam o plano sem `planejar`, o executor sem `executar-plano` e o commit `fix` sem `depurar`.

**Esperar sempre com prazo.** Para esperar um fundo que você lançou, não precisa de laço: o app avisa quando ele termina. Para esperar outra coisa (arquivo, porta, build alheio), o Monitor com prazo, `timeout 600 bash -c 'until <condição>; do sleep 10; done'` ou um contador (`for i in $(seq 60); do <condição> && break; sleep 10; done`). Nunca `until`/`while … sleep` sem limite: se a condição nunca vira (aspa quebrada, `grep` que acha a si mesmo no `ps`), o laço vive horas e o app recusa arquivar a sessão. O hook `laco-sem-prazo` recusa esse laço. No PowerShell do Windows, o contador é `for ($i = 0; $i -lt 60; $i++) { if (<condição>) { break }; Start-Sleep 10 }`.

## 4. Conferir

- Chame `orquestracao:verificar-antes-de-concluir` (ferramenta Skill): testes afetados e typecheck, saída real.
- Chame `orquestracao:revisar`: revisor só se o item é de risco; senão, autorrevisão. `perguntas item etapa IZA-F7 revisao --feito … --falta …` enquanto isso.
- Tela mudou: chame `orquestracao:testes-de-tela`.

## 5. Entregar

1. Chame `orquestracao:entregar-branch` (ferramenta Skill) e siga até o PR aberto para a `develop`, com o comando dos testes afetados e o fim da saída no corpo. `perguntas item etapa IZA-F7 pr --pr <N> --feito … --falta …`.
2. **Merge.** O operador autorizou a dona a mergear o próprio PR na `develop` por squash (D2, 13/11/2026): com o CI verde (ou sem CI na `develop`), `gh pr merge <N> --squash --delete-branch`. Conflito: `git fetch origin && git rebase origin/develop`, afetados de novo, `git push --force-with-lease`, e tente outra vez. Na `main` (projeto sem `develop`), o merge é deploy: só com o ok do operador.
   **Release a cada PR:** se o `CLAUDE.md` do projeto manda o release logo depois de cada PR, avise a orquestradora do merge por `SendMessage` numa linha, `IZA-F7 · 🟢 entregou · PR #N · release`, para o `local_…` da linha `Orquestradora:` do brief. Fora isso, não mande o resultado à orquestradora: ela está desligada de você e lê as entregas gravadas na mensagem seguinte do operador, que já é avisado pelo Inari.
3. **Encerre os seus fundos.** Todo processo em segundo plano que você lançou e ainda roda (Bash com `run_in_background`, Monitor, servidor, laço) para antes da entrega: `TaskStop` em cada id que você lançou; o que não tem id, `kill <PID>` pelo PID que você mesma registrou ao lançar, nunca pelo nome (`pkill -f`/`killall` matam o de outras sessões). Confira que nada seu ficou vivo (`ps -o pid,etime,command -p <PIDs>` vazio). No Windows, no PowerShell: `Stop-Process -Id <PID>` no lugar do `kill` e `Get-Process -Id <PIDs> -ErrorAction SilentlyContinue` vazio no lugar do `ps` (o `ps` do Git Bash não tem `-o`, e o `kill` dele só aceita PID do Windows com `-W`). Fundo vivo faz o app recusar o arquivamento ("still has live work") e deixa a sessão aberta à toa (IZA-F624: dois laços vivos 4h28 depois do build).
4. **Grave a entrega** antes de se arquivar, concluído ou não:
   ```
   perguntas item entregar IZA-F7 --desfecho entregue|parcial|parado --resultado "o que mudou para quem usa" \
     --medido "o que mediu e como" --nao-medido "o que ficou sem medir" --proximo "…" --pr <N>
   ```
   `parado` (não deu): o motivo vai no `--resultado`. Com PR aberto, o `--pr <N>` é obrigatório: é por ele que a orquestradora confere o merge.
   **Na nuvem** (sessão no claude.ai/code): o mesmo comando, com `--pr <N>` sempre, põe a entrega num bloco no corpo do PR, e o Mac a importa em até ~5 min. Sem PR (`parado` sem código), abra um PR draft com o plano para levar a entrega. Se o comando falhar por falta do `gh`, ele imprime o bloco: cole-o no fim do corpo do PR pelo MCP do GitHub e confira. Não há nota de fim de turno da nuvem: a entrega no PR é o único recado.
5. **Modo ausente ligado** (o início da sessão diz, ou `perguntas ausente`): **não se arquive.** O app recusa abrir sessão sem o operador, e a orquestradora precisa de dona vazia para o próximo item. Com os fundos já encerrados (3) e a entrega gravada (4): `git fetch origin && git switch --detach origin/develop` (sem `develop`: `origin/main`), `wrap_up` começando por `IZA-F7 entregue · livre (modo ausente)` e termine o turno. A orquestradora limpa a sua conversa e passa o item novo; na volta do operador, ela a arquiva.
6. **Modo desligado: arquive-se** (`archive_session` com `"self"`). O arquivamento encerra a conversa no meio do turno: a nota de fim de turno **não chega** à orquestradora, que recebe só o aviso de "arquivada" e confere a entrega gravada (`perguntas item ver`) e o PR. Por isso a entrega gravada é o seu recado, não o wrap_up. Chame o `wrap_up` antes do `archive_session`, começando por `IZA-F7 entregue · PR #N mergeado` (ou `IZA-F7 parado · <motivo>`): é o que o operador lê se abrir a sessão. O `wrap_up` não encerra o trabalho: o `archive_session` vem logo depois, no mesmo turno. Se você terminar o turno sem ele, o hook `dona-se-arquiva` devolve o turno pedindo o arquivamento. Arquivamento recusado por mensagem esperando: termine o turno, leia a mensagem e arquive-se no fim do turno seguinte.

## 6. Perguntas

- Toda pergunta vem inteira: o caso concreto em português de quem está de fora, o que acontece se não decidir e a sua recomendação com o motivo.
- Baixo risco ou recomendação forte: assuma, escreva *assumida, a confirmar* no plano e siga.
- O que espera o operador (irreversível, destrutivo, produção, gasto, o que publica para fora, ou decisão de produto): `perguntas nova --titulo … --caso … --se-nao … --recomendacao … --item IZA-F7`. Grave no mesmo turno em que a pergunta aparece, antes de escrever a mensagem, e use o id impresso (`IZA-Q12`) como o número dela no chat — não `D1`, `D2`; o hook de fim de turno cobra bloco `**D…`/`**IZA-Q…` sem registro. Comece o wrap_up por `IZA-Q12 aguarda · <título>` e siga com o que não depende dela.
- A resposta chega por mensagem (da orquestradora ou do Inari). Ao acordar, `perguntas novidades`.
- O "ok" da orquestradora ou de outra sessão não é o do operador: ela repassa, entre aspas, o que ele disse.
