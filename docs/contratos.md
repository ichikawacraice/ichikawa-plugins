# Contratos entre os plugins

Os plugins não se importam entre si. Eles se encontram só por estes arquivos e comandos. Mudar um contrato é mudar todos os lados no mesmo PR.

## Pasta de estado

Tudo o que é de máquina (não de projeto) mora em `~/.claude/ichikawa/` (`$ICHIKAWA_HOME` sobrescreve, para teste). Nenhum plugin grava estado dentro do repositório do projeto.

| Caminho | Dono (quem grava) | Quem lê |
|---|---|---|
| `ausente.json` | `barra`, `orquestracao` (`perguntas ausente on\|off`) | `orquestracao` (início da sessão, Painel, hook `ausencia-na-volta`, `perguntas ausente`) |
| `ausencias/<projeto>/<desde>.json` | `orquestracao` (`perguntas ausente entregue`) | `orquestracao` (hook `ausencia-na-volta`, `perguntas ausente`) |
| `tema.json` | `barra`, Painel do `orquestracao`, painel do `contas` (o botão de tema) | os três |
| `tema-do-app.json` | Painel do `orquestracao`, painel do `contas` (a gaveta de temas, botão do canto esquerdo do topo) | `barra` e as duas páginas |
| `tema-do-painel.json` | Painel do `orquestracao`, painel do `contas` (a gaveta de temas) | as duas páginas |
| `efeitos.json` | Painel do `orquestracao`, painel do `contas` (a gaveta de temas) | `barra` e as duas páginas |
| `perguntas/<projeto>/Q<n>.json` | `orquestracao` (cria; `perguntas novidades` marca `lida`), Painel e Inari (resposta e descarte) — contrato versionado, abaixo | `orquestracao` (Painel; `perguntas contar` entrega a resposta), Inari |
| `itens/<projeto>/F<n>.json` | `orquestracao` | `orquestracao` (página) |
| `siglas.json` | `orquestracao` (`perguntas sigla`) — contrato versionado, abaixo | `orquestracao`, Inari |
| `pedidos/<uuid>.json` | `orquestracao` (a entrega da resposta, em `perguntas contar` e no Painel) | `barra` (o mod toma, executa e apaga) |
| `respostas-entregues/<projeto>/Q<n>-<chave>.json` | `orquestracao` (a marca de que a resposta já foi entregue) | `orquestracao` |
| `orquestradoras.json` | `orquestracao` (`perguntas papel orquestradora` e o início da sessão com o papel) | `orquestracao` (página, para onde vai a resposta de dona arquivada) |
| `sessoes-do-app.json` | `barra` (a cada 60 s) | `orquestracao` (página, seção Sessões; a entrega da resposta, para saber se a dona vive) |
| `sessoes-procuradas.json` | `orquestracao` (página, quando a lista muda) | `barra` (pergunta ao app por cada uma) |

- **`<projeto>`** é o nome da pasta raiz do repositório principal (pai do `git rev-parse --path-format=absolute --git-common-dir`), para todos os worktrees darem o mesmo nome.
- **Sigla do projeto**: 3 letras ou dígitos que antecedem o id na leitura (`IZA-F3`, `IZA-Q12`). Sai das 3 primeiras letras ou dígitos do nome, em maiúsculas, ou de `siglas.json` (`{ "<projeto>": "IZA" }`, gravado por `perguntas sigla`). O arquivo e o campo `id` seguem sem sigla (`F3.json`, `"id": "F3"`); o CLI aceita os dois formatos.
- **Um arquivo por registro.** Ninguém acrescenta linha a arquivo dividido. O próximo número sai de varrer a pasta e criar `Q<max+1>.json` com a flag `wx`; se o arquivo já existir (outra sessão ganhou), tenta o seguinte.

### `ausente.json`

```json
{ "ligado": true, "desde": "2026-11-13T21:15:00-03:00", "por": "barra" }
```

Ausente o arquivo, ou `ligado` diferente de `true`: o operador está presente. `desde` é o momento em que ligou, em horário de São Paulo; `por` é `barra` ou `chat`. Ao desligar depois de um período, quem grava guarda o período:

```json
{ "ligado": false, "desde": "2026-12-01T21:00:00-03:00", "ate": "2026-12-02T08:30:00-03:00", "por": "barra" }
```

Desligado sem período anterior: `{ "ligado": false, "por": "barra" }`. Arquivo antigo sem `ate` não vira período. Gravam a `barra` (o botão) e a `orquestracao` (`perguntas ausente on|off`).

### `ausencias/<projeto>/<desde>.json`

```json
{ "periodo": { "desde": "2026-12-01T21:00:00-03:00", "ate": "2026-12-02T08:30:00-03:00" }, "entregueEm": "2026-12-02T08:35:00-03:00" }
```

