# Contratos entre os plugins

Os plugins não se importam entre si. Eles se encontram só por estes arquivos e comandos. Mudar um contrato é mudar todos os lados no mesmo PR.

## Pasta de estado

Tudo o que é de máquina (não de projeto) mora em `~/.claude/ichikawa/` (`$ICHIKAWA_HOME` sobrescreve, para teste). Nenhum plugin grava estado dentro do repositório do projeto. A `~` é o `HOME`; no Windows, onde o processo do app não tem `HOME`, é o `USERPROFILE` (`C:\Users\<você>`). Sem nenhum dos dois, a barra não grava nada e diz no log.

| Caminho | Dono (quem grava) | Quem lê |
|---|---|---|
| `ausente.json` | `barra`, `orquestracao` (`perguntas ausente on\|off`) | `orquestracao` (início da sessão, hook `ausencia-na-volta`, `perguntas ausente`) |
| `ausencias/<projeto>/<desde>.json` | `orquestracao` (`perguntas ausente entregue`) | `orquestracao` (hook `ausencia-na-volta`, `perguntas ausente`) |
| `tema.json` | `barra` (o botão de tema) | `barra` |
| `tema-do-app.json` | `barra` (o botão do céu do app) | `barra` |
| `efeitos.json` | `barra` (o botão de efeitos) | `barra` |
| `perguntas/<projeto>/Q<n>.json` | `orquestracao` (cria; `perguntas novidades` marca `lida`), Inari (resposta e descarte) — contrato versionado, abaixo | `orquestracao` (`perguntas vigiar` e `contar` entregam a resposta), Inari |
| `itens/<projeto>/F<n>.json` | `orquestracao` | `orquestracao`, Inari |
| `siglas.json` | `orquestracao` (`perguntas sigla`) — contrato versionado, abaixo | `orquestracao`, Inari |
| `pedidos/<uuid>.json` | `orquestracao` (a entrega da resposta, em `perguntas vigiar` e `contar`) | `barra` (o mod toma, executa e apaga) |
| `respostas-entregues/<projeto>/Q<n>-<chave>.json` | `orquestracao` (a marca de que a resposta já foi entregue) | `orquestracao` |
| `orquestradoras.json` | `orquestracao` (`perguntas papel orquestradora` e o início da sessão com o papel) | `orquestracao` (para onde vai a resposta de dona arquivada) |
| `sessoes-do-app.json` | `barra` (a cada 60 s) | `orquestracao` (a entrega da resposta, para saber se a dona vive) |
| `sessoes-procuradas.json` | `orquestracao` (o `perguntas vigiar` e o `contar`, quando a lista muda) | `barra` (pergunta ao app por cada uma) |
| `arquivado-em.json` | `orquestracao` (o `perguntas vigiar` e o `contar`, uma vez por dia: a hora da última limpeza) | `orquestracao` |
| `vigia-em.json` | `orquestracao` (o `perguntas vigiar`: `{ "em": "ISO-8601" }`, a hora da última volta) | `orquestracao` (outra volta só passados 25 s, ICH-F65) |
| `pastas.json` | `orquestracao` (todo `perguntas` rodado num repositório sem `--projeto`, só quando muda: `{ "<projeto>": "<pasta do repositório principal>" }`) | `orquestracao` (a importação da entrega da nuvem roda o `gh` nessa pasta) |
| `importacao-da-nuvem.json` | `orquestracao` (o `perguntas vigiar`: `{ "<projeto>": "ISO-8601" }`, a última leitura dos PRs do projeto) | `orquestracao` (outra leitura só passados 5 min, ICH-F70) |
| `numeracao/<colecao>/<projeto>.json` | `orquestracao` (a limpeza, antes de apagar) | `orquestracao` (o próximo número) |

