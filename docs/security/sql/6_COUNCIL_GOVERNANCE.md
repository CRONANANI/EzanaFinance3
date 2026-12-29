# SQL 6: who may change what inside a council

**Status: run on December 28, 2026, and checked.** Run it again only together with SQL 7, Part A,
which adds the rule for archived councils to one of its functions (`second_step_gaps()` says when it is missing). Tested on a local database built from the live structure
(`npm run test:security-db-final`). Needs SQL 4 and SQL 8.

## Why

SQL 4 closed the line between councils. This closes the gaps inside one council. The rules hold for
the app's own server too: a bug in the app cannot reopen a vote or leave a council without a head.

| Area       | What stops being possible                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hierarchy  | Removing, demoting or deleting the last active executive, also in bulk or two at once. A manager moving people around.                                                   |
| Rights     | A manager giving out rights, or anyone giving themselves one.                                                                                                            |
| Pitches    | Starting anywhere but the first stage, skipping a stage, approving without a passed vote, changing the thesis once other desks review it.                                |
| Votes      | Voting outside an open session, voting for someone else, changing a vote after the close, changing the terms once voting began, a total that does not match the ballots. |
| Research   | Changing approved work without keeping the old version, taking it back to draft, editing the history.                                                                    |
| Files      | Reading a file on a note you cannot open, replacing a file, removing evidence from approved work.                                                                        |
| Recruiting | Reading applicants or scores past the app, which is what hides names during blind screening.                                                                             |

No existing row is changed or removed.

## Before

Every council with active members needs at least one executive, and `duplicate_versions`,
`duplicate_files` must be 0. Note the other numbers.

```sql
select o.name, count(*) filter (where m.role = 'executive' and m.is_active) as executives,
       count(*) filter (where m.is_active) as active
from public.organizations o join public.org_members m on m.org_id = o.id group by 1 order by 1;
select (select count(*) from (select 1 from public.org_research_versions group by note_id, version having count(*) > 1) d) as duplicate_versions,
       (select count(*) from (select 1 from public.org_research_attachments group by storage_path having count(*) > 1) d) as duplicate_files,
       (select count(*) from public.org_ic_meetings where status = 'in_session') as votes_open_now,
       (select count(*) from public.org_pitches) as pitches, (select count(*) from public.org_applicants) as applicants;
```

If `votes_open_now` is not 0, wait until that meeting has closed.

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- 0. Helpers ---------------------------------------------------------------------------------

-- True once the council itself is being deleted, so its records can go with it.
create or replace function public.council_gone(p_org uuid)
returns boolean language sql volatile security definer set search_path = ''
as $$ select not exists (select 1 from public.organizations o where o.id = p_org); $$;

create or replace function public.changed_keys(o jsonb, n jsonb)
returns text[] language sql immutable set search_path = ''
as $$ select coalesce(array_agg(e.key), '{}') from jsonb_each(n) e where e.value is distinct from o -> e.key; $$;

create or replace function public.is_active_member(p_member uuid, p_org uuid, p_roles text[])
returns boolean language sql volatile security definer set search_path = ''
as $$
  select exists (select 1 from public.org_members m where m.id = p_member and m.org_id = p_org
                 and m.is_active and (p_roles is null or m.role = any (p_roles)));
$$;

-- 1. A record never moves to another council --------------------------------------------------
create or replace function public.org_id_fixed()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.org_id is not null and new.org_id is distinct from old.org_id then
    raise exception 'A record stays in its council' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  for t in select c.relname from pg_class c join pg_attribute a on a.attrelid = c.oid
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'org\_%'
             and a.attname = 'org_id' and not a.attisdropped order by 1 loop
    execute format('drop trigger if exists org_id_fixed on public.%I', t);
    execute format('create trigger org_id_fixed before update of org_id on public.%I
      for each row execute function public.org_id_fixed()', t);
  end loop;
end $$;

-- 2. Hierarchy --------------------------------------------------------------------------------
create or replace function public.org_members_guard_privileged()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare is_exec boolean;
begin
  if old.role = 'executive' and old.is_active is true
     and (tg_op = 'DELETE' or new.role is distinct from 'executive' or new.is_active is not true)
     and not public.council_gone(old.org_id) then
    perform public.needs_latest_rows();
    perform pg_advisory_xact_lock(hashtext('council-executives:' || old.org_id::text));
    if not exists (select 1 from public.org_members m where m.org_id = old.org_id and m.id <> old.id
                   and m.role = 'executive' and m.is_active) then
      raise exception 'A council keeps at least one active executive. Hand over first.' using errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  if new.org_id is distinct from old.org_id or new.user_id is distinct from old.user_id then
    raise exception 'org_members.org_id/user_id cannot be changed' using errcode = '42501';
  end if;
  if (new.reports_to is distinct from old.reports_to and new.reports_to is not null and not exists (
        select 1 from public.org_members m where m.id = new.reports_to and m.org_id = old.org_id and m.id <> old.id))
     or (new.team_id is distinct from old.team_id and new.team_id is not null and not exists (
        select 1 from public.org_teams t where t.id = new.team_id and t.org_id = old.org_id)) then
    raise exception 'Choose a person and team of the same council' using errcode = '42501';
  end if;
  if public.ez_is_service_request() then return new; end if;

  select exists (select 1 from public.org_members m where m.user_id = auth.uid() and m.is_active
                 and m.role = 'executive' and m.org_id = old.org_id) into is_exec;
  if not is_exec and (
       new.role is distinct from old.role or new.tier is distinct from old.tier
    or new.sub_role is distinct from old.sub_role or new.is_active is distinct from old.is_active
    or new.can_invite is distinct from old.can_invite or new.reports_to is distinct from old.reports_to
    or new.team_id is distinct from old.team_id or new.title is distinct from old.title
    or new.term_start is distinct from old.term_start or new.term_end is distinct from old.term_end
  ) then
    raise exception 'Only an executive can change roles, reporting lines, teams or titles' using errcode = '42501';
  end if;
  if old.user_id = auth.uid() and (new.role is distinct from old.role or new.tier is distinct from old.tier) then
    raise exception 'You cannot change your own role or tier' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_members_guard_delete on public.org_members;
create trigger org_members_guard_delete before delete on public.org_members
  for each row execute function public.org_members_guard_privileged();

-- 3. Rights: given and taken back by an executive of the same council, never to an executive or
--    to oneself. Recruiting is a right of its own now.
create or replace function public.assignable_rights()
returns text[] language sql immutable set search_path = ''
as $$ select array['flag_positions','manage_positions','upload_deliverables','view_team_analytics','view_analytics',
                   'create_events','approve_deliverables','send_to_team','manage_recruiting']; $$;
create or replace function public.org_member_holds_right(p_member_id uuid, p_key text)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select exists (
    select 1 from public.org_members m where m.id = p_member_id and m.is_active = true and (
      (m.role = 'executive' and p_key = any (public.assignable_rights()))
      or p_key = any (public.org_member_default_rights(m.role, m.sub_role, m.tier))
      or exists (select 1 from public.org_member_permissions p where p.org_member_id = m.id and p.permission_key = p_key)));
$$;
create or replace function public.auth_can_revoke_right(p_target uuid, p_key text)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select p_key is not null and exists (
    select 1 from public.org_members t
    join public.org_members e on e.org_id = t.org_id and e.user_id = auth.uid() and e.is_active and e.role = 'executive'
    where t.id = p_target and t.role <> 'executive' and t.user_id is distinct from auth.uid());
$$;
create or replace function public.auth_can_grant_right(p_target uuid, p_key text, p_granted_by uuid)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select p_key = any (public.assignable_rights()) and public.auth_can_revoke_right(p_target, p_key)
     and p_granted_by in (select public.auth_member_ids())
     and public.org_member_holds_right(p_granted_by, p_key);
$$;
-- The same for the server: a grant always names an active executive of the member's own council.
create or replace function public.org_member_permissions_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if tg_op = 'UPDATE' and new.org_member_id is distinct from old.org_member_id then
    raise exception 'A right stays with its member' using errcode = '42501';
  end if;
  if not (new.permission_key = any (public.assignable_rights())) then
    raise exception 'Unknown right' using errcode = '42501';
  end if;
  if not exists (select 1 from public.org_members t join public.org_members g on g.org_id = t.org_id
                 where t.id = new.org_member_id and t.is_active and t.role <> 'executive'
                   and g.id = new.granted_by and g.is_active and g.role = 'executive' and g.id <> t.id) then
    raise exception 'A right is given by an executive of the same council' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_member_permissions_guard on public.org_member_permissions;
create trigger org_member_permissions_guard before insert or update on public.org_member_permissions
  for each row execute function public.org_member_permissions_guard();
drop policy if exists "executives read member permissions" on public.org_member_permissions;
create policy "executives read member permissions" on public.org_member_permissions for select
  using (org_member_id in (
    select m.id from public.org_members m where m.org_id in (select public.auth_executive_org_ids())));

-- 4. Votes --------------------------------------------------------------------------------------
-- Voting is open only in a session that is open. A missing meeting is not an open vote.
alter table public.org_pitch_votes add column if not exists cast_at timestamptz;
comment on column public.org_pitch_votes.cast_at is
  'Set by the database when a vote is cast in an open session. Older rows are empty and are not counted.';

create table if not exists public.org_vote_results (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('pitch', 'meeting')),
  meeting_id uuid not null,
  pitch_id uuid,
  yes int not null, no int not null, abstain int not null, recused int not null,
  eligible int not null, present int not null, quorum_pct int not null, quorum_needed int not null,
  threshold text not null, ballot_type text not null,
  quorum_met boolean not null, passed boolean not null,
  closed_at timestamptz not null default now(),
  unique nulls not distinct (kind, meeting_id, pitch_id)
);
comment on table public.org_vote_results is 'The outcome of each vote, written once when it closes.';
create index if not exists org_vote_results_org on public.org_vote_results (org_id, closed_at desc);
create index if not exists org_vote_results_pitch on public.org_vote_results (pitch_id);
alter table public.org_vote_results enable row level security;
revoke all on public.org_vote_results from public, anon, authenticated, service_role;
grant select on public.org_vote_results to authenticated, service_role;
drop policy if exists "members read results" on public.org_vote_results;
create policy "members read results" on public.org_vote_results for select to authenticated
  using (org_id in (select public.auth_org_ids()));