O nome do arquivo é o `desde` do período com `:` trocado por `-`. É a marca de que o resumo daquele período já saiu naquele projeto, gravada por `perguntas ausente entregue`. **Período pendente** = desligado há até 7 dias, sem a marca do projeto. O hook `ausencia-na-volta` (`UserPromptSubmit`) lê o pendente e, na sessão da orquestradora, lembra de entregar o resumo (`perguntas ausente resumo --md`), arquivar as donas livres (`perguntas ausente livres`: sessões de itens fechados que não são de item vivo) e marcar entregue. Com o modo ligado, a dona que termina não se arquiva: fica livre, e a orquestradora a reaproveita (limpa a conversa, ajusta o modelo, manda o brief; sem limpeza possível, manda o brief sem limpar).

### `tema.json`

```json
{ "tema": "claro", "em": "2026-11-13T21:15:00-03:00", "por": "barra" }
```

A escolha do botão de tema, uma só para a barra, o Painel e o painel de contas. `tema` igual a `"claro"` é o claro (o céu de dia, `data-ceu="dia"`); sem arquivo, ilegível ou qualquer outro valor, o escuro (a noite, o padrão). `por` diz quem gravou (`barra`, `painel`, `cotas`); `em` é ISO-8601. Quem grava escreve ao lado e renomeia (a barra grava direto, o arquivo é de uma linha). Nem a hora nem o `ausente.json` mudam o tema.

### `tema-do-app.json`

```json
{ "ligado": false, "em": "2026-11-14T03:30:00.000Z", "por": "painel" }
```

O tema do app (o céu atrás da conversa no Claude desktop e no mobile, com a paleta puxada para ele): só `ligado` igual a `false` desliga; sem arquivo, ilegível ou qualquer outro valor, ligado (o padrão, que vem com o kit). Um para a máquina. Grava quem tem a gaveta de temas: o Painel (`POST /tema-do-app`, formulário `ligado=true|false`, só da própria origem) e o painel de contas (`POST /api/tema-do-app`, JSON `{ "ligado": boolean }` com a guarda das ações); `por` é `painel` ou `cotas`. As páginas saem com `data-tema-do-app="ligado|desligado"` no `<html>` (a chave do tema do Claude, na gaveta, fica desligada). A barra não tem o botão (a largura dele tirava a cena de estrelas da barra); ela relê este arquivo e o `tema.json` a cada 2 s e aplica `$.theme.set` com a cena da noite (`noite-do-kit-<nível>`, escuro) ou do dia (`dia-do-kit-<nível>`, claro), com o nível do `efeitos.json`, só quando muda; desligado depois de ter aplicado, `$.theme.clear`. Uma sessão que abre com o tema desligado não limpa nada (não apaga o tema de outro plugin).

### `tema-do-painel.json`

```json
{ "ligado": false, "em": "2026-11-15T21:00:00.000Z", "por": "painel" }
```

O tema das duas páginas (Painel e contas): ligado, o céu e o vidro; desligado, o layout do kit antigo (fundo chapado, cartões com borda, sem céu; o topo tem a mesma anatomia do ligado). Só `ligado` igual a `false` desliga; sem arquivo ou ilegível, ligado. Grava a gaveta de temas: o Painel (`POST /tema-do-painel`, formulário `ligado=true|false`, só da própria origem, 204) e o painel de contas (`POST /api/tema-do-painel`, JSON `{ "ligado": boolean }` com a guarda das ações); `por` é `painel` ou `cotas`. As páginas saem com `data-tema-do-painel="ligado|desligado"` no `<html>`; `ceu.js` não desenha céu com ele desligado. O `GET /api/ceu` do painel de contas devolve `{ ceu, temaDoApp, temaDoPainel, efeitos }`.

### `efeitos.json`

```json
{ "efeitos": "poucos", "em": "2026-11-18T18:30:00.000Z", "por": "painel" }
```

Quanto o céu se mexe, no app e nas duas páginas. `nenhum` ("Mínimo" na gaveta): o céu parado. `poucos` (o padrão; sem arquivo, ilegível ou valor desconhecido também): no app, só as estrelas que piscam em degraus de 1 s e as nuvens em passinhos de 0,5 s, sem cadentes, halo, fagulhas ou brilhos; nas páginas, 2 quadros por segundo. `completo`: tudo, como antes (12 quadros por segundo nas páginas). Medido em 18/11/2026: com o tema do app no completo, o app gastava ~68% de CPU contra ~18% com o tema desligado; num Chrome à parte, a noite foi de ~18% (completo) para ~5% (poucos) e ~3% (nenhum). Grava a gaveta de temas: o Painel (`POST /efeitos`, formulário `efeitos=nenhum|poucos|completo`, só da própria origem, 204; outro valor, 400) e o painel de contas (`POST /api/efeitos`, JSON `{ "efeitos": "…" }` com a guarda das ações); `por` é `painel` ou `cotas`. As duas páginas saem com `data-efeitos="nenhum|poucos|completo"` no `<html>` (o `GET /api/ceu` do contas também o devolve), e `ceu.js`/`ceu-dia.js` o seguem sem recarregar. A barra relê o arquivo a cada 2 s com o `tema-do-app.json`, troca a cena do app e, em `nenhum`, para também as estrelas da própria barra.

