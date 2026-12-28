# SQL 7: private by default, and the second sign-in step in the database

**Status: proposed, not run. Run last.** Tested on a local database with every production table and rule
(`npm run test:security-db-final`). Needs SQL 4, 6 and 8, which are all on production.

## Why

- A trade journal and a trade note are public to every signed-in person unless the owner finds the switch.
- Someone who has left a council can still read the Sonar research they ran inside it, and what they
  saved from it. Deleting a council would have turned its research into personal research.
- A public research link never expires. Nothing checks that the research behind it was public, and the page
  shows whatever the browser saved. A council member cannot share even their own Personal research.
- The app asks for the second sign-in step. The database, asked directly with only a password, does not.

## What decides whether research may be published

Where it was **made**, whose it is and what it was made from. Not what else the account may open: a partner,
a council member or a Super Admin shares Personal research like anyone else, and none of them can publish
council, partner or private work this way. The server records all of this with the run; no browser can write it.

## The decision about existing accounts

All 70 accounts have the journal switch on because "on" was the default. No journal or trade note existed
when this was written, so no one published one on purpose, and turning the switch off hides nothing.
Part A locks the journals and counts again **inside** the change. If one exists by then, Part A stops and
changes nothing. The choice is then the owner's: leave those people's switch on and turn off the rest, or
turn everyone's off and tell those people how to publish again. It stops for a public link too, which would
otherwise go dead without its owner knowing.

## When a council leaves

Nothing here deletes research. A council with Sonar research, and any council still active, can no longer be
deleted by accident: the database refuses. The routine way out is to **archive** it (`is_active = false`);
the research stays the council's. Deleting for good is a separate step, with the owner's yes, for a request
the law or a contract requires ("Deleting a council for good", below).

## Before

Expect 0, 0, 0, then `t`, `t`, `t` for SQL 4, 6 and 8. Note the last number.

```sql
select (select count(*) from public.user_trades) as journal_entries,
       (select count(*) from public.profile_trade_notes) as trade_notes,
       (select count(*) from public.sonar_saved_research where share_token is not null) as public_links,
       to_regprocedure('public.profile_allows(uuid,text)') is not null as sql_4,
       to_regclass('public.org_vote_results') is not null as sql_6,
       to_regprocedure('public.usable_super_admins(uuid)') is not null as sql_8,
       (select count(*) from public.profiles where privacy_show_trades) as switch_on;
```

## Run

**Part A: journals, Sonar research and public links.** One transaction.

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- 1. Journals and trade notes are private until their owner publishes them. Nobody can add one while
--    this runs, so the counts below stay true until the end.
lock table public.user_trades, public.profile_trade_notes, public.sonar_saved_research in share row exclusive mode;
do $$ begin
  if exists (select 1 from public.user_trades) or exists (select 1 from public.profile_trade_notes) then
    raise exception 'Journal entries exist now: decide with their owners before changing the switch' using errcode = 'P0001';
  end if;
  if to_regprocedure('public.sonar_run_public(uuid,uuid)') is null
     and exists (select 1 from public.sonar_saved_research where share_token is not null) then
    raise exception 'A public link exists now: decide with its owner before changing the rule' using errcode = 'P0001';
  end if;
end $$;
alter table public.profiles alter column privacy_show_trades set default false;
alter table public.profile_trade_notes alter column is_public set default false;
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
    from public.profiles p where p.id = p_user_id and p.is_disabled is not true and p.deleted_at is null
  ), false);
$$;

