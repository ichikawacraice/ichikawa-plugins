# Perguntas do kit no Inari (ICH-F57) — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [x]`).

Desenho: dispensado — o brief e o contrato do Inari (INA-F5, `docs/contratos.md` do repo inari) já decidem formato, pastas e quem apaga; o plano só escolhe onde o kit consome a saída.

**Objetivo:** `perguntas nova` deixa um cartão na caixa do Inari; a resposta dada lá volta como se fosse dada pelo Painel (fica em `perguntas novidades` e vai à sessão pela barra).
**Arquitetura:** um módulo `plugins/orquestracao/lib/caixa.mjs` só de arquivo (gravar cartão, ler saídas, limpar). O consumo da saída mora em `pagina.mjs`, ao lado do `responder` do Painel, e roda no servidor do Painel (por `fs.watch` na `saida/` + uma varredura ao subir) e no CLI (`novidades`, `listar`, `contar`). Responder por qualquer via apaga entrada e saída.
**Stack:** Node ESM, `node:test`.
**Branch:** `f57-caixa-inari` a partir de `origin/develop`.
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (o afetado do kit; gate completo no release).

## Contrato do Inari (fonte: `docs/contratos.md` do repo inari, seção "Caixa de cartões")

- Pasta `~/Library/Application Support/Inari/caixa/`; `entrada/<id>.json` é do produtor, `saida/<id>.json` é do Inari. O Inari nunca apaga; o produtor apaga as duas.
- Entrada: `{ versao: 1, id, origem, titulo, corpo, seNaoDecidir, recomendacao, projeto, resposta: { tipo: 'texto', padrao }, criadoEm, expiraEm: null }`. `id` = nome do arquivo sem `.json`, `[A-Za-z0-9._-]{1,128}`, sem `.` no começo. Gravar por temporário com `.` no começo + `rename`, modo 0600. Máx. 64 KiB.
- Saída: `{ versao: 1, id, resposta, respondidoEm }`.

## Restrições globais

- Textos em PT-BR. Sem dependência nova.
- Sem Inari (pasta `~/Library/Application Support/Inari` ausente) nada muda: sem cartão, sem erro, sem pasta criada.
- Falha de disco na caixa nunca derruba `perguntas nova` nem o Painel: a pergunta grava, a caixa é melhor esforço (escreve uma linha em stderr e segue).
- Nunca apagar arquivo da caixa que não seja de pergunta do kit existente.

## Foco de revisão

- Testes do kit não podem gravar na caixa real do operador → com `ICHIKAWA_HOME` definido e `INARI_CAIXA` não, a caixa fica desligada (teste na Tarefa 1).
- Saída de outra ferramenta na mesma pasta (id que não é `XXX-Qn` de pergunta existente) → intocada (teste na Tarefa 2).
- Saída de pergunta já respondida por outra via → não regrava a resposta, só limpa (teste na Tarefa 2).
- Saída inválida ou pela metade (JSON torto, sem `resposta`) → ignorada, não apagada, sem exceção (teste na Tarefa 1).
- Duas vias consumindo a mesma saída (servidor e CLI) → a resposta é registrada uma vez: só consome se a pergunta ainda está `aberta` (teste na Tarefa 2).

## Decisões assumidas

- *assumida, a confirmar:* a resposta do Inari segue o caminho do **Painel** (`lida: false` + pedido para a barra), não o do `perguntas responder` (que grava `lida: true` e não apareceria em `perguntas novidades`, critério de pronto do brief). Custo se errado: nenhum além de a sessão receber a resposta como mensagem.
- *assumida, a confirmar:* id do cartão = rótulo do operador (`ICH-Q34`); o projeto vem do campo `projeto` da entrada e, sem entrada, da sigla. Custo se errado: sigla repetida entre projetos sem entrada → saída fica sem consumo (não erra a pergunta).
- *assumida, a confirmar:* o servidor do Painel vigia `saida/` por `fs.watch` (evento, sem laço de relógio). Sem servidor no ar, a resposta é consumida na próxima `perguntas novidades`/`listar`/`contar` ou ao subir o Painel. Custo: atraso até alguém rodar um desses.
- *assumida, a confirmar:* a caixa recebe toda pergunta nova, inclusive no modo ausente.

