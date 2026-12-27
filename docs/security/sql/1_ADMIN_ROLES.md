# SQL 1: administrative roles

**Status: proposed, not run.** Tested on a local database (`npm run test:security-db`).

Creates the table that becomes the one authority for admin rights. Nothing changes until step 2:
while the table has no Super Admin, the `ADMIN_EMAILS` list keeps deciding.

## Step 1. Create the table

Safe at any time. Adds a table, two triggers and nothing else.

```sql
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role text not null check (role in ('staff', 'administrator', 'super_admin')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  extra_capabilities text[] not null default '{}',
  reason text,
  granted_by uuid,
  granted_at timestamptz not null default now(),
  revoked_by uuid,
  revoked_at timestamptz
);
comment on table public.admin_users is
  'The only authority for admin rights (docs/security). Service role only.';

alter table public.admin_users enable row level security;
revoke all on public.admin_users from public, anon, authenticated;
grant select, insert, update on public.admin_users to service_role;

-- The platform always keeps one active Super Admin, and rows are ended, never deleted.
create or replace function public.admin_users_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'End a role by setting status to revoked' using errcode = 'P0002';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.admin_users'));
  if old.role = 'super_admin' and old.status = 'active'
     and (new.role <> 'super_admin' or new.status <> 'active')
     and not exists (
       select 1 from public.admin_users a
       where a.role = 'super_admin' and a.status = 'active' and a.user_id <> old.user_id
     ) then
    raise exception 'Ezana needs at least one Super Admin' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.admin_users_guard() from public, anon, authenticated;

drop trigger if exists admin_users_guard on public.admin_users;
create trigger admin_users_guard
  before update or delete on public.admin_users
  for each row execute function public.admin_users_guard();
```

## Step 2. Make the owner the Super Admin

**This is the switch.** From the moment it runs, only this table counts and the email list is
ignored. It names the owner by user id, taken from the confirmed sign-in record, and does nothing
if that account is missing, unconfirmed or banned.

```sql
insert into public.admin_users (user_id, role, reason)
select u.id, 'super_admin', 'Platform owner, first Super Admin'
from auth.users u
where u.id = 'ab8ba1cb-3ea7-4c9f-835e-a9665eb9be75'
  and u.email_confirmed_at is not null
  and (u.banned_until is null or u.banned_until < now())
on conflict (user_id) do nothing;
```

## Check

One row, `super_admin`, `active`. Then open the admin console: it should look the same.

```sql
select user_id, role, status, granted_at from public.admin_users;
```

## Undo

Back to the email list, at once:

```sql
alter table public.admin_users disable trigger admin_users_guard;
delete from public.admin_users;
alter table public.admin_users enable trigger admin_users_guard;
```

## If the owner is ever locked out

Run step 2 again with the right user id in the Supabase SQL editor. It needs access to the
Supabase project, which is separate from Ezana's own sign-in, so no back door is kept in the app.
