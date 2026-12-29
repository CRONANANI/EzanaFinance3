# SQL 22: reviewed feedback, authored candidates, an end date for a trial, and comparison records

**Status: approved. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a
local database (`npm run test:sonar-calibration`). Needs SQL 9, SQL 11 and SQL 21. It adds columns, one empty table and
four functions, and replaces one function. No row is changed or removed, and nothing is switched on.

## Why

- **Feedback** could only be accepted or rejected, with no reason. A reviewer now says which of eight kinds it is. The
  step is audited. Only a confirmed weakness counts as accepted, and none becomes a lesson by itself.
- **A weakness a person found** had no way in except by being seen often in production. It can now be proposed, under its
  own origin and with no counts, and it goes through the same evaluation and approval.
- **A trial of reading questions with a model** (off, SQL 9) needed a limit on calls and cost, and nothing ended it. It
  now also needs an end and a limit for one person, and that limit holds for testers, who are its only readers.
- **A comparison** of three readings of one question is kept as ids, for 30 days, with no question and no reader.

## Before

Expect `0`, `0` and `t`.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public'
          and (table_name, column_name) in (('sonar_research_feedback', 'review_class'),
            ('sonar_learning_candidates', 'origin'), ('sonar_model_controls', 'ends_at'))) as columns,
       (select count(*) from information_schema.tables where table_schema = 'public'
          and table_name = 'sonar_intent_comparisons') as tables,
       to_regprocedure('public.sonar_model_refusal(date, text, integer, uuid, uuid, bigint, boolean, uuid)') is not null as sql_11;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- 1. Feedback that a person has read.
alter table public.sonar_research_feedback
  add column if not exists review_class text not null default 'unreviewed'
    check (review_class in ('unreviewed', 'confirmed_weakness', 'suspected_weakness', 'source_limitation',
      'personal_preference', 'duplicate', 'unsubstantiated', 'resolved')),
  add column if not exists review_reason text check (length(review_reason) <= 500);
alter table public.sonar_learning_audit drop constraint if exists sonar_learning_audit_subject_type_check;
alter table public.sonar_learning_audit add constraint sonar_learning_audit_subject_type_check
  check (subject_type in ('event', 'lesson', 'snapshot', 'candidate', 'release', 'feedback'));