### Tarefa 1: `lib/caixa.mjs` — gravar, ler e limpar

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/lib/caixa.mjs`
- Criar: `plugins/orquestracao/tests/caixa.test.mjs`

**Interfaces:**
- Produz:
  - `pastaDaCaixa(env = process.env): string | null` — `env.INARI_CAIXA` se definido; senão `null` se `env.ICHIKAWA_HOME` definido; senão `join(homedir(), 'Library', 'Application Support', 'Inari', 'caixa')`.
  - `caixaLigada(env = process.env): boolean` — `pastaDaCaixa` não nula **e** a pasta-mãe dela (`dirname`) existe.
  - `export const RESPOSTA_PADRAO = 'Sim, siga a recomendação.'` (o `pagina.mjs` passa a importar daqui em vez de declarar a sua).
  - `cartaoDe(projeto: string, p: Pergunta): object` — o JSON da entrada: `versao: 1`, `id: estado.rotulo(projeto, p.id)`, `origem: 'kit-orquestracao'`, `titulo: p.titulo`, `corpo: p.caso ?? ''`, `seNaoDecidir`, `recomendacao`, `projeto`, `resposta: { tipo: 'texto', padrao: RESPOSTA_PADRAO }`, `criadoEm: p.criadoEm`, `expiraEm: null`.
  - `gravarCartao(projeto, p, env = process.env): string | null` — desligada → `null`. Senão `mkdir -p entrada` (0700), grava `entrada/.<id>.<pid>.tmp` com modo 0600 e `rename` para `entrada/<id>.json`; devolve o caminho. Erro → stderr `caixa: <msg>` e `null`.
  - `lerSaidas(env = process.env): Array<{ id: string, resposta: string, respondidoEm: string|null, projeto: string|null }>` — cada `saida/*.json` não oculto, ≤ 64 KiB, JSON com `id` string igual ao nome e `resposta` string não vazia; `projeto` = `entrada/<id>.json`.projeto se a entrada existe e tem `origem === 'kit-orquestracao'`, senão `null`. Arquivo ruim é pulado. Pasta ausente ou caixa desligada → `[]`.
  - `limparCartao(projeto, idDaPergunta, env = process.env): void` — apaga `entrada/<rotulo>.json` e `saida/<rotulo>.json` se existirem; ignora `ENOENT` e caixa desligada.

- [x] **Passo 1: testes que falham** em `tests/caixa.test.mjs` (cada teste com `ICHIKAWA_HOME` e `INARI_CAIXA` em `mkdtemp`; `INARI_CAIXA` = `<tmp>/Inari/caixa` com `<tmp>/Inari` criado; apagar `CLAUDE_CODE_HOST_SESSION_ID` do ambiente como o `beforeEach` de `orquestracao.test.mjs`):
  - `sem a pasta do Inari não grava nada`: `INARI_CAIXA` aponta para `<tmp>/nada/caixa` → `gravarCartao` devolve `null` e `<tmp>/nada` não existe.
  - `com ICHIKAWA_HOME e sem INARI_CAIXA a caixa fica desligada`: `pastaDaCaixa({ ICHIKAWA_HOME: '/x' }) === null`.
  - `grava o cartão no formato do Inari`: pergunta `{ id: 'Q7', titulo: 'T', caso: 'C', seNaoDecidir: 'S', recomendacao: 'R', criadoEm: '2026-12-04T12:00:00.000Z' }` em projeto `ichikawa-plugins` → arquivo `entrada/ICH-Q7.json`, modo `0o600`, JSON `deepEqual` ao cartão com `id: 'ICH-Q7'`, `corpo: 'C'`, `resposta: { tipo: 'texto', padrao: 'Sim, siga a recomendação.' }`, `expiraEm: null`; nenhum outro arquivo na pasta.
  - `lê só saídas válidas`: saídas `ICH-Q7.json` válida, `.oculta.json`, `torta.json` (`{`), `ICH-Q8.json` com `id: 'OUTRO'`, `ICH-Q9.json` sem `resposta` → só a de `ICH-Q7`, com `projeto: 'ichikawa-plugins'` quando a entrada foi gravada e `projeto: null` quando não; os arquivos ruins continuam na pasta.
  - `limpar apaga entrada e saída`: depois de `limparCartao('ichikawa-plugins', 'Q7')` nenhum dos dois existe; segunda chamada não lança.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/caixa.test.mjs` → FAIL, módulo inexistente.
- [x] **Passo 3: implementar** `lib/caixa.mjs` com as assinaturas acima (usa `estado.rotulo`).
- [x] **Passo 4: ver passar** — mesmo comando → PASS.
- [x] **Passo 5: commit** — `feat: cartão da pergunta na caixa do Inari (ICH-F57)`

### Tarefa 2: ligar a caixa ao CLI e ao Painel, e docs

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/pagina.mjs` (`RESPOSTA_PADRAO` importado; `responder` chama `limparCartao`; novas `consumirRespostasDaCaixa` e `vigiarCaixa`; `servir` vigia)
- Mudar: `plugins/orquestracao/lib/cli.mjs` (`cmdPergunta`: `nova` grava o cartão; `responder`/`descartar` limpam; `novidades`/`listar`/`contar` consomem antes)
- Mudar: `plugins/orquestracao/tests/orquestracao.test.mjs` só se algum teste passar a tocar a caixa real (não deve: `ICHIKAWA_HOME` desliga)
- Teste: `plugins/orquestracao/tests/caixa.test.mjs` (casos de integração)
- Docs: `docs/contratos.md` (nova seção "Caixa do Inari (fora da pasta de estado)" depois de `pedidos/`, e o campo `via` em `perguntas/<projeto>/Q<n>.json`), `README.md` da raiz (uma frase na seção do orquestracao).

**Interfaces:**
- Consome: Tarefa 1 (`gravarCartao`, `lerSaidas`, `limparCartao`, `pastaDaCaixa`, `caixaLigada`, `RESPOSTA_PADRAO`).
- Produz:
  - `consumirRespostasDaCaixa(agora = Date.now(), app = lerSessoesDoApp(estado.raiz())): string[]` em `pagina.mjs` — para cada saída de `lerSaidas()`: `estado.separarId(id)` precisa dar sigla e `Q…`; projeto = `saida.projeto` ou o único de `estado.projetosDaSigla(sigla)` (zero ou mais de um → pula, intocada); pergunta inexistente → pula, intocada. Pergunta `aberta` → `estado.atualizar(..., { estado: 'respondida', resposta, respondidaEm: new Date().toISOString(), lida: false, via: 'inari' })` + `entregarResposta(p, projeto, resposta, app, agora)`. Aberta ou não, depois `limparCartao(projeto, p.id)`. Devolve os rótulos consumidos. Erro de uma saída (try/catch por saída) não para as outras.
  - `vigiarCaixa(): () => void` em `pagina.mjs` — se `caixaLigada()`: `mkdir -p saida`, `consumirRespostasDaCaixa()` uma vez, `fs.watch(saida)` com debounce de 200 ms chamando `consumirRespostasDaCaixa()`; devolve a função que fecha o watcher e o timer (noop sem caixa). `servir` chama e fecha no evento `close` do servidor; `criarServidor` não.

- [x] **Passo 1: testes que falham** em `tests/caixa.test.mjs`:
  - `perguntas nova grava o cartão e responder limpa`: rodar `main(['nova', '--titulo', 'T', '--caso', 'C', '--se-nao', 'S', '--recomendacao', 'R'], out)` como os testes de `orquestracao.test.mjs` fazem (mesmo jeito de fixar o projeto) → `entrada/<rótulo impresso>.json` existe; `main(['responder', '<rótulo>', 'ok'])` → entrada some.
  - `resposta do Inari vira novidade e vai à sessão`: pergunta aberta com `sessao: SESSAO_DO_APP` e cartão gravado; escrever `saida/<rótulo>.json` `{ versao:1, id, resposta:'pode', respondidoEm }`; `main(['novidades'])` → saída contém `→ pode`; pergunta `respondida`, `via: 'inari'`; um arquivo em `pedidos/` com `sessao: SESSAO_DO_APP` e texto terminando em `: pode`; entrada e saída apagadas.
  - `saída de pergunta já respondida só limpa`: pergunta `respondida` com `resposta: 'antes'` + saída `'depois'` → `consumirRespostasDaCaixa()` não muda `resposta`, nenhum pedido, saída apagada.
  - `saída alheia fica intocada`: `saida/OUTRA-COISA.json` válida e `saida/ZZZ-Q99.json` (sem pergunta) → continuam lá, nada lança.
  - `consumir duas vezes registra uma`: duas chamadas seguidas → um pedido só.
  - `o Painel consome a saída por evento`: `const fechar = vigiarCaixa()`; gravar a saída; esperar com prazo (laço `for` de até 50 × 100 ms) a pergunta ficar `respondida`; `fechar()` no `finally`.
- [x] **Passo 2: ver falhar** — `node --test plugins/orquestracao/tests/caixa.test.mjs` → FAIL nos novos.
- [x] **Passo 3: implementar** as mudanças em `cli.mjs` e `pagina.mjs` acima. `nova` chama `gravarCartao(alvo, p)` depois de `estado.criar` (imprime só o rótulo, como hoje). O `responder` do Painel chama `limparCartao(projeto, p.id)` depois de `entregarResposta`.
- [x] **Passo 4: docs** — `docs/contratos.md`: caminho, quem grava/apaga, formato do cartão (campo ← pergunta), quando é consumido (watch do Painel; `novidades`/`listar`/`contar`), `via: 'inari'`, a variável `INARI_CAIXA` e a regra do `ICHIKAWA_HOME`. README da raiz: uma frase.
- [x] **Passo 5: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → todos PASS.
- [x] **Passo 6: commit** — `feat: resposta dada no Inari volta pela caixa (ICH-F57)`

## Ondas

Onda 1: Tarefa 1 · Onda 2: Tarefa 2

## Andamento
Pré-voo: Tarefa 2 consome as 7 funções da Tarefa 1 como declaradas.
Tarefa 1: feita (onda 1, commit edcdd24, `node --test plugins/orquestracao/tests/caixa.test.mjs` → 5/5)
Tarefa 2: feita (onda 2, commit abaixo, `node --test plugins/orquestracao/tests/*.test.mjs` → 271/271, 5 rodadas seguidas)
Decisão: `consumirRespostasDaCaixa(agora, app = null)` lê o arquivo de sessões do app só quando há pergunta aberta a entregar — evita leitura a cada `listar` — custo se errado: nenhum.
Decisão: o Painel também varre a `saida/` a cada 60 s (`setInterval` com `unref`), além do `fs.watch` — o teste do evento falhou 1 em 3 sob carga: o FSEvents perde evento logo depois de começar a vigiar — custo se errado: um `readdir` por minuto.
