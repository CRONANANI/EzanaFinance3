# Waitlist referrals: share codes for everyone on the waitlist

Adds the waitlist columns behind the "Get my code" flow: each entry's own code (existing entries are backfilled), the code they joined with, and when they earned the referral reward. Run once in the Supabase SQL editor; safe to re-run. Until it runs, joining the waitlist still works, but no code is shown.

```sql
-- Waitlist referrals (Dec 8 2026): everyone who joins the waitlist gets a share
-- code straight away, without an account. Joiners who use a code are linked to the
-- entry that owns it. The referrer earns the reward once 5 of the people who used
-- their code are off the waitlist and have joined Ezana (waitlist.joined_at).
-- Safe to re-run.

alter table public.waitlist add column if not exists referral_code text;
alter table public.waitlist add column if not exists referred_by_code text;
alter table public.waitlist add column if not exists referral_reward_earned_at timestamptz;

create unique index if not exists waitlist_referral_code_key on public.waitlist (referral_code);
create index if not exists waitlist_referred_by_code_idx on public.waitlist (referred_by_code);

-- The same 8-character alphabet as account codes (no 0/O or 1/I).
create or replace function public.waitlist_new_referral_code() returns text
language plpgsql set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
begin
  loop
    candidate := '';
    for i in 1..8 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.waitlist where referral_code = candidate);
  end loop;
  return candidate;
end $$;

-- Backfill: every existing entry gets its own code.
update public.waitlist set referral_code = public.waitlist_new_referral_code() where referral_code is null;

-- Entries that already named a code at sign-up keep that link.
update public.waitlist
set referred_by_code = upper(metadata->>'referral_code')
where referred_by_code is null
  and coalesce(metadata->>'referral_code', '') <> '';

revoke all on function public.waitlist_new_referral_code() from public, anon, authenticated;
grant execute on function public.waitlist_new_referral_code() to service_role;
```

Check (should return 0):

```sql
select count(*) as entries_without_code from public.waitlist where referral_code is null;
```
