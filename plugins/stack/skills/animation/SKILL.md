---
name: animation
description: Interface animation in React and Next with motion (motion/react) and CSS — tokens and springs, prefers-reduced-motion, enter and exit with AnimatePresence, staggered lists, page transitions, scroll, layout, SSR without a flash. Use when animating a button, modal, toast, list, tab, page or scroll, when handling reduced motion, or when an animation causes a flash on hydration, breaks the LCP or gets heavy.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Animation

Text adapted from affaan-m/ECC (MIT), from the `motion-foundations` and `motion-patterns` skills, with corrections.

## Before animating

Motion has to do at least one thing: guide attention, communicate state, or preserve spatial continuity. Otherwise, cut it. A fast response is worth more than smoothness: an animation that delays the click is worse than none.

**Tool order (the simplest one that works):**
1. **CSS** (`transition`, `@keyframes`, `@starting-style`, `transition-behavior: allow-discrete`) for hover, focus, simple open/close. Zero JS.
2. **`motion`** (React) for what needs an exit (`exit`), spring physics, layout, gestures, scroll tied to a value.
3. GSAP/others only if the project already uses them.

## Package and import

- The package is `motion`; import from **`motion/react`**. `framer-motion` is the old name of the same library: don't mix the two in the tree.
- A component with `motion.*` is a Client Component (`"use client"`). To use `motion` inside a Server Component without marking the file, import from `motion/react-client`: `import * as motion from "motion/react-client"`.
- Bundle: `LazyMotion` with `domAnimation` and the `m` component instead of `motion` cuts the initial weight; load the features asynchronously.

## Reduced motion (mandatory)

`prefers-reduced-motion: reduce` turns off spatial motion; opacity and color can stay, short (≤ 0.2 s).

```tsx
// once, at the root: motion turns off transform/layout for whoever asked for less motion
import { MotionConfig } from "motion/react";
<MotionConfig reducedMotion="user">{children}</MotionConfig>
```

- Outside `motion`, use `useReducedMotion()` to swap `y: 16` for `y: 0`, or CSS:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
```
- Tailwind: `motion-safe:animate-…` (animates only if allowed) and `motion-reduce:transition-none`.
- An animation the user doesn't control, longer than 5 s, needs a pause button (WCAG 2.2.2). Nothing flashes more than 3 times per second.

## Only transform and opacity

`transform` (`x`, `y`, `scale`, `rotate`) and `opacity` run on the compositor, without recalculating layout. `width`, `height`, `top`, `left`, `margin`, `padding` force layout on every frame: avoid them in lists and full screen.
- Accordion: `grid-template-rows: 0fr → 1fr` in CSS, or `motion`'s `height: "auto"` on a small, isolated element. Progress bar: `scaleX` with `transform-origin: left`.
- `motion`'s `layout` animates via transform and suits small, isolated changes. Don't use it on a large subtree; text inside a growing container gets `layout="position"` so it doesn't reflow while animating.
- `will-change` only on what is going to animate, and remove it afterwards. SVG: animate the wrapping `div`.

## Tokens (one file, nobody types a loose number)

```ts
// lib/motion-tokens.ts
export const duration = { instant: 0.08, fast: 0.18, normal: 0.35, slow: 0.6 } as const;
export const easing = { smooth: [0.22, 1, 0.36, 1], crisp: [0.4, 0, 0.2, 1] } as const;
export const distance = { sm: 8, md: 16, lg: 24 } as const;
export const springs = {
  snappy:  { type: "spring", stiffness: 300, damping: 30 }, // common UI: button, chip, menu item
  gentle:  { type: "spring", stiffness: 120, damping: 14 }, // card, panel settling
  bouncy:  { type: "spring", stiffness: 400, damping: 10 }, // empty state, onboarding
  instant: { type: "spring", stiffness: 600, damping: 35 }, // tooltip, popover
} as const;
```

Choosing: `instant` for tooltips and focus; `fast` for button feedback; `normal` for modals and cards; `slow` only for a hero entrance. Interaction animation: 150–300 ms.

## SSR and hydration (the important correction)

- `motion` renders `initial` into the server HTML. With `initial={{ opacity: 0 }}` the content arrives **invisible** in the HTML: without JS it doesn't show, the bot reads little, and if it is the largest element on screen the **LCP only counts after hydration**. Don't animate from `opacity: 0` the LCP element, the title or the PDP price.
- For a component already on screen at load, `initial={false}` skips the entrance animation and uses the `animate` value directly.
- A hydration warning comes from `initial`/styles that depend on `window`, `Math.random()` or `matchMedia` read in render. Read `window` only in an effect or with `useReducedMotion`/`useInView`, never at module scope.
- Entrance on scroll: `whileInView` with `viewport={{ once: true, margin: "-80px" }}`; repeating it when leaving the screen is distracting.

## Patterns

**Enter and exit.** Three things always together: `AnimatePresence` around the conditional, a `key` on the direct child, `exit` on the child. Miss one and the exit doesn't run.

```tsx
<AnimatePresence>
  {open && (
    <motion.div key="panel" initial={{ opacity: 0, y: distance.sm }} animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: distance.sm }} transition={springs.gentle} />
  )}
</AnimatePresence>
```
`mode="wait"` to swap content one at a time; `"sync"` (the default) when overlapping doesn't bother (toasts); `"popLayout"` for an item removed from a list that reflows.

**Staggered list.** `variants` on the `ul` with `transition: { staggerChildren: 0.08 }` (between 0.05 and 0.1 s) and `hidden`/`visible` on the `li`s. Above ~20 items, don't stagger the whole list.

**Button.** `whileTap={{ scale: 0.95 }}` with `springs.snappy`; the visible focus still comes from CSS.

**Modal.** The motion is the easy part. Trapped focus, `Escape`, scroll lock, `role="dialog"` and `aria-modal` come from the Radix/shadcn `Dialog`: use `forceMount` + `AnimatePresence`, or a CSS animation via `data-[state=open]`. Don't build a focus trap by hand.

**Toast.** `layout` on each toast, `AnimatePresence`, exit toward the side it came from. What announces it is `aria-live`/`role="status"`, not the animation.

**Shared element.** `layoutId="same-id"` in both contexts (thumbnail → large image). One `layoutId` per visible element.

**Scroll tied to a value.** `useScroll()` + `useTransform()`; a progress bar with `style={{ scaleX: scrollYProgress }}`. In CSS, `animation-timeline: scroll()`/`view()` where the browser supports it (check support first).

**Page transition in the App Router.** `AnimatePresence mode="wait"` with `key={pathname}` is fragile: Next swaps the tree before the exit runs. Prefer an **entrance-only** transition (no `exit`), or the View Transitions API (`viewTransition` in `next.config`, React's `<ViewTransition>`), and test with real navigation and the back button. Never block navigation waiting for an animation.

## Performance

Test on a mid-range phone, not just your Mac. An animation with `repeat: Infinity` off screen drains battery: pause it with `useInView`. A large animation library comes in through a dynamic `import()` if it's only used below the fold. Measuring: Chrome's Performance tab (dropped frames) and INP after animating.

## Anti-patterns

`framer-motion` and `motion/react` together; duration and spring typed into each component; `exit` without `AnimatePresence`; `AnimatePresence` without a `key`; animating `width`/`height`/`top` in a list; forgetting `prefers-reduced-motion`; `initial={{ opacity: 0 }}` on the LCP; hiding important content behind an entrance animation; reading `window` at module scope; `layout` on a large tree; a decorative effect with no function.

Source: adapted from affaan-m/ECC (MIT)
