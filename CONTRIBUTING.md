# Como contribuir

Qualquer pessoa pode enviar um PR. Quem revisa e faz o merge é o mantenedor, [@ichikawacraice](https://github.com/ichikawacraice).

## Passo a passo

Você precisa de uma conta no GitHub, do [`gh`](https://cli.github.com) logado (`gh auth login`), do Node e do Claude Code.

1. Faça o fork e clone:

   ```bash
   gh repo fork ichikawacraice/ichikawa-plugins --clone
   cd ichikawa-plugins
   ```

2. Crie a branch a partir da `develop` do repositório original:

   ```bash
   git fetch upstream
   git switch -c fix/assunto-curto upstream/develop
   ```

3. Faça a mudança. Se ela muda algo que o usuário vê, atualize o README no mesmo PR.

4. Rode os testes (não há CI, então cole o resultado no PR):

   ```bash
   node --test plugins/orchestration/tests/*.test.mjs
   node --test plugins/toolkit/tests/*.test.mjs
   node --test plugins/design-wicomm/hooks/tests/*.test.mjs plugins/design-wicomm/scripts/tests/*.test.mjs
   node --test plugins/security/scripts/tests/*.test.mjs
   claude plugin test plugins/prompt-bar
   ```

5. Faça o commit e envie para o seu fork:

   ```bash
   git add <arquivos>
   git commit -m "fix: o que mudou"
   git push -u origin HEAD
   ```

6. Abra o PR **para a `develop`**:

   ```bash
   gh pr create --repo ichikawacraice/ichikawa-plugins --base develop
   ```

   Pelo site, troque a base de `main` para `develop`: a `main` é o que as máquinas instalam e não recebe PR.

No PR, diga o que muda, por quê e o resultado dos testes. Um assunto por PR; para mudança grande, abra uma issue antes.

Se a revisão pedir ajustes, faça novos commits na mesma branch e dê `git push`: o PR se atualiza sozinho.
