---
name: safe-migrations
description: How to write a Postgres and Supabase migration that doesn't lock the table or end up half applied — lock_timeout, expand and contract, NOT NULL in steps, concurrent index, backfill in batches — and where to apply and test it without dirtying other people's database. Use BEFORE writing or reviewing a file in supabase/migrations (or another migration folder), when adding a required column, renaming or removing a column, changing a type, creating an index on a table with data, filling a column in bulk, or when a migration failed with "contains null values", "cannot be executed within a pipeline" or "canceling statement due to lock timeout".
---

**Language.** Write every artifact in English: code, identifiers, comments, file and folder names, docs, specs, plans and ADRs. Talk to the user, and write commit messages and PR text, in the language the user's own instructions ask for; with none, match the user's language. Product copy that end users read (UI text, emails) follows the product's locale.

# Safe migrations

A migration that passes on an empty database can lock production for minutes, or end up half applied. The two dangers:

- **Lock:** almost every `ALTER TABLE` asks for an exclusive lock. While it waits for it, it queues **every** read of the table behind it. A long query already open turns into the whole table stopped.
- **Half applied:** `supabase migration up` runs each file in a transaction; if it fails, the whole file rolls back. Whatever breaks out of that transaction (a `COMMIT` inside the file) leaves part of it in the database, without the version in `schema_migrations`, and reapplying fails.

The underlying rule: **the code that is live works before and after each migration.** A change that breaks the current code is split into steps, each in a deploy — and each step in its own PR to `develop`, which only reaches production at the release.

A migration is always a risky item: the task gets `Risk: yes` in the plan and goes through `orchestration:reviewer` (`orchestration:review`).

## How to apply

| Where | Command |
|---|---|
| Create the file | `supabase migration new <name>` (never write the timestamp by hand) |
| Local database | `supabase migration up --local`, only for a migration already on the trunk |
| Remote database | `supabase migration up --linked` or `supabase db push` — production is with the operator's ok |
| Check | `supabase migration list --local` |

- `psql -f file.sql` applies without writing to `schema_migrations`: the CLI later thinks it didn't run and tries again.
- **The local database is usually one for all worktrees.** Applying there the migration of an open PR leaves everyone's database with a table the trunk doesn't have. Don't apply a migration from outside the trunk locally (nor through `execute_sql`), nor run `db reset` (it wipes the whole local database).
- **To test the PR's migration,** use a throwaway Postgres (another port, another data folder) and apply each file with `psql -1 -v ON_ERROR_STOP=1 -d <throwaway url> < file.sql` — the `-1` gives the same per-file transaction as `migration up`. The concurrent index file (pattern 6) goes without `-1`. Fill the table with a volume similar to the real one first.

**A merged migration is immutable.** The remote has already run it; editing the file changes nothing there and makes local diverge. Fixing is a new migration. So is reverting: the CLI only moves forward.

## The patterns

### 1. `lock_timeout` at the top

```sql
set lock_timeout = '5s';
alter table orders add column source text;
```

- **Applies:** every file with `ALTER TABLE`, `DROP`, `CREATE TRIGGER` or a constraint on a table read in production.
- **Doesn't apply:** a table created in the same file; the concurrent index file.
- Without it, the `ALTER` waits for the long query and stops the table while waiting. With it, it fails with `canceling statement due to lock timeout` and the table stays alive. Failed: run it again off-peak.

### 2. A required column in steps

`add column x text not null` on a table with rows **fails right away** with `contains null values`. With a constant `default` it passes without rewriting (Postgres 11+). With no possible default:

```sql
-- file 1 (deploy 1): nullable column; the new code already writes to it
alter table orders add column source text;
-- backfill (pattern 5)
-- file 2 (deploy 2): the rule, without scanning
set lock_timeout = '5s';
alter table orders add constraint orders_source_nn check (source is not null) not valid;
-- file 3: scans without locking writes
set lock_timeout = '5s';
alter table orders validate constraint orders_source_nn;
alter table orders alter column source set not null;  -- uses the validated CHECK
alter table orders drop constraint orders_source_nn;
```

- **Signal:** `not null` without a `default` in an `add column`, or `set not null` directly on a large table (scans everything with an exclusive lock).
- `not valid` doesn't scan, but holds the exclusive lock until the end of the transaction; `validate` scans while allowing reads and writes. That's why separate files. The same goes for `foreign key ... not valid`.

### 3. Expand and contract (rename, change type, split)

Never `rename column` nor an `alter column ... type` that rewrites, on a column the live code reads. In steps, each in a deploy: **expand** (new column) → code writes to both and reads the old one → backfill → code reads the new one → **contract** (remove the old one, pattern 4).

- **Doesn't apply:** a column no code reads yet; a change that doesn't rewrite (growing a `varchar(n)`, `varchar` → `text`).

### 4. Remove a column only after the code

- The deploy that removes the code goes first; the `drop` goes in a later PR. In the same PR, the old code still live reads a column that's gone.
- **Signal:** the `drop` PR still has code that cites the column — search for the name in the repository, including in a typed `select *`, a view, a function and an RLS policy.
- **Doesn't apply:** a column created in a PR that hasn't reached production yet; then just remove it from the PR itself.

### 5. Backfill in batches

`update orders set source = 'web'` on millions of rows is a single transaction: it locks everything, bloats the WAL and, if it drops, loses everything. A small table: an `update` inside the migration is fine. A large one: **outside** the migration (a script or job), repeatable, without a `commit` inside `do $$`:

```sql
with batch as (
  select id from orders where source is null
  limit 5000 for update skip locked
)
update orders o set source = 'web' from batch where o.id = batch.id;
-- repeat until it affects 0 rows
```

A short transaction; `skip locked` doesn't fight the app; `where source is null` makes repetition safe. The next step (the `validate`, reading the new column) only goes in after the backfill finished.

### 6. A concurrent index in its own file

```sql
-- a file with only this
create index concurrently if not exists orders_customer_idx on orders (customer_id);
```

- **Signal:** `create index` without `concurrently` on an existing table with traffic — it blocks every write until it ends.
- `concurrently` doesn't run in a transaction: with company in the file, it fails with `cannot be executed within a pipeline`. If it fails midway, an invalid index is left (`\d orders` shows `INVALID`): `drop index concurrently` and create it again.

## Before merging

- Does each file alone leave the live code working?
- `lock_timeout` where it touches a table with traffic? `concurrently` alone in its file? No `commit` inside `do`?
- Does the `drop` come after the deploy that removed the code?
- Created by `supabase migration new`, applied by `migration up`?
- Did it run on a throwaway database with a volume similar to the real one? An empty database shows neither a lock nor `contains null values`.
- The PR body states the deploy order.

## Common errors

| Error | Fix |
|---|---|
| `column "x" contains null values` | Pattern 2 |
| `cannot be executed within a pipeline` | `concurrently` splits the file: its own file |
| `canceling statement due to lock timeout` | The table was busy. Run it off-peak |
| Half applied, won't reapply | `commit` inside `do`. Undo it with a new migration; the batch goes outside |
| `migration list` says it didn't run, but the table exists | It went through `psql -f`. `supabase migration repair --status applied <version>` |
| Edited a merged migration | Revert the file; the fix is a new migration |
