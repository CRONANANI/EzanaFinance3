# SQL 6: who may change what inside a council

**Status: proposed, not run.** Tested on a local database with a copy of the live rules
(`npm run test:security-db`). Needs SQL 4, which is live.

## Why

SQL 4 closed the line between councils. These gaps are inside one council, for a member who asks
the database directly instead of using the app:

- A portfolio manager can change someone's reporting line, team, title or term.
- A portfolio manager can give out permissions.
- Two executives can remove each other at the same moment and leave a council with none.
- A manager can rewrite another member's research or pitch text, and pitch vote totals.
- A vote can be cast or changed after voting closed, a closed meeting can be opened again, and a
  blind ballot can be made open while people are voting.
- A research version can be edited or deleted, so the history can be rewritten.
- Any member can delete or replace any file the council uploaded.
- A member can score any applicant, or enter a score as someone else.
- The rule meant to let interviewers read applications never matches anyone.

No row is changed. The app already follows these rules from the same release on.

## Before

Expect the council with members to have at least one active executive, and note the counts.

```sql
select o.name, count(*) filter (where m.role = 'executive' and m.is_active) as executives,
       count(*) filter (where m.is_active) as active
from public.organizations o join public.org_members m on m.org_id = o.id group by 1 order by 1;
```

## Run

