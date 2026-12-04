# Fluxo mais barato: medidor, mural de áreas e orquestradora despachante — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

## Desenho

**Intenção.** Os tokens estão evaporando nas sessões do Izanagi. A medição de 72h (30/11 a 03/12, 648 transcrições, ~1,37 bi de tokens-equivalentes) mostrou de onde vem o gasto:
- **~42%:** cada chamada relê a base fixa de ~110k tokens;
- **~17%:** compactação das donas (vão até ~266k, caem a ~136k e voltam a 209k em 40 chamadas);
- **~10%:** a orquestradora e as mensagens dela;
- **~114M:** subagentes `general-purpose`/`Explore` em Opus;
- **leituras:** o `Read` traz em média ~27k tokens por chamada.

O operador quer o fluxo mais barato. Quer também que sessões abertas por ele mesmo enxerguem o que corre em paralelo, sem depender da orquestradora. Decidido na ICH-Q37 (resposta: "Aprovo, planeja", 03/12).

**Objetivos**
1. **Medir o custo por item** (medidor): sem ele nenhuma das outras mudanças se prova.
2. **Mural de áreas:** toda sessão no repositório começa sabendo o que está em andamento e quem reivindicou quais arquivos, e é avisada quando edita arquivo de outro item vivo.
3. **Orquestradora despachante:** quebra o pedido, abre as donas e desliga o vínculo (`detach_session`) para não acordar a cada turno delas; as donas entregam pelo painel.
4. **Cortar desperdício que o kit controla:**
   - subagente `general-purpose`/`Explore` sem `model` é recusado e apontado ao `executor`/`explorador`;
   - `Read` sem limite em arquivo grande é recusado.

**Não-objetivos**
- Clear automático da dona em 150k: a conta mostrou que empata com a compactação. Só volta com o medidor provando o contrário.
- Cortar a saída do Bash: a média medida é ~700 tokens por chamada.
- Desligar conectores por sessão: `set_session_connector_enabled` vale para a conta inteira.
- Enxugar o MEMORY.md e o CLAUDE.md do Izanagi: é outro repositório, vai em item IZA.

**Anti-objetivos**
- Trava que impede trabalho legítimo: o aviso de área é aviso, não recusa.
- Mural que engorda a base fixa: tem teto de ~1k tokens.
- Hook lento que estoura o prazo de 10 s.

**Abordagens consideradas**
- **(A) Manter a orquestradora e só enxugar:** ganha pouco, e as sessões que o operador abre continuam cegas umas às outras.
- **(B) Tirar a orquestradora:** ganha ~10%, mas perde quem quebra pedido grande e escolhe o modelo.
- **(C) Mural + despachante (escolhida):** dá visão a qualquer sessão, venha de onde vier, e corta a maior parte do repasse. Segue o que Anthropic, Cognition e a doc oficial convergem: escrita num só fluxo, coordenação por registro e o mínimo de repasse entre agentes.

**Restrição descoberta ao ler a ferramenta.** `detach_session` não tem volta. Depois dele, a orquestradora não consegue mais limpar (`clear_session`) nem reaproveitar a dona. O modo ausente depende disso. Por isso o detach só acontece com o modo ausente desligado.

## Cabeçalho

**Objetivo:** medir o custo por item e baratear o fluxo das sessões com mural de áreas, orquestradora despachante e duas travas de desperdício.
**Arquitetura:**
- Um módulo puro (`lib/custo.mjs`) soma o `usage` dos transcripts de forma incremental. O hook Stop o chama a cada turno e grava em `~/.claude/ichikawa/custo/`.
- O item ganha o campo `area`. O SessionStart monta o mural a partir dos itens vivos, e um PostToolUse avisa quando a edição cai na área de outro item.
- Dois PreToolUse novos recusam o subagente sem modelo e a leitura grande sem limite.
- Skills e regras mudam o fluxo da orquestradora e da dona.

**Stack:** Node ESM, `node:test`, hooks do Claude Code (JSON na saída padrão).
**Branch:** `feat/fluxo-mais-barato` a partir de `origin/develop`.
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (o afetado aqui é o gate inteiro, ~20 s; CLAUDE.md, degrau 0). Não há typecheck.

