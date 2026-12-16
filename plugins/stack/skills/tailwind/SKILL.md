---
name: tailwind
description: Tailwind CSS v4 with design tokens and shadcn/ui — configuration in CSS (@theme, @theme inline), dark mode, variants with CVA, cn(), migration from v3 to v4 and pitfalls (dynamic classes, renamed utilities). Use when setting up or reviewing a design system, theme and dark mode, a shadcn component, when migrating from v3, or when a Tailwind class "doesn't take".
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Tailwind v4 + shadcn/ui

Adapted from wshobson/agents, `tailwind-design-system` (MIT, © 2024 Seth Hobson), via affaan-m/ECC (MIT). Utility renames and behavior changes from v3 to v4: `references/migration-v3-v4.md`.

## How v4 works

- **Configuration is CSS.** There is no `tailwind.config.ts` (it only exists as legacy via `@config`). There is no `@tailwind base/components/utilities`: `@import "tailwindcss";`.
- Installation: Vite with `@tailwindcss/vite`; Next/PostCSS with `@tailwindcss/postcss`. No `autoprefixer` or `postcss-import`. It detects files on its own (respects `.gitignore`); a folder outside the project: `@source "../ui-package";`.
- Target browsers: Safari 16.4+, Chrome 111+, Firefox 128+. Need older ones? Stay on v3.
- Native container queries (`@container`, `@sm:`, `@max-md:`), `size-10` (= `w-10 h-10`), `bg-linear-to-r`, arbitrary variable value with parentheses: `bg-(--brand)`.

## Tokens: three layers

```
brand value (oklch)  ->  semantic token (--primary)  ->  utility (bg-primary)
```

Name by **function** (`bg-primary`, `text-muted-foreground`, `border-border`), never by color (`bg-blue-500`) in components. Switching themes becomes switching variables.

## Base CSS in the shadcn pattern (v4)

```css
/* app/globals.css */
@import "tailwindcss";
@import "tw-animate-css";            /* replaces the tailwindcss-animate plugin */

@custom-variant dark (&:is(.dark *)); /* dark mode via the .dark class on <html> */

:root {                               /* real values, outside @theme */
  --background: oklch(100% 0 0);
  --foreground: oklch(14.5% 0.025 264);
  --primary: oklch(14.5% 0.025 264);
  --primary-foreground: oklch(98% 0.01 264);
  --muted: oklch(96% 0.01 264);
  --muted-foreground: oklch(46% 0.02 264);
  --destructive: oklch(53% 0.22 27);
  --border: oklch(91% 0.01 264);
  --ring: oklch(14.5% 0.025 264);
  --radius: 0.5rem;
}
.dark {
  --background: oklch(14.5% 0.025 264);
  --foreground: oklch(98% 0.01 264);
  --primary: oklch(98% 0.01 264);
  --primary-foreground: oklch(14.5% 0.025 264);
  --muted: oklch(22% 0.02 264);
  --muted-foreground: oklch(65% 0.02 264);
  --border: oklch(22% 0.02 264);
  --ring: oklch(83% 0.02 264);
}

@theme inline {                       /* exposes the variables as utilities */
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-ring: var(--ring);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --font-sans: var(--font-inter), system-ui, sans-serif; /* next/font variable */
}

@layer base {
  * { @apply border-border outline-ring/50; }
  body { @apply bg-background text-foreground antialiased; }
}
```

**`@theme` × `@theme inline` × `@theme static`:**
- `@theme { --color-x: … }` creates the token **and** the utility; it only emits the CSS variable if it is used.
- `@theme inline` when the value references **another variable** (`var(--background)`): the utility gets the `var()` directly, and dark mode works because the variable underneath changes. Without `inline`, the value resolves early and dark mode "doesn't take".
- `@theme static` always emits every variable (the ones read by JS or a third-party library).
- Clearing the default palette: `--color-*: initial;` before defining your own.

**Color:** OKLCH gives a perceptually uniform scale. Minimum WCAG AA contrast: 4.5:1 for normal text, 3:1 for large text and interface components; check both themes.

**Animation:** keyframes inside `@theme` with `--animate-name: name 0.2s ease-out;`. Element enter/exit: `@starting-style` + `transition-behavior: allow-discrete`, or `tw-animate-css` (`animate-in fade-in`). Respect `motion-safe:`/`motion-reduce:` (the `animation` skill).

## Dark mode

- By class (above): an inline script before hydration puts `.dark` on `<html>` to avoid a flash; `next-themes` does this, and `suppressHydrationWarning` goes on `<html>`.
- System only: don't declare `@custom-variant`; the default `dark:` uses `prefers-color-scheme`.
- `color-scheme: light dark` for native controls (scrollbar, input).

## Components: CVA + `cn`

```ts
// lib/utils.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
```

```tsx
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline: "border border-border bg-background hover:bg-muted",
        ghost: "hover:bg-muted",
        destructive: "bg-destructive text-white hover:bg-destructive/90",
      },
      size: { default: "h-10 px-4", sm: "h-9 px-3", lg: "h-11 px-8", icon: "size-10" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

// React 19: ref is a prop, no forwardRef
function Button({ className, variant, size, asChild = false, ...props }:
  React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
```

- shadcn: `npx shadcn@latest add button`; the code goes into **your** repository and is yours. `components.json` with an empty `tailwind.config` in v4. Edit the component; don't wrap it in ten layers.
- Mental order of a component: base → variants → sizes → states (`hover`, `focus-visible`, `disabled`, `aria-invalid`, `data-[state=…]`) → the caller's `className` last (`twMerge` resolves conflicts).
- Always a visible focus (`focus-visible:ring-2`); touch target ≥ 24×24 px (WCAG 2.2), better 44.
- State through the attribute, not a class: `data-[state=open]:…`, `aria-expanded:…`, `group-data-[…]`, `peer-…`.

## Pitfalls

- **A class built from a string doesn't exist in the final CSS.** `` `bg-${color}-500` `` and `` `text-${size}` `` aren't detected. Write the whole class in a map (`{ red: "bg-red-500", blue: "bg-blue-500" }`) or use a CVA variant. A truly dynamic value: a CSS variable through the `style` attribute (`--w`) read with `w-(--w)`.
- **Arbitrary values scattered around** (`w-[437px]`, `text-[#3b82f6]`) are a sign of a missing token: create it in `@theme`.
- `@apply` in a CSS Module, Vue or Svelte `<style>` needs `@reference "../app.css";` at the top.
- `hover:` only applies on devices that have hover (v4): on touch it doesn't fire; don't depend on hover to reveal an action.
- The order of stacked variants is now left to right (`*:first:pt-0`). The important `!` goes at the end (`bg-red-500!`).
- Unstyled in production: a file outside automatic detection (`@source`), or the CSS imported wrong in the layout.
- A component library used by another app: expose the variables, not the values, and document the `@source` for it.

## Migrating from v3 to v4

`npx @tailwindcss/upgrade` handles most of it. Then check by hand: the list of renamed utilities and changed behavior in `references/migration-v3-v4.md` (the default border color became `currentColor`; `ring` became 1px; `outline-none` became `outline-hidden`).

Source: adapted from wshobson/agents (MIT, © 2024 Seth Hobson) and affaan-m/ECC (MIT)
