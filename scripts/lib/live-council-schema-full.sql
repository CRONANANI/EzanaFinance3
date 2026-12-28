-- Generated from the live catalog on Dec 28 2026: structure, constraints, rules, permissions,
-- functions and triggers of the tables SQL 6 to 8 touch, exactly as they are live. No rows.
-- For scripts/check-security-db-final.mjs only; never applied to a real database.
-- The one vector column is text here. Foreign keys to tables outside this file are left out.
set check_function_bodies = off;
drop table if exists public.admin_users cascade;
drop table if exists public.community_posts cascade;
drop table if exists public.creator_calls cascade;
drop table if exists public.org_applicant_scores cascade;
drop table if exists public.org_applicants cascade;
drop table if exists public.org_application_forms cascade;
drop table if exists public.org_assignment_attachments cascade;
drop table if exists public.org_assignments cascade;
drop table if exists public.org_audit_log cascade;
drop table if exists public.org_cohorts cascade;
drop table if exists public.org_cross_desk_approval cascade;
drop table if exists public.org_desk_config cascade;
drop table if exists public.org_ic_meetings cascade;
drop table if exists public.org_invites cascade;
drop table if exists public.org_meeting_attendees cascade;
drop table if exists public.org_meeting_votes cascade;
drop table if exists public.org_meetings cascade;
drop table if exists public.org_member_permissions cascade;
drop table if exists public.org_members cascade;
drop table if exists public.org_pitch_deliverables cascade;
drop table if exists public.org_pitch_model cascade;
drop table if exists public.org_pitch_signoff cascade;
drop table if exists public.org_pitch_stage_history cascade;
drop table if exists public.org_pitch_stage_transition cascade;
drop table if exists public.org_pitch_votes cascade;
drop table if exists public.org_pitches cascade;
drop table if exists public.org_research_attachments cascade;
drop table if exists public.org_research_comments cascade;
drop table if exists public.org_research_notes cascade;
drop table if exists public.org_research_versions cascade;
drop table if exists public.org_sonar_reports cascade;
drop table if exists public.org_teams cascade;
drop table if exists public.organizations cascade;
drop table if exists public.partners cascade;
drop table if exists public.profile_trade_notes cascade;
drop table if exists public.profiles cascade;
drop table if exists public.security_audit_log cascade;
drop table if exists public.sonar_queries cascade;
drop table if exists public.sonar_research_collections cascade;
drop table if exists public.sonar_research_runs cascade;
drop table if exists public.sonar_saved_research cascade;
drop table if exists public.sonar_threads cascade;
drop table if exists public.user_portfolios cascade;
drop table if exists public.user_trades cascade;
create table public.admin_users (user_id uuid not null, role text not null, status text default 'active'::text not null, extra_capabilities text[] default '{}'::text[] not null, reason text, granted_by uuid, granted_at timestamp with time zone default now() not null, revoked_by uuid, revoked_at timestamp with time zone);
create table public.community_posts (id uuid default gen_random_uuid() not null, user_id uuid not null, content text not null, mentioned_ticker text, parent_post_id uuid, likes_count integer default 0, comments_count integer default 0, reposts_count integer default 0, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), image_url text, poll_data jsonb, ticker_embed jsonb, content_tsv tsvector generated always as (to_tsvector('english'::regconfig, COALESCE(content, ''::text))) stored, post_type text, disclosure text, moderation_hidden_at timestamp with time zone, title text, topic_slug text, attachment jsonb);
create table public.creator_calls (id uuid default gen_random_uuid() not null, creator_id uuid not null, ticker text not null, direction text not null, thesis text, target_price numeric, resolves_at timestamp with time zone, status text default 'open'::text not null, resolved_at timestamp with time zone, created_at timestamp with time zone default now() not null);
create table public.org_applicant_scores (id uuid default gen_random_uuid() not null, org_id uuid not null, applicant_id uuid not null, interviewer_id uuid not null, criterion text not null, score numeric not null, weight numeric default 1, notes text, submitted_at timestamp with time zone, created_at timestamp with time zone default now());
create table public.org_applicants (id uuid default gen_random_uuid() not null, org_id uuid not null, cohort_id uuid not null, full_name text not null, email text, program text, year text, resume_url text, sample_pitch_url text, responses jsonb default '{}'::jsonb, stage text default 'applied'::text not null, source text, rejected_reason text, applied_at timestamp with time zone default now(), provisioned_member_id uuid, created_at timestamp with time zone default now());
create table public.org_application_forms (id uuid default gen_random_uuid() not null, org_id uuid not null, cohort_id uuid, fields jsonb default '[]'::jsonb, public_slug text, is_open boolean default false, blind_screening boolean default false, created_at timestamp with time zone default now());
create table public.org_assignment_attachments (id uuid default gen_random_uuid() not null, assignment_id uuid not null, submission_id uuid, org_id uuid not null, file_name text not null, storage_path text not null, size_bytes bigint, uploaded_by uuid not null, created_at timestamp with time zone default now());
create table public.org_assignments (id uuid default gen_random_uuid() not null, org_id uuid not null, cohort_id uuid, assigned_to uuid not null, assigned_by uuid, title text not null, description text, assignment_type text default 'pitch'::text, due_date timestamp with time zone, status text default 'assigned'::text, created_at timestamp with time zone default now(), instructions text, ticker text, sector text, progress_pct smallint default 0, require_upload boolean default false, recurring text, template_id uuid, rubric_max smallint, rubric_score smallint, rubric_comment text);
create table public.org_audit_log (id uuid default gen_random_uuid() not null, org_id uuid not null, actor_id uuid, action text not null, target_type text, target_id uuid, detail jsonb, created_at timestamp with time zone default now());
create table public.org_cohorts (id uuid default gen_random_uuid() not null, org_id uuid not null, name text not null, term_type text default 'semester'::text, starts_on date, ends_on date, is_current boolean default false, archived boolean default false, archived_snapshot jsonb, archived_at timestamp with time zone, created_at timestamp with time zone default now(), status text default 'active'::text, entry_term text, expected_grad_term text, onboarding_gate boolean default true);
create table public.org_cross_desk_approval (id uuid default gen_random_uuid() not null, pitch_id uuid not null, org_id uuid not null, reviewer_member_id uuid not null, reviewer_team_id uuid, decision text not null, reason text, created_at timestamp with time zone default now());
create table public.org_desk_config (id uuid default gen_random_uuid() not null, org_id uuid not null, team_id uuid not null, min_senior_signoffs smallint default 3 not null, required_models text[] default ARRAY['dcf'::text, 'three_statement'::text, 'comps'::text, 'earnings_analysis'::text] not null, created_at timestamp with time zone default now());
create table public.org_ic_meetings (id uuid default gen_random_uuid() not null, org_id uuid not null, meets_at timestamp with time zone, ballot_type text default 'open'::text not null, threshold text default 'simple'::text not null, quorum_pct smallint default 50, status text default 'scheduled'::text not null, created_by uuid, created_at timestamp with time zone default now());
create table public.org_invites (id uuid default gen_random_uuid() not null, org_id uuid not null, email text not null, role text default 'analyst'::text not null, sub_role text, team_id uuid, cohort_id uuid, token text default encode(gen_random_bytes(18), 'hex'::text) not null, status text default 'pending'::text not null, invited_by uuid, created_at timestamp with time zone default now(), expires_at timestamp with time zone default (now() + '14 days'::interval), can_invite boolean default false not null, accepted_by uuid, accepted_at timestamp with time zone);
create table public.org_meeting_attendees (id uuid default gen_random_uuid() not null, meeting_id uuid not null, org_id uuid not null, member_id uuid not null, rsvp text default 'pending'::text, attended boolean, created_at timestamp with time zone default now());
create table public.org_meeting_votes (id uuid default gen_random_uuid() not null, meeting_id uuid not null, org_id uuid not null, voter_member_id uuid not null, vote text not null, created_at timestamp with time zone default now());
create table public.org_meetings (id uuid default gen_random_uuid() not null, org_id uuid not null, title text not null, status text default 'scheduled'::text, started_by uuid, started_at timestamp with time zone, closed_at timestamp with time zone, agenda jsonb default '[]'::jsonb, minutes jsonb default '[]'::jsonb, created_at timestamp with time zone default now(), category text default 'general'::text, scheduled_at timestamp with time zone, ended_at timestamp with time zone, location text, team_id uuid, quorum_pct smallint, recording_url text, recording_source text, transcript text, ai_summary text, analysis_status text default 'none'::text, pitch_id uuid);
create table public.org_member_permissions (id uuid default gen_random_uuid() not null, org_member_id uuid not null, permission_key text not null, granted_by uuid, granted_at timestamp with time zone default now());
create table public.org_members (id uuid default gen_random_uuid() not null, user_id uuid not null, org_id uuid not null, role text not null, team_id uuid, display_name text, is_active boolean default true, joined_at timestamp with time zone default now(), sub_role text, term_start date, term_end date, is_graduating boolean default false, reports_to uuid, title text, cohort_id uuid, tier text, lifecycle_status text default 'active'::text, departed_at timestamp with time zone, departure_reason text, mentor_member_id uuid, can_invite boolean default false not null);
create table public.org_pitch_deliverables (id uuid default gen_random_uuid() not null, pitch_id uuid not null, kind text not null, title text not null, file_url text, file_type text, file_size integer, uploaded_by_member_id uuid, uploaded_at timestamp with time zone default now(), pinned_attachment_ref text);
create table public.org_pitch_model (id uuid default gen_random_uuid() not null, pitch_id uuid not null, org_id uuid not null, model_type text not null, file_url text, version integer default 1 not null, complete boolean default false not null, uploaded_by uuid, reviewed_by uuid, reviewed_at timestamp with time zone, created_at timestamp with time zone default now());
create table public.org_pitch_signoff (id uuid default gen_random_uuid() not null, pitch_id uuid not null, org_id uuid not null, member_id uuid not null, scope text default 'qualitative'::text not null, decision text default 'approve'::text not null, in_desk boolean default true not null, comment text, created_at timestamp with time zone default now());
create table public.org_pitch_stage_history (id uuid default gen_random_uuid() not null, pitch_id uuid not null, from_stage text, to_stage text not null, actor_member_id uuid, note text, created_at timestamp with time zone default now());
create table public.org_pitch_stage_transition (id uuid default gen_random_uuid() not null, pitch_id uuid not null, org_id uuid not null, from_stage text, to_stage text not null, actor_member_id uuid, gate_snapshot jsonb default '[]'::jsonb not null, override boolean default false not null, override_reason text, created_at timestamp with time zone default now());
create table public.org_pitch_votes (id uuid default gen_random_uuid() not null, pitch_id uuid not null, voter_member_id uuid not null, vote text not null, rationale text not null, conviction_level integer, recused boolean default false, recusal_reason text, created_at timestamp with time zone default now());
create table public.org_pitches (id uuid default gen_random_uuid() not null, org_id uuid not null, team_id uuid, ticker text not null, company_name text, pitch_type text not null, analyst_member_id uuid not null, approving_pm_member_id uuid, stage text default 'idea'::text not null, status text default 'active'::text not null, thesis_short text not null, thesis_full text, why_now text, catalysts jsonb default '[]'::jsonb, risks jsonb default '[]'::jsonb, target_price numeric, current_price_at_submission numeric, expected_return_pct numeric, time_horizon text, committee_meeting_at timestamp with time zone, committee_meeting_id uuid, decision text, decision_at timestamp with time zone, decision_rationale text, vote_yes_count integer default 0, vote_no_count integer default 0, vote_abstain_count integer default 0, position_size_pct numeric, monitor_member_id uuid, research_due_at timestamp with time zone, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), archived_at timestamp with time zone, sector text, variant_perception text, catalyst_date date, pitch_price numeric, valuation_method text, valuation_bull numeric, valuation_base numeric, valuation_bear numeric, conviction_level smallint, stage_entered_at timestamp with time zone default now(), archive_reason text, last_reaffirmed_at timestamp with time zone, ic_meeting_at timestamp with time zone, ic_meeting_id uuid, falsification text, benchmark_symbol text);
create table public.org_research_attachments (id uuid default gen_random_uuid() not null, note_id uuid not null, org_id uuid not null, file_name text not null, storage_path text not null, kind text, size_bytes bigint, uploaded_by uuid not null, created_at timestamp with time zone default now());
create table public.org_research_comments (id uuid default gen_random_uuid() not null, note_id uuid not null, org_id uuid not null, author_id uuid not null, body text not null, anchor text, is_review_block boolean default false, resolved boolean default false, created_at timestamp with time zone default now());
create table public.org_research_notes (id uuid default gen_random_uuid() not null, org_id uuid not null, author_id uuid not null, title text not null, body text not null, ticker text, sector text, tags text[] default '{}'::text[], visibility text default 'org'::text, team_id uuid, pinned boolean default false, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), doc_type text default 'note'::text, status text default 'published'::text, abstract text, version integer default 1, superseded_by uuid, term text, author_role_at_time text, is_alum_authored boolean default false, is_exemplar boolean default false, pitch_id uuid, assignment_id uuid, position_id uuid, view_count integer default 0, download_count integer default 0, citations text, published_at timestamp with time zone, embedding text);
create table public.org_research_versions (id uuid default gen_random_uuid() not null, note_id uuid not null, org_id uuid not null, version integer not null, title text, body text, abstract text, edited_by uuid not null, created_at timestamp with time zone default now());
create table public.org_sonar_reports (id uuid default gen_random_uuid() not null, org_id uuid not null, author_id uuid not null, author_member_id uuid, team_id uuid, kind text default 'research'::text not null, title text not null, question text, ticker text, sector text, visibility text default 'private'::text not null, shared_with uuid[] default '{}'::uuid[] not null, status text default 'draft'::text not null, current_version integer default 1 not null, approved_version integer, summary jsonb default '{}'::jsonb not null, pitch_id uuid, challenge_of uuid, submitted_at timestamp with time zone, reviewed_by uuid, reviewed_at timestamp with time zone, review_note text, approved_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.org_teams (id uuid default gen_random_uuid() not null, org_id uuid not null, name text not null, slug text not null, description text, created_at timestamp with time zone default now());
create table public.organizations (id uuid default gen_random_uuid() not null, name text not null, slug text not null, university_name text not null, email_domain text not null, logo_url text, is_active boolean default true, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), email_domains text[] default '{}'::text[], primary_color text default '#10b981'::text, secondary_color text default '#059669'::text, accent_color text default '#d4a853'::text, fund_display_name text, province text);
create table public.partners (id uuid default gen_random_uuid() not null, user_id uuid not null, partner_role text default 'both'::text not null, verified boolean default false, display_name text, bio text, avatar_url text, commission_rate numeric default 10.0, total_earnings numeric default 0, total_copiers integer default 0, total_followers integer default 0, total_courses integer default 0, payout_method text default 'bank_transfer'::text, payout_email text, status text default 'active'::text, approved_at timestamp with time zone, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), echo_writer_approved boolean default false, echo_writer_approved_at timestamp with time zone, username text, specializations text[], partner_type text, can_host_competitions boolean default false not null, host_enabled_at timestamp with time zone);
create table public.profile_trade_notes (id bigint default nextval('public.profile_trade_notes_id_seq'::regclass) not null, user_id uuid not null, ticker text not null, body text not null, is_public boolean default true not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.profiles (id uuid not null, email text not null, full_name text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), legacy_user boolean default false, legacy_number integer, plan text default 'free'::text, onboarded boolean default false, preferences jsonb default '{}'::jsonb, onboarding_completed boolean, stripe_customer_id text, subscription_status text default 'inactive'::text, subscription_plan text, subscription_id text, current_period_end timestamp with time zone, one_time_plan text, one_time_plan_purchased_at timestamp with time zone, email_verified boolean default false, pinned_cards jsonb default '{}'::jsonb, checklist_progress jsonb default '{}'::jsonb, checklist_completed boolean default false, has_seen_tutorial boolean default false, user_settings jsonb default '{}'::jsonb, privacy_show_portfolio boolean default true, privacy_show_trades boolean default true, privacy_show_holdings boolean default false, privacy_show_activity boolean default true, privacy_show_watchlist boolean default false, privacy_show_on_leaderboard boolean default true, is_partner boolean default false, partner_type text, partner_verified_at timestamp with time zone, phone text, date_of_birth date, country text, state text, city text, display_name text, bio text, investor_type text default 'retail'::text, experience_level text default 'intermediate'::text, website text, twitter text, linkedin text, onboarding_step integer default 0, username text, avatar_url text, deleted_at timestamp with time zone, deletion_scheduled_for timestamp with time zone, reactivation_token text, is_disabled boolean default false not null, disabled_reason text, disabled_at timestamp with time zone, investor_questionnaire jsonb default '{}'::jsonb, investor_questionnaire_completed boolean default false, investor_profile jsonb, current_plan text, subscription_period_end timestamp with time zone, tours_seen jsonb default '{}'::jsonb not null, beginner_tips_pref text default 'auto'::text, beginner_seen jsonb default '[]'::jsonb, analyses_run integer default 0, lessons_completed_count integer default 0, is_demo boolean default false not null, risk_score integer, risk_category text, partner_questionnaire jsonb default '{}'::jsonb, creator_tier text, subscription_source text, community_terms_accepted_at timestamp with time zone);
create table public.security_audit_log (id uuid default gen_random_uuid() not null, event_type text not null, actor_id uuid, target_id uuid, ip_address text, details jsonb default '{}'::jsonb, created_at timestamp with time zone default now() not null, severity text default 'info'::text not null, user_email text, endpoint text);
create table public.sonar_queries (id uuid default gen_random_uuid() not null, user_id uuid, query_text text not null, classification text, version text, plan_tier integer, datasets_searched jsonb default '[]'::jsonb not null, grounded boolean default false not null, created_at timestamp with time zone default now() not null, is_guest boolean default false not null, ip_hash text, status text default 'completed'::text not null, org_id uuid, mode text, duration_ms integer);
create table public.sonar_research_collections (id uuid default gen_random_uuid() not null, user_id uuid not null, name text not null, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.sonar_research_runs (id uuid not null, query_id uuid, user_id uuid, ip_hash text, status text not null, engine_version text, prompt_version text, config_version text, model text, question text, primary_domain text, domains jsonb default '[]'::jsonb not null, subject jsonb, depth text, plan jsonb, evidence_decisions jsonb, report jsonb, validation jsonb, deterministic boolean default false not null, partial boolean default false not null, duration_ms integer, phase1_ms integer, provider_errors jsonb default '[]'::jsonb not null, created_at timestamp with time zone default now() not null, org_id uuid, snapshot jsonb, controls jsonb default '{}'::jsonb not null, parent_run_id uuid, attachment_name text);
create table public.sonar_saved_research (id uuid default gen_random_uuid() not null, user_id uuid not null, kind text not null, run_id uuid, parent_id uuid, collection_id uuid, question text not null, title text not null, subject text, ticker text, depth text, controls jsonb default '{}'::jsonb not null, snapshot jsonb default '{}'::jsonb not null, note text, share_token text, shared_at timestamp with time zone, created_at timestamp with time zone default now() not null, updated_at timestamp with time zone default now() not null);
create table public.sonar_threads (id uuid default gen_random_uuid() not null, user_id uuid not null, parent_id uuid, query text not null, template text not null, entities jsonb default '{}'::jsonb not null, briefing jsonb, created_at timestamp with time zone default now() not null);
create table public.user_portfolios (id uuid default gen_random_uuid() not null, user_id uuid not null, name text default 'My Portfolio'::text, holdings jsonb default '[]'::jsonb not null, cash_balance numeric(14,2) default 0, is_default boolean default false, updated_at timestamp with time zone default now());
create table public.user_trades (id uuid default gen_random_uuid() not null, user_id uuid not null, ticker text not null, trade_type text default 'option'::text not null, expiry_date date, strike_price numeric, option_type text, entry_price numeric not null, current_price numeric, exit_price numeric, quantity numeric default 1, status text default 'open'::text not null, pnl_percent numeric, pnl_amount numeric, risk_level text default 'moderate'::text, risk_reward_ratio numeric, notes text, chart_image_url text, tags text[] default '{}'::text[], opened_at timestamp with time zone default now(), closed_at timestamp with time zone, updated_at timestamp with time zone default now(), created_at timestamp with time zone default now());
alter table public.admin_users add constraint admin_users_pkey PRIMARY KEY (user_id);
alter table public.admin_users add constraint admin_users_role_check CHECK ((role = ANY (ARRAY['staff'::text, 'administrator'::text, 'super_admin'::text])));
alter table public.admin_users add constraint admin_users_status_check CHECK ((status = ANY (ARRAY['active'::text, 'revoked'::text])));
alter table public.community_posts add constraint community_posts_pkey PRIMARY KEY (id);
alter table public.community_posts add constraint community_posts_post_type_check CHECK (((post_type IS NULL) OR (post_type = ANY (ARRAY['analyst_take'::text, 'trade_idea'::text, 'market_brief'::text, 'discussion'::text, 'research'::text, 'thesis'::text, 'data_insight'::text, 'question'::text, 'sonar_share'::text, 'echo_discussion'::text, 'product'::text, 'announcement'::text]))));
alter table public.community_posts add constraint community_posts_title_len_check CHECK (((title IS NULL) OR ((char_length(title) >= 3) AND (char_length(title) <= 160))));
alter table public.creator_calls add constraint creator_calls_pkey PRIMARY KEY (id);
alter table public.creator_calls add constraint creator_calls_direction_check CHECK ((direction = ANY (ARRAY['bullish'::text, 'bearish'::text])));
alter table public.creator_calls add constraint creator_calls_status_check CHECK ((status = ANY (ARRAY['open'::text, 'hit'::text, 'missed'::text, 'void'::text])));
alter table public.org_applicant_scores add constraint org_applicant_scores_applicant_id_interviewer_id_criterion_key UNIQUE (applicant_id, interviewer_id, criterion);
alter table public.org_applicant_scores add constraint org_applicant_scores_pkey PRIMARY KEY (id);
alter table public.org_applicant_scores add constraint org_applicant_scores_score_check CHECK (((score >= (0)::numeric) AND (score <= (5)::numeric)));
alter table public.org_applicants add constraint org_applicants_pkey PRIMARY KEY (id);
alter table public.org_applicants add constraint org_applicants_stage_check CHECK ((stage = ANY (ARRAY['applied'::text, 'screened'::text, 'interview'::text, 'pitch'::text, 'offer'::text, 'accepted'::text, 'rejected'::text, 'declined'::text])));
alter table public.org_application_forms add constraint org_application_forms_public_slug_key UNIQUE (public_slug);
alter table public.org_application_forms add constraint org_application_forms_pkey PRIMARY KEY (id);
alter table public.org_assignment_attachments add constraint org_assignment_attachments_pkey PRIMARY KEY (id);
alter table public.org_assignments add constraint org_assignments_pkey PRIMARY KEY (id);
alter table public.org_assignments add constraint org_assignments_assignment_type_check CHECK ((assignment_type = ANY (ARRAY['pitch'::text, 'research'::text, 'coverage'::text, 'reading'::text, 'model'::text, 'meeting_prep'::text, 'other'::text])));
alter table public.org_assignments add constraint org_assignments_progress_pct_check CHECK (((progress_pct >= 0) AND (progress_pct <= 100)));
alter table public.org_assignments add constraint org_assignments_recurring_check CHECK ((recurring = ANY (ARRAY['weekly'::text, 'monthly'::text])));
alter table public.org_assignments add constraint org_assignments_status_check CHECK ((status = ANY (ARRAY['assigned'::text, 'in_progress'::text, 'submitted'::text, 'under_review'::text, 'returned'::text, 'complete'::text, 'graded'::text])));
alter table public.org_audit_log add constraint org_audit_log_pkey PRIMARY KEY (id);
alter table public.org_cohorts add constraint org_cohorts_org_id_name_key UNIQUE (org_id, name);
alter table public.org_cohorts add constraint org_cohorts_pkey PRIMARY KEY (id);
alter table public.org_cohorts add constraint org_cohorts_term_type_check CHECK ((term_type = ANY (ARRAY['semester'::text, 'quarter'::text, 'year'::text])));
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_pitch_id_reviewer_member_id_key UNIQUE (pitch_id, reviewer_member_id);
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_pkey PRIMARY KEY (id);
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_decision_check CHECK ((decision = ANY (ARRAY['approve'::text, 'object'::text, 'abstain'::text])));
alter table public.org_desk_config add constraint org_desk_config_team_id_key UNIQUE (team_id);
alter table public.org_desk_config add constraint org_desk_config_pkey PRIMARY KEY (id);
alter table public.org_desk_config add constraint org_desk_config_min_senior_signoffs_check CHECK (((min_senior_signoffs >= 1) AND (min_senior_signoffs <= 8)));
alter table public.org_ic_meetings add constraint org_ic_meetings_pkey PRIMARY KEY (id);
alter table public.org_ic_meetings add constraint org_ic_meetings_ballot_type_check CHECK ((ballot_type = ANY (ARRAY['open'::text, 'blind'::text])));
alter table public.org_ic_meetings add constraint org_ic_meetings_quorum_pct_check CHECK (((quorum_pct >= 0) AND (quorum_pct <= 100)));
alter table public.org_ic_meetings add constraint org_ic_meetings_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'in_session'::text, 'closed'::text])));
alter table public.org_ic_meetings add constraint org_ic_meetings_threshold_check CHECK ((threshold = ANY (ARRAY['simple'::text, 'supermajority'::text])));
alter table public.org_invites add constraint org_invites_token_key UNIQUE (token);
alter table public.org_invites add constraint org_invites_pkey PRIMARY KEY (id);
alter table public.org_invites add constraint org_invites_role_check CHECK ((role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text, 'analyst'::text])));
alter table public.org_invites add constraint org_invites_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'expired'::text, 'revoked'::text])));
alter table public.org_meeting_attendees add constraint org_meeting_attendees_meeting_id_member_id_key UNIQUE (meeting_id, member_id);
alter table public.org_meeting_attendees add constraint org_meeting_attendees_pkey PRIMARY KEY (id);
alter table public.org_meeting_attendees add constraint org_meeting_attendees_rsvp_check CHECK ((rsvp = ANY (ARRAY['pending'::text, 'yes'::text, 'no'::text, 'maybe'::text])));
alter table public.org_meeting_votes add constraint org_meeting_votes_meeting_id_voter_member_id_key UNIQUE (meeting_id, voter_member_id);
alter table public.org_meeting_votes add constraint org_meeting_votes_pkey PRIMARY KEY (id);
alter table public.org_meeting_votes add constraint org_meeting_votes_vote_check CHECK ((vote = ANY (ARRAY['buy'::text, 'pass'::text, 'abstain'::text])));
alter table public.org_meetings add constraint org_meetings_pkey PRIMARY KEY (id);
alter table public.org_meetings add constraint org_meetings_status_check CHECK ((status = ANY (ARRAY['scheduled'::text, 'live'::text, 'closed'::text])));
alter table public.org_member_permissions add constraint org_member_permissions_org_member_id_permission_key_key UNIQUE (org_member_id, permission_key);
alter table public.org_member_permissions add constraint org_member_permissions_pkey PRIMARY KEY (id);
alter table public.org_members add constraint org_members_user_id_org_id_key UNIQUE (user_id, org_id);
alter table public.org_members add constraint org_members_pkey PRIMARY KEY (id);
alter table public.org_members add constraint org_members_role_check CHECK ((role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text, 'analyst'::text])));
alter table public.org_members add constraint org_members_tier_check CHECK (((tier IS NULL) OR (tier = ANY (ARRAY['president'::text, 'vice_president'::text, 'executive'::text, 'senior_portfolio_manager'::text, 'portfolio_manager'::text, 'junior_portfolio_manager'::text, 'senior_analyst'::text, 'quant_analyst'::text, 'analyst'::text, 'junior_analyst'::text]))));
alter table public.org_pitch_deliverables add constraint org_pitch_deliverables_pkey PRIMARY KEY (id);
alter table public.org_pitch_deliverables add constraint org_pitch_deliverables_kind_check CHECK ((kind = ANY (ARRAY['model'::text, 'memo'::text, 'deck'::text, 'one_pager'::text, 'supporting'::text, 'other'::text])));
alter table public.org_pitch_model add constraint org_pitch_model_pitch_id_model_type_key UNIQUE (pitch_id, model_type);
alter table public.org_pitch_model add constraint org_pitch_model_pkey PRIMARY KEY (id);
alter table public.org_pitch_signoff add constraint org_pitch_signoff_pitch_id_member_id_scope_key UNIQUE (pitch_id, member_id, scope);
alter table public.org_pitch_signoff add constraint org_pitch_signoff_pkey PRIMARY KEY (id);
alter table public.org_pitch_signoff add constraint org_pitch_signoff_decision_check CHECK ((decision = ANY (ARRAY['approve'::text, 'request_changes'::text])));
alter table public.org_pitch_signoff add constraint org_pitch_signoff_scope_check CHECK ((scope = ANY (ARRAY['model'::text, 'qualitative'::text])));
alter table public.org_pitch_stage_history add constraint org_pitch_stage_history_pkey PRIMARY KEY (id);
alter table public.org_pitch_stage_transition add constraint org_pitch_stage_transition_pkey PRIMARY KEY (id);
alter table public.org_pitch_votes add constraint org_pitch_votes_pitch_id_voter_member_id_key UNIQUE (pitch_id, voter_member_id);
alter table public.org_pitch_votes add constraint org_pitch_votes_pkey PRIMARY KEY (id);
alter table public.org_pitch_votes add constraint org_pitch_votes_conviction_level_check CHECK (((conviction_level >= 1) AND (conviction_level <= 5)));
alter table public.org_pitch_votes add constraint org_pitch_votes_vote_check CHECK ((vote = ANY (ARRAY['yes'::text, 'no'::text, 'abstain'::text])));
alter table public.org_pitches add constraint org_pitches_pkey PRIMARY KEY (id);
alter table public.org_pitches add constraint org_pitches_conviction_level_check CHECK (((conviction_level >= 1) AND (conviction_level <= 5)));
alter table public.org_pitches add constraint org_pitches_decision_check CHECK ((decision = ANY (ARRAY['accepted'::text, 'rejected'::text, 'watchlist'::text, 'deferred'::text])));
alter table public.org_pitches add constraint org_pitches_pitch_type_check CHECK ((pitch_type = ANY (ARRAY['long'::text, 'short'::text, 'pair'::text, 'options'::text])));
alter table public.org_pitches add constraint org_pitches_stage_check CHECK ((stage = ANY (ARRAY['idea'::text, 'screening'::text, 'deep_dive'::text, 'cross_desk_review'::text, 'pitch_scheduled'::text, 'ic_vote'::text, 'approved'::text, 'in_portfolio'::text, 'exited'::text, 'rejected'::text])));
alter table public.org_pitches add constraint org_pitches_status_check CHECK ((status = ANY (ARRAY['active'::text, 'accepted'::text, 'rejected'::text, 'watchlist'::text, 'deferred'::text, 'withdrawn'::text])));
alter table public.org_pitches add constraint org_pitches_time_horizon_check CHECK ((time_horizon = ANY (ARRAY['1m'::text, '3m'::text, '6m'::text, '12m'::text, '24m'::text, 'long-term'::text])));
alter table public.org_research_attachments add constraint org_research_attachments_pkey PRIMARY KEY (id);
alter table public.org_research_comments add constraint org_research_comments_pkey PRIMARY KEY (id);
alter table public.org_research_notes add constraint org_research_notes_pkey PRIMARY KEY (id);
alter table public.org_research_notes add constraint org_research_notes_visibility_check CHECK ((visibility = ANY (ARRAY['org'::text, 'team'::text, 'private'::text])));
alter table public.org_research_versions add constraint org_research_versions_pkey PRIMARY KEY (id);
alter table public.org_sonar_reports add constraint org_sonar_reports_pkey PRIMARY KEY (id);
alter table public.org_sonar_reports add constraint org_sonar_reports_current_version_check CHECK ((current_version >= 1));
alter table public.org_sonar_reports add constraint org_sonar_reports_kind_check CHECK ((kind = ANY (ARRAY['research'::text, 'fund_fit'::text, 'challenge'::text])));
alter table public.org_sonar_reports add constraint org_sonar_reports_review_note_check CHECK (((review_note IS NULL) OR (char_length(review_note) <= 2000)));
alter table public.org_sonar_reports add constraint org_sonar_reports_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'under_review'::text, 'approved'::text, 'superseded'::text])));
alter table public.org_sonar_reports add constraint org_sonar_reports_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 160)));
alter table public.org_sonar_reports add constraint org_sonar_reports_visibility_check CHECK ((visibility = ANY (ARRAY['private'::text, 'members'::text, 'team'::text, 'executives'::text, 'org'::text])));
alter table public.org_teams add constraint org_teams_org_id_slug_key UNIQUE (org_id, slug);
alter table public.org_teams add constraint org_teams_pkey PRIMARY KEY (id);
alter table public.organizations add constraint organizations_slug_key UNIQUE (slug);
alter table public.organizations add constraint organizations_pkey PRIMARY KEY (id);
alter table public.partners add constraint partners_user_id_key UNIQUE (user_id);
alter table public.partners add constraint partners_username_key UNIQUE (username);
alter table public.partners add constraint partners_pkey PRIMARY KEY (id);
alter table public.profile_trade_notes add constraint profile_trade_notes_user_id_ticker_key UNIQUE (user_id, ticker);
alter table public.profile_trade_notes add constraint profile_trade_notes_pkey PRIMARY KEY (id);
alter table public.profile_trade_notes add constraint profile_trade_notes_body_check CHECK (((length(body) > 0) AND (length(body) <= 1000)));
alter table public.profiles add constraint profiles_email_key UNIQUE (email);
alter table public.profiles add constraint profiles_stripe_customer_id_key UNIQUE (stripe_customer_id);
alter table public.profiles add constraint profiles_username_key UNIQUE (username);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_creator_tier_check CHECK (((creator_tier IS NULL) OR (creator_tier = ANY (ARRAY['creator'::text, 'featured'::text, 'signature'::text]))));
alter table public.profiles add constraint profiles_display_text_clean CHECK ((((display_name IS NULL) OR ((char_length(display_name) <= 60) AND (display_name !~ '[\u0001-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]'::text))) AND ((full_name IS NULL) OR ((char_length(full_name) <= 120) AND (full_name !~ '[\u0001-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]'::text))) AND ((bio IS NULL) OR (char_length(bio) <= 1000))));
alter table public.profiles add constraint profiles_plan_check CHECK ((plan = ANY (ARRAY['free'::text, 'pro'::text, 'elite'::text, 'enterprise'::text])));
alter table public.profiles add constraint profiles_subscription_source_check CHECK (((subscription_source IS NULL) OR (subscription_source = ANY (ARRAY['stripe'::text, 'apple'::text, 'google'::text]))));
alter table public.profiles add constraint profiles_username_format CHECK (((username IS NULL) OR (username ~ '^[a-z0-9_]{3,30}$'::text)));
alter table public.profiles add constraint profiles_username_not_reserved CHECK (((username IS NULL) OR (username !~ '^(admin|administrator|support|help|helpdesk|staff|moderator|mod|official|security|system|root|null|undefined|sonar|echo|kidan|ezana|ezana_?[a-z0-9_]*)$'::text)));
alter table public.security_audit_log add constraint security_audit_log_pkey PRIMARY KEY (id);
alter table public.sonar_queries add constraint sonar_queries_pkey PRIMARY KEY (id);
alter table public.sonar_queries add constraint sonar_queries_duration_ms_check CHECK ((duration_ms >= 0));
alter table public.sonar_queries add constraint sonar_queries_mode_check CHECK ((mode = ANY (ARRAY['quick'::text, 'standard'::text, 'deep'::text])));
alter table public.sonar_research_collections add constraint sonar_research_collections_pkey PRIMARY KEY (id);
alter table public.sonar_research_collections add constraint sonar_research_collections_name_check CHECK (((char_length(btrim(name)) >= 1) AND (char_length(btrim(name)) <= 60)));
alter table public.sonar_research_runs add constraint sonar_research_runs_pkey PRIMARY KEY (id);
alter table public.sonar_research_runs add constraint sonar_research_runs_attachment_name_check CHECK (((attachment_name IS NULL) OR (char_length(attachment_name) <= 120)));
alter table public.sonar_research_runs add constraint sonar_research_runs_depth_check CHECK ((depth = ANY (ARRAY['quick'::text, 'standard'::text, 'deep'::text])));
alter table public.sonar_research_runs add constraint sonar_research_runs_status_check CHECK ((status = ANY (ARRAY['complete'::text, 'partial'::text, 'failed'::text])));
alter table public.sonar_saved_research add constraint sonar_saved_research_share_token_key UNIQUE (share_token);
alter table public.sonar_saved_research add constraint sonar_saved_research_pkey PRIMARY KEY (id);
alter table public.sonar_saved_research add constraint sonar_saved_research_depth_check CHECK (((depth IS NULL) OR (depth = ANY (ARRAY['quick'::text, 'standard'::text, 'deep'::text]))));
alter table public.sonar_saved_research add constraint sonar_saved_research_kind_check CHECK ((kind = ANY (ARRAY['ping'::text, 'research'::text])));
alter table public.sonar_saved_research add constraint sonar_saved_research_note_check CHECK (((note IS NULL) OR (char_length(note) <= 2000)));
alter table public.sonar_saved_research add constraint sonar_saved_research_question_check CHECK (((char_length(question) >= 1) AND (char_length(question) <= 600)));
alter table public.sonar_saved_research add constraint sonar_saved_research_share_token_check CHECK (((share_token IS NULL) OR (share_token ~ '^[0-9a-f]{64}$'::text)));
alter table public.sonar_saved_research add constraint sonar_saved_research_snapshot_check CHECK ((octet_length((snapshot)::text) <= 600000));
alter table public.sonar_saved_research add constraint sonar_saved_research_subject_check CHECK (((subject IS NULL) OR (char_length(subject) <= 160)));
alter table public.sonar_saved_research add constraint sonar_saved_research_ticker_check CHECK (((ticker IS NULL) OR (char_length(ticker) <= 12)));
alter table public.sonar_saved_research add constraint sonar_saved_research_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 160)));
alter table public.sonar_threads add constraint sonar_threads_pkey PRIMARY KEY (id);
alter table public.user_portfolios add constraint user_portfolios_pkey PRIMARY KEY (id);
alter table public.user_trades add constraint user_trades_pkey PRIMARY KEY (id);
alter table public.user_trades add constraint user_trades_option_type_check CHECK ((option_type = ANY (ARRAY['call'::text, 'put'::text])));
alter table public.user_trades add constraint user_trades_risk_level_check CHECK ((risk_level = ANY (ARRAY['conservative'::text, 'moderate'::text, 'aggressive'::text, 'degen'::text])));
alter table public.user_trades add constraint user_trades_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'partial_exit'::text])));
alter table public.user_trades add constraint user_trades_trade_type_check CHECK ((trade_type = ANY (ARRAY['option'::text, 'stock'::text, 'crypto'::text])));
alter table public.admin_users add constraint admin_users_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public.community_posts add constraint community_posts_parent_post_id_fkey FOREIGN KEY (parent_post_id) REFERENCES community_posts(id) ON DELETE CASCADE;
alter table public.community_posts add constraint community_posts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.creator_calls add constraint creator_calls_creator_id_fkey FOREIGN KEY (creator_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.org_applicant_scores add constraint org_applicant_scores_applicant_id_fkey FOREIGN KEY (applicant_id) REFERENCES org_applicants(id) ON DELETE CASCADE;
alter table public.org_applicant_scores add constraint org_applicant_scores_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_applicants add constraint org_applicants_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES org_cohorts(id) ON DELETE CASCADE;
alter table public.org_applicants add constraint org_applicants_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_application_forms add constraint org_application_forms_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES org_cohorts(id) ON DELETE CASCADE;
alter table public.org_application_forms add constraint org_application_forms_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_assignment_attachments add constraint org_assignment_attachments_assignment_id_fkey FOREIGN KEY (assignment_id) REFERENCES org_assignments(id) ON DELETE CASCADE;
alter table public.org_assignment_attachments add constraint org_assignment_attachments_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_assignment_attachments add constraint org_assignment_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.org_assignments add constraint org_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES auth.users(id);
alter table public.org_assignments add constraint org_assignments_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.org_assignments add constraint org_assignments_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES org_cohorts(id) ON DELETE SET NULL;
alter table public.org_assignments add constraint org_assignments_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_audit_log add constraint org_audit_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id);
alter table public.org_audit_log add constraint org_audit_log_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_cohorts add constraint org_cohorts_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_reviewer_member_id_fkey FOREIGN KEY (reviewer_member_id) REFERENCES org_members(id) ON DELETE CASCADE;
alter table public.org_cross_desk_approval add constraint org_cross_desk_approval_reviewer_team_id_fkey FOREIGN KEY (reviewer_team_id) REFERENCES org_teams(id) ON DELETE SET NULL;
alter table public.org_desk_config add constraint org_desk_config_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_desk_config add constraint org_desk_config_team_id_fkey FOREIGN KEY (team_id) REFERENCES org_teams(id) ON DELETE CASCADE;
alter table public.org_ic_meetings add constraint org_ic_meetings_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);
alter table public.org_ic_meetings add constraint org_ic_meetings_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_invites add constraint org_invites_accepted_by_fkey FOREIGN KEY (accepted_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.org_invites add constraint org_invites_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES org_cohorts(id) ON DELETE SET NULL;
alter table public.org_invites add constraint org_invites_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES auth.users(id);
alter table public.org_invites add constraint org_invites_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_invites add constraint org_invites_team_id_fkey FOREIGN KEY (team_id) REFERENCES org_teams(id) ON DELETE SET NULL;
alter table public.org_meeting_attendees add constraint org_meeting_attendees_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES org_meetings(id) ON DELETE CASCADE;
alter table public.org_meeting_attendees add constraint org_meeting_attendees_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_meeting_votes add constraint org_meeting_votes_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES org_meetings(id) ON DELETE CASCADE;
alter table public.org_meeting_votes add constraint org_meeting_votes_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_meetings add constraint org_meetings_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_meetings add constraint org_meetings_started_by_fkey FOREIGN KEY (started_by) REFERENCES auth.users(id);
alter table public.org_member_permissions add constraint org_member_permissions_granted_by_fkey FOREIGN KEY (granted_by) REFERENCES org_members(id);
alter table public.org_member_permissions add constraint org_member_permissions_org_member_id_fkey FOREIGN KEY (org_member_id) REFERENCES org_members(id) ON DELETE CASCADE;
alter table public.org_members add constraint org_members_cohort_id_fkey FOREIGN KEY (cohort_id) REFERENCES org_cohorts(id) ON DELETE SET NULL;
alter table public.org_members add constraint org_members_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_members add constraint org_members_reports_to_fkey FOREIGN KEY (reports_to) REFERENCES org_members(id) ON DELETE SET NULL;
alter table public.org_members add constraint org_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.org_pitch_deliverables add constraint org_pitch_deliverables_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_pitch_deliverables add constraint org_pitch_deliverables_uploaded_by_member_id_fkey FOREIGN KEY (uploaded_by_member_id) REFERENCES org_members(id);
alter table public.org_pitch_model add constraint org_pitch_model_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_pitch_model add constraint org_pitch_model_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_pitch_model add constraint org_pitch_model_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES org_members(id) ON DELETE SET NULL;
alter table public.org_pitch_model add constraint org_pitch_model_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES org_members(id) ON DELETE SET NULL;
alter table public.org_pitch_signoff add constraint org_pitch_signoff_member_id_fkey FOREIGN KEY (member_id) REFERENCES org_members(id) ON DELETE CASCADE;
alter table public.org_pitch_signoff add constraint org_pitch_signoff_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_pitch_signoff add constraint org_pitch_signoff_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_pitch_stage_history add constraint org_pitch_stage_history_actor_member_id_fkey FOREIGN KEY (actor_member_id) REFERENCES org_members(id);
alter table public.org_pitch_stage_history add constraint org_pitch_stage_history_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_pitch_stage_transition add constraint org_pitch_stage_transition_actor_member_id_fkey FOREIGN KEY (actor_member_id) REFERENCES org_members(id) ON DELETE SET NULL;
alter table public.org_pitch_stage_transition add constraint org_pitch_stage_transition_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_pitch_stage_transition add constraint org_pitch_stage_transition_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_pitch_votes add constraint org_pitch_votes_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE CASCADE;
alter table public.org_pitch_votes add constraint org_pitch_votes_voter_member_id_fkey FOREIGN KEY (voter_member_id) REFERENCES org_members(id) ON DELETE CASCADE;
alter table public.org_pitches add constraint org_pitches_analyst_member_id_fkey FOREIGN KEY (analyst_member_id) REFERENCES org_members(id);
alter table public.org_pitches add constraint org_pitches_approving_pm_member_id_fkey FOREIGN KEY (approving_pm_member_id) REFERENCES org_members(id);
alter table public.org_pitches add constraint org_pitches_ic_meeting_id_fkey FOREIGN KEY (ic_meeting_id) REFERENCES org_ic_meetings(id) ON DELETE SET NULL;
alter table public.org_pitches add constraint org_pitches_monitor_member_id_fkey FOREIGN KEY (monitor_member_id) REFERENCES org_members(id);
alter table public.org_pitches add constraint org_pitches_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_pitches add constraint org_pitches_team_id_fkey FOREIGN KEY (team_id) REFERENCES org_teams(id) ON DELETE SET NULL;
alter table public.org_research_attachments add constraint org_research_attachments_note_id_fkey FOREIGN KEY (note_id) REFERENCES org_research_notes(id) ON DELETE CASCADE;
alter table public.org_research_attachments add constraint org_research_attachments_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_research_attachments add constraint org_research_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);
alter table public.org_research_comments add constraint org_research_comments_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id);
alter table public.org_research_comments add constraint org_research_comments_note_id_fkey FOREIGN KEY (note_id) REFERENCES org_research_notes(id) ON DELETE CASCADE;
alter table public.org_research_comments add constraint org_research_comments_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_research_notes add constraint org_research_notes_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id);
alter table public.org_research_notes add constraint org_research_notes_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_research_notes add constraint org_research_notes_superseded_by_fkey FOREIGN KEY (superseded_by) REFERENCES org_research_notes(id);
alter table public.org_research_notes add constraint org_research_notes_team_id_fkey FOREIGN KEY (team_id) REFERENCES org_teams(id) ON DELETE SET NULL;
alter table public.org_research_versions add constraint org_research_versions_edited_by_fkey FOREIGN KEY (edited_by) REFERENCES auth.users(id);
alter table public.org_research_versions add constraint org_research_versions_note_id_fkey FOREIGN KEY (note_id) REFERENCES org_research_notes(id) ON DELETE CASCADE;
alter table public.org_research_versions add constraint org_research_versions_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_sonar_reports add constraint org_sonar_reports_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.org_sonar_reports add constraint org_sonar_reports_author_member_id_fkey FOREIGN KEY (author_member_id) REFERENCES org_members(id) ON DELETE SET NULL;
alter table public.org_sonar_reports add constraint org_sonar_reports_challenge_of_fkey FOREIGN KEY (challenge_of) REFERENCES org_sonar_reports(id) ON DELETE SET NULL;
alter table public.org_sonar_reports add constraint org_sonar_reports_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.org_sonar_reports add constraint org_sonar_reports_pitch_id_fkey FOREIGN KEY (pitch_id) REFERENCES org_pitches(id) ON DELETE SET NULL;
alter table public.org_sonar_reports add constraint org_sonar_reports_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.org_sonar_reports add constraint org_sonar_reports_team_id_fkey FOREIGN KEY (team_id) REFERENCES org_teams(id) ON DELETE SET NULL;
alter table public.org_teams add constraint org_teams_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;
alter table public.partners add constraint partners_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profile_trade_notes add constraint profile_trade_notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.security_audit_log add constraint security_audit_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.security_audit_log add constraint security_audit_log_target_id_fkey FOREIGN KEY (target_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.sonar_queries add constraint sonar_queries_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE SET NULL;
alter table public.sonar_queries add constraint sonar_queries_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.sonar_research_collections add constraint sonar_research_collections_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.sonar_research_runs add constraint sonar_research_runs_org_id_fkey FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE SET NULL;
alter table public.sonar_research_runs add constraint sonar_research_runs_parent_run_id_fkey FOREIGN KEY (parent_run_id) REFERENCES sonar_research_runs(id) ON DELETE SET NULL;
alter table public.sonar_research_runs add constraint sonar_research_runs_query_id_fkey FOREIGN KEY (query_id) REFERENCES sonar_queries(id) ON DELETE SET NULL;
alter table public.sonar_saved_research add constraint sonar_saved_research_collection_id_fkey FOREIGN KEY (collection_id) REFERENCES sonar_research_collections(id) ON DELETE SET NULL;
alter table public.sonar_saved_research add constraint sonar_saved_research_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES sonar_saved_research(id) ON DELETE SET NULL;
alter table public.sonar_saved_research add constraint sonar_saved_research_run_id_fkey FOREIGN KEY (run_id) REFERENCES sonar_research_runs(id) ON DELETE SET NULL;
alter table public.sonar_saved_research add constraint sonar_saved_research_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.sonar_threads add constraint sonar_threads_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES sonar_threads(id) ON DELETE SET NULL;
alter table public.sonar_threads add constraint sonar_threads_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_portfolios add constraint user_portfolios_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.user_trades add constraint user_trades_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE OR REPLACE FUNCTION public.cleanup_old_security_audit_logs()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform set_config('ezana.audit_retention', 'on', true);
  delete from public.security_audit_log where id in (
    select id from public.security_audit_log
    where created_at < now() - case
      when event_type like '%rate_limit%' then interval '30 days'
      when event_type like 'admin\_%' or event_type like 'account\_%' or severity = 'critical'
        then interval '2 years'
      else interval '90 days'
    end
    order by created_at
    limit 50000
  );
  perform set_config('ezana.audit_retention', '', true);
end;
$function$;
revoke all on function cleanup_old_security_audit_logs() from public, anon, authenticated; grant execute on function cleanup_old_security_audit_logs() to service_role;
CREATE OR REPLACE FUNCTION public.auth_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true;
$function$;
revoke all on function auth_org_ids() from public, anon, authenticated; grant execute on function auth_org_ids() to anon; grant execute on function auth_org_ids() to authenticated; grant execute on function auth_org_ids() to service_role;
CREATE OR REPLACE FUNCTION public.auth_manager_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true
     AND role IN ('executive', 'portfolio_manager');
$function$;
revoke all on function auth_manager_org_ids() from public, anon, authenticated; grant execute on function auth_manager_org_ids() to anon; grant execute on function auth_manager_org_ids() to authenticated; grant execute on function auth_manager_org_ids() to service_role;
CREATE OR REPLACE FUNCTION public.auth_executive_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true
     AND role = 'executive';
$function$;
revoke all on function auth_executive_org_ids() from public, anon, authenticated; grant execute on function auth_executive_org_ids() to anon; grant execute on function auth_executive_org_ids() to authenticated; grant execute on function auth_executive_org_ids() to service_role;
CREATE OR REPLACE FUNCTION public.auth_member_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true;
$function$;
revoke all on function auth_member_ids() from public, anon, authenticated; grant execute on function auth_member_ids() to anon; grant execute on function auth_member_ids() to authenticated; grant execute on function auth_member_ids() to service_role;
CREATE OR REPLACE FUNCTION public.enforce_cross_desk_reason()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.decision = 'object' AND (NEW.reason IS NULL OR length(btrim(NEW.reason)) < 10) THEN
    RAISE EXCEPTION 'An objection requires a written reason (min 10 chars).';
  END IF;
  RETURN NEW;
END;
$function$;
revoke all on function enforce_cross_desk_reason() from public, anon, authenticated; grant execute on function enforce_cross_desk_reason() to anon; grant execute on function enforce_cross_desk_reason() to authenticated; grant execute on function enforce_cross_desk_reason() to service_role;
CREATE OR REPLACE FUNCTION public.auth_targeted_assignment_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT aa.assignment_id
  FROM public.org_assignment_assignees aa
  JOIN public.org_members m
    ON m.user_id = auth.uid()
   AND m.is_active = true
   AND m.org_id = aa.org_id
  WHERE aa.target_type = 'org'
     OR (aa.target_type = 'member' AND aa.target_id = m.id)
     OR (aa.target_type = 'team'   AND aa.target_id = m.team_id)
     OR (aa.target_type = 'cohort' AND aa.target_id = m.cohort_id)
     OR (aa.target_type = 'role'   AND (aa.target_role = m.role
                                     OR aa.target_role = m.title
                                     OR aa.target_role = m.sub_role));
$function$;
revoke all on function auth_targeted_assignment_ids() from public, anon, authenticated; grant execute on function auth_targeted_assignment_ids() to anon; grant execute on function auth_targeted_assignment_ids() to authenticated; grant execute on function auth_targeted_assignment_ids() to service_role;
CREATE OR REPLACE FUNCTION public.profile_allows(p_user_id uuid, p_what text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((
    select case p_what
             when 'trades'  then coalesce(p.privacy_show_trades, true)
             when 'profile' then coalesce((p.user_settings ->> 'privacy_show_profile')::boolean, true)
             else false
           end
    from public.profiles p
    where p.id = p_user_id
  ), false);
$function$;
revoke all on function profile_allows(uuid,text) from public, anon, authenticated; grant execute on function profile_allows(uuid,text) to anon; grant execute on function profile_allows(uuid,text) to authenticated; grant execute on function profile_allows(uuid,text) to service_role;
CREATE OR REPLACE FUNCTION public.profiles_guard_privileged()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if coalesce(new.email_verified, false)
       or coalesce(new.is_partner, false)
       or coalesce(new.is_disabled, false)
       or coalesce(new.is_demo, false)
       or coalesce(new.legacy_user, false)
       or new.subscription_status is not null and new.subscription_status <> 'inactive'
       or new.subscription_plan is not null
       or new.subscription_id is not null
       or new.one_time_plan is not null
       or new.current_plan is not null
       or new.stripe_customer_id is not null
       or new.creator_tier is not null
       or new.partner_type is not null
       or new.deleted_at is not null
       or new.reactivation_token is not null then
      raise exception 'privileged profile fields are server-managed' using errcode = '42501';
    end if;
    new.email := coalesce(auth.jwt() ->> 'email', new.email);
    return new;
  end if;

  if new.subscription_status is distinct from old.subscription_status
     or new.subscription_plan is distinct from old.subscription_plan
     or new.subscription_id is distinct from old.subscription_id
     or new.subscription_source is distinct from old.subscription_source
     or new.current_plan is distinct from old.current_plan
     or new.current_period_end is distinct from old.current_period_end
     or new.subscription_period_end is distinct from old.subscription_period_end
     or new.one_time_plan is distinct from old.one_time_plan
     or new.one_time_plan_purchased_at is distinct from old.one_time_plan_purchased_at
     or new.plan is distinct from old.plan
     or new.stripe_customer_id is distinct from old.stripe_customer_id
     or new.email is distinct from old.email
     or new.email_verified is distinct from old.email_verified
     or new.is_partner is distinct from old.is_partner
     or new.partner_type is distinct from old.partner_type
     or new.partner_verified_at is distinct from old.partner_verified_at
     or new.creator_tier is distinct from old.creator_tier
     or new.is_disabled is distinct from old.is_disabled
     or new.disabled_reason is distinct from old.disabled_reason
     or new.disabled_at is distinct from old.disabled_at
     or new.deleted_at is distinct from old.deleted_at
     or new.deletion_scheduled_for is distinct from old.deletion_scheduled_for
     or new.reactivation_token is distinct from old.reactivation_token
     or new.is_demo is distinct from old.is_demo
     or new.legacy_user is distinct from old.legacy_user
     or new.legacy_number is distinct from old.legacy_number
     or new.lessons_completed_count is distinct from old.lessons_completed_count
     or new.id is distinct from old.id then
    raise exception 'privileged profile fields are server-managed' using errcode = '42501';
  end if;
  return new;
end;
$function$;
revoke all on function profiles_guard_privileged() from public, anon, authenticated; grant execute on function profiles_guard_privileged() to anon; grant execute on function profiles_guard_privileged() to authenticated; grant execute on function profiles_guard_privileged() to service_role;
CREATE OR REPLACE FUNCTION public.ez_is_service_request()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select coalesce(nullif(current_setting('role', true), ''), 'none')
           not in ('authenticated', 'anon');
$function$;
revoke all on function ez_is_service_request() from public, anon, authenticated; grant execute on function ez_is_service_request() to anon; grant execute on function ez_is_service_request() to authenticated; grant execute on function ez_is_service_request() to service_role;
CREATE OR REPLACE FUNCTION public.org_members_guard_privileged()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  is_exec boolean;
begin
  if public.ez_is_service_request() then
    return new;
  end if;

  select exists (
    select 1 from public.org_members m
    where m.user_id = auth.uid() and m.is_active = true
      and m.role = 'executive' and m.org_id = old.org_id
  ) into is_exec;

  if new.org_id is distinct from old.org_id or new.user_id is distinct from old.user_id then
    raise exception 'org_members.org_id/user_id cannot be changed' using errcode = '42501';
  end if;

  if not is_exec and (
       new.role       is distinct from old.role
    or new.tier       is distinct from old.tier
    or new.sub_role   is distinct from old.sub_role
    or new.is_active  is distinct from old.is_active
    or new.can_invite is distinct from old.can_invite
  ) then
    raise exception 'Only an executive can change role, tier, activation or invite rights'
      using errcode = '42501';
  end if;

  -- Nobody, executive included, can change their own role/tier from the browser
  if old.user_id = auth.uid() and (
       new.role is distinct from old.role or new.tier is distinct from old.tier
  ) then
    raise exception 'You cannot change your own role or tier' using errcode = '42501';
  end if;

  return new;
end;
$function$;
revoke all on function org_members_guard_privileged() from public, anon, authenticated; grant execute on function org_members_guard_privileged() to anon; grant execute on function org_members_guard_privileged() to authenticated; grant execute on function org_members_guard_privileged() to service_role;
CREATE OR REPLACE FUNCTION public.org_pitches_guard_workflow()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.ez_is_service_request() then
    return new;
  end if;
  if new.org_id in (select public.auth_manager_org_ids()) then
    return new;
  end if;
  if new.stage                  is distinct from old.stage
  or new.status                 is distinct from old.status
  or new.decision               is distinct from old.decision
  or new.decision_at            is distinct from old.decision_at
  or new.vote_yes_count         is distinct from old.vote_yes_count
  or new.vote_no_count          is distinct from old.vote_no_count
  or new.vote_abstain_count     is distinct from old.vote_abstain_count
  or new.approving_pm_member_id is distinct from old.approving_pm_member_id
  or new.org_id                 is distinct from old.org_id
  or new.analyst_member_id      is distinct from old.analyst_member_id then
    raise exception 'Pitch workflow fields change only through the pitch API' using errcode = '42501';
  end if;
  return new;
end;
$function$;
revoke all on function org_pitches_guard_workflow() from public, anon, authenticated; grant execute on function org_pitches_guard_workflow() to anon; grant execute on function org_pitches_guard_workflow() to authenticated; grant execute on function org_pitches_guard_workflow() to service_role;
CREATE OR REPLACE FUNCTION public.org_sonar_is_reviewer(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.org_members m
     where m.user_id = auth.uid() and m.org_id = p_org and m.is_active = true
       and (m.role in ('executive', 'portfolio_manager')
            or exists (select 1 from public.org_member_permissions p
                        where p.org_member_id = m.id
                          and p.permission_key = 'approve_deliverables'))
  );
$function$;
revoke all on function org_sonar_is_reviewer(uuid) from public, anon, authenticated; grant execute on function org_sonar_is_reviewer(uuid) to anon; grant execute on function org_sonar_is_reviewer(uuid) to authenticated; grant execute on function org_sonar_is_reviewer(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.org_sonar_report_visible(p_org uuid, p_author uuid, p_visibility text, p_team uuid, p_shared uuid[], p_status text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.org_members m
     where m.user_id = auth.uid() and m.org_id = p_org and m.is_active = true
       and (p_author = auth.uid()
            or (m.role in ('executive', 'portfolio_manager') and p_status <> 'draft')
            or p_visibility = 'org'
            or (p_visibility = 'team' and p_team is not null and m.team_id = p_team)
            or (p_visibility = 'executives' and m.role in ('executive', 'portfolio_manager'))
            or (p_visibility = 'members' and auth.uid() = any (p_shared)))
  );
$function$;
revoke all on function org_sonar_report_visible(uuid,uuid,text,uuid,uuid[],text) from public, anon, authenticated; grant execute on function org_sonar_report_visible(uuid,uuid,text,uuid,uuid[],text) to anon; grant execute on function org_sonar_report_visible(uuid,uuid,text,uuid,uuid[],text) to authenticated; grant execute on function org_sonar_report_visible(uuid,uuid,text,uuid,uuid[],text) to service_role;
CREATE OR REPLACE FUNCTION public.org_sonar_report_readable(p_report uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((
    select public.org_sonar_report_visible(r.org_id, r.author_id, r.visibility, r.team_id,
                                           r.shared_with, r.status)
      from public.org_sonar_reports r where r.id = p_report
  ), false);
$function$;
revoke all on function org_sonar_report_readable(uuid) from public, anon, authenticated; grant execute on function org_sonar_report_readable(uuid) to anon; grant execute on function org_sonar_report_readable(uuid) to authenticated; grant execute on function org_sonar_report_readable(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.org_sonar_reports_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_reviewer boolean;
begin
  if new.org_id <> old.org_id or new.author_id <> old.author_id or new.kind <> old.kind then
    raise exception 'A report''s author, organization and kind cannot change' using errcode = '42501';
  end if;
  if new.current_version < old.current_version then
    raise exception 'A report''s version cannot go back' using errcode = '42501';
  end if;
  new.updated_at := now();
  if v_uid is null then
    return new; -- service role (maintenance)
  end if;
  if new.status is distinct from old.status then
    v_reviewer := public.org_sonar_is_reviewer(new.org_id);
    if new.status = 'under_review' then
      if old.status <> 'draft' or v_uid <> old.author_id then
        raise exception 'Only the author submits a draft for review' using errcode = '42501';
      end if;
      new.submitted_at := now();
    elsif new.status = 'approved' then
      if old.status <> 'under_review' or not v_reviewer or v_uid = old.author_id then
        raise exception 'A report under review is approved by a reviewer other than its author'
          using errcode = '42501';
      end if;
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
      new.approved_at := now();
      new.approved_version := new.current_version;
    elsif new.status = 'draft' then
      if old.status = 'under_review' then
        if not (v_uid = old.author_id or v_reviewer) then
          raise exception 'Only the author or a reviewer returns a report' using errcode = '42501';
        end if;
        if v_uid <> old.author_id then
          new.reviewed_by := v_uid;
          new.reviewed_at := now();
        end if;
      elsif old.status = 'approved' then
        -- a new version of an approved report goes back to draft
        if not (new.current_version > old.current_version
                and (v_uid = old.author_id or v_reviewer)) then
          raise exception 'An approved report returns to draft only with a new version'
            using errcode = '42501';
        end if;
      else
        raise exception 'That status change is not allowed' using errcode = '42501';
      end if;
    elsif new.status = 'superseded' then
      if old.status <> 'approved' or not (v_uid = old.author_id or v_reviewer) then
        raise exception 'Only an approved report is superseded' using errcode = '42501';
      end if;
    end if;
  end if;
  if new.status = old.status then
    new.approved_version := old.approved_version;
    new.approved_at := old.approved_at;
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
    new.submitted_at := old.submitted_at;
  end if;
  if new.status = 'draft' and old.status = 'approved' then
    new.approved_version := old.approved_version;
    new.approved_at := old.approved_at;
  end if;
  return new;
end;
$function$;
revoke all on function org_sonar_reports_guard() from public, anon, authenticated; grant execute on function org_sonar_reports_guard() to service_role;
CREATE OR REPLACE FUNCTION public.sonar_shared_research(p_token text)
 RETURNS TABLE(question text, title text, depth text, snapshot jsonb, shared_at timestamp with time zone, saved_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.question, s.title, s.depth, s.snapshot, s.shared_at, s.created_at
  from public.sonar_saved_research s
  where p_token ~ '^[0-9a-f]{64}$'
    and s.share_token = p_token
  limit 1
$function$;
revoke all on function sonar_shared_research(text) from public, anon, authenticated; grant execute on function sonar_shared_research(text) to anon; grant execute on function sonar_shared_research(text) to authenticated; grant execute on function sonar_shared_research(text) to service_role;
CREATE OR REPLACE FUNCTION public.auth_team_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT team_id FROM public.org_members
   WHERE user_id = auth.uid() AND is_active = true AND team_id IS NOT NULL;
$function$;
revoke all on function auth_team_ids() from public, anon, authenticated; grant execute on function auth_team_ids() to authenticated; grant execute on function auth_team_ids() to service_role;
CREATE OR REPLACE FUNCTION public.org_pitch_ballot_counts(p_pitch_ids uuid[])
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
  group by v.pitch_id;
$function$;
revoke all on function org_pitch_ballot_counts(uuid[]) from public, anon, authenticated; grant execute on function org_pitch_ballot_counts(uuid[]) to authenticated; grant execute on function org_pitch_ballot_counts(uuid[]) to service_role;
CREATE OR REPLACE FUNCTION public.org_meeting_ballot_counts(p_meeting_ids uuid[])
 RETURNS TABLE(meeting_id uuid, received integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select v.meeting_id, count(*)::int as received
  from public.org_meeting_votes v
  where v.meeting_id = any (p_meeting_ids)
    and v.org_id in (select public.auth_org_ids())
  group by v.meeting_id;
$function$;
revoke all on function org_meeting_ballot_counts(uuid[]) from public, anon, authenticated; grant execute on function org_meeting_ballot_counts(uuid[]) to authenticated; grant execute on function org_meeting_ballot_counts(uuid[]) to service_role;
CREATE OR REPLACE FUNCTION public.org_member_default_rights(p_role text, p_sub_role text, p_tier text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  with sub as (
    select case
      when p_role = 'portfolio_manager' then
        case
          when p_sub_role in ('Senior PM', 'PM', 'Junior PM') then p_sub_role
          when p_tier = 'senior_portfolio_manager' then 'Senior PM'
          when p_tier = 'junior_portfolio_manager' then 'Junior PM'
          else 'PM'
        end
      when p_role = 'analyst' then
        case
          when p_sub_role in ('Senior Analyst', 'Analyst', 'Junior Analyst', 'Quantitative Analyst') then p_sub_role
          when p_tier = 'senior_analyst' then 'Senior Analyst'
          when p_tier = 'junior_analyst' then 'Junior Analyst'
          when p_tier = 'quant_analyst' then 'Quantitative Analyst'
          else 'Analyst'
        end
      else null
    end as s
  )
  select case
    when p_role = 'executive' then array['flag_positions','manage_positions','upload_deliverables','view_analytics','create_events','send_to_team','grant_permissions']
    when p_role = 'portfolio_manager' then case (select s from sub)
      when 'Senior PM' then array['flag_positions','manage_positions','upload_deliverables','view_team_analytics','create_events','approve_deliverables','send_to_team','grant_permissions']
      when 'PM' then array['flag_positions','manage_positions','upload_deliverables','view_team_analytics','send_to_team','grant_permissions']
      else array['flag_positions','manage_positions','upload_deliverables','view_team_analytics','send_to_team']
    end
    when p_role = 'analyst' then case (select s from sub)
      when 'Senior Analyst' then array['flag_positions','upload_deliverables','view_team_analytics','send_to_team']
      when 'Junior Analyst' then array['upload_deliverables']
      else array['upload_deliverables','view_team_analytics','send_to_team']
    end
    else array[]::text[]
  end;
$function$;
revoke all on function org_member_default_rights(text,text,text) from public, anon, authenticated; grant execute on function org_member_default_rights(text,text,text) to authenticated; grant execute on function org_member_default_rights(text,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.org_member_holds_right(p_member_id uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.org_members m
     where m.id = p_member_id and m.is_active = true
       and (
         (m.role = 'executive' and p_key in ('flag_positions','manage_positions','upload_deliverables','view_team_analytics','view_analytics','create_events','approve_deliverables','send_to_team'))
         or p_key = any (public.org_member_default_rights(m.role, m.sub_role, to_jsonb(m)->>'tier'))
         or exists (select 1 from public.org_member_permissions p
                     where p.org_member_id = m.id and p.permission_key = p_key)
       )
  );
$function$;
revoke all on function org_member_holds_right(uuid,text) from public, anon, authenticated; grant execute on function org_member_holds_right(uuid,text) to authenticated; grant execute on function org_member_holds_right(uuid,text) to service_role;
CREATE OR REPLACE FUNCTION public.auth_direct_report_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select t.id
    from public.org_members t
    join public.org_members mgr on mgr.id = t.reports_to and mgr.org_id = t.org_id
   where mgr.user_id = auth.uid() and mgr.is_active = true
     and t.is_active = true and t.id <> mgr.id
     and t.user_id is distinct from auth.uid();
$function$;
revoke all on function auth_direct_report_ids() from public, anon, authenticated; grant execute on function auth_direct_report_ids() to authenticated; grant execute on function auth_direct_report_ids() to service_role;
CREATE OR REPLACE FUNCTION public.auth_can_revoke_right(p_target uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p_key in ('flag_positions','manage_positions','upload_deliverables','view_team_analytics','view_analytics','create_events','approve_deliverables','send_to_team')
     and exists (
       select 1
         from public.org_members t
         join public.org_members mgr on mgr.id = t.reports_to and mgr.org_id = t.org_id
        where t.id = p_target and t.is_active = true and t.id <> mgr.id
          and t.user_id is distinct from auth.uid()
          and mgr.user_id = auth.uid() and mgr.is_active = true
          and 'grant_permissions' = any (public.org_member_default_rights(mgr.role, mgr.sub_role, to_jsonb(mgr)->>'tier'))
     );
$function$;
revoke all on function auth_can_revoke_right(uuid,text) from public, anon, authenticated; grant execute on function auth_can_revoke_right(uuid,text) to authenticated; grant execute on function auth_can_revoke_right(uuid,text) to service_role;
CREATE OR REPLACE FUNCTION public.auth_can_grant_right(p_target uuid, p_key text, p_granted_by uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.auth_can_revoke_right(p_target, p_key)
     and exists (
       select 1 from public.org_members t
        where t.id = p_target and t.reports_to = p_granted_by
     )
     and public.org_member_holds_right(p_granted_by, p_key);
$function$;
revoke all on function auth_can_grant_right(uuid,text,uuid) from public, anon, authenticated; grant execute on function auth_can_grant_right(uuid,text,uuid) to authenticated; grant execute on function auth_can_grant_right(uuid,text,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.admin_users_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function admin_users_guard() from public, anon, authenticated; grant execute on function admin_users_guard() to service_role;
CREATE OR REPLACE FUNCTION public.council_owns(p_kind text, p_id uuid, p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case p_kind
    when 'assignment' then exists (select 1 from public.org_assignments x where x.id = p_id and x.org_id = p_org)
    when 'note' then exists (select 1 from public.org_research_notes x where x.id = p_id and x.org_id = p_org)
    when 'meeting' then exists (select 1 from public.org_meetings x where x.id = p_id and x.org_id = p_org)
    when 'pitch' then exists (select 1 from public.org_pitches x where x.id = p_id and x.org_id = p_org)
    when 'flag' then exists (select 1 from public.org_position_flags x where x.id = p_id and x.org_id = p_org)
    when 'applicant' then exists (select 1 from public.org_applicants x where x.id = p_id and x.org_id = p_org)
    when 'member' then exists (select 1 from public.org_members x where x.id = p_id and x.org_id = p_org)
    else false
  end
  and p_org in (select public.auth_org_ids());
$function$;
revoke all on function council_owns(text,uuid,uuid) from public, anon, authenticated; grant execute on function council_owns(text,uuid,uuid) to authenticated; grant execute on function council_owns(text,uuid,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.pitch_member_ok(p_pitch uuid, p_member uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.org_pitches p
    join public.org_members m on m.id = p_member and m.org_id = p.org_id and m.is_active
    where p.id = p_pitch and p.org_id in (select public.auth_org_ids())
  );
$function$;
revoke all on function pitch_member_ok(uuid,uuid) from public, anon, authenticated; grant execute on function pitch_member_ok(uuid,uuid) to authenticated; grant execute on function pitch_member_ok(uuid,uuid) to service_role;
CREATE OR REPLACE FUNCTION public.sonar_share_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.share_token is not null
     and (tg_op = 'INSERT' or new.share_token is distinct from old.share_token)
     and exists (
       select 1 from public.org_members m where m.user_id = new.user_id and m.is_active
     ) then
    raise exception 'Council members share research inside their council' using errcode = '42501';
  end if;
  return new;
end;
$function$;
revoke all on function sonar_share_guard() from public, anon, authenticated; grant execute on function sonar_share_guard() to service_role;
CREATE OR REPLACE FUNCTION public.security_audit_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('ezana.audit_retention', true), '') = 'on' then
    return old;
  end if;
  raise exception 'The security log is append-only' using errcode = '42501';
end;
$function$;
revoke all on function security_audit_append_only() from public, anon, authenticated; grant execute on function security_audit_append_only() to service_role;
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon, authenticated, service_role;
grant select,insert,update,delete on public.admin_users to service_role;
alter table public.community_posts enable row level security;
revoke all on public.community_posts from anon, authenticated, service_role;
grant select,insert,update,delete on public.community_posts to service_role; grant select,insert,update,delete on public.community_posts to authenticated; grant select,insert,update,delete on public.community_posts to anon;
create policy "Anyone can read posts" on public.community_posts as PERMISSIVE for SELECT to public using (true);
create policy "Users can create posts" on public.community_posts as PERMISSIVE for INSERT to public with check ((auth.uid() = user_id));
create policy "Users can delete own posts" on public.community_posts as PERMISSIVE for DELETE to public using ((auth.uid() = user_id));
create policy "Users can update own posts" on public.community_posts as PERMISSIVE for UPDATE to public using ((auth.uid() = user_id));
alter table public.creator_calls enable row level security;
revoke all on public.creator_calls from anon, authenticated, service_role;
grant select,insert,update,delete on public.creator_calls to service_role; grant select,insert,update,delete on public.creator_calls to authenticated; grant insert,update,delete on public.creator_calls to anon;
create policy "Creators can create calls" on public.creator_calls as PERMISSIVE for INSERT to public with check ((auth.uid() = creator_id));
create policy "Creators can update own calls" on public.creator_calls as PERMISSIVE for UPDATE to public using ((auth.uid() = creator_id));
create policy "Signed-in users read" on public.creator_calls as PERMISSIVE for SELECT to authenticated using (true);
create policy "active partners publish" on public.creator_calls as RESTRICTIVE for INSERT to public with check ((EXISTS ( SELECT 1
   FROM partners p
  WHERE ((p.user_id = ( SELECT auth.uid() AS uid)) AND (p.status = 'active'::text)))));
alter table public.org_applicant_scores enable row level security;
revoke all on public.org_applicant_scores from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_applicant_scores to service_role; grant select,insert,update,delete on public.org_applicant_scores to authenticated; grant select,insert,update,delete on public.org_applicant_scores to anon;
create policy "active members only" on public.org_applicant_scores as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "read applicant scores" on public.org_applicant_scores as PERMISSIVE for SELECT to public using (((interviewer_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
create policy "same council insert" on public.org_applicant_scores as RESTRICTIVE for INSERT to public with check (council_owns('applicant'::text, applicant_id, org_id));
create policy "same council update" on public.org_applicant_scores as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('applicant'::text, applicant_id, org_id));
create policy "write applicant scores" on public.org_applicant_scores as PERMISSIVE for ALL to public using (((interviewer_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))))) with check (((interviewer_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
alter table public.org_applicants enable row level security;
revoke all on public.org_applicants from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_applicants to service_role; grant select,insert,update,delete on public.org_applicants to authenticated; grant select,insert,update,delete on public.org_applicants to anon;
create policy "managers write applicants" on public.org_applicants as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
create policy "read applicants" on public.org_applicants as PERMISSIVE for SELECT to public using (((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))) OR (EXISTS ( SELECT 1
   FROM org_applicant_scores s
  WHERE ((s.applicant_id = s.id) AND (s.interviewer_id IN ( SELECT org_members.id
           FROM org_members
          WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))))))));
alter table public.org_application_forms enable row level security;
revoke all on public.org_application_forms from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_application_forms to service_role; grant select,insert,update,delete on public.org_application_forms to authenticated; grant select,insert,update,delete on public.org_application_forms to anon;
create policy "managers manage forms" on public.org_application_forms as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
alter table public.org_assignment_attachments enable row level security;
revoke all on public.org_assignment_attachments from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_assignment_attachments to service_role; grant select,insert,update,delete on public.org_assignment_attachments to authenticated; grant select,insert,update,delete on public.org_assignment_attachments to anon;
create policy "active members only" on public.org_assignment_attachments as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "read assignment attachments" on public.org_assignment_attachments as PERMISSIVE for SELECT to public using (((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))) OR (uploaded_by = auth.uid()) OR (EXISTS ( SELECT 1
   FROM org_assignments a
  WHERE ((a.id = org_assignment_attachments.assignment_id) AND (a.assigned_to = auth.uid()))))));
create policy "same council insert" on public.org_assignment_attachments as RESTRICTIVE for INSERT to public with check (council_owns('assignment'::text, assignment_id, org_id));
create policy "same council update" on public.org_assignment_attachments as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('assignment'::text, assignment_id, org_id));
create policy "uploader or manager writes attachments" on public.org_assignment_attachments as PERMISSIVE for ALL to public using (((uploaded_by = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))))) with check (((uploaded_by = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
alter table public.org_assignments enable row level security;
revoke all on public.org_assignments from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_assignments to service_role; grant select,insert,update,delete on public.org_assignments to authenticated; grant select,insert,update,delete on public.org_assignments to anon;
create policy "active members only" on public.org_assignments as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "assignees update own assignment" on public.org_assignments as PERMISSIVE for UPDATE to public using ((assigned_to = auth.uid())) with check ((assigned_to = auth.uid()));
create policy "managers write assignments" on public.org_assignments as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
create policy "members read own assignments" on public.org_assignments as PERMISSIVE for SELECT to public using (((assigned_to = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
create policy "members read targeted assignments" on public.org_assignments as PERMISSIVE for SELECT to public using ((id IN ( SELECT auth_targeted_assignment_ids() AS auth_targeted_assignment_ids)));
alter table public.org_audit_log enable row level security;
revoke all on public.org_audit_log from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_audit_log to service_role; grant select,insert,update,delete on public.org_audit_log to authenticated; grant select,insert,update,delete on public.org_audit_log to anon;
create policy "executives read audit" on public.org_audit_log as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = 'executive'::text) AND (org_members.is_active = true)))));
alter table public.org_cohorts enable row level security;
revoke all on public.org_cohorts from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_cohorts to service_role; grant select,insert,update,delete on public.org_cohorts to authenticated; grant select,insert,update,delete on public.org_cohorts to anon;
create policy "executives write cohorts" on public.org_cohorts as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = 'executive'::text) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = 'executive'::text) AND (org_members.is_active = true)))));
create policy "members read cohorts" on public.org_cohorts as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
alter table public.org_cross_desk_approval enable row level security;
revoke all on public.org_cross_desk_approval from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_cross_desk_approval to service_role; grant select,insert,update,delete on public.org_cross_desk_approval to authenticated; grant select,insert,update,delete on public.org_cross_desk_approval to anon;
create policy "active members only" on public.org_cross_desk_approval as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "members read cross desk" on public.org_cross_desk_approval as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "members write own cross desk" on public.org_cross_desk_approval as PERMISSIVE for INSERT to public with check ((reviewer_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)));
create policy "same council insert" on public.org_cross_desk_approval as RESTRICTIVE for INSERT to public with check (council_owns('pitch'::text, pitch_id, org_id));
create policy "same council update" on public.org_cross_desk_approval as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('pitch'::text, pitch_id, org_id));
alter table public.org_desk_config enable row level security;
revoke all on public.org_desk_config from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_desk_config to service_role; grant select,insert,update,delete on public.org_desk_config to authenticated; grant select,insert,update,delete on public.org_desk_config to anon;
create policy "managers write desk config" on public.org_desk_config as PERMISSIVE for ALL to public using ((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids))) with check ((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)));
create policy "members read desk config" on public.org_desk_config as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
alter table public.org_ic_meetings enable row level security;
revoke all on public.org_ic_meetings from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_ic_meetings to service_role; grant select,insert,update,delete on public.org_ic_meetings to authenticated; grant select,insert,update,delete on public.org_ic_meetings to anon;
create policy "managers write ic meetings" on public.org_ic_meetings as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
create policy "members read ic meetings" on public.org_ic_meetings as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
alter table public.org_invites enable row level security;
revoke all on public.org_invites from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_invites to service_role; grant select,insert,update,delete on public.org_invites to authenticated; grant select,insert,update,delete on public.org_invites to anon;
create policy "execs manage invites" on public.org_invites as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = 'executive'::text) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = 'executive'::text) AND (org_members.is_active = true)))));
alter table public.org_meeting_attendees enable row level security;
revoke all on public.org_meeting_attendees from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_meeting_attendees to service_role; grant select,insert,update,delete on public.org_meeting_attendees to authenticated; grant select,insert,update,delete on public.org_meeting_attendees to anon;
create policy "active members only" on public.org_meeting_attendees as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "read meeting attendees" on public.org_meeting_attendees as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
create policy "same council insert" on public.org_meeting_attendees as RESTRICTIVE for INSERT to public with check (council_owns('meeting'::text, meeting_id, org_id));
create policy "same council update" on public.org_meeting_attendees as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('meeting'::text, meeting_id, org_id));
create policy "write meeting attendees" on public.org_meeting_attendees as PERMISSIVE for ALL to public using (((member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))))) with check (((member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
alter table public.org_meeting_votes enable row level security;
revoke all on public.org_meeting_votes from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_meeting_votes to service_role; grant select,insert,update,delete on public.org_meeting_votes to authenticated; grant select,insert,update,delete on public.org_meeting_votes to anon;
create policy "active members only" on public.org_meeting_votes as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "cast meeting vote" on public.org_meeting_votes as PERMISSIVE for INSERT to public with check (((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)) OR (org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids))));
create policy "change meeting vote" on public.org_meeting_votes as PERMISSIVE for UPDATE to public using (((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)) OR (org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)))) with check (((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)) OR (org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids))));
create policy "own vote delete" on public.org_meeting_votes as RESTRICTIVE for DELETE to public using ((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)));
create policy "own vote insert" on public.org_meeting_votes as RESTRICTIVE for INSERT to public with check ((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)));
create policy "own vote update" on public.org_meeting_votes as RESTRICTIVE for UPDATE to public using ((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids))) with check ((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)));
create policy "read meeting votes" on public.org_meeting_votes as PERMISSIVE for SELECT to public using (((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)) OR ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND (meeting_id IN ( SELECT m.id
   FROM org_meetings m
  WHERE ((m.org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND (m.status = 'closed'::text)))))));