create or replace function public.written_once()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if tg_op = 'DELETE' and public.council_gone(old.org_id) then return old; end if;
  raise exception 'This record is written once and kept' using errcode = '42501';
end $$;
drop trigger if exists written_once on public.org_vote_results;
create trigger written_once before update or delete on public.org_vote_results
  for each row execute function public.written_once();

create or replace function public.pitch_ballots(p_pitch uuid)
returns table (yes int, no int, abstain int, recused int)
language sql volatile security definer set search_path = ''
as $$
  select count(*) filter (where v.vote = 'yes' and v.recused is not true)::int,
         count(*) filter (where v.vote = 'no' and v.recused is not true)::int,
         count(*) filter (where v.vote = 'abstain' and v.recused is not true)::int,
         count(*) filter (where v.recused)::int
  from public.org_pitch_votes v where v.pitch_id = p_pitch and v.cast_at is not null;
$$;

create or replace function public.org_pitch_votes_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare v public.org_pitch_votes := case when tg_op = 'DELETE' then old else new end;
        p public.org_pitches; m public.org_ic_meetings; first_meeting uuid;
begin
  if tg_op = 'UPDATE' and (new.pitch_id is distinct from old.pitch_id
     or new.voter_member_id is distinct from old.voter_member_id) then
    raise exception 'A vote stays with its voter and pitch' using errcode = '42501';
  end if;
  -- Always the meeting first, then the pitch, so two voters never wait for each other.
  select x.ic_meeting_id into first_meeting from public.org_pitches x where x.id = v.pitch_id;
  select * into m from public.org_ic_meetings x where x.id = first_meeting for share;
  select * into p from public.org_pitches x where x.id = v.pitch_id for no key update;
  if tg_op = 'DELETE' and (p.id is null or not exists (
       select 1 from public.org_members x where x.id = old.voter_member_id)) then
    return old; -- the pitch or the account itself is being deleted
  end if;
  if p.id is null or p.stage <> 'ic_vote' or p.ic_meeting_id is null
     or p.ic_meeting_id is distinct from m.id or m.status is distinct from 'in_session' then
    raise exception 'Voting is not open' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    raise exception 'A vote is changed, not removed' using errcode = '42501';
  end if;
  if not public.is_active_member(new.voter_member_id, p.org_id, array['executive', 'portfolio_manager']) then
    raise exception 'Only active executives and portfolio managers vote' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.recused is true and old.cast_at is not null and new.recused is not true then
    raise exception 'A recusal stands for this vote' using errcode = '42501';
  end if;
  new.cast_at := now();
  return new;
end $$;
drop trigger if exists org_pitch_votes_guard on public.org_pitch_votes;
create trigger org_pitch_votes_guard before insert or update or delete on public.org_pitch_votes
  for each row execute function public.org_pitch_votes_guard();

-- The running total of an open ballot. A blind one stays empty until it closes.
create or replace function public.org_pitch_votes_total()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  update public.org_pitches p
     set vote_yes_count = b.yes, vote_no_count = b.no, vote_abstain_count = b.abstain
    from public.pitch_ballots(case when tg_op = 'DELETE' then old.pitch_id else new.pitch_id end) b
   where p.id = case when tg_op = 'DELETE' then old.pitch_id else new.pitch_id end and p.stage = 'ic_vote'
     and exists (select 1 from public.org_ic_meetings m where m.id = p.ic_meeting_id
                 and m.ballot_type = 'open' and m.status = 'in_session');
  return null;
