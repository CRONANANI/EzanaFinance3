# SQL 12: renewing a council's licence

**Status: run on production by the owner on December 29, 2026, about 03:10 UTC.** The rule by date is in place and the earlier one is gone. Needs SQL 10. Tested on a local database
(`npm run test:sonar-entitlement-scope`). No row is removed or changed, and no licence is granted.

## Why

SQL 10 allows one active licence for a council. A licence whose last day has passed still says `active`, so its
renewal was refused until somebody closed the old one by hand. A renewal could not be entered ahead of time either.

Now the rule is about **dates**: two active licences of one council may not cover the same day. The old one can stay as
it is, and the next one can be entered early.

The database also keeps when a licence was last changed, so a suspension has a date.

## Before

Expect `1` and `0`, then `0` councils with two active licences.

```sql
select (select count(*) from pg_indexes where schemaname = 'public' and indexname = 'organization_licences_one_active') as sql_10,
       (select count(*) from pg_constraint where conname = 'organization_licences_no_overlap') as sql_12,
       (select count(*) from (select org_id from public.organization_licences where status = 'active' group by 1 having count(*) > 1) x) as doubled;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create extension if not exists btree_gist with schema extensions;

alter table public.organization_licences
  add column if not exists updated_at timestamptz not null default now();
create or replace function public.organization_licence_touch()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
revoke all on function public.organization_licence_touch() from public, anon, authenticated, service_role;
create or replace trigger organization_licence_touch before update on public.organization_licences
  for each row execute function public.organization_licence_touch();

-- The new rule is in place before the old one goes.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'organization_licences_no_overlap') then
    alter table public.organization_licences add constraint organization_licences_no_overlap
      exclude using gist (org_id with =, daterange(starts_on, ends_on, '[]') with &&) where (status = 'active');
  end if;
end $$;
drop index if exists public.organization_licences_one_active;
commit;
```

## Check

Expect `1`, `0`, `f` and `f`.

```sql
select (select count(*) from pg_constraint where conname = 'organization_licences_no_overlap') as by_date,
       (select count(*) from pg_indexes where schemaname = 'public' and indexname = 'organization_licences_one_active') as old_rule,
       has_table_privilege('authenticated', 'public.organization_licences', 'select') as members_can_read,
       has_table_privilege('service_role', 'public.organization_licences', 'update') as app_can_write;
```

## If something breaks

Put the earlier rule back beside this one. It only fails if a council already has two active licences.

```sql
create unique index if not exists organization_licences_one_active on public.organization_licences (org_id) where status = 'active';
```
