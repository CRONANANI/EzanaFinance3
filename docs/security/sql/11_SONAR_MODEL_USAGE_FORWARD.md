# SQL 11: closing the gaps in the count of model requests

**Status: run on production by the owner on December 29, 2026, about 03:10 UTC.** Its functions and column were checked after. Needs SQL 9. Tested on a local database, after SQL 9 exactly as it
was installed (`npm run test:sonar-model-usage`). It changes functions and adds columns. No row is removed. Submissions
from before it get a state, from what is stored about them (see "Earlier submissions").

## Why

SQL 9 decides when a request is **reserved**. Four things could still go wrong between that moment and the sending:

| Gap                                                               | Now                                                                          |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| The place was held too long and had already run out               | It is not sent. The app takes a new place, once                              |
| It was reserved before midnight and sent after                    | The same: the new day counts it                                              |
| A limit was lowered, or a purpose switched off, in between        | The limits are read again at the moment of sending                           |
| A money limit is set on a day that has requests of no known price | Refused as `unpriced_usage` until that day ends. No cost is assumed for them |
| The limits themselves were removed, or intent lost its budget     | Read again at sending: a missing limit row or a missing budget refuses       |
| The copy of the app that asks was replaced by a newer one         | `superseded`: it sends nothing more                                          |

A price that is not known is never guessed. Under a money limit such a request is refused, and earlier spending
that is not known stays unknown in the record.

Three more:

- **A refused request is not free by default.** "Failed" cost zero. Now the app has to say that it cost nothing, which it
  does only for refusals a provider does not bill. Otherwise the reserved cost keeps counting.
- **A submission that was cut off can be sent again.** One key ran once, for ever, even when the copy of the app that
  took it stopped half way. A run now has a lease and an end. When it ends badly or its lease runs out, the same person can
  send it again, three times at most, and it stays the same run. A finished one is never repeated.
- **Only the newest execution may finish a run.** Each time a run is taken its number (`tries`) goes up. Ending the run,
  storing its result and sending a request each need the current number. A copy that comes back late changes nothing.

## Earlier submissions

SQL 9 kept no state. Each earlier submission gets one, from its stored result:

| What is stored                    | State     | Can be sent again                                                              |
| --------------------------------- | --------- | ------------------------------------------------------------------------------ |
| A complete or partial result      | `done`    | No                                                                             |
| A failed result                   | `failed`  | Yes                                                                            |
| Nothing, less than 15 minutes old | `running` | When those 15 minutes are over                                                 |
| Nothing, older                    | `legacy`  | No. It may have been answered without being stored, so it is not called failed |

No limit is set here. `intent` stays off.

## Before

Expect `4` and `0`.

