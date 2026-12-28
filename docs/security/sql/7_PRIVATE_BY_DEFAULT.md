# SQL 7: private by default, and the second sign-in step in the database

**Status: proposed, not run. Run last.** Tested on a local database built from the live structure
(`npm run test:security-db-final`). Needs SQL 4, 6 and 8.

## Why

- A trade journal and a trade note are public to every signed-in person unless the owner finds the switch.
- Someone who has left a council can still read the Sonar research they ran inside it, and what they
  saved from it. Deleting a council would have turned its research into personal research.
- A public research link never expires, and nothing checked that the research behind it was public.
- The app asks for the second sign-in step. The database, asked directly with only a password, does not.

## The decision about existing accounts

All 70 accounts have the journal switch on because "on" was the default. No journal or public note existed
when this was written, so no one published one on purpose, and turning the switch off hides nothing.
Part A locks the journals and counts again **inside** the change. If one exists by then, Part A stops and
changes nothing. The choice is then the owner's: leave those people's switch on and turn off the rest, or
turn everyone's off and tell those people how to publish again.

## Before

Expect 0, 0, 0. Note the last number.

```sql
select (select count(*) from public.user_trades) as journal_entries,
       (select count(*) from public.profile_trade_notes) as trade_notes,
       (select count(*) from public.sonar_saved_research where share_token is not null) as public_links,
       (select count(*) from public.profiles where privacy_show_trades) as switch_on;
```

## Run

**Part A: journals and Sonar research.**

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- 1. Journals and trade notes are private until their owner publishes them. Nobody can add one while
--    this runs, so the count below stays true until the end.
lock table public.user_trades, public.profile_trade_notes in share row exclusive mode;
do $$ begin
  if exists (select 1 from public.user_trades) or exists (select 1 from public.profile_trade_notes) then
    raise exception 'Journal entries exist now: decide with their owners before changing the switch' using errcode = 'P0001';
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

-- 2. Sonar research keeps whose it is. A council's research goes with the council; it never turns
--    into personal research.
alter table public.sonar_queries drop constraint if exists sonar_queries_org_id_fkey;
alter table public.sonar_queries add constraint sonar_queries_org_id_fkey
  foreign key (org_id) references public.organizations(id) on delete cascade;
alter table public.sonar_research_runs drop constraint if exists sonar_research_runs_org_id_fkey;
alter table public.sonar_research_runs add constraint sonar_research_runs_org_id_fkey
  foreign key (org_id) references public.organizations(id) on delete cascade;
alter table public.sonar_saved_research
  add column if not exists org_id uuid references public.organizations(id) on delete cascade,
  add column if not exists data_scope text;
create index if not exists sonar_saved_research_org on public.sonar_saved_research (org_id) where org_id is not null;
create index if not exists sonar_research_runs_parent on public.sonar_research_runs (parent_run_id) where parent_run_id is not null;

create or replace function public.sonar_run_scope(p_run uuid, out org uuid, out scope text)
language sql volatile security definer set search_path = ''
as $$
  -- No row for a run that does not exist. 'unknown' for one that does not say.
  select r.org_id, case when r.org_id is not null then 'organization_private'
      when r.attachment_name is not null then 'user_private'
      else coalesce(r.report -> 'dataScope' ->> 'scope', 'unknown') end
  from public.sonar_research_runs r where r.id = p_run;
$$;

-- A follow-up to council work is council work, whoever says otherwise. A run stays where it was made.
create or replace function public.sonar_run_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare p uuid;
begin
  if tg_op = 'UPDATE' and old.org_id is not null and new.org_id is distinct from old.org_id then
    raise exception 'Council research stays in its council' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id and old.user_id is not null then
    raise exception 'Research stays with its author' using errcode = '42501';
  end if;
  if new.org_id is null and new.parent_run_id is not null then
    select r.org_id into p from public.sonar_research_runs r where r.id = new.parent_run_id;
    new.org_id := p;
  end if;
  return new;
end $$;
drop trigger if exists sonar_run_guard on public.sonar_research_runs;
create trigger sonar_run_guard before insert or update of org_id, user_id, parent_run_id on public.sonar_research_runs
  for each row execute function public.sonar_run_guard();

