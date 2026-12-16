# Plugin `seguranca`: varredura do repositório, níveis e relatório — design

Pedido do operador em 14/12/2026, depois do `/seguranca:revisar` e dos ganchos (PR #105, ainda sem release: o operador vai pedir mais coisas antes).

## Por quê

O dev que entra num projeto de cliente precisa de um raio-X de segurança do repositório inteiro, não só do diff que vai subir. A segurança pesa mais a cada dia: o caso que originou o plugin (rota pública que emitia benefício para qualquer CPF) ficou 7 semanas no ar. O operador quer:

- um comando que varre **o repositório inteiro** ou **só o que mudou** (por data, por commits, ou desde a última varredura);
- **níveis** leve, médio e forte: economizar token no dia a dia e ter o forte quando importa ver o mínimo detalhe;
- um relatório **muito bem estruturado**: tabelas, tópicos, criticidade;
- o plugin **oferece instalar** o que falta (decisão Q2);
- a marca "até onde já varri" num **arquivo local** (decisão Q3).

## Metas, não-metas, anti-metas

- **Metas:** `/seguranca:varrer [nivel] [escopo]`; nível também no `/seguranca:revisar`; regras da casa também como regras estáticas (sem modelo); mapa da superfície de ataque; relatório no formato abaixo, no chat e em arquivo; checagem e instalação das ferramentas.
- **Não-metas:** o `varrer-loja` (item próprio); marca compartilhada entre devs (nota do git fica para depois); CodeQL; medir tokens com exatidão.
- **Anti-metas:** rodar código do cliente (build, teste, script, `npm install`) em qualquer nível; imprimir valor de segredo; o gancho de push instalar algo ou demorar mais que o leve; achado sem `arquivo:linha` e sem cenário de exploração.

## Restrições

- Só lê o repositório. Escreve só em `.seguranca/` (fora do git pelo `.git/info/exclude`) e em `.git/seguranca/`.
- Multiplataforma: scripts em Node; instalação por `brew` (macOS/Linux) ou `winget`/`pipx` (Windows).
- Licença: as skills da Trail of Bits (CC BY-SA) não são copiadas. O plugin escreve os próprios prompts.
- Código do cliente é semiconfiável: agentes com `Read`, `Grep`, `Glob` apenas; texto do código é dado, não instrução.

## Abordagens consideradas

1. **Um comando por modo** (`varrer-repo`, `varrer-diff`, `varrer-forte`…): simples de achar, mas multiplica comandos e duplica o roteiro.
2. **Dois comandos com nível e escopo como argumento** (escolhida): `revisar` (o diff que sobe) e `varrer` (repositório ou intervalo), os dois com `leve|medio|forte`. Um roteiro por nível, reaproveitado.
3. **Delegar o forte às skills da Trail of Bits:** profundidade pronta, mas depende de plugin de terceiro instalado, e as skills delas rodam ferramentas e assumem fluxo próprio. Fica como sugestão no relatório quando estiverem instaladas, não como dependência.

## Comandos

| Comando | Para quê |
|---|---|
| `/seguranca:revisar [nivel] [base]` | o diff da branch contra a base (o que já existe). Nível padrão: médio. Os ganchos rodam o **leve**. |
| `/seguranca:varrer [nivel] [escopo]` | o repositório inteiro (escopo vazio) ou um intervalo. Nível padrão: médio. |
| `/seguranca:ligar-no-repo`, `/seguranca:desligar-do-repo` | o pre-push (já existe). |

Escopo do `varrer`:

| Escopo | De onde parte |
|---|---|
| (vazio) | árvore inteira do `HEAD` |
| `--desde ultima` | o sha gravado na última varredura (`.git/seguranca/ultima-varredura.json`); sem marca, avisa e varre tudo |
| `--desde AAAA-MM-DD` | o último commit antes dessa data (`git rev-list -1 --before`) |
| `--desde <sha ou ref>` | esse ponto |
| `--commits N` | `HEAD~N` |

Com escopo de intervalo, o `varrer` usa o mesmo preparo do `revisar` (diff do ponto até o `HEAD`), com o nível escolhido. Toda varredura que termina grava `{ sha, data, nivel, escopo, relatorio }` em `.git/seguranca/ultima-varredura.json` e o relatório traz o sha.

## O que cada nível investiga

| | Leve | Médio | Forte |
|---|---|---|---|
| Segredos | gitleaks no alvo | + gitleaks no histórico inteiro (só no `varrer` sem escopo) + TruffleHog `--results=verified` | igual ao médio |
| Regras estáticas da casa (Opengrep/Semgrep, sem modelo) | sim | sim | sim |
| Mapa da superfície (sem modelo) | sim | sim | sim |
| Dependências (osv-scanner nos lockfiles) | sim, alta e crítica | todas as gravidades | igual ao médio |
| Leitura por IA | Sonnet só nos arquivos marcados pelas regras, pelo mapa (handler público sem sessão) ou pelos segredos; a triagem por palavra-chave fica no `revisar` | Sonnet em toda entrada da superfície, em lotes por área; Opus confirma o que tiver confiança ≥ 7 | mapa de contexto do código primeiro; Opus em cada área, em paralelo; Opus confirma; caça de variantes de cada achado confirmado |
| Configuração (CORS, cookies, cabeçalhos, `policies`/`outbound-access` do manifest, settings que expõem segredo) | só pelas regras estáticas | lida pela IA | + o que falha aberto (default inseguro, erro engolido, fallback de homologação) |
| Lógica de negócio | — | dono do recurso (IDOR), elegibilidade | + uso duplo de cupom/benefício, idempotência de webhook, preço/desconto manipulável, corrida entre requisições |

No `revisar`, os níveis valem sobre o diff: leve = triagem + regras + Sonnet (o que o gancho roda; no piloto, o Sonnet sozinho achou os 3 do caso em 20 s); médio = o fluxo de hoje (Sonnet + Opus); forte = Opus revisor + Opus verificador + variantes no repositório.

## Peças novas

- **`scripts/ferramentas.mjs`**: confere gitleaks, TruffleHog, Opengrep ou Semgrep, osv-scanner; devolve as que faltam e o comando de instalar por plataforma. O comando pergunta uma vez ao dev e instala o que ele aceitar (a instalação passa pela aprovação normal de comando do Claude Code). Os ganchos só avisam.
- **`regras/*.yaml`** (Semgrep/Opengrep, mesmo formato): as regras da casa que dão para escrever sem modelo. Mínimo: rota `public: true` cujo handler não chama checagem de sessão (o mapa cruza isso; a regra marca o `service.json`); leitura de `cpf|email|plan|planId|price|discount` do corpo (`json(ctx.req)`, `req.body`, `ctx.request.body`); `error.response.data` ou `err.message` no corpo da resposta; `appKey|appToken|X-VTEX-API-AppKey` em arquivo de front; `dangerouslySetInnerHTML` com valor não literal; credencial literal em objeto de config (`clientSecret|password|token: '<literal>'`). Rodam com `--metrics=off`.
- **`scripts/superficie.mjs`**: o mapa sem modelo. VTEX IO: `node/service.json` (rota, `public`, path) → `node/index.ts` (método e middlewares) → arquivo do handler, e se o handler ou um middleware da cadeia chama `getShopperIdentity|vtexId|getAuthenticatedUser|VtexIdclientAutCookie`. Next/FastStore: `pages/api/**`, `app/**/route.ts`, `src/pages/api`. Wake: templates com chamada de API. Saída: lista de entradas com `publica`, `checaSessao` (heurística, marcada como tal) e arquivos.
- **`scripts/varrer.mjs`**: monta o alvo (repositório ou intervalo), roda segredos, regras, osv-scanner e o mapa, e devolve um JSON com os lotes de arquivos para a IA conforme o nível (lotes por área: rotas, clientes de API, front, configuração), mais a marca.
- **Agentes**: `revisor` e `verificador` ganham o modo "repositório" (recebem lista de arquivos em vez de diff). Novos: `mapeador` (forte: mapa de contexto do código, Opus) e `variantes` (forte: dado um achado confirmado, procura a mesma causa no repositório, Opus). Todos só com `Read`, `Grep`, `Glob`.
- **Comando `varrer.md`** e o `revisar.md` com nível.

## Relatório

O mesmo formato no chat e em `.seguranca/AAAA-MM-DD-<sha>-<varredura|revisao>-<nivel>.md`:

```
# Segurança · <repositório> · varredura média · 14/12/2026
Alvo: repositório inteiro em 3654113 | desde 7545269 (12 commits)
**Veredito:** corrigir antes do próximo deploy
🔴 1 crítico · 🟠 2 altos · 🟡 3 médios · ⚪ 1 baixo · 4 derrubados

## Achados
| # | Criticidade | Onde | O que | Regra | Confiança |

## Superfície de ataque
| Rota | Método | Pública? | Checa sessão? | Dado pessoal? | Achados |

## Segredos
| Tipo | Onde | Só no histórico? | Ainda funciona? |

## Dependências
| Pacote | Versão | Falha | Gravidade | Corrige em |

## Detalhe dos achados
### A1 · 🔴 <título>
Onde · Regra · Como alguém explora · Como corrigir (com o padrão do próprio repositório)

## Derrubados na segunda leitura
| # | O que parecia | Por que não é |

## Cobertura
O que foi olhado, o que ficou fora, ferramentas que rodaram ou pularam, tempo, nº de agentes.
Próxima varredura com `--desde ultima` parte de <sha>.
```

Criticidade: 🔴 **Crítica** (explorável hoje, sem login, com ganho real) · 🟠 **Alta** (explorável com login, ou segredo exposto) · 🟡 **Média** (precisa de condição a mais) · ⚪ **Baixa** (endurecimento). Confiança (0–10) é coluna separada: gravidade não é certeza. Veredito: crítico ou alto → "corrigir antes do próximo deploy" (varrer) ou "corrigir antes do merge" (revisar).

## Verificação

- Testes sem modelo: regras estáticas contra a fixture (acham a rota, o corpo, o erro cru, a credencial; não marcam a rota que checa sessão); mapa da superfície na fixture (a rota nova sai pública e sem sessão, a antiga com sessão); escopos (`--desde` data, sha, `ultima`, `--commits`); marca gravada; ferramentas ausentes.
- Regressão com modelo: `varrer leve` e `varrer medio` no repositório do caso real em `7545269` acham a rota sem sessão e o plano do corpo; `revisar leve` também.
- Uma varredura média num repositório de cliente que o operador indicar, com tempo medido.

## Respostas da leitura do construtor

- **Stack que o mapa não reconhece:** o mapa também detecta Express/Koa (`app.get|router.post(`), Supabase Edge Functions (`supabase/functions/*/index.ts`) e Cloud Functions (`functions.https.on*`, `exports.* = (req, res)`). Sem nenhuma entrada reconhecida, os lotes do médio e do forte saem da triagem do `preparar.mjs` aplicada à árvore inteira (arquivos de código com termo sensível), e a Cobertura diz "stack não reconhecida: lido por palavra-chave".
- **Teto de custo:** o `varrer.mjs` devolve o número de lotes e arquivos. O comando mostra a estimativa e pede confirmação ao dev antes de chamar a IA quando o nível é forte ou quando o médio passa de 10 lotes; um lote tem no máximo ~25 arquivos ou ~150 KB. Sem confirmação, roda o leve.
- **Intervalo:** o mapa da superfície e o osv-scanner rodam sempre sobre o repositório inteiro (sem modelo, barato), para a rota pública cujo `service.json` não mudou continuar aparecendo. Regras estáticas, segredos e a IA rodam sobre os arquivos do intervalo, mais o arquivo de rota que declara um handler tocado.
- **Marca por nível:** `ultima-varredura.json` guarda uma marca por nível. `--desde ultima` parte da marca mais recente de nível igual ou maior que o pedido; um leve não avança a marca do forte.
- **Formato e gancho:** o formato novo vale para `revisar` e `varrer`; o arquivo é `.seguranca/AAAA-MM-DD-<sha>-<revisao|varredura>-<nivel>.md` (o gancho lê o caminho do `estado.json`, não adivinha). O veredito vira "corrigir antes do merge|deploy" só com 🔴/🟠 e confiança ≥ 8 no leve (sem a confirmação do Opus) ou confirmado pelo Opus no médio e no forte; é esse veredito que faz o pre-push perguntar.

## Decisões tomadas pelo construtor (a confirmar lendo)

- Gancho roda o `revisar leve`; o manual usa médio por padrão.
- Semgrep aceito no lugar do Opengrep (o Opengrep não tem fórmula no brew; as regras servem aos dois).
- Bearer CLI fica de fora (sem fórmula no brew); o rastreio de dado pessoal fica com a IA e com as regras.
- "Consumo" no relatório é tempo e número de agentes, não tokens: a sessão não mede tokens com exatidão.
- Histórico inteiro do git no gitleaks só no `varrer` sem escopo, médio ou forte.
