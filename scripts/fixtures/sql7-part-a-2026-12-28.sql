begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- 0. One at a time, and a record of what has run. Steps that change someone's choice run once, ever: the
--    record says so, not the state of the data.
do $$ begin
  if not pg_try_advisory_xact_lock(hashtext('ezana:sql-7')) then
    raise exception 'SQL 7 is already running somewhere else' using errcode = '55P03';
  end if;
end $$;
create table if not exists public.security_changes (
  id text primary key,
  done_at timestamptz,
  updated_at timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb
);
alter table public.security_changes enable row level security;
revoke all on public.security_changes from public, anon, authenticated;

-- 1. Journals and trade notes are private until their owner publishes them. Nobody can add one while
--    this runs, so the counts below stay true until the end. Run again later, this leaves every
--    person's switch, entry and link as it is.
do $$
declare n int;
begin
  if not exists (select 1 from public.security_changes where id = '7A journals private') then
    lock table public.user_trades, public.profile_trade_notes, public.sonar_saved_research in share row exclusive mode;
    if exists (select 1 from public.user_trades) or exists (select 1 from public.profile_trade_notes) then
      raise exception 'Journal entries exist now: decide with their owners before changing the switch' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.sonar_saved_research where share_token is not null) then
      raise exception 'A public link exists now: decide with its owner before changing the rule' using errcode = 'P0001';
    end if;
    update public.profiles set privacy_show_trades = false where privacy_show_trades is distinct from false;
    get diagnostics n = row_count;
    insert into public.security_changes (id, done_at, details)
      values ('7A journals private', now(), jsonb_build_object('switched_off', n));
  end if;
end $$;
alter table public.profiles alter column privacy_show_trades set default false;
alter table public.profile_trade_notes alter column is_public set default false;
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

-- SQL 6 made these two tables after it had put its rule on the others: a row stays in its council.
drop trigger if exists org_id_fixed on public.org_vote_results;
create trigger org_id_fixed before update of org_id on public.org_vote_results
  for each row execute function public.org_id_fixed();
drop trigger if exists org_id_fixed on public.org_applicant_interviewers;
create trigger org_id_fixed before update of org_id on public.org_applicant_interviewers
  for each row execute function public.org_id_fixed();

-- 3b. An archived council is closed: to its members, though their memberships stay as they were, and to
--     deletion until its records may go (docs/security/COUNCIL_RETENTION.md).
create table if not exists public.council_archives (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  archived_at timestamptz not null default now(),
  archived_by uuid,
  reason text,
  keep_until timestamptz not null default now() + interval '24 months',
  legal_hold boolean not null default false,
  purge_approved_by uuid,
  purge_approved_at timestamptz,
  check ((purge_approved_by is null) = (purge_approved_at is null))
);
alter table public.council_archives enable row level security;
revoke all on public.council_archives from public, anon, authenticated;

create or replace function public.archived_council_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$ select o.id from public.organizations o where o.is_active is not true $$;
revoke all on function public.archived_council_ids() from public, anon;
grant execute on function public.archived_council_ids() to authenticated, service_role;

-- However the switch is changed, the date and the retention follow it. Opening a council again ends the
-- archive and any approval to delete it.
create or replace function public.council_archive_keep()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.is_active is not true and old.is_active is true then
    insert into public.council_archives (org_id) values (new.id) on conflict (org_id) do nothing;
  elsif new.is_active is true and old.is_active is not true then
    delete from public.council_archives a where a.org_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists council_archive_keep on public.organizations;
create trigger council_archive_keep after update of is_active on public.organizations
  for each row execute function public.council_archive_keep();

create or replace function public.council_archived_first()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare a public.council_archives%rowtype;
begin
  select * into a from public.council_archives x where x.org_id = old.id;
  if old.is_active is not false or a.org_id is null then
    raise exception 'Archive the council before deleting it' using errcode = '42501';
  end if;
  if a.legal_hold then
    raise exception 'This council is on legal hold' using errcode = '42501';
  end if;
  if a.purge_approved_at is null then
    raise exception 'Deleting a council for good needs its own approval' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists council_archived_first on public.organizations;
