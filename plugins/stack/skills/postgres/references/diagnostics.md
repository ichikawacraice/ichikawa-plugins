# Postgres diagnostics

Read-only queries. Run them on the right database (local or throwaway; in production, only with the operator's ok).

## FK without an index

```sql
select c.conrelid::regclass as table_name, a.attname as column_name
from pg_constraint c
join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
where c.contype = 'f'
  and not exists (
    select 1 from pg_index i
    where i.indrelid = c.conrelid and a.attnum = any(i.indkey)
  );
```

## Slowest queries

Needs the `pg_stat_statements` extension (already available in Supabase).

```sql
select query, calls, mean_exec_time, total_exec_time
from pg_stat_statements
order by total_exec_time desc
limit 20;
```
Sort by `total_exec_time` to find what weighs most overall; by `mean_exec_time`, what is slow every time.

## Dead rows (vacuum lagging)

```sql
select relname, n_dead_tup, last_autovacuum
from pg_stat_user_tables
where n_dead_tup > 1000
order by n_dead_tup desc;
```

## Indexes nobody uses

```sql
select relname as table_name, indexrelname as index_name, idx_scan
from pg_stat_user_indexes
where idx_scan = 0
order by pg_relation_size(indexrelid) desc;
```
`idx_scan = 0` since the last statistics reset. Don't drop a constraint index (`unique`, PK), nor one without looking at a long period.

## Application role timeouts

```sql
alter role app_role set statement_timeout = '30s';
alter role app_role set idle_in_transaction_session_timeout = '30s';
```
(Replace `app_role` with the role the application uses. Applies to new connections.)

Source: adapted from affaan-m/ECC (MIT) — `postgres-patterns`.