- **`<projeto>`** é o nome da pasta raiz do repositório principal (pai do `git rev-parse --path-format=absolute --git-common-dir`), para todos os worktrees darem o mesmo nome.
- **Sigla do projeto**: 3 letras ou dígitos que antecedem o id na leitura (`IZA-F3`, `IZA-Q12`). Sai das 3 primeiras letras ou dígitos do nome, em maiúsculas, ou de `siglas.json` (`{ "<projeto>": "IZA" }`, gravado por `perguntas sigla`). O arquivo e o campo `id` seguem sem sigla (`F3.json`, `"id": "F3"`); o CLI aceita os dois formatos.
- **Um arquivo por registro.** Ninguém acrescenta linha a arquivo dividido. O próximo número sai do maior entre a pasta, o `arquivo/` e a marca `numeracao/<colecao>/<projeto>.json` (`{ "maior": N, "em": "ISO-8601" }`, que a limpeza grava antes de apagar e que nunca desce), e cria `Q<max+1>.json` com a flag `wx`; se o arquivo já existir (outra sessão ganhou), tenta o seguinte. Apagar a `Q1300` não faz a próxima voltar a `Q1`.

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

O nome do arquivo é o `desde` do período com `:` trocado por `-`. É a marca de que o resumo daquele período já saiu naquele projeto, gravada por `perguntas ausente entregue`. **Período pendente** = desligado há até 7 dias, sem a marca do projeto. O hook `ausencia-na-volta` (`UserPromptSubmit`) lê o pendente e, na sessão da orquestradora, lembra de entregar o resumo (`perguntas ausente resumo --md`), arquivar as donas livres (`perguntas ausente livres`: sessões de itens fechados que não são de item vivo nem a orquestradora, e que o `sessoes-do-app.json` mostra sem arquivar; sem esse arquivo, nenhuma) e marcar entregue. Com o modo ligado, a dona que termina não se arquiva: fica livre, e a orquestradora a reaproveita (limpa a conversa, ajusta o modelo, manda o brief; sem limpeza possível, manda o brief sem limpar).

### `tema.json`

```json
{ "tema": "claro", "em": "2026-11-13T21:15:00-03:00", "por": "barra" }
```

A escolha do botão de tema da barra. `tema` igual a `"claro"` é o claro (o céu de dia); sem arquivo, ilegível ou qualquer outro valor, o escuro (a noite, o padrão). `por` diz quem gravou (`barra`); `em` é ISO-8601. A barra grava direto, o arquivo é de uma linha, e relê a cada 2 s (uma escolha gravada por outra sessão chega em até 2 s). Nem a hora nem o `ausente.json` mudam o tema. O Inari não lê este arquivo.

### `tema-do-app.json`

```json
{ "ligado": false, "em": "2026-12-05T03:30:00-03:00", "por": "barra" }
```

O tema do app (o céu atrás da conversa no Claude desktop e no mobile, com a paleta puxada para ele): só `ligado` igual a `false` desliga; sem arquivo, ilegível ou qualquer outro valor, ligado (o padrão, que vem com o kit). Um para a máquina. Grava a barra, pelo botão `◐ Desligar céu` / `◑ Ligar céu` (o rótulo mostra a ação); `por` é `barra`. A barra relê este arquivo e o `tema.json` a cada 2 s e aplica `$.theme.set` com a cena da noite (`noite-do-kit-<nível>`, escuro) ou do dia (`dia-do-kit-<nível>`, claro), com o nível do `efeitos.json`, só quando muda; desligado depois de ter aplicado, `$.theme.clear`. Uma sessão que abre com o tema desligado não limpa nada (não apaga o tema de outro plugin). O Inari não lê este arquivo.

### `efeitos.json`

```json
{ "efeitos": "poucos", "em": "2026-12-05T18:30:00-03:00", "por": "barra" }
```

