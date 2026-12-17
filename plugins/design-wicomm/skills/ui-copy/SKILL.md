---
name: ui-copy
description: Writes or reviews the interface copy of a Wicomm React app, in the product's locale (PT-BR for Wicomm apps) — button and menu labels, confirmation dialog title and body, error message, empty state, wait, outcome, hint, band, field label — by the base's rules for how copy is written (MSG-07 to MSG-09, MSG-03, EST-02, CTRL-07, CONV-11, CONV-12). Use when someone asks "what should this button say?", "write the error message", "review the copy on this screen", "empty state copy", "confirmation copy", "microcopy", "UX writing", or when naming a new action. Use this one, not `design:ux-copy`: this one follows the project glossary and the Wicomm message matrix. It doesn't translate into another language.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# UI copy

Writes or reviews the text that appears on the screen, in the words of the people who use it. The copy itself is in the product's locale — PT-BR for Wicomm apps, which is why the examples below are in Portuguese. The yardstick is the base (`${CLAUDE_PLUGIN_ROOT}/base/`; with `fontes` in `design/design-system.json`, the project's copies win; in a project without that file, the base is a cited reference and the norm is the project's): **how** the copy is written is the rules below; **where** the message lives (MSG-01) has already been decided by the `designer`'s review — the *Lives in* line only repeats it. If the question is where to put the message, that's for the `designer`, not this skill. Every finding or proposal cites the rule by its code.

## Before writing

- **The screen glossary** (CONV-12): the pair *screen word × name in the code* in the project's `CLAUDE.md` or `PRODUCT.md`. The screen word wins; the database name (`item_id`), the route and the type never show up (CONV-11). Without a glossary, use the word the screen already uses for the same thing and say you assumed it.
- **Who reads it** (MSG-03): the person using the app never sees a queue, a process, a credential or a raw technical error; they see what they can do.
- **The density** (DENS-01, DENS-02): in instrumento, the short label of someone who operates all day; in site, the sentence of someone who comes now and then, with no system voice and no all caps.

## The rules, by kind of text

| Text | Rule | How |
|---|---|---|
| Button, menu item | MSG-07 · CTRL-07 | what does something: an infinitive verb + object when the verb isn't enough (*Salvar alterações*); never *OK*, *Sim*, *Enviar*, *Confirmar* alone; what leads somewhere or picks an option: its name (*Minha conta*, *Escuro*); no ellipsis, not even while in progress (*Publicando*) |
| Confirmation dialog | MSG-08 · MSG-07 | title = the action as a question, with object and quantity (*Excluir 3 arquivos?*); body = the consequence you can't see, in one sentence, or nothing; the confirm button repeats the verb (`confirmar` in `useConfirm`); *Cancelar* only closes |
| Error | MSG-09 · MSG-04 · MSG-03 | what didn't happen + what to do now; in the block that triggered it; no *Erro:*, no code, no blaming the user |
| Request for action (band, refusal) | MSG-06 · MSG-02 | the way out comes along and calls the same action as the menu; one band per screen |
| Empty | EST-02 | the cause (*nada ainda*, *o filtro esconde tudo*, *não se aplica*, *não informado*) and the way out when there is one |
| Wait, progress | COR-04 · CTRL-07 | the word in the gerund, with no hue and no ellipsis (*Gerando*); with steps, the number (*3 de 8*) |
| Outcome | MSG-01 · ACES-05 | in the block, until the next action; a toast only when the block is gone |
| Hint, help | MSG-01 | help that drives a decision stays in view on the field; help that doesn't goes in the ⓘ (`DicaDeAjuda`); never the obvious |
| Field label | ACES-02 · TIPO-02 | always a `<label>`; a placeholder is an example, not a label |
| Any text | MSG-05 · CONV-11 | doesn't cite a document, a rule code or an internal identifier |

**The tone follows the outcome:** success says what got done, without fanfare (*Página publicada*); an error is calm and gives the way out; a warning states the risk and the gesture; neutral informs and stops.

## Writing

```markdown
## Copy — <screen · element>
**Lives in:** <place in the MSG-01 matrix> · **Component:** <kit component>

**Proposal:** <the text>

| Option | Text | When it fits |
|---|---|---|
| A | … | … |
| B | … | … |

**Why:** <the rule (code) and who reads it>
**Glossary:** <words that came from the glossary, or "assumed: <word>">
```

Two options at most, only when there's a real choice (the tone, the length to fit). The fit measure: the text fits in the component's width at the reference width; if it doesn't, shorten the object, never the verb.

## Reviewing

List the copy of each screen (search the strings in the JSX and in the `useToast`, `pedir(` and `Faixa` calls) and return only what breaks a rule:

```markdown
# Copy — <screen> (YYYY-MM-DD)
| # | Where | Today | Rule | Proposal |
|---|---|---|---|---|
| 1 | `web/app/orders/delete.tsx:18` | "Tem certeza?" / OK | MSG-08 · MSG-07 | "Excluir o pedido 1042?" / Excluir pedido |
```

Starting search (open each occurrence before calling it a finding): `>OK<`, `"Confirmar"`, `pedir(` without `confirmar`, *Tem certeza*, *Ocorreu um erro*, *Erro:*, `…` and `...` in a label, `error.message` passed through to the screen.

Out of scope here: translating into another language; email and marketing copy; the product name. End by saying how many texts were read and how many break a rule.

---
Adapted from `ux-copy`, from the `design` plugin of [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) (Apache-2.0): rewritten and tied to the base's message matrix and glossary. Attribution in [`THIRD-PARTY.md`](../../THIRD-PARTY.md).