## Restrições globais
- PT-BR em comentários, mensagens de hook e docs. Horários de São Paulo em todo texto que o operador lê.
- Hook com erro deixa passar: envolva tudo em `rodar(nome, fn)` de `hooks/comum.mjs`, e o `decidir`/função pura fica exportada para teste.
- Nada grava dentro do repositório do projeto: o estado mora em `estado.raiz()` (`ICHIKAWA_HOME` nos testes).
- Constante nomeada no lugar de número mágico.
- Sem dependência nova.
- **Pesos dos tokens-equivalentes**, os mesmos da medição:
  - entrada ×1;
  - escrita de cache 1h ×2;
  - escrita de cache 5 min ×1,25;
  - leitura de cache ×0,1;
  - saída ×5.
- Os pesos não dão preço por modelo: o texto mostrado ao operador diz "tokens-equivalentes", nunca R$ nem US$.
- Teste de servidor pede a porta 0. Teste que grava estado usa pasta temporária com `ICHIKAWA_HOME`.

## Foco de revisão
1. **Transcript de 250 MB na primeira rodada:** a leitura para em `MAX_BYTES_POR_RODADA`, guarda o offset no último `\n` completo e continua no turno seguinte, sem perder nem dobrar linha. (Teste na Tarefa 1.)
2. **A mesma `message.id` em várias linhas seguidas,** inclusive cortada entre duas rodadas, conta uma vez só. (Teste na Tarefa 1.)
3. **Sessão reaproveitada para outro item** (modo ausente): o custo do turno vai só para o item vivo daquela sessão naquele momento. (Teste na Tarefa 2.)
4. **Área em pasta** (`src/vtex-io/`) casa com arquivo dentro dela. Comparação pelo caminho relativo à raiz do repositório, igual em worktrees diferentes. O próprio item não se avisa. (Teste na Tarefa 6.)
5. **`Read` de imagem, PDF, arquivo inexistente ou com `limit`/`offset` passa;** só o texto grande e sem limite é recusado. (Teste na Tarefa 8.)

## Decisões assumidas
- *Assumida, a confirmar:* detach só com o modo ausente desligado. **Custo se errada:** com o modo ligado a orquestradora segue acordando a cada turno das donas, como hoje.
- *Assumida, a confirmar:* o aviso de área sai no PostToolUse (depois da edição, antes da próxima ação), não no PreToolUse. **Por quê:** o kit só tem o caminho de contexto pelo PostToolUse (`avisar`), e recusar travaria falso positivo. **Custo se errada:** a dona reverte uma edição já feita.
- *Assumida, a confirmar:* limite de leitura de 60 000 bytes (~15k tokens). **Custo se errada:** recusa demais (a dona passa `limit`) ou de menos (o medidor mostra).
- *Assumida, a confirmar:* o mural lista só os itens vivos do mesmo projeto e corta em 4 000 caracteres (~1k tokens).

---

