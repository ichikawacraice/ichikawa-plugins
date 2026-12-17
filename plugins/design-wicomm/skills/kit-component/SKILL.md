---
name: kit-component
description: Finds and installs the right Wicomm kit component for a function on the screen — looks up the component-per-function table in ANATOMY, searches the @wicomm shadcn registry (through the shadcn MCP or the CLI), installs it with `npx shadcn add @wicomm/<component>` and records version and hash in design/design-system.json; when the component doesn't exist, it proposes the new component for the registry instead of building an arrangement on the screen. Use when you need a UI component in a Wicomm React app ("I need a button/dialog/table/toast", "which component do I use for…", "install the component", "a component is missing", "add it from the registry"). It doesn't design the screen (that's the `designer`).
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

The exception: registry component names, tokens, classes and guard names are shared with `@wicomm/*` and the registry, so they keep their Portuguese names.

> **The project file** is `design/design-system.json`; in a project that already has `design/wicomm.json` (the old name) and not the new one, it is `design/wicomm.json`. Below, `design/design-system.json` means that file: read and write to it, and never create the other name next to it (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` says which one counts).

# The kit component

Every region of the screen is built from kit components (PRIN-05); the right component for each function is in ANATOMY (PECA-01). This skill finds the component, installs it from the registry and records it — or, if it doesn't exist, proposes the new component **for the registry** (PECA-02), never a hand-built arrangement on the screen.

## 1. Which component

Read the table **the component for each function** (ANATOMY, PECA-01: the project's `design/ANATOMY.md`, or the older `design/ANATOMIA.md`, or `${CLAUDE_PLUGIN_ROOT}/base/ANATOMY.md`). Find the function asked for (confirm an irreversible action, help for a field, the state of a row, switching views…) and the component the base points to — and the one **not** to use.

## 2. Is it already in the project?

Look in the `kit` folder of `design/design-system.json` (and in `pecas`). Already installed: use it; if the file was edited in the project (`node "${CLAUDE_PLUGIN_ROOT}/scripts/status.mjs" <root>` shows "edited in project"), say so — the change should go back to the registry.

## 3. In the registry

The Wicomm registry is a shadcn registry of its own, declared in the project's `components.json` (`"registries": { "@wicomm": "<url>/r/v{versao}/{name}.json" }`; the version goes in the URL path, because the registry item has no version field).
- **With the shadcn MCP** (the plugin ships the `.mcp.json`): search and view the component through the MCP, in the registries of `components.json`.
- **Without the MCP:** `npx shadcn@<pinned version> search @wicomm -q <term>` and `npx shadcn@<pinned version> view @wicomm/<component>`.
- **Install:** `npx shadcn@<pinned version> add @wicomm/<component>`. Then record it in `design/design-system.json`, under `pecas`, as `{ "<component>": { "arquivo": "<installed path>", "versao": "<URL version>", "hash": "<sha256 of the file>" } }` (the hash: `shasum -a 256 <file>`). That record is what lets `/design-wicomm:status` and `/design-wicomm:update` see the drift.
- **Registry not declared in `components.json`, or not published yet:** say so and stop here. Don't copy a component from another project or from default shadcn "for now": that is exactly the drift the system exists to prevent.

## 4. The component doesn't exist

Propose the new component **for the registry**, in this format:

```markdown
## New component for the registry: <name in Portuguese, like the registry's>
- **Function:** the row that would go into the PECA-01 table
- **Why no component fits:** the closest component and what it lacks
- **Parts:** …   **Variants:** …   **States:** (ANATOMY's, EST-01)
- **Tokens:** (only from the DESIGN scale)
- **Where it first appears:** screen and region
```

The proposal goes to the system repository (`ichikawacraice/wicomm-atelie`), not to the project. Until it lands, the screen uses the closest kit component and the review records the gap.