create or replace function public.sonar_feedback_review(p_id uuid, p_class text, p_actor uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_was text;
begin
  if p_actor is null or length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'a step names its reviewer and a reason' using errcode = '22023';
  end if;
  if p_class is null or p_class not in ('confirmed_weakness', 'suspected_weakness', 'source_limitation',
      'personal_preference', 'duplicate', 'unsubstantiated', 'resolved') then
    raise exception 'unknown class' using errcode = '22023';
  end if;
  select f.review_class into v_was from public.sonar_research_feedback f where f.id = p_id for update;
  if v_was is null then
    raise exception 'no such feedback' using errcode = 'P0002';
  end if;
  if v_was = p_class then
    raise exception 'it already is' using errcode = '22023';
  end if;
  -- What the weekly source weights read stays the two words it knows: only a confirmed weakness is accepted.
  update public.sonar_research_feedback f
     set review_class = p_class, review_reason = left(btrim(p_reason), 500), reviewed_by = p_actor, reviewed_at = now(),
         status = case when p_class = 'confirmed_weakness' then 'accepted'
                       when p_class = 'suspected_weakness' then 'pending_review'
                       when p_class = 'resolved' then f.status else 'rejected' end
   where f.id = p_id;
  insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
  select 'feedback', p_id::text, coalesce(max(a.seq), -1) + 1, v_was, p_class, p_actor::text, left(btrim(p_reason), 500), current_date
    from public.sonar_learning_audit a where a.subject_type = 'feedback' and a.subject_id = p_id::text;
  return p_class;
end;
$$;

-- 2. A candidate a person wrote. It has no counts, and cannot be given any.
alter table public.sonar_learning_candidates
  add column if not exists origin text not null default 'counted' check (origin in ('counted', 'authored')),
  add column if not exists basis text check (basis in ('independent_finding', 'methodology_review', 'regression',
    'semantic_evaluation', 'architecture_limit', 'calculation_error')),
  add column if not exists reference text check (length(reference) between 3 and 200),
  add column if not exists authored_by uuid;
alter table public.sonar_learning_candidates drop constraint if exists sonar_learning_candidates_origin_shape;
alter table public.sonar_learning_candidates add constraint sonar_learning_candidates_origin_shape check (
  (origin = 'authored') = (id like 'authored-%')
  and (origin = 'counted' or (observation_count = 0 and readers = 0 and observations = '[]'::jsonb
    and basis is not null and reference is not null and authored_by is not null)));

create or replace function public.sonar_learning_author(p_row jsonb, p_actor uuid, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_id text := p_row->>'id';
begin
  if p_actor is null or length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'a step names its reviewer and a reason' using errcode = '22023';
  end if;
  if v_id is null or v_id not like 'authored-%' then
    raise exception 'not an authored candidate' using errcode = '22023';
  end if;
  insert into public.sonar_learning_candidates (id, domain, weakness, impact, certainty, proposed_change, observations,
    observation_count, readers, objectives, capabilities, versions, limitations, risks, evaluation, scope, state,
    origin, basis, reference, authored_by)
  values (v_id, p_row->>'domain', p_row->>'weakness', p_row->>'impact', p_row->>'certainty', p_row->>'proposed_change', '[]',
    0, 0, array(select jsonb_array_elements_text(coalesce(p_row->'objectives', '[]'))),
    array(select jsonb_array_elements_text(coalesce(p_row->'capabilities', '[]'))),
    coalesce(p_row->'versions', '{}'), coalesce(p_row->'limitations', '[]'), coalesce(p_row->'risks', '[]'),
    p_row->'evaluation', coalesce(p_row->'scope', '{}'), 'candidate', 'authored', p_row->>'basis', p_row->>'reference', p_actor);
  insert into public.sonar_learning_audit (subject_type, subject_id, seq, from_state, to_state, actor, reason, at_date)
  values ('candidate', v_id, 0, null, 'candidate', p_actor::text, left(btrim(p_reason), 500), current_date);
  return v_id;
end;
$$;

-- 3. A trial that ends. Without an end, or a limit for one person, reading a question with a model stays refused.
alter table public.sonar_model_controls add column if not exists ends_at timestamptz;
grant update (ends_at) on public.sonar_model_controls to service_role;
create or replace function public.sonar_model_refusal(p_day date, p_purpose text, p_attempt integer, p_user uuid,
  p_org uuid, p_cost_micros bigint, p_exempt boolean, p_self uuid)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare
  c public.sonar_model_controls;
  v_all bigint; v_user bigint; v_org bigint; v_cost bigint; v_unpriced bigint;
begin
  -- A limit that is not there is not the same as no limit.
  if (select count(*) from public.sonar_model_controls m where m.purpose in ('all', p_purpose)) < 2 then
    return 'unknown_purpose';
  end if;
  if exists (select 1 from public.sonar_model_controls m
             where m.purpose in ('all', p_purpose) and not m.enabled) then return 'disabled'; end if;
  -- Reading intent with a model needs its limits set, not only its switch.
  if p_purpose = 'intent' and exists (
    select 1 from public.sonar_model_controls m
    where (m.purpose in ('all', 'intent') and m.daily_cost_micros is null)
       or (m.purpose = 'intent' and (m.daily_requests is null or m.user_daily is null or m.ends_at is null)))
    then return 'no_budget'; end if;
  if exists (select 1 from public.sonar_model_controls m
             where m.purpose in ('all', p_purpose) and m.ends_at <= clock_timestamp()) then return 'ended'; end if;
  -- A trial is limited by person, so it has to know the person.
  if p_purpose = 'intent' and p_user is null then return 'user'; end if;
  if exists (select 1 from public.sonar_model_controls m
             where m.purpose in ('all', p_purpose) and p_attempt > m.max_attempts) then return 'attempts'; end if;
  for c in select * from public.sonar_model_controls m
           where m.purpose in ('all', p_purpose) order by (m.purpose = 'all') desc loop
    -- Everything sent counts, whatever came of it. Only what was never sent does not.
    select count(*),
           count(*) filter (where a.user_id = p_user),
           count(*) filter (where a.org_id = p_org),
           coalesce(sum(coalesce(a.confirmed_micros, a.reserved_micros)), 0),
           count(*) filter (where a.confirmed_micros is null and a.reserved_micros is null)
      into v_all, v_user, v_org, v_cost, v_unpriced
      from public.sonar_model_attempts a
      where a.day = p_day and a.status not in ('cancelled', 'expired') and a.id is distinct from p_self
        and (c.purpose = 'all' or a.purpose = c.purpose);
    if c.daily_requests is not null and v_all >= c.daily_requests then return 'global'; end if;
    if c.daily_cost_micros is not null then
      -- No price, no estimate: what is not known is not guessed.
      if p_cost_micros is null then return 'unpriced'; end if;
      if v_unpriced > 0 then return 'unpriced_usage'; end if;
      if v_cost + p_cost_micros > c.daily_cost_micros then return 'cost'; end if;
    end if;
    -- Open now, whatever day it was reserved on.
    if c.max_in_flight is not null and (select count(*) from public.sonar_model_leases l
         where (c.purpose = 'all' or l.purpose = c.purpose) and l.attempt_id is distinct from p_self
           and l.expires_at > clock_timestamp()) >= c.max_in_flight then return 'busy'; end if;
    -- Testers pass the personal limits only, and not in a trial of reading questions: there they are the readers.
    -- Nobody passes the ones above.
    if not coalesce(p_exempt, false) or p_purpose = 'intent' then
      if p_user is not null and c.user_daily is not null and v_user >= c.user_daily then return 'user'; end if;
      if p_org is not null and c.org_daily is not null and v_org >= c.org_daily then return 'org'; end if;
    end if;
  end loop;
  return null;
end $$;

-- 4. Three readings of one question, as ids. `case_id` names a written question whose answer was known beforehand;
--    without one, nobody can say which reading was right, and the record says so.
create table if not exists public.sonar_intent_comparisons (
  id uuid primary key default gen_random_uuid(),
  day date not null default current_date,
  case_id text check (case_id ~ '^[a-z0-9:-]{3,40}$'),
  judged text not null default 'not_judged' check (judged in ('not_judged', 'better', 'same', 'worse')),
  record jsonb not null check (jsonb_typeof(record) = 'object' and pg_column_size(record) < 4000),
  check (judged = 'not_judged' or case_id is not null)
);
create index if not exists sonar_intent_comparisons_day_idx on public.sonar_intent_comparisons (day);
alter table public.sonar_intent_comparisons enable row level security;
revoke all on public.sonar_intent_comparisons from public, anon, authenticated, service_role;
grant select on public.sonar_intent_comparisons to service_role;

create or replace function public.sonar_intent_compare(p_record jsonb, p_case text, p_judged text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.sonar_intent_comparisons c where c.day < current_date - 30;
  insert into public.sonar_intent_comparisons (case_id, judged, record) values (p_case, coalesce(p_judged, 'not_judged'), p_record);
end;
$$;

revoke all on function public.sonar_feedback_review(uuid, text, uuid, text),
  public.sonar_learning_author(jsonb, uuid, text), public.sonar_intent_compare(jsonb, text, text),
  public.sonar_model_refusal(date, text, integer, uuid, uuid, bigint, boolean, uuid) from public, anon, authenticated, service_role;
grant execute on function public.sonar_feedback_review(uuid, text, uuid, text),
  public.sonar_learning_author(jsonb, uuid, text), public.sonar_intent_compare(jsonb, text, text) to service_role;
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'sonar_intent_comparisons', 'server')
    on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect `3`, `t`, `t`, `f`, `f`, `f`, `0`.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public'
          and (table_name, column_name) in (('sonar_research_feedback', 'review_class'),
            ('sonar_learning_candidates', 'origin'), ('sonar_model_controls', 'ends_at'))) as columns,
       (select relrowsecurity from pg_class where oid = 'public.sonar_intent_comparisons'::regclass) as closed,
       has_function_privilege('service_role', 'public.sonar_learning_author(jsonb, uuid, text)', 'execute') as server_may_ask,
       has_table_privilege('service_role', 'public.sonar_intent_comparisons', 'insert') as server_may_write,
       has_function_privilege('authenticated', 'public.sonar_feedback_review(uuid, text, uuid, text)', 'execute')
         or has_table_privilege('authenticated', 'public.sonar_intent_comparisons', 'select') as people,
       has_function_privilege('service_role', 'public.sonar_model_refusal(date, text, integer, uuid, uuid, bigint, boolean, uuid)', 'execute') as refusal_open,
       (select count(*) from public.sonar_model_controls where purpose = 'intent' and enabled) as intent_on;
```

## If something breaks

Run the `sonar_model_refusal` function from `11_SONAR_MODEL_USAGE_FORWARD.md` again. That is the version before this one,
and reading questions with a model stays off either way. The columns and the table can stay: nothing reads them without
the app.
