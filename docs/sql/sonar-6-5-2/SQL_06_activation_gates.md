# SQL 06: activation gates for the Sonar 6.5.2 one-off data loads

Sonar 6.5.2 final activation, Nov 29 2026. Applied with owner approval through the Supabase
MCP (migration `sonar_6_5_2_activation_gates`). Project `jhdzpadfzrhiekcfgtai`.

The dispatcher (`/api/cron/dispatch`) calls `ops_evaluate_gate(name)` before it dispatches a
gated job and dispatches only on `true`. Each call re-runs the verification against live data
and records the evidence in `ops_gates`. Any error, unknown name or failed check is `false`
(fail closed).

- `sonar652-sec-revenue-verified` gates the six SEC metric batches.
- `sonar652-award-pilot-ready` gates the FY2026 award-backfill pilot.

## Migration

```sql
create table if not exists public.ops_gates (
  name text primary key,
  passed boolean not null default false,
  evidence jsonb,
  evaluated_at timestamptz not null default now()
);
alter table public.ops_gates enable row level security;
revoke all on public.ops_gates from anon, authenticated;

create or replace function public.ops_verify_sonar652_sec_revenue()
returns jsonb
language sql
stable
set search_path = public
as $$
with prog as (
  select status, detail from ingest_progress where job = 'sec-backfill:DMRC,XOM,XPRO:revenue'
),
s as (
  select * from sec_registrant_successions where ticker in ('XOM','DMRC','XPRO') and verified
),
c as (
  select
    (select status from prog) as progress_status,
    (select (detail->>'requested')::int from prog) as requested,
    (select (detail->>'finished')::int from prog) as finished,
    (select count(*) from (
       select ticker, concept, frame from sec_fundamentals
       where ticker in ('XOM','DMRC','XPRO') group by 1,2,3 having count(distinct cik) > 1) d) as two_cik_frames,
    (select count(*) from sec_fundamentals f join s on f.cik = s.predecessor_cik
       where not (f.period_end < s.effective_date)) as predecessor_on_or_after_effective,
    (select count(*) from sec_fundamentals f join s on f.cik = s.predecessor_cik
       where f.ticker is distinct from s.ticker) as predecessor_wrong_ticker,
    (select count(*) from sec_fundamentals f
       where f.cik in (select successor_cik from s) and f.ticker not in ('XOM','DMRC','XPRO')) as successor_cik_other_ticker,
    (select count(*) from sec_fundamentals
       where ticker in ('XOM','DMRC','XPRO') and accession_no is null) as null_accessions,
    (select count(*) from sec_fundamentals
       where ticker = 'SUPN'
         and synced_at >= coalesce((select (detail->>'started_at')::timestamptz from prog), now())) as supn_rows_since_run,
    (select count(distinct ticker) from sec_fundamentals
       where ticker in ('XOM','DMRC','XPRO') and concept = 'revenue') as tickers_with_revenue,
    (select count(*) from sec_fundamentals
       where cik in (select predecessor_cik from s) and concept = 'revenue') as predecessor_revenue_rows
)
select to_jsonb(c) || jsonb_build_object('passed',
  coalesce(c.progress_status = 'done'
    and c.requested > 0 and c.finished = c.requested
    and c.two_cik_frames = 0
    and c.predecessor_on_or_after_effective = 0
    and c.predecessor_wrong_ticker = 0
    and c.successor_cik_other_ticker = 0
    and c.null_accessions = 0
    and c.supn_rows_since_run = 0
    and c.tickers_with_revenue = 3
    and c.predecessor_revenue_rows > 0, false))
from c;
$$;

create or replace function public.ops_verify_sonar652_award_pilot()
returns jsonb
language sql
stable
set search_path = public
as $$
with cnt as (
  select status, detail, updated_at from ingest_progress where job = 'backfill-usaspending:count'
),
c as (
  select
    (select status from cnt) as count_status,
    (select updated_at from cnt) as counted_at,
    (select (e->>'count')::bigint from cnt, jsonb_array_elements(cnt.detail->'perFy') e
       where (e->>'fiscal_year')::int = 2026) as fy2026_count,
    (select round(pg_total_relation_size('public.usaspending_contract_awards')::numeric
       / nullif((select count(*) from usaspending_contract_awards), 0))) as avg_row_bytes,
    pg_database_size(current_database()) as db_bytes,
    15000 as pilot_max_rows,
    157286400::bigint as pilot_budget_bytes,       -- 150 MB
    6442450944::bigint as db_budget_bytes,         -- 6 GB after the pilot
    (select status from ingest_progress where job = 'backfill-usaspending:fy2026-2026') as pilot_status
)
select to_jsonb(c)
  || jsonb_build_object('pilot_est_bytes', c.pilot_max_rows * c.avg_row_bytes)
  || jsonb_build_object('passed', coalesce(
       c.count_status = 'done'
       and c.counted_at > now() - interval '24 hours'
       and c.fy2026_count is not null
       and c.pilot_max_rows * c.avg_row_bytes <= c.pilot_budget_bytes
       and c.db_bytes + c.pilot_max_rows * c.avg_row_bytes <= c.db_budget_bytes
       and coalesce(c.pilot_status, 'running') not in ('failed', 'unavailable', 'done_with_gaps'),
     false))
from c;
$$;

create or replace function public.ops_evaluate_gate(p_name text)
returns boolean
language plpgsql
volatile
set search_path = public
as $$
declare
  r jsonb;
  ok boolean;
begin
  if p_name = 'sonar652-sec-revenue-verified' then
    r := ops_verify_sonar652_sec_revenue();
  elsif p_name = 'sonar652-award-pilot-ready' then
    r := ops_verify_sonar652_award_pilot();
  else
    return false;
  end if;
  ok := coalesce((r->>'passed')::boolean, false);
  insert into ops_gates (name, passed, evidence, evaluated_at)
  values (p_name, ok, r, now())
  on conflict (name) do update
    set passed = excluded.passed, evidence = excluded.evidence, evaluated_at = excluded.evaluated_at;
  return ok;
exception when others then
  return false;
end;
$$;

revoke all on function public.ops_verify_sonar652_sec_revenue() from public, anon, authenticated;
revoke all on function public.ops_verify_sonar652_award_pilot() from public, anon, authenticated;
revoke all on function public.ops_evaluate_gate(text) from public, anon, authenticated;
grant execute on function public.ops_evaluate_gate(text) to service_role;
grant execute on function public.ops_verify_sonar652_sec_revenue() to service_role;
grant execute on function public.ops_verify_sonar652_award_pilot() to service_role;
```

## Check (read-only)

```sql
select public.ops_verify_sonar652_sec_revenue();
select public.ops_verify_sonar652_award_pilot();
select name, passed, evaluated_at, evidence from public.ops_gates order by name;
```

## Rollback

```sql
drop function if exists public.ops_evaluate_gate(text);
drop function if exists public.ops_verify_sonar652_sec_revenue();
drop function if exists public.ops_verify_sonar652_award_pilot();
drop table if exists public.ops_gates;
```

With the functions gone the dispatcher's rpc errors and every gated job stays held.
