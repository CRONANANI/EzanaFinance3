# SQL 13: emailed sign-in codes

**Status: proposed, not run.** Tested on a local database (`npm run test:security-db-final`). Needs nothing from the
other files, and SQL 7 needs nothing from it.

## Why

"Email me a sign-in code every time I log in" was built on November 30, 2026. Its database step was written down in
`docs/sql/SQL_login_otp_codes.md` and never run. Two columns and one table are missing, so:

- the switch in Settings is hidden, and nobody has the feature;
- every page a signed-in person opens asks for the two columns, fails, and asks again on the next page, because
  only an answer is remembered. That is the error in the log, some 580 times a day. Nobody saw it or was locked out.

## What it adds

| Object                                 | Purpose                                                    |
| -------------------------------------- | ---------------------------------------------------------- |
| `profiles.login_otp_enabled`           | The switch. Off for everyone                               |
| `profiles.login_otp_first_verified_at` | When an account first passed a code. Empty means "ask now" |
| `auth_login_codes`                     | Hashed codes. Only the server reads them                   |

**Nobody is asked for a code because of this.** The first design asked every new account once. New accounts already
prove their email address when they join, so the second column is filled in by default and only the people who
turn the switch on are asked. To ask new accounts as well, drop that default (last section).

**This is not two-step sign-in.** Whoever reads the mailbox has the code, and a password reset goes to the same mailbox.
It guards pages, not the database or the API. An authenticator app does both, and is what administrators need.

## Before

Expect `0` and `f`.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'profiles'
          and column_name like 'login\_otp\_%') as columns_there,
       to_regclass('public.auth_login_codes') is not null as table_there;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

alter table public.profiles
  add column if not exists login_otp_enabled boolean not null default false,
  add column if not exists login_otp_first_verified_at timestamptz default now();
-- The server writes both. A person reads their own, as the rest of their profile.
revoke insert (login_otp_enabled, login_otp_first_verified_at), update (login_otp_enabled, login_otp_first_verified_at)
  on public.profiles from anon, authenticated;
grant select (login_otp_enabled, login_otp_first_verified_at) on public.profiles to authenticated;

create table if not exists public.auth_login_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists auth_login_codes_user_created_idx on public.auth_login_codes (user_id, created_at desc);
alter table public.auth_login_codes enable row level security;
revoke all on public.auth_login_codes from public, anon, authenticated;
grant select, insert, update, delete on public.auth_login_codes to service_role;

-- On the list of protected resources, when SQL 7 has already run (it adds it itself otherwise).
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access)
      values ('table', 'auth_login_codes', 'server') on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect 0, 0, `f`, `f`, `t`.

```sql
select (select count(*) from public.profiles where login_otp_enabled) as switched_on,
       (select count(*) from public.profiles where login_otp_first_verified_at is null) as would_be_asked,
       has_table_privilege('authenticated', 'public.auth_login_codes', 'select') as people_read_codes,
       has_column_privilege('authenticated', 'public.profiles', 'login_otp_enabled', 'update') as people_write_the_switch,
       has_table_privilege('service_role', 'public.auth_login_codes', 'insert') as server_can_send;
```

## If something breaks

Nobody can get past the code page: turn everyone's switch off. They sign in with their password, and with their
authenticator if they have one.

```sql
update public.profiles set login_otp_enabled = false where login_otp_enabled;
```

## To ask new accounts too

The owner's decision. Try the whole path with a test account first: a code that does not arrive keeps a new member out.

```sql
alter table public.profiles alter column login_otp_first_verified_at drop default;
```
