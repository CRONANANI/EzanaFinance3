# SQL 10: what a council's licence includes

**Status: run on production December 28, 2026, 16:14 UTC**, with the owner's permission. The check gave the
expected `0`, `f`, `f`, `t`. No licence is entered. Tested on a local database
(`npm run test:sonar-entitlement-scope`). Needs nothing from the other files.

## Why

Ezana's plan is that a university buys a site licence and its students use Ezana for free. Nothing in the
database records such a licence, so council research has followed each member's personal subscription: a
student on the free plan sees less of a report than the colleague who wrote it.

This adds the record. **It changes nothing for anybody until a licence is entered**, and entering one is
the owner's decision. Without a licence each member keeps seeing what their own subscription includes. A
member's personal subscription never opens a dataset for the rest of the council.

## What it adds

`organization_licences`: one row for each licence, with the datasets it includes, when it starts and ends,
and whether it is a site licence or a pilot. At most one is active for a council. Only the server reads it.
Nobody can write to it through the app.

## Before

Expect `0`.

```sql
select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'organization_licences';
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.organization_licences (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('site', 'pilot')),
  status text not null default 'active' check (status in ('active', 'suspended', 'ended')),
  -- The datasets a licence can hold. A council's own records come with membership and are not listed.
  datasets text[] not null check (cardinality(datasets) > 0 and array_position(datasets, null) is null
    and datasets <@ array['echo', 'congress', 'gov-contracts', 'prediction-markets', 'sanctions', 'macro',
      'sec-filings', 'ipo-filings', '13f', 'insider-buys', 'lobbying']),
  starts_on date not null default current_date,
  ends_on date,
  note text check (length(note) <= 300),
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  -- A pilot has an end.
  check (kind <> 'pilot' or ends_on is not null)
);
create unique index organization_licences_one_active on public.organization_licences (org_id)
  where status = 'active';

alter table public.organization_licences enable row level security;
revoke all on public.organization_licences from public, anon, authenticated, service_role;
grant select on public.organization_licences to service_role;

-- On the list of protected resources, when SQL 7 has already run (it adds it itself otherwise).
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access)
      values ('table', 'organization_licences', 'server') on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `0`, `f`, `f` and `t`.

```sql
select (select count(*) from public.organization_licences) as licences,
       has_table_privilege('authenticated', 'public.organization_licences', 'select') as members_can_read,
       has_table_privilege('service_role', 'public.organization_licences', 'insert') as app_can_write,
       has_table_privilege('service_role', 'public.organization_licences', 'select') as server_can_read;
```

## Giving a council a licence

Not part of the install. Fill in the council, the datasets that were sold and the dates. It works on the
next request.

```sql
insert into public.organization_licences (org_id, kind, datasets, starts_on, ends_on)
values ('<council id>', 'pilot', array['echo', 'congress', 'gov-contracts', 'sanctions', 'macro', 'ipo-filings',
  'sec-filings'], current_date, current_date + 90);
```

## If something breaks

End the licence. On the next request council research shows the datasets everybody has and the council's own
records. A member's own subscription does not bring back what the council lost, and no research is lost. A licence
entered by mistake is removed by the owner in the database, which puts the council back to where it was.

```sql
update public.organization_licences set status = 'ended' where org_id = '<council id>' and status = 'active';
```
