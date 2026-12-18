---
name: design-system
version: 1.8.0
description: The design direction of the system's React apps — how a screen looks, with the rule, the measured why and how each rule is checked.
colors:
  marca: "from the theme (temas/<id>/tema.tokens.json, slot marca): color, hover, on, tint and gradient, in both themes"
  claro:
    background: "#F9FAFC"
    card: "#FFFFFF"
    muted: "#F5F6FA"
    accent: "#EBEEF5"
    foreground: "#131722"
    foreground-2: "#4B5163"
    muted-foreground: "#565D70"
    popover: "#FFFFFF"
    secondary: "#F1F3F8"
    secondary-foreground: "#4B5163"
    destructive: "#B8113A"
    destructive-foreground: "#FFFFFF"
    terminal: "#09090B"
    terminal-foreground: "#F4F4F5"
    border: "#E6EAF1"
    input: "#7F8697"
    anel: "rgba(19, 23, 34, .10)"
  escuro:
    background: "#0D1017"
    card: "#161A22"
    muted: "#11141B"
    accent: "#1E232D"
    foreground: "#F2F4F8"
    foreground-2: "#98A0B0"
    muted-foreground: "#848C9D"
    popover: "#161A22"
    secondary: "#1E232D"
    secondary-foreground: "#98A0B0"
    destructive: "#FF8095"
    destructive-foreground: "#16181D"
    terminal: "#09090B"
    terminal-foreground: "#F4F4F5"
    border: "#252B36"
    input: "#737A8A"
    anel: "rgba(255, 255, 255, .10)"
  barra:
    claro:
      barra: "#0A0A0B"
      barra-foreground: "#FFFFFF"
      barra-foreground-2: "#C9CDD6"
      barra-contorno: "#6B7285"
      barra-realce: "#21252F"
      barra-filete: "rgba(255, 255, 255, .08)"
    escuro:
      barra: "#0A0A0B"
      barra-foreground: "#F2F4F8"
      barra-foreground-2: "#C9CDD6"
      barra-contorno: "#7F8697"
      barra-realce: "#21252F"
      barra-filete: "rgba(255, 255, 255, .10)"
    primario-hover: "the theme's hover (marca.hover), in both themes"
  vozes:
    ok: emerald
    espera: amber
    aviso: amber
    ruim: rose
    alheio: violet
    neutro: "token muted-foreground"
typography:
  familia: "the theme's (tema.json, fonte.familia), with the fallback ui-sans-serif, system-ui, sans-serif"
  eixo-wdth: "62% 125% (declared when the font is loaded)"
  familia-medida: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace"
  vozes:
    t-display: { fontSize: "32px", fontWeight: 700, letterSpacing: "-0.03em", lineHeight: "40px" }
    t-titulo: { fontSize: "18px", fontWeight: 600, lineHeight: "26px" }
    t-peca: { fontSize: "18px", fontWeight: 600, lineHeight: "26px", textTransform: none, color: "foreground" }
    t-resposta: { fontSize: "24px", fontWeight: 600, lineHeight: "32px" }
    t-denso: { fontSize: "12px", fontWeight: 400 }
    t-rotulo: { fontSize: "10.5px", fontWeight: 700, fontStretch: "80%", letterSpacing: ".13em", textTransform: uppercase, color: "foreground-2" }
    t-coluna: { fontSize: "10.5px", fontWeight: 500, letterSpacing: ".08em", textTransform: uppercase, color: "foreground-2" }
    t-campo: { fontSize: "13px", fontWeight: 500, lineHeight: 1.35, letterSpacing: normal, fontStretch: "100%", textTransform: none, color: "foreground" }
    t-campo-forte: { fontSize: "14px", fontWeight: 600, lineHeight: "20px", letterSpacing: normal, fontStretch: "100%", textTransform: none, color: "foreground" }
    t-medida: { fontFamily: "familia-medida", fontSize: "12px", fontVariantNumeric: "tabular-nums", letterSpacing: "-.02em" }
  tamanhos-utilitarios:
    text-sm: "14px — body at site density; name of the row group at instrumento density"
    text-peca: "18px / 26px — the size of t-peca, for a component title outside the voice"
    controle: "13px (default button and field), 12px (sm), 14px (lg)"
    text-legenda: "11px — tag, caption"
rounded:
  container: "16px (rounded-2xl) — screen card, panel, table, dialog"
  cartao: "14px (rounded-cartao) — board card and list card"
  item: "12px (rounded-item) — board item"
  agrupador: "12px (rounded-xl) — popover, menu, open select, tint step"
  dica: "10px (rounded-lg = --radius) — tooltip"
  ctrl: "8px (rounded-ctrl) — default and lg button, field, select"
  md: "rounded-md — sm button (8px from the config; the source code claims 6px: measure in the atelier)"
  marcacao: "5px — checkbox"
  full: "9999px — icon button, counter, handle, badge"
largura:
  medida: "78ch (max-w-medida) — running text"
  pagina: "1600px (max-w-[100rem])"
spacing:
  hairline: "2px"
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  2xl: "24px"
lista:
  instrumento: { linha: "40px minimum; 6px of padding above and below, and it grows with the content (the line heights + 12px)", topo-do-grupo: "48px minimum", vao-antes-do-grupo: "16px after an open group", vao-entre-fechados: "6px", ar-depois-do-topo: "4px only when the group is open", recuo: "32px", recuo-com-identidade: "46px", cabecalho: "40px, 1px border rule below, edge to edge, no background", ar-depois-do-cabecalho: "8px before the first group", filete: "1px border between rows of the same body, from the x of the first cell's text to 12px before the end; none after the last row nor between the group top and the first row" }
  site: { linha: "48px minimum; 8px of padding above and below, and it grows with the content (the line heights + 16px)", topo-do-grupo: "56px minimum", vao-antes-do-grupo: "24px after an open group", vao-entre-fechados: "8px", ar-depois-do-topo: "6px only when the group is open", recuo: "32px", recuo-com-identidade: "46px", cabecalho: "40px, 1px border rule below, edge to edge, no background", ar-depois-do-cabecalho: "12px before the first group", filete: "1px border between rows of the same body, from the x of the first cell's text to 12px before the end; none after the last row nor between the group top and the first row" }
quadro:
  instrumento: { coluna: "256px (basis-64), grows up to 320px (max-w-80), does not shrink", fita: "46px (w-11.5), the collapsed empty column", vao-entre-colunas: "6px (gap-1.5)", cabecalho: "36px (h-9), sticky", vao-do-cabecalho-a-pilha: "3px (pt-0.75)", pilha: "8px on the sides (px-2)", vao-entre-cartoes: "8px (gap-2)", ar-no-fim-da-pilha: "28px (pb-7)", cartao: "14px radius (rounded-cartao), 14px × 13px of padding (px-3.5 py-3.25), zones 8px apart", bandeja: "14px on the sides, 11px above and 12px below (px-3.5 pt-2.75 pb-3)", ponto-da-etapa: "6px (size-1.5)", contagem: "pill with a 20px minimum width (min-w-5), 7px × 1px of padding (px-1.75 py-px)" }
  site: { coluna: "256px (basis-64), grows up to 320px (max-w-80), does not shrink", fita: "46px (w-11.5)", vao-entre-colunas: "16px (gap-4)", cabecalho: "40px (h-10), sticky", vao-do-cabecalho-a-pilha: "6px (pt-1.5)", vao-entre-cartoes: "12px (gap-3)", ar-no-fim-da-pilha: "24px (pb-6)", cartao: "14px radius (rounded-cartao), 16px of padding (p-4)", bandeja: "16px × 10px (px-4 py-2.5), to be measured", ponto-da-etapa: "6px (size-1.5)", contagem: "pill with a 20px minimum width (min-w-5), 7px × 1px of padding (px-1.75 py-px)" }
controle:
  sm: "26px, rounded-md radius (see FORMA-01), 12px text"
  default: "30px, radius 8, 13px text — the field outside a form (filter, table, bar)"
  lg: "36px, radius 8, 14px text"
  icon: "30px, round"
  xl: "44px radius 12 (button, only on the Entry screen) and 40px radius 8, the control radius (field: the Entry screen and every field inside a form)"
