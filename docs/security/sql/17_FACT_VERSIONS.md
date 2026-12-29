# SQL 17: reported figures as first published, and each later change

**Status: run on production by the owner on December 29, 2026, before 04:12 UTC.** The table is in place, closed to people. Tested on a local database (`npm run test:sonar-cross`).
It adds one table. Nothing that exists is changed. Only the server can read or write it.

`sec_fundamentals` keeps the newest value for a period, so what a reader knew on a past day is lost when a company
restates. This keeps each version with the filing and the day it was filed. No date is guessed: a value without one is
not stored.

## Before

Expect `0`.

```sql
select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'company_fact_versions';
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';
create table if not exists public.company_fact_versions (
  cik text not null,
  ticker text not null,
  concept text not null check (concept ~ '^[a-z_]{2,40}$'),
  taxonomy_concept text not null,
  period_type text not null check (period_type in ('annual', 'quarter', 'instant')),
  period_start date not null,
  period_end date not null,
  unit text not null,
  version smallint not null check (version >= 1),
  value numeric not null,
  form text not null,
  accession_no text not null,
  filed_at date not null,
  change text not null check (change in ('original', 'amended', 'restated')),
  stored_at timestamptz not null default now(),
  primary key (cik, concept, period_type, period_start, period_end, version),
  -- Nothing is known before the period it is about has ended.
  check (filed_at >= period_end),
  check ((version = 1) = (change = 'original'))
);
create index if not exists company_fact_versions_known on public.company_fact_versions (ticker, concept, filed_at);
alter table public.company_fact_versions enable row level security;
revoke all on public.company_fact_versions from public, anon, authenticated;
grant select, insert, update on public.company_fact_versions to service_role;
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'company_fact_versions', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `t`, `f` and `t`.

```sql
select c.relrowsecurity as closed, has_table_privilege('authenticated', c.oid, 'select') as people,
       has_table_privilege('service_role', c.oid, 'insert') as server
from pg_class c where c.oid = 'public.company_fact_versions'::regclass;
```

## If something breaks

Leave the table. Nothing that is shown today reads it.