**Gaveta de temas** (`BOTAO_DE_TEMAS`, `GAVETA_DE_TEMAS` e `ligarGavetaDeTemas` de `tema.js`): o botão do canto esquerdo do topo abre um `<dialog>` com três chaves — tema do Claude, tema do painel e os dois (indeterminada quando só um está ligado; com os dois ligados desliga os dois, senão liga os dois) — e os três níveis de **Efeitos do céu** (`ligarEfeitos`, rádio: Mínimo, Poucos efeitos, Completo). A chave muda o atributo na hora e volta atrás, com o erro na gaveta, se a gravação falhar. Fecha pelo X, pelo fundo e por Esc; com ela aberta o Painel não recarrega.

### `perguntas/<projeto>/Q<n>.json` — versão 1

**Contrato versionado** (versão 1, de 04/12/2026, ICH-F62): outro programa (o Inari) lê e grava este arquivo. Acrescentar campo opcional não muda a versão; tirar ou renomear campo, mudar o sentido de um valor ou acrescentar estado é **mudança incompatível**: sobe a versão e é avisada à orquestradora do Inari antes do merge. Quem grava preserva os campos que não conhece e grava atômico (temporário na mesma pasta + `rename`); ninguém apaga o arquivo.

```json
{
  "id": "Q12",
  "titulo": "Apagar a tabela antiga de pedidos?",
  "caso": "o caso concreto, em palavras de quem está de fora",
  "seNaoDecidir": "o que acontece se ninguém responder",
  "recomendacao": "a recomendação e o motivo",
  "sessao": "local_…",
  "item": "F7",
  "estado": "aberta",
  "resposta": null,
  "respondidaEm": null,
  "lida": true,
  "via": "inari",
  "criadoEm": "ISO-8601",
  "atualizadoEm": "ISO-8601"
}
```

| Campo | Quem grava | Sentido |
|---|---|---|
| `id`, `titulo`, `caso`, `seNaoDecidir`, `recomendacao`, `sessao`, `item`, `criadoEm` | `orquestracao` (`perguntas nova`), só na criação | `id` sem sigla (`Q12`, igual ao nome do arquivo); `item` sem sigla ou `null`; `sessao` `local_…` ou `null` |
| `estado` | `orquestracao`, Painel, Inari | `aberta` · `respondida` · `descartada` |
| `resposta`, `respondidaEm` | quem responde (`perguntas responder`, Painel, Inari) | texto não vazio e ISO-8601; `null` enquanto aberta |
| `lida` | quem responde grava `false` (Painel, Inari) ou `true` (o CLI, a sessão respondeu a si mesma); `perguntas novidades` grava `true` | `false` = a sessão ainda não leu a resposta |
| `via` | quem responde, opcional | `"inari"` quando veio do Inari; ausente, do Painel ou do CLI |
| `atualizadoEm` | todo mundo que grava | ISO-8601 da última gravação |

`sessao` é quem perguntou e recebe a resposta: o `--sessao`, senão a sessão do app que rodou o `perguntas nova` (`CLAUDE_CODE_HOST_SESSION_ID`), senão a dona gravada no item.

**Responder** (Painel e Inari): `estado: "respondida"`, `resposta`, `respondidaEm`, `atualizadoEm`, `lida: false`. Aceitar a recomendação grava a resposta `"Sim, siga a recomendação."`. **Descartar:** `estado: "descartada"`, `atualizadoEm`. Só se responde ou descarta pergunta `aberta`.

**Entrega da resposta** (ICH-F62, [ADR](adr/2026-12-04-vigia-das-respostas-no-contar.md)): quem grava a resposta não manda nada a ninguém; a entrega sai do estado do arquivo. Pergunta `respondida`, com `lida: false`, `resposta` não vazia e `respondidaEm` de até 30 min atrás vai à sessão (regra de destino em `pedidos/`, abaixo) uma vez só: quem entrega cria antes, com `wx`, a marca `respostas-entregues/<projeto>/Q<n>-<chave>.json` (`chave` = 16 primeiros hex do sha256 de `respondidaEm` + `\n` + `resposta`), e só quem criou grava o pedido. Roda em `perguntas contar` (a barra chama a cada 30 s em toda sessão) e no Painel logo depois de responder. Sem destino, nada é marcado e a próxima volta tenta de novo; passados 30 min, a resposta fica para `perguntas novidades` (o início da sessão mostra as não lidas). Resposta nova à mesma pergunta (outro `respondidaEm`) é outra entrega. O entregador nunca regrava o arquivo da pergunta; as marcas de mais de 1 dia são apagadas na própria volta.