-- 2. The second sign-in step. An account without one, and a signed-out reader, are unaffected.
create or replace function public.second_step_done()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or not exists (
    select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified');
$$;
revoke all on function public.second_step_done() from public, anon;
grant execute on function public.second_step_done() to authenticated, service_role;

-- 3. Sonar research keeps whose it is. A council's research never turns into personal research, and a
--    council is not deleted while it has any, or while it is active.
alter table public.sonar_queries drop constraint if exists sonar_queries_org_id_fkey;
alter table public.sonar_queries add constraint sonar_queries_org_id_fkey
  foreign key (org_id) references public.organizations(id) on delete restrict;
alter table public.sonar_research_runs drop constraint if exists sonar_research_runs_org_id_fkey;
alter table public.sonar_research_runs add constraint sonar_research_runs_org_id_fkey
  foreign key (org_id) references public.organizations(id) on delete restrict;
alter table public.sonar_saved_research
  add column if not exists org_id uuid,
  add column if not exists data_scope text;
alter table public.sonar_saved_research drop constraint if exists sonar_saved_research_org_id_fkey;
alter table public.sonar_saved_research add constraint sonar_saved_research_org_id_fkey
  foreign key (org_id) references public.organizations(id) on delete restrict;
create index if not exists sonar_saved_research_org on public.sonar_saved_research (org_id) where org_id is not null;

create or replace function public.council_archived_first()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.is_active is not false then
    raise exception 'Archive the council before deleting it' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists council_archived_first on public.organizations;
create trigger council_archived_first before delete on public.organizations
  for each row execute function public.council_archived_first();

create or replace function public.sonar_run_scope(p_run uuid, out org uuid, out scope text)
language sql volatile security definer set search_path = ''
as $$
  -- No row for a run that does not exist. 'unknown' for one that does not say.
  select r.org_id, case when r.org_id is not null then 'organization_private'
      when r.attachment_name is not null then 'user_private'
      else coalesce(r.report -> 'dataScope' ->> 'scope', 'unknown') end
  from public.sonar_research_runs r where r.id = p_run;
$$;

-- A run stays where it was made and never becomes less private. A follow-up belongs to the same person,
-- and council work is followed only inside that council.
create or replace function public.sonar_run_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  p record;
  now_scope text := coalesce(new.report -> 'dataScope' ->> 'scope', 'unknown');
begin
  if tg_op = 'UPDATE' then
    if old.org_id is not null and new.org_id is distinct from old.org_id then
      raise exception 'Council research stays in its council' using errcode = '42501';
    end if;
    if old.org_id is null and new.org_id is not null then
      raise exception 'Personal research stays personal' using errcode = '42501';
    end if;
    if old.user_id is not null and new.user_id is distinct from old.user_id then
      raise exception 'Research stays with its author' using errcode = '42501';
    end if;
    if old.attachment_name is not null and new.attachment_name is null
       or (now_scope = 'public' and coalesce(old.report -> 'dataScope' ->> 'scope', 'unknown') <> 'public') then
      raise exception 'Research does not become less private' using errcode = '42501';
    end if;
  end if;
  if new.parent_run_id is not null
     and (tg_op = 'INSERT' or new.parent_run_id is distinct from old.parent_run_id) then
    select r.user_id, s.org, s.scope into p
      from public.sonar_research_runs r, public.sonar_run_scope(r.id) s where r.id = new.parent_run_id;
    -- One answer for "does not exist" and "is not yours".
    if not found or p.user_id is null or p.user_id is distinct from new.user_id then
      raise exception 'That earlier research was not found' using errcode = '42501';
    end if;
    if p.org is not null and p.org is distinct from new.org_id then
      raise exception 'Council research stays in its council' using errcode = '42501';
    end if;
    if p.org is null and new.org_id is not null and p.scope <> 'public' then
      raise exception 'Personal research stays personal' using errcode = '42501';
    end if;
    if new.org_id is null and p.scope <> 'public' and now_scope = 'public' then
      raise exception 'Research does not become less private' using errcode = '42501';
    end if;
    if new.org_id is not null and not exists (select 1 from public.org_members m
         where m.org_id = new.org_id and m.user_id = new.user_id and m.is_active) then
      raise exception 'Only an active member continues council research' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists sonar_run_guard on public.sonar_research_runs;
create trigger sonar_run_guard before insert or update on public.sonar_research_runs
  for each row execute function public.sonar_run_guard();

-- Saved work carries the scope of its run from the moment it is saved.
drop trigger if exists sonar_share_guard on public.sonar_saved_research;
update public.sonar_saved_research s set
  org_id = (select x.org from public.sonar_run_scope(s.run_id) x),
  data_scope = case when s.run_id is null and s.kind = 'ping' then 'user_private'
                    else coalesce((select x.scope from public.sonar_run_scope(s.run_id) x), 'unknown') end
  where s.data_scope is null;
alter table public.sonar_saved_research alter column data_scope set default 'unknown';
alter table public.sonar_saved_research alter column data_scope set not null;

-- 4. A public link. The one question behind it, asked when it is made and every time it is opened: is
--    this the person's own finished research, made in Personal, from public data only, and recorded so by
--    the server under the current rule? What else the account may open is not asked.
create or replace function public.sonar_run_public(p_run uuid, p_owner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.sonar_research_runs r
    where r.id = p_run and r.user_id = p_owner and r.org_id is null and r.attachment_name is null
      and r.status in ('complete', 'partial')
      and r.report -> 'dataScope' ->> 'scope' = 'public'
      and r.report -> 'dataScope' ->> 'context' = 'personal'
      and r.report -> 'dataScope' -> 'reasons' = '[]'::jsonb
      and r.report -> 'dataScope' -> 'rule' >= '2'::jsonb
      and jsonb_typeof(r.report -> 'dataScope' -> 'rule') = 'number'
      and (r.parent_run_id is null or exists (
        select 1 from public.sonar_research_runs q where q.id = r.parent_run_id and q.user_id = r.user_id
          and q.org_id is null and q.attachment_name is null and q.report -> 'dataScope' ->> 'scope' = 'public')));
$$;
-- The same for the caller's own run. Someone else's run and one that does not exist answer alike.
create or replace function public.sonar_run_publishable(p_run uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and public.second_step_done() and public.sonar_run_public(p_run, auth.uid());
$$;

create or replace function public.sonar_share_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r record; owner uuid;
begin
  if tg_op = 'INSERT' then
    new.org_id := null; new.data_scope := 'user_private';
    if new.run_id is not null or new.kind = 'research' then
      select q.user_id into owner from public.sonar_research_runs q where q.id = new.run_id;
      if owner is null or owner is distinct from new.user_id then
        raise exception 'Only your own research can be saved' using errcode = '42501';
      end if;
      select * into r from public.sonar_run_scope(new.run_id);
      new.org_id := r.org; new.data_scope := r.scope;
    end if;
  elsif new.user_id is distinct from old.user_id or new.org_id is distinct from old.org_id
     or new.data_scope is distinct from old.data_scope or new.kind is distinct from old.kind
     or new.snapshot is distinct from old.snapshot or new.question is distinct from old.question
     or (new.run_id is distinct from old.run_id and new.run_id is not null) then
    raise exception 'A saved answer stays as it was saved' using errcode = '42501';
  end if;
  if new.collection_id is not null and not exists (
       select 1 from public.sonar_research_collections c where c.id = new.collection_id and c.user_id = new.user_id) then
    raise exception 'Choose one of your own folders' using errcode = '42501';
  end if;
  if new.share_token is null then
    new.shared_at := null;
  elsif tg_op = 'INSERT' or new.share_token is distinct from old.share_token then
    if new.run_id is null or new.data_scope <> 'public' or not public.sonar_run_public(new.run_id, new.user_id) then
      raise exception 'Only Personal research made from public data can be shared by link' using errcode = '42501';
    end if;
    -- The key and the date are made here, whatever was sent, so an old link is never revived or extended.
    new.share_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    new.shared_at := now();
  else
    new.shared_at := old.shared_at; -- the 90 days start once per link
  end if;
  return new;
end $$;
create trigger sonar_share_guard before insert or update on public.sonar_saved_research
  for each row execute function public.sonar_share_guard();

-- Read by anyone with the link. The words come from the run the server stored, never from the saved copy,
-- which its owner's browser wrote. `verified` tells the page so.
drop function if exists public.sonar_shared_research(text);
create function public.sonar_shared_research(p_token text)
returns table (question text, title text, depth text, snapshot jsonb, shared_at timestamptz, saved_at timestamptz, verified boolean)
language sql stable security definer set search_path = ''
as $$
  select r.question, coalesce(nullif(r.report ->> 'headline', ''), r.question), r.depth,
    jsonb_strip_nulls(jsonb_build_object(
      'question', r.question, 'headline', r.report -> 'headline',
      'summary', coalesce(nullif(r.report ->> 'summary', ''), r.report -> 'executiveConclusion' ->> 'text'),
      'depth', r.depth, 'answeredAt', r.created_at,
      'takeaways', (select coalesce(jsonb_agg(coalesce(x ->> 'text', x #>> '{}') order by n), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(r.report -> 'takeaways') = 'array'
          then r.report -> 'takeaways' else '[]'::jsonb end) with ordinality t(x, n) where n <= 5),
      'sources', (select coalesce(jsonb_agg(jsonb_build_object('name', x ->> 'title',
          'url', case when x ->> 'url' ~ '^https?://' then x ->> 'url' end) order by n), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(r.report -> 'evidence') = 'array'
          then r.report -> 'evidence' else '[]'::jsonb end) with ordinality t(x, n) where n <= 40))),
    s.shared_at, s.created_at, true
  from public.sonar_saved_research s
  join public.sonar_research_runs r on r.id = s.run_id
  join public.profiles p on p.id = s.user_id and p.is_disabled is not true and p.deleted_at is null
  where p_token ~ '^[0-9a-f]{64}$' and s.share_token = p_token
    and s.shared_at > now() - interval '90 days' and s.shared_at <= now()
    and s.data_scope = 'public' and s.org_id is null and public.sonar_run_public(r.id, s.user_id)
  limit 1
$$;
revoke all on function public.sonar_shared_research(text), public.sonar_run_publishable(uuid) from public, anon, authenticated;
grant execute on function public.sonar_shared_research(text) to anon, authenticated, service_role;
grant execute on function public.sonar_run_publishable(uuid) to authenticated, service_role;

-- 5. Reading: council research only while an active member. What cannot be placed is not shown.
create or replace function public.sonar_run_readable(p_run uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.sonar_research_runs r
    where r.id = p_run and r.user_id = auth.uid()
      and (r.org_id is null or r.org_id in (select public.auth_org_ids())));
$$;
revoke all on function public.sonar_run_readable(uuid) from public, anon;
grant execute on function public.sonar_run_readable(uuid) to authenticated, service_role;
drop policy if exists "council research needs membership" on public.sonar_research_runs;
create policy "council research needs membership" on public.sonar_research_runs as restrictive for all
  to authenticated using (org_id is null or org_id in (select public.auth_org_ids()));
drop policy if exists "council research needs membership" on public.sonar_queries;
create policy "council research needs membership" on public.sonar_queries as restrictive for all
  to authenticated using (org_id is null or org_id in (select public.auth_org_ids()));
drop policy if exists "council research needs membership" on public.sonar_saved_research;
create policy "council research needs membership" on public.sonar_saved_research as restrictive for all
  to authenticated
  using ((org_id is null and data_scope <> 'unknown' or org_id in (select public.auth_org_ids()) or
          (org_id is null and run_id is not null and public.sonar_run_readable(run_id))))
  with check (org_id is null or org_id in (select public.auth_org_ids()));
revoke insert, update, delete, truncate on public.sonar_research_runs, public.sonar_queries, public.sonar_threads
  from anon, authenticated;
revoke truncate on public.sonar_saved_research, public.sonar_research_collections from anon, authenticated;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('sonar_run_scope', 'sonar_run_public', 'sonar_run_guard', 'sonar_share_guard', 'council_archived_first') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
commit;
```

**Part B, step 1: the list, and what is not a table.** The list says for each table, view, function and
file bucket whether the second step is needed. People decide it, in `docs/security/protected-resources.json`;
the lines between the two marks are written from that file by `node scripts/protected-resources.mjs --write`.

| In the list | Reading with only a password          | Changing with only a password |
| ----------- | ------------------------------------- | ----------------------------- |
| `private`   | no                                    | no                            |
| `drafts`    | only the published rows               | no                            |
| `posts`     | yes, every row is published by design | no                            |
| `public`    | yes                                   | no rule accepts a change      |
| `server`    | never from a browser                  | never from a browser          |

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
create table if not exists public.protected_resources (
  kind text not null check (kind in ('table', 'view', 'function', 'bucket')),
  name text not null,
  access text not null check (access in ('private', 'drafts', 'posts', 'public', 'server', 'personal', 'helper')),
  public_rows text,
  primary key (kind, name),
  check ((access = 'drafts') = (public_rows is not null))
);
alter table public.protected_resources enable row level security;
revoke all on public.protected_resources from public, anon, authenticated;
delete from public.protected_resources;
-- list: start
insert into public.protected_resources select 'table', x, 'private' from regexp_split_to_table('account_deletion_log active_copies activity_breadcrumbs alerts alpaca_accounts alpaca_transfers
  analysis_sessions api_keys api_usage_daily auto_invest_rules backtest_results bank_connections
  brokerage_accounts capitol_signal_rules community_session_rsvps community_topic_follows
  competition_org_entries content_reports conversations copy_requests copy_trade_subscriptions debrief_items
  echo_saved_articles echo_subscriptions echo_writer_applications elo_transactions email_verification_codes
  ezanaql_saved_reports friend_requests help_article_feedback help_article_reads market_city_subscriptions
  messages ml_content_rankings mock_portfolios mock_theses mock_trades monthly_portfolio_perf
  notification_delivery_log onboarding_task_completions org_advisor_oversight org_alumni_records
  org_applicant_scores org_applicants org_application_forms org_assignment_assignees
  org_assignment_attachments org_assignment_comments org_assignment_submissions org_assignment_templates
  org_assignments org_audit_log org_cohorts org_competition_badges org_coverage_lineage
  org_cross_desk_approval org_desk_config org_desk_meeting org_direct_messages
  org_dossier_deliverable_versions org_dossier_deliverables org_dossier_members org_dossier_requirement_sets
  org_dossier_reviews org_dossier_revisions org_dossier_viewer_state org_event_deliverables org_events
  org_flag_attachments org_flag_evidence org_flag_messages org_flag_outcome org_flag_response
  org_fund_config org_fund_snapshots org_governance_settings org_grade_changes org_grades org_ic_meetings
  org_interest_aggregates org_invites org_ips_rules org_ips_violations org_learning_assignments
  org_learning_content org_meeting_attendees org_meeting_deliverables org_meeting_sentiment
  org_meeting_votes org_meetings org_member_permissions org_member_rating org_members org_mentions
  org_notification_preferences org_onboarding_tasks org_pitch_deliverables org_pitch_discussion_messages
  org_pitch_hindsight org_pitch_model org_pitch_signoff org_pitch_stage_history org_pitch_stage_transition
  org_pitch_templates org_pitch_votes org_pitches org_position_flags org_position_threads org_positions
  org_posts org_rating_categories org_rating_transactions org_rating_weights org_reactions org_recognition
  org_recorder_integrations org_reports org_research_attachments org_research_collections
  org_research_comments org_research_dossiers org_research_methodology org_research_notes
  org_research_templates org_research_versions org_role_changes org_sector_coverage org_sonar_allocations
  org_sonar_budget org_sonar_report_comments org_sonar_report_versions org_sonar_reports org_tasks
  org_team_portfolios org_teams org_vote_results partner_badges partner_payout_accounts partner_payouts
  partners persona_responses pitch_announcements pitch_competition_config pitch_consent_audit
  pitch_deliverables pitch_join_requests pitch_judges pitch_results pitch_room_judges pitch_rooms
  pitch_rounds pitch_rubric_criteria pitch_score_summaries pitch_scores pitch_sponsors pitch_talent_optin
  pitch_team_members pitch_teams plaid_accounts plaid_holdings plaid_items plaid_transactions
  portfolio_balance_snapshots portfolio_connections portfolio_holdings portfolio_position_snapshots
  portfolio_transactions portfolio_value_snapshots post_saves profile_trade_notes profiles
  push_subscriptions quant_backtest_presets quant_backtest_runs quant_experiments quant_factor_studies
  quant_pair_scans quant_paper_deployments quant_paper_equity quant_paper_events quant_paper_orders
  quant_paper_portfolios quant_paper_positions quant_paper_signals quant_strategies quant_strategy_versions
  quant_validation_runs sentinel_reports smart_watchlist_events smart_watchlist_rules snaptrade_accounts
  snaptrade_connections sonar_queries sonar_research_collections sonar_research_runs sonar_saved_research
  sonar_threads strategy_leaderboard trade_history unified_accounts unified_positions unified_transactions
  user_blocks user_boards user_course_bookmarks user_course_progress user_daily_quests user_event_watches
  user_interest_profiles user_learning_badges user_learning_streaks user_login_history user_notifications
  user_portfolios user_profiles user_rewards user_segments user_similarity_cache user_strategies
  user_track_progress user_trade_bookmarks user_trades user_watchlist_items user_watchlist_notes
  user_watchlists watchlists xp_transactions', '\s+') x;
insert into public.protected_resources select 'table', x, 'server' from regexp_split_to_table('adb_ingest_state admin_users alpaca_events anonymous_breadcrumbs api_access_requests api_request_log
  company_contract_award_facts company_contract_history company_contract_top_awards
  company_disclosure_ingest company_disclosures competitive_products congress_bill_actions
  congress_bill_subjects congress_bills congress_committee_members congress_committees
  congress_ingest_issues congress_meetings congress_members congress_trades congress_trades_snapshot
  congress_votes congressional_trades congressional_trades_cache contractor_recipients
  contractor_ticker_prefixes contractor_tickers corporate_entity_relationships
  country_indicator_observations country_indicator_revisions country_indicator_series country_scores_raw
  cron_locks crowd_forecasts data_subject_requests device_push_tokens dimension_metric_map
  earnings_transcript_analysis earnings_transcripts echo_article_chunks empire_countries
  empire_dimension_scores empire_dimensions empire_indicators empire_rankings empire_snapshot_scores
  empire_snapshots export_control_entries export_control_rules eyes_assignee_aliases
  eyes_chokepoint_transits eyes_chokepoints eyes_ingest_state eyes_night_lights eyes_patents
  eyes_port_activity eyes_ports eyes_regions eyes_series eyes_series_obs failed_jobs fec_candidate_donors
  fec_candidate_outside fec_candidate_totals filer_style_overrides filer_style_patterns funnel_events
  fx_monthly gov_contract_agency_rollup gov_contract_award_analyses gov_contract_coverage
  gov_contract_recent_awards gov_contract_recipient_rollup help_article_views help_search_events
  hosted_competition_accounts hosted_competition_announcements hosted_competition_assignments
  hosted_competition_audit_log hosted_competition_cash_ledger hosted_competition_cohosts
  hosted_competition_corporate_actions hosted_competition_divisions hosted_competition_fills
  hosted_competition_holdings hosted_competition_integrity_flags hosted_competition_invites
  hosted_competition_orders hosted_competition_participants hosted_competition_rule_versions
  hosted_competition_standings hosted_competition_team_members hosted_competition_teams
  hosted_competition_valuations hosted_competitions house_bq_sync_log house_disclosure_coverage
  house_disclosure_filings house_trades industry_associations ingest_progress ingest_runs
  institution_registry institutional_holdings_cache landing_demo_cache lighthouse_observations
  lobbying_client_tickers lobbying_constants lobbying_contribution_ingest_state lobbying_contribution_items
  lobbying_contribution_reports lobbying_filings lobbying_ingest_state lobbying_topic_ingest login_attempts
  macro_ingest_state market_city_news_provider_state market_last_prices marketing_subscribers
  ml_model_registry news_poll_state newsletter_subscribers oecd_series_coverage oecd_series_observations
  ofac_actions ops_gates org_applicant_interviewers partner_applications partner_invites pending_plaid_syncs
  personas pitch_talent_flags platform_feedback politician_annual_performance polymarket_market_index
  prediction_market_index prediction_market_snapshots price_data_cache query_embedding_cache rag_eval_runs
  rag_request_timings rag_zero_results rate_limit_buckets reddit_post_log reddit_subreddit_config
  sanctions_aliases sanctions_entries sanctions_identifiers sanctions_links sanctions_listing_dates
  sanctions_news sec_13f_backfill_days sec_13f_backfill_filers sec_13f_backfill_quarters
  sec_13f_effective_filings sec_13f_holdings sec_activist_positions sec_cusip_map sec_etf_funds
  sec_etf_holdings sec_exec_comp sec_filings sec_fundamentals sec_insider_transactions security_audit_log
  senate_disclosure_coverage senate_disclosure_filings senate_trades snaptrade_account_sync_state
  snaptrade_brokerages_cache snaptrade_users sonar_cache sonar_engine_configs sonar_entity_aliases
  sonar_exemplars sonar_exemplary_briefs sonar_learning_audit sonar_learning_evaluations
  sonar_learning_events sonar_learning_lessons sonar_learning_snapshots sonar_mode_events
  sonar_research_evaluations sonar_research_events sonar_research_feedback sonar_research_memory
  sonar_research_relationships sonar_validation_results sonar_validation_runs stripe_events ticker_sectors
  titans_13f_filers titans_13f_positions titans_snapshots ucdp_ged_events usaspending_award_transaction_sync
  usaspending_contract_awards usaspending_contract_transactions user_activity_stats waitlist whale_moves
  whispers_radar_domains whispers_radar_observations whispers_wiki_pageviews whispers_wiki_topics
  protected_resources', '\s+') x;
insert into public.protected_resources select 'table', x, 'public' from regexp_split_to_table('adb_kidb_values badge_definitions badges community_events community_narratives community_pulse_snapshots
  community_sessions community_topics company_industry competition_participants competitions
  corporate_actions council_elo council_elo_transactions courses dataset_snapshots demo_investor_positions
  echo_article_coauthors empire_ingest_log federal_toptier_agencies fx_daily_rates help_center_articles
  industries industry_companies industry_facilities industry_metrics industry_risks industry_stage_links
  industry_stages kairos_commodity_cache_status kairos_commodity_prices kairos_correlations
  kairos_geopolitical_events leaderboard_snapshots macro_countries macro_indicators macro_series_values
  market_city_news_articles market_city_news_matches market_daily_bars market_instruments
  news_articles_cache organizations plaid_securities platform_changelog_entries platform_return_aggregates
  politician_realized_returns politician_realized_trades quant_universe sanctions_intl_entries
  sec_registrant_successions user_elo', '\s+') x;
insert into public.protected_resources select 'table', x, 'posts' from regexp_split_to_table('community_posts council_fund_metrics creator_call_votes creator_calls echo_article_comments
  echo_article_likes echo_article_sentiment echo_article_status echo_series poll_votes post_convictions
  post_likes user_follows', '\s+') x;
insert into public.protected_resources values ('table', 'course_videos', 'drafts', 'status = ''ready''');
insert into public.protected_resources values ('table', 'echo_articles', 'drafts', 'article_status = ''published''');
insert into public.protected_resources values ('table', 'pitch_competitions', 'drafts', 'is_public');
insert into public.protected_resources select 'view', x, 'public' from regexp_split_to_table('public_profiles country_dimension_scores country_dimension_scores_mat echo_article_engagement_counts
  post_conviction_stats', '\s+') x;
insert into public.protected_resources select 'function', x, 'helper' from regexp_split_to_table('auth_can_grant_right auth_can_revoke_right auth_direct_report_ids auth_executive_org_ids
  auth_manager_org_ids auth_member_ids auth_org_ids auth_pitch_participant_comp_ids
  auth_targeted_assignment_ids auth_team_ids council_owns note_gone org_dossier_insider org_dossier_readable
  org_member_holds_right org_sonar_is_reviewer org_sonar_report_readable org_sonar_report_visible
  org_upload_removable pitch_member_ok second_step_done sonar_run_readable', '\s+') x;
insert into public.protected_resources select 'function', x, 'public' from regexp_split_to_table('community_leaderboard community_page_stats community_top_contributors help_center_trending
  org_for_email_domain profile_allows profile_follower_count quant_dataset_stats quant_universe_daily_closes
  quant_universe_month_ends sonar_shared_research thirteen_f_filing_progress', '\s+') x;
insert into public.protected_resources select 'function', x, 'personal' from regexp_split_to_table('community_session_rsvp community_sessions_list my_quick_step_progress org_meeting_ballot_counts
  org_pitch_ballot_counts sonar_run_publishable', '\s+') x;
insert into public.protected_resources select 'bucket', x, 'public' from regexp_split_to_table('avatars congress-photos', '\s+') x;
insert into public.protected_resources select 'bucket', x, 'private' from regexp_split_to_table('org-uploads pitch-deliverables org-dossiers', '\s+') x;
insert into public.protected_resources select 'table', 'organization_licences', 'server' where to_regclass('public.organization_licences') is not null;
insert into public.protected_resources select 'table', 'sonar_model_attempts', 'server' where to_regclass('public.sonar_model_attempts') is not null;
insert into public.protected_resources select 'table', 'sonar_model_controls', 'server' where to_regclass('public.sonar_model_controls') is not null;
insert into public.protected_resources select 'table', 'sonar_model_leases', 'server' where to_regclass('public.sonar_model_leases') is not null;
insert into public.protected_resources select 'table', 'sonar_model_runs', 'server' where to_regclass('public.sonar_model_runs') is not null;
-- list: end

-- Files: every bucket except the two public ones, so a new bucket starts closed.
drop policy if exists "second sign-in step" on storage.objects;
drop policy if exists "second sign-in step: read" on storage.objects;
create policy "second sign-in step: read" on storage.objects as restrictive for select to authenticated
  using (bucket_id in ('avatars', 'congress-photos') or (select public.second_step_done()));
drop policy if exists "second sign-in step: add" on storage.objects;
create policy "second sign-in step: add" on storage.objects as restrictive for insert to authenticated
  with check ((select public.second_step_done()));
drop policy if exists "second sign-in step: update" on storage.objects;
create policy "second sign-in step: update" on storage.objects as restrictive for update to authenticated
  using ((select public.second_step_done()));
drop policy if exists "second sign-in step: delete" on storage.objects;
create policy "second sign-in step: delete" on storage.objects as restrictive for delete to authenticated
  using ((select public.second_step_done()));

-- Functions that read past the row rules and answer about the caller ask for the step themselves. Each is
-- as it is on production, plus that one condition.
create or replace function public.org_pitch_ballot_counts(p_pitch_ids uuid[])
 RETURNS TABLE(pitch_id uuid, received integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.pitch_id, count(*)::int as received
  from public.org_pitch_votes v
  join public.org_pitches p on p.id = v.pitch_id
  where v.pitch_id = any (p_pitch_ids)
    and coalesce(v.recused, false) = false
    and p.org_id in (select public.auth_org_ids())
    and public.second_step_done()
  group by v.pitch_id;
$function$;

create or replace function public.org_meeting_ballot_counts(p_meeting_ids uuid[])
 RETURNS TABLE(meeting_id uuid, received integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.meeting_id, count(*)::int as received
  from public.org_meeting_votes v
  where v.meeting_id = any (p_meeting_ids)
    and v.org_id in (select public.auth_org_ids())
    and public.second_step_done()
  group by v.meeting_id;
$function$;

create or replace function public.my_quick_step_progress()
 RETURNS TABLE(near_award_trades integer, measured integer, avg_ret_pct numeric, hit_rate numeric, earned boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with t as (
    select upper(u.ticker) as ticker, lower(u.type) as side, u.trade_date::date as d
    from unified_transactions u
    where u.user_id = auth.uid()
      and lower(u.type) in ('buy', 'sell')
      and coalesce(u.ticker, '') <> ''
      and u.trade_date >= current_date - 730
  ),
  near as (
    select t.* from t
    where exists (
      select 1 from mv_contract_award_tickers a
      where a.ticker = t.ticker and a.action_date between t.d - 30 and t.d + 30
        and a.action_date <= current_date
    )
  ),
  r as (
    select n.*,
      (select (p30.close::numeric / nullif(p0.close::numeric, 0) - 1)
              * (case when n.side = 'buy' then 1 else -1 end) * 100
       from (select date, close from price_data_cache p
             where p.ticker = n.ticker and p.date between n.d and n.d + 6
             order by p.date limit 1) p0
       join lateral (select close from price_data_cache p
                     where p.ticker = n.ticker and p.date between p0.date + 30 and p0.date + 37
                     order by p.date limit 1) p30 on true) as ret
    from near n
  )
  select count(*)::int,
         count(ret)::int,
         round(avg(ret), 2),
         round(avg(case when ret > 0 then 1.0 when ret is not null then 0 end), 3),
         quick_step_earned(count(ret)::int,
                           avg(case when ret > 0 then 1.0 when ret is not null then 0 end),
                           avg(ret))
  from r
  where auth.uid() is not null and public.second_step_done();
$function$;

create or replace function public.community_session_rsvp(p_session uuid, p_going boolean)
 RETURNS TABLE(going boolean, rsvp_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_s community_sessions%rowtype;
  v_count bigint;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.second_step_done() then raise exception 'second_step_required' using errcode = '42501'; end if;
  -- Lock the session row so concurrent RSVPs cannot overrun capacity.
  select * into v_s from community_sessions where id = p_session for update;
  if not found then raise exception 'session_not_found'; end if;
  if p_going then
    if v_s.status <> 'scheduled' then raise exception 'session_cancelled'; end if;
    if v_s.starts_at <= now() then raise exception 'session_started'; end if;
    if v_s.capacity is not null then
      select count(*) into v_count from community_session_rsvps
        where session_id = p_session and user_id <> v_uid;
      if v_count >= v_s.capacity then raise exception 'session_full'; end if;
    end if;
    insert into community_session_rsvps (session_id, user_id) values (p_session, v_uid)
      on conflict do nothing;
  else
    delete from community_session_rsvps where session_id = p_session and user_id = v_uid;
  end if;
  return query select
    exists (select 1 from community_session_rsvps where session_id = p_session and user_id = v_uid),
    (select count(*) from community_session_rsvps where session_id = p_session);
end;
$function$;

create or replace function public.community_sessions_list(p_scope text DEFAULT 'upcoming'::text, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, title text, description text, session_type text, starts_at timestamp with time zone, ends_at timestamp with time zone, timezone text, capacity integer, join_url text, status text, rsvp_count bigint, my_rsvp boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.id, s.title, s.description, s.session_type, s.starts_at, s.ends_at, s.timezone,
    s.capacity,
    -- The join link is shown only to registered members.
    case when exists (select 1 from community_session_rsvps r where r.session_id = s.id and r.user_id = auth.uid())
      then s.join_url end,
    s.status,
    (select count(*) from community_session_rsvps r where r.session_id = s.id),
    exists (select 1 from community_session_rsvps r where r.session_id = s.id and r.user_id = auth.uid())
  from community_sessions s
  where auth.uid() is not null and public.second_step_done()
    and case when p_scope = 'past'
      then coalesce(s.ends_at, s.starts_at) < now()
      else coalesce(s.ends_at, s.starts_at) >= now() end
  order by case when p_scope = 'past' then null else s.starts_at end asc nulls last,
           s.starts_at desc
  limit least(greatest(p_limit, 1), 50);
$function$;

-- What does not match the list, both ways. Also the watch for anything new: a table, view, function or
-- bucket nobody has classified is reported whatever its rules look like.
create or replace function public.second_step_gaps()
returns table (kind text, name text, access text, problem text)
language sql stable security definer set search_path = ''
as $$
  with pol as materialized (
    select p.tablename::text as t, p.policyname::text as n, p.cmd, p.permissive,
      p.roles && array['public', 'authenticated']::name[] as people,
      coalesce(p.qual, p.with_check, '') || ' ' || coalesce(p.with_check, '') as body,
      coalesce(p.qual, '(auth.role() = ''service_role''::text)') <> '(auth.role() = ''service_role''::text)'
        or coalesce(p.with_check, '(auth.role() = ''service_role''::text)') <> '(auth.role() = ''service_role''::text)' as opens
    from pg_catalog.pg_policies p where p.schemaname = 'public'
  ), sums as materialized (
    select t,
      bool_or(permissive = 'PERMISSIVE' and people and opens) as opened,
      bool_or(permissive = 'PERMISSIVE' and people and opens and cmd <> 'SELECT') as writable,
      bool_or(permissive = 'PERMISSIVE' and people and cmd = 'SELECT' and body ~ 'auth[._]') as personal,
      count(*) filter (where asks and (n, cmd) = ('second sign-in step', 'ALL')) as whole,
      count(*) filter (where asks and (n, cmd) in (('second sign-in step: add', 'INSERT'),
        ('second sign-in step: update', 'UPDATE'), ('second sign-in step: delete', 'DELETE'))) as changes,
      count(*) filter (where asks and (n, cmd) = ('second sign-in step: read', 'SELECT')) as reads
    from (select pol.*, permissive = 'RESTRICTIVE' and people and body ~ 'second_step_done' as asks from pol) x group by t
  ), tab as (
    select c.relname::text as t, c.relrowsecurity as rls, coalesce(s.opened, false) as opened,
      coalesce(s.writable, false) as writable, coalesce(s.personal, false) as personal,
      coalesce(s.whole, 0) as whole, coalesce(s.changes, 0) as changes, coalesce(s.reads, 0) as reads
    from pg_catalog.pg_class c left join sums s on s.t = c.relname
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  )
  select 'table', coalesce(tab.t, r.name), r.access, case
      when r.name is null then 'not in the list'
      when tab.t is null then 'not in the database'
      when not tab.rls then 'row rules are off'
      when r.access = 'server' and tab.opened then 'open to people, listed as server only'
      when r.access = 'public' and tab.writable then 'accepts changes, listed as public'
      when r.access = 'public' and tab.personal then 'has personal rows, listed as public'
      when r.access = 'private' and whole < 1 or r.access = 'posts' and changes < 3
        or r.access = 'drafts' and (changes < 3 or tab.reads < 1) then 'rule missing' end
    from tab full join (select * from public.protected_resources x where x.kind = 'table') r on r.name = tab.t
    where r.name is null or tab.t is null or not tab.rls or r.access = 'server' and tab.opened
      or r.access = 'public' and (tab.writable or tab.personal) or r.access = 'private' and whole < 1
      or r.access = 'posts' and changes < 3 or r.access = 'drafts' and (changes < 3 or tab.reads < 1)
  union all
  select 'view', c.relname::text, null, 'not in the list'
    from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
      and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))
      and not exists (select 1 from public.protected_resources x where x.kind = 'view' and x.name = c.relname)
  union all
  select distinct 'function', p.proname::text, r.access,
      case when r.name is null then 'not in the list' else 'does not ask for the second step' end
    from pg_catalog.pg_proc p left join public.protected_resources r on r.kind = 'function' and r.name = p.proname
    where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
      and (r.name is null or r.access = 'personal' and p.prosrc !~ 'second_step_done')
  union all
  select 'bucket', coalesce(b.id, r.name), r.access,
      case when r.name is null then 'not in the list' else 'public, listed as private' end
    from storage.buckets b left join public.protected_resources r on r.kind = 'bucket' and r.name = b.id
    where r.name is null or r.access = 'private' and b.public
  union all
  select 'bucket', 'storage.objects', null, 'rule missing' where (select count(*) from pg_catalog.pg_policies p
    where p.schemaname = 'storage' and p.tablename = 'objects' and p.permissive = 'RESTRICTIVE'
      and p.policyname like 'second sign-in step: %') < 4
  order by 1, 2;
$$;
revoke all on function public.second_step_gaps() from public, anon, authenticated;
drop function if exists public.second_step_missing();
commit;
```

Look at the list before going on. Every line must say `rule missing`. Anything else is a table, view or
function nobody has decided about: stop, decide, and add it to the list first.

```sql
select problem, count(*) as resources, string_agg(name, ', ') filter (where problem <> 'rule missing') as names
from public.second_step_gaps() group by 1;
```

**Part B, step 2: 25 tables at a time, from the list.** Each run locks 25 tables for a moment. Run it again
until the query under it says 0. Stopping half way is safe, every finished table keeps its rule, but SQL 7
is then **not finished**: write "incomplete" and the number left in `CHANGE_REGISTER.md`.

```sql
do $$
declare t record; c text;
begin
  perform set_config('lock_timeout', '3s', true), set_config('statement_timeout', '30s', true);
  for t in select g.name, g.access, r.public_rows from public.second_step_gaps() g
           join public.protected_resources r on r.kind = 'table' and r.name = g.name
           where g.kind = 'table' and g.problem = 'rule missing' limit 25 loop
    if t.access = 'private' then
      execute format('drop policy if exists "second sign-in step" on public.%I', t.name);
      execute format('create policy "second sign-in step" on public.%I as restrictive for all to authenticated
        using ((select public.second_step_done())) with check ((select public.second_step_done()))', t.name);
      continue;
    end if;
    foreach c in array array['read', 'add', 'update', 'delete'] loop
      execute format('drop policy if exists "second sign-in step: %s" on public.%I', c, t.name);
    end loop;
    if t.access = 'drafts' then
      execute format('create policy "second sign-in step: read" on public.%I as restrictive for select to authenticated
        using ((%s) or (select public.second_step_done()))', t.name, t.public_rows);
    end if;
    execute format('create policy "second sign-in step: add" on public.%I as restrictive for insert to authenticated
      with check ((select public.second_step_done()))', t.name);
    foreach c in array array['update', 'delete'] loop
      execute format('create policy "second sign-in step: %s" on public.%I as restrictive for %s to authenticated
        using ((select public.second_step_done()))', c, t.name, c);
    end loop;
  end loop;
end $$;
```

```sql
select count(*) as still_to_do from public.second_step_gaps();
```

## Check

Expect `false`, `false`, 0, 0, then `O 23` (the sharing rule is on, for new and changed rows), `O 23` for
research runs, `O 11` for councils, and 0.

```sql
select (select column_default from information_schema.columns where table_schema = 'public'
          and table_name = 'profiles' and column_name = 'privacy_show_trades') as journal_default,
       (select column_default from information_schema.columns where table_schema = 'public'
          and table_name = 'profile_trade_notes' and column_name = 'is_public') as note_default,
       (select count(*) from public.profiles where privacy_show_trades) as switch_on,
       (select count(*) from public.sonar_saved_research where share_token is not null
          and not public.sonar_run_public(run_id, user_id)) as wrong_links,
       (select string_agg(t.tgenabled::text || ' ' || t.tgtype, ',') from pg_trigger t where t.tgrelid = 'public.sonar_saved_research'::regclass
          and t.tgfoid = 'public.sonar_share_guard()'::regprocedure and not t.tgisinternal) as sharing_rule,
       (select string_agg(t.tgenabled::text || ' ' || t.tgtype, ',') from pg_trigger t where t.tgrelid = 'public.sonar_research_runs'::regclass
          and t.tgfoid = 'public.sonar_run_guard()'::regprocedure and not t.tgisinternal) as research_rule,
       (select string_agg(t.tgenabled::text || ' ' || t.tgtype, ',') from pg_trigger t where t.tgrelid = 'public.organizations'::regclass
          and t.tgfoid = 'public.council_archived_first()'::regprocedure and not t.tgisinternal) as council_rule,
       (select count(*) from public.second_step_gaps()) as not_as_listed;
```

A 0 at the end means the database matches the list. Whether the list is right is a person's judgement, and
the tests try each kind of table as a real person would.

## Deleting a council for good

Only with the owner's written yes, for one council, after it has been archived and its members told. Run it
in one piece; it stops if the council is still active.

```sql
begin;
delete from public.sonar_saved_research where org_id = '<council id>';
delete from public.sonar_research_runs where org_id = '<council id>';
delete from public.sonar_queries where org_id = '<council id>';
delete from public.organizations where id = '<council id>';
commit;
```

## If something breaks

Nothing here goes back to public. In this order:

1. **Correct forward.** A reader refused by the second step after entering the code is a sign-in problem,
   not a rule problem: check that their session says `aal2`.
2. **Pause the one feature**: sharing by link can be off (`update ... set share_token = null` for the one
   link) while everything else works.
3. **One table only, with the owner's yes** and a line in `CHANGE_REGISTER.md`, if Part B blocks work
   that has no other fix today. Put it back with Part B the same day; until then the app still asks for
   the code, and only a direct request skips it:

```sql
drop policy "second sign-in step" on public.user_portfolios;
```

What remains: a page someone opened from a public link may stay in their own browser, and a copy they made
is theirs. Nothing can call either back. A session that already has the second step keeps it until it signs
out or expires.