create policy "remove meeting vote" on public.org_meeting_votes as PERMISSIVE for DELETE to public using (((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)) OR (org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids))));
create policy "same council insert" on public.org_meeting_votes as RESTRICTIVE for INSERT to public with check (council_owns('meeting'::text, meeting_id, org_id));
create policy "same council update" on public.org_meeting_votes as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('meeting'::text, meeting_id, org_id));
alter table public.org_meetings enable row level security;
revoke all on public.org_meetings from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_meetings to service_role; grant select,insert,update,delete on public.org_meetings to authenticated; grant select,insert,update,delete on public.org_meetings to anon;
create policy "managers run meetings" on public.org_meetings as PERMISSIVE for ALL to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))) with check ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
create policy "members read meetings" on public.org_meetings as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
alter table public.org_member_permissions enable row level security;
revoke all on public.org_member_permissions from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_member_permissions to service_role; grant select,insert,update,delete on public.org_member_permissions to authenticated; grant select,insert,update,delete on public.org_member_permissions to anon;
create policy "grantors add direct report permissions" on public.org_member_permissions as PERMISSIVE for INSERT to public with check (auth_can_grant_right(org_member_id, permission_key, granted_by));
create policy "grantors revoke direct report permissions" on public.org_member_permissions as PERMISSIVE for DELETE to public using (auth_can_revoke_right(org_member_id, permission_key));
create policy "grantors update direct report permissions" on public.org_member_permissions as PERMISSIVE for UPDATE to public using (auth_can_revoke_right(org_member_id, permission_key)) with check (auth_can_grant_right(org_member_id, permission_key, granted_by));
create policy "members read own permission overrides" on public.org_member_permissions as PERMISSIVE for SELECT to public using ((org_member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
create policy "supervisors read direct report permissions" on public.org_member_permissions as PERMISSIVE for SELECT to public using ((org_member_id IN ( SELECT auth_direct_report_ids() AS auth_direct_report_ids)));
alter table public.org_members enable row level security;
revoke all on public.org_members from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_members to service_role; grant select,insert,update,delete on public.org_members to authenticated; grant select,insert,update,delete on public.org_members to anon;
create policy "Org members read members" on public.org_members as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "Users read own org membership" on public.org_members as PERMISSIVE for SELECT to public using ((user_id = auth.uid()));
create policy "managers update org members" on public.org_members as PERMISSIVE for UPDATE to public using ((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids))) with check ((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)));
alter table public.org_pitch_deliverables enable row level security;
revoke all on public.org_pitch_deliverables from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitch_deliverables to service_role; grant select,insert,update,delete on public.org_pitch_deliverables to authenticated; grant select,insert,update,delete on public.org_pitch_deliverables to anon;
create policy "members insert deliverables" on public.org_pitch_deliverables as PERMISSIVE for INSERT to public with check ((pitch_id IN ( SELECT org_pitches.id
   FROM org_pitches
  WHERE (org_pitches.org_id IN ( SELECT org_members.org_id
           FROM org_members
          WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))))));