### Tarefa 1: módulo de custo (soma incremental do transcript)

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/lib/custo.mjs`
- Teste: `plugins/orquestracao/tests/custo.test.mjs`

**Interfaces:**
- Produz:
  - `PESOS = { entrada: 1, escrita1h: 2, escrita5m: 1.25, leitura: 0.1, saida: 5 }`
  - `MAX_BYTES_POR_RODADA = 20 * 1024 * 1024`
  - `equivalente(usage): number`: aplica os pesos. Sem `cache_creation`, o `cache_creation_input_tokens` conta como 5 min.
  - `totaisVazios(): Totais`, com `Totais = { equivalente, entrada, escrita1h, escrita5m, leitura, saida, chamadas, compactacoes, contextoMax, porModelo: { [modelo]: equivalente } }`
  - `somarTotais(a: Totais, b: Totais): Totais`: `contextoMax` é o máximo dos dois; os outros campos somam.
  - `lerDesde(caminho, marca = { offset: 0, ultimoId: null }): { totais: Totais, marca }`: lê do `offset` até no máximo `MAX_BYTES_POR_RODADA`, processa só as linhas completas e devolve a marca nova (`offset` logo depois do último `\n` processado, `ultimoId` da última mensagem contada).
  - `transcriptsDaSessao(transcriptPath): string[]`: o próprio transcript e os `*.jsonl` de `<transcriptPath sem .jsonl>/subagents/`.
- **O que conta em `lerDesde`:**
  - linha `type: 'assistant'` com `message.usage`, uma vez por `message.id` (pula enquanto o id é igual a `ultimoId`);
  - `contextoMax` = maior `input + cache_creation + cache_read` visto;
  - `compactacoes` +1 a cada linha `type: 'system'`, `subtype: 'compact_boundary'`;
  - linha que não é JSON é ignorada.

- [x] **Passo 1: testes que falham:**
  - `equivalente pesa cada tipo de token`: `{input_tokens:10, cache_read_input_tokens:1000, output_tokens:2, cache_creation:{ephemeral_1h_input_tokens:100, ephemeral_5m_input_tokens:40}}` → `10 + 100 + 200 + 50 + 10 = 370`.
  - `conta a mesma message.id uma vez`: três linhas com o id `m1` e uma com `m2` → `chamadas === 2`.
  - `continua de onde parou sem perder nem dobrar`:
    - arquivo com 3 mensagens;
    - lê com `MAX_BYTES_POR_RODADA` simulado pequeno, via o parâmetro opcional `lerDesde(caminho, marca, { maxBytes })`;
    - relê com a marca devolvida até o fim;
    - a soma das rodadas é igual a uma leitura inteira, e a linha cortada no limite só conta na rodada seguinte.
  - `id cortado entre rodadas não conta duas vezes`: a primeira rodada termina numa linha de `m1`, a segunda começa com outra linha de `m1` → `m1` conta uma vez.
  - `conta compactações e o maior contexto`.
  - `acha os transcripts dos subagentes`: arquivo `x.jsonl` mais a pasta `x/subagents/a.jsonl` → os dois.
- [x] **Passo 2: ver falhar:** `node --test plugins/orquestracao/tests/custo.test.mjs` → FAIL, "Cannot find module '../lib/custo.mjs'".
- [x] **Passo 3: implementar** as funções acima em `lib/custo.mjs`. A leitura é por `openSync`/`readSync` a partir do offset, nunca `readFileSync` do arquivo inteiro.
- [x] **Passo 4: ver passar:** o mesmo comando → PASS.
- [x] **Passo 5: commit:** `feat: soma incremental do custo dos transcripts`.

### Tarefa 2: hook do custo por turno e `perguntas custo`

**Risco:** não
**Depende de:** Tarefa 1, Tarefa 4 (as duas mexem em `lib/cli.mjs`; esta vem depois)
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/custo-do-turno.mjs`
- Mudar: `plugins/orquestracao/lib/custo.mjs` (acrescenta `custoDoItem` e `formatarCusto`)
- Mudar: `plugins/orquestracao/lib/cli.mjs` (subcomando `custo` e linha na `AJUDA`)
- Teste: `plugins/orquestracao/tests/custo-do-turno.test.mjs`

**Interfaces:**
- Consome: `lerDesde`, `transcriptsDaSessao`, `somarTotais`, `totaisVazios` (Tarefa 1); `estado.listar`, `estado.sessaoDoAppAtual`, `estado.nomeDoProjeto`, `estado.gravarJson`, `estado.lerJson`, `estado.raiz`.
- Produz:
  - `registrarTurno({ transcriptPath, sessaoApp, projeto }, agora = new Date()): { delta: Totais, item: string | null }`
    - para cada transcript da sessão: lê desde a marca gravada em `custo/sessoes/<sessaoApp>.json` (`{ marcas: { [caminho]: marca }, totais, atualizadoEm }`), soma o delta e grava as marcas e os totais;
    - se há item vivo (sem `entrega`, etapa não final) com `sessao === sessaoApp`, soma o delta em `custo/<projeto>/<F>.json` (`{ item, totais, atualizadoEm }`) e devolve o id;
    - sem `sessaoApp` (fora do app), não grava nada e devolve `{ delta, item: null }`.
  - Em `lib/custo.mjs`: `custoDoItem(projeto, id): Totais | null` (lê `custo/<projeto>/<id>.json`) e `formatarCusto(totais): string` → `50,5 M tokens-equivalentes · 1.873 chamadas · 18 compactações · contexto máx. 267k`.
  - CLI:
    - `perguntas custo [F7] [--json]`: sem id, os itens do projeto com custo, do maior ao menor.
    - Linha: `IZA-F7 · <título> — 50,5 M eq · 1.873 chamadas · 18 compactações · contexto máx. 267k`.
    - Com id, a mesma linha mais `por modelo: claude-opus-5-5 92%, claude-sonnet-5-5 8%`.
