-- More of the live catalog (read Dec 28 2026, no rows) for SQL 6 to 8. Test use only.
alter table public.org_members add column if not exists tier text, add column if not exists sub_role text,
  add column if not exists title text, add column if not exists reports_to uuid, add column if not exists can_invite boolean,
  add column if not exists term_start date, add column if not exists term_end date;
alter table public.org_meetings add column if not exists category text, add column if not exists quorum_pct smallint;
alter table public.org_ic_meetings add column if not exists quorum_pct smallint, add column if not exists threshold text;
alter table public.org_pitches add column if not exists status text, add column if not exists decision_at timestamptz,
  add column if not exists approving_pm_member_id uuid, add column if not exists thesis_short text, add column if not exists thesis_full text,
  add column if not exists why_now text, add column if not exists variant_perception text, add column if not exists falsification text,
  add column if not exists catalysts jsonb, add column if not exists risks jsonb, add column if not exists target_price numeric,
  add column if not exists expected_return_pct numeric, add column if not exists valuation_bull numeric, add column if not exists valuation_base numeric,
  add column if not exists valuation_bear numeric, add column if not exists valuation_method text, add column if not exists conviction_level smallint,
  add column if not exists vote_yes_count int, add column if not exists vote_no_count int, add column if not exists vote_abstain_count int;
alter table public.org_research_notes add column if not exists body text, add column if not exists abstract text, add column if not exists citations text,
  add column if not exists ticker text, add column if not exists pitch_id uuid, add column if not exists status text, add column if not exists version int, add column if not exists pinned boolean;
alter table public.org_research_versions add column if not exists title text, add column if not exists version int;
do $$ begin
  alter table public.org_research_versions add constraint v_note foreign key (note_id) references public.org_research_notes(id) on delete cascade;
exception when duplicate_object then null; end $$;
alter table public.org_research_attachments add column if not exists storage_path text;
alter table public.sonar_saved_research add column if not exists run_id uuid, add column if not exists question text,
  add column if not exists depth text, add column if not exists snapshot jsonb, add column if not exists shared_at timestamptz, add column if not exists created_at timestamptz default now();
create table if not exists public.sonar_research_runs (id uuid primary key default gen_random_uuid(), user_id uuid, org_id uuid, question text);
alter table public.sonar_research_runs add column if not exists org_id uuid;
create table if not exists public.sonar_queries (id uuid primary key default gen_random_uuid(), user_id uuid, org_id uuid, query_text text);
alter table public.sonar_queries add column if not exists org_id uuid;
alter table public.sonar_research_runs enable row level security;
alter table public.sonar_queries enable row level security;
grant select on public.sonar_research_runs, public.sonar_queries to authenticated;
grant all on public.sonar_research_runs, public.sonar_queries to service_role;
drop policy if exists "own runs" on public.sonar_research_runs;
create policy "own runs" on public.sonar_research_runs for select to authenticated using (user_id = auth.uid());
drop policy if exists "own queries" on public.sonar_queries;
create policy "own queries" on public.sonar_queries for select to authenticated using (user_id = auth.uid());
alter table public.profiles add column if not exists privacy_show_trades boolean default true, add column if not exists user_settings jsonb, add column if not exists is_disabled boolean default false;
create table if not exists auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $f$;
grant execute on function auth.jwt() to anon, authenticated, service_role;
create table if not exists public.country_dimension_scores (x int);
create table if not exists public.country_dimension_scores_mat (x int);
create or replace function public.ez_is_service_request() returns boolean language sql stable set search_path to 'public' as $f$
  select coalesce(nullif(current_setting('role', true), ''), 'none') not in ('authenticated', 'anon') $f$;
create or replace function public.org_member_holds_right(p_member_id uuid, p_key text) returns boolean language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.org_members m where m.id = p_member_id and m.is_active and m.role in ('executive', 'portfolio_manager')) $f$;
create or replace function public.auth_can_revoke_right(p_target uuid, p_key text) returns boolean language sql stable security definer set search_path to 'public' as $f$
  select exists (select 1 from public.org_members t join public.org_members mgr on mgr.id = t.reports_to and mgr.org_id = t.org_id
    where t.id = p_target and t.is_active and t.id <> mgr.id and mgr.user_id = auth.uid() and mgr.is_active and mgr.role in ('executive', 'portfolio_manager')) $f$;
create or replace function public.auth_can_grant_right(p_target uuid, p_key text, p_granted_by uuid) returns boolean language sql stable security definer set search_path to 'public' as $f$
  select public.auth_can_revoke_right(p_target, p_key) and exists (select 1 from public.org_members t where t.id = p_target and t.reports_to = p_granted_by) $f$;
alter table public.org_member_permissions enable row level security;
grant select, insert, update, delete on public.org_member_permissions to authenticated, service_role;
drop policy if exists "grantors add direct report permissions" on public.org_member_permissions;
create policy "grantors add direct report permissions" on public.org_member_permissions for insert with check (public.auth_can_grant_right(org_member_id, permission_key, granted_by));
drop policy if exists "managers update org members" on public.org_members;
create policy "managers update org members" on public.org_members for update using (org_id in (select public.auth_manager_org_ids())) with check (org_id in (select public.auth_manager_org_ids()));
create or replace function public.org_members_guard_privileged() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare is_exec boolean;
begin
  if public.ez_is_service_request() then return new; end if;
  select exists (select 1 from public.org_members m where m.user_id = auth.uid() and m.is_active and m.role = 'executive' and m.org_id = old.org_id) into is_exec;
  if not is_exec and (new.role is distinct from old.role or new.tier is distinct from old.tier or new.is_active is distinct from old.is_active) then
    raise exception 'Only an executive can change role' using errcode = '42501';
  end if;
  return new;
end $f$;
drop trigger if exists org_members_guard_privileged on public.org_members;
create trigger org_members_guard_privileged before update on public.org_members for each row execute function public.org_members_guard_privileged();
create or replace function public.org_pitches_guard_workflow() returns trigger language plpgsql as $f$ begin return new; end $f$;
drop trigger if exists org_pitches_guard_workflow on public.org_pitches;
create trigger org_pitches_guard_workflow before update on public.org_pitches for each row execute function public.org_pitches_guard_workflow();
create schema if not exists storage;
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text);
alter table storage.objects add column if not exists owner uuid, add column if not exists owner_id text;
do $$ begin
  if to_regprocedure('storage.foldername(text)') is null then
    create function storage.foldername(n text) returns text[] language sql immutable as $f$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $f$;
  end if;
end $$;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, anon, service_role;
grant select, insert, update, delete on storage.objects to authenticated, service_role;
do $$ declare c text; begin
  foreach c in array array['select', 'delete', 'update'] loop
    execute format('drop policy if exists "org members %s org-uploads" on storage.objects', c);
    execute format('create policy "org members %s org-uploads" on storage.objects for %s using (bucket_id = ''org-uploads'' and (storage.foldername(name))[1] in (select o::text from public.auth_org_ids() o))', c, c);
  end loop; end $$;
do $$ declare c text; begin
  if to_regclass('storage.buckets') is not null then insert into storage.buckets (id, name) values ('org-uploads', 'org-uploads') on conflict do nothing; end if;
  -- Rows here carry only what the rules read.
  for c in select format('alter table public.%I alter column %I drop not null', table_name, column_name) from information_schema.columns
    where table_schema = 'public' and is_nullable = 'NO' and column_name <> 'id'
      and table_name in ('sonar_research_runs', 'sonar_queries', 'sonar_saved_research', 'org_member_permissions') loop execute c; end loop;
end $$;
