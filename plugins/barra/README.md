# barra

A barra acima do prompt do Claude Code (app desktop e terminal). Mostra:

- **Cache**: quanto falta do cache de 1 h desde a última resposta da conversa principal (`⧗ 42:10`), âmbar aos 20 min e etiqueta vermelha aos 10.
- **Tema**: botão só com ícone que troca entre claro e escuro, gravando `~/.claude/ichikawa/tema.json` — a mesma escolha do Painel e do painel de contas.
- **Ausente**: botão que liga e desliga o modo ausente, gravando `~/.claude/ichikawa/ausente.json` (`$ICHIKAWA_HOME` troca a pasta). Ao desligar, guarda o período (`desde` = hora em que ligou, `ate` = hora em que desligou); é com ele que a orquestradora monta o resumo na volta. Arquivo antigo sem `ate` não vira período.
- **Botões de outros plugins**: de cada plugin instalado e ligado neste projeto, lê o `barra.json` da raiz e mostra os botões, na ordem.
- **Sessões para a página**: a cada 60 s grava `~/.claude/ichikawa/sessoes-do-app.json` com a lista de sessões do app (`list_sessions`, que só o app enxerga), para a seção Sessões da página do kit. Junta as donas que a página procura (`sessoes-procuradas.json`: as arquivadas, que a lista não traz), uma `get_session` por id, até 20. Se outra sessão gravou há menos de 50 s, não lê de novo. É interface do mod: nada entra no contexto do modelo.
- **Pedidos da página**: a cada 5 s confere `~/.claude/ichikawa/pedidos/` e executa o que o kit pediu (abrir uma sessão, responder a uma sessão): a resposta gravada no arquivo da pergunta, pelo Painel ou pelo Inari, vira pedido no `perguntas contar` que a barra já roda a cada 30 s. A sessão de destino entrega a resposta na própria conversa, sem remetente; outra sessão só entra como reserva depois de 20 a 40 s, e o texto avisa que veio da página e que não é para responder ao remetente.

Só lê arquivos, roda os contadores declarados e lê `list_sessions` no máximo uma vez por minuto entre todas as sessões abertas.

## Tema (escuro e claro, pelo botão)

- **Só o botão decide**: o ícone mostra para onde vai (`☀` leva ao claro, `☾` ao escuro). O clique troca na hora e grava o `tema.json`; a escolha feita numa página chega na leitura de 2 s. Sem escolha (ou arquivo ilegível), o escuro. Nem a hora nem o modo ausente mudam o tema.
- **Escuro (noite)**: fundo `#030014`, estrelas que cintilam e a lua crescente à direita, no lugar do sol (a paleta do painel).
- **Claro (dia)**: o céu da paleta de dia do Painel (ICH-F21: `#74b6ef` → `#d6ebfb`, texto `#0b1f3a`), o sol com brilho e raios à direita e nuvens paradas ao fundo.
- **Tema do app** (Claude desktop e mobile): o céu da página atrás da conversa — à noite a via láctea, galáxias, estrelas que piscam, cadentes de lugar e ritmo sorteados e o planeta; de dia o céu azul, nuvens pequenas e o sol — com a paleta do app puxada para cada céu (de dia, o destaque do app vira o azul bebê das páginas, com texto marinho). Segue o botão de tema e vem **ligado**. Liga e desliga pela gaveta de temas (botão do canto esquerdo do topo) do Painel e do painel de contas, que gravam `~/.claude/ichikawa/tema-do-app.json`; a barra relê a cada 2 s. Quanto o céu se mexe vem de **Efeitos do céu**, na gaveta de temas do Painel ou do painel de contas (`efeitos.json`): **Mínimo** (parado), **Poucos efeitos** (o padrão: só as estrelas piscando em degraus e as nuvens em passinhos) ou **Completo** (cadentes, halo e fagulhas; medido em 18/11/2026, cerca de meio núcleo de CPU a mais). Se o app não forçar o modo da paleta, os painéis seguem o claro/escuro do sistema e só o fundo segue o botão.
- **Ícones**: todo botão abre com um glifo (`☀`/`☾` do tema, `↩ Estou de volta`, `◌ Ficar ausente`, `◫ Painel`, `◉ Contas`); outro plugin escolhe o dele pelo `icone` do `barra.json`, e sem ele vem `✦`.
- **Desktop**: o fundo da barra é a cor lisa do céu. O relógio do cache fica à esquerda, os botões encostados à direita e, entre eles, a cena em SVG (26 px, a altura de um botão) com o sol ou a lua na ponta direita colado nos botões; janela estreita demais fica sem cena. O app não pinta SVG numa caixa em camada (`position="absolute"`, medido no ICH-F22) nem SVG com `alt` vazio, por isso a cena vai em fluxo e sempre com texto alternativo. As nuvens do dia são paradas; só as estrelas cintilam. A animação é CSS do SVG e para com o "Reduzir movimento" do sistema.
- **Terminal**: a linha de estrelas (`· ✦ ⋆`, cintilando pelo relógio de 1 s) ou de nuvens (`☁`, com `☀` na ponta) atrás dos botões, e os rótulos na cor do tema.
- **Relógio do cache**: na cor do tema; aos 20 min fica âmbar, aos 10 vira etiqueta vermelha (sem moldura, para a barra não mudar de altura).
- **Menos movimento**: **Mínimo** em Efeitos do céu, `BARRA_SEM_ANIMACAO=1` no ambiente ou o "Reduzir movimento" do macOS (lido ao abrir a sessão) deixam o céu parado.
- Os botões do desktop são nativos do app e se pintam sozinhos; o mod não muda a cor nem o tamanho deles.

## Contrato `barra.json` (resumo)

1. Fica na raiz do plugin, ao lado de `.claude-plugin/`: `{ "botoes": [ … ] }`.
2. Cada botão: `id`, `rotulo`, `comando` (argv, sem shell), `ordem` (menor à esquerda); `icone` (um glifo), `dica`, `contador` e `url` são opcionais.
3. `${CLAUDE_PLUGIN_ROOT}` em qualquer argumento vira a pasta do plugin dono.
4. O clique roda o `comando` desacoplado; a barra não espera. Com `url` (só página local), espera o `comando` e abre a página no navegador do app; no terminal, no navegador do sistema.
5. `contador` imprime um inteiro, mostrado como selo (`◫ Painel · 3`), rodado no máximo a cada 30 s com prazo de 3 s.

O contrato completo está em [`docs/contratos.md`](../../docs/contratos.md).

## Testes

```sh
claude plugin test plugins/barra
```