end $$;
drop trigger if exists org_pitch_votes_total on public.org_pitch_votes;
create trigger org_pitch_votes_total after insert or update or delete on public.org_pitch_votes
  for each row execute function public.org_pitch_votes_total();

create or replace function public.org_ic_meetings_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'scheduled' then
      raise exception 'A meeting starts as scheduled' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if public.council_gone(old.org_id) then return old; end if;
    if old.status <> 'scheduled' or exists (select 1 from public.org_pitches p where p.ic_meeting_id = old.id) then
      raise exception 'A meeting with pitches or a vote is kept' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'scheduled' and new.status in ('in_session', 'closed'))
    or (old.status = 'in_session' and new.status = 'closed')) then
    raise exception 'A closed vote is not opened again' using errcode = '42501';
  end if;
  if (new.ballot_type is distinct from old.ballot_type or new.quorum_pct is distinct from old.quorum_pct
      or new.threshold is distinct from old.threshold)
     and (old.status <> 'scheduled' or new.status <> 'scheduled' or exists (
       select 1 from public.org_pitch_votes v join public.org_pitches p on p.id = v.pitch_id
       where p.ic_meeting_id = old.id)) then
    raise exception 'The terms of a vote are fixed once it opens' using errcode = '42501';
  end if;
  if not public.ez_is_service_request() and old.org_id not in (select public.auth_executive_org_ids()) then
    raise exception 'Only an executive runs a committee vote' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_ic_meetings_guard on public.org_ic_meetings;
create trigger org_ic_meetings_guard before insert or update or delete on public.org_ic_meetings
  for each row execute function public.org_ic_meetings_guard();

-- Closing writes the outcome of every pitch on the agenda, in the same step.
create or replace function public.org_ic_meetings_close()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare p record; b record; elig int; need int; present int;
begin
  for p in select x.id from public.org_pitches x
           where x.ic_meeting_id = new.id and x.stage = 'ic_vote' order by x.id for no key update loop
    select * into b from public.pitch_ballots(p.id);
    select count(*) into elig from public.org_members m where m.org_id = new.org_id and (
        (m.is_active and m.role in ('executive', 'portfolio_manager'))
        or exists (select 1 from public.org_pitch_votes v
                   where v.pitch_id = p.id and v.voter_member_id = m.id and v.cast_at is not null));
    need := greatest(1, ceil(coalesce(new.quorum_pct, 50) / 100.0 * elig)::int);
    present := b.yes + b.no + b.abstain;
    insert into public.org_vote_results (org_id, kind, meeting_id, pitch_id, yes, no, abstain, recused, eligible,
      present, quorum_pct, quorum_needed, threshold, ballot_type, quorum_met, passed)
    values (new.org_id, 'pitch', new.id, p.id, b.yes, b.no, b.abstain, b.recused, elig, present,
      coalesce(new.quorum_pct, 50), need, new.threshold, new.ballot_type, present >= need,
      present >= need and b.yes > 0 and case when new.threshold = 'supermajority'
        then b.yes * 3 >= (b.yes + b.no) * 2 else b.yes * 2 > b.yes + b.no end);
    update public.org_pitches set vote_yes_count = b.yes, vote_no_count = b.no, vote_abstain_count = b.abstain
      where id = p.id;
  end loop;
  return null;
end $$;
drop trigger if exists org_ic_meetings_close on public.org_ic_meetings;
create trigger org_ic_meetings_close after update of status on public.org_ic_meetings
  for each row when (new.status = 'closed' and old.status is distinct from 'closed')
  execute function public.org_ic_meetings_close();

-- Votes inside a council meeting (buy, pass, abstain).
create or replace function public.meeting_quorum(p_meeting uuid, out eligible int, out present int, out needed int, out pct int)
language sql volatile security definer set search_path = ''
as $$
  with m as (select x.id, x.org_id, coalesce(x.quorum_pct, 50)::int as pct from public.org_meetings x where x.id = p_meeting),
  e as (select count(*)::int as n from public.org_members o join m on m.org_id = o.org_id
        where o.is_active and o.role in ('executive', 'portfolio_manager')),
  a as (select count(*)::int as n from public.org_meeting_attendees t join m on m.id = t.meeting_id
        join public.org_members o on o.id = t.member_id and o.org_id = m.org_id
        where o.is_active and o.role in ('executive', 'portfolio_manager') and (t.attended is true or (t.attended is null and t.rsvp = 'yes')))
  select e.n, a.n, greatest(1, ceil(m.pct / 100.0 * e.n)::int), m.pct from m, e, a;
$$;
create or replace function public.org_meeting_votes_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare v public.org_meeting_votes := case when tg_op = 'DELETE' then old else new end;
        m public.org_meetings; q record;
begin
  if tg_op = 'UPDATE' and (new.meeting_id is distinct from old.meeting_id
     or new.voter_member_id is distinct from old.voter_member_id) then
    raise exception 'A vote stays with its voter and meeting' using errcode = '42501';
  end if;
  select * into m from public.org_meetings x where x.id = v.meeting_id for share;
  if tg_op = 'DELETE' and (m.id is null or public.council_gone(old.org_id)) then return old; end if;
  if m.id is null or m.category is distinct from 'ic' or m.status is null or m.status not in ('scheduled', 'live') then
    raise exception 'Voting is not open' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if v.org_id is distinct from m.org_id
     or not public.is_active_member(v.voter_member_id, m.org_id, array['executive', 'portfolio_manager']) then
    raise exception 'Only active executives and portfolio managers vote' using errcode = '42501';
  end if;
  select * into q from public.meeting_quorum(m.id);
  if q.present < q.needed then
    raise exception 'Voting opens when quorum is met' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_meeting_votes_guard on public.org_meeting_votes;
create trigger org_meeting_votes_guard before insert or update or delete on public.org_meeting_votes
  for each row execute function public.org_meeting_votes_guard();

create or replace function public.org_meetings_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare voted boolean := exists (select 1 from public.org_meeting_votes v where v.meeting_id = old.id);
begin
  if tg_op = 'DELETE' then
    if voted and not public.council_gone(old.org_id) then
      raise exception 'A meeting with votes is kept' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status = 'closed' and new.status is distinct from 'closed' then
    raise exception 'A completed meeting is not opened again' using errcode = '42501';
  end if;
  if (new.quorum_pct is distinct from old.quorum_pct or new.category is distinct from old.category
      or new.pitch_id is distinct from old.pitch_id)
     and (voted or (old.status = 'closed' and old.category = 'ic')) then
    raise exception 'The terms of a vote cannot change once someone has voted' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_meetings_guard on public.org_meetings;
create trigger org_meetings_guard before update or delete on public.org_meetings
  for each row execute function public.org_meetings_guard();

