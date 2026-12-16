# prompt-bar

The bar above the Claude Code prompt (desktop app and terminal). It shows:

- **Cache**: how much is left of the 1 h cache since the main conversation's last response (`⧗ 42:10`), amber at 20 min and a red tag at 10.
- **Theme**: an icon-only button that switches between light and dark, writing `~/.claude/ichikawa/theme.json`.
- **App sky**: a button that turns the app's sky theme off and on, writing `~/.claude/ichikawa/app-theme.json`. The label shows the action: `◐ Turn sky off` while it is on, `◑ Turn sky on` while it is off.
- **Effects**: the button `✺ Effects: some`, `full` or `minimal` cycles the level some → full → minimal → some, writing `~/.claude/ichikawa/effects.json`.
- **Away**: a button that turns away mode on and off, writing `~/.claude/ichikawa/away.json` (`$ICHIKAWA_HOME` changes the folder). When turned off, it keeps the period (`since` = when it was turned on, `until` = when it was turned off); the orchestrator builds the summary on your return from it. An old file without `until` doesn't become a period.
- **Other plugins' buttons and watchers**: it reads the `bar.json` at the root of every plugin installed and enabled in this project, shows the buttons in order and runs the `watchers` (below).
- **Sessions for the kit**: every 60 s it writes `~/.claude/ichikawa/app-sessions.json` with the app's session list (`list_sessions`, which only the app can see) and the session itself. If another session wrote less than 50 s ago, it doesn't read again. `orquestracao` reads it to know whether the session that asked a question is still open. It is mod interface: nothing enters the model's context.
- **Requests**: every 5 s it checks `~/.claude/ichikawa/requests/` and carries out what the kit asked (`reply` to a session, `open-session`). An answer given in Inari is written to the question file and delivered by the watcher `orquestracao` declares: it becomes a request here. The target session delivers the answer in its own conversation, with no sender; another session only steps in as a backup after 20 to 40 s, and the text says it came from the question page and that the sender shouldn't be replied to.

It only reads files, runs the declared counters and watchers and reads `list_sessions` at most once a minute across all open sessions.

## Upgrading from `barra`

The plugin was called `barra`. Uninstall `barra@ichikawa-plugins` and install `prompt-bar@ichikawa-plugins`. Until `orquestracao` moves to the English names, the bar still reads the old ones as a fallback: `barra.json` (with `botoes`, `vigias`, `rotulo`, `comando`…) when a plugin has no `bar.json`, the old state files (`ausente.json`, `tema.json`, `tema-do-app.json`, `efeitos.json`, `sessoes-procuradas.json`) when the new one is missing, the `pedidos/` folder next to `requests/`, and `BARRA_SEM_ANIMACAO`. It always writes the new names.

## Theme (dark and light, by the button)

- **Only the button decides**: the icon shows where you are going (`☀` leads to light, `☾` to dark). The click switches at once and writes `theme.json`; a choice made on a page arrives on the 2 s read. With no choice (or an unreadable file), dark. Neither the time of day nor away mode changes the theme.
- **Dark (night)**: background `#030014`, twinkling stars and the crescent moon on the right, in place of the sun (the kit's night palette).
- **Light (day)**: the sky of the kit's day palette (ICH-F21: `#74b6ef` → `#d6ebfb`, text `#0b1f3a`), the sun with glow and rays on the right and still clouds in the background.
- **App theme** (Claude desktop and mobile): the sky behind the conversation (at night the Milky Way, galaxies, twinkling stars, shooting stars in random places and rhythm and the planet; by day the blue sky, small clouds and the sun), with the app palette pulled toward each sky (by day, the app's accent becomes baby blue, with navy text). It follows the theme button and ships **on**. The **◐ Turn sky off / ◑ Turn sky on** button turns it off and on (`app-theme.json`); the bar rereads it every 2 s. How much the sky moves comes from the **✺ Effects** button (`effects.json`): **minimal** (still), **some** (the default: only the stars twinkling in steps and the clouds in small steps) or **full** (shooting stars, halo and sparks; measured on 2026-11-18, about half a CPU core extra). If the app doesn't force the palette mode, the panels follow the system's light/dark and only the background follows the button.
- **Icons**: every button opens with a glyph (theme `☀`/`☾`, app sky `◐`/`◑`, effects `✺`, `↩ I'm back`, `◌ Go away`); another plugin picks its own through the `icon` field of `bar.json`, and without it gets `✦`.
- **Desktop**: the bar background is the flat sky color. The cache clock sits on the left, the buttons against the right and, between them, the SVG scene (26 px, the height of a button) with the sun or moon at the right end next to the buttons; a window too narrow gets no scene. The app doesn't paint SVG inside a layered box (`position="absolute"`, measured in ICH-F22) nor SVG with an empty `alt`, so the scene goes in the flow and always with alternative text. Day clouds are still; only the stars twinkle. The animation is the SVG's CSS and stops with the system's "Reduce motion".
- **Terminal**: the line of stars (`· ✦ ⋆`, twinkling on the 1 s clock) or clouds (`☁`, with `☀` at the end) behind the buttons, and labels in the theme color.
- **Cache clock**: in the theme color; at 20 min it turns amber, at 10 it becomes a red tag (no frame, so the bar doesn't change height).
- **Less movement**: **minimal** on the Effects button, `PROMPT_BAR_NO_ANIMATION=1` in the environment or macOS "Reduce motion" (read when the session opens) keep the sky still.
- Desktop buttons are native to the app and paint themselves; the mod doesn't change their color or size.

## The `bar.json` contract (summary)

1. It lives at the plugin root, next to `.claude-plugin/`: `{ "buttons": [ … ], "watchers": [ … ] }`. Both lists are optional, but the file needs at least one.
2. Each button: `id`, `label`, `command` (argv, no shell), `order` (lower goes left); `icon` (one glyph), `hint` (tooltip), `counter` and `url` are optional.
3. `${CLAUDE_PLUGIN_ROOT}` in any argument becomes the folder of the owning plugin.
4. A click runs `command` detached; the bar doesn't wait. With `url` (local pages only), it waits for `command` and opens the page in the app's browser; in the terminal, in the system browser.
5. `counter` prints an integer, shown as a badge, run at most every 30 s with a 3 s deadline.
6. Each watcher: `{ "id", "command" }`, run every 30 s with a 20 s deadline (it runs in the background and nothing waits on it; under heavy load the round took over 4 s), output ignored. A failure reaches the bar's log only after 3 rounds in a row (~90 s), once per text; a single overrun while the app starts up stays quiet. For periodic work with no button (`orquestracao` declares one that delivers the answers given in Inari).

The full contract is in [`docs/contratos.md`](../../docs/contratos.md).

## Install

```sh
claude plugin marketplace add ichikawacraice/ichikawa-plugins
claude plugin install prompt-bar@ichikawa-plugins
```

## Tests

```sh
claude plugin test plugins/prompt-bar
```