- O hook (Stop) lê a entrada, pega `transcript_path` e `estado.sessaoDoAppAtual()` e chama `registrarTurno`. Não escreve nada na saída (não muda o turno).

- [x] **Passo 1: testes que falham:**
  - `soma o turno no item vivo da sessão`: um item `F1` com `sessao: 'local_…'`, transcript com 2 mensagens → `custo/<proj>/F1.json` com `chamadas === 2`.
  - `turno seguinte soma só o novo`: acrescenta 1 mensagem e chama de novo → `chamadas === 3`.
  - `sessão reaproveitada: o turno novo vai para o item novo`:
    - `F1` entregue e `F2` vivo, os dois com a mesma `sessao`;
    - o delta vai só para `F2`, e `F1` fica como estava.
  - `fora do app não grava`.
  - `perguntas custo lista do maior ao menor` e `perguntas custo F1` mostra `por modelo`.
- [x] **Passo 2: ver falhar:** `node --test plugins/orquestracao/tests/custo-do-turno.test.mjs` → FAIL.
- [x] **Passo 3: implementar** o hook e o subcomando. Número em pt-BR: `toLocaleString('pt-BR')`, e milhões com uma casa (`50,5 M`).
- [x] **Passo 4: ver passar:** o gate do orquestracao → PASS.
- [x] **Passo 5: commit:** `feat: custo por item medido a cada turno (perguntas custo)`.

### Tarefa 3: custo no cartão do Painel

**Risco:** não
**Depende de:** Tarefa 2
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/pagina.mjs` (`detalheDaSessao`, linhas ~127–138; `cartaoDeEntrega`, linhas ~90–95)
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs` (um teste novo no fim)

**Interfaces:**
- Consome: `custoDoItem(projeto, id)` e `formatarCusto(totais)` de `lib/custo.mjs` (Tarefa 2).
- Produz:
  - no detalhe da sessão, depois do total: `<p class="custo">Custo: 50,5 M tokens-equivalentes · 18 compactações · contexto máx. 267k</p>`;
  - na entrega, a mesma linha dentro do `<details>`;
  - sem custo gravado, nada (sem placeholder).

- [x] **Passo 1: teste que falha:** `cartão mostra o custo do item quando há`: grava `custo/<proj>/F1.json` com `equivalente: 50_500_000, compactacoes: 18, contextoMax: 267_000` → `html(...)` contém `Custo: 50,5 M tokens-equivalentes` e `18 compactações`; sem o arquivo, não contém `Custo:`.
- [x] **Passo 2: ver falhar:** gate do orquestracao → FAIL no teste novo.
- [x] **Passo 3: implementar** a linha nos dois cartões, com `formatarCusto` (sem a parte de chamadas: o cartão mostra `Custo: ` + equivalente, compactações e contexto máx.).
- [x] **Passo 4: ver passar** → PASS.
- [x] **Passo 5: commit:** `feat: Painel mostra o custo do item`.

### Tarefa 4: área do item (`perguntas item area`)

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/lib/area.mjs`
- Mudar: `plugins/orquestracao/lib/cli.mjs` (ação `area` em `cmdItem`, opções `arquivos` e `do-plano` em `OPCOES`, linha na `AJUDA`)
- Teste: `plugins/orquestracao/tests/area.test.mjs`

**Interfaces:**
- Produz:
  - `areaDoPlano(texto: string): string[]`
    - pega os caminhos entre crases das linhas `- Criar: `, `- Mudar: ` e `- Teste: ` do plano;
    - tira o sufixo `:123-145` e o comentário entre parênteses depois da crase;
    - tira duplicados e mantém a ordem.
  - `normalizarArea(lista: string[]): string[]`: tira `./` do começo e espaços; pasta termina em `/`.
  - `tocaArea(caminhoRelativo: string, area: string[]): string | null`: devolve a entrada da área que casa (igual ao arquivo, ou pasta que é prefixo), ou `null`.
  - CLI: `perguntas item area F7 --arquivos "a.ts,src/b/" | --do-plano docs/planos/x.md` grava `item.area = { arquivos: [...], em: ISO }` por `estado.atualizar` e imprime `IZA-F7 · área: a.ts, src/b/`. Sem nenhuma das duas opções, imprime a área atual.

- [x] **Passo 1: testes que falham:**
  - `areaDoPlano lê Criar, Mudar e Teste`: um trecho com `- Mudar: \`lib/cli.mjs\` (subcomando)` e `- Mudar: \`lib/pagina.mjs:90-95\`` → `['lib/cli.mjs', 'lib/pagina.mjs']`.
  - `tocaArea casa arquivo e pasta`: `tocaArea('src/vtex-io/o-workspace.ts', ['src/vtex-io/'])` → `'src/vtex-io/'`; `tocaArea('src/outro.ts', ['src/vtex-io/'])` → `null`.
  - `perguntas item area grava pelo plano`.
