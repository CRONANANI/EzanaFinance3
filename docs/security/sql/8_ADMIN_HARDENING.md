# SQL 8: a Super Admin who can always sign in

**Status: run on December 28, 2026, and checked.** Tested on a local database built from the live structure
(`npm run test:security-db-final`). Needs SQL 1 and SQL 5, which are live.

## Why

- Supabase gives the server role full rights on every new table, so the server could empty
  `admin_users` and skip the rule that keeps a Super Admin.
- "The last active Super Admin" was counted by role alone. One who is locked in Ezana, banned in
  Supabase or scheduled for deletion still counted, so the platform could end up with nobody.
- Locking an account did not check the rule at all, and two people could be removed at the same moment.
- A change made to a role by hand in the database left no trace in the security log.
- Deleting an account that appears in the security log failed, because the log refuses every change.
- A view and a table of country scores accept writes from anyone, on paper. The view cannot really be
  written to. This removes the surprise.

## Before

Expect 1 usable Super Admin, and `t` twice. If the last two are not `t`, stop: the project no longer
lets the owner put a rule on the sign-in tables.

```sql
select (select count(*) from public.admin_users a join auth.users u on u.id = a.user_id
        where a.role = 'super_admin' and a.status = 'active' and u.banned_until is null and u.deleted_at is null) as super_admins,
       has_table_privilege(current_user, 'auth.users', 'trigger') as users_ok,
       has_table_privilege(current_user, 'auth.mfa_factors', 'trigger') as factors_ok;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- A rule that counts rows must see the latest ones. One transaction mode shows an old picture.
create or replace function public.needs_latest_rows()
returns void language plpgsql set search_path = ''
as $$
begin
  if current_setting('transaction_isolation') = 'repeatable read' then
    raise exception 'Try again without repeatable read' using errcode = '40001';
  end if;
end $$;
revoke all on function public.needs_latest_rows() from public, anon, authenticated;

-- 1. The table is changed, never emptied.
revoke delete, truncate, references, trigger on public.admin_users from service_role;

-- 2. A usable Super Admin: active role, not locked or leaving Ezana, not banned or deleted in Supabase.
create or replace function public.usable_super_admins(p_except uuid)
returns bigint language sql volatile security definer set search_path = ''
as $$
  select count(*) from public.admin_users a
  join auth.users u on u.id = a.user_id
  left join public.profiles p on p.id = a.user_id
  where a.role = 'super_admin' and a.status = 'active' and a.user_id is distinct from p_except
    and coalesce(p.is_disabled, false) = false and p.deleted_at is null
    and (u.banned_until is null or u.banned_until < now()) and u.deleted_at is null;
$$;
revoke all on function public.usable_super_admins(uuid) from public, anon, authenticated;
grant execute on function public.usable_super_admins(uuid) to service_role;

create or replace function public.admin_users_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'TRUNCATE') then
    raise exception 'End a role by setting status to revoked' using errcode = 'P0002';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'A role stays with its account' using errcode = 'P0002';
  end if;
  perform public.needs_latest_rows();
  perform pg_advisory_xact_lock(hashtext('public.admin_users'));
  if old.role = 'super_admin' and old.status = 'active'
     and (new.role <> 'super_admin' or new.status <> 'active')
     and public.usable_super_admins(old.user_id) = 0 then
    raise exception 'Ezana needs at least one Super Admin' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.admin_users_guard() from public, anon, authenticated;
drop trigger if exists admin_users_no_truncate on public.admin_users;
create trigger admin_users_no_truncate before truncate on public.admin_users
  for each statement execute function public.admin_users_guard();

-- 3. The same rule when the account, not the role, would become unusable.
create or replace function public.super_admin_lock_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.admin_users a
             where a.user_id = new.id and a.role = 'super_admin' and a.status = 'active') then
    perform public.needs_latest_rows();
    perform pg_advisory_xact_lock(hashtext('public.admin_users'));
    if public.usable_super_admins(new.id) = 0 then
      raise exception 'The last Super Admin cannot be locked, banned or deleted' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.super_admin_lock_guard() from public, anon, authenticated;
drop trigger if exists super_admin_lock_guard on public.profiles;
create trigger super_admin_lock_guard before update of is_disabled, deleted_at on public.profiles
  for each row when ((new.is_disabled is true and old.is_disabled is distinct from true)
                  or (new.deleted_at is not null and old.deleted_at is null))
  execute function public.super_admin_lock_guard();
drop trigger if exists super_admin_ban_guard on auth.users;
create trigger super_admin_ban_guard before update of banned_until, deleted_at on auth.users
  for each row when ((new.banned_until is distinct from old.banned_until and new.banned_until > now())
                  or (new.deleted_at is not null and old.deleted_at is null))
  execute function public.super_admin_lock_guard();

-- 4. Every change of a role is in the security log, also one made by hand. So is the removal of an
--    administrator's second sign-in step. Neither can stop someone from signing in.
create or replace function public.admin_change_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'admin_users' then
    insert into public.security_audit_log (event_type, severity, target_id, endpoint, details)
    values ('admin_role_row_changed', 'critical', new.user_id, 'database', jsonb_build_object(
      'role', new.role, 'status', new.status, 'actor_type', 'database', 'authority', session_user::text));
    return null;
  end if;
  if old.status::text = 'verified' and exists (
       select 1 from public.admin_users a where a.user_id = old.user_id and a.status = 'active') then
    begin
      insert into public.security_audit_log (event_type, severity, target_id, endpoint, details)
      values ('admin_second_step_removed', 'critical', old.user_id, 'database',
        jsonb_build_object('actor_type', 'database', 'authority', session_user::text));
    exception when others then
      raise warning 'second step removal not logged: %', sqlerrm; -- signing in never depends on the log
    end;
  end if;
  return null;
end $$;
revoke all on function public.admin_change_log() from public, anon, authenticated;
drop trigger if exists admin_role_log on public.admin_users;
create trigger admin_role_log after insert or update on public.admin_users
  for each row execute function public.admin_change_log();
drop trigger if exists admin_factor_log on auth.mfa_factors;
create trigger admin_factor_log after delete on auth.mfa_factors
  for each row execute function public.admin_change_log();

-- 5. The log refuses every change, and that also refused deleting an account that appears in it: the
--    link to the account has to be cleared then. Only that one change is allowed now.
create or replace function public.security_audit_append_only()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('ezana.audit_retention', true), '') = 'on' then
    return old;
  end if;
  if tg_op = 'UPDATE' and to_jsonb(new) - 'actor_id' - 'target_id' = to_jsonb(old) - 'actor_id' - 'target_id'
     and (new.actor_id is not distinct from old.actor_id or (new.actor_id is null and not exists (
          select 1 from auth.users u where u.id = old.actor_id)))
     and (new.target_id is not distinct from old.target_id or (new.target_id is null and not exists (
          select 1 from auth.users u where u.id = old.target_id))) then
    return new;
  end if;
  raise exception 'The security log is append-only' using errcode = '42501';
end $$;
revoke all on function public.security_audit_append_only() from public, anon, authenticated;

-- 6. The log page reads events that are not "too many requests"; this keeps it fast.
create index if not exists security_audit_events_idx on public.security_audit_log (created_at desc)
  where event_type not like '%rate_limit%';

-- 7. Country scores are read by everyone and written by the scheduled refresh only.
revoke insert, update, delete, truncate, references, trigger
  on public.country_dimension_scores, public.country_dimension_scores_mat from public, anon, authenticated;
commit;
```

