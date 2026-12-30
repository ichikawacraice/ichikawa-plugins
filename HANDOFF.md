# Handoff do kit ichikawa-plugins

Estado em 29/12/2026, 22:45 (São Paulo). Escrito para uma sessão do Claude que nunca viu este trabalho.

> Esta branch não tem histórico em comum com `main` e `develop` e **nunca recebe merge nem PR**. Só guarda este arquivo. O repositório é público: não ponha aqui caminhos de máquina, contas, clientes nem dados de outros projetos. Isso fica no complemento privado, que o dono entrega na conversa.

## Situação

- **Nada em andamento:** nenhum PR ou issue aberto.
- **Publicado:** `main` e `develop` no mesmo commit, `341fdd3` (toolkit 1.0.15).
- **Reforma de 27/12 concluída** (PRs 134 a 137): saíram `orchestration`, `prompt-bar`, a integração com o Inari e todos os hooks do Claude Code. Ficaram `toolkit`, `security`, `design-wicomm` e `skill-packs`.
- **Últimas entregas:** publicação por PR mergeado (141) e a skill `close-finished-threads` (142 e 144).

## Onde estão as regras

Leia nesta ordem, na `develop`:

1. `CLAUDE.md`: o que o kit é, release, testes, docs junto com o código.
2. `README.md`: os plugins e como instalar.
3. `plugins/toolkit/skills/delivery-flow/SKILL.md`: branch, PR e release.

O `CLAUDE.md` vence este arquivo se os dois divergirem.

## Gate, medido neste commit em um contêiner da nuvem

| Suíte | Passam | Falham | Pulados |
|---|---|---|---|
| toolkit | 34 | 0 | 0 |
| design-wicomm | 114 | 8 | 0 |
| security | 32 | 0 | 1 |

- As 8 falhas são todas de `atelier-copy.test.mjs`, por falta do checkout `wicomm-atelie`. É o ambiente, não o código. **Qualquer outra falha é nova.**
- O teste pulado depende do semgrep. Sem gitleaks no contêiner, são 3 pulados.

## O que não está escrito no CLAUDE.md

- **Regra que vale sempre, sem hook:** vai na `description` de uma skill, o único texto do plugin que toda sessão lê sem ser chamada. O app do Mac corta a descrição perto de 150 caracteres quando há muitas skills; a regra inteira tem de caber nos primeiros 145 (há teste).
- **Sincronização da conta do claude.ai:** a publicação por PR mergeado funcionou nas duas versões de 29/12, em cerca de 1 minuto. Sessão já aberta pode continuar com a lista antiga: confira em outra.
- **`skill-packs` na nuvem:** não é preciso ativar; na conta, ative `toolkit`, `security` e `mattpocock-skills`. Um projeto que desliga uma dependência do `skill-packs` tem de desligar o `skill-packs` também, senão a sessão local abre com aviso.
- **Threads na nuvem:** `gh pr` e `gh issue` são recusados; use `gh api`.

## Em aberto (nada é urgente)

- `close-finished-threads` só foi testada em simulação (8 de 8). Observe se as threads reais seguem a regra.
- Não há registro de um script do `security` rodado contra um repositório real a partir da nuvem.
- A verificação semanal de dependências ainda não teve a primeira execução.

## Como retomar

```bash
git fetch origin main develop
git log --oneline -1 origin/main; git log --oneline -1 origin/develop   # esperado: 341fdd3 nos dois
gh api 'repos/ichikawacraice/ichikawa-plugins/pulls?state=open' --jq '.[]|[.number,.title]'
```

Se os commits forem mais novos que `341fdd3`, o trabalho andou depois deste arquivo: vale o repositório.