- [x] **Passo 2: ver falhar:** `node --test plugins/orquestracao/tests/area.test.mjs` → FAIL.
- [x] **Passo 3: implementar** `lib/area.mjs` e a ação no CLI.
- [x] **Passo 4: ver passar** → PASS.
- [x] **Passo 5: commit:** `feat: item declara a área que vai tocar`.

### Tarefa 5: mural no início de toda sessão

**Risco:** não
**Depende de:** Tarefa 4
**Arquivos:**
- Mudar: `plugins/orquestracao/hooks/inicio.mjs` (nova `muralDoProjeto` e a chamada em `contexto`)
- Teste: `plugins/orquestracao/tests/mural.test.mjs`

**Interfaces:**
- Consome: `item.area.arquivos` (Tarefa 4), `estado.listar`, `estado.rotulo`, `estado.sessaoDoAppAtual`.
- Produz:
  - `LIMITE_DO_MURAL = 4000` (caracteres)
  - `muralDoProjeto(projeto, sessaoAtual): string | null`. Os itens vivos (sem `entrega`, etapa não final) de **outras** sessões, um por linha:
    - formato: `IZA-F7 · <título> — <etapa>[ · PR #N] · área: a, b, c (+N)`, com no máximo 5 entradas da área; sem área, `· área não declarada`;
    - abre com a linha `Em andamento neste projeto (não edite a área de outro item sem combinar):`;
    - passou do limite, corta na última linha inteira e fecha com `… e mais N itens (perguntas item listar)`;
    - sem item de outra sessão, `null`.
  - Em `contexto(entrada)`: o mural entra para **qualquer** papel, depois da sigla.
  - Se a sessão atual não tem item vivo e há mural, acrescenta: `Esta sessão não tem item: antes de editar código, \`perguntas item nova "<título>" --sessao <local_…>\` e, com o plano escrito, \`perguntas item area F7 --do-plano <plano>\`.`

- [x] **Passo 1: testes que falham:**
  - `mural lista os itens de outras sessões com a área`;
  - `o item da própria sessão fica de fora`;
  - `corta em LIMITE_DO_MURAL e diz quantos faltam` (30 itens com área longa → texto ≤ 4000 e termina em `e mais`);
  - `sem item de outra sessão, null`.
- [x] **Passo 2: ver falhar:** `node --test plugins/orquestracao/tests/mural.test.mjs` → FAIL.
- [x] **Passo 3: implementar.**
- [x] **Passo 4: ver passar:** o gate do orquestracao (o `orquestracao.test.mjs` testa `contexto`) → PASS.
- [x] **Passo 5: commit:** `feat: mural do que está em andamento no início da sessão`.

### Tarefa 6: aviso de edição na área de outro item

**Risco:** não
**Depende de:** Tarefa 4
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/area-de-outro.mjs`
- Teste: `plugins/orquestracao/tests/area-de-outro.test.mjs`

**Interfaces:**
- Consome: `tocaArea` (Tarefa 4), `caminhoDe`, `avisar`, `lerEntrada`, `rodar` de `hooks/comum.mjs`, `estado.listar`, `estado.nomeDoProjeto`, `estado.sessaoDoAppAtual`.
- Produz:
  - `relativoAoRepositorio(caminhoAbsoluto, cwd): string | null`, por `git rev-parse --show-toplevel` com `timeout` de 5 s;
  - `decidir(entrada, sessaoAtual): string | null`:
    - acha o primeiro item vivo de outra sessão cuja área casa;
    - devolve `Este arquivo está na área do IZA-F9 · <título> (<entrada da área>), em <etapa>. Combine antes de seguir: veja \`perguntas item ver IZA-F9\`; se a mudança é sua de fato, siga e diga na entrega.`;
    - avisa uma vez por par (sessão, arquivo): marca em `estado.raiz()/avisos-de-area/<sessaoAtual>.json`.
  - No `main`: `avisar(motivo)` quando há motivo.

