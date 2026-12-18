# `design-wicomm` plugin

The design system for **Wicomm-internal** React apps, brand included. It merges `design-system` and `tema-wicomm` from `kit-de-orquestracao` into a single plugin, without the old kit's locks. The norm documents, the skills and the agents are in English; the UI copy they produce follows the product's locale (PT-BR for Wicomm apps), and the identifiers shared with `@wicomm/tokens`, `@wicomm/guardas` and the registry keep their Portuguese names.

## Enable (internal project only)

In the project's `.claude/settings.json`, never on the account:

```json
{ "enabledPlugins": { "design-wicomm@ichikawa-plugins": true } }
```

A client app or anything outside the company doesn't enable this plugin: the Wicomm brand is not licensed ([`THIRD-PARTY.md`](THIRD-PARTY.md)).

## What's included

| Piece | What it does |
|---|---|
| [`base/`](base/) | The norm: `DESIGN.md` (how it looks), `ANATOMY.md` (what goes where), `CONVENTIONS.md` (how the code holds up both). Rules cited by code (`COR-03`, `CONV-19`). Base 1.8.0, copied from the atelier at the commit pinned in `scripts/data/atelier.json` and checked by `atelier-copy.test.mjs`. |
| [`theme/`](theme/) | The Wicomm theme: brand color (`#FF004B`, hover `#E60043`) in both themes, gradient, Archivo font, logo, `@wicomm` prefix. The `apply-theme` skill copies it to `design/theme/`. |
| `designer` agent | Architecture review **before the code, only for a new screen** (or redesign). Doesn't write screens. |
| `ui-critic` agent | Score on six axes (seven at site density), at most 5 problems, threshold 24/30 (28/35). **Mandatory on a new screen; optional on adjustments.** |
| `pattern-auditor` agent | Measures, read only, an existing project against the base. |
| Skills | `new-project`, `audit-project`, `standardization-plan`, `kit-component`, `update-system`, `accessibility`, `ui-copy`, `ui-critique`, `ui-architecture-review`, `apply-theme`. |
| Commands | `/design-wicomm:new`, `:audit`, `:standardize`, `:update`, `:status`, `:ai-bar` (the AI bar in Wicomm Station apps). |
| Hooks (warn by default) | `design-reminder.mjs` (on a design request, recalls the process), `loose-value.mjs` (when writing a screen, points out `#hex`, `text-[15px]`, `duration-200`, direct palette use, icons outside `lucide-react`, a raw `<img>` outside the kit) and `critique-gate.mjs` (records what the `ui-critic` saw). By default none denies a tool or holds the turn; with `"bloqueio": true` in `design/design-system.json`, `loose-value` denies the write and `critique-gate` holds the turn once when the screens changed after the last critique (never on the second stop, and never on an error). The screen work is measured from the merge-base with the first of `origin/develop`, `origin/HEAD`, `origin/main` that exists; with none, it never holds. |
| Scripts | `measure-drift`, `measure-contrast`, `density`, `status`, `project-base`. |
| `.mcp.json` | The shadcn MCP, so `kit-component` can query the `@wicomm` registry. |

## Project configuration: `design/design-system.json`

Written by `/design-wicomm:new` (the old name `design/wicomm.json` still works underneath it). The keys keep their Portuguese names, since existing projects already have them: `versao`, `densidade`, `densidadePorRota`, `pasta`, `visual`, `fontes`, `kit`, `revisoes` (default `docs/design/revisoes`), `largura` (1280), `pecas`, `base`. To turn warnings off: `"lembrete": false`, `"valorSolto": false` or `{ "valorSolto": { "ignorar": [globs] } }`. To make them block: `"bloqueio": true` (off by default).

Projects stamped before the English base keep `design/ANATOMIA.md`, `design/CONVENCOES.md` and `design/tema/`: the scripts read the old names, and `/design-wicomm:update` merges into the file the project has.

## Tests

```bash
node --test 'hooks/tests/*.test.mjs' 'scripts/tests/*.test.mjs'
node evals/cases.mjs --check   # eval folders match the list
```

The `@wicomm/tokens` and `@wicomm/guardas` packages and the registry live in the atelier repository (`ichikawacraice/wicomm-atelie`); the copies the scripts load (`scripts/lib/`, `scripts/data/tokens-wicomm.json`) are checked by `scripts/tests/atelier-copy.test.mjs` against the atelier commit pinned in `scripts/data/atelier.json` (together with `base/`, `theme/` and the logos). To follow the atelier, copy the files and move `commit`.
