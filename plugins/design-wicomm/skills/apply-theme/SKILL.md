---
name: apply-theme
description: Connects a React project to the Wicomm design system theme — copies the theme (brand colors, the Archivo font, name, logo, the @wicomm registry prefix) to design/theme/, where the plugin's measures read it, and checks that components.json, the CSS and the layout use the theme's registry, tokens and font. Use at the end of new-project or when bringing a Wicomm project into the system ("apply the Wicomm theme", "connect the theme", invoked by asking, not as a slash command). It doesn't change color or font: the theme is given, and changing it means changing the theme in the atelier repository (`ichikawacraice/wicomm-atelie`, `temas/wicomm/`) and the copy in this plugin's `theme/`.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Apply the Wicomm theme to a project

The theme is given: the brand, the font, the name and the registry prefix. Applying it means pointing the project at it. Nothing here generates a token or changes a color.

## 1. Copy the theme

```bash
mkdir -p design/theme && cp "${CLAUDE_PLUGIN_ROOT}/theme/theme.json" "${CLAUDE_PLUGIN_ROOT}/theme/theme.tokens.json" design/theme/
```

This is the copy the plugin's `measure-contrast` reads (`--theme design/theme`): the brand and the accepted ratio over it (MARCA-01). Projects set up before this version may have it in `design/tema/`; the measures read either folder, so leave it where it is. If the project already has `design/theme/` (or `design/tema/`) with a different `id`, stop and take it to the person: a project has a single theme.

## 2. Check what the project uses (read only; what's missing becomes a step for the person)

- **Registry:** `components.json` declares the theme's prefix (`registro.prefixo` in `theme.json`, currently `@wicomm`) in `registries`, with the URL of the system registry.
- **Tokens:** the stylesheet imports `@wicomm/tokens/tailwind-v4.css` (the CSS already ships with the Wicomm theme).
- **Font:** the root layout loads the theme's family (`fonte.familia`, Archivo) with the width axis and declares the theme's variable (`fonte.variavel`, `--font-archivo`) on `<html>` (in Next, `next/font` with `variable: "--font-archivo"`). Without it the text falls back to the system font and `t-rotulo` doesn't narrow.
- **Project file:** write `"tema": "wicomm"` to `design/design-system.json` (or to `design/wicomm.json`, if that's what the project has).

## 3. Done

`design/theme/` the same as the plugin's, the project declaring the theme, and the three checks right or listed for the person with the file and line.