- [x] **Passo 1: testes que falham:**
  - `avisa quando o arquivo está na área de outro item vivo`;
  - `não avisa no próprio item nem em item entregue`;
  - `avisa uma vez por arquivo na mesma sessão`;
  - `pasta da área casa com arquivo dentro, em worktree diferente`: dois `git init` temporários com a mesma estrutura relativa; o caminho relativo é o que casa.
- [x] **Passo 2: ver falhar** → FAIL.
- [x] **Passo 3: implementar.**
- [x] **Passo 4: ver passar** → PASS.
- [x] **Passo 5: commit:** `feat: aviso ao editar arquivo da área de outro item`.

### Tarefa 7: subagente genérico precisa de modelo

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/subagente-no-modelo.mjs`
- Teste: `plugins/orquestracao/tests/subagente-no-modelo.test.mjs`

**Interfaces:**
- Produz: `decidir(entrada): string | null` para `tool_name` `Agent` ou `Task`.
  - `subagent_type` ausente, `general-purpose` ou `Explore`, e `model` vazio → recusa com: `subagente <tipo> sem model roda em Opus (medido no Izanagi em 03/12: 114 M tokens-equivalentes em 72h). Para escrever código de plano fechado use subagent_type "orquestracao:executor" (Sonnet); para buscar e ler, "orquestracao:explorador" (Haiku). Se o genérico é o certo, passe model explicitamente.`
  - Outros tipos, ou `model` preenchido → `null`.
  - `subagent_type: 'fork'` passa (herda por desenho).

- [x] **Passo 1: testes que falham:** recusa `general-purpose` sem model; recusa `Explore` sem model; recusa sem `subagent_type`; passa com `model: 'haiku'`; passa `orquestracao:executor`; passa `fork`.
- [x] **Passo 2: ver falhar** → FAIL.
- [x] **Passo 3: implementar** no molde de `hooks/modelo-da-dona.mjs` (`responder('deny', motivo)`).
- [x] **Passo 4: ver passar** → PASS.
- [x] **Passo 5: commit:** `feat: subagente genérico sem modelo é recusado`.

### Tarefa 8: leitura grande sem limite

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/leitura-grande.mjs`
- Teste: `plugins/orquestracao/tests/leitura-grande.test.mjs`

**Interfaces:**
- Produz:
  - `LIMITE_DE_LEITURA_BYTES = 60_000`
  - `SEM_LIMITE = /\.(png|jpe?g|gif|webp|svg|pdf|ipynb)$/i`
  - `decidir(entrada): string | null` para `tool_name: 'Read'`:
    - passa com `limit` ou `offset`, extensão em `SEM_LIMITE`, arquivo inexistente ou tamanho ≤ limite;
    - senão recusa com: `<arquivo> tem <N> KB (~<N/4> mil tokens) e iria inteiro para o contexto, que toda chamada seguinte relê. Leia o trecho: Grep pelo que procura e Read com offset/limit (o arquivo tem <L> linhas).`

- [x] **Passo 1: testes que falham:** arquivo temporário de 70 000 bytes sem limite → recusa, com o número de linhas; com `limit: 200` → passa; 10 000 bytes → passa; `.png` grande → passa; inexistente → passa.
- [x] **Passo 2: ver falhar** → FAIL.
- [x] **Passo 3: implementar** (`statSync` para o tamanho; as linhas contadas só quando recusa).
- [x] **Passo 4: ver passar** → PASS.
- [x] **Passo 5: commit:** `feat: leitura grande sem limite é recusada`.

### Tarefa 9: ligar os hooks, mudar o fluxo nas skills e documentar

**Risco:** não
**Depende de:** Tarefas 2, 3, 5, 6, 7, 8
**Arquivos:**
- Mudar: `plugins/orquestracao/hooks/hooks.json`:
  - Stop → `custo-do-turno.mjs`;
  - PostToolUse `Edit|Write|MultiEdit` → `area-de-outro.mjs`;
  - PreToolUse `Agent|Task` → `subagente-no-modelo.mjs`;
  - PreToolUse novo matcher `Read` → `leitura-grande.mjs`;
  - todos com `timeout: 10`.