create trigger council_archived_first before delete on public.organizations
  for each row execute function public.council_archived_first();

-- For the admin screen, which records who did it and why in the security log.
create or replace function public.set_council_archived(p_org uuid, p_archived boolean, p_by uuid, p_reason text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.organizations o set is_active = not p_archived, updated_at = now()
    where o.id = p_org and p_archived is not null and o.is_active is distinct from not p_archived;
  if p_archived and found then
    update public.council_archives a set archived_by = p_by, reason = left(p_reason, 300) where a.org_id = p_org;
  end if;
  return exists (select 1 from public.organizations o where o.id = p_org);
end $$;
revoke all on function public.set_council_archived(uuid, boolean, uuid, text) from public, anon, authenticated;
grant execute on function public.set_council_archived(uuid, boolean, uuid, text) to service_role;

-- Every helper that says "you belong here" leaves archived councils out. Each is as it is on production,
-- plus that one condition.
create or replace function public.auth_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true
     AND org_id not in (select public.archived_council_ids());
$function$;

create or replace function public.auth_team_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT team_id FROM public.org_members
   WHERE user_id = auth.uid() AND is_active = true
     AND org_id not in (select public.archived_council_ids()) AND team_id IS NOT NULL;
$function$;

create or replace function public.auth_member_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true
     AND org_id not in (select public.archived_council_ids());
$function$;

create or replace function public.auth_manager_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true
     AND org_id not in (select public.archived_council_ids())
     AND role IN ('executive', 'portfolio_manager');
$function$;

create or replace function public.auth_executive_org_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() AND is_active = true
     AND org_id not in (select public.archived_council_ids())
     AND role = 'executive';
$function$;

create or replace function public.auth_direct_report_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select t.id
    from public.org_members t
    join public.org_members mgr on mgr.id = t.reports_to and mgr.org_id = t.org_id
   where mgr.user_id = auth.uid() and mgr.is_active = true and mgr.org_id not in (select public.archived_council_ids())
     and t.is_active = true and t.id <> mgr.id
     and t.user_id is distinct from auth.uid();
$function$;

create or replace function public.auth_targeted_assignment_ids()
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
   AND m.org_id not in (select public.archived_council_ids())
   AND m.org_id = aa.org_id
  WHERE aa.target_type = 'org'
     OR (aa.target_type = 'member' AND aa.target_id = m.id)
     OR (aa.target_type = 'team'   AND aa.target_id = m.team_id)
     OR (aa.target_type = 'cohort' AND aa.target_id = m.cohort_id)
     OR (aa.target_type = 'role'   AND (aa.target_role = m.role
                                     OR aa.target_role = m.title
                                     OR aa.target_role = m.sub_role));
$function$;

create or replace function public.org_sonar_is_reviewer(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.org_members m
     where m.user_id = auth.uid() and m.org_id = p_org and m.is_active = true and m.org_id not in (select public.archived_council_ids())
       and (m.role in ('executive', 'portfolio_manager')
            or exists (select 1 from public.org_member_permissions p
                        where p.org_member_id = m.id
                          and p.permission_key = 'approve_deliverables'))
  );
$function$;

create or replace function public.org_sonar_report_visible(p_org uuid, p_author uuid, p_visibility text, p_team uuid, p_shared uuid[], p_status text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.org_members m
     where m.user_id = auth.uid() and m.org_id = p_org and m.is_active = true and m.org_id not in (select public.archived_council_ids())
       and (p_author = auth.uid()
            or (m.role in ('executive', 'portfolio_manager') and p_status <> 'draft')
            or p_visibility = 'org'
            or (p_visibility = 'team' and p_team is not null and m.team_id = p_team)
            or (p_visibility = 'executives' and m.role in ('executive', 'portfolio_manager'))
            or (p_visibility = 'members' and auth.uid() = any (p_shared)))
  );
$function$;

create or replace function public.auth_can_revoke_right(p_target uuid, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p_key is not null and exists (
    select 1 from public.org_members t
    join public.org_members e on e.org_id = t.org_id and e.user_id = auth.uid() and e.is_active and e.role = 'executive'
      and e.org_id not in (select public.archived_council_ids())
    where t.id = p_target and t.role <> 'executive' and t.user_id is distinct from auth.uid());
$function$;

-- The rules that ask the membership table themselves see no membership in an archived council, and every
-- council table with a council on the row asks once more.
drop policy if exists "archived council" on public.org_members;
create policy "archived council" on public.org_members as restrictive for all to authenticated
  using (org_id not in (select public.archived_council_ids()))
  with check (org_id not in (select public.archived_council_ids()));
do $$
declare t text;
begin
  for t in select c.relname from pg_class c
           join pg_attribute a on a.attrelid = c.oid and a.attname = 'org_id' and not a.attisdropped
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relrowsecurity
             and (c.relname like 'org\_%' or c.relname like 'pitch\_%' or c.relname like 'competition\_org%') and c.relname <> 'org_members'
             and exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                         and p.permissive = 'PERMISSIVE' and p.roles && array['public', 'authenticated']::name[])
             and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                             and p.policyname = 'archived council') loop
    execute format('create policy "archived council" on public.%I as restrictive for all to authenticated
      using (org_id is null or org_id not in (select public.archived_council_ids()))
      with check (org_id is null or org_id not in (select public.archived_council_ids()))', t);
  end loop;
end $$;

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
-- What the reader decided about the public page, written by the server after it screened the words.
alter table public.sonar_saved_research
  add column if not exists public_question text,
  add column if not exists public_omit text[] not null default '{}',
  add column if not exists public_check smallint;
alter table public.sonar_saved_research drop constraint if exists sonar_saved_research_public_check;
alter table public.sonar_saved_research add constraint sonar_saved_research_public_check check (
  (public_question is null or char_length(public_question) between 1 and 300)
  and public_omit <@ array['summary', 'takeaways']);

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
  -- Whatever a page shows is decided by the server, after it showed the reader the page and screened it.
  if auth.uid() is not null and (
       (new.share_token is not null and (tg_op = 'INSERT' or new.share_token is distinct from old.share_token))
       or (tg_op = 'INSERT' and (new.public_question is not null or new.public_omit <> '{}' or new.public_check is not null))
       or (tg_op = 'UPDATE' and (new.public_question is distinct from old.public_question
           or new.public_omit is distinct from old.public_omit or new.public_check is distinct from old.public_check))) then
    raise exception 'Look at what will be public before sharing it' using errcode = '42501';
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
    if coalesce(new.public_check, 0) < 1 then
      raise exception 'What will be public has not been checked' using errcode = '42501';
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
  select coalesce(s.public_question, r.question),
    coalesce(nullif(r.report ->> 'headline', ''), s.public_question, r.question), r.depth,
    jsonb_strip_nulls(jsonb_build_object(
      'question', coalesce(s.public_question, r.question), 'headline', r.report -> 'headline',
      'summary', case when not 'summary' = any (s.public_omit) then
        coalesce(nullif(r.report ->> 'summary', ''), r.report -> 'executiveConclusion' ->> 'text') end,
      'depth', r.depth, 'answeredAt', r.created_at,
      'takeaways', (select coalesce(jsonb_agg(coalesce(x ->> 'text', x #>> '{}') order by n), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(r.report -> 'takeaways') = 'array'
          and not 'takeaways' = any (s.public_omit)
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
    and s.data_scope = 'public' and s.org_id is null and s.public_check >= 1
    and public.sonar_run_public(r.id, s.user_id)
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
    ('sonar_run_scope', 'sonar_run_public', 'sonar_run_guard', 'sonar_share_guard', 'council_archived_first', 'council_archive_keep') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
commit;
