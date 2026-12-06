# Entrega da dona na nuvem viaja no corpo do PR

**Data:** 2026-12-06
**Status:** accepted

## Contexto
As donas começam a rodar no Claude Code on the web (claude.ai/code, VM própria) para tirar os testes do Mac. O estado do kit mora no Mac (`~/.claude/ichikawa`): o Inari, o hook `novidades-das-donas` e a orquestradora leem a entrega de `itens/<projeto>/F<n>.json`. Na nuvem, `perguntas item entregar` gravava no disco da VM (e falhava, porque o item nem existe lá), e a sessão na nuvem não manda nota de fim de turno à sessão que a abriu. A entrega se perdia (ICH-F70). Toda dona termina num PR, e o Mac tem `gh` com login.

## Decisão
Na nuvem (`CLAUDE_CODE_REMOTE=true`), `perguntas item entregar` exige `--pr` e põe a entrega num bloco `<!-- entrega-do-kit {json} -->` no corpo do PR (`gh pr edit`; sem `gh`, imprime o bloco para a dona colar pelo MCP do GitHub). No Mac, o `perguntas vigiar` (vigia da barra, a cada 30 s) lista os 30 PRs mais recentes de um projeto por volta, cada projeto no máximo a cada 5 min e só com item aberto sem entrega, e grava a entrega do bloco no item. A pasta do repositório de cada projeto vem de `pastas.json`, gravado por qualquer `perguntas` rodado no repositório. Contrato em `docs/contratos.md`.

## Alternativas consideradas
### Ponte "sessão na nuvem roda comando no Mac"
- **Prós:** a entrega cai direto no arquivo, sem atraso nem `gh`.
- **Contras:** exige o operador ligar uma opção ampla de segurança e o app aberto; o piloto ICH-F69 ainda mede se funciona.
- **Por que não:** custo de segurança alto para um recado de texto.
### Issue como portador quando não há PR
- **Prós:** `parado` sem código não precisa de PR.
- **Contras:** segunda busca no Mac (issues), segundo formato para manter.
- **Por que não:** um PR draft com o plano leva a entrega pelo mesmo caminho.
### Busca do GitHub (`gh search` / `--search`) pelo código do item
- **Prós:** acha PR antigo.
- **Contras:** o índice de busca atrasa minutos; uma chamada por item em vez de uma por projeto.
- **Por que não:** a listagem dos 30 mais recentes é fresca e uma só.

## Consequências
- A entrega da nuvem chega ao Mac em até ~5 min por projeto (mais a volta de 30 s), e só com o Mac ligado e alguma sessão com a barra aberta.
- ~12 chamadas `gh` por hora por projeto com item aberto; uma por volta no máximo, dentro do prazo de 20 s do vigia.
- PR mais velho que os 30 últimos não é lido: entrega dele fica para `perguntas item entregar` à mão no Mac.
- Quem pode editar o corpo do PR pode gravar uma entrega; aceito, porque o repositório é do operador e o bloco é validado.
- `CLAUDE_CODE_REMOTE` ainda não foi conferido numa sessão na nuvem; se faltar, a nuvem volta a gravar só local, como antes.