Quanto o céu se mexe no app e na barra. `nenhum` ("mínimo" no botão): o céu parado. `poucos` (o padrão; sem arquivo, ilegível ou valor desconhecido também): só as estrelas que piscam em degraus de 1 s e as nuvens em passinhos de 0,5 s, sem cadentes, halo, fagulhas ou brilhos. `completo`: tudo (medido em 18/11/2026: com o tema do app no completo, o app gastava ~68% de CPU contra ~18% com o tema desligado). Grava a barra, pelo botão `✺ Efeitos: poucos|completo|mínimo`, que cicla poucos → completo → mínimo → poucos; `por` é `barra`. A barra relê o arquivo a cada 2 s com o `tema-do-app.json`, troca a cena do app e, em `nenhum`, para também as estrelas da própria barra. O Inari não lê este arquivo.

### `perguntas/<projeto>/Q<n>.json` — versão 1

**Contrato versionado** (versão 1, de 04/12/2026, ICH-F62): outro programa (o Inari) lê e grava este arquivo. Acrescentar campo opcional não muda a versão; tirar ou renomear campo, mudar o sentido de um valor ou acrescentar estado é **mudança incompatível**: sobe a versão e é avisada à orquestradora do Inari antes do merge. Quem grava preserva os campos que não conhece e grava atômico (temporário na mesma pasta + `rename`). Só a limpeza de 7 dias apaga o arquivo, e só de pergunta `respondida` ou `descartada` (ver **Limpeza**, em itens); pergunta aberta nunca. Quem lê tolera o arquivo que some entre listar e ler.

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
| `estado` | `orquestracao`, Inari | `aberta` · `respondida` · `descartada` |
| `resposta`, `respondidaEm` | quem responde (`perguntas responder`, Inari) | texto não vazio e ISO-8601; `null` enquanto aberta |
| `lida` | quem responde grava `false` (Inari) ou `true` (o CLI, a sessão respondeu a si mesma); `perguntas novidades` grava `true` | `false` = a sessão ainda não leu a resposta |
| `via` | quem responde, opcional | `"inari"` quando veio do Inari; ausente, do CLI |
| `atualizadoEm` | todo mundo que grava | ISO-8601 da última gravação |

`sessao` é quem perguntou e recebe a resposta: o `--sessao`, senão a sessão do app que rodou o `perguntas nova` (`CLAUDE_CODE_HOST_SESSION_ID`), senão a dona gravada no item.

**Responder** (Inari): `estado: "respondida"`, `resposta`, `respondidaEm`, `atualizadoEm`, `lida: false`. Aceitar a recomendação grava a resposta `"Sim, siga a recomendação."`. **Descartar:** `estado: "descartada"`, `atualizadoEm`. Só se responde ou descarta pergunta `aberta`.

**Entrega da resposta** (ICH-F62, [ADR](adr/2026-12-04-vigia-das-respostas-no-contar.md)): quem grava a resposta não manda nada a ninguém; a entrega sai do estado do arquivo. Pergunta `respondida`, com `lida: false`, `resposta` não vazia e `respondidaEm` de até 30 min atrás vai à sessão (regra de destino em `pedidos/`, abaixo) uma vez só: quem entrega cria antes, com `wx`, a marca `respostas-entregues/<projeto>/Q<n>-<chave>.json` (`chave` = 16 primeiros hex do sha256 de `respondidaEm` + `\n` + `resposta`), e só quem criou grava o pedido. Roda em `perguntas vigiar`, que a barra chama a cada 30 s em toda sessão como vigia, e em `perguntas contar` (`vigias` do `barra.json`, abaixo). Sem destino, nada é marcado e a próxima volta tenta de novo; passados 30 min, a resposta fica para `perguntas novidades` (o início da sessão mostra as não lidas). Resposta nova à mesma pergunta (outro `respondidaEm`) é outra entrega. O entregador nunca regrava o arquivo da pergunta; as marcas de mais de 1 dia são apagadas na própria volta.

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