create policy "org members read deliverables" on public.org_pitch_deliverables as PERMISSIVE for SELECT to public using ((pitch_id IN ( SELECT org_pitches.id
   FROM org_pitches
  WHERE (org_pitches.org_id IN ( SELECT org_members.org_id
           FROM org_members
          WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))))));
alter table public.org_pitch_model enable row level security;
revoke all on public.org_pitch_model from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitch_model to service_role; grant select,insert,update,delete on public.org_pitch_model to authenticated; grant select,insert,update,delete on public.org_pitch_model to anon;
create policy "members read pitch models" on public.org_pitch_model as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "members write pitch models" on public.org_pitch_model as PERMISSIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
alter table public.org_pitch_signoff enable row level security;
revoke all on public.org_pitch_signoff from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitch_signoff to service_role; grant select,insert,update,delete on public.org_pitch_signoff to authenticated; grant select,insert,update,delete on public.org_pitch_signoff to anon;
create policy "active members only" on public.org_pitch_signoff as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "members delete own signoffs" on public.org_pitch_signoff as PERMISSIVE for DELETE to public using ((member_id IN ( SELECT auth_member_ids() AS auth_member_ids)));
create policy "members read signoffs" on public.org_pitch_signoff as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "members write own signoffs" on public.org_pitch_signoff as PERMISSIVE for INSERT to public with check ((member_id IN ( SELECT auth_member_ids() AS auth_member_ids)));
create policy "same council insert" on public.org_pitch_signoff as RESTRICTIVE for INSERT to public with check (council_owns('pitch'::text, pitch_id, org_id));
create policy "same council update" on public.org_pitch_signoff as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('pitch'::text, pitch_id, org_id));
alter table public.org_pitch_stage_history enable row level security;
revoke all on public.org_pitch_stage_history from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitch_stage_history to service_role; grant select,insert,update,delete on public.org_pitch_stage_history to authenticated; grant select,insert,update,delete on public.org_pitch_stage_history to anon;
create policy "members insert pitch history" on public.org_pitch_stage_history as PERMISSIVE for INSERT to public with check ((pitch_id IN ( SELECT org_pitches.id
   FROM org_pitches
  WHERE (org_pitches.org_id IN ( SELECT org_members.org_id
           FROM org_members
          WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))))));