-- Saved work carries the scope of its run from the moment it is saved.
update public.sonar_saved_research s set
  org_id = (select x.org from public.sonar_run_scope(s.run_id) x),
  data_scope = case when s.run_id is null and s.kind = 'ping' then 'user_private'
                    else coalesce((select x.scope from public.sonar_run_scope(s.run_id) x), 'unknown') end
  where s.data_scope is null;
alter table public.sonar_saved_research alter column data_scope set default 'unknown';
alter table public.sonar_saved_research alter column data_scope set not null;

-- 3. A public link: the owner's own act, on research proven public, and never for council or partner work.
create or replace function public.sonar_share_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r record; owner uuid;
begin
  if tg_op = 'INSERT' then
    new.org_id := null; new.data_scope := 'user_private';
    if new.run_id is not null or new.kind = 'research' then
      select q.user_id into owner from public.sonar_research_runs q where q.id = new.run_id;
      if owner is null or owner <> new.user_id then
        raise exception 'Only your own research can be saved' using errcode = '42501';
      end if;
      select * into r from public.sonar_run_scope(new.run_id);
      new.org_id := r.org; new.data_scope := r.scope;
    end if;
  else
    if new.user_id is distinct from old.user_id or new.org_id is distinct from old.org_id
       or new.data_scope is distinct from old.data_scope or new.kind is distinct from old.kind
       or new.snapshot is distinct from old.snapshot or new.question is distinct from old.question
       or (new.run_id is distinct from old.run_id and new.run_id is not null) then
      raise exception 'A saved answer stays as it was saved' using errcode = '42501';
    end if;
  end if;
  if new.collection_id is not null and not exists (
       select 1 from public.sonar_research_collections c where c.id = new.collection_id and c.user_id = new.user_id) then
    raise exception 'Choose one of your own folders' using errcode = '42501';
  end if;
  if new.share_token is null then
    new.shared_at := null;
  elsif tg_op = 'INSERT' or new.share_token is distinct from old.share_token then
    if exists (select 1 from public.org_members m where m.user_id = new.user_id and m.is_active) then
      raise exception 'Council members share research inside their council' using errcode = '42501';
    end if;
    if exists (select 1 from public.partners p where p.user_id = new.user_id and p.status = 'active') then
      raise exception 'Partners share research through their own pages' using errcode = '42501';
    end if;
    select * into r from public.sonar_run_scope(new.run_id);
    if new.run_id is null or new.org_id is not null or r.scope is distinct from 'public' or new.data_scope <> 'public' then
      raise exception 'Only research made from public data can be shared by link' using errcode = '42501';
    end if;
    new.shared_at := now();
  else
    new.shared_at := old.shared_at; -- the 90 days start once per link
  end if;
  return new;
end $$;

-- Read by anyone with the link, so everything is checked again at that moment.
create or replace function public.sonar_shared_research(p_token text)
returns table (question text, title text, depth text, snapshot jsonb, shared_at timestamptz, saved_at timestamptz)
language sql stable security definer set search_path = 'public'
as $$
  select s.question, coalesce(s.snapshot ->> 'headline', s.question), s.depth,
    jsonb_strip_nulls(jsonb_build_object(
      'question', s.snapshot -> 'question', 'headline', s.snapshot -> 'headline', 'summary', s.snapshot -> 'summary',
      'takeaways', s.snapshot -> 'takeaways', 'depth', s.snapshot -> 'depth', 'answeredAt', s.snapshot -> 'answeredAt',
      'sources', case when jsonb_typeof(s.snapshot -> 'sources') = 'array' then (
        select coalesce(jsonb_agg(jsonb_build_object('name', x -> 'name', 'url', x -> 'url')), '[]'::jsonb)
        from jsonb_array_elements(s.snapshot -> 'sources') x) end)),
    s.shared_at, s.created_at
  from public.sonar_saved_research s
  join public.sonar_research_runs r on r.id = s.run_id and r.user_id = s.user_id
  join public.profiles p on p.id = s.user_id and p.is_disabled is not true and p.deleted_at is null
  where p_token ~ '^[0-9a-f]{64}$' and s.share_token = p_token
    and s.shared_at > now() - interval '90 days' and s.shared_at <= now()
    and s.data_scope = 'public' and s.org_id is null and r.org_id is null and r.attachment_name is null
    and r.report -> 'dataScope' ->> 'scope' = 'public'
  limit 1
$$;

-- 4. Reading: council research only while an active member. What cannot be placed is not shown.
create or replace function public.sonar_run_readable(p_run uuid)
returns boolean language sql stable security definer set search_path = 'public'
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
revoke insert, update, delete on public.sonar_research_runs, public.sonar_queries from anon, authenticated;