`historico` ganha uma linha só quando a etapa muda (`item nova`, `item etapa`, `item entregar`); o Inari soma o tempo de cada etapa (a que repete soma; a atual conta até agora). Item anterior ao registro não tem `historico`: o cartão diz "Sem registro das etapas" até a próxima mudança. `andamento` é o resumo que a dona passa com `--feito`/`--falta` em `item etapa` ou `item andamento` (o que não vier mantém o anterior); ausente, o cartão pede o resumo. `area` é o que o item vai tocar (`perguntas item area`, à mão ou `--do-plano`): caminhos relativos à raiz do repositório, arquivo ou pasta com `/` no fim. O mural do início da sessão e o hook `area-de-outro` leem; ausente, o item não tem área declarada.

**Limpeza (7 dias).** Uma vez por dia o `perguntas vigiar` (o vigia da barra, sem custo de token) ou o `contar` apaga, de todos os projetos, o que venceu; `perguntas arquivar` faz o mesmo na hora. A hora da última fica em `arquivado-em.json` (`{ "em": "ISO-8601" }`; sem a marca ou ilegível, limpa na hora). Vence:
- pergunta `respondida` ou `descartada` com `atualizadoEm` há mais de 7 dias (lida ou não);
- item em etapa final (`feito`, `parado`, `descartado`) com `entrega.em` (sem entrega, `atualizadoEm`) há mais de 7 dias, na pasta ou no antigo `arquivo/`, junto com o seu `custo/<projeto>/F<n>.json`;
- brief em `briefs/` com mais de 7 dias cujo nome não cita item vivo; arquivo com mais de 7 dias em `pedidos/` (raiz, `tomados/`, `falhos/`) e `avisos-de-area/`.

Conta a data mais nova do registro (o item reaberto e fechado de novo não vence pela entrega antiga). Com o modo ausente ligado, ou com período cujo resumo ainda não saiu no projeto (`ausencias/`), o que é de `desde` em diante fica, para o resumo da volta. Data ilegível ou ausente fica; marca de numeração ilegível para a limpeza antes de apagar. Nunca apaga pergunta aberta, item vivo, `ausente.json`, `ausencias/`, `orquestradoras.json`, `siglas.json`, temas, `efeitos.json`, `papeis/`, `custo/sessoes/`, `guardados/`. Apagar não volta; antes de apagar, a limpeza grava a marca de numeração (acima), para nenhum id se repetir.

**A entrega** é o que a dona grava ao terminar, tenha concluído ou não, logo antes de se arquivar (`perguntas item entregar`). Quem mostra só lê:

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

**Entrega da nuvem** (ICH-F70, [ADR](adr/2026-12-06-entrega-da-nuvem-pelo-pr.md)). Numa sessão no Claude Code on the web (`CLAUDE_CODE_REMOTE=true` no ambiente) o estado do kit é do Mac, não da máquina da nuvem. Lá, `perguntas item entregar` exige `--pr N` (para qualquer desfecho; `parado` sem código abre PR draft com o plano), grava local se o item existir e põe no fim do corpo do PR o bloco, um por item (entregar de novo troca o do mesmo item):

```
<!-- entrega-do-kit
{"versao":1,"item":"F70","sigla":"ICH","pr":104,"entrega":{ …o objeto acima… }}
-->
```

O JSON fica numa linha, com `>` escrito `\u003e` (o `-->` nunca aparece dentro). Sem `gh` (ou com ele falhando) o comando sai com erro e imprime o bloco, para a dona colar pelo MCP do GitHub. No Mac, o `perguntas vigiar` lê, de um projeto por volta e de cada um no máximo a cada 5 min (`importacao-da-nuvem.json`), `gh pr list --state all --limit 30 --json number,body` na pasta de `pastas.json`, só de projeto com item aberto sem entrega. Bloco válido (versão 1, `item` aberto e sem entrega no projeto, `sigla` igual à do projeto quando vier, `desfecho` conhecido, `resultado` não vazio; textos cortados em 4 000 caracteres) vira a entrega do item como no `entregar`, com `pr` = o número do PR onde o bloco está e três diferenças em `entrega`: `em` é a hora da importação (as novidades da orquestradora comparam com ela), `naNuvemEm` é a hora gravada na nuvem e `origem` é `"nuvem"`. Item já entregue não é relido: a segunda volta não duplica. O `contar` não importa (o prazo dele na barra é 3 s).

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