create policy "org members read pitch history" on public.org_pitch_stage_history as PERMISSIVE for SELECT to public using ((pitch_id IN ( SELECT org_pitches.id
   FROM org_pitches
  WHERE (org_pitches.org_id IN ( SELECT org_members.org_id
           FROM org_members
          WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))))));
alter table public.org_pitch_stage_transition enable row level security;
revoke all on public.org_pitch_stage_transition from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitch_stage_transition to service_role; grant select,insert on public.org_pitch_stage_transition to authenticated; grant select,insert,update,delete on public.org_pitch_stage_transition to anon;
create policy "members insert stage transitions" on public.org_pitch_stage_transition as PERMISSIVE for INSERT to public with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "members read stage transitions" on public.org_pitch_stage_transition as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
alter table public.org_pitch_votes enable row level security;
revoke all on public.org_pitch_votes from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitch_votes to service_role; grant select,insert,update,delete on public.org_pitch_votes to authenticated; grant select,insert,update,delete on public.org_pitch_votes to anon;
create policy "members insert votes" on public.org_pitch_votes as PERMISSIVE for INSERT to public with check ((voter_member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
create policy "members update own votes" on public.org_pitch_votes as PERMISSIVE for UPDATE to public using ((voter_member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true))))) with check ((voter_member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
create policy "org members read votes" on public.org_pitch_votes as PERMISSIVE for SELECT to public using (((voter_member_id IN ( SELECT auth_member_ids() AS auth_member_ids)) OR (pitch_id IN ( SELECT p.id
   FROM (org_pitches p
     LEFT JOIN org_ic_meetings m ON ((m.id = p.ic_meeting_id)))
  WHERE ((p.org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND (NOT ((m.id IS NOT NULL) AND (m.ballot_type = 'blind'::text) AND (m.status <> 'closed'::text))))))));
create policy "same council insert" on public.org_pitch_votes as RESTRICTIVE for INSERT to public with check (pitch_member_ok(pitch_id, voter_member_id));
create policy "same council update" on public.org_pitch_votes as RESTRICTIVE for UPDATE to public using (true) with check (pitch_member_ok(pitch_id, voter_member_id));
alter table public.org_pitches enable row level security;
revoke all on public.org_pitches from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_pitches to service_role; grant select,insert,update,delete on public.org_pitches to authenticated; grant select,insert,update,delete on public.org_pitches to anon;
create policy "members insert pitches" on public.org_pitches as PERMISSIVE for INSERT to public with check (((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))) AND (analyst_member_id IN ( SELECT org_members.id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true))))));
create policy "members update pitches in org" on public.org_pitches as PERMISSIVE for UPDATE to public using (((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)) OR (analyst_member_id IN ( SELECT m.id
   FROM org_members m
  WHERE ((m.user_id = auth.uid()) AND (m.is_active = true)))))) with check (((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)) OR (analyst_member_id IN ( SELECT m.id
   FROM org_members m
  WHERE ((m.user_id = auth.uid()) AND (m.is_active = true))))));
