---
name: postgres
description: Quick Postgres and Supabase reference — which index for each query, column order in a composite index, partial and covering indexes, fast and safe RLS, the right types (timestamptz, numeric, text, bigint), UPSERT, cursor pagination, queue with SKIP LOCKED, finding FKs without an index and slow queries. Use when writing SQL, designing a table, creating an index or RLS policy, or when a query is slow.
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Postgres (and Supabase)

- **Migrations** (adding/removing a column, an index on a table with data, a backfill): `orquestracao:migrations-seguras`. This skill is for designing and querying.
- **Supabase** (Auth, Storage, Edge Functions, `@supabase/ssr`, CLI, MCP, advisors): the official `supabase@claude-plugins-official` plugin and its `supabase` skill. Here, only what is plain Postgres.
- To review a database change, the `stack:db-reviewer` agent.

## Which index

| The query does | Index |
|---|---|
| `col = x`, `col > x` | B-tree (the default) |
| `a = x AND b > y` | composite `(a, b)`: equality first, range after |
| `jsonb @> '{…}'`, array `@>` | GIN |
| text search `tsv @@ query` | GIN on `tsvector` |
| time range on a huge table ordered by insertion | BRIN |
| only "live" rows (`deleted_at is null`) | partial |
| query that reads only 2–3 columns | covering (`INCLUDE`) |

```sql
create index on orders (status, created_at);                    -- WHERE status = 'paid' AND created_at > …
create index on users (email) where deleted_at is null;         -- partial: smaller and faster
create index on users (email) include (name, created_at);       -- covering: no trip back to the table
```

- **Every FK needs an index** on the child column (Postgres doesn't create it). Without it, a `DELETE` on the parent and a `JOIN` scan the table. Query to find the missing ones: `references/diagnostics.md`.
- An extra index costs writes. Don't create one "just in case": create it when `EXPLAIN` shows a `Seq Scan` on a table that matters.
- On a table with traffic, `create index concurrently`, in its own file (see `orquestracao:migrations-seguras`).

## Measure before touching

```sql
explain (analyze, buffers) select … ;
```
Look for a `Seq Scan` on a large table, estimated `rows` far from the actual (run `analyze table`), a `Sort` on disk. A truly slow query in production: `pg_stat_statements` (`references/diagnostics.md`). One change at a time, and measure again (`stack:performance`).

## Types

| For | Use | Avoid |
|---|---|---|
| ID | `bigint generated always as identity`, or `uuid` (v7 if you can: sorts by time) | `int`; random v4 `uuid` as the key of a huge table (fragments the index) |
| Text | `text` (+ `check` if it needs a limit) | `varchar(255)` out of habit |
| Date/time | `timestamptz` | `timestamp` (loses the time zone) |
| Money | `numeric(12,2)` or an integer in cents | `float`, `real` |
| Flag | `boolean` | `int`, `varchar` |
| Closed set of states | `text` + `check`, or an enum if it is truly fixed | magic number |

## RLS (Supabase)

```sql
alter table orders enable row level security;

create policy "owner reads" on orders for select
  using ((select auth.uid()) = user_id);        -- (select …) makes Postgres evaluate it once, not per row
create policy "owner updates" on orders for update
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
```

- **Every table exposed through the API has RLS on.** RLS on without a policy = nobody reads (safe); a table without RLS in the exposed schema = anyone with the `anon` key reads.
- Wrap `auth.uid()` in `(select …)`; index the column the policy uses (`user_id`).
- Role-based policies via `auth.jwt()` claims, never via data the user edits (`user_metadata`).
- `service_role` bypasses RLS: server only, never in the browser. A `security definer` function runs as its owner: pin `set search_path = ''` and validate who calls it.
- Test the policy with two users: the owner sees it, the other doesn't.

## Recipes

```sql
-- UPSERT
insert into settings (user_id, key, value) values ($1, $2, $3)
on conflict (user_id, key) do update set value = excluded.value;

-- Cursor pagination (O(1); OFFSET is O(n))
select * from products where id > $last_id order by id limit 20;

-- Queue: each worker takes a different item, without waiting
update jobs set status = 'processing'
where id = (select id from jobs where status = 'pending' order by created_at limit 1 for update skip locked)
returning *;
```

## Operations

- Short `statement_timeout` and `idle_in_transaction_session_timeout` for the application role (a transaction left open holds back vacuum and locks).
- In serverless (Vercel, Cloud Run, Functions), connect through the pooler (Supabase's/pgbouncer's transaction port), not directly: every instance opens a connection and the limit runs out.
- Don't run `ALTER SYSTEM` on a managed database; use the provider's settings.
- Data you read together, in rows that change together, stays in the same table; don't normalize beyond what the query asks for, nor denormalize before measuring.

Source: adapted from affaan-m/ECC (MIT) — `postgres-patterns`, which in turn cites the Supabase Agent Skills (Supabase, MIT).