O custo medido do item, somado das sessões que o levaram (o custo de cada turno vai só ao item vivo da sessão naquele momento, então sessão reaproveitada não mistura itens). `equivalente` são tokens-equivalentes: entrada ×1, escrita de cache de 1 h ×2, de 5 min ×1,25, leitura de cache ×0,1, saída ×5. Não é preço por modelo, e o texto ao operador nunca usa R$ nem US$. Lido por `perguntas custo`. Sai com o item, quando a limpeza de 7 dias apaga o item.

### `avisos-de-area/<local_…>.json`

```json
{ "arquivos": { "src/a.ts": "ISO-8601" } }
```

Os arquivos que o hook `area-de-outro` já avisou a esta sessão (caminho relativo à raiz do repositório, hora do aviso): cada arquivo é avisado uma vez só por sessão.

### `sessoes-do-app.json`

```json
{ "lidoEm": "ISO-8601", "por": "local_…", "sessoes": [ { "sessionId": "local_…", "title": "ICH-F7 · tema", "cwd": "…", "originCwd": "…", "isArchived": false, "isRunning": true, "prNumber": 12, "prState": "OPEN", "lastActivityAt": "ISO-8601", "link": "claude://…" } ] }
```

O status ao vivo das sessões, que só o app enxerga. O mod da barra de toda sessão aberta, a cada 60 s, lê `list_sessions` (até 50) e a própria sessão (`get_session self`, que a lista não traz, vem primeiro) e grava por cima, de forma atômica (`.tmp` e rename, pelo `node`: o mod não tem rename próprio e o Windows não tem `mv`). Arquivo com `lidoEm` de menos de 50 s: não lê de novo (outra sessão acabou de gravar). Falha da leitura não apaga o arquivo. Quem lê casa a sessão com o item pelo `sessao` do item; quando esse id não está na lista ou está arquivado (gravado com o id do transcript, ou a dona foi reaberta), vale a sessão aberta do mesmo projeto cujo título começa pelo código do item (`IZA-F48 · …`, ICH-F38). Com `lidoEm` de mais de 3 min, não se deduz parada nem "rodando". A lista do app não traz sessão arquivada: a dona que se arquivou some do arquivo. Nada disso entra no contexto do modelo. Lido pelo `orquestracao` (início da sessão e entrega da resposta); a barra só o grava.

**Estado do item (ICH-F52).** Item sem `sessao` e sem sessão achada pelo título é **na fila · sem dona**: o início da sessão da orquestradora o lista como fila. Com a leitura fresca, a dona arquivada com `prState` `MERGED` é **falta fechar** (o número do PR é o último da sessão e pode não ser o do item; nada fecha o item sozinho); arquivada sem PR mergeado, **parada** ("arquivada sem gravar a entrega"); ausente do arquivo, **parada** ("não está aberta no app"). Com a leitura velha, só a fila é mostrada.

### `sessoes-procuradas.json`

```json
{ "em": "ISO-8601", "sessoes": ["local_…"] }
```

A lista não traz sessão arquivada, então a dona que se arquivou some de `sessoes-do-app.json`. O `perguntas vigiar` (a barra o roda a cada 30 s) e o `contar` gravam aqui, de forma atômica e só quando a lista muda, os ids do app (`local_` + 36) das donas de item vivo que não estão no arquivo. A barra, ao gravar `sessoes-do-app.json`, lê este arquivo e chama `get_session` de cada id que a lista não trouxe (até 20, sem repetir); o que vier entra no fim de `sessoes`, com `isArchived` e `prState`; recusa ou sessão apagada fica de fora.

