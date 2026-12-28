# SQL 5: protect and trim the security log

**Status: live in production.** Applied before December 28, 2026, 00:50 UTC, and checked then by
reading only: the log is append only, the server role cannot change or delete an entry, and the nightly clean-up is scheduled for 03:43 UTC.
Tested on a local database (`npm run test:security-db`).

**This one deletes rows.** The log holds about 176,000 entries older than 30 days that say only
"too many requests" (95 MB). It has never been trimmed: a clean-up function exists but nothing ran
it.

| Entries                                            | Kept for |
| -------------------------------------------------- | -------- |
| Administrative actions, refusals and account locks | 2 years  |
| Refused version switches and other security events | 90 days  |
| "Too many requests"                                | 30 days  |

It also makes the log append-only: nobody, the app's own server included, can edit an entry, and
only the nightly clean-up can remove one.

```sql
revoke all on public.security_audit_log from public, anon, authenticated;
revoke update, delete, truncate on public.security_audit_log from service_role;

create or replace function public.security_audit_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('ezana.audit_retention', true), '') = 'on' then
    return old;
  end if;
  raise exception 'The security log is append-only' using errcode = '42501';
end;
$$;
revoke all on function public.security_audit_append_only() from public, anon, authenticated;
drop trigger if exists security_audit_append_only on public.security_audit_log;
create trigger security_audit_append_only before update or delete on public.security_audit_log
  for each row execute function public.security_audit_append_only();

-- Oldest first, at most 50,000 rows a night, so it never holds the table for long.
create or replace function public.cleanup_old_security_audit_logs()
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform set_config('ezana.audit_retention', 'on', true);
  delete from public.security_audit_log where id in (
    select id from public.security_audit_log
    where created_at < now() - case
      when event_type like '%rate_limit%' then interval '30 days'
      when event_type like 'admin\_%' or event_type like 'account\_%' or severity = 'critical'
        then interval '2 years'
      else interval '90 days'
    end
    order by created_at
    limit 50000
  );
  perform set_config('ezana.audit_retention', '', true);
end;
$$;
revoke all on function public.cleanup_old_security_audit_logs() from public, anon, authenticated;

select cron.schedule('security-audit-retention', '43 3 * * *',
  'select public.cleanup_old_security_audit_logs()');
```

## Check

```sql
select event_type, count(*), min(created_at)::date as oldest
from public.security_audit_log group by 1 order by 2 desc;
```

## Undo

Stops the trimming and allows edits again. Deleted rows do not come back.

```sql
select cron.unschedule('security-audit-retention');
drop trigger if exists security_audit_append_only on public.security_audit_log;
grant update, delete on public.security_audit_log to service_role;
```
