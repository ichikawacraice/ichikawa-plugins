---
name: react
description: React 19 and TypeScript patterns for writing and reviewing components — hooks, state, effects, forms with actions, server/client boundary, Suspense and errors, lists, accessibility. Use when creating or changing a React component, hook or form, when migrating from React 18, or when "useEffect" looks like the answer to everything.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# React 19

Text adapted from affaan-m/ECC (MIT) and, for the composition and performance parts, from vercel-labs/agent-skills (MIT, © Vercel). Details in `references/`: `composition.md` (components that scale), `performance.md` (waterfalls, bundle, re-renders). Component and screen tests: the `orquestracao:testes-de-tela` skill.

## What changed in React 19 (common mistakes coming from 18)

- **`ref` is a regular prop.** No `forwardRef`: `function Input({ ref, ...props }: Props & { ref?: React.Ref<HTMLInputElement> })`. `forwardRef` still works; don't write it in new code.
- **`<Ctx value={…}>`** instead of `<Ctx.Provider>`. **`use(Ctx)`** reads context and, unlike `useContext`, can sit inside an `if`. `use(promise)` reads a promise created **outside** render (from the server or a cache), with `<Suspense>`; a promise created in render is recreated every time.
- **Form with an action:** `<form action={fn}>` calls `fn(formData)`, resets the fields on success and needs no `preventDefault`. State and pending: `useActionState(fn, initialState)` returns `[state, action, pending]`; `useFormStatus()` (from `react-dom`) reads the pending state in a child of the form; `useOptimistic` shows the result before the server answers and rolls back on its own if it fails.
- **`useEffectEvent`** (19.2): read a fresh value inside an effect without putting it in the dependency list. **`<Activity mode="hidden">`** (19.2) hides without unmounting and keeps state (tabs, panels).
- **`<title>`, `<meta>`, `<link>` in a component** are hoisted to `<head>` by React; in Next use the `metadata` API.
- **Types:** `useRef<T>(null)` requires the argument and gives `RefObject<T | null>`; the global `JSX` namespace is gone (`React.JSX.Element`); `ref={el => (saved = el)}` is now an error (a ref callback can return a cleanup function, so write it with braces). `props` of `ReactElement` is `unknown`.
- **React Compiler 1.0** memoizes on its own. With it on (`babel-plugin-react-compiler`, or `reactCompiler: true` in Next), stop writing routine `useMemo`/`useCallback`/`memo`.
- Errors: `createRoot(el, { onCaughtError, onUncaughtError })` to report to a monitor; a hydration error now shows a diff.

## Rules that always apply

1. **Render is a pure function of props and state.** Compute derived values in render; don't store them in state or sync them with an effect.
2. **`useEffect` is for syncing with an external system** (subscription, browser API, third-party library). It is not for: deriving state, transforming data for display, resetting state when a prop changes (use `key` in the parent), notifying the parent (call the callback in the handler), fetching application data (use RSC, TanStack Query or SWR: effect + `fetch` gives you races, no cache, no retry).
3. **Every effect that subscribes cleans up.** Listener, interval, `fetch` with `AbortController`.
4. **Hooks at the top level**, never in a condition, a loop or after an early `return`. Turn on `react-hooks/rules-of-hooks` and `exhaustive-deps` as errors; an `eslint-disable` on dependencies needs a comment with the reason.
5. **An update that depends on the previous value uses the functional form:** `setN(n => n + 1)`.
6. **Never mutate state in place** (`list.push`, `obj.x = 1`). Make a copy: `[...list, item]`, `{ ...obj, x: 1 }`, `toSorted()`.
7. **Don't define a component inside a component**: on every render it becomes a different type and unmounts its children.
8. **Stable, unique `key`** (the database id), never the index in a list that changes. `key` also resets a component on purpose.
9. **`{n > 0 ? <X/> : null}`**, not `{n && <X/>}`: the `0` shows up on screen.

## Where state lives