```sql
select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'sonar\_model\_%') as sql_9,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
         and p.proname in ('open_sonar_model_attempt', 'take_sonar_run', 'end_sonar_run', 'holds_sonar_run', 'sweep_sonar_model_usage')) as sql_11;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- A run, its execution number and its end. Earlier rows get their state from what is stored about them, once.
do $$ begin
  if not exists (select 1 from information_schema.columns c where c.table_schema = 'public'
       and c.table_name = 'sonar_model_runs' and c.column_name = 'state') then
    alter table public.sonar_model_runs
      add column state text not null default 'running' check (state in ('running', 'done', 'failed', 'legacy')),
      add column tries smallint not null default 1 check (tries between 1 and 10),
      add column lease_until timestamptz,
      add column ended_at timestamptz;
    update public.sonar_model_runs m set
      state = case when r.status in ('complete', 'partial') then 'done'
                   when r.status = 'failed' then 'failed'
                   when m.created_at > now() - interval '15 minutes' then 'running' else 'legacy' end,
      lease_until = case when r.id is null and m.created_at > now() - interval '15 minutes'
                         then m.created_at + interval '15 minutes' end
      from public.sonar_model_runs x left join public.sonar_research_runs r on r.id = x.run_id
      where x.request_key = m.request_key;
  end if;
end $$;

-- A stored result says which execution made it. An older execution than the current one cannot store or replace one.
alter table public.sonar_research_runs add column if not exists execution smallint;
create or replace function public.sonar_run_execution()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_now smallint;
begin
  if new.execution is null then return new; end if;
  if tg_op = 'UPDATE' and new.execution is not distinct from old.execution then return new; end if;
  -- Waits for a copy that is taking the run at this moment.
  select m.tries into v_now from public.sonar_model_runs m where m.run_id = new.id for share;
  if v_now is not null and v_now <> new.execution then
    raise exception 'superseded: a newer execution holds this run' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists sonar_run_execution on public.sonar_research_runs;
create trigger sonar_run_execution before insert or update on public.sonar_research_runs
  for each row execute function public.sonar_run_execution();

-- Leases that ran out. Called before every reservation, and by the nightly clean-up.
create or replace function public.sweep_sonar_model_usage()
returns integer language plpgsql security definer set search_path = ''
as $$
declare n integer;
begin
  update public.sonar_model_attempts a set
    status = case when a.status = 'reserved' then 'expired' else 'unknown' end,
    finished_at = clock_timestamp()
  from public.sonar_model_leases l
  where l.attempt_id = a.id and l.expires_at <= clock_timestamp() and a.status in ('reserved', 'dispatched');
  get diagnostics n = row_count;
  delete from public.sonar_model_leases l where l.expires_at <= clock_timestamp();
  return n;
end $$;

-- Whether what was sent on one day, with this much more, is inside the limits. Null: it is. The caller
-- holds the lock. p_self is an attempt already on the list, so it is not counted twice. Asked when a place is
-- taken and again when the request goes out, so nothing that was removed in between lets one through.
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
       or (m.purpose = 'intent' and m.daily_requests is null)) then return 'no_budget'; end if;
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
    -- Testers pass the personal limits only. Nobody passes the ones above.
    if not coalesce(p_exempt, false) then
      if p_user is not null and c.user_daily is not null and v_user >= c.user_daily then return 'user'; end if;
      if p_org is not null and c.org_daily is not null and v_org >= c.org_daily then return 'org'; end if;
    end if;
  end loop;
  return null;
end $$;

create or replace function public.reserve_sonar_model_attempt(
  p_operation text, p_attempt integer, p_purpose text, p_user uuid, p_org uuid, p_run uuid,
  p_provider text, p_model text, p_cost_micros bigint, p_lease_seconds integer default 120,
  p_exempt boolean default false)
returns table (id uuid, reason text) language plpgsql security definer set search_path = ''
as $$
declare
  v_day date; v_last integer; v_done boolean; v_open boolean; v_no text; v_id uuid;
begin
  if p_operation is null or p_operation !~ '^[0-9a-f]{64}$' or p_attempt is null or p_attempt < 1
     or p_cost_micros < 0 then
    return query select null::uuid, 'bad_request'; return;
  end if;
  -- One at a time, so that the counts are still true when the row is written. The day is read after the wait.
  perform pg_advisory_xact_lock(hashtext('public.sonar_model_attempts'));
  v_day := (clock_timestamp() at time zone 'utc')::date;
  perform public.sweep_sonar_model_usage();

  select max(a.attempt), bool_or(a.status = 'completed'), bool_or(a.status in ('reserved', 'dispatched'))
    into v_last, v_done, v_open
    from public.sonar_model_attempts a where a.operation_key = p_operation;
  if v_done then return query select null::uuid, 'already_done'; return; end if;
  if v_open then return query select null::uuid, 'in_progress'; return; end if;
  -- A retry is the next one in line. The same one again is the same request sent twice.
  if p_attempt <> coalesce(v_last, 0) + 1 then
    return query select null::uuid, 'duplicate'; return;
  end if;
  v_no := public.sonar_model_refusal(v_day, p_purpose, p_attempt, p_user, p_org, p_cost_micros, p_exempt, null);
  if v_no is not null then return query select null::uuid, v_no; return; end if;

  insert into public.sonar_model_attempts
    (operation_key, attempt, day, purpose, user_id, org_id, run_id, provider, model, reserved_micros)
  values (p_operation, p_attempt, v_day, p_purpose, p_user, p_org, p_run, left(p_provider, 40),
    left(p_model, 80), p_cost_micros)
  returning sonar_model_attempts.id into v_id;
  insert into public.sonar_model_leases (attempt_id, purpose, expires_at)
  values (v_id, p_purpose,
    clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 120), 10), 900)));
  return query select v_id, null::text;
end $$;

-- 'sent' is the only answer that lets a request go out. 'expired': the place ran out or belongs to yesterday,
-- so take a new one. 'superseded': a newer execution has the run, or its time is over. Anything else is the
-- reason it may not be sent at all. p_try is the execution that asks; a request outside a submission has none.
create or replace function public.open_sonar_model_attempt(
  p_id uuid, p_exempt boolean default false, p_try integer default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare a public.sonar_model_attempts; v_no text;
begin
  perform pg_advisory_xact_lock(hashtext('public.sonar_model_attempts'));
  select * into a from public.sonar_model_attempts x where x.id = p_id for update;
  if a.id is null or a.status <> 'reserved' then
    return case when a.status = 'expired' then 'expired' else 'not_reserved' end;
  end if;
  if a.day <> (clock_timestamp() at time zone 'utc')::date or not exists (
       select 1 from public.sonar_model_leases l where l.attempt_id = p_id and l.expires_at > clock_timestamp()) then
    update public.sonar_model_attempts x set status = 'expired', finished_at = clock_timestamp() where x.id = p_id;
    delete from public.sonar_model_leases l where l.attempt_id = p_id;
    return 'expired';
  end if;
  if p_try is not null and a.run_id is not null and exists (
       select 1 from public.sonar_model_runs m where m.run_id = a.run_id
         and (m.state <> 'running' or m.tries <> p_try or m.lease_until <= clock_timestamp())) then
    v_no := 'superseded';
  else
    v_no := public.sonar_model_refusal(a.day, a.purpose, a.attempt, a.user_id, a.org_id, a.reserved_micros,
      p_exempt, a.id);
  end if;
  if v_no is not null then
    update public.sonar_model_attempts x set status = 'cancelled', finished_at = clock_timestamp() where x.id = p_id;
    delete from public.sonar_model_leases l where l.attempt_id = p_id;
    return v_no;
  end if;
  update public.sonar_model_attempts x set status = 'dispatched', dispatched_at = clock_timestamp() where x.id = p_id;
  -- The provider's time starts now, not when the place was taken, so the place is never given away under it.
  update public.sonar_model_leases l set expires_at = clock_timestamp() + greatest(l.expires_at - a.created_at, interval '10 seconds')
    where l.attempt_id = p_id;
  return 'sent';
end $$;

-- The version of the app before this one asks here, and gets the same checks. It cannot say who is a tester,
-- so the personal limits, which were checked when the place was taken, are not asked again.
create or replace function public.dispatch_sonar_model_attempt(p_id uuid)
returns boolean language sql security definer set search_path = ''
as $$ select public.open_sonar_model_attempt(p_id, true) = 'sent' $$;

-- A cost that is not given keeps what was reserved, for a failed request too.
create or replace function public.finish_sonar_model_attempt(
  p_id uuid, p_status text, p_served text, p_input integer, p_output integer, p_cache_read integer,
  p_cache_write integer, p_searches integer, p_cost_micros bigint)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_status is null or p_status not in ('completed', 'failed', 'unknown') then
    raise exception 'Unknown outcome' using errcode = '22023';
  end if;
  update public.sonar_model_attempts a set
    status = p_status, finished_at = clock_timestamp(), served_model = left(p_served, 80),
    input_tokens = p_input, output_tokens = p_output, cache_read_tokens = p_cache_read,
    cache_write_tokens = p_cache_write, web_searches = p_searches,
    confirmed_micros = case when p_status = 'unknown' then null else p_cost_micros end
  where a.id = p_id and (a.status = 'dispatched' or (a.status = 'unknown' and p_status <> 'unknown'));
  if not found then return false; end if;
  if p_status <> 'unknown' then
    delete from public.sonar_model_leases l where l.attempt_id = p_id;
  end if;
  return true;
end $$;

-- One submission. taken: this copy of the app runs it. try: 2 and 3 are a run that was cut off, sent again.
create or replace function public.take_sonar_run(p_key text, p_run uuid, p_user uuid, p_lease_seconds integer default 330)
returns table (taken boolean, run_id uuid, try smallint, state text) language plpgsql security definer set search_path = ''
as $$
declare r public.sonar_model_runs; v_until timestamptz;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_run is null then
    raise exception 'A submission needs its key and its run' using errcode = '22023';
  end if;
  v_until := clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 330), 30), 900));
  insert into public.sonar_model_runs (request_key, run_id, user_id, lease_until)
    values (p_key, p_run, p_user, v_until) on conflict (request_key) do nothing;
  if found then return query select true, p_run, 1::smallint, 'running'::text; return; end if;
  -- The key already holds the person. Checked again, so a run is never named to anyone else.
  select * into r from public.sonar_model_runs x
    where x.request_key = p_key and x.user_id is not distinct from p_user for update;
  if r.run_id is null then return query select false, null::uuid, null::smallint, null::text; return; end if;
  -- The answer was stored and the copy that stored it stopped before it said so. It is finished, not cut off.
  if r.state <> 'done' and exists (select 1 from public.sonar_research_runs q
       where q.id = r.run_id and q.status in ('complete', 'partial')) then
    update public.sonar_model_runs x set state = 'done', ended_at = coalesce(x.ended_at, clock_timestamp()), lease_until = null
      where x.request_key = p_key;
    return query select false, r.run_id, r.tries, 'done'::text; return;
  end if;
  if r.tries < 3 and (r.state = 'failed' or (r.state = 'running'
       and coalesce(r.lease_until, r.created_at + interval '15 minutes') <= clock_timestamp())) then
    update public.sonar_model_runs x set state = 'running', tries = x.tries + 1, lease_until = v_until, ended_at = null
      where x.request_key = p_key;
    return query select true, r.run_id, (r.tries + 1)::smallint, 'running'::text; return;
  end if;
  return query select false, r.run_id, r.tries, r.state;
end $$;

-- Whether this execution still has the run. Asked before anything that lasts or costs: a charge, shared memory.
create or replace function public.holds_sonar_run(p_run uuid, p_try integer)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.sonar_model_runs m
    where m.run_id = p_run and m.state = 'running' and m.tries = p_try);
$$;

-- Only the execution that has the run ends it.
create or replace function public.end_sonar_run(p_run uuid, p_state text, p_try integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_state is null or p_state not in ('done', 'failed') then
    raise exception 'Unknown end' using errcode = '22023';
  end if;
  update public.sonar_model_runs x set state = p_state, ended_at = clock_timestamp(), lease_until = null
    where x.run_id = p_run and x.state = 'running' and x.tries = p_try;
  return found;
end $$;

revoke all on function public.sweep_sonar_model_usage(),
  public.sonar_model_refusal(date, text, integer, uuid, uuid, bigint, boolean, uuid),
  public.open_sonar_model_attempt(uuid, boolean, integer), public.take_sonar_run(text, uuid, uuid, integer),
  public.end_sonar_run(uuid, text, integer), public.holds_sonar_run(uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.sonar_run_execution() from public, anon, authenticated, service_role;
grant execute on function public.sweep_sonar_model_usage(), public.open_sonar_model_attempt(uuid, boolean, integer),
  public.take_sonar_run(text, uuid, uuid, integer), public.end_sonar_run(uuid, text, integer), public.holds_sonar_run(uuid, integer) to service_role;
commit;
```

