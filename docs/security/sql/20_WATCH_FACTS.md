# SQL 20: two counts for the security watch

**Status: proposed. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a local
database (`npm run test:security-db-final`). It adds one read-only function. No table, row or rule is changed.

## Why

The security watch (`src/lib/security/watch.js`) runs every three hours with the server's own access. That access cannot see
whether sessions are stuck waiting for a lock, or whether a job inside the database failed. This function answers with two
numbers: no query text, no person, no address.

## Before

Expect `0`.

```sql
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'security_watch_facts';
```

## Run

```sql
begin;
set local lock_timeout = '3s';
create or replace function public.security_watch_facts()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare w integer; j integer := 0;
begin
  select count(*) into w from pg_catalog.pg_stat_activity a
   where a.datname = pg_catalog.current_database()
     and ((a.wait_event_type = 'Lock' and a.query_start < pg_catalog.now() - interval '30 seconds')
       or (a.state like 'idle in transaction%' and a.state_change < pg_catalog.now() - interval '10 minutes'));
  if pg_catalog.to_regclass('cron.job_run_details') is not null then
    execute 'select count(*) from cron.job_run_details where status = ''failed'' and start_time > now() - interval ''3 hours''' into j;
  end if;
  return pg_catalog.jsonb_build_object('waiting', w, 'jobs_failed', j);
end;
$$;
revoke all on function public.security_watch_facts() from public, anon, authenticated;
grant execute on function public.security_watch_facts() to service_role;
commit;
```

## Check

Expect `f`, `f`, `t`, then two small numbers.

```sql
select has_function_privilege('anon', 'public.security_watch_facts()', 'execute') as visitor,
       has_function_privilege('authenticated', 'public.security_watch_facts()', 'execute') as person,
       has_function_privilege('service_role', 'public.security_watch_facts()', 'execute') as server,
       public.security_watch_facts() as facts;
```

## If something breaks

Nothing depends on it. Remove it, and the watch goes on without these two counts:

```sql
drop function if exists public.security_watch_facts();
```
