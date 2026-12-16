# A resposta gravada no arquivo da pergunta é entregue pelo `perguntas contar`, que a barra roda em toda sessão

**Data:** 2026-12-04
**Status:** accepted

## Contexto
Até a ICH-F61, a resposta chegava à sessão porque quem a gravava (o Painel, `pagina.mjs` → `entregarResposta`) também gravava o pedido em `pedidos/`, que a barra executa. O Inari passa a responder gravando direto em `perguntas/<projeto>/Q<n>.json` (INA-Q55), e a página de perguntas vai ser aposentada: a entrega tem de sair do estado do arquivo, não de quem gravou. O servidor do Painel só sobe quando alguém clica no botão (`pagina --subir`); a barra já roda `perguntas contar` a cada 30 s em toda sessão aberta (o `contador` do `barra.json`), e esse comando já consome a caixa do Inari antes de contar. Medido em 04/12/2026: `contar` leva ~60 ms com 1 276 arquivos de pergunta.

## Decisão
O `perguntas contar` entrega as respostas pendentes (`respondida`, `lida: false`, `respondidaEm` há até 30 min) gravando o pedido para a barra, depois de criar com `wx` a marca `respostas-entregues/<projeto>/<id>-<chave>.json`, onde a chave é o hash de `respondidaEm` + `resposta`: de várias sessões rodando juntas, só uma cria a marca e só ela grava o pedido. O Painel chama a mesma função logo depois de responder, para não esperar a volta de 30 s. Ninguém mais grava o pedido de resposta.

## Alternativas consideradas
### Vigia no servidor do Painel (`fs.watch` em `perguntas/`)
- **Prós:** entrega na hora; o servidor já vigia a caixa assim.
- **Contras:** o servidor só existe depois de um clique e vai ser aposentado com a página.
- **Por que não:** resposta dada no Inari com o Painel fechado não chegaria a ninguém.
### Vigia na barra (TypeScript, no laço de 5 s dos pedidos)
- **Prós:** latência de 5 s; a barra já é quem entrega.
- **Contras:** duplica em TS a regra de destino (`destinoDaResposta`: dona viva, senão orquestradora gravada ou pelo título, reserva com leitura velha), que hoje mora e é testada no kit; prende a barra, que é genérica, ao formato da pergunta do kit.
- **Por que não:** duas cópias da regra de destino divergem; um erro aí faz resposta chegar à sessão errada.
### Processo vigia próprio do kit (launchd)
- **Prós:** independe de sessão aberta.
- **Contras:** mais uma peça para instalar, atualizar e ver morrer; sem sessão aberta não há a quem entregar mesmo.
- **Por que não:** custo de operação sem ganho.
### Marcar o próprio arquivo da pergunta (`entregaPedidaEm`)
- **Prós:** o estado fica num lugar só, visível ao Inari.
- **Contras:** reler e regravar o arquivo disputa com a gravação do Inari (temp + rename): uma regravação nossa com a leitura velha apagaria uma resposta nova do operador.
- **Por que não:** perder resposta é pior que ter a marca em outra pasta.

## Consequências
- **Melhora:** qualquer programa que grave a resposta conforme o contrato (`docs/contratos.md`, versão 1) tem a entrega; a regra de destino continua num lugar só.
- **Piora:** resposta dada fora do Painel leva até ~35 s (30 s do `contar` + 5 s da barra) para chegar; antes, a caixa do Inari dependia do Painel aberto.
- **Riscos:** sem sessão aberta por 30 min depois da resposta, ela não é empurrada e fica para `perguntas novidades` (o início da sessão já mostra as não lidas) — o mesmo prazo do pedido, que vence em 30 min. Na troca de versão, o servidor antigo do Painel ainda grava o pedido direto e o `contar` novo pode entregar a mesma resposta de novo até o Painel ser trocado pelo botão: dupla, não perda.