create or replace function public.org_meetings_close()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare q record; b record;
begin
  select * into q from public.meeting_quorum(new.id);
  select count(*) filter (where vote = 'buy')::int as yes, count(*) filter (where vote = 'pass')::int as no,
         count(*) filter (where vote = 'abstain')::int as abstain into b
    from public.org_meeting_votes where meeting_id = new.id;
  if b.yes + b.no + b.abstain = 0 then return null; end if;
  insert into public.org_vote_results (org_id, kind, meeting_id, pitch_id, yes, no, abstain, recused, eligible,
    present, quorum_pct, quorum_needed, threshold, ballot_type, quorum_met, passed)
  values (new.org_id, 'meeting', new.id, null, b.yes, b.no, b.abstain, 0, q.eligible, q.present, q.pct, q.needed,
    'simple', 'blind', q.present >= q.needed, q.present >= q.needed and b.yes > b.no);
  return null;
end $$;
drop trigger if exists org_meetings_close on public.org_meetings;
create trigger org_meetings_close after update of status on public.org_meetings
  for each row when (new.status = 'closed' and old.status is distinct from 'closed' and new.category = 'ic')
  execute function public.org_meetings_close();

-- 5. Pitches ------------------------------------------------------------------------------------
create or replace function public.org_pitches_guard_workflow()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare
  k text[]; b record; mine boolean; lead boolean;
  thesis constant text[] := array['ticker','company_name','pitch_type','thesis_short','thesis_full','why_now',
    'variant_perception','falsification','sector','catalysts','risks','catalyst_date','target_price','expected_return_pct',
    'time_horizon','valuation_method','valuation_bull','valuation_base','valuation_bear','conviction_level','pitch_price',
    'current_price_at_submission','benchmark_symbol'];
  upkeep constant text[] := array['position_size_pct','last_reaffirmed_at','updated_at'];
  outcome constant text[] := array['status','decision','decision_at','decision_rationale','archived_at','archive_reason','stage_entered_at'];
begin
  if tg_op = 'DELETE' then
    if public.council_gone(old.org_id) then return old; end if;
    if old.stage not in ('idea', 'screening') or exists (select 1 from public.org_pitch_votes v where v.pitch_id = old.id) then
      raise exception 'A reviewed pitch is archived, never deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.stage <> 'idea' or new.status <> 'active' or new.decision is not null or new.decision_at is not null
       or new.approving_pm_member_id is not null or new.ic_meeting_id is not null or new.archived_at is not null
       or coalesce(new.vote_yes_count, 0) + coalesce(new.vote_no_count, 0) + coalesce(new.vote_abstain_count, 0) <> 0 then
      raise exception 'A pitch starts as an idea' using errcode = '42501';
    end if;
    if not public.is_active_member(new.analyst_member_id, new.org_id, null)
       or (new.team_id is not null and not exists (
           select 1 from public.org_teams t where t.id = new.team_id and t.org_id = new.org_id))
       or (not public.ez_is_service_request() and new.analyst_member_id not in (select public.auth_member_ids())) then
      raise exception 'A pitch belongs to its author and their council' using errcode = '42501';
    end if;
    return new;
  end if;

  if public.council_gone(old.org_id) then return new; end if;
  k := public.changed_keys(to_jsonb(old), to_jsonb(new));
  if 'team_id' = any (k) and new.team_id is null
     and not exists (select 1 from public.org_teams t where t.id = old.team_id) then
    k := array_remove(k, 'team_id'); -- the desk itself was deleted
  end if;
  if 'analyst_member_id' = any (k) or 'org_id' = any (k) or 'created_at' = any (k) then
    raise exception 'A pitch keeps its council and author' using errcode = '42501';
  end if;
  if k && thesis and old.stage not in ('idea', 'screening', 'deep_dive') then
    raise exception 'The thesis is fixed from Cross-Desk Review onward' using errcode = '42501';
  end if;
  if (new.approving_pm_member_id is distinct from old.approving_pm_member_id and new.approving_pm_member_id is not null
      and not public.is_active_member(new.approving_pm_member_id, old.org_id, array['executive', 'portfolio_manager']))
     or (new.monitor_member_id is distinct from old.monitor_member_id and new.monitor_member_id is not null
      and not public.is_active_member(new.monitor_member_id, old.org_id, null)) then
    raise exception 'Choose an active member of the same council' using errcode = '42501';
  end if;

  -- Totals are the ballots, and stay empty while a blind vote is open.
  if k && array['vote_yes_count', 'vote_no_count', 'vote_abstain_count'] then
    select * into b from public.pitch_ballots(old.id);
    if (coalesce(new.vote_yes_count, 0), coalesce(new.vote_no_count, 0), coalesce(new.vote_abstain_count, 0))
       is distinct from (b.yes, b.no, b.abstain)
       or exists (select 1 from public.org_ic_meetings m where m.id = old.ic_meeting_id
                  and m.ballot_type = 'blind' and m.status <> 'closed') then
      raise exception 'Vote totals come from the ballots' using errcode = '42501';
    end if;
    k := array(select x from unnest(k) x where x not in ('vote_yes_count', 'vote_no_count', 'vote_abstain_count'));
  end if;

  if not public.ez_is_service_request() then
    mine := old.analyst_member_id in (select public.auth_member_ids());
    lead := old.org_id in (select public.auth_manager_org_ids());
    if not (k <@ (upkeep || case when mine then thesis else '{}'::text[] end)) or not (mine or lead) then
      raise exception 'The author changes the research; stages and decisions change through the app' using errcode = '42501';
    end if;
  end if;

  if new.ic_meeting_id is distinct from old.ic_meeting_id then
    if old.ic_meeting_id is not null and (old.stage = 'ic_vote' and new.ic_meeting_id is null
         or exists (select 1 from public.org_pitch_votes v where v.pitch_id = old.id and v.cast_at is not null)) then
      raise exception 'A pitch stays in the meeting that votes on it' using errcode = '42501';
    end if;
    if new.ic_meeting_id is not null and not exists (
         select 1 from public.org_ic_meetings m where m.id = new.ic_meeting_id and m.org_id = old.org_id
           and m.status <> 'closed') then
      raise exception 'Choose an open meeting of the same council' using errcode = '42501';
    end if;
  end if;

  if new.stage is not distinct from old.stage then
    if k && outcome then
      raise exception 'A decision is recorded with its stage' using errcode = '42501';
    end if;
    return new;
  end if;
  if not ((old.stage, new.stage) in (('idea','screening'), ('screening','deep_dive'), ('deep_dive','cross_desk_review'),
            ('cross_desk_review','pitch_scheduled'), ('pitch_scheduled','ic_vote'), ('ic_vote','approved'),
            ('approved','in_portfolio'), ('in_portfolio','exited'))
          or (new.stage = 'rejected' and old.stage in ('idea','screening','deep_dive','cross_desk_review',
            'pitch_scheduled','ic_vote','approved'))) then
    raise exception 'A pitch moves one stage at a time' using errcode = '42501';
  end if;
  if new.stage = 'approved' then
    if new.decision is distinct from 'accepted' or not exists (
         select 1 from public.org_vote_results r where r.kind = 'pitch' and r.pitch_id = old.id
           and r.meeting_id = old.ic_meeting_id and r.quorum_met and r.passed) then
      raise exception 'Approval needs a closed vote that met quorum and passed' using errcode = '42501';
    end if;
  elsif new.stage = 'rejected' then
    if old.stage = 'ic_vote' and exists (select 1 from public.org_pitch_votes v where v.pitch_id = old.id and v.cast_at is not null)
       and not exists (select 1 from public.org_vote_results r where r.kind = 'pitch' and r.pitch_id = old.id
                       and r.meeting_id = old.ic_meeting_id) then
      raise exception 'Close the vote before deciding' using errcode = '42501';
    end if;
  elsif new.decision is distinct from old.decision then
    raise exception 'Only a committee decides on a pitch' using errcode = '42501';
  end if;
  if not (case when new.stage = 'rejected' then new.status in ('rejected', 'watchlist', 'deferred', 'withdrawn')
               when new.stage in ('in_portfolio', 'exited') then new.status = 'accepted' else new.status = 'active' end) then
    raise exception 'The status does not match the stage' using errcode = '42501';
  end if;
  new.stage_entered_at := now();
  return new;