### `siglas.json` — versão 1

Contrato versionado junto com o da pergunta (versão 1, 04/12/2026; mesma regra de mudança incompatível). Um objeto `{ "<projeto>": "<SIGLA>" }`: `<projeto>` como em `perguntas/<projeto>/`, `<SIGLA>` com 3 letras maiúsculas ou dígitos (`^[A-Z0-9]{3}$`), única entre os projetos. Só o `orquestracao` grava (`perguntas sigla`, que recusa formato inválido e sigla de outro projeto); os outros só leem. Projeto fora do arquivo, ou com valor inválido, usa a sigla calculada: as 3 primeiras letras ou dígitos do nome em maiúsculas, completadas com `X` (`p` → `PXX`). O rótulo que o operador lê é `<SIGLA>-<id>` (`ICH-Q12`).

### `itens/<projeto>/F<n>.json`

```json
{
  "id": "F7",
  "titulo": "o pedido em palavras do produto",
  "etapa": "planejamento",
  "sessao": "local_…",
  "pr": null,
  "entrega": null,
  "historico": [{ "etapa": "planejamento", "em": "ISO-8601" }],
  "andamento": { "feito": "texto", "falta": "texto", "em": "ISO-8601" },
  "area": { "arquivos": ["src/a.ts", "src/b/"], "em": "ISO-8601" },
  "criadoEm": "ISO-8601",
  "atualizadoEm": "ISO-8601"
}
```

`etapa`: `planejamento` · `execucao` · `revisao` · `pr` · `feito` · `parado` · `descartado`.

`historico` ganha uma linha só quando a etapa muda (`item nova`, `item etapa`, `item entregar`); o cartão da sessão no Painel soma o tempo de cada etapa (a que repete soma; a atual conta até agora). Item anterior ao registro não tem `historico`: o cartão diz "Sem registro das etapas" até a próxima mudança. `andamento` é o resumo que a dona passa com `--feito`/`--falta` em `item etapa` ou `item andamento` (o que não vier mantém o anterior); ausente, o cartão pede o resumo. `area` é o que o item vai tocar (`perguntas item area`, à mão ou `--do-plano`): caminhos relativos à raiz do repositório, arquivo ou pasta com `/` no fim. O mural do início da sessão e o hook `area-de-outro` leem; ausente, o item não tem área declarada.

**Arquivo.** Item em etapa final (`feito`, `parado`, `descartado`) com entrega há mais de 30 dias sai da página e é movido para `itens/<projeto>/arquivo/F<n>.json` (pela página, uma vez por dia ao abrir, ou por `perguntas arquivar`). Nada é apagado; voltar é mover o arquivo de volta. O próximo número conta também os arquivados.

**A entrega** é o que a dona grava ao terminar, tenha concluído ou não, logo antes de se arquivar (`perguntas item entregar`). A página só lê:

```json
"entrega": {
  "desfecho": "entregue",
  "resultado": "o que mudou para quem usa",
  "medido": "o que foi medido e como",
  "naoMedido": "o que ficou sem medir",
  "proximos": ["próximo passo"],
  "em": "ISO-8601"
}
```

`desfecho`: `entregue` (PR aberto ou mergeado) · `parcial` (parte entregue, o resto em `proximos`) · `parado` (não deu, com o motivo em `resultado`). Com `entregue` ou `parcial` a etapa vai a `feito`; com `parado`, a `parado`.

### `custo/sessoes/<local_…>.json`

```json
{ "marcas": { "<caminho do transcript>": { "offset": 123456, "ultimoId": "msg_…" } }, "totais": { }, "atualizadoEm": "ISO-8601" }
```

A marca de leitura do transcript de cada sessão, gravada pelo hook `custo-do-turno` no fim do turno. `offset` é o byte logo depois do último `\n` completo lido; `ultimoId` é a `message.id` da última resposta contada (a mesma `message.id` em linhas seguidas conta uma vez, mesmo cortada entre duas rodadas). A rodada lê até um teto de bytes e continua no turno seguinte. `totais` tem o formato abaixo.

### `custo/<projeto>/F<n>.json`

```json
{
  "item": "F7",
  "totais": { "equivalente": 0, "entrada": 0, "escrita1h": 0, "escrita5m": 0, "leitura": 0, "saida": 0, "chamadas": 0, "compactacoes": 0, "contextoMax": 0, "porModelo": { "<modelo>": 0 } },
  "atualizadoEm": "ISO-8601"
}
```