-- 5. The second sign-in step. An account without one, and a signed-out reader, are unaffected.
create or replace function public.second_step_done()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' or not exists (
    select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified');
$$;
revoke all on function public.second_step_done() from public, anon;
grant execute on function public.second_step_done() to authenticated, service_role;

-- What still needs the rule. Personal and council tables get it for everything; tables anyone may read
-- get it for changes only. Two tables are read while the code is being asked for.
create or replace function public.second_step_missing()
returns table (tbl text, kind text) language sql stable security definer set search_path = ''
as $$
  select c.relname::text, case
      when c.relname = 'org_members' then 'roster'
      when c.relname in ('profiles', 'partners', 'organizations') or exists (
        select 1 from pg_catalog.pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
          and p.permissive = 'PERMISSIVE' and p.cmd in ('SELECT', 'ALL') and p.roles && array['public', 'authenticated']::name[]
          and p.qual !~ '(auth\.|auth_|_readable|_visible|_allows|council_owns|pitch_member_ok)') then 'writes'
      else 'all' end
  from pg_catalog.pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relrowsecurity
    and c.relname <> 'user_login_history'
    and exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                and p.roles && array['public', 'authenticated']::name[]
                and coalesce(p.qual, '') || coalesce(p.with_check, '') ~ '(auth\.|auth_|_readable|_visible|_allows|council_owns|pitch_member_ok)')
    and not exists (select 1 from pg_catalog.pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
                    and p.policyname like 'second sign-in step%')
  order by 1;
$$;
revoke all on function public.second_step_missing() from public, anon, authenticated;

drop policy if exists "second sign-in step" on storage.objects;
create policy "second sign-in step" on storage.objects as restrictive for all to authenticated
  using (bucket_id not in ('org-uploads', 'pitch-deliverables', 'org-dossiers') or (select public.second_step_done()))
  with check (bucket_id not in ('org-uploads', 'pitch-deliverables', 'org-dossiers') or (select public.second_step_done()));

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
           and p.proname in ('sonar_run_scope', 'sonar_run_guard', 'sonar_share_guard') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
commit;
```

**Part B: the second step, 25 tables at a time.** Each run locks 25 tables for a moment. Run it again
until the query under it says 0. Stopping half way is safe: every finished table keeps its rule.

```sql
do $$
declare t record; c text;
begin
  perform set_config('lock_timeout', '3s', true), set_config('statement_timeout', '30s', true);
  for t in select * from public.second_step_missing() limit 25 loop
    if t.kind = 'roster' then
      execute format('create policy "second sign-in step" on public.%I as restrictive for all to authenticated
        using (user_id = (select auth.uid()) or (select public.second_step_done()))
        with check ((select public.second_step_done()))', t.tbl);
    elsif t.kind = 'all' then
      execute format('create policy "second sign-in step" on public.%I as restrictive for all to authenticated
        using ((select public.second_step_done())) with check ((select public.second_step_done()))', t.tbl);
    else
      execute format('create policy "second sign-in step: add" on public.%I as restrictive for insert to authenticated
        with check ((select public.second_step_done()))', t.tbl);
      foreach c in array array['update', 'delete'] loop
        execute format('create policy "second sign-in step: %s" on public.%I as restrictive for %s to authenticated
          using ((select public.second_step_done()))', c, t.tbl, c);
      end loop;
    end if;
  end loop;
end $$;
```

```sql
select count(*) as still_to_do from public.second_step_missing();
```

## Check

Expect `false`, `false`, 0, 0 and 0.

```sql
select (select column_default from information_schema.columns where table_schema = 'public'
          and table_name = 'profiles' and column_name = 'privacy_show_trades') as journal_default,
       (select column_default from information_schema.columns where table_schema = 'public'
          and table_name = 'profile_trade_notes' and column_name = 'is_public') as note_default,
       (select count(*) from public.profiles where privacy_show_trades) as switch_on,
       (select count(*) from public.sonar_saved_research where share_token is not null and data_scope <> 'public') as wrong_links,
       (select count(*) from public.second_step_missing()) as without_second_step;
```

A new table with personal rows shows up in `second_step_missing()` until Part B is run again.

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
is theirs. A session that already has the second step keeps it until it signs out or expires.