### `orquestradoras.json`

```json
{ "<projeto>": { "sessao": "local_…", "em": "ISO-8601" } }
```

A sessão do app que tem o papel de orquestradora em cada projeto. `perguntas papel orquestradora` grava (com o `CLAUDE_CODE_HOST_SESSION_ID` de quem roda), e o início de toda sessão com o papel regrava, inclusive depois do /clear.

**`papeis/<session_id>.visto`** (ICH-F68): o instante ISO-8601 da última mensagem do operador à orquestradora. O hook `novidades-das-donas` (`UserPromptSubmit`) lê, põe na mensagem as entregas (`entrega.em`) e as perguntas abertas novas (`criadoEm`, com item, fora as da orquestradora) depois dele, e regrava. Sem o arquivo, só grava. Só a `orquestracao` lê e grava.

### `briefs/<projeto>/<data>-<item>.md`

O detalhe do brief que a orquestradora manda à dona (o brief da `start_session` fica em até 150 palavras e leva este caminho). Texto livre, escrito só pela orquestradora, lido pela dona. Mora aqui, e não em `docs/planos/` do projeto, para não deixar arquivo solto na pasta principal e para a trava `orquestradora-nao-edita` (que libera tudo em `~/.claude`) não perguntar. A limpeza apaga o brief com mais de 7 dias cujo nome não cita item vivo.

### `pedidos/<uuid>.json`

O kit (Node) não alcança as ferramentas do app; o mod da `barra` alcança. A entrega da resposta (`perguntas vigiar`, acima) grava o pedido e o mod da sessão de destino o executa na hora; os outros só entram como reserva depois de um prazo (abaixo).

```json
{ "tipo": "abrir-sessao", "sessao": "local_…", "texto": null, "criadoEm": "ISO-8601" }
{ "tipo": "responder", "sessao": "local_…", "texto": "…", "reserva": { "sessao": "local_…", "texto": "…" }, "criadoEm": "ISO-8601" }
```

**Para quem vai a resposta.** A sessão que perguntou, se `sessoes-do-app.json` (fresco) a mostra aberta. Arquivada, apagada ou pergunta sem sessão: a orquestradora do projeto, a de `orquestradoras.json` se aberta, senão a sessão aberta do projeto com "orquestradora" no título; o texto diz que a dona não vai receber e pede que ela aja. Com a leitura do app velha, vai à que perguntou com a orquestradora em `reserva`: se o app recusar a entrega porque a sessão está arquivada ou não existe, a barra manda o `texto` da reserva a ela. Sem ninguém, nenhum pedido: a resposta fica para `perguntas novidades`.

`tipo`: `responder` (manda `texto` à sessão como mensagem) · `abrir-sessao` (foca a sessão da pergunta; o kit não grava mais esse pedido desde a ICH-F34, porque o app só foca a própria sessão — a barra ainda o aceita). **Quem toma.** O mod da sessão de destino (`sessao`) toma na hora e entrega o `texto` como prompt na própria sessão, sem remetente. O da orquestradora da `reserva` toma depois de 20 s do `criadoEm`, e o de qualquer outra sessão viva depois de 40 s (a dona fechada ou parada). O que sai por `send_message` (de uma sessão para outra) começa com o aviso de que a resposta do operador veio "pelo Inari" e de que o remetente que o app mostra não sabe do que se trata, para ninguém responder a ele (ICH-F47). O mod toma o pedido renomeando-o para `pedidos/tomados/` (só um mod ganha; o rename e o apagar vão pelo `node`, iguais no macOS e no Windows), executa e apaga; falha vai a `pedidos/falhos/` com o motivo. Pedido de mais de 30 min é descartado.