- Mudar: `plugins/orquestracao/skills/orquestradora/SKILL.md`:
  - **"Pedido novo", passo 3:** depois de `perguntas item etapa … --sessao`, com o modo ausente desligado, `detach_session` na dona. O brief ganha a linha `Orquestradora: <local_… desta sessão> (para pedir modelo maior)`.
  - **"Enquanto as donas trabalham":** dona desligada não manda nota. O andamento é lido no Painel ou em `perguntas item listar` quando o operador pede. Antes de `SendMessage`, a conferência de dona viva passa a ser `list_sessions` sem `linked` (a dona desligada não aparece em `linked`). O aviso de arquivada não chega mais: a entrega gravada é o recado.
  - **"Modo ausente":** as donas abertas com o modo ligado não se desligam, para poderem ser reaproveitadas.
- Mudar: `plugins/orquestracao/skills/dona/SKILL.md`:
  - **passo 2:** depois do plano, `perguntas item area IZA-F7 --do-plano <plano>`;
  - **passo 1:** o mural do início diz o que corre em paralelo, e arquivo na área de outro item se combina antes;
  - **pedido de modelo maior:** pelo `local_…` da orquestradora que o brief traz.
- Mudar: `plugins/orquestracao/regras.md`, duas linhas em "Qualidade sem gargalo":
  - sessão sem item cria o item e declara a área antes de editar código;
  - `Read` com `offset`/`limit` em arquivo grande, e subagente genérico só com `model`.
