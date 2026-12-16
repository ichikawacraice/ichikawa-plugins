# `design-wicomm` plugin

The design system for **Wicomm-internal** React apps, brand included. It merges `design-system` and `tema-wicomm` from `kit-de-orquestracao` into a single plugin, without the old kit's locks. The norm documents and the skills are in Portuguese.

## Enable (internal project only)

In the project's `.claude/settings.json`, never on the account:

```json
{ "enabledPlugins": { "design-wicomm@ichikawa-plugins": true } }
```

A client app or anything outside the company doesn't enable this plugin: the Wicomm brand is not licensed ([`TERCEIROS.md`](TERCEIROS.md)).

## What's included

| Piece | What it does |
|---|---|
| [`base/`](base/) | The norm: `DESIGN.md` (how it looks), `ANATOMIA.md` (what goes where), `CONVENCOES.md` (how the code holds up both). Rules cited by code (`COR-03`, `CONV-19`). |
| [`tema/`](tema/) | The Wicomm theme: brand color in both themes, gradient, Archivo font, logo, `@wicomm` prefix. The `aplicar-tema` skill copies it to `design/tema/`. |
| `designer` agent | Architecture review **before the code, only for a new screen** (or redesign). Doesn't write screens. |
| `critico-de-ui` agent | Score on six axes (seven at site density), at most 5 problems, threshold 24/30 (28/35). **Mandatory on a new screen; optional on adjustments.** |
| `auditor-de-padrao` agent | Measures, read only, an existing project against the base. |
| Skills | `novo-projeto`, `auditar-projeto`, `plano-de-padronizacao`, `peca-do-kit`, `atualizar-sistema`, `acessibilidade`, `textos-de-interface`, `critica-de-ui`, `revisao-de-arquitetura-de-ui`, `aplicar-tema`. |
| Commands | `/design-wicomm:novo`, `:auditar`, `:padronizar`, `:atualizar`, `:estado`, `:barra-das-ias` (the AI bar in Wicomm Station apps). |
| Hooks (warn only) | `lembrete-de-design.mjs` (on a design request, recalls the process) and `valor-solto.mjs` (when writing a screen, points out `#hex`, `text-[15px]`, `duration-200`, direct palette use, icons outside `lucide-react`). None denies a tool or holds the turn. |
| Scripts | `medir-deriva`, `medir-contraste`, `densidade`, `estado`, `base-do-projeto`. |
| `.mcp.json` | The shadcn MCP, so `peca-do-kit` can query the `@wicomm` registry. |

## Project configuration: `design/design-system.json`

Written by `/design-wicomm:novo` (the old name `design/wicomm.json` still works underneath it). Keys: `versao`, `densidade`, `densidadePorRota`, `pasta`, `visual`, `fontes`, `kit`, `revisoes` (default `docs/design/revisoes`), `largura` (1280), `pecas`, `base`. To turn warnings off: `"lembrete": false`, `"valorSolto": false` or `{ "valorSolto": { "ignorar": [globs] } }`.

## Tests

```bash
node --test 'hooks/tests/*.test.mjs' 'scripts/tests/*.test.mjs'
node evals/casos.mjs --conferir   # eval folders match the list
```

The `@wicomm/tokens` and `@wicomm/guardas` packages and the registry live in the atelier repository (`ichikawacraice/wicomm-atelie`); the copies the scripts load (`scripts/lib/`, `scripts/dados/tokens-wicomm.json`) have no automatic check here: when the package changes, copy them again by hand.
