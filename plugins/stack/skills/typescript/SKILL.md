---
name: typescript
description: Strict, idiomatic TypeScript — tsconfig, unknown instead of any, discriminated unions, schema validation at the edge, typed errors and Result, async (allSettled, bounded concurrency, cancellation), satisfies, branded types. Use when writing or reviewing .ts/.tsx, when turning on strict in a project, when typing an API response, or when handling errors and promises.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# TypeScript

Text adapted from affaan-m/ECC (MIT). The type is a proof, not red tape: if a type error resists a reasonable annotation, what is wrong is usually the design.

## Base tsconfig

```jsonc
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,   // arr[i] and record[k] may be undefined
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,       // explicit import type; fits bundlers and type stripping
    "isolatedModules": true,
    "moduleResolution": "bundler",      // Vite/Next; use "nodenext" in plain Node
    "noEmit": true                      // the bundler compiles; tsc only checks
  }
}
```

- `strict` is not optional. A project that doesn't compile under strict has a migration task, not a reason to turn it off. Migrate folder by folder (an extra `tsconfig`) if it's large.
- `noUncheckedIndexedAccess` is noisy at first; the cure is narrowing (`const [first] = items; if (!first) …`), not removing the flag.
- The Vite and Next builds do **not** type-check: run `tsc --noEmit` in CI and in the gate.
- Node 22.18+/24 runs `.ts` directly (strips types, doesn't compile). For that, `erasableSyntaxOnly: true` forbids `enum`, `namespace` and parameter properties.

## `any` is a bug, `unknown` is the door

```ts
// bad
function message(e: any) { return e.message; }
// good
function message(e: unknown): string {
  return e instanceof Error ? e.message : "Unexpected error";
}
```

- Outside data (request body, JSON, `process.env`, `localStorage`) comes in as `unknown` and is **validated**, not asserted with `as`.
- An `as` that silences the compiler without checking anything is where `undefined is not an object` is born. If you need one, the cast stays inside the module that validated.
- `!` (non-null) only after a guard that justifies it.
- `// @ts-expect-error` with a reason, never `@ts-ignore` (the `expect` warns you when the error goes away).

## Public API with explicit types, locals with inference

- Export functions with typed parameters and return; let TS infer local variables.
- `interface` for an object shape that gets extended; `type` for unions, tuples, mapped types. String literals instead of `enum`.
- Component props: a named `interface Props`; no `React.FC`.
- More than 2–3 parameters: an options object. Avoid a 100% optional options object (it swallows typos).

## Discriminated union as a state machine

```ts
type Order =
  | { kind: "draft"; id: string }
  | { kind: "sent"; id: string; sentAt: Date }
  | { kind: "paid"; id: string; paidAt: Date; cents: number };

function describe(o: Order): string {
  switch (o.kind) {
    case "draft": return "Saved, not sent";
    case "sent":  return `Sent at ${o.sentAt.toISOString()}`;
    case "paid":  return `Paid ${o.cents} cents`;
    default:      return assertNever(o); // a new member breaks compilation here
  }
}
function assertNever(x: never): never { throw new Error(`Unhandled case: ${JSON.stringify(x)}`); }
```

Instead of `{ loading: boolean; error?: string; data?: X }` (impossible states), use `{ status: "loading" } | { status: "error"; error: string } | { status: "ok"; data: X }`.

## Validate at the edge, trust inside

A schema (Zod, Valibot) is the runtime check **and** the type.

```ts
import { z } from "zod";

const Input = z.object({
  email: z.email(),                 // Zod 4: z.email(); z.string().email() is the old style
  age: z.number().int().min(0).max(150),
});
type Input = z.infer<typeof Input>;

const r = Input.safeParse(body);
if (!r.success) return { error: z.flattenError(r.error) }; // Zod 4; in 3 it was r.error.flatten()
const input: Input = r.data;
```

- Validate once, at the entry point (route, Server Action, queue consumer, file reader, `process.env` at startup). From there inward the type can be trusted.
- A third-party API response is outside input too.
- A type guard (`x is Config`) or `asserts` instead of a cast when there is no schema.

## `satisfies`, `as const`, readonly

```ts
const actionToStatus = { new: "open", reopen: "open", close: "closed" } as const satisfies Record<Action, Status>;
```

`satisfies` checks the shape without widening the type; the literal stays precise. A parameter the function doesn't change is `readonly T[]`. Update by copying (`{ ...u, name }`), not by mutating.

## IDs and units that must not mix

Two `string`s with different meanings (`CustomerId` and `OrderId`) or money in cents × reais: a brand created **only** in the module that validates.

```ts
declare const brand: unique symbol;
export type CustomerId = string & { [brand]: "CustomerId" };
export function customerId(v: string): CustomerId {
  if (!/^cus_[a-z0-9]+$/.test(v)) throw new TypeError(`Invalid CustomerId: ${v}`);
  return v as CustomerId;
}
```

Money: an integer in cents (or `numeric` in the database), never a floating-point `number` with decimals.

## Errors

- **Unexpected** (bug, network down): throw an `Error` (never `throw "text"`), with a cause: `new Error("failed to load order", { cause: e })`.
- **Expected** (validation, not found, conflict): return a `Result`; the type shows it can fail.

```ts
type Result<T, E = AppError> = { ok: true; value: T } | { ok: false; error: E };
```

- A short hierarchy of domain errors with `code` and `status`: `AppError` → `NotFoundError`, `ValidationError`, `UnauthorizedError`. `instanceof` works; on an old target, `Object.setPrototypeOf(this, new.target.prototype)`.
- Message to the user ≠ message to the developer: on the server log the whole context (no secrets), to the client return friendly text and a `code`.
- A `catch` always does something: handles, rethrows or logs. An empty `catch {}` is a finding. `JSON.parse` goes in a try/catch.
- **Next's `redirect()` and `notFound()` throw on purpose**: don't wrap them in a `try/catch` that swallows.

## Async

```ts
// independent, and one failure doesn't take down the others
const rs = await Promise.allSettled(ids.map(fetchOne));
// all or nothing
const [a, b] = await Promise.all([x(), y()]);
```

- `forEach(async …)` doesn't wait: use `for…of` or `Promise.all(map)`.
- A floating promise (no `await` nor `.catch`) becomes an unhandled rejection. Turn on `@typescript-eslint/no-floating-promises`.
- Hundreds of promises at once exhaust connections: limit concurrency (`p-limit`, or a pool of N workers).
- An external call takes an `AbortSignal` and a timeout: `fetch(url, { signal: AbortSignal.timeout(5000) })`. Cancellation the caller controls: `AbortController`.
- An `async` function always rejects; a plain function returning a promise can throw synchronously (two error shapes). Keep it `async`.

## Modules

- Small, named files; no barrel `index.ts` in application code (circular imports and a bigger bundle); `import type` for types.
- Dependencies point one way only (UI → domain → data), never the reverse.
- Before adding a dependency, see whether the platform already does it (`structuredClone`, `fetch`, `crypto.randomUUID`, `Intl`, `Array.prototype.toSorted`).

## Type tests

A public type that must not loosen without warning gets a test: `expectTypeOf<Result<User>>().toEqualTypeOf<…>()` (Vitest).

## Tools

`tsc --noEmit` (or `tsc -b` with project references), `typescript-eslint` with the `recommendedTypeChecked` set, Prettier. If typed lint is slow, it's a sign of project structure, not a reason to turn it off.

## Anti-patterns

`any` to save time; an `as` that lies; `enum` (reverse mapping, runtime artifact); a "god type" that models several shapes (split it into a union); a leftover `console.log` (use a logger); `==` instead of `===`; `var`; mutable module state (shared across requests on the server); `process.env.X` scattered around without validation at startup.

Source: adapted from affaan-m/ECC (MIT)
