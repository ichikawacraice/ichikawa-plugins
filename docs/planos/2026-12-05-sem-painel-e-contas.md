# Sem o Painel e sem o contas; o tema na barra (ICH-F64) — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

Desenho: dispensado — o brief do ICH-F64 decide o que sai, o que fica (o Inari lê) e o que entra na barra; as escolhas que sobraram estão em "Decisões assumidas".

**Objetivo:** tirar do kit o Painel do `orquestracao` (porta 4747) e o plugin `contas` inteiro (porta 4791), que passam a viver só no app Inari, e levar para a barra os controles de tema que só existiam na gaveta das duas páginas.
**Arquitetura:** o CLI `perguntas` e os arquivos em `~/.claude/ichikawa/` ficam (o Inari lê). O que era só da página sai (`lib/pagina.mjs`, `lib/publico/`, `lib/uso.mjs`, `lib/kit.mjs`, as funções de tema do `estado.mjs`). As duas funções da página que o CLI usa (`consumirRespostasDaCaixa`, `arquivarTudo`) mudam de casa. O contador do botão Painel (`perguntas contar`, a cada 30 s) é o vigia que entrega as respostas do Inari (ICH-F62): ele vira um **vigia** sem botão no `barra.json`, campo novo do contrato.
**Stack:** Node ESM (`node --test`), mod da barra em TSX (`claude plugin test`).
**Branch:** `f64-sem-painel-e-contas` a partir de `origin/develop`
**Verificação por tarefa:** o gate do CLAUDE.md, já sem o contas:
`node --test plugins/orquestracao/tests/*.test.mjs` · `node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs` · `claude plugin test plugins/barra`. Sem typecheck no projeto.

