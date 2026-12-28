# SQL 7: private by default, and the second sign-in step in the database

**Status: proposed, not run.** Tested on a local database (`npm run test:security-db`).

## Why

- A trade journal is public to every signed-in person unless its owner finds the switch.
- Someone who has left a council can still read the Sonar research they ran inside it.
- A public research link never expires.
- The app asks for the second sign-in step. The database, asked directly with only a password
  session, does not.

## The decision about existing accounts

All 70 accounts have the journal switch on, because "on" was the default. **No journal entry exists
yet** (0 rows on December 27, 2026), so no one has published one on purpose. Turning the switch off
for everyone hides nothing that is visible today. If the check below no longer says 0, stop and ask
those people first.

## Before

Both must be 0.

```sql
select (select count(*) from public.user_trades) as journal_entries,
       (select count(*) from public.sonar_saved_research where share_token is not null) as public_links;
```

## Run

```sql
set lock_timeout = '5s';
begin;

-- 1. Trade journals are private until their owner publishes them.
do $$ begin
  if exists (select 1 from public.user_trades) then
    raise exception 'Journals exist: decide with their owners before changing the switch';
  end if;
end $$;
alter table public.profiles alter column privacy_show_trades set default false;
update public.profiles set privacy_show_trades = false where privacy_show_trades is distinct from false;
create or replace function public.profile_allows(p_user_id uuid, p_what text)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select coalesce((
    select case p_what
             when 'trades'  then p.privacy_show_trades is true
             when 'profile' then coalesce((p.user_settings ->> 'privacy_show_profile')::boolean, true)
             else false
           end
    from public.profiles p where p.id = p_user_id
  ), false);
$$;

-- 2. Research run inside a council is read only while a member of it.
create or replace function public.sonar_run_readable(p_run uuid)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select not exists (
    select 1 from public.sonar_research_runs r
    where r.id = p_run and r.org_id is not null and r.org_id not in (select public.auth_org_ids()));
$$;
revoke all on function public.sonar_run_readable(uuid) from public, anon;
grant execute on function public.sonar_run_readable(uuid) to authenticated, service_role;
drop policy if exists "council research needs membership" on public.sonar_research_runs;
create policy "council research needs membership" on public.sonar_research_runs as restrictive for select
  to authenticated using (org_id is null or org_id in (select public.auth_org_ids()));
drop policy if exists "council research needs membership" on public.sonar_queries;
create policy "council research needs membership" on public.sonar_queries as restrictive for select
  to authenticated using (org_id is null or org_id in (select public.auth_org_ids()));
drop policy if exists "council research needs membership" on public.sonar_saved_research;
create policy "council research needs membership" on public.sonar_saved_research as restrictive for all
  to authenticated using (run_id is null or public.sonar_run_readable(run_id))
  with check (run_id is null or public.sonar_run_readable(run_id));

-- 3. A public link stops working after 90 days. The owner can make a new one.
create or replace function public.sonar_shared_research(p_token text)
returns table (question text, title text, depth text, snapshot jsonb, shared_at timestamptz, saved_at timestamptz)
language sql stable security definer set search_path = 'public'
as $$
  select s.question, s.title, s.depth, s.snapshot, s.shared_at, s.created_at
  from public.sonar_saved_research s
  where p_token ~ '^[0-9a-f]{64}$' and s.share_token = p_token
    and s.shared_at > now() - interval '90 days'
  limit 1
$$;

-- 4. An account with a second sign-in step needs it here too. Accounts without one, and signed-out
--    readers, are unaffected.
create or replace function public.second_step_done()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or not exists (
    select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.second_step_done() from public, anon;
grant execute on function public.second_step_done() to authenticated, service_role;
do $$
declare t text;
begin
  foreach t in array array[
    'user_trades', 'sonar_saved_research', 'sonar_research_runs', 'sonar_queries', 'sonar_threads',
    'sonar_research_collections', 'alpaca_accounts', 'alpaca_transfers', 'bank_connections',
    'brokerage_accounts', 'plaid_accounts', 'plaid_holdings', 'plaid_items', 'plaid_transactions',
    'snaptrade_accounts', 'snaptrade_connections', 'unified_accounts', 'unified_positions',
    'unified_transactions', 'portfolio_connections', 'portfolio_holdings', 'portfolio_transactions',
    'portfolio_balance_snapshots', 'portfolio_position_snapshots', 'portfolio_value_snapshots',
    'user_portfolios', 'trade_history', 'mock_portfolios', 'quant_strategies', 'quant_paper_portfolios',
    'messages', 'conversations', 'api_keys', 'partner_payout_accounts', 'partner_payouts',
    'user_login_history', 'org_pitches', 'org_pitch_votes', 'org_meeting_votes', 'org_research_notes',
    'org_positions', 'org_applicants', 'org_applicant_scores', 'org_sonar_reports',
    'org_direct_messages', 'org_audit_log', 'org_member_permissions', 'org_invites', 'org_grades'
  ] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "second sign-in step" on public.%I', t);
    execute format('create policy "second sign-in step" on public.%I as restrictive for all to authenticated
      using ((select public.second_step_done())) with check ((select public.second_step_done()))', t);
  end loop;
end $$;

commit;
```

## Check

Expect `false`, 0, and about 45 tables.

```sql
select column_default from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles' and column_name = 'privacy_show_trades';
select count(*) as switch_on from public.profiles where privacy_show_trades;
select count(*) as tables from pg_policies where policyname = 'second sign-in step';
```

## If something breaks

Keep parts 1 to 3. If someone with a second step cannot read their own data after entering the
code, turn off part 4 for that one table:

```sql
drop policy "second sign-in step" on public.user_portfolios;
```