## Check

Expect `t`, `t`, `f`, `f`, `f`, `0`, `0` and `O`. The seventh number is finished research that could be run again.

```sql
select has_function_privilege('service_role', 'public.open_sonar_model_attempt(uuid, boolean, integer)', 'execute') as server_can_send,
       has_function_privilege('service_role', 'public.take_sonar_run(text, uuid, uuid, integer)', 'execute') as server_can_take,
       has_function_privilege('authenticated', 'public.open_sonar_model_attempt(uuid, boolean, integer)', 'execute') as people_can_send,
       has_function_privilege('service_role', 'public.sonar_model_refusal(date, text, integer, uuid, uuid, bigint, boolean, uuid)', 'execute') as refusal_open,
       (select enabled from public.sonar_model_controls where purpose = 'intent') as intent_on,
       (select count(*) from public.sonar_model_controls where daily_cost_micros is not null) as money_set,
       (select count(*) from public.sonar_model_runs m join public.sonar_research_runs r on r.id = m.run_id
         where r.status in ('complete', 'partial') and m.state <> 'done') as finished_not_marked,
       (select tgenabled from pg_trigger where tgname = 'sonar_run_execution') as fence;
```

## If something breaks

Stop requests, and leave the functions where they are. Without them the app sends nothing.

```sql
update public.sonar_model_controls set enabled = false where purpose = 'all';
```