Pedido vencido ou inválido também vai a `falhos/` com o motivo (fica o rastro, por 7 dias: a limpeza apaga o mais velho). O nome do arquivo segue `[A-Za-z0-9_-]+.json` e `sessao` segue `local_[A-Za-z0-9-]+`. **Limite do app:** `abrir-sessao` usa `open_session_in` com `target: "focus"`, que só mostra a própria sessão (`self`) ou uma que a sessão que tomou o pedido abriu, e só age com essa sessão na tela; fora disso o app diz que não mudou nada e o mod registra o texto no log.

### Caixa do Inari (fora da pasta de estado)

Com o app Inari instalado, `perguntas nova` também deixa um cartão na ilha dele. O contrato é do Inari (`docs/contratos.md` do repo inari, "Caixa de cartões"); aqui só o que o kit faz.

| Arquivo | Quem grava | Quem apaga |
|---|---|---|
| `<caixa>/entrada/<ROTULO>.json` (`ICH-Q34`) | `orquestracao` (`perguntas nova`) | `orquestracao` (ao responder, descartar ou consumir a saída) |
| `<caixa>/saida/<ROTULO>.json` | Inari (a resposta dada na ilha) | `orquestracao` (o Inari nunca apaga) |

- **`<caixa>`** é `$INARI_CAIXA`; sem ela, `~/Library/Application Support/Inari/caixa`. Com `ICHIKAWA_HOME` definido e `INARI_CAIXA` não (os testes), a caixa fica desligada: nada é lido nem gravado. Sem a pasta do Inari (`Application Support/Inari`) nada acontece e nenhuma pasta é criada. Falha de disco na caixa vira uma linha em stderr; a pergunta grava do mesmo jeito.
- **Entrada** (por temporário com `.` no começo + `rename`, modo 0600, até 64 KiB), campo ← pergunta: `id` ← rótulo com sigla · `origem` ← `kit-orquestracao` · `titulo` ← `titulo` · `corpo` ← `caso` · `seNaoDecidir` ← `seNaoDecidir` · `recomendacao` ← `recomendacao` · `projeto` ← projeto · `criadoEm` ← `criadoEm` · `resposta` ← `{ "tipo": "texto", "padrao": "Sim, siga a recomendação." }` · `versao` 1, `expiraEm` null.
- **Saída:** `{ "versao": 1, "id", "resposta", "respondidoEm" }`. Inválida ou pela metade, é ignorada e fica onde está; id que não seja de pergunta do kit existente também fica intocado.
- **Quando é consumida:** `perguntas novidades`, `listar`, `contar` e `vigiar` consomem antes de ler (a barra roda o `vigiar` a cada 30 s, então a resposta dada na ilha chega em até ~30 s). A pergunta ainda `aberta` vira `respondida` com `lida: false` e `via: "inari"` (aparece em `perguntas novidades`, e a entrega pelo arquivo, acima, leva a resposta à sessão); respondida por outra via, a saída só é apagada, sem regravar a resposta.
- Responder ou descartar por qualquer via apaga a entrada e a saída.

## Botões e vigias da barra: `barra.json`

Cada plugin que quer botão ou vigia na barra traz um `barra.json` na raiz dele (ao lado de `.claude-plugin/`). A `barra` lê o arquivo de cada plugin **instalado e ligado**. Plugin desligado ou ausente não aparece. `botoes` e `vigias` são opcionais, mas o arquivo precisa de ao menos um dos dois.

```json
{
  "botoes": [
    {
      "id": "abrir",
      "rotulo": "Abrir",
      "icone": "◫",
      "dica": "Abre a página local do plugin",
      "comando": ["node", "${CLAUDE_PLUGIN_ROOT}/bin/abrir.mjs"],
      "url": "http://127.0.0.1:4000",
      "contador": ["node", "${CLAUDE_PLUGIN_ROOT}/bin/contar.mjs"],
      "ordem": 20
    }
  ],
  "vigias": [
    { "id": "respostas", "comando": ["node", "${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs", "vigiar"] }
  ]
}
```