create policy "org members read pitches" on public.org_pitches as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
alter table public.org_research_attachments enable row level security;
revoke all on public.org_research_attachments from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_research_attachments to service_role; grant select,insert,update,delete on public.org_research_attachments to authenticated; grant select,insert,update,delete on public.org_research_attachments to anon;
create policy "active members only" on public.org_research_attachments as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "read research attachments" on public.org_research_attachments as PERMISSIVE for SELECT to public using ((EXISTS ( SELECT 1
   FROM org_research_notes n
  WHERE ((n.id = org_research_attachments.note_id) AND (n.org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND ((n.author_id = auth.uid()) OR (n.visibility = 'org'::text) OR ((n.visibility = 'team'::text) AND ((n.org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)) OR ((n.team_id IS NOT NULL) AND (n.team_id IN ( SELECT auth_team_ids() AS auth_team_ids))))))))));
create policy "same council insert" on public.org_research_attachments as RESTRICTIVE for INSERT to public with check (council_owns('note'::text, note_id, org_id));
create policy "same council update" on public.org_research_attachments as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('note'::text, note_id, org_id));
create policy "write research attachments" on public.org_research_attachments as PERMISSIVE for ALL to public using (((uploaded_by = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))))) with check (((uploaded_by = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
alter table public.org_research_comments enable row level security;
revoke all on public.org_research_comments from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_research_comments to service_role; grant select,insert,update,delete on public.org_research_comments to authenticated; grant select,insert,update,delete on public.org_research_comments to anon;
create policy "active members only" on public.org_research_comments as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "read research comments" on public.org_research_comments as PERMISSIVE for SELECT to public using ((EXISTS ( SELECT 1
   FROM org_research_notes n
  WHERE ((n.id = org_research_comments.note_id) AND (n.org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND ((n.author_id = auth.uid()) OR (n.visibility = 'org'::text) OR ((n.visibility = 'team'::text) AND ((n.org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)) OR ((n.team_id IS NOT NULL) AND (n.team_id IN ( SELECT auth_team_ids() AS auth_team_ids))))))))));
create policy "same council insert" on public.org_research_comments as RESTRICTIVE for INSERT to public with check (council_owns('note'::text, note_id, org_id));
create policy "same council update" on public.org_research_comments as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('note'::text, note_id, org_id));
create policy "write research comments" on public.org_research_comments as PERMISSIVE for ALL to public using (((author_id = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))))) with check (((author_id = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
alter table public.org_research_notes enable row level security;
revoke all on public.org_research_notes from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_research_notes to service_role; grant select,insert,update,delete on public.org_research_notes to authenticated; grant select,insert,update,delete on public.org_research_notes to anon;
create policy "managers delete notes" on public.org_research_notes as PERMISSIVE for DELETE to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
create policy "managers moderate notes" on public.org_research_notes as PERMISSIVE for UPDATE to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))));
create policy "members read notes" on public.org_research_notes as PERMISSIVE for SELECT to public using (((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND ((author_id = auth.uid()) OR (visibility = 'org'::text) OR ((visibility = 'team'::text) AND ((org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)) OR ((team_id IS NOT NULL) AND (team_id IN ( SELECT auth_team_ids() AS auth_team_ids))))))));
create policy "members write own notes" on public.org_research_notes as PERMISSIVE for ALL to public using (((author_id = auth.uid()) AND (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))))) with check (((author_id = auth.uid()) AND (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true))))));
alter table public.org_research_versions enable row level security;
revoke all on public.org_research_versions from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_research_versions to service_role; grant select,insert,update,delete on public.org_research_versions to authenticated; grant select,insert,update,delete on public.org_research_versions to anon;
create policy "active members only" on public.org_research_versions as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy "read research versions" on public.org_research_versions as PERMISSIVE for SELECT to public using ((EXISTS ( SELECT 1
   FROM org_research_notes n
  WHERE ((n.id = org_research_versions.note_id) AND (n.org_id IN ( SELECT auth_org_ids() AS auth_org_ids)) AND ((n.author_id = auth.uid()) OR (n.visibility = 'org'::text) OR ((n.visibility = 'team'::text) AND ((n.org_id IN ( SELECT auth_manager_org_ids() AS auth_manager_org_ids)) OR ((n.team_id IS NOT NULL) AND (n.team_id IN ( SELECT auth_team_ids() AS auth_team_ids))))))))));