end $$;
drop trigger if exists org_pitches_guard_workflow on public.org_pitches;
create trigger org_pitches_guard_workflow before insert or update or delete on public.org_pitches
  for each row execute function public.org_pitches_guard_workflow();

-- The reviews a pitch passes on. Who, for which desk and when is worked out here, not sent in.
create or replace function public.org_pitch_reviews_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare p public.org_pitches; m public.org_members; who uuid;
        early constant text[] := array['idea', 'screening', 'deep_dive'];
begin
  select * into p from public.org_pitches x where x.id = case when tg_op = 'DELETE' then old.pitch_id else new.pitch_id end for share;
  if tg_op = 'DELETE' then
    if p.id is null or public.council_gone(old.org_id) then return old; end if;
    if tg_table_name = 'org_cross_desk_approval' then
      if not exists (select 1 from public.org_members x where x.id = old.reviewer_member_id) then return old; end if;
      raise exception 'A desk review is changed, not removed' using errcode = '42501';
    end if;
    if tg_table_name = 'org_pitch_signoff'
       and not exists (select 1 from public.org_members x where x.id = old.member_id) then return old; end if;
    if not (p.stage = any (early)) then
      raise exception 'Reviews are fixed from Cross-Desk Review onward' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.pitch_id is distinct from old.pitch_id then
    raise exception 'A review stays with its pitch' using errcode = '42501';
  end if;
  if p.id is null or new.org_id is distinct from p.org_id then
    raise exception 'A review belongs to the pitch''s council' using errcode = '42501';
  end if;

  if tg_table_name = 'org_pitch_model' then
    if tg_op = 'UPDATE' and ((old.uploaded_by is not null and new.uploaded_by is null
            and not exists (select 1 from public.org_members x where x.id = old.uploaded_by))
         or (old.reviewed_by is not null and new.reviewed_by is null
            and not exists (select 1 from public.org_members x where x.id = old.reviewed_by))) then
      return new; -- the person's account was deleted
    end if;
    if not (p.stage = any (early)) then
      raise exception 'Models are fixed from Cross-Desk Review onward' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' or new.file_url is distinct from old.file_url or new.model_type is distinct from old.model_type
       or new.uploaded_by is distinct from old.uploaded_by then
      if not public.is_active_member(new.uploaded_by, p.org_id, null)
         or (not public.ez_is_service_request() and new.uploaded_by not in (select public.auth_member_ids())) then
        raise exception 'A model is uploaded in your own name' using errcode = '42501';
      end if;
      new.reviewed_by := null; new.reviewed_at := null; new.complete := false; -- a new file is reviewed again
    elsif new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
       or new.complete is distinct from old.complete then
      if not public.is_active_member(new.reviewed_by, p.org_id, array['executive', 'portfolio_manager'])
         or (not public.ez_is_service_request() and new.reviewed_by not in (select public.auth_member_ids())) then
        raise exception 'A portfolio manager or executive reviews a model in their own name' using errcode = '42501';
      end if;
      new.reviewed_at := now(); new.complete := true;
    end if;
    return new;
  end if;

  who := coalesce(to_jsonb(new) ->> 'member_id', to_jsonb(new) ->> 'reviewer_member_id')::uuid;
  if tg_op = 'UPDATE' and who::text is distinct from coalesce(to_jsonb(old) ->> 'member_id', to_jsonb(old) ->> 'reviewer_member_id') then
    raise exception 'A review stays with its reviewer' using errcode = '42501';
  end if;
  select * into m from public.org_members x where x.id = who and x.org_id = p.org_id and x.is_active;
  if m.id is null or (not public.ez_is_service_request() and m.user_id is distinct from auth.uid()) then
    raise exception 'A review is recorded by the reviewer' using errcode = '42501';
  end if;
  if tg_table_name = 'org_pitch_signoff' then
    if m.id = p.analyst_member_id then
      raise exception 'The author cannot sign off their own pitch' using errcode = '42501';
    end if;
    if not (m.role in ('executive', 'portfolio_manager') or m.tier in ('senior_analyst', 'portfolio_manager',
              'senior_portfolio_manager', 'vice_president', 'executive', 'president')) then
      raise exception 'Sign-off needs a senior analyst or above' using errcode = '42501';
    end if;
    if not (p.stage = any (early)) then
      raise exception 'Sign-offs are fixed from Cross-Desk Review onward' using errcode = '42501';
    end if;
    new.in_desk := m.team_id is not null and m.team_id is not distinct from p.team_id;
  else
    if p.stage <> 'cross_desk_review' then
      raise exception 'Desk reviews are open only at Cross-Desk Review' using errcode = '42501';
    end if;
    if m.team_id is null or m.team_id is not distinct from p.team_id
       or not (m.tier in ('senior_portfolio_manager', 'portfolio_manager', 'junior_portfolio_manager')
               or (m.tier is null and m.role = 'portfolio_manager')) then
      raise exception 'Another desk''s portfolio manager reviews this pitch' using errcode = '42501';
    end if;
    new.reviewer_team_id := m.team_id;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['org_pitch_signoff', 'org_cross_desk_approval', 'org_pitch_model'] loop
    execute format('drop trigger if exists org_pitch_reviews_guard on public.%I', t);
    execute format('create trigger org_pitch_reviews_guard before insert or update or delete on public.%I
      for each row execute function public.org_pitch_reviews_guard()', t);
  end loop;
end $$;
-- A reviewer can change their mind while the review is open. There was no rule for it, so it failed.
drop policy if exists "reviewer changes own cross desk" on public.org_cross_desk_approval;
create policy "reviewer changes own cross desk" on public.org_cross_desk_approval for update
  using (reviewer_member_id in (select public.auth_member_ids()))
  with check (reviewer_member_id in (select public.auth_member_ids()));

-- The record of who moved what is written by the server and never edited.
create or replace function public.pitch_record_kept()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.org_pitches p where p.id = old.pitch_id) then return old; end if;
  if tg_op = 'UPDATE' and new.actor_member_id is null
     and public.changed_keys(to_jsonb(old), to_jsonb(new)) = array['actor_member_id'] then return new; end if;
  raise exception 'The history of a pitch is kept' using errcode = '42501';
