# Partner hosting permission and private partner invites

Adds `partners.can_host_competitions` (server-authoritative: a trigger blocks changes from signed-in JWTs), the `partner_invites` table (token hashes only) and the atomic claim/release functions. Safe to re-run.

Part of `supabase/migrations/20261207100000_hosted_competitions.sql`. Run the four scripts in order (01 to 04) in the Supabase SQL editor.

```sql
-- ── 1. Hosting permission on partners ───────────────────────────────────────
alter table public.partners
  add column if not exists can_host_competitions boolean not null default false;
alter table public.partners
  add column if not exists host_enabled_at timestamptz;

comment on column public.partners.can_host_competitions is
  'Hosting permission for retail stock market games. Any partner type may host. Set only with the service role (grantPartnerAccess / admin).';

-- ── 2. Partner invites (private sign-up links) ──────────────────────────────
create table if not exists public.partner_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  note text,
  partner_type text,
  can_host boolean not null default true,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_partner_invites_email on public.partner_invites (lower(email));
alter table public.partner_invites enable row level security;

-- Hosting is server-authoritative: a signed-in user (anon or authenticated
-- JWT) can never change it, even if a future policy lets partners edit
-- their own row. Only the service role (the admin and invite flows) may.
create or replace function public.partners_guard_hosting()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.can_host_competitions is distinct from old.can_host_competitions
     and coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') in ('anon', 'authenticated') then
    raise exception 'hosting permission can only be changed by Ezana';
  end if;
  return new;
end;
$$;
drop trigger if exists partners_guard_hosting on public.partners;
create trigger partners_guard_hosting before update on public.partners
  for each row execute function public.partners_guard_hosting();

-- Claim an invite atomically: exactly one redemption wins, however many
-- arrive at once. A failed redemption releases the claim with
-- release_partner_invite() so the link can be retried.
create or replace function public.claim_partner_invite(p_token_hash text)
returns setof public.partner_invites
language sql
security definer
set search_path = public
as $$
  update public.partner_invites
     set used_at = now()
   where token_hash = p_token_hash
     and used_at is null
     and revoked_at is null
     and expires_at > now()
  returning *;
$$;

create or replace function public.release_partner_invite(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.partner_invites set used_at = null where id = p_id and used_by is null;
$$;
revoke all on function public.claim_partner_invite(text) from public, anon, authenticated;
revoke all on function public.release_partner_invite(uuid) from public, anon, authenticated;
grant execute on function public.claim_partner_invite(text) to service_role;
grant execute on function public.release_partner_invite(uuid) to service_role;
```