```
Used by one component only?         -> useState in it
The parent and a few descendants?   -> lift it to the common ancestor
Far down the tree, rarely changes?  -> Context (theme, user, language)
Changes all the time and is shared  -> store (Zustand, Jotai)
Comes from the server?              -> RSC, TanStack Query or SWR (don't copy it into a store)
Can be shared by link?              -> URL (filter, sort, page, tab, search)
Large form?                         -> React Hook Form / TanStack Form
```

Almost no page needs a global store. A Context whose value changes all the time re-renders every consumer: split one context per concern.

## Server and Client Components

- The default is a **Server Component** (async, ships no JS of its own). Only add `"use client"` where there is state, an effect, an event handler or a browser API, and as deep in the tree as possible: the directive drags along everything the file imports.
- Server → Client only passes **serializable** props (no functions, classes; a `Date` becomes a string if you serialize by hand) or `children`. Pass the field the client needs, not the whole record: a user object with hash and token leaks into the payload.
- A Client Component doesn't import a Server Component; receive it through `children`/a prop.
- A module that can't go to the browser (database, key) imports `server-only` so the build breaks if someone pulls it into the client.
- **A Server Action (`"use server"`) is a public endpoint.** Validate the input with a schema, authenticate **inside** the action, check that the user may touch **that** record. The action function lives in its own file with `"use server"` at the top (or inline in a Server Component); it can't be defined in a `"use client"` file. Don't hand Supabase's `service_role` to the client.
- A variable with a public prefix (`NEXT_PUBLIC_*`, `VITE_*`) goes into the bundle: never a secret.

## Forms

```tsx
"use client";
import { useActionState } from "react";
import { updateProfile } from "./actions"; // file with "use server"

export function ProfileForm() {
  const [state, action, pending] = useActionState(updateProfile, { error: null });
  return (
    <form action={action}>
      <label htmlFor="name">Name</label>
      <input id="name" name="name" required />
      <button type="submit" disabled={pending}>Save</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
```

- A field needs `name` to make it into the `FormData`. A controlled input only when the value drives another part of the screen or validates on every keystroke.
- Always validate **on the server**; client validation is a convenience.

## Suspense and errors

- `<Suspense>` close to the data, not at the route root: the page paints what it already has. Reserve the space (skeleton or `min-height`) so the layout doesn't jump.
- An error boundary catches render errors, not handler or async code errors. Use `react-error-boundary`; in Next, `error.tsx` (which is a Client Component).

## Accessibility (what the reviewer finds most)

- Semantic HTML before `role`: `<button>` for an action, `<a href>` for navigation, `<nav>`, `<main>`. A `<div onClick>` doesn't get keyboard input.
- Every `input` has a `<label htmlFor>` or `aria-label`. `<img>` has `alt` (`alt=""` if decorative).
- Focus: when a modal opens, move focus inside and give it back on close; use the Radix/shadcn `Dialog` instead of building a focus trap by hand.
- Errors and state don't rely on color alone. `target="_blank"` gets `rel="noopener noreferrer"`.
- Run `axe` (`vitest-axe`/`jest-axe`) in tests of interactive components.

## Security in React

- `dangerouslySetInnerHTML` only with HTML sanitized **at the same spot** (DOMPurify with an allowlist). User Markdown: a library that sanitizes.
- A URL from the user in `href`/`src`: check the scheme (`http:`, `https:`, `mailto:`). React warns about `javascript:` but doesn't block it.
- Session token in an `httpOnly` cookie, not in `localStorage`.

## Before memoizing

Measure in the Profiler. `memo`/`useMemo`/`useCallback` without a measured gain is noise (and, with the Compiler, redundant). Worth it for: an expensive child that almost always gets the same props, a value whose identity goes into another hook's dependencies, a heavy computation. A list with more than ~50 non-trivial rows: virtualize it (`@tanstack/react-virtual`).

Source: adapted from affaan-m/ECC (MIT) and vercel-labs/agent-skills (MIT)