- `comando`: argv executado sem shell, com `${CLAUDE_PLUGIN_ROOT}` trocado pela pasta do plugin dono do arquivo. Roda desacoplado (`node -e <solta> <argv>`: o node faz `spawn` do argv com `detached` e a saída descartada, sem shell, e sai; igual no macOS e no Windows, que não tem `sh`; a variável `CLAUDE_PLUGIN_ROOT` também é passada); a barra não espera a saída.
- `url` (opcional): página local (`http://127.0.0.1…` ou `http://localhost…`; outra URL é recusada) que o clique abre no **navegador do app** (o painel de navegador do Claude, pela ferramenta `mcp__Claude_Browser__preview_start`). Com `url`, o `comando` roda sem desacoplar, com prazo de 10 s, e a barra espera ele terminar (é ele que sobe a página) antes de abrir. Sem a ferramenta (terminal), abre no navegador do sistema (`open` no macOS, `explorer.exe` no Windows); recusa ou erro do app vira aviso.
- `contador` (opcional): argv que imprime um número inteiro no stdout, mostrado como selo no botão. A barra o roda no máximo a cada 30 s, com prazo de 3 s; falha, `0` ou saída não numérica = sem selo. `dica` não aparece na barra (o motor não tem dica de botão); fica para documentação.
- `icone` (opcional): um glifo (até 2 caracteres, sem espaço) desenhado antes do rótulo, como `◫`. O app desenha o botão nativo, só com texto: por isso glifo, não SVG. Sem ele, ou inválido, a barra põe `✦`.
- `ordem`: menor fica à esquerda. Os botões próprios da barra vêm antes de todos, nesta ordem: tema (`☀`/`☾`), céu do app (`◐ Desligar céu` / `◑ Ligar céu`), efeitos (`✺ Efeitos: poucos|completo|mínimo`) e ausente (`◌ Ficar ausente` / `↩ Estou de volta`).
- **`vigias`** (opcional): lista de `{ id, comando }` (`id` no mesmo formato do `id` do botão, único no arquivo; `comando` é argv, com `${CLAUDE_PLUGIN_ROOT}` trocado). A barra roda cada vigia a cada 30 s, junto da leitura dos contadores, com prazo de 20 s (o do contador de botão segue 3 s) e sem shell. O prazo é de vigia porque ninguém espera por ele: o `contar` sob carga 39, em `nice 10`, levou 4,35 s dentro do app, e morto aos 3 s não entrega a resposta da volta (ICH-F65). A saída é ignorada: o que importa é o efeito colateral do comando. A falha (saída diferente de 0 ou prazo estourado) só vai ao log da barra quando se repete por 3 voltas seguidas (~90 s), uma vez por texto, e volta a contar do zero depois de uma volta boa: o estouro isolado da subida do app, com todas as sessões subindo juntas, não avisa (ICH-F65). Serve para trabalho periódico que não tem botão: o `orquestracao` declara o vigia `respostas` (`perguntas vigiar`: uma volta a cada 25 s na máquina toda, marcada em `vigia-em.json`; as outras sessões saem sem abrir nenhuma ficha), que entrega à sessão a resposta dada no Inari ([ADR](adr/2026-12-04-vigia-das-respostas-no-contar.md)). Vigia inválido (`id` ruim ou repetido, `comando` que não é lista de textos) é recusado com uma linha no log da barra, sem derrubar o resto do arquivo.

## Branches dos projetos

- `develop` é o tronco de trabalho: toda branch nasce dela e todo PR de trabalho entra nela, por squash.
- `main` é produção. Só recebe o release (avanço rápido da `develop`), e o push na `main` dispara o deploy.
- Projeto sem `develop`: o tronco é a `main`, e cada merge é release.