end $$;
do $$
declare t text;
begin
  foreach t in array array['org_pitch_stage_history', 'org_pitch_stage_transition'] loop
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('revoke truncate on public.%I from service_role', t);
    execute format('drop trigger if exists pitch_record_kept on public.%I', t);
    execute format('create trigger pitch_record_kept before update or delete on public.%I
      for each row execute function public.pitch_record_kept()', t);
  end loop;
end $$;
-- The number of sign-offs a desk needs is set by executives.
drop policy if exists "managers write desk config" on public.org_desk_config;
drop policy if exists "executives write desk config" on public.org_desk_config;
create policy "executives write desk config" on public.org_desk_config for all
  using (org_id in (select public.auth_executive_org_ids()))
  with check (org_id in (select public.auth_executive_org_ids()));

-- 6. Research -------------------------------------------------------------------------------------
alter table public.org_research_versions
  add column if not exists citations text, add column if not exists ticker text, add column if not exists sector text,
  add column if not exists tags text[], add column if not exists doc_type text, add column if not exists visibility text,
  add column if not exists term text, add column if not exists pitch_id uuid, add column if not exists status text,
  add column if not exists author_id uuid, add column if not exists published_at timestamptz,
  add column if not exists attachments jsonb;
create unique index if not exists org_research_versions_one on public.org_research_versions (note_id, version);

create or replace function public.org_research_notes_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare
  k text[]; author boolean; lead boolean;
  content constant text[] := array['title','body','abstract','citations','ticker','sector','tags','doc_type','visibility','term','pitch_id','team_id'];
  final constant text[] := array['published', 'superseded', 'archived'];
begin
  if tg_op = 'INSERT' then
    if not public.ez_is_service_request() and (coalesce(new.status, 'published') not in ('draft', 'under_review')
         or new.author_id is distinct from auth.uid() or new.published_at is not null) then
      raise exception 'A note starts as a draft and is published through the app' using errcode = '42501';
    end if;
    if new.status = 'published' then new.published_at := coalesce(new.published_at, now()); end if;
    new.version := 1;
    return new;
  end if;
  if public.council_gone(old.org_id) then return case when tg_op = 'DELETE' then old else new end; end if;
  author := old.author_id = auth.uid();
  if tg_op = 'DELETE' then
    if old.status is null or old.status = any (final) then
      raise exception 'Approved research is archived, never deleted' using errcode = '42501';
    end if;
    if not public.ez_is_service_request() and not author and old.org_id not in (select public.auth_executive_org_ids()) then
      raise exception 'Only the author or an executive deletes a draft' using errcode = '42501';
    end if;
    return old;
  end if;

  k := public.changed_keys(to_jsonb(old), to_jsonb(new));
  if 'team_id' = any (k) and new.team_id is null
     and not exists (select 1 from public.org_teams t where t.id = old.team_id) then
    k := array_remove(k, 'team_id');
  end if;
  if 'author_id' = any (k) or 'org_id' = any (k) or 'created_at' = any (k)
     or (old.published_at is not null and 'published_at' = any (k)) then
    raise exception 'A note keeps its council, author and publication date' using errcode = '42501';
  end if;
  if k && content and old.status in ('superseded', 'archived') then
    raise exception 'Archived research is not edited' using errcode = '42501';
  end if;
  if 'status' = any (k) and not (
       (coalesce(old.status, 'published'), new.status) in (('draft', 'under_review'), ('under_review', 'draft'), ('draft', 'published'),
         ('under_review', 'published'), ('published', 'superseded'), ('published', 'archived'), ('superseded', 'archived'))) then
    raise exception 'Approved research does not go back to draft' using errcode = '42501';
  end if;
  if new.superseded_by is distinct from old.superseded_by and new.superseded_by is not null and not exists (
       select 1 from public.org_research_notes n where n.id = new.superseded_by and n.org_id = old.org_id and n.id <> old.id) then
    raise exception 'The newer document is one of the same council' using errcode = '42501';
  end if;
  if 'pitch_id' = any (k) and new.pitch_id is not null and not exists (
       select 1 from public.org_pitches p where p.id = new.pitch_id and p.org_id = old.org_id) then
    raise exception 'The pitch is one of the same council' using errcode = '42501';
  end if;

  if not public.ez_is_service_request() then
    lead := old.org_id in (select public.auth_manager_org_ids());
    k := array(select x from unnest(k) x where x not in ('version', 'updated_at', 'embedding', 'view_count', 'download_count'));
    if ('status' = any (k) and new.status not in ('draft', 'under_review', 'archived'))
       or not (k <@ (array['pinned', 'status'] || case when author then content || array['assignment_id', 'position_id'] else '{}'::text[] end
                     || case when lead then array['is_exemplar'] else '{}'::text[] end))
       or not (author or lead) then
      raise exception 'The author changes a note; approval goes through the app' using errcode = '42501';
    end if;
  end if;
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  new.version := coalesce(old.version, 1) + case when k && content then 1 else 0 end;
  return new;
end $$;
drop trigger if exists org_research_notes_guard on public.org_research_notes;
create trigger org_research_notes_guard before insert or update or delete on public.org_research_notes
  for each row execute function public.org_research_notes_guard();

-- The database keeps the previous version itself, in full, whoever makes the change.
create or replace function public.org_research_notes_keep()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  insert into public.org_research_versions (note_id, org_id, version, title, body, abstract, edited_by, citations, ticker,
    sector, tags, doc_type, visibility, term, pitch_id, status, author_id, published_at, attachments)
  values (old.id, old.org_id, coalesce(old.version, 1), old.title, old.body, old.abstract, coalesce(auth.uid(), old.author_id),
    old.citations, old.ticker, old.sector, old.tags, old.doc_type, old.visibility, old.term, old.pitch_id, old.status,
    old.author_id, old.published_at, (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.file_name,
      'path', a.storage_path, 'by', a.uploaded_by, 'at', a.created_at) order by a.created_at), '[]'::jsonb)
      from public.org_research_attachments a where a.note_id = old.id))
  on conflict (note_id, version) do nothing;
  return null;
end $$;
drop trigger if exists org_research_notes_keep on public.org_research_notes;
create trigger org_research_notes_keep after update on public.org_research_notes
  for each row when (new.version is distinct from old.version) execute function public.org_research_notes_keep();

-- Nobody writes a version by hand. The app still sends its own copy; it is ignored, because the rule
-- above keeps a fuller one. This runs as the caller, so it can tell the two apart.
create or replace function public.org_research_versions_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if current_user in ('anon', 'authenticated', 'service_role') then return null; end if;
    return new;
  end if;
  if tg_op = 'DELETE' and public.note_gone(old.note_id) then return old; end if;
  raise exception 'A saved version cannot be changed' using errcode = '42501';