O custo medido do item, somado das sessões que o levaram (o custo de cada turno vai só ao item vivo da sessão naquele momento, então sessão reaproveitada não mistura itens). `equivalente` são tokens-equivalentes: entrada ×1, escrita de cache de 1 h ×2, de 5 min ×1,25, leitura de cache ×0,1, saída ×5. Não é preço por modelo, e o texto ao operador nunca usa R$ nem US$. Lido por `perguntas custo` e pelo cartão da sessão e da entrega no Painel.

### `avisos-de-area/<local_…>.json`

```json
{ "arquivos": { "src/a.ts": "ISO-8601" } }
```

Os arquivos que o hook `area-de-outro` já avisou a esta sessão (caminho relativo à raiz do repositório, hora do aviso): cada arquivo é avisado uma vez só por sessão.

### `sessoes-do-app.json`

```json
{ "lidoEm": "ISO-8601", "por": "local_…", "sessoes": [ { "sessionId": "local_…", "title": "ICH-F7 · tema", "cwd": "…", "originCwd": "…", "isArchived": false, "isRunning": true, "prNumber": 12, "prState": "OPEN", "lastActivityAt": "ISO-8601", "link": "claude://…" } ] }
```

O status ao vivo das sessões, que só o app enxerga. O mod da barra de toda sessão aberta, a cada 60 s, lê `list_sessions` (até 50) e a própria sessão (`get_session self`, que a lista não traz, vem primeiro) e grava por cima, de forma atômica (`.tmp` e `mv`). Arquivo com `lidoEm` de menos de 50 s: não lê de novo (outra sessão acabou de gravar). Falha da leitura não apaga o arquivo. A página casa a sessão com o item pelo `sessao` do item; quando esse id não está na lista ou está arquivado (gravado com o id do transcript, ou a dona foi reaberta), vale a sessão aberta do mesmo projeto cujo título começa pelo código do item (`IZA-F48 · …`, ICH-F38). Com `lidoEm` de mais de 3 min, ela só mostra a idade e não deduz parada nem "rodando". Nada disso entra no contexto do modelo.

**Estado do item (ICH-F52).** Item sem `sessao` e sem sessão achada pelo título é **na fila · sem dona**: não é cartão nem conta no selo do topo, e vai para o grupo recolhido do projeto (com pergunta aberta, segue "esperando você"). Com a leitura fresca, a dona arquivada com `prState` `MERGED` é **falta fechar** (o cartão diz o número do PR, que é o último da sessão e pode não ser o do item; a página não fecha o item sozinha); arquivada sem PR mergeado, **parada** ("arquivada sem gravar a entrega"); ausente do arquivo, **parada** ("não está aberta no app").

### `sessoes-procuradas.json`

```json
{ "em": "ISO-8601", "sessoes": ["local_…"] }
```

A lista não traz sessão arquivada, então a dona que se arquivou some de `sessoes-do-app.json`. A página grava aqui, de forma atômica e só quando a lista muda, os ids do app (`local_` + 36) das donas de item vivo que não estão no arquivo. A barra, ao gravar `sessoes-do-app.json`, lê este arquivo e chama `get_session` de cada id que a lista não trouxe (até 20, sem repetir); o que vier entra no fim de `sessoes`, com `isArchived` e `prState`; recusa ou sessão apagada fica de fora.

### `orquestradoras.json`

```json
{ "<projeto>": { "sessao": "local_…", "em": "ISO-8601" } }
```

A sessão do app que tem o papel de orquestradora em cada projeto. `perguntas papel orquestradora` grava (com o `CLAUDE_CODE_HOST_SESSION_ID` de quem roda), e o início de toda sessão com o papel regrava, inclusive depois do /clear.

### `briefs/<projeto>/<data>-<item>.md`

O detalhe do brief que a orquestradora manda à dona (o brief da `start_session` fica em até 150 palavras e leva este caminho). Texto livre, escrito só pela orquestradora, lido pela dona. Mora aqui, e não em `docs/planos/` do projeto, para não deixar arquivo solto na pasta principal e para a trava `orquestradora-nao-edita` (que libera tudo em `~/.claude`) não perguntar.

### `pedidos/<uuid>.json`

O kit (Node) não alcança as ferramentas do app; o mod da `barra` alcança. A entrega da resposta (`perguntas contar` ou o Painel, acima) grava o pedido e o mod da sessão de destino o executa na hora; os outros só entram como reserva depois de um prazo (abaixo).

```json
{ "tipo": "abrir-sessao", "sessao": "local_…", "texto": null, "criadoEm": "ISO-8601" }
{ "tipo": "responder", "sessao": "local_…", "texto": "…", "reserva": { "sessao": "local_…", "texto": "…" }, "criadoEm": "ISO-8601" }
```

