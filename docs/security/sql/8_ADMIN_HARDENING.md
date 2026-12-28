# SQL 8: finish the administrator and security-log protection

**Status: proposed, not run.** Tested on a local database (`npm run test:security-db`).
Needs SQL 1 and SQL 5, which are live.

## Why

- Supabase gives the server role full rights on every new table. So the server could still empty
  `admin_users`, which skips the rule that keeps a Super Admin.
- A Super Admin who is locked still counts as "the last active one". Locking and revoking at the
  same moment could leave nobody.
- One view and one table of country scores accept writes from anyone in their permissions. The
  view cannot actually be written to; this only removes the surprise.

## Run

```sql
set lock_timeout = '5s';
begin;
revoke delete, truncate, references, trigger on public.admin_users from service_role;

-- A usable Super Admin: active, not locked in Ezana, not banned in Supabase.
create or replace function public.usable_super_admins(p_except uuid)
returns bigint language sql volatile security definer set search_path = ''
as $$
  select count(*) from public.admin_users a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  where a.role = 'super_admin' and a.status = 'active' and a.user_id is distinct from p_except
    and coalesce(p.is_disabled, false) = false and (u.banned_until is null or u.banned_until < now());
$$;
revoke all on function public.usable_super_admins(uuid) from public, anon, authenticated;

create or replace function public.admin_users_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'End a role by setting status to revoked' using errcode = 'P0002';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'A role stays with its account' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.admin_users'));
  if old.role = 'super_admin' and old.status = 'active'
     and (new.role <> 'super_admin' or new.status <> 'active')
     and public.usable_super_admins(old.user_id) = 0 then
    raise exception 'Ezana needs at least one Super Admin' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.admin_users_guard() from public, anon, authenticated;

create or replace function public.super_admin_lock_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.admin_users a
             where a.user_id = new.id and a.role = 'super_admin' and a.status = 'active') then
    perform pg_advisory_xact_lock(hashtext('public.admin_users'));
    if public.usable_super_admins(new.id) = 0 then
      raise exception 'The last Super Admin cannot be locked' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.super_admin_lock_guard() from public, anon, authenticated;
drop trigger if exists super_admin_lock_guard on public.profiles;
create trigger super_admin_lock_guard before update of is_disabled on public.profiles
  for each row when (new.is_disabled is true and old.is_disabled is distinct from true)
  execute function public.super_admin_lock_guard();

-- The security page reads events that are not "too many requests"; this keeps it fast.
create index if not exists security_audit_events_idx on public.security_audit_log (created_at desc)
  where event_type not like '%rate_limit%';

revoke insert, update, delete, truncate, references, trigger
  on public.country_dimension_scores, public.country_dimension_scores_mat from anon, authenticated;
commit;
```

## Check

Expect `f`, `f` and 1.

```sql
select has_table_privilege('service_role', 'public.admin_users', 'delete') as can_delete,
       has_table_privilege('service_role', 'public.admin_users', 'truncate') as can_empty,
       public.usable_super_admins(null) as super_admins;
```

## If something breaks

The rules only refuse: ending or locking the last Super Admin. To hand over, give the new person the
role first. If a lock is refused wrongly, `alter table public.profiles disable trigger
super_admin_lock_guard;` turns off that one rule.
