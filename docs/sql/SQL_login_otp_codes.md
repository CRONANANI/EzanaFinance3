# Email sign-in codes (Nov 30 2026)

Run once in the Supabase SQL editor (project `jhdzpadfzrhiekcfgtai`). Until it runs, the
sign-in code gate stays off (the middleware fails open on the missing columns) and the
Settings toggle stays hidden.

What it does:

- adds `profiles.login_otp_enabled` (the Settings toggle) and
  `profiles.login_otp_first_verified_at` (null = the account has never passed a code);
- backfills every existing profile as already verified, so only accounts created from now on
  get the first-sign-in code (existing members only see it if they turn it on);
- creates `public.auth_login_codes` for hashed codes, RLS on with no policies (service role only).

```sql
alter table public.profiles
  add column if not exists login_otp_enabled boolean not null default false,
  add column if not exists login_otp_first_verified_at timestamptz;

update public.profiles
   set login_otp_first_verified_at = coalesce(created_at, now())
 where login_otp_first_verified_at is null;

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

create index if not exists auth_login_codes_user_created_idx
  on public.auth_login_codes (user_id, created_at desc);

alter table public.auth_login_codes enable row level security;
revoke all on public.auth_login_codes from anon, authenticated;
```