end $$;
create or replace function public.note_gone(p_note uuid)
returns boolean language sql volatile security definer set search_path = ''
as $$ select not exists (select 1 from public.org_research_notes n where n.id = p_note); $$;
drop trigger if exists org_research_versions_guard on public.org_research_versions;
create trigger org_research_versions_guard before insert or update or delete on public.org_research_versions
  for each row execute function public.org_research_versions_guard();
revoke truncate on public.org_research_versions, public.org_research_notes, public.org_pitch_votes,
  public.org_meeting_votes, public.org_pitches, public.org_members from anon, authenticated, service_role;

-- 7. Files ------------------------------------------------------------------------------------------
create unique index if not exists org_research_attachments_path on public.org_research_attachments (storage_path);
create unique index if not exists org_assignment_attachments_path on public.org_assignment_attachments (storage_path);

create or replace function public.org_attachments_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end); parent_org uuid; parent_status text;
begin
  if tg_op = 'UPDATE' then
    raise exception 'A file record is not changed. Add a new file instead.' using errcode = '42501';
  end if;
  if tg_table_name = 'org_research_attachments' then
    select n.org_id, coalesce(n.status, 'published') into parent_org, parent_status
      from public.org_research_notes n where n.id = (r ->> 'note_id')::uuid for share;
  else
    select a.org_id, 'open' into parent_org, parent_status
      from public.org_assignments a where a.id = (r ->> 'assignment_id')::uuid for share;
  end if;
  if tg_op = 'DELETE' then
    if parent_org is null or public.council_gone(old.org_id) then return old; end if;
    if parent_status in ('published', 'superseded', 'archived') then
      raise exception 'Files on approved research are kept' using errcode = '42501';
    end if;
    if not public.ez_is_service_request() and old.uploaded_by is distinct from auth.uid()
       and old.org_id not in (select public.auth_executive_org_ids()) then
      raise exception 'Only the uploader or an executive removes a file' using errcode = '42501';
    end if;
    return old;
  end if;
  if parent_org is distinct from new.org_id or split_part(new.storage_path, '/', 1) <> new.org_id::text
     or parent_status in ('superseded', 'archived') then
    raise exception 'A file belongs to a document of its own council' using errcode = '42501';
  end if;
  if not public.ez_is_service_request() and (new.uploaded_by is distinct from auth.uid() or not exists (
       select 1 from storage.objects o where o.bucket_id = 'org-uploads' and o.name = new.storage_path
         and coalesce(o.owner_id, o.owner::text) = auth.uid()::text)) then
    raise exception 'Only a file you uploaded can be attached' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['org_research_attachments', 'org_assignment_attachments'] loop
    execute format('drop trigger if exists org_attachments_guard on public.%I', t);
    execute format('create trigger org_attachments_guard before insert or update or delete on public.%I
      for each row execute function public.org_attachments_guard()', t);
  end loop;
end $$;

-- Managers could read the files, comments and old versions of a note they cannot open.
do $$
declare t text;
begin
  foreach t in array array['org_research_attachments', 'org_research_versions', 'org_research_comments'] loop
    execute format('drop policy if exists "only with the note" on public.%I', t);
    execute format('create policy "only with the note" on public.%I as restrictive for select
      using (note_id in (select n.id from public.org_research_notes n))', t);
  end loop;
end $$;

-- Reading: your own upload, or a file on a document you can open (this runs with the reader's own rights).
create or replace function public.org_upload_readable(p_name text, p_owner text)
returns boolean language sql stable set search_path = 'public'
as $$
  select split_part(p_name, '/', 1) in (select o::text from public.auth_org_ids() o)
     and (p_owner = auth.uid()::text
          or exists (select 1 from public.org_research_attachments a where a.storage_path = p_name)
          or exists (select 1 from public.org_assignment_attachments a where a.storage_path = p_name));
$$;
create or replace function public.org_upload_removable(p_name text, p_owner text)
returns boolean language sql stable security definer set search_path = 'public'
as $$
  select split_part(p_name, '/', 1) in (select o::text from public.auth_org_ids() o)
     and (p_owner = auth.uid()::text
          or split_part(p_name, '/', 1) in (select o::text from public.auth_executive_org_ids() o))
     and not exists (
       select 1 from public.org_research_attachments a join public.org_research_notes n on n.id = a.note_id
       where a.storage_path = p_name and coalesce(n.status, 'published') in ('published', 'superseded', 'archived'))
     and not exists (
       select 1 from public.org_research_versions v, jsonb_array_elements(v.attachments) f
       where v.attachments is not null and v.org_id::text = split_part(p_name, '/', 1)
         and v.status in ('published', 'superseded', 'archived') and f ->> 'path' = p_name);
$$;
do $$
declare p text;
begin
  -- Every older rule for this bucket except adding a file, whatever it was called.
  for p in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd <> 'INSERT'
           and coalesce(qual, '') || coalesce(with_check, '') like '%org-uploads%' and policyname <> 'second sign-in step' loop
    execute format('drop policy %I on storage.objects', p);
  end loop;
end $$;
drop policy if exists "readable council files" on storage.objects;
drop policy if exists "removable council files" on storage.objects;
create policy "readable council files" on storage.objects for select to authenticated
  using (bucket_id = 'org-uploads' and public.org_upload_readable(name, coalesce(owner_id, owner::text)));
create policy "removable council files" on storage.objects for delete to authenticated
  using (bucket_id = 'org-uploads' and public.org_upload_removable(name, coalesce(owner_id, owner::text)));

-- 8. Recruiting -----------------------------------------------------------------------------------------
create or replace function public.is_recruiter(p_member uuid, p_org uuid)
returns boolean language sql volatile security definer set search_path = ''
as $$
  select public.is_active_member(p_member, p_org, array['executive', 'portfolio_manager'])
     and public.org_member_holds_right(p_member, 'manage_recruiting');
$$;
create table if not exists public.org_applicant_interviewers (
  applicant_id uuid not null references public.org_applicants(id) on delete cascade,
  member_id uuid not null references public.org_members(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  assigned_by uuid references public.org_members(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (applicant_id, member_id)
);
alter table public.org_applicant_interviewers enable row level security;
create index if not exists org_applicant_interviewers_member on public.org_applicant_interviewers (member_id);

create or replace function public.org_recruiting_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if tg_op = 'DELETE' then
    if to_jsonb(old) ->> 'submitted_at' is not null and not public.council_gone(old.org_id)
       and exists (select 1 from public.org_applicants a where a.id = old.applicant_id) then
      raise exception 'A submitted score is kept' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and to_jsonb(new) ->> 'assigned_by' is null
     and public.changed_keys(to_jsonb(old), to_jsonb(new)) = array['assigned_by'] then
    return new; -- the person who assigned them left
  end if;
  if not exists (select 1 from public.org_applicants a where a.id = new.applicant_id and a.org_id = new.org_id) then
    raise exception 'The applicant is not in this council' using errcode = '42501';
  end if;
  if tg_table_name = 'org_applicant_interviewers' then
    if tg_op = 'UPDATE' and (new.applicant_id, new.member_id) is distinct from (old.applicant_id, old.member_id)
       or not public.is_active_member(new.member_id, new.org_id, null)
       or not public.is_recruiter(new.assigned_by, new.org_id) then
      raise exception 'A recruiter assigns an active member of the same council' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.applicant_id, new.interviewer_id, new.criterion) is distinct from (old.applicant_id, old.interviewer_id, old.criterion) then
      raise exception 'A score stays with its interviewer and applicant' using errcode = '42501';
    end if;
    if old.submitted_at is not null then
      raise exception 'A submitted score is final' using errcode = '42501';
    end if;
  end if;
  if not public.is_active_member(new.interviewer_id, new.org_id, null) or not (
       public.is_recruiter(new.interviewer_id, new.org_id) or exists (
         select 1 from public.org_applicant_interviewers i
         where i.applicant_id = new.applicant_id and i.member_id = new.interviewer_id and i.org_id = new.org_id)) then
    raise exception 'Only an assigned interviewer scores this applicant' using errcode = '42501';
  end if;
  if new.submitted_at is not null then new.submitted_at := now(); end if;
  return new;
end $$;
create or replace function public.org_applicants_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if not exists (select 1 from public.org_cohorts c where c.id = new.cohort_id and c.org_id = new.org_id)
     or (new.provisioned_member_id is not null and not exists (
         select 1 from public.org_members m where m.id = new.provisioned_member_id and m.org_id = new.org_id)) then
    raise exception 'An applicant belongs to a cohort of the same council' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists org_applicants_guard on public.org_applicants;
create trigger org_applicants_guard before insert or update of cohort_id, provisioned_member_id on public.org_applicants
  for each row execute function public.org_applicants_guard();
do $$
declare t text;
begin
  foreach t in array array['org_applicant_scores', 'org_applicant_interviewers'] loop
    execute format('drop trigger if exists org_recruiting_guard on public.%I', t);
    execute format('create trigger org_recruiting_guard before insert or update or delete on public.%I
      for each row execute function public.org_recruiting_guard()', t);
  end loop;
  -- Applicants are read through the app, which hides names during blind screening.
  foreach t in array array['org_applicants', 'org_applicant_scores', 'org_applicant_interviewers', 'org_application_forms'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('revoke truncate, references, trigger on public.%I from service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- 9. Council research reports: the server follows the same steps as a member ------------------------------
create or replace function public.org_sonar_reports_server_guard()
returns trigger language plpgsql security definer set search_path = 'public'
as $$
begin
  if auth.uid() is null and new.status is distinct from old.status then
    if (old.status, new.status) not in (('draft','under_review'), ('under_review','draft'), ('under_review','approved'),
         ('approved','superseded'), ('approved','draft'))
       or (new.status = 'draft' and old.status = 'approved' and new.current_version <= old.current_version)
       or (new.status = 'approved' and (new.reviewed_by is null or new.reviewed_by = old.author_id or not exists (
            select 1 from public.org_members m where m.user_id = new.reviewed_by and m.org_id = old.org_id and m.is_active
              and (m.role in ('executive', 'portfolio_manager') or public.org_member_holds_right(m.id, 'approve_deliverables'))))) then
      raise exception 'A report is approved by a reviewer other than its author' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists org_sonar_reports_server_guard on public.org_sonar_reports;
create trigger org_sonar_reports_server_guard before update on public.org_sonar_reports
  for each row execute function public.org_sonar_reports_server_guard();

-- 10. Who may call these ------------------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (
    'council_gone','changed_keys','is_active_member','org_id_fixed','org_members_guard_privileged','assignable_rights',
    'org_member_permissions_guard','written_once','pitch_ballots','org_pitch_votes_guard','org_pitch_votes_total',
    'org_ic_meetings_guard','org_ic_meetings_close','meeting_quorum','org_meeting_votes_guard','org_meetings_guard',
    'org_meetings_close','org_pitches_guard_workflow','org_pitch_reviews_guard','pitch_record_kept','org_research_notes_guard',
    'org_research_notes_keep','org_research_versions_guard','note_gone','org_attachments_guard','org_upload_readable',
    'org_upload_removable','is_recruiter','org_recruiting_guard','org_applicants_guard','org_sonar_reports_server_guard') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  grant execute on function public.org_upload_readable(text, text), public.org_upload_removable(text, text) to authenticated;
  grant execute on function public.note_gone(uuid) to authenticated, service_role;
end $$;

commit;
```

## Check

Expect 16, `t` for the rest, and 0 at the end.

```sql
select count(distinct tgname) from pg_trigger where not tgisinternal and tgname in
  ('org_members_guard_privileged', 'org_members_guard_delete', 'org_member_permissions_guard', 'org_pitch_votes_guard',
   'org_pitch_votes_total', 'org_ic_meetings_guard', 'org_ic_meetings_close', 'org_meeting_votes_guard', 'org_meetings_guard',
   'org_meetings_close', 'org_pitches_guard_workflow', 'org_pitch_reviews_guard', 'org_research_notes_guard',
   'org_research_versions_guard', 'org_attachments_guard', 'org_recruiting_guard') and tgenabled = 'O';
select not has_table_privilege('authenticated', 'public.org_applicants', 'select') as applicants_closed,
       not has_table_privilege('authenticated', 'public.org_applicant_scores', 'select') as scores_closed,
       has_table_privilege('service_role', 'public.org_applicants', 'select') as app_can_read,
       not has_table_privilege('service_role', 'public.org_vote_results', 'insert') as results_closed,
       not has_function_privilege('anon', 'public.org_members_guard_privileged()', 'execute') as functions_closed;
select count(*) as old_file_rules from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd <> 'INSERT'
  and coalesce(qual, '') like '%org-uploads%' and policyname not in ('readable council files', 'removable council files', 'second sign-in step');
```

## If something breaks

The rules only refuse; they never change data by themselves. So a problem shows up as an error in
the app, not as damage. **Do not switch a rule off to get past it.** In this order:

1. **Correct forward.** The error text names the rule. Fix the app or the one function with a small
   new file in this folder, tested first.
2. **Pause the one feature** while that is written, for example no committee votes this week. The
   rest of the council works.
3. **Emergency maintenance**, only if a council is truly stuck and only with the owner's yes: one
   person, one transaction, one row, with an entry in `CHANGE_REGISTER.md`. The rule is switched off
   and on again inside that same transaction, so it is never off for anyone else:

```sql
begin;
alter table public.org_ic_meetings disable trigger org_ic_meetings_guard;
-- the one correction, with the row's id
alter table public.org_ic_meetings enable trigger org_ic_meetings_guard;
commit;
```

4. **Afterwards** run the Check above again. It counts only rules that are switched on.

What remains possible: whoever owns the Supabase project can do step 3 at any time. A signed link to
a file keeps working for up to 5 minutes after someone leaves the council.
