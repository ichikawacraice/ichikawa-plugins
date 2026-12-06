# Novidades das donas na mensagem do operador — plano

> Para quem executa: use orquestracao:executar-plano. Passos em checkbox (`- [ ]`).

## Desenho (aprovado pelo operador em 06/12/2026, ICH-Q47)

- As donas seguem **desligadas** da orquestradora fora do modo ausente (`detach_session`): sem nota a cada fim de turno.
- O operador recebe entrega, parada e pergunta como **notificação do Inari** (item do projeto Inari, fora daqui).
- A orquestradora ganha o contexto **quando o operador escreve**: um hook `UserPromptSubmit` põe na mensagem o que mudou nos itens do projeto desde a mensagem anterior, uma linha por evento. Zero turno gasto entre as mensagens dele; ela só age em turno dele mesmo (o app recusa abrir dona fora dele).
- A dona só manda `SendMessage` à orquestradora quando precisa dela agir sem o operador: dúvida que a orquestradora responde, modelo maior, e o release depois do merge em projeto cujo `CLAUDE.md` manda release a cada PR.

**Objetivo:** a orquestradora sabe das entregas e perguntas das donas sem gastar turno por nota.
**Arquitetura:** hook novo `novidades-das-donas.mjs` no `UserPromptSubmit`, só para o papel orquestradora; marca `papeis/<session_id>.visto` com o instante da última mensagem; lê `estado.listar('itens'|'perguntas', projeto)`.
**Stack:** Node ESM, `node:test`.
**Branch:** `f68-donas-ligadas` a partir de `origin/develop` (reaproveita o PR #103).
**Verificação por tarefa:** `node --test plugins/orquestracao/tests/*.test.mjs` (o gate inteiro é o afetado, CLAUDE.md).

## Restrições globais
- Hook com erro deixa passar (`rodar` de `comum.mjs`); saída `hookSpecificOutput.additionalContext`.
- Texto em PT-BR; ids com a sigla (`estado.rotulo`).

## Foco de revisão
- Primeira mensagem da sessão (sem marca): não despeja o histórico; só grava a marca.
- Muitos eventos: no máximo 10 linhas, depois `+N`.
- Sessão que não é orquestradora: nada, nem marca.
- Pergunta que a própria orquestradora gravou: não volta como novidade.

## Decisões assumidas
- Eventos = entrega gravada (`entrega.em`) e pergunta aberta nova (`criadoEm`) com item. *Assumida, a confirmar:* andamento ("trabalhando") fica fora, é o ruído que o desenho quer cortar.
- O texto diz à orquestradora que o operador já foi avisado pelo Inari: cite só se ajudar a responder.

### Tarefa 1: hook `novidades-das-donas`

**Risco:** não
**Depende de:** nenhuma
**Arquivos:**
- Criar: `plugins/orquestracao/hooks/novidades-das-donas.mjs`
- Mudar: `plugins/orquestracao/hooks/hooks.json` (UserPromptSubmit)
- Teste: `plugins/orquestracao/tests/novidades-das-donas.test.mjs`

**Interfaces:**
- Produz: `linhasDeNovidade({ itens, perguntas, projeto, desde, sessao }): string[]`; `novidadesDasDonas(entrada, agora = new Date()): string | null`.

- [ ] Teste: entrega `entregue` com PR → `ICH-F7 · 🟢 entregou · PR #12`; `parcial` → `🟢 entregou em parte`; `parado` → `🔴 parada · <resultado, 80 car.>`; pergunta aberta → `ICH-F7 · 🟡 aguarda · ICH-Q3 <título>`; evento antes de `desde` fica fora; pergunta da própria sessão fica fora; 12 eventos → 10 linhas + `+2`.
- [ ] Teste: sem papel → null e sem marca; primeira vez → null e grava a marca; segunda com entrega nova → texto com a linha.
- [ ] Implementar; registrar no `hooks.json`; teste do `hooks.json`.
- [ ] `node --test plugins/orquestracao/tests/*.test.mjs` → fail 0.

### Tarefa 2: skills e docs

**Risco:** não
**Depende de:** Tarefa 1
**Arquivos:**
- Mudar: `plugins/orquestracao/skills/orquestradora/SKILL.md`, `plugins/orquestracao/skills/dona/SKILL.md`, `plugins/orquestracao/tests/orquestracao.test.mjs`, `docs/contratos.md`, `README.md`

- [ ] Orquestradora: mantém `detach_session`; "Enquanto as donas trabalham" diz que as novidades chegam na mensagem do operador; mensagem de dona pedindo release → release.
- [ ] Dona: quando mandar `SendMessage` à orquestradora (dúvida, modelo, release a cada PR).
- [ ] Teste da skill: `detach_session` e `novidades` presentes.
- [ ] contratos: arquivo `papeis/<id>.visto`; README: hook novo.

## Ondas
Onda 1: Tarefa 1 · Onda 2: Tarefa 2