create policy "same council insert" on public.org_research_versions as RESTRICTIVE for INSERT to public with check (council_owns('note'::text, note_id, org_id));
create policy "same council update" on public.org_research_versions as RESTRICTIVE for UPDATE to public using (true) with check (council_owns('note'::text, note_id, org_id));
create policy "write research versions" on public.org_research_versions as PERMISSIVE for ALL to public using (((edited_by = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true)))))) with check (((edited_by = auth.uid()) OR (org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.role = ANY (ARRAY['executive'::text, 'portfolio_manager'::text])) AND (org_members.is_active = true))))));
alter table public.org_sonar_reports enable row level security;
revoke all on public.org_sonar_reports from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_sonar_reports to service_role; grant select,insert,update,delete on public.org_sonar_reports to authenticated; grant select,insert,update,delete on public.org_sonar_reports to anon;
create policy "active members only" on public.org_sonar_reports as RESTRICTIVE for ALL to public using ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
create policy org_sonar_reports_delete on public.org_sonar_reports as PERMISSIVE for DELETE to authenticated using (((author_id = auth.uid()) AND (status = 'draft'::text)));
create policy org_sonar_reports_insert on public.org_sonar_reports as PERMISSIVE for INSERT to authenticated with check (((author_id = auth.uid()) AND (status = 'draft'::text) AND (org_id IN ( SELECT auth_org_ids() AS auth_org_ids))));
create policy org_sonar_reports_read on public.org_sonar_reports as PERMISSIVE for SELECT to authenticated using (org_sonar_report_visible(org_id, author_id, visibility, team_id, shared_with, status));
create policy org_sonar_reports_update on public.org_sonar_reports as PERMISSIVE for UPDATE to authenticated using ((((author_id = auth.uid()) OR org_sonar_is_reviewer(org_id)) AND (org_id IN ( SELECT auth_org_ids() AS auth_org_ids)))) with check ((org_id IN ( SELECT auth_org_ids() AS auth_org_ids)));
alter table public.org_teams enable row level security;
revoke all on public.org_teams from anon, authenticated, service_role;
grant select,insert,update,delete on public.org_teams to service_role; grant select,insert,update,delete on public.org_teams to authenticated; grant select,insert,update,delete on public.org_teams to anon;
create policy "Org members read teams" on public.org_teams as PERMISSIVE for SELECT to public using ((org_id IN ( SELECT org_members.org_id
   FROM org_members
  WHERE ((org_members.user_id = auth.uid()) AND (org_members.is_active = true)))));
