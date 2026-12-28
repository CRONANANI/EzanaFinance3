# SQL 4: database rules for councils and private data

**Status: live in production.** Applied before December 28, 2026, 00:50 UTC, and checked then by
reading only: the restrictive rules are on 25 council tables and the share guard is in place.
Tested on a local database with a copy of the live rules
(`npm run test:security-db`).

## Why

The app checks these things itself. The database, asked directly with a signed-in person's own
token, does not yet:

- Someone who has left a council can still read tasks and assignments addressed to them, and write
  comments, files and versions there.
- A signed-in person outside a council can add a comment, reaction or vote to it if they know the
  item's id. Ids are random, and no such row exists today.
- An executive or portfolio manager can enter or change another member's meeting vote.
- A council member can make a saved Sonar report public by link.
- Anyone signed in can publish a creator call.
- Trade journals of people who left the default on can be read without signing in. There are none
  yet.

Every change below narrows access. None widens it, and no row is changed.

## Expected effect

Active members see and do what they do today. Former members lose the leftovers above. The app's
own server work uses the service role and is not affected.

```sql
-- 1. Every row of these tables belongs to one council. Reading or writing it now also needs
--    an ACTIVE membership of that council, on top of the rules each table already has.
do $$
declare t text;
begin
  foreach t in array array[
    'org_assignments',
    'org_assignment_attachments',
    'org_assignment_comments',
    'org_assignment_submissions',
    'org_research_attachments',
    'org_research_comments',
    'org_research_versions',
    'org_research_collections',
    'org_reactions',
    'org_tasks',
    'org_mentions',
    'org_meeting_votes',
    'org_meeting_attendees',
    'org_pitch_signoff',
    'org_cross_desk_approval',
    'org_flag_response',
    'org_flag_evidence',
    'org_position_flags',
    'org_position_threads',
    'org_applicant_scores',
    'org_sonar_reports',
    'org_sonar_report_comments'
  ] loop
    execute format('drop policy if exists "active members only" on public.%I', t);
    execute format(
      'create policy "active members only" on public.%I as restrictive for all
         using (org_id in (select public.auth_org_ids()))
         with check (org_id in (select public.auth_org_ids()))', t);
  end loop;
end $$;

-- 2. A comment, vote or file must point at something in the same council.
create or replace function public.council_owns(p_kind text, p_id uuid, p_org uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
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
$$;
revoke all on function public.council_owns(text, uuid, uuid) from public, anon;
grant execute on function public.council_owns(text, uuid, uuid) to authenticated, service_role;

do $$
declare r record;
begin
  for r in select * from (values
      ('org_assignment_comments', 'assignment', 'assignment_id'),
      ('org_assignment_attachments', 'assignment', 'assignment_id'),
      ('org_assignment_submissions', 'assignment', 'assignment_id'),
      ('org_research_comments', 'note', 'note_id'),
      ('org_research_attachments', 'note', 'note_id'),
      ('org_research_versions', 'note', 'note_id'),
      ('org_meeting_votes', 'meeting', 'meeting_id'),
      ('org_meeting_attendees', 'meeting', 'meeting_id'),
      ('org_pitch_signoff', 'pitch', 'pitch_id'),
      ('org_cross_desk_approval', 'pitch', 'pitch_id'),
      ('org_flag_response', 'flag', 'flag_id'),
      ('org_flag_evidence', 'flag', 'flag_id'),
      ('org_applicant_scores', 'applicant', 'applicant_id')
    ) as v(tbl, kind, col)
  loop
    execute format('drop policy if exists "same council insert" on public.%I', r.tbl);
    execute format('drop policy if exists "same council update" on public.%I', r.tbl);
    execute format(
      'create policy "same council insert" on public.%I as restrictive for insert
         with check (public.council_owns(%L, %I, org_id))', r.tbl, r.kind, r.col);
    execute format(
      'create policy "same council update" on public.%I as restrictive for update
         using (true) with check (public.council_owns(%L, %I, org_id))', r.tbl, r.kind, r.col);
  end loop;
end $$;

-- 3. Pitch votes and discussion have no council column: read it from the pitch.
create or replace function public.pitch_member_ok(p_pitch uuid, p_member uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.org_pitches p
    join public.org_members m on m.id = p_member and m.org_id = p.org_id and m.is_active
    where p.id = p_pitch and p.org_id in (select public.auth_org_ids())
  );
$$;
revoke all on function public.pitch_member_ok(uuid, uuid) from public, anon;
grant execute on function public.pitch_member_ok(uuid, uuid) to authenticated, service_role;

drop policy if exists "same council insert" on public.org_pitch_votes;
drop policy if exists "same council update" on public.org_pitch_votes;
create policy "same council insert" on public.org_pitch_votes as restrictive for insert
  with check (public.pitch_member_ok(pitch_id, voter_member_id));
create policy "same council update" on public.org_pitch_votes as restrictive for update
  using (true) with check (public.pitch_member_ok(pitch_id, voter_member_id));
drop policy if exists "same council insert" on public.org_pitch_discussion_messages;
create policy "same council insert" on public.org_pitch_discussion_messages as restrictive for insert
  with check (public.pitch_member_ok(pitch_id, author_member_id));

-- 4. A flag goes to someone in the same council.
drop policy if exists "same council insert" on public.org_position_flags;
create policy "same council insert" on public.org_position_flags as restrictive for insert
  with check (
    public.council_owns('member', raiser_member_id, org_id)
    and (recipient_member_id is null or public.council_owns('member', recipient_member_id, org_id))
  );

-- 5. A meeting vote is cast, changed or withdrawn by the person whose vote it is.
drop policy if exists "own vote insert" on public.org_meeting_votes;
drop policy if exists "own vote update" on public.org_meeting_votes;
drop policy if exists "own vote delete" on public.org_meeting_votes;
create policy "own vote insert" on public.org_meeting_votes as restrictive for insert
  with check (voter_member_id in (select public.auth_member_ids()));
create policy "own vote update" on public.org_meeting_votes as restrictive for update
  using (voter_member_id in (select public.auth_member_ids()))
  with check (voter_member_id in (select public.auth_member_ids()));
create policy "own vote delete" on public.org_meeting_votes as restrictive for delete
  using (voter_member_id in (select public.auth_member_ids()));

-- 6. Council members cannot publish Sonar research by link. The app already refuses; this
--    stops a direct write. Removing a link, and links that already exist, are unaffected.
create or replace function public.sonar_share_guard()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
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
$$;
revoke all on function public.sonar_share_guard() from public, anon, authenticated;
drop trigger if exists sonar_share_guard on public.sonar_saved_research;
create trigger sonar_share_guard before insert or update on public.sonar_saved_research
  for each row execute function public.sonar_share_guard();

-- 7. Publishing a creator call needs an active partner record, as in the app.
drop policy if exists "active partners publish" on public.creator_calls;
create policy "active partners publish" on public.creator_calls as restrictive for insert
  with check (exists (
    select 1 from public.partners p where p.user_id = (select auth.uid()) and p.status = 'active'
  ));

-- 8. Trade journals (entry price, size, notes) are not readable without signing in.
revoke all on public.user_trades from anon;
```

## Check

```sql
select tablename, count(*) from pg_policies
where schemaname = 'public' and permissive = 'RESTRICTIVE' group by 1 order by 1;
```

## Undo

**Last resort.** This opens councils to each other again. If something breaks, first correct the one
rule, or switch the affected feature off in the app.

Returns to today's rules. It brings the gaps back, so use it only if something breaks.

```sql
do $$
declare p record;
begin
  for p in
    select tablename, policyname from pg_policies
    where schemaname = 'public'
      and policyname in ('active members only', 'same council insert', 'same council update',
        'own vote insert', 'own vote update', 'own vote delete', 'active partners publish')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
drop trigger if exists sonar_share_guard on public.sonar_saved_research;
grant select on public.user_trades to anon;
```