## Restrições globais
- Não mudar o formato de nenhum arquivo em `~/.claude/ichikawa/` (perguntas, itens, sessões, ausente, caixa, pedidos, `tema.json`, `tema-do-app.json`, `efeitos.json`, `sessoes-do-app.json`). A barra grava `tema-do-app.json` e `efeitos.json` no mesmo formato que a página gravava: `{ "ligado": bool, "em": ISO, "por": "barra" }` e `{ "efeitos": "nenhum|poucos|completo", "em": ISO, "por": "barra" }`, `em` como o `textoDoTema` faz (`isoSaoPaulo`).
- Rótulos e textos de tela em PT-BR; README já em inglês (PR #97): o que mudar nele se escreve em inglês.
- Sem `console.log`. Commit `tipo: descrição`.

## Foco de revisão
- Inari responde uma pergunta com o Painel fechado → a resposta tem de chegar à sessão em ≤ 30 s, como hoje: o vigia `perguntas contar` tem de continuar rodando pela barra (Tarefa 2, teste do vigia).
- `perguntas arquivar` e os comandos que consomem a caixa (`consumirDaCaixa`) seguem funcionando sem `pagina.mjs` (Tarefa 1, testes existentes que mudam de import).
- Clique no botão do céu desligando → grava `ligado: false`, o céu do app sai na hora (`theme.clear`), e a leitura de 2 s não desfaz o clique (geração, como o `alternarTema`).
- Clique no botão de efeitos → ciclo `poucos → completo → nenhum → poucos`, grava o arquivo e a cena troca.
- `barra.json` antigo sem `vigias` e com `botoes` segue válido; `barra.json` só com `vigias` (sem `botoes`) também.

## Decisões assumidas
- *Assumida, a confirmar:* o vigia é um campo novo `vigias` no `barra.json` (`[{ id, comando }]`, rodado a cada 30 s com prazo de 3 s, saída ignorada), em vez de manter um botão com contador. Custo se errado: o operador queria o selo com o número de perguntas na barra; volta como botão com `contador` sem mexer no resto.
- *Assumida, a confirmar:* o interruptor dos efeitos vai para a barra como botão que cicla os três níveis (só existia na gaveta das páginas).
- *Assumida, a confirmar:* rótulos dos botões novos: céu do app `◐ Desligar céu` / `◑ Ligar céu`; efeitos `✺ Efeitos: poucos|completo|mínimo` (o nível atual; "mínimo" é o `nenhum`, como na gaveta).
- `tema-do-painel.json` sai: só as duas páginas o liam, e o código do Inari (conferido em `~/Developer/Projects/inari`, `git grep`) não lê nenhum arquivo de tema.
- `sessoes-procuradas.json` sai da barra: só a página gravava.
- O pedido `abrir-sessao` (só a página gravava) fica na barra: formato de `pedidos/` está fora do escopo.
- O hook `pergunta-no-painel.mjs` mantém o nome do arquivo (é importado e listado no `hooks.json`); só o texto troca "painel" por "Inari".
- O ICH-F63 (README em inglês) já foi mergeado no PR #97: não há segundo PR; este edita o README inglês.

## Mapa de arquivos

| Arquivo | O que acontece |
|---|---|
| `plugins/orquestracao/lib/pagina.mjs`, `lib/publico/**`, `lib/uso.mjs`, `lib/kit.mjs` | saem |
| `plugins/orquestracao/tests/uso.test.mjs`, `tests/kit.test.mjs` | saem |
| `plugins/orquestracao/lib/caixa.mjs` | recebe `consumirRespostasDaCaixa()` (sem mudar o corpo) |
| `plugins/orquestracao/lib/cli.mjs` | sem `pagina`; `arquivarTudo` local; import da caixa |
| `plugins/orquestracao/lib/estado.mjs` | sem as funções de tema/efeitos |
| `plugins/orquestracao/barra.json` | só `{ "vigias": [{ "id": "respostas", "comando": ["node", "${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs", "contar"] }] }` |
| `plugins/orquestracao/hooks/*.mjs` | textos "Painel" → "Inari"; comentário do `skill-no-pedido` |
| `plugins/orquestracao/tests/*.test.mjs` citados no grep | sem os testes da página e de tema |
| `plugins/barra/hooks/{logica,register,ceu,sessoes}.ts(x)`, `types/index.d.ts`, `tests/*` | vigias, botões de céu e efeitos, sem procuradas |
| `plugins/contas/**` | sai |
| `.claude-plugin/marketplace.json`, `LICENSE`, `CLAUDE.md`, `README.md`, `plugins/*/README.md`, `docs/contratos.md`, `docs/imagens/` do painel e do contas, skills `orquestradora`/`dona` e as que citarem o painel | docs |

## Tarefas

### Tarefa 1: orquestracao sem a página

**Risco:** sim — diff grande (remoção de ~2 000 linhas)
**Depende de:** nenhuma
**Arquivos:**
- Apagar: `plugins/orquestracao/lib/pagina.mjs`, `plugins/orquestracao/lib/publico/` (tudo), `plugins/orquestracao/lib/uso.mjs`, `plugins/orquestracao/lib/kit.mjs`, `plugins/orquestracao/tests/uso.test.mjs`, `plugins/orquestracao/tests/kit.test.mjs`
- Mudar: `plugins/orquestracao/lib/caixa.mjs`, `lib/cli.mjs`, `lib/estado.mjs`, `lib/respostas.mjs` (comentário), `lib/custo.mjs` (comentário), `lib/sessoes.mjs` (comentários), `barra.json`, `hooks/inicio.mjs`, `hooks/pergunta-no-painel.mjs`, `hooks/skill-no-pedido.mjs`
- Teste: `plugins/orquestracao/tests/*.test.mjs` que importem `pagina.mjs`, `uso.mjs`, `kit.mjs` ou as funções de tema do `estado` (no grep: `caixa`, `orquestracao`, `sessoes`, `area`, `guardas-de-teste`)

**Interfaces:**
- Produz: `export function consumirRespostasDaCaixa(): string[]` em `lib/caixa.mjs` (corpo idêntico ao de `pagina.mjs:463`; importa `* as estado` de `./estado.mjs` — hoje importa só `rotulo`); `barra.json` com `vigias` (formato na Tarefa 2).

- [ ] **Passo 1:** mover `consumirRespostasDaCaixa` para `caixa.mjs`; `cli.mjs` importa de lá. `arquivarTudo` vira função local do `cli.mjs` (mesmo corpo). Tirar `vigiarCaixa` (só a página usava) e o teste dele em `caixa.test.mjs`; os testes de `consumirRespostasDaCaixa` passam a importar de `../lib/caixa.mjs`.
- [ ] **Passo 2:** tirar o subcomando `pagina` do `cli.mjs` (o `if`, a linha da AJUDA, as opções `abrir`, `subir`, `porta` de `OPCOES` se só ele usa).
- [ ] **Passo 3:** apagar os arquivos da lista e, no `estado.mjs`, as seções `tema.json`, `tema-do-app.json`, `tema-do-painel.json` e `efeitos.json` (linhas ~139–200: `TEMAS`, `TEMA_PADRAO`, `lerTema`, `gravarTema`, `lerTemaDoApp`, `gravarTemaDoApp`, `lerTemaDoPainel`, `gravarTemaDoPainel`, `EFEITOS`, `EFEITOS_PADRAO`, `lerEfeitos`, `gravarEfeitos`) depois de conferir por `grep` que só `pagina.mjs` e os testes as usam.
- [ ] **Passo 4:** nos testes, tirar os casos da página, do servidor, do uso do computador, do aviso de kit e das funções de tema (`orquestracao.test.mjs` ~265–360 e ~985–1005, e o que mais o grep mostrar). `guardas-de-teste.test.mjs`: se a guarda cita a porta 4747 só como exemplo, troque o exemplo; se protege teste da página, tire a parte da página e mantenha a guarda da porta 0.
- [ ] **Passo 5:** `barra.json` passa a ter só `vigias` (texto exato no mapa). Textos dos hooks: `inicio.mjs:56,74` "veja o Painel" → "veja o Inari"; `pergunta-no-painel.mjs:4,112` "não chega ao painel" → "não chega ao Inari"; `skill-no-pedido.mjs:22` comentário sem `lib/pagina.mjs` ("resposta do Inari repassada pela barra"). Ajuste o teste que confere esses textos.
- [ ] **Passo 6: ver passar** — `node --test plugins/orquestracao/tests/*.test.mjs` → 0 fail; `grep -rnE "4747|pagina\.mjs|publico/|perguntas pagina|tema-do-painel" plugins/orquestracao/lib plugins/orquestracao/hooks plugins/orquestracao/tests plugins/orquestracao/barra.json` → vazio.
- [ ] **Passo 7: commit (pela sessão que coordena)** — `refactor: orquestracao sem o Painel; o contar vira vigia da barra`

### Tarefa 2: barra com vigias, céu e efeitos

**Risco:** não (mod de interface; a revisão de risco do item cobre)
**Depende de:** nenhuma
**Arquivos:**
- Mudar: `plugins/barra/hooks/logica.ts`, `hooks/register.tsx`, `hooks/ceu.ts` (ícones), `hooks/sessoes.ts`, `types/index.d.ts`
- Teste: `plugins/barra/tests/logica.test.ts`, `tests/barra.test.tsx`, `tests/sessoes.test.ts`

**Interfaces:**
- Produz em `types/index.d.ts`: `export type Vigia = { chave: string; plugin: string; raiz: string; comando: string[] }`.
- Produz em `logica.ts`:
  - `lerBarraJson(texto, plugin): { botoes: Botao[]; vigias: Vigia[]; erros: string[] }` — `botoes` e `vigias` opcionais, cada um uma lista; sem nenhum dos dois → erro `${plugin.id}: barra.json sem "botoes" nem "vigias"`. Vigia válido: `id` com o mesmo `ID_DO_BOTAO`, sem repetir entre vigias, `comando` argv (`ehArgv`), `${CLAUDE_PLUGIN_ROOT}` trocado; inválido → erro `${plugin.id}: vigia <id>: …` e os outros seguem.
  - `textoDoTemaDoApp(ligado: boolean, agora: number): string` → `{ ligado, em: isoSaoPaulo(agora), por: 'barra' }` com 2 espaços e `\n` final, como `textoDoTema`.
  - `proximoEfeito(e: Efeitos): Efeitos` → `poucos→completo`, `completo→nenhum`, `nenhum→poucos`.
  - `textoDosEfeitos(efeitos: Efeitos, agora: number): string` → `{ efeitos, em, por: 'barra' }`, mesmo formato.
  - `ROTULO_DOS_EFEITOS: Record<Efeitos, string>` = `{ nenhum: 'mínimo', poucos: 'poucos', completo: 'completo' }`.
- Produz em `ceu.ts` `ICONES`: `ceuLigado: '◐'`, `ceuDesligado: '◑'`, `efeitos: '✺'`.
- Produz em `register.tsx`: `alternarTemaDoApp($)` e `trocarEfeitos($)` exportadas, no molde de `alternarTema` (átomo de "trocando" e contador de geração próprios, para a leitura de 2 s não escrever por cima do clique), gravando em `${pastaIchikawa}/tema-do-app.json` e `/efeitos.json`, atualizando o átomo e chamando `aplicarTema($)`; erro vira toast `Não consegui gravar … (motivo).`

- [ ] **Passo 1: testes que falham** (`logica.test.ts`): `lerBarraJson` aceita `{ vigias: [...] }` sem botões e devolve `vigias[0].comando` com a raiz trocada; recusa vigia sem `comando` com erro e mantém o válido; `{}` dá o erro "sem botoes nem vigias"; `proximoEfeito` nos três; `textoDoTemaDoApp(false, t)` faz `lerTemaDoApp` devolver `false`; `textoDosEfeitos('completo', t)` faz `lerEfeitos` devolver `completo`.
- [ ] **Passo 2: testes que falham** (`barra.test.tsx`, no padrão dos testes de `alternarTema` e `ler` que já existem): (a) `ler` roda o `comando` de cada vigia de um `barra.json` instalado, com `CLAUDE_PLUGIN_ROOT` no env, e um vigia que falha não derruba a leitura; (b) a barra mostra `◐ Desligar céu`, o clique grava `ligado: false` em `tema-do-app.json`, chama `theme.clear` e passa a mostrar `◑ Ligar céu`; outro clique grava `true` e chama `theme.set`; (c) o botão `✺ Efeitos: poucos`, clicado, grava `completo` e a cena pedida ao `theme.set` termina em `-completo`; (d) os botões novos aparecem entre o de tema e o de ausente.
- [ ] **Passo 3: ver falhar** — `claude plugin test plugins/barra` → FAIL nos novos.
- [ ] **Passo 4: implementar** — `descobrir` junta também os vigias; `ler` roda os vigias em paralelo com os contadores (`$.process.run(v.comando, { timeoutMs: CONTADOR_PRAZO_MS, env: { CLAUDE_PLUGIN_ROOT: v.raiz } })`, erro engolido); a ordem dos botões fixos fica `tema, céu, efeitos, ausente, …plugins`; `larguraDaCena` recebe os rótulos novos. Tirar `sessoes-procuradas.json` (`ARQUIVO_PROCURADAS`, `PROCURADAS_LIMITE`, `idsProcurados` e o laço de `get_session` em `gravarSessoes`; o teste correspondente sai). Comentários que dizem "o Painel e o de cotas gravam" passam a "a barra grava". Docstrings dos tipos `temaDoApp` e `efeitos` idem.
- [ ] **Passo 5: ver passar** — `claude plugin test plugins/barra` → 0 fail.
- [ ] **Passo 6: commit** — `feat: barra liga e desliga o céu do app e troca os efeitos; vigias no barra.json`

### Tarefa 3: plugin contas fora e docs

**Risco:** sim — diff grande (remoção de plugin inteiro)
**Depende de:** Tarefas 1 e 2 (descreve o que elas fizeram)
**Arquivos:**
- Apagar: `plugins/contas/` inteiro; `docs/imagens/` do Painel e do contas (as que o README usa só para essas seções).
- Mudar: `.claude-plugin/marketplace.json` (sai a entrada `contas`; a descrição do `orquestracao` deixa de citar "página local"), `LICENSE` (linha 24 sem `plugins/contas/NOTICE`), `CLAUDE.md` (lista de plugins, gate sem `(cd plugins/contas && npm test)`, tempos sem o contas, linhas do teste de disco do contas e do "no contas, de dentro de plugins/contas"), `README.md` (seções do Painel e do contas, Sumário, imagens; quem quer painel e contas vai para o Inari, em inglês), `plugins/barra/README.md` (botões novos, `vigias`, sem "dashboard"), `plugins/orquestracao/README.md` se existir, `docs/contratos.md` (tabela de arquivos: `tema-do-app.json` e `efeitos.json` gravados pela barra; saem `tema-do-painel.json`, `sessoes-procuradas.json` e as rotas da página; contrato do `barra.json` ganha `vigias`), skills `orquestradora` e `dona` ("Painel" → "Inari" onde o operador acompanha) e qualquer outra skill, `plugins/design-wicomm/base/*.md`, `plugins/stack/skills/api/SKILL.md` que o grep achar.
- Teste: os testes que leem docs/skills por caminho — ajuste junto, sem afrouxar o que provam.

- Acréscimo (operador, 05/12, via orquestradora): `README.md` ganha, logo abaixo do título, os selos `[![Sponsor](https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/ichikawacraice) [![Pix](https://img.shields.io/badge/Pix-QR%20code-32bcad?logo=pix&logoColor=white)](#support-the-project)`; na seção "Support the project", depois da linha da chave Pix, o QR (`docs/imagens/pix-qr.png`, já copiado) e o Pix copia e cola, no formato do README do Inari:
  `  <img src="docs/imagens/pix-qr.png" alt="Pix QR code for the key 958e7deb-7a3b-4ebe-a67d-814492f398b7, open amount" width="180">` e `  Pix copy and paste: \`00020126580014br.gov.bcb.pix0136958e7deb-7a3b-4ebe-a67d-814492f398b75204000053039865802BR5905INARI6009SAO PAULO62070503***6304B6AD\``.

- [ ] **Passo 1:** apagar e editar a lista acima.
- [ ] **Passo 2: ver passar** — os três comandos do gate → 0 fail; `git grep -nE "4747|4791|perguntas pagina|plugins/contas|contas@|tema-do-painel|sessoes-procuradas" -- ':!docs/planos' ':!docs/adr'` → vazio; `git grep -niE "\bpainel\b|dashboard" -- README.md 'plugins/*/README.md' docs/contratos.md 'plugins/*/skills'` → revisar cada sobra.
- [ ] **Passo 3: commit** — `chore: tira o plugin contas e as docs do Painel`

## Ondas
- Onda 1: Tarefas 1, 2 (arquivos disjuntos)
- Onda 2: Tarefa 3

### Tarefa 4: o que a página fazia sozinha volta pelo `contar` (achados da revisão)

**Risco:** não (correção dos achados Importantes; a revisão já cobriu o item)
**Depende de:** Tarefas 1–3
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/estado.mjs`, `lib/sessoes.mjs`, `lib/cli.mjs`, `plugins/barra/hooks/register.tsx`, `plugins/barra/hooks/sessoes.ts`, `docs/contratos.md`
- Teste: `plugins/orquestracao/tests/orquestracao.test.mjs` (ou `sessoes.test.mjs`), `plugins/barra/tests/barra.test.tsx`, `plugins/barra/tests/sessoes.test.ts`

1. **Procuradas voltam, gravadas pelo `contar`.** O Inari (branch INA-F60) lê `sessoes-do-app.json` esperando as donas arquivadas, que só aparecem porque a barra pergunta por cada id de `sessoes-procuradas.json`. Restaurar, do jeito que está em `origin/develop`: `ARQUIVO_DAS_PROCURADAS` e `gravarProcuradas(sessoes, agora)` em `estado.mjs`; o campo `procuradas` em `sessoesDaPagina` (`lib/sessoes.mjs`); na barra, `ARQUIVO_PROCURADAS`, `PROCURADAS_LIMITE`, `idsProcurados` e o laço de `get_session` em `gravarSessoes` (e os testes deles, como estavam). Quem grava passa a ser o `contar` do `cli.mjs`: monta os itens vivos (não `etapaFinal`) e as perguntas abertas de todos os projetos, chama `sessoesDaPagina({ itens, perguntas, app: lerSessoesDoApp(estado.raiz()), projetos: estado.projetos(), sigla: estado.sigla })` e `estado.gravarProcuradas(r.procuradas)`; erro vai ao stderr e não muda a saída nem o código do `contar`. Teste: com um item vivo cuja `sessao` é id do app ausente de `sessoes-do-app.json`, `perguntas contar` grava `sessoes-procuradas.json` com esse id.
2. **Arquivar uma vez por dia volta, pelo `contar`.** No `contar`, `arquivarTudo()` no máximo uma vez a cada 24 h, com a marca `arquivado-em.json` (`{ "em": ISO }`) em `estado.raiz()`; erro vai ao stderr. Teste: item entregue há 31 dias sai de `itens/` no primeiro `contar`; com a marca de 1 h atrás, um item nas mesmas condições fica.
3. **Vigia com falha deixa rastro.** Em `vigiar` (`register.tsx`), `exitCode !== 0` ou exceção vira linha no log da barra (`vigia <chave>: saída N: <1ª linha do stderr>` / `vigia <chave>: <mensagem>`), uma vez por texto diferente por vigia (como `errosVistos`); voltando a dar certo, esquece o erro. Teste: vigia que sai com 1 e stderr "x" loga uma vez em duas leituras.
4. `docs/contratos.md`: `sessoes-procuradas.json` volta à tabela (grava: `orquestracao`, o `perguntas contar`; lê: `barra`), a seção dele volta com o novo gravador, e o arquivamento diário (`arquivado-em.json`, pelo `contar`) entra onde o contrato fala de `arquivo/`.

## Andamento

- Tarefas 1–3: feitas (commits d2eeff0, 423da7a, 2ae69e8).
- Revisão (`orquestracao:revisor`): corrigir antes — 4 importantes, 6 menores.
- Tarefa 4: feita (procuradas e arquivamento diário pelo `contar`, log do vigia, `contratos.md`). Gate: orquestracao 236 pass / 0 fail; design-wicomm 121 / 0; barra 87 / 0.
- Decisão: marca `arquivado-em.json` com data no futuro conta como inválida e arquiva na hora — relógio errado não trava o arquivamento — custo se errado: um arquivamento a mais.
- Decisão: o log do vigia usa a chave inteira (`orquestracao@ichikawa/respostas`) — é o que `Vigia.chave` já traz — custo: nenhum.
- Menores 7 e 10 corrigidos (texto antigo "pela página" no teste; rótulos novos no teste da cena, largura 95).
- Importante 4 virou a ICH-Q43 (esperar a INA-F60 antes do merge); README condiciona o uninstall do contas a conferir a troca de conta no Inari.
- Menor (adiado): 5 transição (sessão aberta antes do update recusa o `barra.json` novo até reiniciar — vai no PR); 6 o teste da corrida do céu não exercita a corrida; 8 a cena pede ~95 colunas; 9 o teste dos vigias não confere o `env`.
