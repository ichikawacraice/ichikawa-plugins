# Entrega de dona na nuvem chega ao Mac (ICH-F70) — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

**Objetivo:** a entrega que uma dona grava numa sessão na nuvem (claude.ai/code) aparece em `~/.claude/ichikawa/itens/<projeto>/F<n>.json` do Mac sem o operador agir.
**Arquitetura:** o PR leva a entrega. Na nuvem, `perguntas item entregar` põe um bloco `<!-- entrega-do-kit {json} -->` no corpo do PR (`gh pr edit`; sem `gh`, imprime o bloco para a dona colar pelo MCP do GitHub). No Mac, a volta da vigia (`perguntas vigiar`/`contar`) lista os PRs recentes de cada projeto com item aberto sem entrega, no máximo uma vez a cada 5 min por projeto, e grava a entrega do bloco.
**Stack:** Node ESM sem dependência, `gh` CLI, `node:test`.
**Branch:** `f70-entrega-da-nuvem` a partir de `origin/develop`
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (gate inteiro ~6 s; não há typecheck)

## Desenho

- **Detectar a nuvem:** `CLAUDE_CODE_REMOTE === 'true'` (a variável que o Claude Code on the web põe no ambiente; documentada para hooks).
- **Na nuvem o item não existe no disco local** (o estado é do Mac): `entregar` grava local se o item existir e, na nuvem, publica o bloco sem exigir o item local. Na nuvem `--pr` é obrigatório, para qualquer desfecho.
- **Bloco (contrato novo):** `<!-- entrega-do-kit\n{"versao":1,"item":"F70","sigla":"ICH","pr":104,"entrega":{…}}\n-->`. `>` no JSON vira `>` (o `-->` nunca aparece dentro). Um bloco por item no corpo; entregar de novo troca o bloco do mesmo item.
- **Mac:** a pasta do repositório de cada projeto vem de `pastas.json` (`{ "<projeto>": "<caminho do repositório principal>" }`), gravado por qualquer `perguntas` rodado no projeto sem `--projeto` (só quando muda). Projeto sem pasta conhecida não é consultado. `gh pr list --state all --limit 30 --json number,body` com `cwd` na pasta (listagem, não busca: sem atraso de índice). Marca por projeto em `importacao-da-nuvem.json`.
- **Importar:** bloco válido (versão 1, `item` que é item aberto do projeto e sem entrega, sigla igual à do projeto quando vier, desfecho conhecido, resultado texto não vazio) → mesma gravação do `entregar` (etapa, histórico, entrega, `pr` = número do PR onde o bloco está). `entrega.em` = hora da importação (o hook `novidades-das-donas` compara com a mensagem anterior da orquestradora); `entrega.naNuvemEm` = a hora gravada na nuvem; `entrega.origem = 'nuvem'`. Item já entregue fica de fora: a segunda volta não duplica.

## Restrições globais
- Sem dependência nova; `gh` chamado por `execFileSync` com `timeout` e `killSignal: 'SIGKILL'`; falha do `gh` nunca derruba a vigia (stderr).
- Textos e mensagens em PT-BR; sem `console.log`.

## Foco de revisão
- `gh` ausente ou sem login no Mac → a vigia segue, só escreve no stderr (teste: PATH sem `gh`).
- Corpo de PR com bloco malformado ou de item de outro projeto/sigla → ignorado sem gravar (teste).
- Resultado com `-->` → o bloco continua legível (teste de ida e volta).
- PR com corpo vazio (`null`) → bloco entra sozinho (teste).

## Decisões assumidas (*assumida, a confirmar*)
- **Sem PR, sem entrega pela nuvem:** desfecho `parado` sem código abre PR draft com o plano para levar a entrega. Um portador só, uma busca só no Mac; issue pediria segunda busca. Custo se errado: um PR draft a mais para fechar.
- **Cadência de 5 min por projeto** (≈12 chamadas `gh`/h por projeto com item aberto). Custo: entrega chega até 5 min depois.
- **Os 30 PRs mais recentes** por projeto: entrega de PR mais velho que isso se perde (o `gh pr view` manual resolve).
- **`CLAUDE_CODE_REMOTE`** não foi medido numa sessão na nuvem daqui (o piloto ICH-F69 mede). Custo se errado: a nuvem grava só local, como hoje; o hook não piora nada.

### Tarefa 1: bloco e publicação na nuvem

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/lib/nuvem.mjs`
- Mudar: `plugins/orquestracao/lib/cli.mjs` (função `entregar` e `cmdItem` ação `entregar`)
- Teste: `plugins/orquestracao/tests/nuvem.test.mjs`

**Interfaces — Produz:**
- `emNuvem(env = process.env): boolean`
- `blocoDaEntrega({ item, sigla, pr, entrega }): string` · `lerBlocos(corpo: string|null): Array<{ item, sigla, pr, entrega }>` · `corpoComBloco(corpo, bloco, item): string`
- `rodarGh(args: string[], cwd?): string` (execFileSync, timeout 15 s)
- `publicarNoPr(pr: number, bloco: string, item: string, gh = rodarGh): void` — `gh pr view N --json body`, depois `gh pr edit N --body <novo>`

- [ ] Teste: ida e volta do bloco com `-->` no resultado; troca do bloco do mesmo item; corpo `null`.
- [ ] Teste: com `CLAUDE_CODE_REMOTE=true` e `gh` falso no PATH, `item entregar ICH-F9 --pr 5` sem item local grava o bloco no corpo do PR 5 e não falha; sem `--pr` recusa com mensagem que cita o PR; `gh` falhando → erro com o bloco na mensagem para colar.
- [ ] Implementar; `node --test plugins/orquestracao/tests/nuvem.test.mjs` verde.

### Tarefa 2: importar no Mac

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Mudar: `plugins/orquestracao/lib/nuvem.mjs` (importação), `plugins/orquestracao/lib/estado.mjs` (`raizDoRepositorio`, `pastas.json`), `plugins/orquestracao/lib/cli.mjs` (`voltaDaVigia`, `main` grava a pasta)
- Teste: `plugins/orquestracao/tests/nuvem.test.mjs`

**Interfaces — Produz:**
- `estado.raizDoRepositorio(cwd): string|null` · `estado.gravarPasta(projeto, pasta): boolean` · `estado.pastaDoRepositorio(projeto): string|null`
- `importarDaNuvem(fichas, { agora = Date.now(), gh = rodarGh } = {}): string[]` (rótulos importados) — exportada para o teste

- [ ] Teste: PR simulado com bloco → `vigiar` grava `F<n>.json` com desfecho, resultado, `pr`, `etapa` final; segunda volta (depois de 5 min) não reescreve; dentro de 5 min não chama `gh`.
- [ ] Teste: bloco de sigla diferente ou item inexistente é ignorado; `gh` ausente não derruba.
- [ ] Implementar; gate do orquestracao verde.

### Tarefa 3: docs

**Risco:** não · **Depende de:** Tarefas 1 e 2
**Arquivos:** `docs/contratos.md` (bloco e `pastas.json`, `importacao-da-nuvem.json`), `plugins/orquestracao/README.md`, `README.md` da raiz se citar a entrega, `plugins/orquestracao/skills/dona/SKILL.md` (passo da entrega na nuvem), ADR `docs/adr/2026-12-06-entrega-da-nuvem-pelo-pr.md`.

## Ondas
Onda 1: Tarefa 1 · Onda 2: Tarefa 2 · Onda 3: Tarefa 3