Takes a short lock on each table (well under a second at today's size).

```sql
set lock_timeout = '5s';
begin;

-- 1. Hierarchy: executives only, and a council always keeps one. The last rule holds for the
--    app's own server too.
create or replace function public.org_members_guard_privileged()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare is_exec boolean;
begin
  if old.role = 'executive' and old.is_active is true
     and (new.role is distinct from 'executive' or new.is_active is not true) then
    perform pg_advisory_xact_lock(hashtext('council-executives:' || old.org_id::text));
    if not exists (
      select 1 from public.org_members m
      where m.org_id = old.org_id and m.id <> old.id and m.role = 'executive' and m.is_active
    ) then
      raise exception 'A council keeps at least one active executive' using errcode = 'P0001';
    end if;
  end if;
  if public.ez_is_service_request() then return new; end if;

  if new.org_id is distinct from old.org_id or new.user_id is distinct from old.user_id then
    raise exception 'org_members.org_id/user_id cannot be changed' using errcode = '42501';
  end if;
  select exists (
    select 1 from public.org_members m
    where m.user_id = auth.uid() and m.is_active and m.role = 'executive' and m.org_id = old.org_id
  ) into is_exec;
  if not is_exec and (
       new.role is distinct from old.role or new.tier is distinct from old.tier
    or new.sub_role is distinct from old.sub_role or new.is_active is distinct from old.is_active
    or new.can_invite is distinct from old.can_invite or new.reports_to is distinct from old.reports_to
    or new.team_id is distinct from old.team_id or new.title is distinct from old.title
    or new.term_start is distinct from old.term_start or new.term_end is distinct from old.term_end
  ) then
    raise exception 'Only an executive can change roles, reporting lines, teams or titles'
      using errcode = '42501';
  end if;
  if old.user_id = auth.uid()
     and (new.role is distinct from old.role or new.tier is distinct from old.tier) then
    raise exception 'You cannot change your own role or tier' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.org_members_guard_privileged() from public, anon, authenticated;

-- 2. Permissions: given and taken back by an executive of the same council, never to an
--    executive or to oneself, and only a right the executive holds.
create or replace function public.auth_can_revoke_right(p_target uuid, p_key text)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select p_key in ('flag_positions','manage_positions','upload_deliverables','view_team_analytics',
                   'view_analytics','create_events','approve_deliverables','send_to_team')
     and exists (
       select 1 from public.org_members t
       join public.org_members e on e.org_id = t.org_id and e.user_id = auth.uid()
        and e.is_active and e.role = 'executive'
       where t.id = p_target and t.is_active and t.role <> 'executive'
         and t.user_id is distinct from auth.uid()
     );
$$;
create or replace function public.auth_can_grant_right(p_target uuid, p_key text, p_granted_by uuid)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select public.auth_can_revoke_right(p_target, p_key)
     and p_granted_by in (select public.auth_member_ids())
     and exists (select 1 from public.org_members t join public.org_members g on g.org_id = t.org_id
                 where t.id = p_target and g.id = p_granted_by)
     and public.org_member_holds_right(p_granted_by, p_key);
$$;
drop policy if exists "executives read member permissions" on public.org_member_permissions;
create policy "executives read member permissions" on public.org_member_permissions for select
  using (org_member_id in (
    select m.id from public.org_members m where m.org_id in (select public.auth_executive_org_ids())));

-- 3. Votes: while voting is open, by the voter, and never moved to another person or meeting.
create or replace function public.org_meeting_votes_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare v public.org_meeting_votes; open_now boolean;
begin
  if public.ez_is_service_request() or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  v := coalesce(new, old);
  if tg_op = 'UPDATE' and (new.meeting_id is distinct from old.meeting_id
     or new.voter_member_id is distinct from old.voter_member_id) then
    raise exception 'A vote stays with its voter and meeting' using errcode = '42501';
  end if;
  select m.category = 'ic' and m.status is distinct from 'closed' into open_now
  from public.org_meetings m where m.id = v.meeting_id;
  if open_now is not true then
    raise exception 'Voting is closed' using errcode = '42501';
  end if;
  if tg_op <> 'DELETE' and not exists (select 1 from public.org_members m where m.id = v.voter_member_id
      and m.is_active and m.role in ('executive', 'portfolio_manager')) then
    raise exception 'Only executives and portfolio managers vote' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists org_meeting_votes_guard on public.org_meeting_votes;
create trigger org_meeting_votes_guard before insert or update or delete on public.org_meeting_votes
  for each row execute function public.org_meeting_votes_guard();

create or replace function public.org_pitch_votes_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare v public.org_pitch_votes; open_now boolean;
begin
  if public.ez_is_service_request() or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  v := coalesce(new, old);
  if tg_op = 'UPDATE' and (new.pitch_id is distinct from old.pitch_id
     or new.voter_member_id is distinct from old.voter_member_id) then
    raise exception 'A vote stays with its voter and pitch' using errcode = '42501';
  end if;
  select p.stage = 'ic_vote' and coalesce(m.status, '') <> 'closed' into open_now
  from public.org_pitches p left join public.org_ic_meetings m on m.id = p.ic_meeting_id
  where p.id = v.pitch_id;
  if open_now is not true then
    raise exception 'Voting is closed' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists org_pitch_votes_guard on public.org_pitch_votes;
create trigger org_pitch_votes_guard before insert or update or delete on public.org_pitch_votes
  for each row execute function public.org_pitch_votes_guard();

-- 4. A closed vote stays closed, and the terms of a vote do not change once people have voted.
create or replace function public.org_meetings_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if public.ez_is_service_request() then return new; end if;
  if old.status = 'closed' and new.status is distinct from 'closed' then
    raise exception 'A completed meeting is not opened again' using errcode = '42501';
  end if;
  if (new.quorum_pct is distinct from old.quorum_pct or new.category is distinct from old.category)
     and exists (select 1 from public.org_meeting_votes v where v.meeting_id = old.id) then
    raise exception 'The terms of a vote cannot change once someone has voted' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_meetings_guard on public.org_meetings;
create trigger org_meetings_guard before update on public.org_meetings
  for each row execute function public.org_meetings_guard();

create or replace function public.org_ic_meetings_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if public.ez_is_service_request() then return new; end if;
  if old.status = 'closed' and new.status is distinct from 'closed' then
    raise exception 'A closed vote is not opened again' using errcode = '42501';
  end if;
  if (new.ballot_type is distinct from old.ballot_type or new.quorum_pct is distinct from old.quorum_pct
      or new.threshold is distinct from old.threshold)
     and exists (select 1 from public.org_pitch_votes v join public.org_pitches p on p.id = v.pitch_id
                 where p.ic_meeting_id = old.id) then
    raise exception 'The terms of a vote cannot change once someone has voted' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_ic_meetings_guard on public.org_ic_meetings;
create trigger org_ic_meetings_guard before update on public.org_ic_meetings
  for each row execute function public.org_ic_meetings_guard();

-- 5. Pitches: the author's words are the author's, and vote totals come only from the server.
create or replace function public.org_pitches_guard_workflow()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if public.ez_is_service_request() then return new; end if;
  if new.org_id is distinct from old.org_id or new.analyst_member_id is distinct from old.analyst_member_id
     or new.vote_yes_count is distinct from old.vote_yes_count
     or new.vote_no_count is distinct from old.vote_no_count
     or new.vote_abstain_count is distinct from old.vote_abstain_count then
    raise exception 'A pitch''s council, author and vote totals change only through the app' using errcode = '42501';
  end if;
  if old.analyst_member_id not in (select public.auth_member_ids()) and (
       new.thesis_short is distinct from old.thesis_short or new.thesis_full is distinct from old.thesis_full
    or new.why_now is distinct from old.why_now or new.variant_perception is distinct from old.variant_perception
    or new.falsification is distinct from old.falsification or new.catalysts is distinct from old.catalysts
    or new.risks is distinct from old.risks or new.target_price is distinct from old.target_price
    or new.expected_return_pct is distinct from old.expected_return_pct
    or new.valuation_bull is distinct from old.valuation_bull
    or new.valuation_base is distinct from old.valuation_base
    or new.valuation_bear is distinct from old.valuation_bear
    or new.valuation_method is distinct from old.valuation_method
    or new.conviction_level is distinct from old.conviction_level
  ) then
    raise exception 'Only the author changes a pitch''s research. Comment or request changes instead.'
      using errcode = '42501';
  end if;
  if new.org_id in (select public.auth_manager_org_ids()) then return new; end if;
  if new.stage is distinct from old.stage or new.status is distinct from old.status
     or new.decision is distinct from old.decision or new.decision_at is distinct from old.decision_at
     or new.approving_pm_member_id is distinct from old.approving_pm_member_id then
    raise exception 'Pitch workflow fields change only through the pitch API' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.org_pitches_guard_workflow() from public, anon, authenticated;

-- 6. Research notes: written by the author, reviewed by managers. An approved note keeps every
--    version and is archived, never deleted.
create or replace function public.org_research_notes_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare content_changed boolean;
begin
  if public.ez_is_service_request() or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status in ('published', 'superseded', 'archived') then
      raise exception 'Approved research is archived, never deleted' using errcode = '42501';
    end if;
    if old.author_id is distinct from auth.uid()
       and old.org_id not in (select public.auth_executive_org_ids()) then
      raise exception 'Only the author or an executive deletes a draft' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.org_id is distinct from old.org_id or new.author_id is distinct from old.author_id then
    raise exception 'A note keeps its council and author' using errcode = '42501';
  end if;
  content_changed := new.title is distinct from old.title or new.body is distinct from old.body
    or new.abstract is distinct from old.abstract or new.citations is distinct from old.citations;
  if old.author_id is distinct from auth.uid() and (content_changed
      or new.visibility is distinct from old.visibility or new.team_id is distinct from old.team_id
      or new.ticker is distinct from old.ticker or new.pitch_id is distinct from old.pitch_id) then
    raise exception 'Only the author changes a note. Comment or request changes instead.' using errcode = '42501';
  end if;
  if content_changed and old.status in ('published', 'superseded', 'archived') and not (
      new.version > coalesce(old.version, 1) and exists (
        select 1 from public.org_research_versions v
        where v.note_id = old.id and v.version = coalesce(old.version, 1))) then
    raise exception 'Approved research keeps its previous version' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_research_notes_guard on public.org_research_notes;
create trigger org_research_notes_guard before update or delete on public.org_research_notes
  for each row execute function public.org_research_notes_guard();

create or replace function public.org_research_versions_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if public.ez_is_service_request() or pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    if new.edited_by is distinct from auth.uid() or not exists (
        select 1 from public.org_research_notes n where n.id = new.note_id and n.author_id = auth.uid()
          and n.title is not distinct from new.title and n.body is not distinct from new.body
          and coalesce(n.version, 1) = new.version) then
      raise exception 'A version is a copy of the note as it was, kept by its author' using errcode = '42501';
    end if;
    return new;
  end if;
  raise exception 'A saved version cannot be changed' using errcode = '42501';
end $$;
drop trigger if exists org_research_versions_guard on public.org_research_versions;
create trigger org_research_versions_guard before insert or update or delete on public.org_research_versions
  for each row execute function public.org_research_versions_guard();

-- 7. Council files: removed by the uploader or an executive, and never from approved research.
create or replace function public.org_upload_removable(p_name text, p_owner text)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select split_part(p_name, '/', 1) in (select o::text from public.auth_org_ids() o)
     and (p_owner = auth.uid()::text
          or split_part(p_name, '/', 1) in (select o::text from public.auth_executive_org_ids() o))
     and not exists (
       select 1 from public.org_research_attachments a join public.org_research_notes n on n.id = a.note_id
       where a.storage_path = p_name and n.status in ('published', 'superseded', 'archived'));
$$;
revoke all on function public.org_upload_removable(text, text) from public, anon;
grant execute on function public.org_upload_removable(text, text) to authenticated, service_role;

drop policy if exists "org members delete org-uploads" on storage.objects;
drop policy if exists "uploader or executive deletes org-uploads" on storage.objects;
create policy "uploader or executive deletes org-uploads" on storage.objects for delete to authenticated
  using (bucket_id = 'org-uploads' and public.org_upload_removable(name, coalesce(owner_id, owner::text)));
drop policy if exists "org members update org-uploads" on storage.objects;

do $$
declare t text;
begin
  foreach t in array array['org_research_attachments', 'org_assignment_attachments'] loop
    execute format('drop policy if exists "uploader or executive deletes" on public.%I', t);
    execute format('create policy "uploader or executive deletes" on public.%I as restrictive for delete
      using (uploaded_by = (select auth.uid()) or org_id in (select public.auth_executive_org_ids()))', t);
    execute format('drop policy if exists "uploader changes" on public.%I', t);
    execute format('create policy "uploader changes" on public.%I as restrictive for update
      using (uploaded_by = (select auth.uid())) with check (uploaded_by = (select auth.uid()))', t);
    execute format('drop policy if exists "own upload" on public.%I', t);
    execute format('create policy "own upload" on public.%I as restrictive for insert
      with check (uploaded_by = (select auth.uid()))', t);
  end loop;
end $$;

-- 8. Recruiting: an interviewer is someone a recruiting manager assigned. They read the
--    application through the app, which hides the name while screening is blind.
create table if not exists public.org_applicant_interviewers (
  applicant_id uuid not null references public.org_applicants(id) on delete cascade,
  member_id uuid not null references public.org_members(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  assigned_by uuid references public.org_members(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (applicant_id, member_id)
);
alter table public.org_applicant_interviewers enable row level security;
revoke all on public.org_applicant_interviewers from public, anon, authenticated;
grant select on public.org_applicant_interviewers to authenticated;
grant select, insert, update, delete on public.org_applicant_interviewers to service_role;
create index if not exists org_applicant_interviewers_member on public.org_applicant_interviewers (member_id);
drop policy if exists "own or managed assignments" on public.org_applicant_interviewers;
create policy "own or managed assignments" on public.org_applicant_interviewers for select
  using (member_id in (select public.auth_member_ids())
         or org_id in (select public.auth_manager_org_ids()));

drop policy if exists "read applicants" on public.org_applicants;
create policy "read applicants" on public.org_applicants for select
  using (org_id in (select public.auth_manager_org_ids()));

create or replace function public.may_score_applicant(p_applicant uuid, p_member uuid, p_org uuid)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select p_member in (select public.auth_member_ids()) and (
    p_org in (select public.auth_manager_org_ids())
    or exists (select 1 from public.org_applicant_interviewers i
               where i.applicant_id = p_applicant and i.member_id = p_member and i.org_id = p_org));
$$;
revoke all on function public.may_score_applicant(uuid, uuid, uuid) from public, anon;
grant execute on function public.may_score_applicant(uuid, uuid, uuid) to authenticated, service_role;
drop policy if exists "assigned scores insert" on public.org_applicant_scores;
drop policy if exists "assigned scores update" on public.org_applicant_scores;
drop policy if exists "own scores delete" on public.org_applicant_scores;
create policy "assigned scores insert" on public.org_applicant_scores as restrictive for insert
  with check (public.may_score_applicant(applicant_id, interviewer_id, org_id));
create policy "assigned scores update" on public.org_applicant_scores as restrictive for update
  using (interviewer_id in (select public.auth_member_ids()))
  with check (public.may_score_applicant(applicant_id, interviewer_id, org_id));
create policy "own scores delete" on public.org_applicant_scores as restrictive for delete
  using (interviewer_id in (select public.auth_member_ids()));

-- 9. A council record never moves to another council.
create or replace function public.org_id_fixed()
returns trigger language plpgsql set search_path = 'public'
as $$
begin
  if new.org_id is distinct from old.org_id and not public.ez_is_service_request() then
    raise exception 'A record stays in its council' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'org_id' and c.table_name like 'org\_%'
      and x.table_type = 'BASE TABLE'
  loop
    execute format('drop trigger if exists org_id_fixed on public.%I', t);
    execute format('create trigger org_id_fixed before update of org_id on public.%I
      for each row execute function public.org_id_fixed()', t);
  end loop;
end $$;

commit;
```

## Check

Expect 8 guard triggers, and `t` three times.

```sql
select count(distinct tgname) from pg_trigger where not tgisinternal and tgname in
  ('org_members_guard_privileged', 'org_meeting_votes_guard', 'org_pitch_votes_guard', 'org_meetings_guard',
   'org_ic_meetings_guard', 'org_pitches_guard_workflow', 'org_research_notes_guard', 'org_research_versions_guard');
select to_regclass('public.org_applicant_interviewers') is not null as interviewers,
  exists (select 1 from pg_policies where policyname = 'uploader or executive deletes org-uploads') as files,
  not exists (select 1 from pg_policies where policyname = 'org members delete org-uploads') as old_rule_gone;
```

## If something breaks

Do not go back to the old rules. Turn off only the guard in the way, which leaves every other rule
in place, and tell the engineer:

```sql
-- Example: only the research-note rule.
alter table public.org_research_notes disable trigger org_research_notes_guard;
```
