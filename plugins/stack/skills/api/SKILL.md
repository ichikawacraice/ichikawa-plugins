---
name: api
description: Patterns for API routes in Next.js (route handlers) and Node — resource naming, HTTP method and status, validation with Zod, error envelope, pagination, filtering, N+1, transactions, cache, retry and rate limiting. Use when creating or reviewing an endpoint, route handler, server action that exposes data, service/repository layer, or when a list is slow, returns 200 with an error, repeats a query per item or leaves a write half done.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# API (Next.js / Node)

Quick reference for an API route. Database matters live in `stack:postgres`; security in `stack:security`.

## Resource, method, status

- A resource is a noun, plural, lowercase, `kebab-case`: `/api/orders`, `/api/orders/:id/items`. A non-CRUD action becomes a verb sub-resource: `POST /api/orders/:id/cancel`.
- Filter, sort and page go in the query: `?status=active&sort=-created_at&limit=20`.
- Don't version until you need to. Needed it: `/api/v2/…`, at most two live versions. A new field and a new optional query don't break; removing, renaming or changing a type does.

| Case | Status |
|---|---|
| Read, update with a body | 200 |
| Created (send `Location`) | 201 |
| Deleted, no body | 204 |
| Malformed JSON | 400 |
| Valid JSON but meaningless data (bad email, out of range) | 422 |
| Not logged in / invalid token | 401 |
| Logged in but not allowed | 403 |
| Doesn't exist | 404 |
| Duplicate, conflicting state | 409 |
| Limit exceeded (send `Retry-After`) | 429 |
| Our failure (never return details) | 500 |
| Upstream down / overloaded | 502 / 503 |

A frequent mistake: `200` with `{ success: false }`. Use the status; the client and the cache depend on it.

**Resource owner:** 404 instead of 403 when knowing the resource exists is already a leak (another customer's order).

## Envelope

Pick one and keep it across every route in the project. Suggestion:

```typescript
// success: { data, meta? }      error: { error: { code, message, details? } }
type ApiError = { error: { code: string; message: string; details?: { field: string; message: string }[] } };
```

`code` is stable and in English (`validation_error`, `not_found`); `message` follows the product's locale. Don't return an exception's `error.message`, SQL or a stack trace.

## Route handler: validate, authorize, respond

```typescript
import { z } from 'zod';
import { NextResponse } from 'next/server';

const Create = z.object({ email: z.string().email(), name: z.string().min(1).max(100) });

export async function POST(req: Request) {
  const user = await requireUser(req);                    // 401 if there is none
  const body = Create.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: { code: 'validation_error', message: 'Invalid data', details: body.error.issues.map(i => ({ field: i.path.join('.'), message: i.message })) } },
      { status: 422 },
    );
  }
  try {
    const created = await createCustomer(user, body.data);
    return NextResponse.json({ data: created }, { status: 201, headers: { Location: `/api/customers/${created.id}` } });
  } catch (e) {
    console.error('createCustomer failed', { userId: user.id, e });   // details only in the log
    return NextResponse.json({ error: { code: 'internal_error', message: 'Internal error' } }, { status: 500 });
  }
}
```

- Validate **all** input at the edge (body, query, params, headers); don't trust a TS type for outside data.
- Centralize the `try/catch` in a `handleError(e)` that maps `ZodError` → 422, a domain error → 4xx, everything else → a logged 500. Don't repeat it in every route.
- Per-resource authorization (is it the owner? does it have the role?) happens in the route/service, never only in the front end.

## Pagination

| Case | Type |
|---|---|
| Internal dashboard, small table, "go to page N" | offset (`limit`/`page`) |
| Feed, large list, growing table | cursor (opaque `cursor` + `limit`) |

Offset gets slow with a large `OFFSET` and repeats/skips items when a new row comes in. Cursor: fetch `limit + 1`; the extra one says whether there is a next page; order by a stable, unique column (`id`, or `(created_at, id)`). Always cap `limit` (e.g. 100) and set a default.

## Layers

Route (HTTP, validation) → service (rules) → repository (data access). Worth it when the rule is reused or tested on its own; for simple CRUD, the route calling the database client is enough. Don't create a repository interface "to switch databases later".

## N+1

```typescript
// bad: one query per item
for (const o of orders) o.customer = await fetchCustomer(o.customer_id);

// good: a single query, indexed in memory
const customers = await fetchCustomers(orders.map(o => o.customer_id));
const byId = new Map(customers.map(c => [c.id, c]));
const withCustomer = orders.map(o => ({ ...o, customer: byId.get(o.customer_id) }));
```

In Supabase, prefer the select with a relation (`.select('id, total, customer:customers(id, name)')`). Select only the columns you use, not `*`. Sign of N+1: the log shows the same query N times per request.

## Transactions

Two writes that must go together can't be two loose `await`s: the second fails and the first stays. In Supabase/PostgREST each call is a transaction; for several writes, create a SQL function (`rpc`) that does it all and let Postgres roll back on its own if one fails. With `pg`/Prisma, use `BEGIN … COMMIT` / `$transaction`.

## Cache

- **HTTP:** `Cache-Control` on a public, stable response; per-user data is `private, no-store`.
- **Next:** `revalidate`/tags on `fetch` or `unstable_cache` for repeated reads; invalidate by tag on write. Confirm the API for the project's version in `stack:current-docs`; it changes between majors.
- **Redis/memory:** cache-aside (read cache → on a miss read the database → write with a TTL). The key includes whatever changes the result (user, filter, language). Define how it invalidates **before** caching; a cache without invalidation becomes stale data.

## Retry and rate limiting

- Retry with exponential backoff **only** on an idempotent operation and a transient error (network, 502/503/429). A cap on attempts, and jitter. Never repeat a `POST` that charges or creates without an idempotency key.
- Rate limit on public routes and on login/search/email sending, per IP and per user; return `429` with `Retry-After`. In serverless an in-memory counter doesn't work: use Redis/Upstash or the platform's feature.

## Before delivering an endpoint

- [ ] URL, method and status consistent with the table
- [ ] Input validated by a schema; errors in the project's envelope, no leaked details
- [ ] Authentication and per-resource authorization tested (401, 403, 404)
- [ ] List with pagination and a `limit` cap; no N+1
- [ ] Related writes in one transaction
- [ ] A test for the happy path and for 401/403/422

Source: adapted from affaan-m/ECC (MIT) — `api-design` and `backend-patterns`.