**Para quem vai a resposta.** A sessão que perguntou, se `sessoes-do-app.json` (fresco) a mostra aberta. Arquivada, apagada ou pergunta sem sessão: a orquestradora do projeto, a de `orquestradoras.json` se aberta, senão a sessão aberta do projeto com "orquestradora" no título; o texto diz que a dona não vai receber e pede que ela aja. Com a leitura do app velha, vai à que perguntou com a orquestradora em `reserva`: se o app recusar a entrega porque a sessão está arquivada ou não existe, a barra manda o `texto` da reserva a ela. Sem ninguém, nenhum pedido: a resposta fica para `perguntas novidades`.

`tipo`: `responder` (manda `texto` à sessão como mensagem) · `abrir-sessao` (foca a sessão da pergunta; a página não grava mais esse pedido desde a ICH-F34, porque o app só foca a própria sessão — a barra ainda o aceita). **Quem toma.** O mod da sessão de destino (`sessao`) toma na hora e entrega o `texto` como prompt na própria sessão, sem remetente. O da orquestradora da `reserva` toma depois de 20 s do `criadoEm`, e o de qualquer outra sessão viva depois de 40 s (a dona fechada ou parada). O que sai por `send_message` (de uma sessão para outra) começa com o aviso de que veio da página e de que o remetente que o app mostra não sabe do que se trata, para ninguém responder a ele (ICH-F47). O mod toma o pedido renomeando-o para `pedidos/tomados/` (só um mod ganha), executa e apaga; falha vai a `pedidos/falhos/` com o motivo. Pedido de mais de 30 min é descartado.

Pedido vencido ou inválido também vai a `falhos/` com o motivo (fica o rastro). O nome do arquivo segue `[A-Za-z0-9_-]+.json` e `sessao` segue `local_[A-Za-z0-9-]+`. **Limite do app:** `abrir-sessao` usa `open_session_in` com `target: "focus"`, que só mostra a própria sessão (`self`) ou uma que a sessão que tomou o pedido abriu, e só age com essa sessão na tela; fora disso o app diz que não mudou nada e o mod registra o texto no log.

### Caixa do Inari (fora da pasta de estado)

Com o app Inari instalado, `perguntas nova` também deixa um cartão na ilha dele. O contrato é do Inari (`docs/contratos.md` do repo inari, "Caixa de cartões"); aqui só o que o kit faz.

| Arquivo | Quem grava | Quem apaga |
|---|---|---|
| `<caixa>/entrada/<ROTULO>.json` (`ICH-Q34`) | `orquestracao` (`perguntas nova`) | `orquestracao` (ao responder, descartar ou consumir a saída) |
| `<caixa>/saida/<ROTULO>.json` | Inari (a resposta dada na ilha) | `orquestracao` (o Inari nunca apaga) |

- **`<caixa>`** é `$INARI_CAIXA`; sem ela, `~/Library/Application Support/Inari/caixa`. Com `ICHIKAWA_HOME` definido e `INARI_CAIXA` não (os testes), a caixa fica desligada: nada é lido nem gravado. Sem a pasta do Inari (`Application Support/Inari`) nada acontece e nenhuma pasta é criada. Falha de disco na caixa vira uma linha em stderr; a pergunta grava do mesmo jeito.
- **Entrada** (por temporário com `.` no começo + `rename`, modo 0600, até 64 KiB), campo ← pergunta: `id` ← rótulo com sigla · `origem` ← `kit-orquestracao` · `titulo` ← `titulo` · `corpo` ← `caso` · `seNaoDecidir` ← `seNaoDecidir` · `recomendacao` ← `recomendacao` · `projeto` ← projeto · `criadoEm` ← `criadoEm` · `resposta` ← `{ "tipo": "texto", "padrao": "Sim, siga a recomendação." }` · `versao` 1, `expiraEm` null.
- **Saída:** `{ "versao": 1, "id", "resposta", "respondidoEm" }`. Inválida ou pela metade, é ignorada e fica onde está; id que não seja de pergunta do kit existente também fica intocado.
- **Quando é consumida:** o servidor do Painel vigia `saida/` (varredura ao subir e a cada minuto, e `fs.watch` com espera de 200 ms); sem servidor, `perguntas novidades`, `listar` e `contar` consomem antes de ler. A pergunta ainda `aberta` vira `respondida` com `lida: false` e `via: "inari"` (o mesmo caminho do botão do Painel: aparece em `perguntas novidades` e a entrega pelo arquivo, acima, leva a resposta à sessão); respondida por outra via, a saída só é apagada, sem regravar a resposta.
- Responder ou descartar por qualquer via apaga a entrada e a saída.

### Kit novo (leitura de fora da pasta de estado)

O Painel compara o que está instalado com a `main`, sem gravar nada em `ICHIKAWA_HOME` (`lib/kit.mjs`):

