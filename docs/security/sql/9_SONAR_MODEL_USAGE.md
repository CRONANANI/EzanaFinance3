# SQL 9: one count of Sonar's model requests

**Status: run on production December 28, 2026, 16:14 UTC**, with the owner's permission, after the matching
code was live. The check gave the expected 5, `f`, `0`, `f`, `f`, `t`. A rehearsal as the app's own role, undone
afterwards, reserved once, refused the same request twice and refused `intent`. No limit is set. It is the second
version; the first was never run. Tested on a local database (`npm run test:sonar-model-usage`).
Needs nothing from the other files.

## Why

- Vercel runs many copies of the app. A limit kept in one copy's memory limits that copy only.
- Nothing counts model requests, tokens or cost in one place. `sonar_queries` counts questions.
- One question can send several paid requests: a retry without web search, a second model, a second
  provider, a review. Each has to be counted **before** it is sent.

## What it adds

| Object                         | Purpose                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `sonar_model_attempts`         | One row for each request to a provider. No question, prompt or answer                       |
| `sonar_model_leases`           | Which requests are open now. Apart from the daily record, so midnight changes nothing       |
| `sonar_model_controls`         | One row for each purpose: on or off, and its limits                                         |
| `sonar_model_runs`             | Which submissions have started, so the same one is not run twice                            |
| `claim_sonar_run`              | Takes a submission once                                                                     |
| `reserve_sonar_model_attempt`  | Counts, checks every limit and reserves the highest expected cost, in one step under a lock |
| `dispatch_sonar_model_attempt` | Marks it as sent. Checks the off switch again                                               |
| `finish_sonar_model_attempt`   | Records what the provider reported                                                          |
| `cancel_sonar_model_attempt`   | Gives back a reservation that was never sent                                                |
| `sonar_model_usage`            | Totals for one UTC day                                                                      |

### Life of one request

```
reserved -> dispatched -> completed   the provider answered and reported its usage
         |             -> failed      the provider refused it; refusals are not billed
         |             -> unknown     sent, and nobody knows what happened: keeps the reserved cost
         -> cancelled                 never sent: costs nothing
         -> expired                   never sent and its lease ran out: costs nothing
unknown  -> completed | failed        when the provider's answer arrives late
```

A request that was sent and lost becomes `unknown`, never free.

### What the money figures mean

- **Reserved** is worked out before sending: the longest input this prompt could be, billed at the higher
  of the input and cache-write price, every output token allowed, and every web search allowed.
- **Confirmed** is worked out from the tokens the provider reports. It replaces the reserved figure.
- A model with no known price has **no** cost recorded, which is not zero. Once a money limit applies,
  such a request is refused.
- This is a limit on what Sonar sends, based on estimates. **It is not a guarantee of the provider's
  bill.** The provider's own spending limit is the last line and should be set as well.

## Values

**Approved by the owner: none yet.** So this file sets no limit on money or requests. It counts, it stops
double submissions, it caps retries at 6 for one answer (the most the code can use), and it has the off
switch.

Reading a question with a model (`intent`) starts switched off, and cannot run even when it is switched on
until its own money limit, its own request limit and the money limit for everything are all set.

**Proposed, for the owner to decide.** Measured on production over the 30 days to December 28, 2026: a
standard answer cost $0.022 on average and $0.037 at most, and the busiest day cost $0.71. Deep runs are
not in that figure because none was recorded.

| Purpose                      | Money a day | Requests a day | Each person | Each council | Open at once |
| ---------------------------- | ----------- | -------------- | ----------- | ------------ | ------------ |
| Everything                   | $10         | 5,000          | 400         | 2,000        | 60           |
| Reading questions (`intent`) | $0.50       | 500            | 40          | 200          | 10           |
| Writing (`research`)         | $7          |                |             |              |              |
| Checking (`review`)          | $2          |                |             |              |              |
| Other                        | $1          |                |             |              |              |

To set them, change the figures to the ones you approve and run this **after** the main step. An empty
limit (`null`) means no limit.

