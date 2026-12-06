# Verify the hosted competitions install (read-only)

Run after SQL_01 to SQL_04. Every row should say `true`. Changes nothing.

```sql
select 'partners.can_host_competitions' as item,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'partners' and column_name = 'can_host_competitions') as ok
union all
select 'tables (16 expected)', (select count(*) = 16 from information_schema.tables where table_schema = 'public' and (table_name like 'hosted_competition%' or table_name = 'partner_invites'))
union all
select 'RLS on every table', not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
    and (c.relname like 'hosted_competition%' or c.relname = 'partner_invites')
    and not c.relrowsecurity)
union all
select 'no RLS policies (service role only)', not exists (
  select 1 from pg_policies where schemaname = 'public' and (tablename like 'hosted_competition%' or tablename = 'partner_invites'))
union all
select 'execute function not callable by authenticated',
       not has_function_privilege('authenticated', 'public.hosted_competition_execute(uuid, text, text, text, text, numeric, numeric, timestamptz, numeric, integer, numeric, date, boolean, numeric, numeric, text)', 'execute')
union all
select 'append-only triggers (3)', (select count(*) = 3 from pg_trigger where tgname like 'hc_%append_only')
union all
select 'hosting guard trigger', exists (select 1 from pg_trigger where tgname = 'partners_guard_hosting');
```
