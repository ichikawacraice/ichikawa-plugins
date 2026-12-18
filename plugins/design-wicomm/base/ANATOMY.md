---
name: design-system
version: 1.8.0
description: The anatomy of the system's React apps — what goes where on the screen, with the rule, the why and how each rule is checked.
---

# Anatomy — what goes where

> [`DESIGN.md`](DESIGN.md) says **how** the screen looks: token, color, type, radius, shadow, motion. This file says **what** goes **where**: the screen types, the regions of each one, the place of each message and the kit component for each function. A token value here is a defect (it belongs in DESIGN); so is an appearance rule.
>
> Whoever designs reads both before a new screen or before changing a decided design: the `designer` agent (architecture review) and the `ui-critic` (critique), who judges by both. The format of each rule — **Rule · Why · Check** — is explained in [DESIGN](DESIGN.md#how-to-read-a-rule).
>
> Component names are the ones in the system registry (in Portuguese, with the equivalent shadcn name in the component's description). Until the registry exists, a component missing from the project is created in the project's kit, with the same name and the same function. UI copy examples are in Brazilian Portuguese, the product locale.

<a id="principles"></a>
## 1. The six principles

Each principle is a criterion of the architecture review and of the critique.

### PRIN-01 · One screen, one task
- **Rule.** The screen answers **one** question. Settings, history, analysis and publishing that are not its task go to another screen, drawer or dialog.
- **Why.** Two tasks on the same screen split the primary, and the person doesn't know where to start.
- **Check.** `critique:hierarchy` · `critique:primary action`.

### PRIN-02 · The canvas is sacred
- **Rule.** In the Editor archetype, the preview dominates: structure on the left, inspector or conversation on the right, and nothing grows over or into the canvas. Exceptions are written per project, with a reason.
- **Why.** What grows over the canvas hides precisely what the person is editing.
- **Check.** `critique:hierarchy`.

### PRIN-03 · Advanced doesn't mean absent
- **Rule.** A rare **action** lives in its object's menu (the `⋯`, the `▾`), never in a closed fold. A rare piece of **information** may go into a fold, tab or drawer. Both stay reachable; a blocked one follows PESO-03.
- **Why.** An action hidden in a fold is an action nobody finds.
- **Check.** `critique:action clarity`.

### PRIN-04 · Data without an action is noise
- **Rule.** Information that doesn't change what the person does now gets no permanent space. If it matters at some point, it becomes a chip with detail on demand.
- **Why.** Every fixed piece of data on the screen competes with what asks for a decision.
- **Check.** `critique:noise` · architecture review (the inventory states the decision each piece of data drives).

### PRIN-05 · Component before layout
- **Rule.** Every region is built with kit components (the system registry). If a component is missing, the new one goes **into the kit** — with parts, states and variants, and in the atelier — before it goes onto the screen. A hand-built arrangement on the screen is a defect.
- **Why.** A hand-built arrangement becomes the next variant that diverges, and that is how two apps stop looking like they come from the same company.
- **Check.** `guard:componente-que-ninguem-monta` · `critique:consistency`.

### PRIN-06 · A token or it doesn't exist
- **Rule.** Color, space, type, radius, shadow and duration come from the DESIGN scale. A loose value (`#hex`, `text-[15px]`, `h-[34px]`, `duration-200`) is a defect.
- **Why.** A loose value doesn't follow the next scale adjustment or the theme.
- **Check.** Arbitrary value `guard` (warning on write, fails in CI).

---

<a id="shell"></a>
## 2. The shell

The shell is what makes two apps from the same company look like one: it is the first thing the client sees and the one they repeat the most.

### CASCO-01 · Shell regions
- **Rule.** Every authenticated app has the same shell:
  | region | what lives there | what does NOT live there |
  |---|---|---|
  | **Sidebar** (left, collapsible) | the theme logo, the app's destinations (item with an icon **and** a label), the account and the theme at the foot | screen action, notice, filter |
  | **Page top** | the breadcrumb (on a detail screen), the title (`h1`, a single one), the object's state when the screen is about an object, the values that classify it (on the line below, CASCO-04), the screen's primary; in the List, the filters that apply to the whole screen and, below them, the counted segments (ARQ-05) | a rare action (goes to the `⋯`) |
  | **Content** | the screen's archetype, on a surface | loose content on the background |
  The **header**, sticky above the top, is optional and only carries what holds **the same on every screen** and changes the whole app: the context switch, the global search, the connection to an outside service — never the title, primary, account or theme. The **page top** carries what changes when the screen changes. For a new case, the test is: *does the thing still hold after switching destinations?* If so, it belongs to the header; if not, to the top. The top doesn't scroll (LAY-01). The **Entry and Editor** archetypes stay **outside the shell**; in the Editor, the bar (ARQ-03) plays its role and carries the way back, the object's name and the account.
- **Why.** Navigation, title and primary in the same place in every app is what the client recognizes as "the same company".
- **Check.** Shell block (registry, `@wicomm/casco`) · Editor block (registry, `@wicomm/editor`) · `guard:o-titulo-da-pagina-e-um-so` · `critique:consistency`.

### CASCO-02 · A single menu, the kit's
- **Rule.** Every action menu is the kit's `Menu` component (`ItemDoMenu`, `SubmenuDoMenu`). No screen file writes its own menu row or separates menu groups with a hairline (`<hr>`).
- **Why.** Hand-written menus diverge in height, focus and blocked item, and the person learns one behavior per screen.
- **Check.** `guard:um-menu-so`.

### CASCO-03 · A detail screen has a breadcrumb
- **Rule.** Every screen about an object (detail, edit) opens with the breadcrumb back to the list it came from. In the Editor, outside the shell, the way back and the name in `BarraDoEditor` fulfill the breadcrumb: they live in its `ondeEstou` slot (the back link and `NomeDoEditor`), and a bar without it, or with it empty, has no way back. The list of screens that exist and the list of those that build the breadcrumb are forced to agree by a test.
- **Why.** The screen where people spent the most time had no way back at all, and the breadcrumb component already existed.
- **Check.** `guard:toda-tela-de-detalhe-tem-trilha`.

### CASCO-04 · State on the title line, values on the line below
- **Rule.** On an object's screen, the top carries the object's **state** on the title line (`estado`, a `ChipDeEstado` with a voice) and the **values that classify it** — the category, the level, the origin — on a line of their own right below (`valores` of `TopoDaPagina`, only neutral `Badge` — the brand one doesn't go on the top, where it would compete with the state's voice —, on a line that wraps when narrow). Without values, the line doesn't exist; while they load, the component draws the placeholder already at the final height (`valores="carregando"`). A value on the title line, a value in `estado` and a values line built by hand on the screen are defects.
- **Why.** The title is the only thing on the line that shrinks: each value placed next to it takes width from the name, and with four values and the actions the title disappears on a wide screen and gets cut on a regular one. A state has a voice and decides what the person does; a value only situates, and shouldn't compete for the state's place.
- **Check.** `TopoDaPagina` component (registry, `valores` slot) · `critique:consistency` · `critique:hierarchy`.

### CASCO-05 · The app-family bar comes from the registry
- **Rule.** An app in a family of apps (the same company's products that the person switches between during the day) carries the family bar, from the registry (`@wicomm/barra-das-ias`), around the shell, in the root layout: the frame outside the site, the family's apps on the left edge with the current one marked and not linked, who is signed in at the foot, and the button that collapses it to the corner tab. The bar is installed, not redesigned or copied: class, size, motion and text are the registry's. The app only says which one it is (`atual`), who may see it (`comBarra`) and the full-screen routes where it disappears (`foraDaBarra`), the Editor among them. Open or hidden is a view preference: it lives in a cookie, read on the server, so the page is born in the right state, without animating on load.
- **Why.** Each app with its own copy of the bar is each app with a slightly different bar: the person switching between them sees the frame change size and behavior, and that is what makes two apps from the same company look like two.
- **Check.** Bar block (registry, `@wicomm/barra-das-ias`, with the behavior tests) · `critique:consistency`.

### CASCO-06 · The account and *Sair* live in a single place
- **Rule.** What belongs to the signed-in person's account — the name, the account, switching accounts, *Sair* (sign out) — lives in a single place: the person's menu (`MenuDaConta`, opened from the monogram), where the shell puts it (the foot of the sidebar; with the family bar, its foot, CASCO-05). Repeating the account or *Sair* in another region — at the top and at the foot, on the app bar and on the family bar, as a loose navigation item — is a defect.
- **Why.** Two doors to the same account make the person wonder whether they are different accounts, and a repeated *Sair* is the shell's destructive gesture placed twice within click reach.
- **Check.** `MenuDaConta` component and the sidebar block (registry) · `critique:consistency`.

---

<a id="archetypes"></a>
## 3. The screen archetypes

### ARQ-01 · Every screen is one of five
- **Rule.** Every screen is one of these archetypes. One that fits none becomes a **new archetype, here, before the code** (a proposal to the base, not a local exception).
  | Archetype | Question | Examples | Regions |
  |---|---|---|---|
  | **List** | *what needs my attention?* | the order queue, the clients, the updates | top (title + global filter + primary; the counted segments below the filters, when attention splits into overlapping situations, ARQ-05) · list or board (on the board, the column lives on the floor and the card is the component; the empty column collapses) · empty |
  | **Desk** | *where does this stand, and what do I do now?* | the detail of an order, a reconciliation | top (name + state + primary) · journey rail · content of the stage |
  | **Editor** | *what does it look like if I change this?* | page editor, form builder | bar · structure · canvas · inspector or conversation |
  | **Entry** | *what is the only step?* | sign-in, new password, connecting an account | a card alone on the background, one action (`xl`) |
  | **Form** | *what do I need to say to trigger it?* | new order, new reconciliation | form shell (width from LAY-02) on the floor (the page's `background`, or `chao` inside a window, SUP-08) · **one component (`card`) per section** (`fieldset`/`legend` inside, as semantics) · fields `xl` 40px (CTRL-04) · the `t-campo-forte` label, with `*` when required · help and error on the line below the field · a choice among few options in chips or cards (the segmented control only for a scale) · the primary in the dark action bar at the window foot (ARQ-06) |
  The **Desk may have no primary** when the screen is for reading and the gesture lives elsewhere: the top is just name + state, and the path to the action is a row with a link, never a second place for the same gesture. The **Desk with tabs** puts the tabs in place of the rail, with no support column on the right.
  **The placeholder has the shape of what is coming** (EST-01): a screen with more than one view (tabs, `BarraDeModos`) waits in the shape of the open view, not another one — the Desk with tabs waits in tabs; the flat list, in rows (`EsperaDaLista`); the grouped list, in groups (`EsperaDosGrupos`); the board, in columns (`EsperaDoQuadro`); the component with the title inside, on the same surface with the name already written (`EsperaDaPeca`). Switching views switches the placeholder too. In every placeholder, the row height is that of the real row with real content; in the grouped list, the step, the air, the indent and the gap also come from the component that is coming and from it alone (`EsperaDosGrupos`), not from the screen, with a closed group waiting closed.
- **Why.** Five known shapes let the person know where the primary is before reading the screen. In the Form, a 30px field and sections separated only by air made the screen look abandoned, and the primary at the end of the body disappeared while scrolling. A placeholder of another shape promises a screen that doesn't come, and one with hand-written sizes makes the list jump when the data arrives.
- **Check.** Architecture review (declares the archetype) · project audit (classifies each route) · `critique:hierarchy` · `critique:adherence` (each view's placeholder, in the atelier, against the view that arrives; in the Form, no 30px field, no section without a component, the primary in the foot bar).

### ARQ-02 · An analysis dashboard is a List with meters
- **Rule.** An analysis screen (cost, usage, quota) is a **List**: global filters at the top applying to the whole screen; each meter's width set by the weight of its question, not by an even grid.
- **Why.** An even grid gives the same weight to questions of different weights.
- **Check.** `critique:hierarchy`.

<a id="editor"></a>
### ARQ-03 · The Editor, region by region
- **Rule.** Widths at **1280px**, the worst case:
  | Region | Width | What lives there | What does NOT live there |
  |---|---|---|---|
  | **Bar** — one line | 100%, the height of a control + padding | on the left: back, where I am, the draft state (chip), undo/redo; in the center: view and zoom; on the right: the conversation, the **primary**, the `⋯` and the account | a long notice, a sentence, a second primary, a rare action |
  | **Structure** — left | 240–288px, collapsible | the tree of what exists and in what order, and "add" | the item's form (it belongs to the inspector) |
  | **Canvas** — center | the rest, **never less than 60%** | the preview and the floating bar of the selected item (name, move, `⋯`) | notice, band, panel, help card |
  | **Inspector** — right | 320–340px | the fields of the selected item, grouped by fold | history, publishing |
  | **Conversation** — right | 320–340px, **in place of the inspector** | the request to the AI and the outcome of each request | the machine's steps and the technical why (they go in a *Detalhes* fold) |
  Inspector and conversation compete for the same column: when one opens, the other gives way. Below 1280px the right column becomes a side drawer. The structure collapses to the icon rail when, open, it would leave the canvas below 60% — the rule is measured, not a fixed breakpoint.
- **Why.** With structure, inspector and conversation open at the same time, the canvas drops below 60% at 1280px.
- **Check.** Editor archetype block (registry: `BarraDoEditor` with `NomeDoEditor` in `ondeEstou`, `ColunasDoEditor` with the right column's modes, `Arvore` in the structure) · `critique:density`.

### ARQ-04 · A list row that can be reordered
- **Rule.** The row starts with the select button (icon + name); the drag handle (`AlcaDeArrastar`) goes **at the end**, to the left of the `⋯`, with `gap-1`, appears on hover, on focus and on the active row, and has the tooltip *Arrastar para mudar a ordem*. The keyboard moves the row too: space picks, the arrows choose, space drops, Esc cancels, each step announced; in a tree, Alt and the arrows.
- **Why.** At the start, the handle sits under the rail's icon when the list opens over it, and the click turns into a drag.
- **Check.** `critique:action clarity`.

### ARQ-05 · What needs attention across overlapping situations is a row of counted segments
- **Rule.** When the List's question is answered by situations that **overlap** (late, unassigned, stalled: an item can be in several), the top carries a row of counted segments in the `resumo` of `TopoDaPagina`, **below the filters**: the row's name and one button per situation, with the name and the count. It is **one segment at a time**: clicking again turns it off, and with no segment the list shows everything the filters show. The segment applies together with the filters, lives in the address (CONV-06) and counts as an active filter: *limpar* (clear) removes it, and the empty list says `filtro` (EST-02); an unknown key in the address counts as no segment. Each number counts what the filters show and falls in the segment, by the **same predicate** that cuts the list (CONV-15), and doesn't change with the active segment. All of the role's segments appear, zero included (EST-04), and the segment's name doesn't change at zero: here zero informs. The active segment that drops to zero stays active. **There is no total:** the parts overlap and don't add up. The number's tone is the voice the situation calls for (COR-03), only above zero, and `ok` doesn't go in. The row shows, in one of its cells (the deadline, the person, the state), the sign of each segment it falls in. A situation that **partitions** the set is the filters' `BarraDeModos` in `abas`, and a segment that matches a tab isn't repeated. Weight comes from the position and from the number's voice, not from size: no indicator card, big number or chart (PRIN-04, COR-10), and *how much* and *how it evolved* belong to another screen (ARQ-02). The row fits on one line at the reference width with the sidebar open; if it doesn't fit, there are too many segments.
- **Why.** Without a place in the base, the row gets built by hand, with the label in view and the group's name in two strings that can diverge. A number outside the list's predicate promises one quantity and delivers another; a total of overlapping situations counts the same item twice; and an indicator card gives analytical weight to a gesture that only filters.
- **Check.** `TopoDaPagina` component (registry, `resumo` slot: the toggle, the zero, the `‒` and the group name in tests) · `critique:hierarchy` · `critique:adherence`.

### ARQ-06 · The page's action bar lives at the window foot, and only with an action
- **Rule.** The action bar at the foot of the window (dark, with the page's primary and its companions) exists **only when there is an action**: a page with nothing to do has no bar — neither an empty one nor one with only a disabled button. Every page action bar lives **at the window foot**, never at the end of the body (`MolduraComPe` holds the foot, and the page `BarraDeAcao` moves into it); the scrolling region keeps, at its end, the air the bar covers, and the *Ir para as ações desta tela* shortcut leads the keyboard to it.
- **Why.** At the end of the body, the primary disappeared while scrolling and came back only at the bottom of the page. An empty bar is a band that promises a gesture the screen doesn't have.
- **Check.** `critique:primary action` · `critique:adherence` · `registry (BarraDeAcao: aBarraMonta)` (the bar does not mount without an action: a summary that only counts and a message that only informs draw nothing).

---

<a id="messages"></a>
## 4. Where each message lives

The question that decides the place: **whom does the message concern, and for how long does it hold?** It lives as close as possible to the thing it talks about, and lasts as long as it holds.

### MSG-01 · The message matrix
- **Rule.**
  | Place | What for | Duration | Component | Example |
  |---|---|---|---|---|
  | **In the field** | validation of a field, and help that drives a decision | while it holds | `LinhaSobOCampo`: one sentence at a time below the field (error, valid, state, warning, help), its id in the field's `aria-describedby` | "Este link leva para fora do site" |
  | **In the field's ⓘ** | help that doesn't drive a decision (format, limit, what empty means) | while focus or the mouse is on it | the ⓘ of `RotuloDoCampo ajuda` (`DicaDoCampo`), with the text in the control's `aria-describedby`; outside a form, `DicaDeAjuda` next to the control | "JPG, PNG ou GIF até 8 MB" |
  | **In the block** | the outcome of an action in that block | until the next action | text at the end of the block, with `tom` | "Nada mudou." |
  | **Foot bar** | the outcome of the bar's own action, its refusal, a stale read, the form's warning | until the next action | `BarraDeAcao` `mensagem` (a dot or a line, `formaDaMensagem`); a message that only informs doesn't mount the bar (ARQ-06) | "Salvo há pouco." |
  | **On the item, on the canvas** | the state of ONE item (working, hidden, changed and not published) | while it holds | `Estado` (dot/play) on the floating bar or on the tree row | the item the AI is editing |
  | **In the inspector header** | the request in progress on the open item, and the outcome not yet seen | while it runs; the outcome until it's seen | `ChipQueAbre`; the click opens the conversation at the request | "editando" |
  | **Bar chip** | the state of the whole set, in one word and with a number | while it holds | `ChipDeEstado`; the click opens the detail | "3 mudanças" |
  | **Band below the top** | **only** when the whole screen is misleading unless the person knows (they are editing something that isn't live, or in a scope different from the usual) | while it holds, **with the exit on the band itself**; no X | `Faixa` (a single one): in the shell, between `TopoDaPagina` and the scrolling region; in the Editor, below the bar | "Você está vendo uma versão que não está no ar" + "Voltar à versão no ar" |
  | **Conversation** | what the AI did, what it asks and the outcome | the request's history | the outcome bubble in one sentence (`AvisoNoFio`; the question in `PerguntaDaIa`, the step in progress in `LinhaDeAndamento`); the technical part in the *Detalhes* fold | "Preciso de uma escolha sua." |
  | **Dialog** | confirmation of an irreversible or costly action | until the person answers; with `onConfirmar`, until the action ends, and the failure stays in the dialog | `useConfirm`, with the destructive variant | "Publicar agora?" |
  | **Blocking dialog** | the screen is unusable until an outside condition changes | until the condition changes; the exit in the footer | `DialogLongo` with `bloqueia` (`alertdialog`, no X, no Esc, no click outside) | "A sua conexão com o serviço venceu" |
  | **Toast** | outcome of an action whose block **is gone** (closed, navigated away) | disappears by itself | `useToast`, only `ok`/`ruim`/`neutro` | "Agendamento cancelado" |
  | **Bell in the top** | the outcome of work that ends when the person may be elsewhere (a long run, someone else's action), which outlives the screen | until the person reads or clears it | `SinoDosAvisos`, with a `LinhaDoAviso` per notice in the toast's voices; the one icon the top gains outside navigation | "A exportação terminou" |
  | **Loading overlay** | context switch: what is in the region no longer holds until the new one arrives | while it lasts, from 120ms | `CarregandoPorCima` around the region that no longer holds, never the shell | "Abrindo a versão" |
- **Why.** A message far from the thing it talks about isn't read; a message that lasts longer than it holds becomes permanent noise. Without the foot bar's row, the bar's outcome fell into a loose toast; without the bell, an outcome that arrived while the person was on another screen was lost with the toast.
- **Check.** `critique:adherence` (the critic checks the place of each message in the review against this matrix; every new message falls in one row, and the top carries at most the bell as an icon outside navigation) · `registry (BarraDeAcao: aBarraMonta)`.

### MSG-02 · At most one band
- **Rule.** One band per screen. A second condition becomes a line in the same band.
- **Why.** Two stacked bands push the content down and compete; the person stops reading both.
- **Check.** `critique:noise`.

### MSG-03 · A message for operators doesn't appear to users
- **Rule.** Machine detail — queue, process, integration credential, raw technical error, internal identifier — belongs to whoever operates. For people who use the app (the client included), the same fact becomes **what they can do** ("não deu para publicar agora; tente em alguns minutos"). An exception is declared in the project, with a reason, and lists exactly what gets through.
- **Why.** A technical term on the client's screen is noise for them and exposure for the company.
- **Check.** `critique:adherence` · copy review.

### MSG-04 · An error lives in the block that triggered it
- **Rule.** The error appears **in the block** of the action that failed — never only in the native `title`, never only in a toast.
- **Why.** A toast says it failed and doesn't say where to fix it.
- **Check.** `guard:o-erro-de-submissao-alcanca-os-olhos`.

### MSG-05 · Interface text doesn't cite documents
- **Rule.** No `SPEC-014`, `ADR 0014`, `§3` in a label, tooltip, error or email — including text that originates on the server and reaches the screen. Write what the thing IS.
- **Why.** Traceability lives in code, commits and docs; on the screen, it is noise nobody can open.
- **Check.** `guard:o-texto-da-tela-nao-cita-documento` (scan for the patterns `ADR \d`, `SPEC-\d`, `§`, plus the project's own citations in `citacoes`, such as its roadmap ids).

### MSG-06 · A message that asks for an action brings the exit
- **Rule.** Every message that asks for an action (the band, the refusal of a primary) brings the exit with it and calls **the same action** as the menu, not a copy. Its progress lives on the button that triggered it; when triggered from a menu, which closes, it lives on the bar chip. In a band with several subjects, one line per subject, in this order: error, gesture outcome, connection, preview, version, scope.
- **Why.** A message with no exit sends the person hunting for the gesture; two copies of the same action diverge.
- **Check.** `critique:action clarity`.

### MSG-07 · The button says what happens
- **Rule.** The label of a button or menu item **that does something** is a verb in the infinitive (the Portuguese UI convention), with the object when the verb alone doesn't say which (*Salvar alterações*, *Publicar página*, *Excluir 3 arquivos*); never *OK*, *Sim*, *Enviar* or *Confirmar* on their own. The button that confirms a dialog repeats the verb of its title (`confirmar` passed to `useConfirm`, never the default). What only closes without doing anything is *Cancelar*; an alternative that also does something names what it does. An item that **takes you somewhere** or **picks an option** (navigation destination, theme, view, filter) says the name of the place or option (*Minha conta*, *Escuro*). No ellipsis (CTRL-07).
- **Why.** *OK* forces you to reread the question to know what you are accepting; the verb on the button is the person's last chance to see what will happen before it happens.
- **Check.** `critique:action clarity` · skill `ui-copy` (search for `>OK<`, `"Confirmar"` and `pedir(` without `confirmar`).

### MSG-08 · The confirmation asks the action and says what can't be undone
- **Rule.** The title of a confirmation dialog is the **action as a question**, with the object and the quantity (*Excluir 3 arquivos?*, *Publicar agora?*), never *Tem certeza?*. The body says, in one sentence, the consequence the person doesn't see on the screen: what disappears, who gets notified, what can't be undone. With no consequence to state, there is no body.
- **Why.** *Tem certeza?* (are you sure?) asks for attention without saying to what: the person clicks out of habit and the confirmation becomes one more click that protects nothing.
- **Check.** `critique:adherence` · skill `ui-copy` (search for *Tem certeza*).

### MSG-09 · The error says what didn't happen and what to do now
- **Rule.** An error message has two parts, in the user's words: **what didn't happen** and **what the person can do now** (*Não deu para salvar: já existe uma página com este nome. Escolha outro nome.*). No blaming the user, no code, no *Erro:* at the start and no *Ocorreu um erro* on its own. When the exit is a gesture, it comes along (MSG-06); when there is nothing to do, the message says when to try again or whom to turn to.
- **Why.** *Ocorreu um erro* (an error occurred) says it failed and doesn't say what to do: the person repeats the same gesture, fails again and gives up.
- **Check.** `critique:adherence` · skill `ui-copy` (search for *Ocorreu um erro*, *Erro:* and a raw server message passed to the screen).

### MSG-10 · *Tirar* what wasn't saved, *Remover* what asks for confirmation
- **Rule.** Taking an item out of a local list that hasn't been saved yet (the × on a criterion, on a chosen attachment, on a filter) says *Tirar*, without `variant="destructive"` and without confirmation: nothing is lost that the person can't redo with the same gesture. *Remover* (and *Excluir*) are for what disappears from something already saved, and that asks for confirmation (MSG-08) with the destructive variant (PESO-02).
- **Why.** The same verb for both teaches the person to click *Remover* without reading; and a *Remover* without confirmation, placed next to one that confirms, becomes the exception the irreversibility guard has to list one by one.
- **Check.** `guard:composicao-tem-grau` (destructive verb without the variant) · `critique:action clarity` · skill `ui-copy`.

---

<a id="components"></a>
## 5. The component for each function

### PECA-01 · Table of the component per function
- **Rule.** Each function has **one** component, and the "Don't use" column is a defect:
  | Function | Component | Don't use |
  |---|---|---|
  | Surface of a subject | `Card` / `Painel` / `Bloco` | a hand-made `div` with a border |
  | A subject that is a whole component (form, record) | `Bloco voz="peca"`: the title inside the surface, as the first child, in `t-peca`, with the `contagem` and the `acao` on its line; inside a dialog, `semSuperficie` (the dialog is already the surface). The head is the card's white (`CabecaDaPeca`): no tint and no hairline, `px-4 py-3`, the first line the height of a control, and the body 12px below with no rule; with a table touching the edges, `Peca sangria`. Inside the component, no hairline, not even on the table rows (`Table moldura="dentro"`), except `LinhaDaLista divisor` between equal rows of a list of objects that open; the subsections are `Dobra gatilho="titulo"` (with `nivel`, so they enter the screen's outline) | the name loose on the background with the record in a separate card, a hairline between fields or rows, a card inside the component |
  | Grouping inside the component | `BlocoDeTinta` (tint step); a foldable group of fields in a component, `Bloco nivel={3} recolhivel forma="degrau"` | a second surface, a hairline |
  | A component's subsection with the subject's glyph | `SubsecaoDaPeca` (fixed, foldable or empty) | an `h4` with a hand-made icon |
  | A component's discreet foot (label, metadata, action) | `RodapeDaPeca`, absence said in a word | a second hairline-topped row written by the screen |
  | The floor under a page's components | `ChaoDasPecas` (bleeds the shell's padding down to the foot) | a background color set on the page |
  | Stacked pairs of images (label, outcome, body) | `ItemDoPar` | a hand-made two-column row per pair |
  | Block title | `Secao`, `TopoDoPainel` | `h3` with a hand-written class |
  | Hiding informational content | `Dobra` (inside a component; the component's subsection is `gatilho="titulo"`; on a list row, the sentence itself opens it), `PainelDobravel` (the whole component) | hiding an available action |
  | Subject of the window or the item, before reading | `MedalhaoDoIcone` (`md` in the header, `sm` on the item; neutral by default, `tom` when the screen states an error or refusal — absence is neutral, COR-10) | a hand-made disc with an icon |
  | State in one word | `ChipDeEstado` (declares `tom`) | a colored `span` |
  | State that opens the detail | `ChipQueAbre` | a hand-made `button` around the chip |
  | Labeled value (a value that classifies, not a state) | `Badge`: neutral by default; `variant="marca"` explicit, in the neutral tint with ink text and the brand hairline (CTRL-05) | a chip for a value, `Badge` with `tom`, `ChipDeEstado` for a value, a brand `Badge` in a pink tint |
  | Minimal voice marker | `Estado` (`ponto`, `play`; `selo` — the circle in the voice's tint with each voice's glyph, distinguishable without color, in four sizes) | a hand-made circle |
  | Something in progress, inline | `Spinner` (the theme's drawing, or the line circle; with a label it is a named status; still under reduced motion) | a hand-spun icon, a spinner with no name for the screen reader |
  | Something runs, failed, waits or is with someone else where no chip or line fits | `PontoDoSinal` (an `img` with the name) | a colored dot with no name |
  | Valid, valid with a key, not valid (a cell, a list of terms) | `MarcaDaPermissao` (the three forms differ by outline, not color) | ✓ and ✗ in color |
  | A date or relative time | `Carimbo` (mono tabular, a `time` with the instant; absence is a dash) | a date formatted on the screen, a bare `toLocaleString` |
  | The page top's context chip and the notice that announces itself | `ChipDoTopo`, `InformeDoTopo` | a hand-made chip next to the title |
  | The notices that outlive the screen, in the top | `SinoDosAvisos` (the unread count, `9+`, in `ruim` with an unread failure) with `LinhaDoAviso` rows (the toast's voices, `vozes-do-toast`); the one icon the top gains outside navigation (MSG-01) | a second icon in the top, an inbox page for the same notices |
  | An object's journey (on the Desk) | `TrilhoDoPercurso`: the stages in order, only the current one with `Estado` and `tom`, the done ones with the done icon, the upcoming ones with no dot; the stage color, when the project declares it, goes in as the stage dot (`criarPontoDaEtapa`) inside the station; at the top of a page, the ruler `ReguaDoPercurso` (its shape in `regua-do-percurso`, which the archetype skeleton shares) | `Estado` with `tom` on every stage, a hand-made stage color, `Passos` or `Progress` for the journey |
  | A region with no items | `Vazio`, declaring the cause (`nada-ainda`, `filtro`, `nao-se-aplica`, `nao-informado`) and the exit when there is one | ✓ over nothing, a voice card, loose text |
  | List of objects | `Table`, which declares the `densidade`: the row grows with the content and keeps the DESIGN air (SUP-03); the guide hairline between rows and the header rule line belong to the component; a 40px `t-coluna` header, sticky by default (`cabecaPresa={false}` only where the table doesn't scroll on its own), no background; the whole row opens through `LinkDaLinha`, and a row that opens nothing is `gesto={false}`; a row whose children open in place is `LinhaQueAbre`; a table inside another surface (the `Peca` bleed) is `TabelaSemSuperficie`, `moldura="dentro"`; hover has the shape of focus and erases the hairline; a column that disappears on mobile is `esconderNoCelular`; it lives on a surface (`Painel`, `Card`) | a line written by the screen (`divide-y`, `border-b` on the row), an edge-to-edge hairline, zebra striping, a header background, a border around the table, a fixed height on a cell that squeezes the second line, a hand-made `div` grid |
  | A row in a list of objects (not a table) | `LinhaDaLista` (`voz` on the edge line, `divisor` between equal rows inside a component, `chevron` with the whole row as the link) | a hand-made row with a border, a link only on the title |
  | A sentence with the voice's dot and an action beside it | `LinhaComPonto` (with `emCurso`, the spinner; announces as alert or status) | a loose paragraph with a hand-made dot |
  | An item that says what it holds closed and opens in place | `ItemQueAbre` / `BotaoQueAbre` | a hand-made chevron that turns |
  | Tiles with a figure and a name | `Ladrilho` in `GradeDeLadrilhos` (the arrows walk the grid) | a grid of hand-made image buttons |
  | A row that shows what fits and hides the rest behind *Mais N* | `FileiraDeCasas` (`useCasasQueCabem`) | a row that wraps or clips with no count |
  | Pages of a long list | `Paginacao` (*1–20 de 143*) | numbered page buttons |
  | Where a number falls among its peers, in a cell | `CelulaDoPercentil` | a percentage with no base |
  | A list of people (with entry state and the ⋯) | `ListaDePessoas`, `LinhaDaPessoa` | a table with hand-made avatars |
  | Items passing through steps (the queue) | `TabelaDoCaminho` | one column per step written by the screen |
  | A short list with a mark per item | `ListaComMarca` | a `ul` with hand-made bullets |
  | The paths a change touched | `ArquivosAlterados` (the first ones and *Mostrar mais N*) | a raw `pre` with paths |
  | Including or excluding items from a set | `ListaDeMarcar` with `LinhaDeMarcar` (`peso`: title or body), the search with shortcuts and the live count | a column of loose checkboxes |
  | A list's filters | `BarraDeFiltros` (the search that waits for the hand, *Mais filtros*, one `ChipDeFiltro` per active filter with *Limpar filtros*), remembered per screen by `useFiltroLembrado`; a screen that reads one cut, `BarraDoRecorte` | an active filter with no chip, filters spread over the top, a filter kept in the URL by hand |
  | Counters side by side (zero is a number, not counted is a dash) | `FileiraDeContadores` | a hand-made row of numbers, an indicator card |
  | Row group in a list (stage, week, subject) | `LinhaDoGrupo`: the `<tbody>` itself, with the group row in `th scope="rowgroup"` on the tint step with the grouping radius, the gap before the group (large only after an open group, short between closed ones) and the short air after the top, which only exists with the group open (SUP-03), the name one step above the body (TIPO-02), the rows indented up to the group name (and, when any group in the table has an identity, past the dot: every group reserves its place), with their hairline starting at the indent and none between the top and the first row nor after the last, 8px (12 at site) from the header rule line to the first group, the count in `t-medida` — the fraction (*7 de 10*) or the quantity with the unit (*3 entregas*), the latter without a track —, the compact brand track or the optional `Medidor compacto` pushed to the end, in a fixed place (the bars of a column start at the same x), and the cells aligned to the columns, emptying on mobile when the column disappears (`esconderNoCelular`, the same prop as `TableHead` and `TableCell`); when narrow, the name stays and the end gives way; an empty group stays inert without opacity and states the cause (`semLinhas`), with or without a count; the group row doesn't light up on hover | a group row made by hand on each screen, a `tr` with a background and a hand-written `colSpan`, a hairline between groups, opacity on the empty group, a bar that starts right after the name, a hidden-column class copied by hand, zebra striping, hand-written indent on the rows, a lit row with the same silhouette as the step, a fake fraction (*0 de 0*) to say the group is empty |
  | List grouped by period (week, month) | `Table` with one `LinhaDoGrupo` per period, in time order: the group name is the period written out (the current one may carry the relative name first: *Esta semana · 2 a 8 de nov*), the count is the quantity with the unit (*3 entregas*); a period with no items stays in place, as an empty group stating the cause (*Nenhuma entrega*); consecutive empty periods become a single group, with the range in the name (*7 de dez a 10 de jan*) and the extent in the cause (*Nenhuma entrega em 5 semanas*); the current period never merges and starts open; the placeholder is `EsperaDosGrupos` | an empty period that disappears, one step per consecutive empty period, a fraction instead of the quantity, the date repeated on each row instead of the group, a period header written by hand |
  | Task board (stage columns with cards that move) | `Quadro`, `ColunaDoQuadro` (with `CabecalhoDaColuna`, `ContagemDaColuna` and `PilhaDaColuna`), `FitaDaColuna`, `CartaoDoQuadro` with its two zones, the request (`PedidoDoCartao`: `CabecaDoCartao`, `TituloDoCartao`, `MiniaturaDoCartao`, `IdentidadeDoCartao`) and the life (`VidaDoCartao`, the tray, with `InformativoDoCartao`), `VagaDoCartao`, `EsperaDoQuadro`: the column lives on the floor (no surface) and the card is the component (`superficie`, `rounded-cartao`); the tray at the foot of the card always appears, gray at rest and tinted by the voice only when the item asks for something; the drop target in the brand tint with the dashed line; the empty column collapses into the strip; the sizes from the `quadro` frontmatter; dragging belongs to the app | `Painel` as a column, `BlocoDeTinta` as a card, a colored background on the whole card, a `div` with `role="button"` as a card, an empty column with a tall `Vazio` |
  | An item's priority | `Prioridade`: the neutral badge with the bars glyph and the word, the glyph and the word in the level's declared color (COR-09); only the urgent one speaks, in the `espera` voice; the normal level isn't shown; with `onAbrir`, the badge applies the segment by level, with the `ChipQueAbre` gesture (the link underline, the focus ring, the 24px target) and the visible word as the name; `ativo` marks the segment that is on (`aria-pressed`, the solid and thicker underline, no outline) and a click on the active one turns it off (`onDesligar`); in a count, the caller writes the number and the word (*3 altas*), and zero is `zerada`: the level's shape, with no color and no gesture | a badge tint per level, a colored hairline, a level color outside `Prioridade`, priority in running text, a hand-made `button` around `Prioridade`, `nivel={0}` for the zero count, an `aria-label` that says something other than the word, `onAbrir` inside the row or card that already opens the item |
  | The person on a row | `Pessoa`: the 20px `Monograma` in the person's color from the id (COR-09) and the name in the text ink, the role in the caption; absence in the dashed circle with the caller's sentence; an id with no name is *Pessoa sem nome*; several people, `PilhaDePessoas` (up to 3 monograms and *+N*; with one more than the limit, the person in place of the *+1*; the full sentence in the tooltip and in the accessible name) | the person color from the name or passed by hand, the name in the person color outside the conversation, the person color on the row background (COR-09), the raw id instead of the name, a stack without the full sentence |
  | A person's photo beside the name | `RostoDaPessoa` (falls back to the monogram) | a raw `img` with a hand-made circle |
  | Conversation between people (comments, messages on an item) | `Conversa` (labeled by the caller) with `BalaoDaConversa`: mine on the right in the brand tint, the other's on the left in `muted`, `rounded-xl` and, on the first of the group, the speaker's corner less rounded; the full sentence (who, from where, when) hidden for the screen reader, and name, seal (`AutorDaConversa`) and time (`<time>`) as decoration; the day in `DiaDaConversa`; a chat thread uses `BalaoDoChat` (mentions in weight, attachments through `enderecoSeguro`, the send state as text below the bubble) grouped by `GrupoDoDia` (Hoje, Ontem or the date, in São Paulo time, comparing the full date); only a bubble that arrived with the conversation open comes in with the fade, and its announcement belongs to the app, in a `role="status"` region that already exists (ACES-05), because only the app knows the message is from another person. The body in `TextoComLinks`: `http(s)` becomes a link in a new tab, ink with an underline (MARCA-02), and the rest stays text. The person color (COR-09) on the monogram, as everywhere, and on the author's name (`AutorDaConversa`, by the same key); `PilhaDePessoas` `decorativa` when the sentence next to it already says the names | the body as raw HTML, a bubble with a voice tint (the sending error is text below the field), a bubble in the person color, a drawn tail, the conversation with the AI (that is the Editor's column) |
  | A turn with the AI (the request and the response steps) | `TurnoDaConversa`, following `DensidadeDaConversa` | a bubble written by hand |
  | Asking the AI or commenting | `CompositorDaConversa` (Enter sends, never empty or twice, mentions with # and @; `estado-do-compositor`) with `CitacaoDoItem` above it | a bare `Textarea` with a send button |
  | A question the AI left without stopping the work, and its answers | `PerguntaDaIa` (the provisional decision with *Aceitar*), `RespostaQueGuarda`, `ItemDaPergunta`, in `CLASSE_DA_PERGUNTA_INTEIRA` (read whole) | a question cut with an ellipsis, a primary among the answers |
  | A recommendation in one sentence | `Recomendacao` | a hand-made callout |
  | What the work did, in the thread | `AvisoNoFio`; the step in progress, `LinhaDeAndamento` (`medidas-da-linha-de-andamento`) | a loose system message |
  | Deadline on a row | `Prazo`: the date or the range in `t-medida` (a one-day range writes the day once) and the relative caption below (*em 12 dias*), or beside it (`emLinha`); only the date (`relativo={false}`) where the reader shouldn't see the countdown; the voice only with the `tom` the caller declares (the threshold is the project's); `forma="chip"` when the deadline is the state of the row's object; *Sem data* when there is none | a raw date without a caption, a deadline that paints itself, a different deadline cell per screen |
  | Range of two values (from, to: dates, amounts) | `IntervaloDeCampos`: the `fieldset` with the legend of the quantity (and the unit) and one field per line, with the visible label on the left (*De*, *Até*); the ends tied together in the picker; the error below the field on that side; fits in the popover | two fields side by side with *e* in between, a `fieldset` without `min-w-0`, `aria-label` instead of the visible label, a hand-built range |
  | Changing a value in the cell itself | `EscolhaNaCelula`: the reading at its own weight and the 14px chevron always in view; the menu (the choice is the action) or the popover with the form (*Salvar* and Enter save, *Cancelar* closes; what prevents saving is written in the form, tied to *Salvar*); with no value, the component's empty reading with the chevron; while saving, inert with the new value at once, a refusal undoes and says *Não mudou*; whoever can't change it sees only the reading | a `Select` with an outline in the cell, a control that only appears on hover, a trigger that hides the value, a chevron alone in the empty cell, a *Salvar* that closes what the form refused |
  | An image | `Imagem` (pulses until it arrives, declares wait and failure, refuses an address that isn't an image; EST-01) | a raw `img` |
  | Marking a place on a photo | `FotoQueMarca` with `PinoDoPonto`; the crop around a point, `RecorteDaFoto` | absolute dots placed by hand |
  | Two images compared | `LadoALado` (same scale, aligned by the top) | two images in a hand-made grid |
  | A screen's or an attachment's thumbnail | `MiniaturaDaTela`, `MiniaturaDoAnexo` (the family glyph when there is nothing to show); picking attachments, `AnexoDeMarcar` | a box with a cropped image and no absence state |
  | A scrolling column | `RolagemDoPainel`, in one of the LAY-06 densities | `ScrollArea` for a page column, `overflow-y-auto` with hand-written padding |
  | A region that scrolls inside a box of fixed height (a list in a popover, a log) | `ScrollArea` (the thin bar in the line token) | the native bar restyled by hand, a page column in it |
  | The app-family frame, around the shell | `CascoComBarra` through the `BarraDasIasNoNext` glue (`@wicomm/barra-das-ias`, in the root layout; CASCO-05) | the family bar copied into the app, the list of AIs and the figures in `public/`, the size or the text adjusted by hand |
  | The screen's top inside the shell | `PaginaDoApp` + `TopoDaPagina` (the only one that writes the `h1`; the values that classify the object in the `valores` slot, CASCO-04) | a hand-written `h1` and action row on each screen, a `Badge` in `estado` or next to the title |
  | The breadcrumb back to the list (CASCO-03) | `Trilha` | a back arrow with no path |
  | The shell and the archetypes, as whole screens | the blocks `casco` (`CascoDoApp`), `lista`, `mesa`, `entrada`, `editor` (ARQ-01) | a shell or an archetype rebuilt per app |
  | The brand in the shell and on Entry | `Logotipo` | a hand-placed brand image or text |
  | The header that only exists on paper | `CabecalhoDoPapel` (the theme's logo in its light drawing) | a print header written per screen |
  | Account and theme | `MenuDaConta`, `MenuDoTema` (at the foot of the sidebar) | account or theme in the header, a theme `Select` |
  | The theme list and the theme before the first paint | `temas` (`ICONE_DO_TEMA`, `ROTULO_DO_TEMA`, importable by the server) and `ScriptsAntesDoDesenho` (`antes-do-desenho`, once in the root layout) | the list repeated per menu, a theme applied after paint |
  | Whose menu it is, when the trigger only has an icon | `TopoDoMenu`, first child of the menu | repeating what the trigger already shows; an uppercase menu label |
  | The AI working with the conversation closed | the contour that runs along the edge of the AI button (`ContornoDaIa`; a full ring standing still with reduced motion) and a hidden `role="status"` that says start and end | a dot or play next to the writing |
  | Label/value pairs | `Ficha`, `ParDaFicha` | a two-column table |
  | A number against a ceiling | `Medidor` (the number in `t-medida` first, the neutral bar after; `tom` paints only the number; without a ceiling, `—` and no bar), `Medidas` | `Progress` for a quota, a percentage on its own, a bar painted by the voice |
  | A score against a goal and a minimum | `ReguaDaNota` (the bar), `NotaEmAnel` (the 72px ring), `GrupoDeNotas` (one ring per item), `NotaComSeta` (against the previous period), `NotaQueMudou` (*caiu de X para Y*) | a colored number with no minimum, a pie |
  | A quantity against capacity (CPU, memory, disk) | `ReguaDoTeto` | `Progress` for a capacity |
  | Several quantities of the same kind side by side | `BarrasDeMedida` (a series in time or a ranking; PECA-03) | a chart library with its own palette |
  | A number card that opens its detail | `CartaoDeNumero` | a big number in a hand-made card |
  | A measured thing with its verdict and findings | `LinhaDoVeredito`; a finding that asks for a fix, `ItemDoAchado` | a table of loose badges |
  | The last run with the gesture that redoes it | `PassadaComGesto` | a button that stays enabled while it runs |
  | A process in rounds (sentence, progress, facts, chart per round) | `ResumoDasVoltas` | loose counters and a hand-made chart |
  | Stage progress | `Progress`, with the value written out (`3 de 8`) and the indicator in the gradient; `LinhaDeAndamento` for a one-line wait, with no known stages | a spinning indicator without text, `Progress` without a written value or painted by the voice |
  | A choice with more than two outcomes and state on the server | `DialogLongo` (with `icone`) with the fact in a paragraph and each exit's consequence in a short list above the footer (`Consequencias`), each item headed by the button's term; the exits side by side in the footer (`AcoesDoDialogo`), the tertiary as a link | `useConfirm` with an alternative |
  | Switching views | `BarraDeModos` / `TrilhaDoSeletor` (`seletor-de-vista`; `abas` when it partitions the set; the overlapping segment is the row below); `Tabs` when the panels are Radix tabs (the same track and pill, CTRL-06) | alternating `secondary`/`ghost` buttons, `ToggleGroup`, tabs with another drawing |
  | The list's counted segments (overlapping situations) | `resumo` of `TopoDaPagina` (the component builds `BarraDeModos` in `modos`, with `numero` and `tom`, and the click-again that turns it off; ARQ-05) | an indicator card, a big number, a chart, a total, a `BarraDeModos` with segments loose on the top or in the body, a hand-made clickable chip |
  | A choice you see and save (few options, an image, a swatch) | `ChipsDeEscolha` (one) / `ChipsDeEscolhaMultipla` (several), `CartoesDeEscolha` (with the medallion and a caption), `GradeDeAmostras` (images or swatches), `Segmentado` (a scale only) — all from `escolha-visual`, the arrows between the items and the current value that holds with no choice | a hand-made radio with an image, a `Select` for three options, a segmented control for options that aren't a scale |
  | List or grid of a collection of screens | `SeletorDaExibicao`; filtering by width, `FiltroDaLargura` | alternating icon buttons |
  | Checking items in a list, or the yes/no of a form saved with *Salvar* | `Checkbox`; with text next to it, `OpcaoDeMarcar`; in the list, the first column, with an indeterminate *Marcar todos* in the header | a hand-made box, a button that toggles with ✓, a yes/no `Select` |
  | Typing a value | `Input` (the prefix, the fixed text on the left, the × to clear), `Textarea` (grows to its ceiling), named by `Label` (`rotulo`, `coluna`, `campo`, `formulario`); the measures for a native control, `escala-do-campo` and `classeDoCampo()` | a bare `input` with hand-written classes |
  | A form on the floor (the 40px field, the body by state) | `FormularioSobreChao`; `FormularioDesligado` on floating surfaces | sizing and painting each field by hand |
  | The field's label line and the line below it (MSG-01) | `RotuloDoCampo` (the *, the note or the ⓘ by `ajuda`, the saving state) and `LinhaSobOCampo` (one sentence at a time: error, valid, state, warning, help; its id in the field's `aria-describedby`) | a hand-made caption, two lines under one field, a `title` for help |
  | A value the form shows and doesn't save | `CampoDeLeitura` | a disabled `Input` |
  | The reason a gesture asks before saving | `CampoDoMotivo` (the ceiling and the count near it) | a bare `Textarea` with no ceiling |
  | A yes/no saved on the gesture | `Interruptor` (busy while it saves, the focus kept) | a `Checkbox` that saves on click |
  | An icon button that stays on | `Alternar` (the filled glyph says the state; the label doesn't change) | a button that swaps its label |
  | A value on a ruler (size, space, radius, width) | `DegrauDeValor` | a number `Input` for a scale |
  | A color | `SeletorDeCor` (the palette in a popover; `AmostraDeCor`), `EditorDeCor` (the exact color) | `input type="color"` |
  | JSON typed by hand | `CampoDeJson` (the syntax checked on blur, with the line) | a `Textarea` that only fails on save |
  | Short text with bold, italic, link and list | `CampoDeTextoRico` (only the allowed tags; a link only with a safe address) | `contentEditable` by hand, raw HTML saved |
  | Choosing a value from a list in a form (applies on *Salvar*) | `Select` | `Command`; a `Select` with a hand-made filter |
  | Choosing from a long list by typing, or completing a free text | `CampoComSugestoes` (`escolha` or `livre`; no case or accents, `normalizarParaBusca` and `trechoQueCasa` of `texto-que-casa`) | a `Select` with a hand-made filter, `toLowerCase().includes` |
  | Short help | `Ajuda` (tooltip) on the control; `AjudaNoTexto` in the text that explains | native `title` for something important |
  | Help that doesn't drive a decision | `DicaDeAjuda` (opens on focus and on tap); on a form field, the ⓘ of `RotuloDoCampo ajuda` (`DicaDoCampo`, its text in the control's `aria-describedby`) | text hidden on hover, `HoverCard` |
  | Reason for the disabled state | `ComMotivo` | native `title`, a button that disappears (except the gesture refused by the state, PESO-03) |
  | Editor top bar | `BarraDoEditor`, `GrupoDaBarra`, `GrupoDaPessoa` | a row with `flex-wrap`, a two-line bar |
  | Editor columns | `ColunasDoEditor`, `ItemDaEstrutura`, `ItemDoTrilho` (the 60% rule measured by the component) | widths written on the screen, structure and inspector open below the floor |
  | A tree of nodes (collapse, select, move) | `Arvore` (the keyboard, Alt and the arrows to move, the optional drag) | nested hand-made lists |
  | Moving an item in a list | `AlcaDeArrastar` (the mouse and the keyboard, each step announced) | drag with no keyboard |
  | An item's repeated entries in the inspector | `ListaDeItensDoBloco` (opens, moves, leaves; *Adicionar* and the limit) | a hand-made sortable list |
  | The steps of a plan or of a work in progress | `BarraDePassos` (a row of steps, each a Tab stop), `LinhaDoPasso` (one step with its seal), `ListaDePassos` (the spinner on the running one) | a hand-made `ol` with icons |
  | Going anywhere by typing (⌘K) | `PaletaIrPara` with `ProvedorDoIrPara` and `IrParaDaBarra` | a search field in each screen's top |
  | Primary with alternatives | `BotaoDividido` | two loose buttons, a menu without the primary |
  | An action | `Button` (`sm` to `xl`, `icon`, `icon-xs`; primary, secondary, outline, ghost, destructive in outline, `ia`, link); alone in a component, a secondary action is `outline sm`, a filter button in a column's head too, without `aria-pressed` | an `a` or a `div` with `onClick`, a lone `ghost` that reads as text |
  | The page's primary and its outcome (ARQ-06) | `BarraDeAcao` (only with an action, `aBarraMonta`; the message as a dot or a line, `formaDaMensagem`), at the window foot through `MolduraComPe`; the foot measures for whoever lives outside it, `pe-da-pagina` | a primary at the end of the body, two dark bars, an empty bar |
  | A form's actions with the sending message | `RodapeDoFormulario` (at the page bottom, in the window foot, or in the dark bar) | buttons with a loose toast for the outcome |
  | Copying a value or a command | `BotaoDeCopiar` (*Copiado* for an instant; with no clipboard, the reason); a command in a tint strip, `ComandoParaCopiar` | `navigator.clipboard` wired by hand with no feedback |
  | Downloading a file from a route | `BotaoDeBaixar` (in progress, *Baixado*, the server's sentence on failure; an unsafe address is never fetched) | an `a download` with no state |
  | Action menu | `Menu`, `ItemDoMenu`, `SubmenuDoMenu`, `AncoraDoMenu` | a `Popover` with hand-made rows |
  | Switching context in one gesture (the theme, the version) | `GrupoDeEscolhaDoMenu`: the choice IS the action | `Select`, which only applies with *Salvar* |
  | The whole screen is misleading unless the person knows (version, scope, preview, connection) | `Faixa`, one per screen: one line per subject, in the MSG-06 order, each with `tom` and the exit; in the shell, between `TopoDaPagina` and the scrolling region; in the Editor, between `BarraDoEditor` and the columns | stacked bands, a loose red paragraph, a notice with an X, a band inside the scrolling region or over the canvas |
  | AI icon | `IconeDaIa`; on a colored button, `IconeDaIa sobrePreenchido` (white, no disc) | a raw icon, a disc behind the icon, a typed `✦` |
  | Numbered instructions | `Passos` / `Passo`, with the failure inside the step | a hand-made `ol` |
  | Text someone wrote (bold, list, link, line breaks) | `TextoComMarcacao`, with `marcacao-comum` (a link only with a safe address) | raw HTML, `dangerouslySetInnerHTML` |
  | A whole document | `DocumentoEmMarkdown`; cut in sections, `DocumentoEmPecas`; with a point to mark, `DocumentoQueMarca` | a markdown renderer with its own styles |
  | Before and after of a text | `TextoQueMudou` (by word or by line) | two texts side by side with no marks |
  | Detail on demand | `Popover`, in one of three widths (`largura`: default, wide, content width) | a permanent band, `HoverCard`, a hand-set width on the content (`className="w-…"`), content wider than the popover (it clips, with no sideways scroll) |
  | A site or app shown live | `PreviaDeSite` (a sandboxed frame), `MolduraDeCelular` (an app in a phone shell) | a raw `iframe` |
  | The link to a preview with the changes | `CartaoDaPrevia` | a loose URL |
  | Screens of a project in groups, and the window one opens | `GradeDasTelas`, `ListaDeTelas`, `JanelaDaTela` | a hand-made gallery |
  | Reference drawings with their stage | `ListaDeDesenhos` | loose links |
  | How a page appears in a search result | `TrechoDeBusca` | a hand-drawn result |
  | A file: which one and how to open it | `CartaoDoArquivo` (`JanelaDoArquivo`, `ListaDeArquivos`), its glyph from `glifoDoArquivo` (`glifo-do-arquivo`) and its family from `familia-do-arquivo` (SVG and HTML never previewed) | an extension switch per screen, an `iframe` for an uploaded file |
  | A platform's seal | `SeloDaPlataforma` (glyphs and colors from the caller) | a brand logo pasted on the screen |
  | A screen's tour | `GatilhoDoTour`, `BalaoDoTour`, `VeuDoTour` (composes `Veu`) | a hand-made spotlight, a tour that lets the click through |
  | Side column on demand (look something up next to the work) | `DialogLateral`; clicking outside doesn't close it, except with `fechaAoClicarFora` (whatever opens the column, a menu, another dialog and a draft typed in it hold it open) | a hand-made `fixed` panel, `Sheet` (work that needs a window is `DialogLongo`), hand-made close-on-click-outside |
  | Tall content in a window | `DialogLongo`; full screen is `DialogLongo` with `tamanho="tela"` | an image with a height cap; a hand-made `fixed inset-0` layer |
  | The skeleton of a window (head, scrolling body on the floor, navigation, foot) | `CascaDaJanela`, in the dialog or as the whole page; its foot is `PeDaJanela` (`usePeDaJanela`: the footer portals to ITS window) | a head and foot rebuilt in each dialog, a portal to the first foot in the document |
  | Walking a window through a sequence (previous · position · next) | `NavegacaoDaJanela` (`useSetasDaJanela`; focus never falls off at the end) | loose arrows, a pager under the content |
  | The scrim under what opens over the page | `Veu` (`transparente` or `escuro`; the click closes; out of the screen reader) | a hand-made `fixed inset-0` layer |
  | Opening a drawer from the bar, with the count of what asks for you | `GatilhoDaGaveta` | a badge glued to an icon by hand |
  | Help beside the page (opens from 1280px, collapses to a strip, drawer below) | `ColunaDeApoio` with `ProvedorDoApoio` and `GatilhoDoApoio` | a second sidebar, help in a dialog |
  | Confirmation | `useConfirm` (`confirm-dialog`); with `onConfirmar`, the action runs with the dialog open and the failure shows in it | `window.confirm`, running the action after closing without stating the failure, a second dialog for the error |
  | Blocking the screen until an outside condition | `DialogLongo` with `bloqueia` (requires the footer with the exit) | a band, a card in place of the content |
  | A route with nothing to show (failure, not found, no access, no network) | `TelaDeErro` (`error.tsx`, `not-found.tsx`) with its `variante` and the caller's `saidas` | a dashed card |
  | A region that failed, with the screen still standing | `TelaDeErro bloco` inside the block: no `h1` and no default exit, *Tentar de novo* in `outline sm` | a dashed card (dashed means absence), the route error screen in the middle of the screen |
  | The end of a single-use address page (sent, expired, not valid) | `DesfechoDaPagina` (one action at most) | a `TelaDeErro` for a success, a toast on an empty page |
  | Outcome after the block is gone | `useToast` | a toast for a form error |
  | Loading | `Skeleton` (place), in the open view's placeholder (`EsperaDaLista`, `EsperaDosGrupos`, `EsperaDoQuadro`, ARQ-01); `CarregandoPorCima` (context switch: covers the region that no longer holds, never the shell), which composes `PilulaDeEspera` (alone, the pill at the top keeps what is in view); a whole screen in the shape of its archetype, `EsqueletoDoArquetipo`; a preview that opens, `EsperaDaPrevia` (`PilulaDaPrevia` over the reload) | a loose indicator, a hand-made `fixed inset-0` veil, a skeleton of another view, a hand-made skeleton step or indent |
  | The tokens and `cn` every component depends on | `estilo` (the `globals.css` of `@wicomm/tokens`) | colors, radii or shadows written in the app, a second `cn` |
  | A voice's classes outside a kit component | `idioma-de-cor` (`TINTA_DO_TOM`, `COR_DO_TOM`, `PONTO_DO_TOM`; COR-03, COR-05); a component's voice and shell, `vozes-do-bloco` | a palette class written by hand, a class string copied from a component |
  | A link inside a kit component | `LinkDoApp` (the framework's link declared once in `ProvedorDeLink`); an address from data through `enderecoSeguro` | the framework's link imported in the kit, an `href` from data with no check |
  | Where a portal hangs in a layer with its own theme | `ConteinerDoPortal` | a portal straight to the `body` from inside the dark bar |
  | Icons a server component passes to the kit | `icones-da-peca` (re-exported from a client module) | an icon component passed across the server boundary |
- **Why.** One function with two components is the origin of all the visual drift measured in the source product. A kit component with no row here is one nobody finds when the function comes up, and gets written again by hand.
- **Check.** `critique:consistency` · `scripts/base.test.mjs` (every registry item has a row in the Component column, and every component the column names installs from the registry) · `guard:componente-que-ninguem-monta` · `guard:o-irreversivel-pede-confirmacao` · `guard:o-titulo-do-cartao-e-a-faixa` (a component title in `t-peca` written by hand: it comes from `Bloco`, `Peca` or `Card`).

### PECA-02 · Where a new component starts from
- **Rule.** A new component starts from the equivalent **official shadcn** component when there is one (menu ← `DropdownMenu`, split button ← `ButtonGroup`, band ← `Alert`, columns ← `Resizable`; the Editor columns are the exception: `ColunasDoEditor` measures the ARQ-03 rule and isn't resized by hand until a project asks for it), adapted to the DESIGN tokens and scale and to the kit's shape (Portuguese name, `tom`, reason on the disabled state). It enters through the **system registry**; the project installs it with `shadcn add @wicomm/<component>` (the prefix is the theme's). The components the kit already has are not swapped for the official catalog's: they are already shadcn underneath and tuned to the scale. Third-party catalogs serve only as a visual reference: they are neither copied nor installed. The critic judges the component before it reaches a screen.
- **Why.** shadcn has already solved accessibility and behavior; what belongs to the system is the shape. A component from a third-party catalog brings another brand, another font and landing-page patterns.
- **Check.** Architecture review · `critique:consistency`.

### PECA-03 · The chart draws the shape the data has
- **Rule.** A chart goes in only when it answers a question the written number doesn't (comparing many parts of a whole, seeing a trend) and when the data has the shape the drawing asserts. Overlapping counts don't become a pie or a stacked bar: the parts don't add up to the whole. A trend is only drawn from recorded history; the series isn't rebuilt backwards from today's state. A number against a ceiling is the `Medidor`. The kit's chart is `BarrasDeMedida` (horizontal bars of parts that add up, or a ranking); a new chart goes in through the registry (PECA-02), judged by this rule.
- **Why.** A pie of overlapping parts goes over 100% or hides the overlap, and a rebuilt curve invents the past. Both drawings look like data and aren't.
- **Check.** Architecture review · `critique:adherence`.

---

<a id="weight"></a>
## 6. Weight and hierarchy

### PESO-01 · One primary per screen, and per block
- **Rule.** One primary per screen and one per block. The action that closes the work of another region (the conversation) has its primary **inside** that region, not on the bar.
- **Why.** Two primaries split the eye and neither wins.
- **Check.** `critique:primary action`.

### PESO-02 · Weight grows with severity
- **Rule.** Filled completes; `secondary`/`outline` accompanies; `ghost` doesn't save; destructive is an outline (DESIGN, MARCA-05). The destructive doesn't sit next to the primary on the same row: it goes to the menu of the object it talks about and asks for confirmation, **unless the object itself undoes it** — a closed item that reopens, or a visible undo on the same screen. The gesture that only **opens** the destructive confirmation may be `ghost`; what saves is the confirmation's button.
- **Why.** A destructive next to the primary competes for the eye and the click. Confirming what one click undoes only teaches the person to click *yes* without reading: the confirmation is kept for what can't be undone.
- **Check.** `guard:o-irreversivel-pede-confirmacao` · `critique:primary action` · `critique:action clarity` (a destructive without confirmation has its way back on the same screen).

### PESO-03 · A refused gesture isn't drawn; a blocked one in view is a row with a reason
- **Rule.** A gesture the server **refuses because of the object's state** isn't drawn — not greyed out, not as a row with the reason: only what the function that decides the gesture allows appears. Outside that, a blocked gesture that stays in view is a **row with the reason** (`ComMotivo`), never a large disabled button.
- **Why.** Eight gestures with seven refused were seven dead controls pushing down what works; the list of reasons that came in their place was rejected by the product owner ("only show the buttons for what can be done"). The source documents said the opposite for weeks and led a review into error.
- **Check.** `critique:action clarity`.

### PESO-04 · Width is weight
- **Rule.** A column that isn't the screen's task takes no more than **25%** of the width at 1280px.
- **Why.** Width tells the eye what matters before any reading.
- **Check.** `critique:hierarchy`.

### PESO-05 · A gesture that doesn't save doesn't compete with one that does
- **Rule.** On a **review** surface, the image opens whole — no height cap, no pan, no zoom — and what scrolls is the page (inside the shell, the archetype region — LAY-01). Dragging stays only in **editing**, where it saves a value. Where the screen stacks other subjects, the review may live in a window (`DialogLongo`) opened from the thumbnail.
- **Why.** With both gestures on the same pixel, the one pushed out to another surface is the one that saves; and a height cap left ~91% of an image reachable only by dragging.
- **Check.** `critique:action clarity` · a per-project guard when there is a review component.

---

<a id="states"></a>
## 7. The states every region declares

### EST-01 · Seven states per region
- **Rule.** The architecture review says what **each region** shows in each of: **loading · empty · running · error · refusal · success · no permission**.
- **Why.** The state that isn't designed is the one that shows up in production as a blank screen or an endless spinner.
- **Check.** Architecture review (states section) · `critique:adherence` · `guard:a-espera-nao-e-texto-solto` (an image placeholder has a box, not loose text) · `guard:imagem-em-todo-lugar` (an image in screen code is the kit's `Imagem`, which pulses while loading and declares the failure; a raw `<img>` has neither state).

### EST-02 · Empty states the cause
- **Rule.** An empty cell or region says **why**: *não se aplica* (not applicable), *não informado* (not provided), *não carregou* (didn't load) are three things with different owners. An empty set never becomes a ✓.
- **Why.** A ✓ over nothing asserts a check that never happened.
- **Check.** `critique:adherence`.

### EST-03 · An async action has a visible state
- **Rule.** Every button that triggers work shows: (1) that it fired — it becomes "running", no double click; (2) on **what** — the items marked in the list itself; (3) the outcome, **always**, including "nothing changed" and the real failure; (4) the run survives F5 (state on the server, not in a module variable), and a run whose process died becomes an outcome, not an endless wait.
- **Why.** Silence after the click reads as "it didn't work", and the person clicks again.
- **Check.** `critique:adherence` · `guard:quem-dispara-observa` (per project: whoever calls a `dispara` function also calls an `observa` one; with no lists it examines nothing).

### EST-04 · All the counters, and zero is a number
- **Rule.** A row of counters shows **all** of the source's counters, including the zeroed ones. Zero is always the number `0`: when it tells nothing, it goes out in `neutro` and the **label** changes to the phrase that says what zero means. What wasn't counted is `‒` (the figure dash, the width of a digit), also in `neutro`. The tone belongs to the number that asks for action. **The exception is the tab number:** a counter that lives in a tab's label (or in the door that opens a drawer) disappears at zero and on the open tab; the row of counters keeps all of them.
- **Why.** Showing only the non-zero ones makes the row lie by omission. A tab is different: the number there only invites the person to open it; a `0` next to each empty tab is repeated noise, and the open tab's number repeats the count the content already shows right below.
- **Check.** `critique:adherence`.

### EST-05 · No single percentage for numbers with different owners
- **Rule.** Numbers that belong to different people or causes aren't summed up into a single percentage; each appears with its owner.
- **Why.** A single percentage hides whose turn the next action is.
- **Check.** `critique:hierarchy`.

### EST-06 · A view that leaves items out says how many
- **Rule.** When the chosen view can't draw part of the set that the filters and the segment show (the calendar, the items without a date; the map, those without an address), the screen says **how many were left out** in a line of the `Faixa` (subject `escopo`, `neutro`, MSG-01), with the exit to the view that shows them all **without undoing the segment or the filters** (MSG-06). With zero left out, the line doesn't exist. Pagination, which already says it's a part, doesn't count.
- **Why.** A view that silently omits lies like the counter that disappears at zero (EST-04): the top says 7, the calendar shows 4, and the person concludes the other 3 don't exist. In the view that shows them all, the empty state of the undated ones states the cause (EST-02).
- **Check.** `critique:adherence`.

---

<a id="motion"></a>
## 8. What moves

### MOVA-01 · What enters moves, and where
- **Rule.** A side column slides with `duration-painel`; popover and menu open with `duration-menu-abre ease-abre`; a fold with `duration-dobra-abre`; a dialog with `duration-modal-abre`. A state change only swaps the color. The canvas doesn't animate when switching items: it scrolls to it. All with the reduced-motion escape (DESIGN, MOV-02).
- **Why.** Each region has a single motion, and the person learns what each motion means.
- **Check.** `guard:o-movimento-tem-escape` · `critique:noise`.

---

## Rule index

| Code | Rule | Check |
|---|---|---|
| PRIN-01 | One screen, one task | critique |
| PRIN-02 | The canvas is sacred | critique |
| PRIN-03 | Advanced doesn't mean absent | critique |
| PRIN-04 | Data without an action is noise | critique, review |
| PRIN-05 | Component before layout | guard, critique |
| PRIN-06 | A token or it doesn't exist | guard |
| CASCO-01 | Shell regions | registry, guard, critique |
| CASCO-02 | A single menu, the kit's | guard |
| CASCO-03 | A detail screen has a breadcrumb | guard |
| CASCO-04 | State on the title, values below | registry, critique |
| CASCO-05 | The app-family bar comes from the registry | registry, critique |
| CASCO-06 | The account and *Sair* in a single place | registry, critique |
| ARQ-01 | Five archetypes | review, audit, critique |
| ARQ-02 | Analysis is a List with meters | critique |
| ARQ-03 | The Editor, region by region | registry, critique |
| ARQ-04 | A row that can be reordered | critique |
| ARQ-05 | Counted segments at the top of the List | registry, critique |
| ARQ-06 | The page bar at the window foot, only with an action | critique |
| MSG-01 | The message matrix | critique |
| MSG-02 | At most one band | critique |
| MSG-03 | The technical part doesn't reach users | critique |
| MSG-04 | Error in the block that triggered it | guard |
| MSG-05 | Interface text doesn't cite documents | guard |
| MSG-06 | The message brings the exit | critique |
| MSG-07 | The button says what happens | critique, skill |
| MSG-08 | The confirmation asks the action | critique, skill |
| MSG-09 | The error says what to do now | critique, skill |
| MSG-10 | *Tirar* the unsaved, *Remover* what confirms | guard, critique, skill |
| PECA-01 | The component for each function | critique, guard |
| PECA-02 | Where a new component starts from | review, critique |
| PECA-03 | The chart has the shape of the data | review, critique |
| PESO-01 | One primary | critique |
| PESO-02 | Weight grows with severity | guard, critique |
| PESO-03 | Refused doesn't appear; blocked is a row | critique |
| PESO-04 | Width is weight | critique |
| PESO-05 | A gesture that doesn't save doesn't compete | critique |
| EST-01 | Seven states per region | review, critique, guard |
| EST-02 | Empty states the cause | critique |
| EST-03 | Visible async action | critique, guard |
| EST-04 | All the counters, zero is a number (not the tab) | critique |
| EST-05 | No single percentage | critique |
| EST-06 | The view says how many it left out | critique |
| MOVA-01 | What enters moves | guard, critique |