## Check

Expect `f`, `f`, 1, 5 and `t`.

```sql
select has_table_privilege('service_role', 'public.admin_users', 'delete') as can_delete,
       has_table_privilege('service_role', 'public.admin_users', 'truncate') as can_empty,
       public.usable_super_admins(null) as super_admins,
       (select count(*) from pg_trigger where tgname in ('admin_users_no_truncate', 'super_admin_lock_guard',
          'super_admin_ban_guard', 'admin_role_log', 'admin_factor_log')) as rules,
       has_table_privilege('anon', 'public.country_dimension_scores', 'select') as scores_readable;
```

Then try the rule itself. Expect "Ezana needs at least one Super Admin". It changes nothing.

```sql
begin;
update public.admin_users set status = 'revoked' where role = 'super_admin';
rollback;
```

## If something breaks

The rules only refuse: ending, locking, banning or deleting the last usable Super Admin.

- **Someone must be replaced.** Give the new person the role first (`/admin/access`), then end the old one.
- **Wrongly refused.** Correct the row that makes the other Super Admin unusable: unlock the account,
  lift the ban, or set the role back to active.
- **Sign-in misbehaves after this runs** (not expected: the rule on `auth.users` runs only for a ban or
  a deletion). `drop trigger super_admin_ban_guard on auth.users;` removes that rule only. Ask the owner
  first, write it in `CHANGE_REGISTER.md`, and put it back the same day.

What this cannot do: whoever owns the Supabase project can change or remove any of it. That is
also the way back in if the owner's account is lost (`README.md`, "If the owner is locked out").