- Mudar: `README.md`: seção `orquestracao` (Hooks, CLI `perguntas`, Painel) com os 4 hooks, `perguntas custo`, `perguntas item area` e a linha de custo no cartão.
- Mudar: `docs/contratos.md`:
  - `itens/<projeto>/F<n>.json` ganha o campo `area`;
  - seções novas `custo/sessoes/<local>.json`, `custo/<projeto>/F<n>.json` e `avisos-de-area/<local>.json`.
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs` (os testes que leem skill e `hooks.json`).

**Interfaces:**
- Consome: os nomes de arquivo dos hooks das Tarefas 2, 6, 7 e 8, e os comandos `perguntas custo` e `perguntas item area`.

- [x] **Passo 1: teste que falha:**
  - `hooks.json registra os hooks novos`: lê o JSON; `custo-do-turno.mjs` no Stop; `leitura-grande.mjs` com matcher `Read`; `subagente-no-modelo.mjs` no `Agent|Task`; `area-de-outro.mjs` no PostToolUse de edição.
  - `skill da orquestradora manda desligar a dona fora do modo ausente`: o texto contém `detach_session` e `modo ausente`.
- [x] **Passo 2: ver falhar** → FAIL.
- [x] **Passo 3: implementar** as mudanças de texto e o JSON.
- [x] **Passo 4: ver passar:** os quatro comandos do gate (CLAUDE.md) → todos PASS. Depois, `grep -n "linked" plugins/orquestracao/skills/orquestradora/SKILL.md` e conferir que nenhuma instrução ainda depende de `linked` para dona desligada.
- [x] **Passo 5: commit:** `feat: orquestradora despachante e hooks de economia ligados`.

## Ondas

- **Onda 1:** Tarefas 1, 4, 7, 8.
- **Onda 2:** Tarefas 2, 5, 6. A 2 e a 4 dividem o `cli.mjs`; a 4 já fechou na onda 1.
- **Onda 3:** Tarefa 3.
- **Onda 4:** Tarefa 9, sozinha: `hooks.json`, skills e docs que todas usam.

## Fora deste plano (sem executora aqui)

- **Izanagi:** enxugar o `memory/MEMORY.md` (~6k tokens, índice de 25 KB) e o `CLAUDE.md` (~7,4k) do projeto. Vai em item IZA, aberto no Izanagi.
- **Conectores da conta:** decisão do operador; não há como desligar por sessão. Hoje há Figma em dobro, Drive em dobro, campanhas de e-mail e artifacts.
- **Hook quebrado:** `~/.claude/scripts/izanagi/registro-redigido.js` falha em toda chamada de ferramenta (falta o `observe-runner.js`). Está fora do kit; vai no mesmo item IZA.
- **Depois de uma semana de medidor:** rever o limiar de compactação e o clear entre tarefas com os números por item.

## Andamento

- Pré-voo: as interfaces entre tarefas batem (custo T1→T2→T3; área T4→T5/T6); sem conflito.
- Tarefa 1: feita (onda 1, commit 53b6fb3, `node --test tests/custo.test.mjs` → 11/11).
- Tarefa 4: feita (onda 1, commit c4d1f82, `tests/area.test.mjs` → 5/5).
- Tarefa 7: feita (onda 1, commit 3736d59, `tests/subagente-no-modelo.test.mjs` → 7/7).
- Tarefa 8: feita (onda 1, commit 031f082, `tests/leitura-grande.test.mjs` → 8/8).
- Tarefa 2: feita (onda 2, commit 3d5b724, gate do orquestracao → 255/255).
- Tarefa 5: feita (onda 2, commit 01ea1e1, gate do orquestracao → 255/255).
- Tarefa 6: feita (onda 2, commit 39bdbc2, `tests/area-de-outro.test.mjs` → 4/4).
- Tarefa 3: feita (onda 3, commit 4262525, gate do orquestracao → 256/256).
- Tarefa 9: feita (onda 4, gate do orquestracao → 258/258).
- Decisão: `lerDesde` pula toda linha com a mesma `message.id` do `ultimoId` (seguidas ou cortadas entre rodadas); mensagem sem id sempre conta — é o que o foco 2 pede — custo se errado: chamada sem id dobrada (não visto nos transcripts).
- Decisão: `areaDoPlano` pega só o primeiro caminho entre crases de cada linha `Criar/Mudar/Teste`, e área vazia dá erro em vez de gravar lista vazia — evita pegar crase do comentário — custo se errado: linha com dois arquivos perde o segundo.
- Decisão: o mural entra para todo papel, então três asserts de `fila-no-inicio.test.mjs` que procuravam o título no texto inteiro passaram a olhar só as linhas da fila e das paradas — a intenção do teste continua — custo se errado: nenhum no código.
- Decisão: `perguntas custo F7` põe o `por modelo` numa segunda linha indentada; sem custo medido, erro "ainda sem custo medido" — custo se errado: só formato.
- Decisão: a Tarefa 3 foi feita direto (pequena) e ganhou a regra `.custo` em `lib/publico/perguntas.css`, fora da lista de arquivos — sem estilo a linha herdaria o corpo do cartão — custo se errado: nenhum.
- Decisão: o `plugins/orquestracao/README.md` não existe; a documentação foi só no README da raiz — custo se errado: nenhum.
- Revisão (orquestracao:revisor, diff de ~473 linhas de código): 1 Crítico, 1 Importante, 12 Menores. Corrigidos, com teste vermelho→verde (gate do orquestracao → 260/260):
  - Crítico: o mural listava item da fila (sem `sessao`) como em andamento; agora só itens com dona de outra sessão, e o assert de `fila-no-inicio` voltou a procurar `Sem dona ainda`.
  - Importante: o turno em que a dona entrega não chegava ao item; sem item vivo, vai para o item da sessão entregue depois do último Stop.
  - Menor 13: `porModelo` em `docs/contratos.md` é número (erro de doc deste PR).
- Menor (adiado): linha maior que `MAX_BYTES_POR_RODADA` trava o medidor da sessão (`lib/custo.mjs`, `lerBloco`).
- Menor (adiado): fora do app o hook de custo relê o transcript e descarta (sair cedo sem `sessaoApp`).
- Menor (adiado): na primeira rodada após o release, o histórico inteiro da sessão cai no item vivo atual.
- Menor (adiado): `claude -p` filho herda o `local_…` do pai e grava o custo sem trava (marca por `session_id`).
- Menor (adiado): área com caminho absoluto ou pasta sem `/` final grava e nunca casa (converter no CLI).
- Menor (adiado): `area-de-outro` e `custo-do-turno` tiram o projeto do `cwd`, não do arquivo.
- Menor (adiado): a linha "Esta sessão não tem item" vai também para a orquestradora.
- Menor (adiado): a recusa do subagente diz "roda em Opus" mesmo em sessão Sonnet.
- Menor (adiado): `leitura-grande` conta linhas com `readFileSync` do arquivo inteiro.
- Menor (adiado): dona desligada que termina com o modo ausente ligado fica livre e órfã (não se arquiva).
- Menor (adiado): arquivo de custo incompleto derruba o `html()` do Painel (`custoDoItem` sem `totaisVazios()` por baixo).