```sql
-- Not part of the install. Amounts are in millionths of a US dollar: 10000000 is 10 dollars.
update public.sonar_model_controls c set
  daily_cost_micros = v.cost, daily_requests = v.requests, user_daily = v.person,
  org_daily = v.council, max_in_flight = v.open, updated_at = now()
from (values
  ('all',      10000000::bigint, 5000, 400,  2000, 60),
  ('intent',     500000,          500,  40,   200, 10),
  ('research',  7000000,         null, null, null, null),
  ('review',    2000000,         null, null, null, null),
  ('other',     1000000,         null, null, null, null)
) as v(purpose, cost, requests, person, council, open)
where c.purpose = v.purpose;
```

## Before

Expect `0`. If it is not, stop: a version of this has been installed, and it needs a forward change, not
this file.

```sql
select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname like 'sonar\_model\_%';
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
  max_attempts smallint not null default 6 check (max_attempts between 1 and 10),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.sonar_model_controls (purpose, enabled) values
  ('all', true), ('intent', false), ('research', true), ('review', true), ('other', true);

create table public.sonar_model_attempts (
  id uuid primary key default gen_random_uuid(),
  -- Person, submission, purpose and request, hashed together. One answer; its retries share it.
  operation_key text not null check (operation_key ~ '^[0-9a-f]{64}$'),
  attempt smallint not null check (attempt between 1 and 10),
  day date not null default (now() at time zone 'utc')::date,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  finished_at timestamptz,
  purpose text not null check (purpose in ('intent', 'research', 'review', 'other')),
  status text not null default 'reserved' check (status in
    ('reserved', 'dispatched', 'completed', 'failed', 'cancelled', 'expired', 'unknown')),
  user_id uuid references auth.users(id) on delete set null,
  org_id uuid,
  run_id uuid,
  provider text check (length(provider) <= 40),
  model text check (length(model) <= 80),
  served_model text check (length(served_model) <= 80),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  cache_read_tokens integer check (cache_read_tokens >= 0),
  cache_write_tokens integer check (cache_write_tokens >= 0),
  web_searches smallint check (web_searches >= 0),
  -- Null is "price not known", never zero.
  reserved_micros bigint check (reserved_micros >= 0),
  confirmed_micros bigint check (confirmed_micros >= 0),
  unique (operation_key, attempt),
  check (status not in ('completed', 'failed', 'unknown') or dispatched_at is not null)
);
create index sonar_model_attempts_day_idx on public.sonar_model_attempts (day, purpose);
create index sonar_model_attempts_user_idx on public.sonar_model_attempts (user_id, day);

create table public.sonar_model_leases (
  attempt_id uuid primary key references public.sonar_model_attempts(id) on delete cascade,
  purpose text not null,
  expires_at timestamptz not null
);
create index sonar_model_leases_expiry_idx on public.sonar_model_leases (expires_at);

create table public.sonar_model_runs (
  request_key text primary key check (request_key ~ '^[0-9a-f]{64}$'),
  run_id uuid not null unique,
  user_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Only these steps exist, for every caller.
create function public.sonar_model_attempt_rules() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.status is distinct from new.status and not (
    (old.status = 'reserved' and new.status in ('dispatched', 'cancelled', 'expired')) or
    (old.status = 'dispatched' and new.status in ('completed', 'failed', 'unknown')) or
    (old.status = 'unknown' and new.status in ('completed', 'failed'))) then
    raise exception 'A model request cannot go from % to %', old.status, new.status using errcode = '23514';
  end if;
  if (old.operation_key, old.attempt, old.day, old.purpose) is distinct from
     (new.operation_key, new.attempt, new.day, new.purpose)
     or old.reserved_micros is distinct from new.reserved_micros then
    raise exception 'A model request keeps what it was reserved with' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger sonar_model_attempt_rules before update on public.sonar_model_attempts
  for each row execute function public.sonar_model_attempt_rules();

-- Only the server reads these, and only the functions below write them.
alter table public.sonar_model_attempts enable row level security;
alter table public.sonar_model_leases enable row level security;
alter table public.sonar_model_controls enable row level security;
alter table public.sonar_model_runs enable row level security;
revoke all on public.sonar_model_attempts, public.sonar_model_leases, public.sonar_model_controls,
  public.sonar_model_runs from public, anon, authenticated, service_role;
grant select on public.sonar_model_attempts, public.sonar_model_leases, public.sonar_model_controls to service_role;
grant update (enabled, daily_requests, user_daily, org_daily, daily_cost_micros, max_in_flight, max_attempts,
  updated_at, updated_by) on public.sonar_model_controls to service_role;

-- The same submission runs once, however often it is sent. Says which run it became.
create function public.claim_sonar_run(p_key text, p_run uuid, p_user uuid)
returns table (claimed boolean, run_id uuid) language plpgsql security definer set search_path = ''
as $$
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_run is null then
    raise exception 'A submission needs its key and its run' using errcode = '22023';
  end if;
  insert into public.sonar_model_runs (request_key, run_id, user_id) values (p_key, p_run, p_user)
    on conflict (request_key) do nothing;
  if found then
    return query select true, p_run; return;
  end if;
  -- The key already holds the person. Checked again, so a run is never named to anyone else.
  return query select false, r.run_id from public.sonar_model_runs r
    where r.request_key = p_key and r.user_id is not distinct from p_user;
end $$;

create function public.reserve_sonar_model_attempt(
  p_operation text, p_attempt integer, p_purpose text, p_user uuid, p_org uuid, p_run uuid,
  p_provider text, p_model text, p_cost_micros bigint, p_lease_seconds integer default 120,
  p_exempt boolean default false)
returns table (id uuid, reason text) language plpgsql security definer set search_path = ''
as $$
declare
  c public.sonar_model_controls;
  v_day date;
  v_all bigint; v_user bigint; v_org bigint; v_cost bigint;
  v_last integer; v_done boolean; v_open boolean;
  v_id uuid;
begin
  if p_operation is null or p_operation !~ '^[0-9a-f]{64}$' or p_attempt is null or p_attempt < 1
     or p_cost_micros < 0 then
    return query select null::uuid, 'bad_request'; return;
  end if;
  -- One at a time, so that the counts below are still true when the row is written. The day is read
  -- after the wait.
  perform pg_advisory_xact_lock(hashtext('public.sonar_model_attempts'));
  v_day := (clock_timestamp() at time zone 'utc')::date;

  -- Leases that ran out. What was never sent cost nothing; what was sent is unknown and still counts.
  update public.sonar_model_attempts a set
    status = case when a.status = 'reserved' then 'expired' else 'unknown' end,
    finished_at = clock_timestamp()
  from public.sonar_model_leases l
  where l.attempt_id = a.id and l.expires_at <= clock_timestamp() and a.status in ('reserved', 'dispatched');
  delete from public.sonar_model_leases l where l.expires_at <= clock_timestamp();

  if (select count(*) from public.sonar_model_controls m where m.purpose in ('all', p_purpose)) < 2 then
    return query select null::uuid, 'unknown_purpose'; return;
  end if;

  select max(a.attempt), bool_or(a.status = 'completed'), bool_or(a.status in ('reserved', 'dispatched'))
    into v_last, v_done, v_open
    from public.sonar_model_attempts a where a.operation_key = p_operation;
  if v_done then return query select null::uuid, 'already_done'; return; end if;
  if v_open then return query select null::uuid, 'in_progress'; return; end if;
  -- A retry is the next one in line. The same one again is the same request sent twice.
  if p_attempt <> coalesce(v_last, 0) + 1 then
    return query select null::uuid, 'duplicate'; return;
  end if;

  -- Reading intent with a model needs its limits set, not only its switch.
  if p_purpose = 'intent' and exists (
    select 1 from public.sonar_model_controls m
    where (m.purpose in ('all', 'intent') and m.daily_cost_micros is null)
       or (m.purpose = 'intent' and m.daily_requests is null)) then
    return query select null::uuid,
      case when (select m.enabled from public.sonar_model_controls m where m.purpose = 'intent')
        then 'no_budget' else 'disabled' end;
    return;
  end if;

  for c in select * from public.sonar_model_controls m
           where m.purpose in ('all', p_purpose) order by (m.purpose = 'all') desc loop
    if not c.enabled then
      return query select null::uuid, 'disabled'; return;
    end if;
    if p_attempt > c.max_attempts then
      return query select null::uuid, 'attempts'; return;
    end if;
    -- Everything sent counts, whatever came of it. Only what was never sent does not.
    select count(*),
           count(*) filter (where a.user_id = p_user),
           count(*) filter (where a.org_id = p_org),
           coalesce(sum(coalesce(a.confirmed_micros, a.reserved_micros)), 0)
      into v_all, v_user, v_org, v_cost
      from public.sonar_model_attempts a
      where a.day = v_day and a.status not in ('cancelled', 'expired')
        and (c.purpose = 'all' or a.purpose = c.purpose);
    if c.daily_requests is not null and v_all >= c.daily_requests then
      return query select null::uuid, 'global'; return;
    end if;
    if c.daily_cost_micros is not null then
      if p_cost_micros is null then
        return query select null::uuid, 'unpriced'; return;
      end if;
      if v_cost + p_cost_micros > c.daily_cost_micros then
        return query select null::uuid, 'cost'; return;
      end if;
    end if;
    -- Open now, whatever day it was reserved on.
    if c.max_in_flight is not null and (select count(*) from public.sonar_model_leases l
         where c.purpose = 'all' or l.purpose = c.purpose) >= c.max_in_flight then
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

-- False means: do not send it. The off switch works up to this moment.
create function public.dispatch_sonar_model_attempt(p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_purpose text;
begin
  select a.purpose into v_purpose from public.sonar_model_attempts a
    where a.id = p_id and a.status = 'reserved' for update;
  if v_purpose is null then return false; end if;
  if exists (select 1 from public.sonar_model_controls m
             where m.purpose in ('all', v_purpose) and not m.enabled) then
    update public.sonar_model_attempts a set status = 'cancelled', finished_at = clock_timestamp() where a.id = p_id;
    delete from public.sonar_model_leases l where l.attempt_id = p_id;
    return false;
  end if;
  update public.sonar_model_attempts a set status = 'dispatched', dispatched_at = clock_timestamp() where a.id = p_id;
  return true;
end $$;

create function public.cancel_sonar_model_attempt(p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update public.sonar_model_attempts a set status = 'cancelled', finished_at = clock_timestamp()
    where a.id = p_id and a.status = 'reserved';
  if not found then return false; end if;
  delete from public.sonar_model_leases l where l.attempt_id = p_id;
  return true;
end $$;

-- p_status is completed, failed (the provider refused it) or unknown. An unknown request keeps its place
-- until its lease runs out: the provider may still be working on it.
create function public.finish_sonar_model_attempt(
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
    confirmed_micros = case p_status when 'failed' then 0 when 'completed' then p_cost_micros end
  where a.id = p_id and (a.status = 'dispatched' or (a.status = 'unknown' and p_status <> 'unknown'));
  if not found then return false; end if;
  if p_status <> 'unknown' then
    delete from public.sonar_model_leases l where l.attempt_id = p_id;
  end if;
  return true;
end $$;

create function public.sonar_model_usage(p_day date)
returns table (purpose text, answers bigint, requests bigint, completed bigint, failed bigint, unknown bigint,
  never_sent bigint, open_now bigint, input_tokens bigint, output_tokens bigint, confirmed_micros bigint,
  estimated_micros bigint, unpriced bigint, people bigint)
language sql stable security definer set search_path = ''
as $$
  select a.purpose, count(distinct a.operation_key),
    count(*) filter (where a.status not in ('cancelled', 'expired')),
    count(*) filter (where a.status = 'completed'), count(*) filter (where a.status = 'failed'),
    count(*) filter (where a.status = 'unknown'), count(*) filter (where a.status in ('cancelled', 'expired')),
    count(*) filter (where a.status in ('reserved', 'dispatched')),
    coalesce(sum(a.input_tokens), 0)::bigint, coalesce(sum(a.output_tokens), 0)::bigint,
    coalesce(sum(a.confirmed_micros), 0)::bigint,
    coalesce(sum(a.reserved_micros) filter (where a.confirmed_micros is null
      and a.status not in ('cancelled', 'expired')), 0)::bigint,
    count(*) filter (where a.confirmed_micros is null and a.reserved_micros is null
      and a.status not in ('cancelled', 'expired')),
    count(distinct a.user_id)
  from public.sonar_model_attempts a where a.day = p_day group by a.purpose order by a.purpose;
$$;

revoke all on function public.sonar_model_attempt_rules(), public.claim_sonar_run(text, uuid, uuid),
  public.reserve_sonar_model_attempt(text, integer, text, uuid, uuid, uuid, text, text, bigint, integer, boolean),
  public.dispatch_sonar_model_attempt(uuid), public.cancel_sonar_model_attempt(uuid),
  public.finish_sonar_model_attempt(uuid, text, text, integer, integer, integer, integer, integer, bigint),
  public.sonar_model_usage(date) from public, anon, authenticated, service_role;
grant execute on function public.claim_sonar_run(text, uuid, uuid),
  public.reserve_sonar_model_attempt(text, integer, text, uuid, uuid, uuid, text, text, bigint, integer, boolean),
  public.dispatch_sonar_model_attempt(uuid), public.cancel_sonar_model_attempt(uuid),
  public.finish_sonar_model_attempt(uuid, text, text, integer, integer, integer, integer, integer, bigint),
  public.sonar_model_usage(date) to service_role;

-- On the list of protected resources, when SQL 7 has already run (it adds them itself otherwise).
do $$ begin
  if to_regclass('public.protected_resources') is not null then
    insert into public.protected_resources (kind, name, access) values
      ('table', 'sonar_model_attempts', 'server'), ('table', 'sonar_model_controls', 'server'),
      ('table', 'sonar_model_leases', 'server'), ('table', 'sonar_model_runs', 'server')
      on conflict do nothing;
  end if;
end $$;
commit;
```