alter table public.organizations enable row level security;
revoke all on public.organizations from anon, authenticated, service_role;
grant select,insert,update,delete on public.organizations to service_role; grant select,insert,update,delete on public.organizations to authenticated;
create policy "Signed-in users read organizations" on public.organizations as PERMISSIVE for SELECT to authenticated using (true);
alter table public.partners enable row level security;
revoke all on public.partners from anon, authenticated, service_role;
grant select,insert,update,delete on public.partners to service_role; grant select on public.partners to authenticated; grant select on public.partners to anon;
create policy "Users read own partner record" on public.partners as PERMISSIVE for SELECT to public using ((auth.uid() = user_id));
alter table public.profile_trade_notes enable row level security;
revoke all on public.profile_trade_notes from anon, authenticated, service_role;
grant select,insert,update,delete on public.profile_trade_notes to service_role; grant select,insert,update,delete on public.profile_trade_notes to authenticated; grant select,insert,update,delete on public.profile_trade_notes to anon;
create policy "ptn own delete" on public.profile_trade_notes as PERMISSIVE for DELETE to authenticated using ((user_id = auth.uid()));
create policy "ptn own insert" on public.profile_trade_notes as PERMISSIVE for INSERT to authenticated with check ((user_id = auth.uid()));
create policy "ptn own update" on public.profile_trade_notes as PERMISSIVE for UPDATE to authenticated using ((user_id = auth.uid()));
create policy "ptn public read" on public.profile_trade_notes as PERMISSIVE for SELECT to authenticated using (((is_public = true) OR (user_id = auth.uid())));
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated, service_role;
grant select,insert,update,delete on public.profiles to service_role; grant select,delete on public.profiles to authenticated;
create policy "Users can insert own profile" on public.profiles as PERMISSIVE for INSERT to public with check ((auth.uid() = id));
create policy "Users can read own profile" on public.profiles as PERMISSIVE for SELECT to public using ((auth.uid() = id));
create policy "Users can update own profile" on public.profiles as PERMISSIVE for UPDATE to public using ((auth.uid() = id)) with check ((auth.uid() = id));
create policy "Users can view own profile" on public.profiles as PERMISSIVE for SELECT to public using ((auth.uid() = id));
create policy "Users insert own profile" on public.profiles as PERMISSIVE for INSERT to public with check ((auth.uid() = id));
alter table public.security_audit_log enable row level security;
revoke all on public.security_audit_log from anon, authenticated, service_role;
grant select,insert on public.security_audit_log to service_role;
create policy "service role audit log access" on public.security_audit_log as PERMISSIVE for ALL to public using ((auth.role() = 'service_role'::text)) with check ((auth.role() = 'service_role'::text));
alter table public.sonar_queries enable row level security;
revoke all on public.sonar_queries from anon, authenticated, service_role;
grant select,insert,update,delete on public.sonar_queries to service_role; grant select,insert,update,delete on public.sonar_queries to authenticated; grant select,insert,update,delete on public.sonar_queries to anon;
create policy sonar_queries_select_own on public.sonar_queries as PERMISSIVE for SELECT to public using ((auth.uid() = user_id));
alter table public.sonar_research_collections enable row level security;
revoke all on public.sonar_research_collections from anon, authenticated, service_role;
grant select,insert,update,delete on public.sonar_research_collections to service_role; grant select,insert,update,delete on public.sonar_research_collections to authenticated;
create policy sonar_research_collections_own on public.sonar_research_collections as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
alter table public.sonar_research_runs enable row level security;
revoke all on public.sonar_research_runs from anon, authenticated, service_role;
grant select,insert,update,delete on public.sonar_research_runs to service_role; grant select,insert,update,delete on public.sonar_research_runs to authenticated; grant select,insert,update,delete on public.sonar_research_runs to anon;
create policy sonar_research_runs_own_read on public.sonar_research_runs as PERMISSIVE for SELECT to authenticated using ((user_id = auth.uid()));
alter table public.sonar_saved_research enable row level security;
revoke all on public.sonar_saved_research from anon, authenticated, service_role;
grant select,insert,update,delete on public.sonar_saved_research to service_role; grant select,insert,update,delete on public.sonar_saved_research to authenticated;
create policy sonar_saved_research_own on public.sonar_saved_research as PERMISSIVE for ALL to authenticated using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
alter table public.sonar_threads enable row level security;
revoke all on public.sonar_threads from anon, authenticated, service_role;
grant select,insert,update,delete on public.sonar_threads to service_role; grant select on public.sonar_threads to authenticated; grant select on public.sonar_threads to anon;
create policy "own threads" on public.sonar_threads as PERMISSIVE for SELECT to public using ((auth.uid() = user_id));
alter table public.user_portfolios enable row level security;
revoke all on public.user_portfolios from anon, authenticated, service_role;
grant select,insert,update,delete on public.user_portfolios to service_role; grant select,insert,update,delete on public.user_portfolios to authenticated; grant select,insert,update,delete on public.user_portfolios to anon;
create policy "Users manage own portfolios" on public.user_portfolios as PERMISSIVE for ALL to public using ((auth.uid() = user_id));
alter table public.user_trades enable row level security;
revoke all on public.user_trades from anon, authenticated, service_role;
grant select,insert,update,delete on public.user_trades to service_role; grant select,insert,update,delete on public.user_trades to authenticated;
create policy "Public trades viewable when privacy on" on public.user_trades as PERMISSIVE for SELECT to public using (profile_allows(user_id, 'trades'::text));
create policy "Users delete own trades" on public.user_trades as PERMISSIVE for DELETE to public using ((auth.uid() = user_id));
create policy "Users insert own trades" on public.user_trades as PERMISSIVE for INSERT to public with check ((auth.uid() = user_id));
create policy "Users select own trades" on public.user_trades as PERMISSIVE for SELECT to public using ((auth.uid() = user_id));
create policy "Users update own trades" on public.user_trades as PERMISSIVE for UPDATE to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create trigger trg_cross_desk_reason BEFORE INSERT OR UPDATE ON public.org_cross_desk_approval FOR EACH ROW EXECUTE FUNCTION enforce_cross_desk_reason();
create trigger profiles_guard_privileged BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION profiles_guard_privileged();
create trigger org_members_guard_privileged BEFORE UPDATE ON public.org_members FOR EACH ROW EXECUTE FUNCTION org_members_guard_privileged();
create trigger org_pitches_guard_workflow BEFORE UPDATE ON public.org_pitches FOR EACH ROW EXECUTE FUNCTION org_pitches_guard_workflow();
create trigger org_sonar_reports_guard BEFORE UPDATE ON public.org_sonar_reports FOR EACH ROW EXECUTE FUNCTION org_sonar_reports_guard();
create trigger admin_users_guard BEFORE DELETE OR UPDATE ON public.admin_users FOR EACH ROW EXECUTE FUNCTION admin_users_guard();
create trigger sonar_share_guard BEFORE INSERT OR UPDATE ON public.sonar_saved_research FOR EACH ROW EXECUTE FUNCTION sonar_share_guard();
create trigger security_audit_append_only BEFORE DELETE OR UPDATE ON public.security_audit_log FOR EACH ROW EXECUTE FUNCTION security_audit_append_only();