shadow:
  claro:
    superficie: "0 0 0 1px rgba(19,23,34,.05), 0 1px 2px rgba(19,23,34,.05), 0 5px 14px -6px rgba(19,23,34,.09)"
    superficie-alta: "0 0 0 1px rgba(19,23,34,.07), 0 2px 5px rgba(19,23,34,.07), 0 12px 26px -10px rgba(19,23,34,.15)"
    superficie-flutuante: "0 0 0 1px rgba(19,23,34,.08), 0 24px 56px -16px rgba(19,23,34,.26), 0 4px 12px -4px rgba(19,23,34,.12)"
  escuro:
    superficie: "0 0 0 1px rgba(255,255,255,.055), 0 1px 2px rgba(0,0,0,.4), 0 5px 14px -6px rgba(0,0,0,.5)"
    superficie-alta: "0 0 0 1px rgba(255,255,255,.09), 0 2px 6px rgba(0,0,0,.5), 0 12px 28px -10px rgba(0,0,0,.6)"
    superficie-flutuante: "0 0 0 1px rgba(255,255,255,.1), 0 26px 60px -16px rgba(0,0,0,.75), 0 4px 12px -4px rgba(0,0,0,.5)"
motion:
  modal-abre: "220ms"
  modal-fecha: "140ms"
  menu-abre: "160ms"
  menu-fecha: "110ms"
  dica: "120ms"
  painel: "200ms"
  dobra-abre: "200ms"
  dobra-fecha: "150ms"
  cor: "150ms"
  revela: "150ms"
  station-abre: "500ms"
  station-peca: "300ms"
  veu: "120ms (delay)"
  espiada-abre: "250ms (delay, open on hover)"
  espiada-fecha: "300ms (delay, tolerance on leaving)"
  ease-abre: "cubic-bezier(0.16, 1, 0.3, 1)"
  ease-fecha: "cubic-bezier(0.4, 0, 1, 1)"
---

# Design direction

> **What this file is.** The rule for **how a screen looks** in every React app of the system: color, type, space, surface, shape, controls, motion and density. **What goes where** — screen types, regions, the place of each message, the component for each function — lives in [`ANATOMY.md`](ANATOMY.md); the front-end engineering rules, in [`CONVENTIONS.md`](CONVENTIONS.md). The three don't repeat each other.
>
> **It is a norm, not a description.** Each rule has a code (`COR-03`), the text that binds, the why in one or two sentences, **how it is checked** and **where it came from**. The designer and the critic cite the code; the guards in tests carry the code in the test case name.
>
> **The frontmatter values are the reference** until the tokens package exists; from then on, the package is what counts, and this frontmatter is generated from it. The frontmatter keys, the token, class and component names (`t-titulo`, `rounded-cartao`, `COR_DO_TOM`, `PontoDaEtapa`) and the guard names are identifiers shared with the packages and the registry, so they stay as they are.

<a id="how-to-read-a-rule"></a>
## How to read a rule

