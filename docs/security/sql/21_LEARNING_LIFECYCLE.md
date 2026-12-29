# SQL 21: a governed life for each Sonar lesson, and three more kinds of feedback

**Status: approved. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a
local database (`npm run test:sonar-lessons`). Needs the learning registry (`sonar_learning_audit`) and
`sonar_research_feedback`. It adds two empty tables and three functions, and widens two lists of allowed words. No
row is changed or removed.

## Why

A recurring weakness was counted each time an administrator opened a page and then forgotten. A candidate is now a row
with an identity, so the same weakness adds to it. A release says whether a reviewed lesson may run: it can hold it for
testers, suspend it, or put an earlier version back without a deployment. A lesson itself stays a reviewed file
(`sonar-learning/`), so a row can never add one.

The steps are enforced here as well as in code. The server can read both tables and change neither: only the functions
write, each step has to be allowed from the state before it, every step a person makes names them and a reason, and
each one is written to the append-only audit in the same transaction.

Neither table can hold a question, an answer, a person, a council or a holding. An impact of `access` is refused: sign-in,
permissions, plans, licences and spending are never learned.

## Before

Expect `0` and `0`.

```sql
select (select count(*) from information_schema.tables where table_schema = 'public'
          and table_name in ('sonar_learning_candidates', 'sonar_learning_releases')) as tables,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
          and proname in ('sonar_learning_may_move', 'sonar_learning_observe', 'sonar_learning_move')) as functions;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.sonar_learning_candidates (
  id text primary key check (id ~ '^[a-z0-9-]{3,80}$'),
  domain text not null check (domain ~ '^[a-z_]{3,40}$'),
  weakness text not null check (weakness ~ '^[a-z_]{3,40}$'),
  impact text not null check (impact in ('personalization', 'presentation', 'interpretation', 'capability',
    'acquisition', 'synthesis', 'methodology', 'calculation')),
  certainty text not null check (certainty in ('confirmed', 'suspected')),
  proposed_change text not null check (length(proposed_change) between 10 and 400),
  observations jsonb not null check (jsonb_typeof(observations) = 'array' and pg_column_size(observations) < 8000),
  observation_count integer not null check (observation_count >= 0),
  readers integer not null default 0 check (readers >= 0),
  objectives text[] not null default '{}',
  capabilities text[] not null default '{}',
  versions jsonb not null default '{}'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  risks jsonb not null default '[]'::jsonb,
  evaluation jsonb not null,
  evaluation_result jsonb,
  scope jsonb not null default '{}'::jsonb,
  state text not null check (state in ('observed', 'candidate', 'draft', 'awaiting_evaluation', 'evaluation_incomplete',
    'evaluation_failed', 'awaiting_approval', 'approved', 'rejected', 'superseded', 'retired')),
  created_on date not null default current_date,
  last_seen_on date not null default current_date,
  reviewed_by uuid,
  reviewed_at timestamptz
);
create table if not exists public.sonar_learning_releases (
  lesson_id text not null check (lesson_id ~ '^[a-z0-9-]{3,120}$'),
  version integer not null check (version >= 1),
  state text not null check (state in ('staged', 'active', 'suspended', 'superseded', 'retired')),
  reason text not null,
  set_by uuid not null,
  set_at timestamptz not null default now(),
  primary key (lesson_id, version)
);
create unique index if not exists sonar_learning_releases_one_active
  on public.sonar_learning_releases (lesson_id) where state = 'active';
alter table public.sonar_learning_candidates enable row level security;
alter table public.sonar_learning_releases enable row level security;
revoke all on public.sonar_learning_candidates, public.sonar_learning_releases from public, anon, authenticated, service_role;
grant select on public.sonar_learning_candidates, public.sonar_learning_releases to service_role;

alter table public.sonar_learning_audit drop constraint if exists sonar_learning_audit_subject_type_check;
alter table public.sonar_learning_audit add constraint sonar_learning_audit_subject_type_check
  check (subject_type in ('event', 'lesson', 'snapshot', 'candidate', 'release'));
alter table public.sonar_research_feedback drop constraint if exists sonar_research_feedback_kind_check;
alter table public.sonar_research_feedback add constraint sonar_research_feedback_kind_check
  check (kind in ('helpful', 'incomplete', 'incorrect_finding', 'irrelevant_source', 'outdated_evidence',
    'missing_relationship', 'incorrect_calculation', 'insufficient_depth', 'misunderstood', 'too_detailed',
    'unhelpful_chart', 'other'));

create or replace function public.sonar_learning_may_move(p_kind text, p_from text, p_to text)
returns boolean language sql immutable set search_path = '' as $$
  select (p_kind, p_from, p_to) in (
    ('candidate', 'observed', 'candidate'), ('candidate', 'observed', 'rejected'),
    ('candidate', 'candidate', 'draft'), ('candidate', 'candidate', 'rejected'),
    ('candidate', 'draft', 'awaiting_evaluation'), ('candidate', 'draft', 'rejected'),
    ('candidate', 'awaiting_evaluation', 'evaluation_incomplete'), ('candidate', 'awaiting_evaluation', 'evaluation_failed'),
    ('candidate', 'awaiting_evaluation', 'awaiting_approval'), ('candidate', 'awaiting_evaluation', 'rejected'),
    ('candidate', 'evaluation_incomplete', 'awaiting_evaluation'), ('candidate', 'evaluation_incomplete', 'rejected'),
    ('candidate', 'evaluation_failed', 'draft'), ('candidate', 'evaluation_failed', 'rejected'),
    ('candidate', 'awaiting_approval', 'approved'), ('candidate', 'awaiting_approval', 'draft'),
    ('candidate', 'awaiting_approval', 'rejected'),
    ('candidate', 'approved', 'superseded'), ('candidate', 'approved', 'retired'),
    ('release', 'staged', 'active'), ('release', 'staged', 'suspended'), ('release', 'staged', 'retired'),
    ('release', 'active', 'staged'), ('release', 'active', 'suspended'), ('release', 'active', 'superseded'),
    ('release', 'active', 'retired'),
    ('release', 'suspended', 'staged'), ('release', 'suspended', 'active'), ('release', 'suspended', 'retired'),
    ('release', 'superseded', 'active'), ('release', 'superseded', 'retired'));
$$;

-- The daily review. It records what was counted, and can take a pattern no further than `candidate`.
create or replace function public.sonar_learning_observe(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
  v_was text;
  v_to text;
  n integer := 0;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 100 then
    raise exception 'not a list of at most 100' using errcode = '22023';
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    v_to := case when r->>'state' = 'candidate' then 'candidate' else 'observed' end;
    v_was := null;
    select c.state into v_was from public.sonar_learning_candidates c where c.id = r->>'id' for update;
    if v_was is null then
      insert into public.sonar_learning_candidates (id, domain, weakness, impact, certainty, proposed_change, observations,
        observation_count, readers, objectives, capabilities, versions, limitations, risks, evaluation, scope, state)
      values (r->>'id', r->>'domain', r->>'weakness', r->>'impact', r->>'certainty', r->>'proposed_change', r->'observations',
        (r->>'observation_count')::integer, coalesce((r->>'readers')::integer, 0),
        array(select jsonb_array_elements_text(coalesce(r->'objectives', '[]'))),
        array(select jsonb_array_elements_text(coalesce(r->'capabilities', '[]'))),
        coalesce(r->'versions', '{}'), coalesce(r->'limitations', '[]'), coalesce(r->'risks', '[]'), r->'evaluation',
        coalesce(r->'scope', '{}'), v_to);
      insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
      values ('candidate', r->>'id', 0, null, v_to, 'system:review', 'Counted by the daily review', current_date);
    elsif v_was in ('observed', 'candidate') then
      -- A pattern that has become common moves up. One that has become rare stays where it is, for a person to close.
      v_to := case when v_was = 'candidate' then v_was else v_to end;
      update public.sonar_learning_candidates c
         set observations = r->'observations', observation_count = (r->>'observation_count')::integer,
             readers = coalesce((r->>'readers')::integer, 0), certainty = r->>'certainty', state = v_to,
             last_seen_on = current_date
       where c.id = r->>'id';
      if v_to <> v_was then
        insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
        select 'candidate', r->>'id', coalesce(max(a.seq), -1) + 1, v_was, v_to, 'system:review',
               'Seen often enough to be a candidate', current_date
          from public.sonar_learning_audit a where a.subject_type = 'candidate' and a.subject_id = r->>'id';
      end if;
    else
      -- A person is working on it, or has closed it. That it is still seen is worth knowing; nothing else changes.
      update public.sonar_learning_candidates c set last_seen_on = current_date where c.id = r->>'id';
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- One step made by a person. `p_file`: for a release, the state and version the reviewed file gives the lesson now.
create or replace function public.sonar_learning_move(p_kind text, p_id text, p_version integer, p_to text, p_actor uuid,
  p_reason text, p_evaluation jsonb default null, p_file jsonb default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_was text;
  v_subject text;
  v_impact text;
  v_result jsonb;
  v_other integer;
begin
  if p_actor is null or length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'a step names its reviewer and a reason' using errcode = '22023';
  end if;
  if p_kind not in ('candidate', 'release') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sonar_learning:' || p_kind || ':' || p_id, 0));
  if p_kind = 'candidate' then
    v_subject := p_id;
    select c.state, c.impact, c.evaluation_result into v_was, v_impact, v_result
      from public.sonar_learning_candidates c where c.id = p_id for update;
    if v_was is null then
      raise exception 'no such candidate' using errcode = 'P0002';
    end if;
  else
    v_subject := p_id || '@' || p_version;
    select l.state into v_was from public.sonar_learning_releases l where l.lesson_id = p_id and l.version = p_version for update;
    v_was := coalesce(v_was, p_file->>'state');
  end if;
  if not coalesce(public.sonar_learning_may_move(p_kind, v_was, p_to), false) then
    raise exception 'not a step from % to %', v_was, p_to using errcode = '22023';
  end if;
  if p_kind = 'candidate' then
    if v_was = 'awaiting_evaluation' and p_to <> 'rejected' then
      if p_evaluation is null or p_evaluation->>'state' is distinct from p_to then
        raise exception 'the evaluation does not say this' using errcode = '22023';
      end if;
      v_result := p_evaluation;
    end if;
    if p_to = 'draft' then
      v_result := null;
    end if;
    if p_to = 'approved' and (v_result->>'state' is distinct from 'awaiting_approval'
        or jsonb_array_length(coalesce(v_result->'failed', '[]')) > 0
        or jsonb_array_length(coalesce(v_result->'serious', '[]')) > 0
        or (v_impact in ('methodology', 'calculation') and jsonb_array_length(coalesce(v_result->'notDone', '[]')) > 0)) then
      raise exception 'it has not passed its evaluation' using errcode = '22023';
    end if;
    update public.sonar_learning_candidates c
       set state = p_to, evaluation_result = v_result, reviewed_by = p_actor, reviewed_at = now()
     where c.id = p_id;
  else
    if p_to = 'active' then
      -- One version runs. The others, and the one in the file, step back.
      for v_other in
        select l.version from public.sonar_learning_releases l
         where l.lesson_id = p_id and l.version <> p_version and l.state = 'active'
        union
        select (p_file->>'current')::integer where (p_file->>'current')::integer <> p_version
          and not exists (select 1 from public.sonar_learning_releases l
                           where l.lesson_id = p_id and l.version = (p_file->>'current')::integer and l.state <> 'active')
      loop
        insert into public.sonar_learning_releases (lesson_id, version, state, reason, set_by)
        values (p_id, v_other, 'superseded', p_reason, p_actor)
        on conflict (lesson_id, version) do update set state = 'superseded', reason = excluded.reason,
          set_by = excluded.set_by, set_at = now();
        insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
        select 'release', p_id || '@' || v_other, coalesce(max(a.seq), -1) + 1, 'active', 'superseded', p_actor::text, p_reason, current_date
          from public.sonar_learning_audit a where a.subject_type = 'release' and a.subject_id = p_id || '@' || v_other;
      end loop;
    end if;
    insert into public.sonar_learning_releases (lesson_id, version, state, reason, set_by)
    values (p_id, p_version, p_to, p_reason, p_actor)
    on conflict (lesson_id, version) do update set state = excluded.state, reason = excluded.reason,
      set_by = excluded.set_by, set_at = now();
  end if;
  insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
  select p_kind, v_subject, coalesce(max(a.seq), -1) + 1, v_was, p_to, p_actor::text, left(btrim(p_reason), 500), current_date
    from public.sonar_learning_audit a where a.subject_type = p_kind and a.subject_id = v_subject;
  return p_to;
end;
$$;
revoke all on function public.sonar_learning_may_move(text, text, text), public.sonar_learning_observe(jsonb),
  public.sonar_learning_move(text, text, integer, text, uuid, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.sonar_learning_observe(jsonb),
  public.sonar_learning_move(text, text, integer, text, uuid, text, jsonb, jsonb) to service_role;
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'sonar_learning_candidates', 'server'),
      ('table', 'sonar_learning_releases', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `2`, `t`, `f`, `f`, `t`.

```sql
select (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity
          and relname in ('sonar_learning_candidates', 'sonar_learning_releases')) as tables,
       has_function_privilege('service_role', 'public.sonar_learning_move(text, text, integer, text, uuid, text, jsonb, jsonb)', 'execute') as server_may_ask,
       has_table_privilege('service_role', 'public.sonar_learning_candidates', 'update')
         or has_table_privilege('service_role', 'public.sonar_learning_releases', 'insert') as server_may_write,
       has_function_privilege('authenticated', 'public.sonar_learning_move(text, text, integer, text, uuid, text, jsonb, jsonb)', 'execute')
         or has_table_privilege('authenticated', 'public.sonar_learning_candidates', 'select') as people,
       (select pg_get_constraintdef(oid) like '%misunderstood%' from pg_constraint
         where conname = 'sonar_research_feedback_kind_check') as feedback;
```

## If something breaks

Set `SONAR_LEARNING=off`. Every lesson then stops at once and Sonar works without its learning layer. The tables can stay: an
empty release table leaves every reviewed lesson as its file has it.