- **Lê** `~/.claude/plugins/installed_plugins.json` (ou `$CLAUDE_CONFIG_DIR/plugins/…`), só as chaves `<plugin>@ichikawa-plugins`. Instalação de escopo `local` ou `project` cuja pasta de projeto já não existe fica de fora.
- **Compara** por conteúdo, não por commit. O clone do marketplace que o Claude guarda (`plugins/marketplaces/ichikawa-plugins`) é raso. Por isso cada arquivo de `git ls-tree -r origin/main -- plugins/<plugin>/` é comparado, pelo hash de blob do git, com o arquivo da pasta instalada (`installPath`). Arquivo a mais na pasta instalada (`.in_use`, tipos gerados) não conta.
- **Busca a `main`** com `git fetch --depth=1 origin main` no clone, no máximo uma vez a cada 30 min. Isso só mexe em `refs/remotes/origin/main`, não no `HEAD` nem nos arquivos. A comparação local roda no máximo uma vez por minuto, disparada pela carga da página e sem esperar por ela: o resultado aparece no recarregamento seguinte. Falha do git ou da rede: nada aparece.
- **Mostra** um `<div class="aviso-kit">` no topo, com o botão **Atualizar**.
- **Atualiza** por `POST /atualizar-kit`, aceito só da própria origem; outra origem recebe 403.
  - O pedido não carrega nada: a página roda os passos das instalações que ela mesma achou velhas, um de cada vez, e para no primeiro que falhar.
  - Os passos são `claude plugin marketplace update ichikawa-plugins` e, para cada instalação velha, `claude plugin update <plugin>@ichikawa-plugins`. A de projeto roda de dentro da pasta do projeto, com `--scope <escopo>`.
  - Cada passo tem prazo de 2 min e roda sem stdin.
  - Respostas:
    - `200 {ok:true}`;
    - `409` sem plugin velho ou com uma atualização já em curso;
    - `500 {ok:false, erro, comando}` quando um passo falha. Nesse caso a página mostra o motivo e o comando inteiro para rodar no terminal.
  - Depois, a conferência esquece o resultado e confere de novo na próxima carga.

### Uso do computador (leitura de fora da pasta de estado)

O Painel mostra quem pesa na máquina (`lib/uso.mjs`, ICH-F48), sem gravar nada em `ICHIKAWA_HOME`:

- **Abas** (ICH-F50): `<nav role="tablist">` com `aba-perguntas` (padrão: Perguntas, Sessões, Entregues em `<main id="painel-perguntas">`) e `aba-uso` (`<main id="painel-uso" hidden>`). A aba ativa vai em `data-aba="perguntas|uso"` no `<html>` e no endereço (`#uso`; Perguntas limpa o `#`, por `history.replaceState`), aplicada por um script comum logo depois dos painéis, antes da primeira pintura. Ao trocar, a página dispara o evento `trocou-de-aba` no `document`.
- **`GET /uso`** devolve a `<section id="uso">` inteira (HTML, `no-store`); a página troca a seção a cada 5 s, só com `data-aba="uso"` e `document.visibilityState === 'visible'` (pede uma na hora ao trocar para a aba). O servidor nunca coleta sozinho: guarda a última amostra por 4 s (duas abas não dobram o `ps`), e o HTML de `/` só a usa se tiver menos de 15 s.
- **Lê** `ps -A -o pid=,ppid=,pcpu=,rss=,etime=,args=` (o comando cortado em 400 caracteres). O dono de cada processo é a raiz da árvore (o processo logo abaixo do app do Claude ou do `launchd`): o ambiente dessa raiz é lido uma vez por processo (`ps -E -o pid=,command= -p …`), e dele só sai `CLAUDE_CODE_HOST_SESSION_ID`, que o app põe em toda sessão e em todo servidor que sobe por ela; o resto do ambiente (há tokens) é descartado na hora. Sem a variável: Docker (incluindo a VM do Virtualization quando o Docker roda), app (`/<Nome>.app/`), sistema (`/System`, `/usr`, `/sbin`, `/bin`) ou o nome do executável. O título vem de `sessoes-do-app.json`.
- **Custo medido em 25/11/2026** (15 núcleos, carga 31–41): ~25 ms de CPU no servidor e ~100–150 ms no `ps` por amostra, ou seja ~3% de um núcleo (~0,2% da máquina) enquanto a aba Uso está aberta e visível, e zero com a aba Perguntas ou a página escondida (medido em 25/11/2026: 0 pedidos de `/uso` em 10 s com Perguntas, 3 com Uso).

## Botões da barra: `barra.json`

Cada plugin que quer botão na barra traz um `barra.json` na raiz dele (ao lado de `.claude-plugin/`). A `barra` lê o arquivo de cada plugin **instalado e ligado** e mostra os botões. Plugin desligado ou ausente não aparece.

```json
{
  "botoes": [
    {
      "id": "perguntas",
      "rotulo": "Painel",
      "icone": "◫",
      "dica": "Abre no navegador do app a página com as perguntas abertas e os itens",
      "comando": ["node", "${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs", "pagina", "--subir"],
      "url": "http://127.0.0.1:4747",
      "contador": ["node", "${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs", "contar"],
      "ordem": 20
    }
  ]
}
```

