# SQL 9: one count of Sonar's model calls

**Status: written December 28, 2026. Not run.** Tested on a local database
(`npm run test:sonar-model-usage`). Needs nothing from the other files.

## Why

- Vercel runs many copies of the app. A limit kept in one copy's memory is a limit for that copy only.
- Nothing counts model calls, tokens or cost in one place. `sonar_queries` counts questions.
- There is no switch that stops model calls for everyone at once without a release.

## What it adds

| Object                     | Purpose                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `sonar_model_calls`        | One row for each model call: purpose, person, council, tokens, attempts, cost. No question, prompt or answer |
| `sonar_model_controls`     | One row for each purpose: on or off, and its daily limits                                                    |
| `reserve_sonar_model_call` | Counts and reserves in one step, so two copies cannot both take the last place                               |
| `finish_sonar_model_call`  | Records what the call used                                                                                   |
| `sonar_model_usage`        | Totals for one UTC day                                                                                       |

**Reading intent with a model stays off.** Its row starts as `enabled = false`, and the setting
`SONAR_MODEL_INTENT` in Vercel must be on as well.

Until this runs, answers are written as today, under the limits on questions. Reading intent with a
model is refused without it.

## Before

Expect `0`. If it is not, stop: something with these names exists already.

```sql
select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('sonar_model_calls', 'sonar_model_controls');
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.sonar_model_controls (
  purpose text primary key check (purpose in ('all', 'intent', 'research', 'review', 'other')),
  enabled boolean not null default true,
  daily_requests integer check (daily_requests >= 0),
  user_daily integer check (user_daily >= 0),
  org_daily integer check (org_daily >= 0),
  daily_cost_micros bigint check (daily_cost_micros >= 0),
  max_in_flight integer check (max_in_flight >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
-- An empty limit means no limit. Costs are in millionths of a US dollar: 50000000 is 50 dollars.
insert into public.sonar_model_controls
  (purpose, enabled, daily_requests, user_daily, org_daily, daily_cost_micros, max_in_flight) values
  ('all',      true,  5000, 400,  2000, null, 60),
  ('intent',   false, 500,  40,   200,  1000000, 10),
  ('research', true,  null, null, null, null, null),
  ('review',   true,  null, null, null, null, null),
  ('other',    true,  null, null, null, null, null);

create table public.sonar_model_calls (
  id uuid primary key default gen_random_uuid(),
  day date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  purpose text not null check (purpose in ('intent', 'research', 'review', 'other')),
  status text not null default 'reserved' check (status in ('reserved', 'done', 'failed')),
  user_id uuid references auth.users(id) on delete set null,
  org_id uuid,
  run_id uuid,
  request_key text,
  provider text,
  model text,
  served_model text,
  attempts integer not null default 1,
  input_tokens integer,
  output_tokens integer,
  cache_read_tokens integer,
  cache_write_tokens integer,
  estimated_cost_micros bigint not null default 0,
  cost_micros bigint
);
create index sonar_model_calls_day_idx on public.sonar_model_calls (day, purpose);
create index sonar_model_calls_user_idx on public.sonar_model_calls (user_id, day);
create index sonar_model_calls_open_idx on public.sonar_model_calls (created_at) where status = 'reserved';

-- Only the server reads these, and only the functions below write them.
alter table public.sonar_model_calls enable row level security;
alter table public.sonar_model_controls enable row level security;
revoke all on public.sonar_model_calls, public.sonar_model_controls from public, anon, authenticated, service_role;
grant select on public.sonar_model_calls, public.sonar_model_controls to service_role;
grant update (enabled, daily_requests, user_daily, org_daily, daily_cost_micros, max_in_flight, updated_at, updated_by)
  on public.sonar_model_controls to service_role;

create function public.reserve_sonar_model_call(
  p_purpose text, p_user uuid, p_org uuid, p_run uuid, p_key text, p_model text,
  p_estimate_micros bigint, p_exempt boolean default false)
returns table (id uuid, reason text) language plpgsql security definer set search_path = ''
as $$
declare
  c public.sonar_model_controls;
  v_day date := (now() at time zone 'utc')::date;
  v_all bigint; v_user bigint; v_org bigint; v_cost bigint; v_open bigint;
  v_id uuid;
begin
  -- One at a time, so that the count below is still true when the row is written.
  perform pg_advisory_xact_lock(hashtext('public.sonar_model_calls'));

  if (select count(*) from public.sonar_model_controls m where m.purpose in ('all', p_purpose)) < 2 then
    return query select null::uuid, 'unknown_purpose'; return;
  end if;
  if p_key is not null and exists (
    select 1 from public.sonar_model_calls k
    where k.request_key = p_key and k.status = 'reserved' and k.created_at > now() - interval '2 minutes') then
    return query select null::uuid, 'duplicate'; return;
  end if;

  for c in select * from public.sonar_model_controls m
           where m.purpose in ('all', p_purpose) order by (m.purpose = 'all') desc loop
    if not c.enabled then
      return query select null::uuid, 'disabled'; return;
    end if;
    -- A call counts from the moment it is reserved. One that failed still counts: it was sent.
    select count(*),
           count(*) filter (where k.user_id = p_user),
           count(*) filter (where k.org_id = p_org),
           coalesce(sum(coalesce(k.cost_micros, k.estimated_cost_micros)), 0),
           count(*) filter (where k.status = 'reserved' and k.created_at > now() - interval '5 minutes')
      into v_all, v_user, v_org, v_cost, v_open
      from public.sonar_model_calls k
      where k.day = v_day and (c.purpose = 'all' or k.purpose = c.purpose);
    if c.daily_requests is not null and v_all >= c.daily_requests then
      return query select null::uuid, 'global'; return;
    end if;
    if c.daily_cost_micros is not null and v_cost + greatest(p_estimate_micros, 0) > c.daily_cost_micros then
      return query select null::uuid, 'cost'; return;
    end if;
    if c.max_in_flight is not null and v_open >= c.max_in_flight then
      return query select null::uuid, 'busy'; return;
    end if;
    -- Testers pass the personal limits only. Nobody passes the ones above.
    if not coalesce(p_exempt, false) then
      if p_user is not null and c.user_daily is not null and v_user >= c.user_daily then
        return query select null::uuid, 'user'; return;
      end if;
      if p_org is not null and c.org_daily is not null and v_org >= c.org_daily then
        return query select null::uuid, 'org'; return;
      end if;
    end if;
  end loop;

  insert into public.sonar_model_calls
    (day, purpose, user_id, org_id, run_id, request_key, model, estimated_cost_micros)
  values (v_day, p_purpose, p_user, p_org, p_run, p_key, left(p_model, 80), greatest(coalesce(p_estimate_micros, 0), 0))
  returning sonar_model_calls.id into v_id;
  return query select v_id, null::text;
end $$;

create function public.finish_sonar_model_call(
  p_id uuid, p_ok boolean, p_attempts integer, p_provider text, p_served text,
  p_input integer, p_output integer, p_cache_read integer, p_cache_write integer, p_cost_micros bigint)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.sonar_model_calls k set
    status = case when p_ok then 'done' else 'failed' end, finished_at = now(),
    attempts = greatest(coalesce(p_attempts, 1), 0), provider = left(p_provider, 40),
    served_model = left(p_served, 80), input_tokens = p_input, output_tokens = p_output,
    cache_read_tokens = p_cache_read, cache_write_tokens = p_cache_write, cost_micros = p_cost_micros
  where k.id = p_id and k.status = 'reserved';
  return found;
end $$;

create function public.sonar_model_usage(p_day date)
returns table (purpose text, calls bigint, failed bigint, open_calls bigint, attempts bigint,
  input_tokens bigint, output_tokens bigint, recorded_micros bigint, estimated_micros bigint, people bigint)
language sql stable security definer set search_path = ''
as $$
  select k.purpose, count(*), count(*) filter (where k.status = 'failed'),
    count(*) filter (where k.status = 'reserved'), coalesce(sum(k.attempts), 0)::bigint,
    coalesce(sum(k.input_tokens), 0)::bigint, coalesce(sum(k.output_tokens), 0)::bigint,
    coalesce(sum(k.cost_micros), 0)::bigint,
    coalesce(sum(k.estimated_cost_micros) filter (where k.cost_micros is null), 0)::bigint,
    count(distinct k.user_id)
  from public.sonar_model_calls k where k.day = p_day group by k.purpose order by k.purpose;
$$;

revoke all on function public.reserve_sonar_model_call(text, uuid, uuid, uuid, text, text, bigint, boolean),
  public.finish_sonar_model_call(uuid, boolean, integer, text, text, integer, integer, integer, integer, bigint),
  public.sonar_model_usage(date) from public, anon, authenticated;
grant execute on function public.reserve_sonar_model_call(text, uuid, uuid, uuid, text, text, bigint, boolean),
  public.finish_sonar_model_call(uuid, boolean, integer, text, text, integer, integer, integer, integer, bigint),
  public.sonar_model_usage(date) to service_role;
-- On the list of protected resources, when SQL 7 has already run (it adds them itself otherwise).
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'sonar_model_calls', 'server'), ('table', 'sonar_model_controls', 'server')
      on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect 5, `f`, `f`, `f` and `t`.

```sql
select (select count(*) from public.sonar_model_controls) as purposes,
       (select enabled from public.sonar_model_controls where purpose = 'intent') as intent_on,
       has_table_privilege('authenticated', 'public.sonar_model_calls', 'select') as people_can_read,
       has_table_privilege('service_role', 'public.sonar_model_calls', 'delete') as server_can_delete,
       has_function_privilege('service_role',
         'public.reserve_sonar_model_call(text,uuid,uuid,uuid,text,text,bigint,boolean)', 'execute') as server_can_reserve;
```

## Stop every model call now

Answers fall back to the evidence without a written summary. It works on the next call.

```sql
update public.sonar_model_controls set enabled = false, updated_at = now() where purpose = 'all';
```

Set it back to `true` to resume. The setting `SONAR_MODEL_CALLS=off` in Vercel does the same without
the database, after a redeploy.

## If something breaks

- **Answers have no written summary.** Look for `[sonar-model] refused` in the server log. It names the
  limit. Raise that limit in `sonar_model_controls`, or empty it (`null`) for no limit.
- **The database is slow or down.** Model calls stop until it answers. This is on purpose.
- **Undo.** Removing the three functions puts the app back to today's behaviour within five minutes.
  The rows stay.

```sql
begin;
drop function public.reserve_sonar_model_call(text, uuid, uuid, uuid, text, text, bigint, boolean);
drop function public.finish_sonar_model_call(uuid, boolean, integer, text, text, integer, integer, integer, integer, bigint);
drop function public.sonar_model_usage(date);
commit;
```
