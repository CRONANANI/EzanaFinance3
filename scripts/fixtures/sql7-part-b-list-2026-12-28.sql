begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
do $$ begin
  if not pg_try_advisory_xact_lock(hashtext('ezana:sql-7')) then
    raise exception 'SQL 7 is already running somewhere else' using errcode = '55P03';
  end if;
  if not exists (select 1 from public.security_changes where id = '7A journals private') then
    raise exception 'Part A has not run' using errcode = 'P0001';
  end if;
end $$;
create table if not exists public.protected_resources (
  kind text not null check (kind in ('table', 'view', 'function', 'bucket')),
  name text not null,
  access text not null check (access in ('private', 'drafts', 'posts', 'public', 'server', 'personal', 'helper')),
  public_rows text,
  visitors boolean not null default false, -- whether someone who is signed out may use it
  primary key (kind, name),
  check ((access = 'drafts') = (public_rows is not null))
);
alter table public.protected_resources enable row level security;
revoke all on public.protected_resources from public, anon, authenticated;
delete from public.protected_resources;
-- list: start
insert into public.protected_resources (kind, name, access) select 'table', x, 'private' from regexp_split_to_table('account_deletion_log active_copies activity_breadcrumbs alerts alpaca_accounts alpaca_transfers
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
insert into public.protected_resources (kind, name, access) select 'table', x, 'server' from regexp_split_to_table('adb_ingest_state admin_users alpaca_events anonymous_breadcrumbs api_access_requests api_request_log
  company_contract_award_facts company_contract_history company_contract_top_awards
  company_disclosure_ingest company_disclosures competitive_products congress_bill_actions
  congress_bill_subjects congress_bills congress_committee_members congress_committees
  congress_ingest_issues congress_meetings congress_members congress_trades congress_trades_snapshot
  congress_votes congressional_trades congressional_trades_cache contractor_recipients
  contractor_ticker_prefixes contractor_tickers corporate_entity_relationships council_archives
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
  prediction_market_index prediction_market_snapshots price_data_cache protected_resources
  query_embedding_cache rag_eval_runs rag_request_timings rag_zero_results rate_limit_buckets
  reddit_post_log reddit_subreddit_config sanctions_aliases sanctions_entries sanctions_identifiers
  sanctions_links sanctions_listing_dates sanctions_news sec_13f_backfill_days sec_13f_backfill_filers
  sec_13f_backfill_quarters sec_13f_effective_filings sec_13f_holdings sec_activist_positions sec_cusip_map
  sec_etf_funds sec_etf_holdings sec_exec_comp sec_filings sec_fundamentals sec_insider_transactions
  security_audit_log security_changes senate_disclosure_coverage senate_disclosure_filings senate_trades
  snaptrade_account_sync_state snaptrade_brokerages_cache snaptrade_users sonar_cache sonar_engine_configs
  sonar_entity_aliases sonar_exemplars sonar_exemplary_briefs sonar_learning_audit
  sonar_learning_evaluations sonar_learning_events sonar_learning_lessons sonar_learning_snapshots
  sonar_mode_events sonar_research_evaluations sonar_research_events sonar_research_feedback
  sonar_research_memory sonar_research_relationships sonar_validation_results sonar_validation_runs
  stripe_events ticker_sectors titans_13f_filers titans_13f_positions titans_snapshots ucdp_ged_events
  usaspending_award_transaction_sync usaspending_contract_awards usaspending_contract_transactions
  user_activity_stats waitlist whale_moves whispers_radar_domains whispers_radar_observations
  whispers_wiki_pageviews whispers_wiki_topics', '\s+') x;
insert into public.protected_resources (kind, name, access) select 'table', x, 'public' from regexp_split_to_table('adb_kidb_values badge_definitions badges community_events community_narratives community_pulse_snapshots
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
insert into public.protected_resources (kind, name, access) select 'table', x, 'posts' from regexp_split_to_table('community_posts council_fund_metrics creator_call_votes creator_calls echo_article_comments
  echo_article_likes echo_article_sentiment echo_article_status echo_series poll_votes post_convictions
  post_likes user_follows', '\s+') x;
insert into public.protected_resources (kind, name, access, public_rows) values ('table', 'course_videos', 'drafts', 'status = ''ready''');
insert into public.protected_resources (kind, name, access, public_rows) values ('table', 'echo_articles', 'drafts', 'article_status = ''published''');
insert into public.protected_resources (kind, name, access, public_rows) values ('table', 'pitch_competitions', 'drafts', 'is_public');
insert into public.protected_resources (kind, name, access) select 'view', x, 'public' from regexp_split_to_table('public_profiles country_dimension_scores country_dimension_scores_mat echo_article_engagement_counts
  post_conviction_stats', '\s+') x;
insert into public.protected_resources (kind, name, access, visitors) values
  ('function', 'archived_council_ids()', 'helper', false),
  ('function', 'auth_can_grant_right(uuid, text, uuid)', 'helper', false),
  ('function', 'auth_can_revoke_right(uuid, text)', 'helper', false),
  ('function', 'auth_direct_report_ids()', 'helper', false),
  ('function', 'auth_executive_org_ids()', 'helper', true),
  ('function', 'auth_manager_org_ids()', 'helper', true),
  ('function', 'auth_member_ids()', 'helper', true),
  ('function', 'auth_org_ids()', 'helper', true),
  ('function', 'auth_pitch_participant_comp_ids()', 'helper', true),
  ('function', 'auth_targeted_assignment_ids()', 'helper', true),
  ('function', 'auth_team_ids()', 'helper', false),
  ('function', 'council_owns(text, uuid, uuid)', 'helper', false),
  ('function', 'note_gone(uuid)', 'helper', false),
  ('function', 'org_dossier_insider(uuid)', 'helper', false),
  ('function', 'org_dossier_readable(uuid)', 'helper', false),
  ('function', 'org_member_holds_right(uuid, text)', 'helper', false),
  ('function', 'org_sonar_is_reviewer(uuid)', 'helper', true),
  ('function', 'org_sonar_report_readable(uuid)', 'helper', true),
  ('function', 'org_sonar_report_visible(uuid, uuid, text, uuid, uuid[], text)', 'helper', true),
  ('function', 'org_upload_removable(text, text)', 'helper', false),
  ('function', 'pitch_member_ok(uuid, uuid)', 'helper', false),
  ('function', 'second_step_done()', 'helper', false),
  ('function', 'sonar_run_readable(uuid)', 'helper', false);
insert into public.protected_resources (kind, name, access, visitors) values
  ('function', 'community_leaderboard(text, integer)', 'public', false),
  ('function', 'community_page_stats(text)', 'public', false),
  ('function', 'community_top_contributors(integer, integer)', 'public', true),
  ('function', 'help_center_trending(text, integer, integer)', 'public', true),
  ('function', 'org_for_email_domain(text)', 'public', true),
  ('function', 'profile_allows(uuid, text)', 'public', true),
  ('function', 'profile_follower_count(uuid)', 'public', true),
  ('function', 'quant_dataset_stats()', 'public', false),
  ('function', 'quant_universe_daily_closes(date, text)', 'public', false),
  ('function', 'quant_universe_month_ends(date)', 'public', false),
  ('function', 'sonar_shared_research(text)', 'public', true),
  ('function', 'thirteen_f_filing_progress(date, date, integer)', 'public', false);
insert into public.protected_resources (kind, name, access, visitors) values
  ('function', 'community_session_rsvp(uuid, boolean)', 'personal', false),
  ('function', 'community_sessions_list(text, integer)', 'personal', true),
  ('function', 'my_quick_step_progress()', 'personal', false),
  ('function', 'org_meeting_ballot_counts(uuid[])', 'personal', false),
  ('function', 'org_pitch_ballot_counts(uuid[])', 'personal', false),
  ('function', 'sonar_run_publishable(uuid)', 'personal', false);
insert into public.protected_resources (kind, name, access) select 'bucket', x, 'public' from regexp_split_to_table('avatars congress-photos', '\s+') x;
insert into public.protected_resources (kind, name, access) select 'bucket', x, 'private' from regexp_split_to_table('org-uploads pitch-deliverables org-dossiers', '\s+') x;
insert into public.protected_resources (kind, name, access) select 'table', 'organization_licences', 'server' where to_regclass('public.organization_licences') is not null;
insert into public.protected_resources (kind, name, access) select 'table', 'sonar_model_attempts', 'server' where to_regclass('public.sonar_model_attempts') is not null;
insert into public.protected_resources (kind, name, access) select 'table', 'sonar_model_controls', 'server' where to_regclass('public.sonar_model_controls') is not null;
insert into public.protected_resources (kind, name, access) select 'table', 'sonar_model_leases', 'server' where to_regclass('public.sonar_model_leases') is not null;
insert into public.protected_resources (kind, name, access) select 'table', 'sonar_model_runs', 'server' where to_regclass('public.sonar_model_runs') is not null;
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

-- Rows and columns that were open by accident. Hidden posts and comments: only their author still reads
-- them. An administrator's email address is not part of an article or a changelog entry.
drop policy if exists "hidden by moderation" on public.community_posts;
create policy "hidden by moderation" on public.community_posts as restrictive for select to anon, authenticated
  using (moderation_hidden_at is null or user_id = (select auth.uid()));
drop policy if exists "hidden by moderation" on public.echo_article_comments;
create policy "hidden by moderation" on public.echo_article_comments as restrictive for select to anon, authenticated
  using (moderation_hidden_at is null or user_id = (select auth.uid()));
revoke select on public.echo_article_status, public.platform_changelog_entries from anon, authenticated;
grant select (article_id, is_archived, archived_at, republished_at, created_at, updated_at) on public.echo_article_status to authenticated;
grant select (id, title, body, category, is_pinned, is_published, released_at, created_at, updated_at)
  on public.platform_changelog_entries to authenticated;
-- Emptying a table goes past the row rules. No browser role needs it, now or on a new table.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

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
  ), fns as materialized (
    -- By full signature: two functions with one name are two decisions.
    select p.oid, p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as sig, p.prosrc,
      has_function_privilege('anon', p.oid, 'execute') as anon, p.proconfig,
      p.prosrc ~ 'org_members' and p.prosrc ~ 'auth\.uid' and p.prosrc !~ 'archived_council_ids' as members
    from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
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
  select 'function', coalesce(f.sig, r.name), r.access, case
      when r.name is null then 'not in the list'
      when f.sig is null then 'not in the database'
      when f.anon and not r.visitors then 'open to visitors'
      when f.proconfig is null then 'no fixed search path'
      when f.members then 'does not close archived councils'
      else 'does not ask for the second step' end
    from fns f full join (select * from public.protected_resources x where x.kind = 'function') r on r.name = f.sig
    where r.name is null or f.sig is null or f.anon and not r.visitors or f.proconfig is null or f.members
      or r.access = 'personal' and f.prosrc !~ 'second_step_done'
  union all
  select 'table', c.relname::text, null, 'a browser role may empty it'
    from pg_catalog.pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      and (has_table_privilege('anon', c.oid, 'truncate') or has_table_privilege('authenticated', c.oid, 'truncate'))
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
