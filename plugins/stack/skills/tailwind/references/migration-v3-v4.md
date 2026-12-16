# Tailwind v3 → v4: what changes in classes and behavior

Run `npx @tailwindcss/upgrade` (Node 20+) on a branch, read the diff and go through this list. Adapted from wshobson/agents (MIT, © 2024 Seth Hobson) and affaan-m/ECC (MIT); check against the official upgrade guide for the installed version.

## Configuration
- [ ] `@tailwind base/components/utilities` → `@import "tailwindcss";`
- [ ] `tailwind.config.ts` → `@theme { … }` in CSS (colors in `--color-*`, fonts `--font-*`, radii `--radius-*`, breakpoints `--breakpoint-*`)
- [ ] `darkMode: "class"` → `@custom-variant dark (&:is(.dark *));`
- [ ] `tailwindcss-animate` plugin → `tw-animate-css` or keyframes in `@theme`
- [ ] your own JS plugin → `@utility name { … }` / `@plugin` / `@variant`
- [ ] PostCSS: the `@tailwindcss/postcss` package; Vite: `@tailwindcss/vite`; remove `autoprefixer` and `postcss-import`
- [ ] `content: [...]` goes away (automatic detection); extra folder with `@source`
- [ ] prefix: `@import "tailwindcss" prefix(tw);` and classes become `tw:flex`

## Renamed utilities
| v3 | v4 |
|---|---|
| `shadow-sm` | `shadow-xs` |
| `shadow` | `shadow-sm` |
| `drop-shadow-sm` / `drop-shadow` | `drop-shadow-xs` / `drop-shadow-sm` |
| `blur-sm` / `blur` | `blur-xs` / `blur-sm` |
| `rounded-sm` / `rounded` | `rounded-xs` / `rounded-sm` |
| `outline-none` | `outline-hidden` (`outline-none` now really removes the outline) |
| `ring` (3px) | `ring-3` (`ring` is now 1px) |
| `bg-opacity-50`, `text-opacity-*` | `bg-black/50`, `text-white/70` |
| `flex-shrink-0` / `flex-grow` | `shrink-0` / `grow` |
| `overflow-ellipsis` | `text-ellipsis` |
| `decoration-slice` / `decoration-clone` | `box-decoration-slice` / `box-decoration-clone` |
| `h-10 w-10` | `size-10` (optional) |
| `bg-gradient-to-r` | `bg-linear-to-r` (the old one still works) |
| `bg-[--brand]` | `bg-(--brand)` |
| `!flex` | `flex!` (the old one still works) |

## Behavior that changes without warning
- The default border and `divide-*` color is `currentColor` (it was `gray-200`): add `border-border`/`border-gray-200` where you relied on the default.
- `ring` without a number is 1px and `currentColor` (it was 3px blue).
- `hover:` only on devices with hover.
- `<button>` has `cursor: default` (it was `pointer`): put it back in `@layer base` if you want it.
- The placeholder uses the text color at 50%, not `gray-400`.
- Theme variables become real CSS variables: `var(--color-primary)` works anywhere, including in `style`.
- `@layer components/utilities` was replaced by `@utility` for classes that need variants (`hover:my-class`).
- Spacing values are computed from `--spacing` (`p-17` exists); a custom scale changes `--spacing`.
- `space-x-*`/`space-y-*` changed their selector; if the layout breaks, use `gap` with flex/grid.

## Cautions
- Test light and dark, and the page with and without JS.
- Support: Safari 16.4+, Chrome 111+, Firefox 128+.
- After the upgrade, look for `@apply` in files that don't import the main CSS (they need `@reference`).

Source: adapted from wshobson/agents (MIT, © 2024 Seth Hobson) and affaan-m/ECC (MIT)
