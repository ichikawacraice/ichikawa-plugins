# Segurança no PR: como usar

Uma revisão de segurança que você roda no seu Mac, antes de abrir o PR, em qualquer repositório: GitHub, Bitbucket ou o git da Wake. Ela não gasta CI e não comenta nada no repositório do cliente.

## Por que existe

Em 2026, uma rota do clube de fidelidade de um cliente foi ao ar pública e sem login. Qualquer pessoa ativava o benefício para qualquer CPF e ainda escolhia o plano Premium. Os testes passaram, a loja funcionava e ninguém viu.

Um revisor automático, sem nenhuma pista, acha esse problema em 20 segundos no diff do PR que o criou. Este plugin faz essa revisão em todo PR.

## Instalar (uma vez por máquina)

```bash
/plugin marketplace add ichikawacraice/ichikawa-plugins
/plugin install seguranca@ichikawa-plugins
brew install gitleaks          # recomendado: sem ele, a revisão segue sem a busca de chave
brew install trufflehog        # opcional: diz se a chave vazada ainda funciona
```

No Windows: `winget install gitleaks` e `winget install trufflesecurity.trufflehog`. Os scripts e os ganchos são Node, que o Claude Code já traz, e valem em macOS, Linux e Windows.

## Usar no seu PR

Na pasta do repositório, com a sua branch:

```
/seguranca:revisar                 # base: origin/develop, senão origin/main, senão origin/master
/seguranca:revisar origin/main     # base diferente (a branch para onde vai o PR)
```

Entra no diff o que a branch tem desde que saiu da base: commits, mudanças ainda não commitadas e arquivos novos fora do git. Arquivos `*.lock` ficam de fora.

O que ele faz:
1. Procura **chave, token e senha** no que você mudou (gitleaks; TruffleHog se estiver instalado, só com chave que ainda funciona). Sem gitleaks, avisa e segue só com o revisor.
2. Confere se o diff **toca algo sensível**: rota, `service.json`, chamada de API, login, sessão, cookie, CPF, settings, template com chamada de API. Se não toca, diz "nada de segurança neste diff" e termina, sem gastar modelo.
3. Se toca, um revisor (Sonnet) lê o diff com as **regras da casa** e aponta só o que tem confiança alta (≥ 7 de 10).
4. Cada achado passa por uma segunda leitura (Opus), que confirma ou descarta o alarme e dá a linha exata e a correção.

Os dois revisores só leem: não rodam teste, build nem script do repositório, e tratam o texto do código como dado, não como instrução.

Leva de 20 segundos a 2 minutos e gasta a sua cota do Claude, não dinheiro.

## Rodar sozinho (ganchos)

Você não precisa lembrar de rodar.

**No Claude Code, já vem ligado.** Quando o Claude vai rodar `gh pr create` ou `git push`, o plugin roda o `/seguranca:revisar` antes, com a base padrão. O comando **segue de qualquer jeito**: o gancho só mostra o resultado e, se houver achado alto ou segredo, avisa você e o Claude. Roda uma vez por commit: o segundo push do mesmo commit não repete. O primeiro push de um commit novo espera a revisão, de 20 segundos a 2 minutos.

**No `git push` do terminal, opcional por repositório:**

```
/seguranca:ligar-no-repo      # põe o pre-push neste repositório
/seguranca:desligar-do-repo   # tira
```

- Cada `git push` revisa o commit uma vez. Achado alto pergunta no terminal se segue; sem terminal (push de um agente ou de um app), só avisa e segue.
- `git push --no-verify` pula a revisão.
- Já tem um pre-push seu? O comando não mexe nele e avisa.
- Depois de atualizar o plugin, rode `/seguranca:ligar-no-repo` de novo para atualizar a cópia do gancho.

Se a revisão não rodar (sem base, `claude` fora do PATH), o gancho avisa e não guarda nada: tenta de novo no próximo push. O que ele guarda fica em `.git/seguranca/`, fora do repositório.

## Ler o resultado

Cada achado traz:
- **Gravidade:** alta (corrija antes do merge), média ou baixa.
- **Onde:** arquivo e linha.
- **Como alguém exploraria:** quem chama o quê e o que ganha.
- **Como corrigir.**

O relatório também fica em `.seguranca/AAAA-MM-DD-<sha>.md` na pasta do repositório. A pasta entra no `.git/info/exclude` da sua cópia: fica fora do git sem mudar o `.gitignore` do projeto. Valor de segredo nunca aparece: só o tipo e onde está.

**Achado alto que você discorda:** escreva o porquê na descrição do PR. Não apague o relatório.

## As regras da casa (o que ele cobra)

O texto que o revisor lê está em [`regras.md`](regras.md).

- Rota que chama outro sistema, move dinheiro ou benefício, ou lê ou grava dado de cliente **exige login conferido no servidor**. No VTEX IO, rota `public: true` sem checar o `VtexIdclientAutCookie` é achado.
- **CPF, e-mail, plano, preço e desconto vêm da sessão ou do perfil**, nunca do que o navegador manda.
- **Quem pode** (assinante ativo, pedido pago, dono da conta) se confere no servidor, nunca só no front.
- **Nenhuma credencial no código**, nem de homologação. Ela vem de settings ou segredo.
- **Erro de outro sistema não vai cru para o navegador.**
- **No front (React, Scriban, Liquid), nada de `appKey`, `appToken` ou URL de API interna.**

## O que ele NÃO pega

- Backend que não está no repositório: a API de um parceiro que não confere o login do lado dela.
- Configuração da plataforma (permissões no admin, CORS, firewall).
- Dependência vulnerável: para isso, use o Dependabot ou o `osv-scanner`.
- Garantia: ele reduz o risco, não substitui revisão de quem conhece a regra de negócio.

## Achou chave no histórico?

Tirar do código não basta: quem tem acesso ao repositório lê o histórico. **Troque a credencial** no sistema de origem e avise quem cuida da integração.

## Manter o plugin

- Testes da parte sem modelo (preparo, ganchos com um `claude` falso, pre-push num remoto local): `node --test plugins/seguranca/scripts/tests/*.test.mjs`.
- **Teste de regressão (com modelo, antes de mudar prompt ou regra):** monte o repositório sintético do caso que originou o plugin e rode a revisão nele. Tem de achar a rota sem sessão (`CASA-1`) e o plano vindo do corpo (`CASA-2`).

  ```bash
  node plugins/seguranca/scripts/tests/fixture.mjs /tmp/fixture-seguranca
  cd /tmp/fixture-seguranca
  claude -p "/seguranca:revisar HEAD~1" --plugin-dir <ichikawa-plugins>/plugins/seguranca \
    --allowedTools "Bash(node:*)" Write Read Agent Grep Glob
  ```
  Quem tem acesso ao repositório do caso real roda o mesmo sobre o commit que criou a rota, com a base no pai dele.

## Em breve

- `/seguranca:varrer-loja`: procura chave e URL de API no JS da loja publicada e confere, só lendo, se elas respondem sem login.