- **Rule** — what the screen must do. "Must" and "never" are literal.
- **Why** — the measured fact that gave rise to the rule. Changing the rule requires measuring again.
- **Check** — where the rule is enforced:
  - `guard:<name>` — a test that reads the project files and fails (guards package);
  - `tokens` — a test that computes from the token values (tokens package);
  - `browser` — only measurable in the browser, in the atelier, in both themes (jsdom and the build don't see computed CSS);
  - `critique:<axis>` — the UI critic enforces it in the score.

## Overview

The system is **reserved**: color says little, and when it speaks it answers a single question. Depth is an **opaque surface with an outline**, and the shadow is kept for what lifts; what separates one subject from another is **air**, not lines. Every number that gets compared is set in mono, and every claim on the screen has its proof next to it. Motion is short, comes from tokens and always has an escape.

**Characteristics:**
- Two official densities, chosen per app: **instrumento** (people who operate all day) and **site** (people who use it now and then) — see [Density](#density).
- Depth through opaque surfaces — never through translucency.
- Separation through air, tint steps and labels; a line only for the shell's outline, the list hairline and a diagram.
- Six-voice semantic color, reserved for saying *what does this ask of you?*.
- The brand fills, tints and draws; it is never lettering.

---

<a id="brand"></a>
## 1. Brand

### MARCA-01 · The brand color is declared and doesn't yield to contrast
- **Rule.** The brand color is the one the theme declares (`marca.cor` in `temas/<id>/tema.tokens.json`): a single color, the same in both themes, in the `marca` (draws) and `primary` (fills) roles. No contrast floor moves this value; when the floor and the brand disagree, the brand wins, and the accepted ratio is declared in the theme (`contrasteAceitoSobreAMarca`) and recorded in the test. Hover only changes the lightness, in the same hue (`marca.hover`, with the dark variant). **The exemption covers only `marca.cor`:** the hover carries the same label, so its ink pays COR-12 (4.5:1), in both themes.
- **Why.** Ink on the brand may measure below the 4.5 for normal text (above the 3:1 for graphical objects), and that is accepted. Darkening the brand to pay 4.5 produced a second color that the product owner did not recognize as the brand. The hover is not the brand: it is a lightness step the theme chooses, and a lighter hover had dropped the white label to 3.46:1 for no reason the brand asked for.
- **Check.** `tokens` (the theme is validated when read: the hover hue, and the label on the hover at 4.5:1 with the rule code in the message; it does not enforce the ratio of ink on the brand).

### MARCA-02 · The brand doesn't write
- **Rule.** The brand color is never a text color: no `text-primary`, no text in `--marca`. A link is **ink with an underline** (the `sublinhado-de-link` utility, CTRL-03); an active menu item is a `bg-primary/10` background with **ink** lettering; on the brand tint, you write in ink.
- **Why.** Measured as text, the brand color can become indistinguishable from a voice (the error red, `rose`, came within **1.17:1** of a red brand). The separation between the two only survives if it comes from **shape**, not hue.
- **Check.** `guard:a-marca-nao-carrega-texto`.

### MARCA-03 · The gradient is the signature, and it lives in drawing
- **Rule.** The brand gradient (the theme's three stops, `marca.gradiente`, at 118°) appears only in **drawing and fill** — progress indicator, hairline, symbol, highlight fill — never in text. The ends are at least **2:1** apart in luminance.
- **Why.** Two raw brand colors can sit at almost the same luminance (1.04:1 has been measured): without the travel of light there is no gradient, just a flat color.
- **Check.** `tokens` (ratio between the ends) · `guard:a-marca-nao-carrega-texto`.

### MARCA-04 · Rasters in the brand color are made by a script
- **Rule.** Favicon, PNG logo and any raster in the brand color are generated by a script from the tokens, with a `--conferir` mode that runs in the suite. Nothing is exported by hand. **Declared exception:** the brand's official file (the logo the brand owner publishes) is the source, as long as it lives in the theme with its origin declared (`logotipo.imagem.origem` and `logotipo.simbolo.origem` in `tema.json`). It goes in as it came, not redrawn from the tokens; the script only carries it to where it is used and checks it byte for byte. When the brand publishes only the positive of a drawing, the negative for the dark background is derived from the official file by a script, swapping only the neutral ink for white and keeping the alpha and the brand color; it is never redone by hand. Changing the brand color requires changing the official file in the same PR.
- **Why.** Rasters don't read tokens: after a color change, the favicon and logos stayed in the old color for two days without any test noticing. The official logo is not the system's to redraw: redone from the tokens, it is no longer the brand. The brand color doesn't change without the logo changing with it, and the byte-for-byte check catches the copy that went stale. The scripted negative is the same drawing with the ink swapped: there is no redraw, and it follows the official file when that changes.
- **Check.** `guard:o-raster-da-marca-sai-do-token` · the registry test that compares the embedded drawing with the theme file, byte for byte, and the negative with what the script derives from the official file.

### MARCA-05 · Destructive is outline; filled is primary
- **Rule.** The destructive button is **never filled**: it is an outline in the ink of the `destructive` token (the `ruim` voice as a theme token: `#B8113A` in light, `#FF8095` in dark) with a ring at 38% of it. A fill in the brand color is always the primary.
- **Why.** When the brand and the destructive have close hues, filled confirm and delete buttons get mixed up (with a red brand, they measured **1.32:1** apart). Shape is what separates them, and no hue adjustment undoes that.
- **Check.** `guard:a-marca-nao-carrega-texto` (scan for filled destructive).

---

<a id="color"></a>
## 2. Color

### COR-01 · Two palettes, by decision
- **Rule.** Neutrals and brand are **theme tokens** (they change between light and dark). The `ok`, `espera`, `ruim` and `alheio` voices come from the **fixed palette** (`emerald`, `amber`, `rose`, `violet`) with the `dark:` pair written in the voice map. The `neutro` voice is a **token** (`muted-foreground`), never a fixed `zinc`/`gray`.
- **Why.** Green, amber and rose mean the same in both themes; gray has to lighten in dark. A forgotten fixed gray without its `dark:` twin measures 1.72:1 in dark, and no test sees it.
- **Check.** `guard:o-carimbo-tem-forma` (hue and vocabulary) · `tokens`.

### COR-02 · Cool neutrals
- **Rule.** The whole neutral ramp leans blue (values in the frontmatter). The floor (`background`) is not pure white; the surface (`card`) is.
- **Why.** Next to a warm brand, a warm gray looks tinted. A floor at 1.04 from white gives the card the step it needs to lift without turning into a gray panel.
- **Check.** `tokens` (values).

### COR-03 · Hue answers a single question: *what does this ask of you?*
- **Rule.** Every state color answers the same question, on every screen. There are six voices:
  | voice | family | answers |
  |---|---|---|
  | `ok` | emerald | **nothing** — it finished and it worked |
  | `espera` | amber | **your decision** — someone is blocking, and it's you |
  | `aviso` | amber | **nothing to do, but it is about you** — a dot and a sentence, never a badge, seal or button |
  | `ruim` | rose | **a fix** — it broke |
  | `alheio` | violet | **nothing, because it's with someone else** — and the text says who |
  | `neutro` | token | **nothing yet** — it's moving, or it was deliberately not done |
  The rule line: **amber is the person looking at the screen**; violet is someone else; rose is failure only. `aviso` uses the classes of `espera`, and **shape** tells them apart: `espera` carries the gesture (the badge, the button), `aviso` only the dot and the sentence. There is no second color scale anywhere; the declared identity color (COR-09) is not a state scale and does not answer this question.
- **Why.** Two color languages (process state × verdict) met on the same screen, with the same green meaning two things, and with classes copied by hand from one map to the other. With five voices, amber covered both "it waits for your decision" and "look at this", and violet didn't say whose turn it was: the person couldn't tell whether the action was theirs.
- **Check.** `guard:o-carimbo-tem-forma` (`aviso` never on a badge, seal, medallion, tint block or button) · `critique:consistency` (every `alheio` names who acts; no rose outside failure).

### COR-04 · An ongoing state has no hue; an outcome does
- **Rule.** An **ongoing** state (processing, sending, generating) is a word in `neutro` with the progress indicator. An **outcome** has a voice: done is `ok`, failed is `ruim`, what waits for you is `espera`, what waits for someone else is `alheio` (and says who). Cancelled and skipped stay `neutro`: they ask nothing. Waiting for a window that reopens by itself is also `neutro`.
- **Why.** "Running" asks nothing of the reader; painting progress creates a seventh voice.
- **Check.** `critique:consistency`.

### COR-05 · The component declares a TONE, never a color class
- **Rule.** A component that shows a voice receives `tom: Tom` (`'ok' | 'espera' | 'aviso' | 'ruim' | 'neutro' | 'alheio'`, or a subset derived with `Extract<Tom, …>`) and builds the class from **a single file**, the color idiom, with five maps: `COR_DO_TOM` (number ≥ 24px), `COR_DO_TOM_DENSO` (smaller text), `BADGE_DO_TOM` (text on the badge tint), `TINTA_DO_TOM` (block background), `PONTO_DO_TOM` (6px marker) — plus `FILETE_DO_TOM` for the vertical bar and `TEXTO_SOBRE_A_TINTA` for text on the block tint (`BADGE_DO_TOM` derives from it). A palette literal (`text-emerald-700`) outside that file is a defect, unless it is a listed exception with a reason; the base's declared exception is the project's stage map, which `PontoDaEtapa` receives (`criarPontoDaEtapa`), in a single file listed in the guards configuration (COR-09). The priority level color is not a voice: it lives in `Prioridade` itself (`COR_DO_NIVEL`, COR-09), as a kit component. A vocabulary of your own (`atencao`, `bom`, `erro`) is a defect.
- **Why.** Eight color vocabularies were measured in the same product, and 40 pills in 22 constructions, before the single map.
- **Check.** `guard:o-carimbo-tem-forma`.

### COR-06 · Two ink steps for text, and a third for badges
- **Rule.**
  - A voice number **24px or larger**: `COR_DO_TOM` (`{color}-600` in light, `{color}-400` in dark).
  - **Any smaller text**: `COR_DO_TOM_DENSO` (`{color}-700` in light — **`amber-800`** for the `espera` voice, because 700 measures 4.32 on `accent` —, `{color}-400` in dark).
  - A large number that sits on the `muted` step uses the **dense** one: there, amber 600 drops to 2.87:1.
  - Text **inside the badge** (on `bg-{color}-500/15`): `BADGE_DO_TOM` (`{color}-800` in light, `{color}-300` in dark).
  - The dense step is darker than the number step in light and the same in dark.
- **Why.** In light, `emerald-600` measures 3.77 and `amber-600` 3.19 on the card — they only pass as large text. Inside the badge, `amber-700` drops to 4.48 (card) and 4.31 (floor), below 4.5.
- **Check.** `guard:os-tokens-pagam-o-piso` (order of the steps) · `browser` (the ratios with the composited tint).

### COR-07 · The neutral badge has a tint, with a fixed alpha
- **Rule.** The `neutro` badge is filled: `bg-foreground/[0.07]` with `muted-foreground` text (light) and `foreground-2` (dark). The alpha is pinned in a test: raising the tint requires measuring again.
- **Why.** An empty outline next to a filled chip is another construction, and in a long list of states the screen becomes a clothesline of outlines. At 7% the ratio is 4.86 in light (`muted-foreground`) and 4.90 in dark on the worst background (`foreground-2`; with `muted-foreground` it would drop to 4.32), a narrow margin.
- **Check.** `guard:o-carimbo-tem-forma` (alpha) · `browser`.

### COR-08 · Three channels, three questions
- **Rule.** Each visual channel answers one question and doesn't borrow another's channel:
  | channel | question | how |
  |---|---|---|
  | **tint** (background and text) | *what does this ask of you?* | the six voices |
  | **shape** (glyph) | *what kind of thing is this?* | one icon per kind, **with no hue of its own** — it inherits the ink of the text next to it |
  | **stage** (6px dot) | *where in the journey?* | the stage's **declared** color, only in `PontoDaEtapa`, always with the name next to it — never the brand, never a voice |
  The **brand** doesn't answer a state question: it is the signature (MARCA-03) and the primary.
  There are two declared exceptions (COR-09): `Prioridade`, whose glyph and word carry the level color (except for the zeroed count), with the badge tint in the voice; and the person color, on the monogram everywhere that represents the person and, in a conversation between people, on the speaker's name.
  Forbidden: a glyph with its own hue outside those exceptions; a background tinted by position; a glyph without the word next to it.
- **Why.** Giving each category a hue "because the screen is too gray" opens a second color scale on the same card.
- **Check.** `critique:consistency`.

### COR-09 · An identity color is declared, in one place
- **Rule.** A color that identifies (journey stage, category) is a **token declared per stop**, with the contrast measured next to it, in a `Record<Type, …>` map so TypeScript enforces the new item — never a ramp interpolated by position, never the brand, never a borrowed voice. Each identity (the stage, the priority level, the person) has **a single place** (the stage lives only in the `PontoDaEtapa` dot; the priority level, only in `Prioridade`; the person, only in `Monograma` and in the name in `AutorDaConversa`), and none of them writes text, except the priority level and the speaker's name in a conversation (the person color, below). The priority level paints the word and the glyph of the neutral badge with the measured text contrast (4.5:1 on the badge tint, on the card) and lives in the component itself (`COR_DO_NIVEL`), outside the voices' color idiom. The level color only exists inside the neutral badge of `Prioridade`: in the word, in the bars and in the underline of the one that opens, which is the ink of the word. Outside it (loose text, dot, hairline, row, caption), never. The zero of a count (`zerada`) has no color. Where the stage and the voice say the same thing (nobody picked it up, it's your turn, it's done), the stop matches the voice (`neutro`, `espera`, `ok`).
  The **person color** is the other exception: the monogram carries the person's color **everywhere that represents them** (the row, the stack, the card, the account, the people picker, the conversation), so the same person is recognized at a glance from one region to another. There are 8 unowned families (no voice, not the red and orange of priority, not the brand), chosen by the person's stable key (the id, never the name) inside `Monograma` itself: the caller passes the key (`chave`, or `id` in the person data), never the color. Without a stable id, the caller says it has none (`null`), and the monogram stays neutral. A person who doesn't exist stays in the neutral dashed circle. The color is a hint, not an identifier: two people can fall in the same family, and what tells them apart is the initials, the name next to it or the tooltip, never the color alone. The **name** only gets the color in a conversation between people, in the header of the bubble group, where it is the only sign of who is speaking. Outside it, the name stays in the text ink, because the monogram next to it already answers *who is it*. Identities are told apart by **shape**, not by owning a hue: `sky` also belongs to the low priority level (there, the badge with the bars glyph), and the project's stage map may use the same families (there, the 6px dot with the name); the person is the 20px circle with the initials and the author's name. The 8 families are declared in a single place, in `Monograma` (`CORES_DA_PESSOA`, `MONOGRAMA_DA_PESSOA`, `NOME_DA_PESSOA`, `corDaPessoa`). The color paints only the monogram (opaque background, initials at 6:1 on it, on any surface) and the author's name in the conversation (4.5:1 on `muted` and `card`). It never paints the background of the row, menu item, card or bubble, nor the selection, focus, border, hairline, badge or glyph.
- **Why.** A ramp interpolated by position was considered and rejected: an identity with a color borrowed from the brand or from a voice makes the same tint say two things. In a conversation with several people on the other side, a gray name forces you to read each header; the color on the monogram and the name answers "who is it" at a glance, without tinting the message. With the color only in the conversation, the writer's name had a color and the same person's monogram on the board and in presence didn't: the hint didn't cross the screen. That is why the component computes the color from the key, and the caller can't forget to say whether it has the key. Outside the badge, High and the `ruim` voice are the same red: ΔEok 0.04 in light and 0.03 in dark, against the voice's dense text. Inside it, the neutral × pink tint, the glyph and the text (0.07 and 0.13) separate them. Changing High's family would take away 'high = red' for no gain, because the free families already belong to the person.
- **Check.** `critique:consistency` · registry (every component that draws the person, with the same id, gives the same family; without a key, neutral; `NOME_DA_PESSOA` only in the conversation; `zerada` without `COR_DO_NIVEL`) · code review.

### COR-10 · Weight comes from position and size, never from saturation
- **Rule.** Absence and gaps get weight through **position, size and motion**, in `neutro`. A gap is never painted `ruim` to "call attention".
- **Why.** A gap in red reads as a defect, and that is exactly the lie the screen exists not to tell.
- **Check.** `critique:hierarchy`.

### COR-11 · A control outline pays 3:1; decorative separation owes nothing
- **Rule.** Two line tokens with different jobs: `input` is the **control outline** and pays **3:1** against `background`, `card`, `muted` and `accent`, in both themes; `border` and `anel` are decorative. The utility that draws the control outline uses `input`, never `anel`.
- **Why.** The control outline was once `transparent` (twelve invisible fields) and, later, the utility spent the decorative token: every white `outline` button on white (1.23:1).
- **Check.** `tokens` (ratio of `input` on `background`, `card`, `muted`, `accent` and `chao`) · `guard:os-tokens-pagam-o-piso`.

### COR-12 · Contrast floor
- **Rule.** Normal text **4.5:1**; large text (≥ 24px, or ≥ 18.66px with weight ≥ 700) **3:1**; an icon that carries information **3:1**; a disabled control is exempt. Ink ramp measured on the worst background: `foreground` ≥ 14, `foreground-2` ≥ 5.9, `muted-foreground` ≥ 4.6.
- **Why.** The two worst defects of the source product were invisible to hundreds of green tests: only measurement catches them.
- **Check.** `tokens` (opaque pairs: the field outline, the dot and the dense text of each voice, the badge text, and the seal glyph on its composited tint) · `guard:os-tokens-pagam-o-piso` · `guard:o-selo-paga-o-piso` · `browser` (pairs with alpha).

### COR-13 · An icon is exempt from contrast only if it is decoration, and the exemption is enforced
- **Rule.** An icon that is the **only sign** of a function (a select's chevron) pays 3:1. Exemption only for decoration, with `aria-hidden` and the nearest click target being the labeled element itself — and whoever exempts writes the condition that kills the exemption.
- **Why.** The select chevron measured 2.33:1 in dark and was the only sign that the rectangle opens a list.
- **Check.** A specific `guard` per exemption · `browser`.

### COR-14 · Opacity doesn't create hierarchy on a tinted background
- **Rule.** On a tinted surface, hierarchy is size, weight or a **token** step — never `opacity`. And the color of a tinted block is declared **once, on the container**, for the children to inherit.
- **Why.** `opacity: .82` on the light amber tint dropped the ratio to 4.01; a footer added later stayed gray on amber because nobody tinted it.
- **Check.** `browser` · `critique:consistency`.

### COR-15 · The terminal doesn't follow the theme
- **Rule.** A raw value collected from outside (log, proof, command output) lives on the `terminal` surface (`#09090B`, `terminal-foreground` text `#F4F4F5`), **the same in both themes**, used at 95% (`bg-terminal/95`). No other component uses these tokens.
- **Why.** The raw value needs to stand apart from the text around it, even inside a tint step; the pair measures at least 16.59 in light and 17.99 in dark on the four backgrounds.
- **Check.** `tokens` (floor and equality between themes) · `guard:os-tokens-pagam-o-piso`.

---

<a id="type"></a>
## 3. Typography

### TIPO-01 · One family, mono for measures
- **Rule.** Product font: **the theme's family** (`fonte.familia` in `tema.json`), preferably variable with a `wdth` axis, fallback `ui-sans-serif, system-ui, sans-serif`. Measure font: the system mono. No second family.
- **Why.** A single family, with a generous x-height and legible at small sizes, holds the hierarchy without noise; the width axis gives a third voice (condensed label) without a new font. A family without the axis generates with a warning, and the label falls back to weight.
- **Check.** Font `guard` (the computed family on `<html>`) · `browser`.
- *Assumed, to confirm:* each theme's family (the theme declares it; the system doesn't choose).

### TIPO-02 · The family's voices, chosen by role
- **Rule.** All text uses a voice from the frontmatter (`t-*` classes, in the `components` layer), chosen by **role**:
  | voice | size | role |
  |---|---|---|
  | `t-display` | 32/40, 700 | the page title — one per screen (in the Editor, the bar's `h1` is in `t-titulo`, TIPO-04) |
  | `t-titulo` | 18/26, 600 | the name of a block, card or dialog; at site density, also the name of the row group and of the board column |
  | `t-peca` | 18/26, 600 | the title of a subject that is a whole component, with the title inside the surface (`Bloco voz="peca"`) |
  | `t-resposta` | 24/32, 600 | the sentence that answers the screen, and the fact number (with `font-bold tabular-nums` next to it) — **at most one per screen** |
  | `t-denso` | 12, 400 | the body at instrumento density: cell, metadata, list row |
  | `t-rotulo` | 10.5, 700, uppercase | names a **set** (section inside a block, band, group of fields) — appears once, on its own |
  | `t-coluna` | 10.5, 500, uppercase | names a **value** that repeats (column header, image caption, unit) — lighter than the label |
  | `t-campo` | 13, 500 | the field label at **site** density (the user's own phrasing, no uppercase); at instrumento density, also the label in forms for **non-specialists** (sign-in, one's own account, first access) — the uppercase of `t-rotulo` is kept for what names a figure or a set |
  | `t-campo-forte` | 14/20, 600 | the label of a form on the floor (ARQ-01), over the 40px field, with `*` when the field is required |
  | `t-medida` | 12, mono | a number that gets compared (TIPO-03) |
  Outside the voices, only the frontmatter's utility sizes (`text-peca`, the size of `t-peca`; `text-sm` for the body at site density and, with weight 600, for the name of the row group and of the board column at instrumento density; `text-controle font-medium leading-snug`, 13/500, for the board item title, which identifies the item without weighing like a block name; the kit's control sizes; `text-legenda`). `text-[15px]` and the like are a defect; so is a voice written by hand (`text-xl font-bold tracking-tight` instead of `t-display`).
- **Why.** The column header role never had a voice and was written by hand in 47 places, in 11 ways; a screen title in the previous voice got past a scan that only looked at one file type. The group name at the same size as the row (12px, with only the extra weight) couldn't be found while scrolling a list of six groups. With the screen title at 23, the component title at 16 and the block title at 15, the three barely told apart, and the person didn't find the sentence that answers the screen: hence the 32/18 steps and a voice for the answer.
- **Check.** `guard:o-rotulo-tem-duas-vozes` · `guard:o-titulo-da-pagina-e-um-so` · `guard:o-titulo-do-cartao-e-a-faixa` (the `t-peca` voice, or `VOZ_DO_TITULO_DA_PECA`, written outside the kit) · arbitrary value `guard` (warning on write; fails in CI) · `critique:hierarchy` (at most one `t-resposta` per screen).

### TIPO-03 · Measures in mono
- **Rule.** Every number someone will compare with another number — cost, quantity, id, key, delta — is set in `t-medida` (mono, tabular figures).
- **Why.** The eye aligns digits by fixed width; in proportional figures, two rows of numbers can't be compared.
- **Check.** `critique:consistency`.

### TIPO-04 · The page title is a single one, and it is an `h1`
- **Rule.** A screen has **one** title, an `h1` in the `t-display` voice, wherever the screen builds it (page or component). In the Editor, the `h1` is the object's name inside `BarraDoEditor` (`NomeDoEditor`, in `ondeEstou`), in the `t-titulo` voice. A title is never empty or a single symbol: when the distinctive part of the name is empty, it gets a name.
- **Why.** Two titles compete to answer "where am I"; a one-character title (`/`) met the letter of "not empty" and not its spirit. In the Editor, 32px on a 44px bar would compete with the canvas (PRIN-02).
- **Check.** `guard:o-titulo-da-pagina-e-um-so`.

---

<a id="density"></a>
## 4. Density

Each app declares its density in the project file, `design/design-system.json` (`"densidade": "instrumento" | "site"`). An area of an app may declare the other density — and then everything that opens from there (dialog, drawer, notice) inherits its density.

### DENS-01 · Instrumento: the body is `t-denso`
- **Rule.** At **instrumento** density, the actual body is `t-denso` (12px); the rhythm is `flex` + `gap` in steps of 6 and 8px; `t-rotulo` and `t-coluna` organize sections and columns.
- **Why.** People who operate check long lists all day, on a laptop competing for the screen; the cost of scrolling is higher than the cost of tightening.
- **Check.** `critique:density`.

### DENS-02 · Site: the body is `text-sm`, and there is no system voice
- **Rule.** At **site** density (people who use it now and then, the client included):
  - running text is `text-sm` (14px); `t-denso` and `text-legenda` only for metadata;
  - **no system voice**: no `t-rotulo` or `t-coluna` in a dialog or notice; a field label is `t-campo`; the title states the situation in the user's words;
  - **one decision at a time**: a choice dialog with the exits side by side in the footer, primary on the right, and the consequence of each exit in a sentence above the buttons;
  - **more air, less framing** — *revoked in 1.0.0:* "never a box inside a dialog". A window (dialog, side panel) with a field, or with two or more subjects, is **floor + components** (SUP-08), in both densities; on the floor, a notice is a line with a dot; a tint block and a neutral badge live only inside a component;
  - **the technical part stays in the fold** *Detalhes*, closed;
  - **a narrow column doesn't shrink the type**: measure at 1280px and decide what goes.
  The tokens, the brand and the components are the same in both densities; the rhythm changes.
- **Why.** A dashboard rhythm in front of people who don't check lists all day reads as an internal tool, not as a product. The wide dialog of pure air and the form on the floor were two languages for the same task.
- **Check.** `critique:site-feel` (the critic's extra axis, only at site density).

---

<a id="layout"></a>
## 5. Layout and rhythm

### LAY-01 · The shell doesn't scroll; the content does
- **Rule.** Root `h-screen overflow-hidden`. Inside the page, the **top stays still** and what scrolls is the **archetype region**, through the kit's scroll component (`RolagemDoPainel`); `<main>` scrolls only as a fallback, when the window is shorter than the page minimum. A **224px** sidebar that collapses to **64px**; it collapses by itself on a narrow screen (< 768px) and on screens declared dense, and the width only animates on the button gesture (a screen change and F5 change it at once). Below 768px, the open sidebar goes **over** the content, in the drawer layer (LAY-05). The state saved in the browser is read **after** hydration; before it, a script in the root layout's `<head>` (in Vite, in `index.html`) marks `<html>` with the preference, and the sidebar is drawn by CSS from that mark — no jump on F5.
- **Why.** Reading the state before hydration makes server and client disagree, and React discards the tree; reading it only afterwards, without the mark, makes the sidebar start wide and shrink on F5. A top that scrolls along takes the title and the primary away when the list goes down.
- **Check.** Shell block (registry) · `critique:consistency`.

### LAY-02 · Page width
- **Rule.** Page container `mx-auto w-full max-w-[100rem]` (1600px). A long form goes to `max-w-3xl`, aligned to the left of the shell; a public reading page, `max-w-5xl`. A new exception is declared in the project, with a reason.
- **Why.** Fields spread over 1600px are harder to fill in; a reading line that is too long is tiring.
- **Check.** `critique:density`.

### LAY-03 · Rhythm through gap, and the outer gap is twice the inner one
- **Rule.** `flex` + `gap`, almost never `space-y`. **The space between blocks is ≥ 2× the space inside a block** (default: `gap-6` outside, `gap-3` inside; inside a row, `gap-2`/`gap-1.5`). Shell side padding: 24px. *Revoked in 1.0.0:* "`gap-12` between untinted components inside a dialog" — a dialog with a field or with two subjects is floor + components (DENS-02), and the component's outline makes the cut that air made. **The direct parent of subsections (`Dobra gatilho="titulo"`) has no `gap`**: the subsection already brings the air above (16px) and below (8px), and a `gap` on the parent doubles the gap and detaches the subsection from its subject.
- **Why.** `gap-4` outside with `gap-3` inside measured 1.33 and was the cause of "the sections blend together". In a dialog with no tint between components, `gap-6` made two forms read as one; the window floor with components answers that now, with the same language as the form. And the subsections, with the parent's `gap` added to their own air, ended up closer to the next one than to their own title.
- **Check.** `guard:composicao-tem-grau` · `critique:hierarchy`.

### LAY-04 · Responsive: desktop and laptop first
- **Rule.** The target is 1280–1600px; **1280px is the worst case that gets measured**. `xl:` is the structural breakpoint; `sm:` adjusts what stacks. Site density that serves phones declares the narrow path in the project.
- **Why.** People who use the apps work on a laptop, sharing the screen with another tool.
- **Check.** `critique:density` (the critique is done at 1280px).

### LAY-05 · Declared stacking
- **Rule.** Layers: floor 0 · `main` 10 · sidebar 20 · sticky header 30 · drawer 40 · overlays 50. What needs to go over the sidebar leaves through a **portal**, not through a higher `z`.
- **Why.** `main` opens a stacking context; a higher `z` inside it doesn't get past the sidebar.
- **Check.** Code review · `browser`.

### LAY-06 · Reading width and scroll padding are tokens
- **Rule.** Running text goes to `max-w-medida` (78ch). The padding of a scrolling column comes from the kit's scroll component, in one of five densities (`padrao` `px-5 pb-6`, `compacta` `px-4 pb-5`, `solta` only `pb-6`, `inteira` `px-5 pt-5 pb-6` for a reading column with no panel top above it, `miolo` `px-7 pt-5 pb-10` for the wide reading body), never from hand-written padding.
- **Why.** A reading line that is too long is tiring; column padding written by hand diverges between neighboring columns.
- **Check.** `critique:density` · arbitrary value `guard`.

---

<a id="surface"></a>
## 6. Surface and depth

### SUP-01 · Three heights, and only three
- **Rule.** **Floor** (the page: `background`, nothing else; inside a window, `chao`, SUP-08) · **component** (card, panel, table, block, meter: opaque `card` + the 1px `border` outline, **no shadow** — the `superficie` utility) · **floating** (dialog, menu, notice, dragged item: `card` + `superficie-flutuante`); the **tooltip** floats on the dark bar instead (`data-tema="barra"`: `bg-barra`, `shadow-barra`, the `barra-filete` ring), the same black in both themes. **A shadow only on what lifts or floats:** the dragged board item (`sombra-do-item`), what sticks over the scrolling content (`--superficie-sombra`), the view picker's pill (CTRL-06) and the floating layer. `superficie-alta` only for hover and component selection. There is no component inside a component.
- **Why.** Extra surface levels were removed on the same day they were born: the hierarchy became unreadable. A shadow on every component made everything look clickable and draggable; the outline separates without promising a gesture, and leaves the shadow to say *this lifts*.
- **Check.** `guard:conteudo-mora-em-superficie` · `guard:a-casca-de-conteudo-tem-contorno` (outside the kit, a raw `superficie-alta` with no variant, a `shadow-*` on a shell, or `superficie` with `border-0`) · `guard:a-mesa-nao-desenha-camada-a-mao` (a layer over the screen, `fixed inset-0`, comes from the kit, never by hand in screen code) · `tokens` (the `superficie` utility is `card` + 1px `border`, with no `box-shadow`; every bar pair pays its floor in both themes, and the `[data-tema="barra"]` scope comes after `.dark`) · `critique:noise`.

### SUP-02 · No glass
- **Rule.** No translucency as depth: no `backdrop-blur`, no background with alpha as a surface, no bevel.
- **Why.** Glass over halos was the previous system, and it went away entirely: legibility depended on what was behind.
- **Check.** `guard:nada-de-vidro`.

### SUP-03 · Separation is air
- **Rule.** What separates one subject from another is, in this order: a **gap** between components · a **tint step** inside the component (`bg-muted`, grouping radius, no outline) · **air plus a label** between sections. **In a list, a row is separated from its neighbor by air:** the cell keeps the air above and below (`lista`, in the frontmatter), and the row grows with the content, never squeezes it. **In `Table`, and in every list of equal rows inside a component, the component draws a guide hairline** between neighboring rows of the same body: 1px in the `border` token, in the middle of that air, from the x of the first cell's text (inside a group, the indent) to 12px before the end; never after the last row of the body or the group, never between the group top and the first row; it disappears on the lit row (hover and focus) and on the row above it. **The `Table` header closes on a rule line** of 1px `border`, edge to edge, that sticks with it, no background. **A row group is separated by the step**, with the gap before it larger than the air after it: the top belongs to the rows below. The large gap only comes after an open group; between closed groups the space stays short, so the fully closed list remains an index. Never zebra striping, never a hairline between groups or between sections, never a column outline, never a background on the header, never a second outline around the table inside its shell; a list line written by the screen (`divide-y`, `border-b` on the row) is a defect, because the hairline belongs to the component. The 1px line survives only in the shell's outline (SUP-01), in the hairline and rule line of the list components, and in what is a diagram. The step measures **at least 1.05:1 against the card**, the card **at least 1.09:1 against the window floor** (`chao`, SUP-08), and `border` **between 1.15 and 1.30:1** against the card, in both themes.
- **Why.** Too many lines become a grid, and a grid is a spreadsheet: that is why the hairline is a single stroke, horizontal, indented to the text, and never vertical. But air separates one row from its neighbor without carrying the eye from the name to a value on the other side of the table: in a wide list, with hundreds of pixels of empty space between columns, the row got lost on the way, and the sticky header without a boundary let the body scroll under it with no limit. The hairline is a reading guide, not a divider: belonging still comes from air and the step, and it sits below the step in weight (1/48 of the area). Below 1.15:1 the guide disappears; above 1.30 it competes with the step. In a list of six groups and 36 two-line rows, the 40px cell left 4px between neighboring texts and the group touched the first row: the list became a single block, with no hairline missing. In dark, the step once measured 1.057:1 against the card, half of light, and the group disappeared, when the step was the only thing separating it; it was darkened to 1.108. Since the shell has an outline and every list of equal rows a hairline, the step no longer separates alone: it went back to 1.057 (dark) and 1.080 (light), lighter next to the white title, and the 1.05 floor keeps it visible. Zebra striping would be a second tint competing with the step for the same question.
- **Check.** `critique:noise` · `guard:composicao-tem-grau` · `tokens` (`muted` × `card` ≥ 1.05; `card` × `chao` ≥ 1.09; `border` × `card` between 1.15 and 1.30; in both themes) · `browser` (the large list and the table in the atelier, in both themes and both densities: air between texts of neighboring rows ≥ 12px; hairlines per body = rows − 1, starting at the x of the text; none on the lit row; the rule line sticks with the header; the grouped list in dark, instrumento density, still reads as groups).

### SUP-04 · Every surface declares itself
- **Rule.** Whatever builds a surface emits **`data-superficie`** — including one that doesn't come from the kit. Every page's content lives on a surface; a highlight band and the primary action may stay outside on purpose.
- **Why.** The previous anchor was a class name; when the class went away, the regex started matching any tag and both guards passed everything, silently.
- **Check.** `guard:conteudo-mora-em-superficie`.

### SUP-05 · Controls have no shadow
- **Rule.** Button, field, picker and badge carry the **inner ring** and nothing else. Shadow belongs to what lifts (SUP-01). Declared exception: the view picker's pill (CTRL-06), which is the indicator that slides over the control, not the control.
- **Why.** A shadow on a small control makes the whole bar look like it's levitating.
- **Check.** `critique:noise` · control shadow `guard`.

### SUP-06 · Ring only for focus, and on a single scale
- **Rule.** `ring` is focus, never elevation. Focus = a **2px ring in the brand color, with a 2px offset**, the same on button, field and item; the element doesn't change size on focus.
- **Why.** Two ring scales for the same idea is the defect in its purest form.
- **Check.** Ring `guard` (the kit's focus classes) · `browser`.

### SUP-07 · What floats fits on the screen
- **Rule.** Every anchored floating element (menu, submenu, picker, popover, hover card, tooltip) flips side when space runs out, **8px from the window edge** (`collisionPadding`), and limits its height to the visible space (`max-h-(--radix-…-available-height)`), scrolling inside (`overflow-y-auto`). Flipping is never turned off (`avoidCollisions={false}`). The kit's components already comply; whoever uses the primitive directly complies by hand.
- **Why.** A long menu that always opens downward, opened near the bottom of the screen, cuts off the list: the last rows are outside the window and can't be clicked. Tests in jsdom don't measure layout, and the defect only shows up on the user's screen.
- **Check.** `guard:o-que-flutua-cabe-na-tela` · `guard:a-mesa-nao-desenha-camada-a-mao` (a hand-drawn layer neither traps focus nor closes on Esc; the kit's scrim is `Veu`) · `browser` (the long menu near the bottom edge, in the atelier).

### SUP-08 · Every page has the same floor; `chao` lives only in a window
- **Rule.** Every page has the same background (`background`), whatever its archetype. The `chao` token lives **only inside a window** (dialog, side panel), under its components: a window with a field, or with two or more subjects, is floor + components (DENS-02). A page never paints itself `chao`, `muted` or another floor color.
- **Why.** Pages with different floors read as different products, and a page painted in the window's floor took away the step that lifts the window. The window floor exists to lift the white components of a form; on a page, `background` already does it.
- **Check.** `guard:toda-pagina-tem-o-mesmo-fundo` (a full-height container paints only `bg-background`; `bg-chao` only in a file that mounts or declares a window piece) · `critique:consistency` · `tokens` (`card` × `chao` ≥ 1.09, SUP-03).

---

<a id="shape"></a>
## 7. Shape

### FORMA-01 · The radius grows with the size of the surface
- **Rule.** One radius per component class, from the `rounded` frontmatter: **container** 16px (screen card, panel, table, dialog) · **board card and list card** 14px (`rounded-cartao`: smaller than the panel that holds it) · **board item** 12px (`rounded-item`) · **grouping** 12px (popover, menu, tint step) · **tooltip** 10px · **control** 8px (`rounded-ctrl`: default and lg button, field, select) · **`rounded-md`** (`sm` button) · **checkbox** 5px · **pill** (badge, icon button, counter, handle, progress track). A radius outside this scale is a defect.
- **Why.** A radius per component class keeps the visual family across screens that were never designed together. The control's 7 matched neither the 4px grid nor the 40px field, and every bar mixed 7 and 8 by hand.
- **Check.** `tokens` · arbitrary value `guard` (`rounded-[7px]` included).

### FORMA-02 · Dashed means absence, and only that
- **Rule.** `border-dashed` only for **absence**: placeholder, empty column, box with no content. Never "new", "editing" or "attention".
- **Why.** Using the dashed line to group what asks for action was a real defect: the shape already had an owner.
- **Check.** `critique:consistency` · dashed `guard`.

### FORMA-03 · Border is for the shell, controls and diagrams
- **Rule.** *Revoked in 1.0.0:* "a component is separated by shadow; cards have no `border`" — the content shell traded the shadow for the outline (SUP-01). The content shell has the 1px `border` outline; a subject is still separated by **air**. Other outlines are left for **controls** (`border-input`) and for what is a **diagram**; an outline around a subject inside a component is a defect.
- **Why.** See SUP-03. The shadow on the shell promised a gesture, and the outline separates without it.
- **Check.** `critique:noise`.

---

<a id="controls"></a>
## 8. Controls

### CTRL-01 · The kit scale
- **Rule.** Button `sm` 26px · `default` 30px · `lg` 36px · `icon` 30px round; field and select 30px, radius 8, **outside a form** (filter, table, bar); **inside a form, the field is `xl` 40px** (CTRL-04). `default` has the 30px field's height. Control height is **not written by hand** (`h-8`, `h-[34px]`): use the variant or `h-ctrl`. A native field that can't be the `Input` uses the field's class function, never a copy of the list.
- **Why.** Button and field in a row line up without a hand-written class; whoever writes the height by hand is left out of the next step.
- **Check.** Control height `guard` · `tokens`.

### CTRL-02 · The Entry screen has the large button
- **Rule.** On the **Entry** screen (see ANATOMY, the Entry archetype) the button that completes is `xl` (44px), the fields `xl` (40px), and nothing is `sm`. Inside the shell, the primary stays `lg`. Every Entry screen goes on the guard's list.
- **Why.** A single step, done now and then, calls for a large target.
- **Check.** `guard:a-tela-de-entrada-tem-o-botao-grande`.

### CTRL-03 · The button variants
- **Rule.**
  - **primary**: `primary` fill, white text, no shadow; hover through `primary-hover`.
  - **destructive**: outline (MARCA-05).
  - **outline/secondary**: card surface with the control ring; hover goes to `accent`.
  - **ghost**: transparent until hover.
  - **link**: ink with a solid underline at 35% of the ink, 2.5px from the text, that closes on hover; no brand color. The underline is the `sublinhado-de-link` utility from `@wicomm/tokens`, on every registry component that underlines (button, conversation, block, the badge that opens — `ChipQueAbre` and `Prioridade` with `onAbrir` —, breadcrumb) — never a copy of the classes. Dotted belongs only to inline help.
  - **inline help** (`AjudaNoTexto`, not a button): dotted at 35% of the ink that does **not** close on hover (the `sublinhado-de-ajuda` utility), `cursor-help`, opens the tooltip on hover and on focus — a link takes you somewhere; help only tells.
  - **split** (primary with alternatives): both halves with the same fill and height, separated by a 1px gap; with the primary blocked **or in progress**, the `▾` turns `secondary` without changing height or corners, and the state stays outside the fill, next to the `▾`.
- **Why.** Weight grows with severity (see ANATOMY, PESO-02).
- **Check.** Registry (the variants exist only in the kit's `button`; the underline, only in the two utilities of the tokens package: `registro.test` fails `underline` and `decoration-dotted` written by hand in a component) · `critique:primary action`.

### CTRL-04 · Field
- **Rule.** **Outside a form** (filter, table, bar): the button's height and radius (30px, 8), on `card`. **Inside a form: `xl` (40px), on `muted` while empty and on `card` once filled**, so the empty field reads as a slot on the white component. Always the `input` outline. Focus = the SUP-06 ring. Disabled: `cursor-not-allowed` and 45% opacity. A field that saves has a `<label>`, not a placeholder.
- **Why.** The placeholder disappears when the person starts typing, and with it what the field asks for. In a form, the 30px field next to a section separated only by air made the screen look abandoned, and the person couldn't see at a glance what was still to fill.
- **Check.** Review · `browser` (the submission guard covers the error key and the outcome, not `id`/`htmlFor`) · registry (`a-escala-dos-controles`: empty field on `muted`, filled on `card`, `xl` in a form).

### CTRL-05 · The badge has a single shape
- **Rule.** A single shell for every badge: `inline-flex items-center gap-[5px] rounded-full px-2 py-0.5 text-xs font-semibold leading-[1.4]` (`CASCO_DO_CHIP`), flat tint of the voice, **no outline, no blur, no bevel**. `ChipDeEstado` states a **state** and declares `tom`; `Badge` states a **value**, always in the neutral tint, and is either neutral or brand (`variant="marca"`, explicit; the default is neutral). The `neutro` state badge — `ChipDeEstado` and `ChipQueAbre` — opens with the **6px dot in its own text ink**; the ongoing one (`emCurso`) has the `Spinner` in the dot's place, `aviso` has no badge at all (COR-03), and the voices with a hue have no dot. `Badge` never has a dot; the brand `Badge` opens with the **brand hairline** (2×10px, in the brand gradient, MARCA-03) and writes in `foreground`; the neutral one has no marker. A brand-color tint on a badge is a defect: the badge tint is a voice (COR-08). In a column of states, alignment follows the shell, not the word (the dot and the spinner push the word). A monogram (initials) is a 16px square or a 20px circle. Radius, padding, size and tint **are not the user's choice**.
- **Why.** 40 pills in 22 constructions, with the same state at `text-[10px]` on one screen and `text-[11px]` on another. The shell is the pill, by measurement: the 6px rectangle and the pill side by side (on the same screen, from two kits) read as two systems, and the 12px pill is the one the screens already carry. The neutral state and the neutral value have the same tint in the same shell: side by side (the state at the top, the values right below), the state read as just another value. The voices with a hue already stand apart from the neutral `Badge` by their tint, and a dot on them would be a repeated marker. A `Badge` in the brand tint and the badge of a voice with a close hue, however, get mixed up (with a red brand, the brand one and `ruim` measured ΔE2000 0.75–2.7 in dark and 4–6 in light with the composited tint), and only the lettering separated them: the brand seal spoke with the error's tint. As with the brand and the voice (MARCA-02), the separation is by shape — the seal leaves the brand tint, and what separates it from the state is the brand stroke inside the badge — shape and place: at 2px the gradient reads as a brand stroke, and the neutral state's dot is round and in the text color. The voice bar (`FILETE_DO_TOM`) never goes into a badge, so the stroke belongs only to the brand. In the neutral tint, the two tints sit ΔE76 13–18 apart in both themes, and the brand one's text pays 13.2:1 on the worst background; the hairline, decorative (the word carries the meaning), sits between 2.3 and 5.4:1 depending on the end.
- **Check.** `guard:o-carimbo-tem-forma` · `guard:estado-e-sempre-chip` (a state word painted with a voice reaches the screen only in `ChipDeEstado` or `Estado`) · registry (the shell string in `o-selo.dom.test`, the spinner in the ongoing one's dot, the neutral one's dot, `Badge` without a dot and the hairline only on the brand one, in tests) · `browser` (in the atelier: the brand one next to `ruim` and the neutral state, on the three backgrounds) · `critique:consistency`.

### CTRL-06 · Switching views has one shape
- **Rule.** Screen tabs and the mode bar are the same control (`seletor-de-vista`) in three densities (`abas` 30px, `modos` 24px, `formulario` 34px for a choice inside a form): a tinted track (`bg-foreground/[0.08]`) and a raised pill (`bg-card` + low shadow) that slides; **the state goes in the TEXT** (`foreground-2` → `foreground` + weight 650). Alternating `secondary`/`ghost` buttons in a group are a defect.
- **Why.** The pill against the track measures 1.23:1; whatever carries the state has to be the text (6.44 → 17.90). 17 menus were measured, 11 of the same pattern written by hand in four shells.
- **Check.** `guard:a-troca-de-vista-tem-uma-forma`.

### CTRL-07 · No button has an ellipsis
- **Rule.** Neither the label that opens one more step (*Editar componente*, not *Editar componente…*), nor the progress label (*Publicando*, not *Publicando…*). It applies to kit buttons, native buttons, menu and tab items, `aria-label`, `title` and label constants.
- **Why.** The disabled button and the gerund already say it's running; the ellipsis turns into noise on every bar.
- **Check.** `guard:nenhum-botao-tem-reticencias`.

### CTRL-08 · Navigation item
- **Rule.** A **40px** item with an 18px icon **and the label next to it**. Active: `bg-primary/10` with ink text. Collapsed sidebar: the label becomes a tooltip — the only place where hover as a hint is justified.
- **Why.** An icon on its own is guesswork; the brand doesn't write (MARCA-02).
- **Check.** Shell block (registry) · `critique:consistency`.

### CTRL-09 · Icons
- **Rule.** One library: **`lucide-react`**. A function icon has a label next to it (or `aria-label` when it is an icon button with a tooltip). Sizes: 14, 16 and 18px; the library's default stroke. The AI icon is the only component with its own gradient (`IconeDaIa`), outside the brand and the voices; using a gradient on another icon requires an ADR.
- **Why.** Two icon libraries give two strokes and two metrics on the same bar.
- **Check.** `guard:icone-de-uma-biblioteca` (warning on write; fails in CI).
- *Assumed, to confirm:* sizes 14/16/18 as tokens.

---

<a id="motion"></a>
## 9. Motion

### MOV-01 · Motion through tokens
- **Rule.** Duration and curve come from the frontmatter tokens (`duration-modal-abre`, `duration-menu-abre`, `duration-painel`, `ease-abre`…), never a loose `duration-200`. What enters decelerates (`ease-abre`), what leaves accelerates (`ease-fecha`), and leaving is shorter than entering — written exception: `painel` opens and closes in 200ms, because one step leaves while the other enters. Delays for opening on hover (`espiada-abre`/`espiada-fecha`) are also tokens. Initial scale: 0.97 on the modal, 0.98 on the menu.
- **Why.** Loose durations diverge from component to component and the system loses its rhythm.
- **Check.** `guard:o-movimento-tem-escape` (loose duration in the kit and in new code).

### MOV-02 · Every animation has an escape
- **Rule.** `animate-*` carries `motion-reduce:animate-none`; `transition*` (except `transition-colors`) carries `motion-reduce:transition-none`, in the same string. **With a variant** (`data-[state=open]:animate-in`, `hover:`), the escape is `motion-reduce:!animate-none` / `motion-reduce:!transition-none`.
- **Why.** The variant has a specificity of 0,2,0 and the plain escape 0,1,0: without the `!`, the escape loses and the animation runs for people who asked for reduced motion.
- **Check.** `guard:o-movimento-tem-escape`.

### MOV-03 · What enters moves; what leaves disappears
- **Rule.** A new transition plays only on arrival (`animate-in fade-in-0`), with no exit animation. A state change only swaps the color (`duration-cor`). What appears on hover/focus uses `duration-revela`. A loading veil only appears if the wait goes past 120ms (`delay-veu`), **also with reduced motion: the escape removes the fade, not the wait**.
- **Why.** An exit animation delays the response to the gesture the person has already made.
- **Check.** `critique:noise` · `guard:o-movimento-tem-escape`.

---

<a id="measure"></a>
## 10. How it is measured

### MED-01 · Color and type are checked in the browser, in the atelier
- **Rule.** Every claim about computed color, contrast with alpha or applied font is checked **in the browser**, in the project's atelier (`/atelie`), with both themes side by side and each component marked with `data-vitrine="<name>"`. Measure with **transitions stopped** and after **restarting the dev server** when the Tailwind config changed.
- **Why.** jsdom doesn't compute CSS. Switching the theme puts the page in transition and the browser freezes what is off screen in the old color; a new class from the config doesn't exist until the restart, and what gets measured is its absence.
- **Check.** The critic asks for the atelier measurement when the change is about color or type.

---

## Rule index

| Code | Rule | Check |
|---|---|---|
| MARCA-01 | The brand color is declared | tokens |
| MARCA-02 | The brand doesn't write | guard |
| MARCA-03 | The gradient lives in drawing | tokens, guard |
| MARCA-04 | Brand rasters come from a script (the brand's official file, with its origin, is the exception; its negative comes from a script) | guard |
| MARCA-05 | Destructive is outline | guard |
| COR-01 | Two palettes | guard, tokens |
| COR-02 | Cool neutrals | tokens |
| COR-03 | Hue answers one question | guard, critique |
| COR-04 | Ongoing has no hue | critique |
| COR-05 | The component declares a tone | guard |
| COR-06 | Two steps, and the badge's | guard, browser |
| COR-07 | Neutral badge with a fixed alpha | guard, browser |
| COR-08 | Three channels | critique |
| COR-09 | Identity declared, in one place | critique |
| COR-10 | Weight without saturation | critique |
| COR-11 | Control outline at 3:1 | tokens, guard |
| COR-12 | Contrast floor | tokens, guard, browser |
| COR-13 | Icon exemption enforced | guard, browser |
| COR-14 | Opacity doesn't create hierarchy | browser, critique |
| COR-15 | The terminal doesn't follow the theme | tokens, guard |
| TIPO-01 | One family, mono for measures | guard, browser |
| TIPO-02 | The family's voices | guard |
| TIPO-03 | Measures in mono | critique |
| TIPO-04 | One title per page, `h1` | guard |
| DENS-01 | Instrumento | critique |
| DENS-02 | Site | critique |
| LAY-01 | The shell doesn't scroll | registry, critique |
| LAY-02 | Page width | critique |
| LAY-03 | Outside ≥ 2× inside; no `gap` on the subsections' parent | guard, critique |
| LAY-04 | 1280px is the worst case | critique |
| LAY-05 | Declared stacking | review, browser |
| LAY-06 | Reading width and padding | critique, guard |
| SUP-01 | Three heights; the shell has an outline, no shadow | guard, tokens, critique |
| SUP-02 | No glass | guard |
| SUP-03 | Separation is air | critique, guard, tokens, browser |
| SUP-04 | A surface declares itself | guard |
| SUP-05 | Controls have no shadow | critique, guard |
| SUP-06 | Ring only for focus | guard, browser |
| SUP-07 | What floats fits on the screen | guard, browser |
| SUP-08 | The same floor on every page; `chao` only in a window | guard, critique, tokens |
| FORMA-01 | The radius grows with the surface | tokens, guard |
| FORMA-02 | Dashed is absence | critique, guard |
| FORMA-03 | Border for the shell, controls and diagrams | critique |
| CTRL-01 | The kit scale | guard, tokens |
| CTRL-02 | Entry has the large button | guard |
| CTRL-03 | Button variants | registry, critique |
| CTRL-04 | Field | review, browser |
| CTRL-05 | Badge with one shape | guard |
| CTRL-06 | View switching with one shape | guard |
| CTRL-07 | No button with an ellipsis | guard |
| CTRL-08 | Navigation item | registry, critique |
| CTRL-09 | Icons | guard |
| MOV-01 | Motion through tokens | guard |
| MOV-02 | Every animation has an escape | guard |
| MOV-03 | Enters moves, leaves disappears | critique, guard |
| MED-01 | Measured in the browser | critique |