- `comando`: argv executado sem shell, com `${CLAUDE_PLUGIN_ROOT}` trocado pela pasta do plugin dono do arquivo. Roda desacoplado (`/bin/sh -c 'nohup "$@" &' barra <argv>`: o shell só repassa o argv, nada é interpretado; a saída vai para `/dev/null`, a variável `CLAUDE_PLUGIN_ROOT` também é passada); a barra não espera a saída.
- `url` (opcional): página local (`http://127.0.0.1…` ou `http://localhost…`; outra URL é recusada) que o clique abre no **navegador do app** (o painel de navegador do Claude, pela ferramenta `mcp__Claude_Browser__preview_start`). Com `url`, o `comando` roda sem desacoplar, com prazo de 10 s, e a barra espera ele terminar (é ele que sobe a página) antes de abrir. Sem a ferramenta (terminal), abre no navegador do sistema (`open`); recusa ou erro do app vira aviso.
- `contador` (opcional): argv que imprime um número inteiro no stdout, mostrado como selo no botão. A barra o roda no máximo a cada 30 s, com prazo de 3 s; falha, `0` ou saída não numérica = sem selo. `dica` não aparece na barra (o motor não tem dica de botão); fica para documentação.
- `icone` (opcional): um glifo (até 2 caracteres, sem espaço) desenhado antes do rótulo, como `◫`. O app desenha o botão nativo, só com texto: por isso glifo, não SVG. Sem ele, ou inválido, a barra põe `✦`.
- `ordem`: menor fica à esquerda. Os botões próprios da barra (cache, ausente, sessões) vêm antes de todos.

## Branches dos projetos

- `develop` é o tronco de trabalho: toda branch nasce dela e todo PR de trabalho entra nela, por squash.
- `main` é produção. Só recebe o release (avanço rápido da `develop`), e o push na `main` dispara o deploy.
- Projeto sem `develop`: o tronco é a `main`, e cada merge é release.

## Layout comum das páginas

Toda página local dos plugins (perguntas, contas e as que vierem) usa o mesmo visual: céu com o astro no rodapé, cartões de vidro, títulos em Geist, topo centralizado (selo, título, subtítulo) e duas colunas em tela larga.

- **A fonte é a página de perguntas**, `plugins/orquestracao/lib/publico/`: `estilo.css` (tokens, tipografia, topo, seções, botões, pé), `ceu.js`, `ceu-dia.js`, `planeta.js`, `tema.js` (o botão de tema) e `fontes/` (`geist-medium.woff2` com a licença `OFL-geist.txt`).
- As outras páginas levam **cópia idêntica** desses arquivos (o painel de contas, em `plugins/contas/src/painel/publico/`) e acrescentam só classes próprias num arquivo à parte (`perguntas.css`, `cotas.css`).
- O arquivo próprio usa só os tokens da base (`var(--…)`; tom translúcido por `color-mix`), sem cor solta: o tema troca os tokens em `estilo.css` e todas as páginas acompanham. Exceção: o preenchimento das barras de cota do painel de contas vai do verde ao vermelho pelo uso (`--matiz`, de 140 a 0, posto por `matizDoUso` de `regras.js` via `style.setProperty`), não pelo tema.
- **Dois céus, pelo botão de tema** (`tema.json` em `ICHIKAWA_HOME`, padrão `~/.claude/ichikawa`): escuro, sem arquivo ou ilegível, a noite (via láctea e planeta, os tokens de `:root`); claro, o dia (céu azul, nuvens e sol, os tokens de `:root[data-ceu="dia"]`). O servidor grava `data-ceu="noite|dia"` no `<html>` e põe o botão (`BOTAO_DE_TEMA` de `tema.js`) no canto do topo; `ligarBotaoDeTema` troca o atributo na hora e grava pela rota da página (Painel: `POST /tema`, formulário; contas: `POST /api/tema`, JSON com a guarda das ações). `ceu.js` desenha o céu pedido e troca sozinho quando o atributo muda. A escolha feita em outro lugar chega ao Painel no recarregamento de 30 s e ao painel de contas pelo `GET /api/ceu` de 10 s; a barra relê a cada 2 s e leva o tema do app junto (`tema-do-app.json`). A hora e o modo ausente não mudam o céu; o aviso de ausente do Painel continua.
- O arquivo próprio pode trazer ajustes só do dia sob `:root[data-ceu="dia"]` (ex.: tirar brilhos), nunca cor que valha só para um céu fora desse bloco.
- Mudar o visual é mudar a fonte e copiar nas outras no mesmo PR. `plugins/contas/src/painel/test/layout-comum.test.mjs` falha se as cópias divergirem.
