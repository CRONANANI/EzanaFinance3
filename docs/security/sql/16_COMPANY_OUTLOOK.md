# SQL 16: guidance, segments and debt read from company filings

**Status: run on production by the owner on December 29, 2026, about 03:10 UTC.** The three tables are in place, closed to people. Tested on a local database (`npm run test:filing-facts`).
It adds three tables. Nothing that exists is changed. Only the server can read or write them.

Until it runs, a question about one company reads the filings itself, which is slower and keeps nothing.

| Table                   | Holds                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `company_guidance`      | One figure from one results release, with its sentence. Uncertain ones are marked so |
| `company_report_facts`  | The segment and debt figures tagged in one annual or quarterly report                |
| `company_outlook_reads` | Which filings were read, and what came of it, so none is read twice                  |

## Before

Expect `0`.

```sql
select count(*) from information_schema.tables where table_schema = 'public'
  and table_name in ('company_guidance', 'company_report_facts', 'company_outlook_reads');
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';
create table if not exists public.company_guidance (
  id bigint generated always as identity primary key,
  ticker text not null,
  cik text not null,
  metric text not null,
  unit text check (unit in ('money', 'share', 'per_share', 'count')),
  currency text,
  low numeric, high numeric, point numeric,
  growth boolean not null default false,
  period text check (period ~ '^(Q[1-4] )?FY20[0-9]{2}$'),
  basis text check (basis in ('gaap', 'non_gaap')),
  withdrawn boolean not null default false,
  resolved boolean not null,
  unresolved_reason text,
  quote text not null,
  accession_no text not null,
  published_at date not null,
  source_url text not null,
  extractor text not null,
  created_at timestamptz not null default now(),
  period_key text generated always as (coalesce(period, '')) stored,
  basis_key text generated always as (coalesce(basis, '')) stored,
  unique (accession_no, metric, period_key, basis_key, growth),
  check (low <= high),
  -- A figure that is used has a range and a period. One that is not says why.
  check (withdrawn or not resolved or (low is not null and high is not null and period is not null)),
  check (resolved or unresolved_reason is not null)
);
create index if not exists company_guidance_ticker on public.company_guidance (ticker, published_at desc);
create table if not exists public.company_report_facts (
  accession_no text primary key,
  ticker text not null,
  cik text not null,
  form_type text not null,
  filed_at date not null,
  calendar jsonb,
  facts jsonb not null,
  version smallint not null,
  source_url text not null,
  read_at timestamptz not null default now()
);
create index if not exists company_report_facts_ticker on public.company_report_facts (ticker, filed_at desc);
create table if not exists public.company_outlook_reads (
  accession_no text primary key,
  ticker text not null,
  kind text not null check (kind in ('release', 'report')),
  state text not null check (state in ('read', 'no_release', 'too_long')),
  filed_at date,
  kept integer not null default 0,
  read_at timestamptz not null default now()
);
create index if not exists company_outlook_reads_ticker on public.company_outlook_reads (ticker);
do $$ declare t text; begin
  foreach t in array array['company_guidance', 'company_report_facts', 'company_outlook_reads'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to service_role', t);
  end loop;
  -- The list of protected tables (SQL 7), where it is in place.
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'company_guidance', 'server'),
      ('table', 'company_report_facts', 'server'),
      ('table', 'company_outlook_reads', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `3`, `3`, `f` and `t`.

```sql
select count(*) as tables, count(*) filter (where c.relrowsecurity) as closed,
       bool_or(has_table_privilege('authenticated', c.oid, 'select')) as people,
       bool_and(has_table_privilege('service_role', c.oid, 'insert')) as server
from pg_class c where c.relnamespace = 'public'::regnamespace
  and c.relname in ('company_guidance', 'company_report_facts', 'company_outlook_reads');
```

## If something breaks

Leave the tables. Without them the pages work as before.