## Check

Expect 5, `f`, `0`, `f`, `f` and `t`.

```sql
select (select count(*) from public.sonar_model_controls) as purposes,
       (select enabled from public.sonar_model_controls where purpose = 'intent') as intent_on,
       (select count(*) from public.sonar_model_controls where daily_cost_micros is not null) as money_limits_set,
       has_table_privilege('authenticated', 'public.sonar_model_attempts', 'select') as people_can_read,
       has_table_privilege('service_role', 'public.sonar_model_attempts', 'update') as server_can_edit,
       has_function_privilege('service_role', 'public.dispatch_sonar_model_attempt(uuid)', 'execute') as server_can_send;
```

Then set `SONAR_MODEL_LEDGER=required` in Vercel and redeploy. From then on a missing count stops model
requests even on a copy that has never seen it work.

## Stop every model request now

Works on the next request of every copy of the app, for every purpose, and on requests already reserved.
Answers fall back to the evidence without a written summary.

```sql
update public.sonar_model_controls set enabled = false, updated_at = now() where purpose = 'all';
```

Set it back to `true` to resume. `SONAR_MODEL_CALLS=off` in Vercel does the same without the database, after
a redeploy.

## If something breaks

1. **Stop model requests** with the step above. The record of what was spent stays.
2. **Find the reason.** The server log has `[sonar-model] refused` with the limit's name. A limit that is too
   low is raised in `sonar_model_controls` or at `/api/admin/sonar/models`.
3. **Correct forward**, with a new file, and turn requests back on.

Do not drop these functions or tables to recover. The app finds the tables, sees that it can no longer
count, and sends nothing: dropping a function never brings back uncounted requests. If the database is slow
or down, model requests stop until it answers. That is on purpose.
