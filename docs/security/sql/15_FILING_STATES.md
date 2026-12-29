# SQL 15: every 13F filing has a state, and a quarter's count is honest

**Status: run on production by the owner on December 29, 2026, about 03:10 UTC.** The state columns are in place. Tested on a local database (`npm run test:filing-states`).
It adds columns and replaces one read-only function. No row is removed and no holding is changed.

## Why

A 13F filing counted as read only when it had holdings. A valid filing with none was read again on every run, took a
place in the queue, and kept the quarter's check from ever starting. A filing that could not be read looked the same as
one that had not been tried.

| State      | Meaning                                                                                            | Tried again          |
| ---------- | -------------------------------------------------------------------------------------------------- | -------------------- |
| `pending`  | Not tried yet                                                                                      | Yes                  |
| `holdings` | Read, with holdings                                                                                | No                   |
| `empty`    | Its cover page says that it has none                                                               | No                   |
| `notice`   | It says that other managers report its holdings. It is left out of the count                       | No                   |
| `retry`    | Could not be read. `parse_reason` says why: not reachable, no table, unreadable, rows do not match | Yes, later each time |
| `failed`   | Tried six times, or in a form this parser does not support                                         | Only by hand         |

A failed filing is never counted as read. A quarter is complete only when pending and failed ones together are at most 2%.

## Before

Expect `0` and `1`.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public'
          and table_name = 'sec_filings' and column_name like 'parse\_%') as state_columns,
       (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
          and p.proname = 'sec_13f_quarter_completeness') as completeness;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '110s';
alter table public.sec_filings
  add column if not exists parse_state text,
  add column if not exists parse_reason text,
  add column if not exists parse_attempts smallint not null default 0,
  add column if not exists parse_next_at timestamptz,
  add column if not exists parsed_at timestamptz,
  add column if not exists report_type text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sec_filings_parse_state') then
    alter table public.sec_filings add constraint sec_filings_parse_state
      check (parse_state in ('pending', 'holdings', 'empty', 'notice', 'retry', 'failed')) not valid;
  end if;
end $$;
create index if not exists sec_filings_parse_queue on public.sec_filings (period_of_report desc, filed_at desc)
  where form_family = 'institutional' and (parse_state is null or parse_state in ('pending', 'retry'));

-- Counts for one quarter. Holdings on file are the proof that a filing was read, whatever its state says.
create or replace function public.sec_13f_quarter_completeness(p_period date)
returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  v_period date := (date_trunc('quarter', p_period) + interval '3 months' - interval '1 day')::date;
  v_prior date := (date_trunc('quarter', p_period) - interval '1 day')::date;
  v_next date := (date_trunc('quarter', p_period) + interval '6 months' - interval '1 day')::date;
  r jsonb;
begin
  with f as (
    select s.accession_no, s.cik, s.table_entry_total, s.form_type, s.parse_state, s.parse_reason
      from public.sec_filings s
     where s.form_family = 'institutional' and s.period_of_report = v_period
  ), h as (
    select h.accession_no, count(*) as n
      from public.sec_13f_holdings h where h.accession_no in (select accession_no from f) group by 1
  ), j as (
    select f.*, coalesce(h.n, 0) as n,
      case when coalesce(h.n, 0) > 0 then 'holdings'
           when f.parse_state in ('empty', 'notice', 'failed', 'retry') then f.parse_state
           else 'pending' end as state
      from f left join h using (accession_no)
  ), d as (
    select count(*) filter (where status = 'pending') as pending,
           count(*) filter (where status = 'failed') as failed,
           count(*) filter (where status = 'truncated') as truncated, count(*) as planned
      from public.sec_13f_backfill_days where period = v_period
  ), a as (
    select count(*) as indexed, count(distinct cik) as filers_indexed,
           count(*) filter (where state <> 'notice') as eligible,
           count(distinct cik) filter (where state not in ('notice', 'empty')) as filers_expected,
           count(*) filter (where state = 'holdings') as parsed,
           count(*) filter (where state = 'empty') as valid_empty,
           count(*) filter (where state in ('pending', 'retry')) as pending,
           count(*) filter (where state = 'retry') as retrying,
           count(*) filter (where state = 'failed') as failed,
           count(*) filter (where state = 'notice') as excluded,
           count(*) filter (where form_type ilike '%/A') as amendments,
           count(distinct cik) filter (where state = 'holdings') as filers_parsed,
           coalesce(sum(n), 0) as holding_rows,
           count(*) filter (where n > 0 and table_entry_total is not null) as declared_known,
           count(*) filter (where n > 0 and table_entry_total is not null and table_entry_total <> n) as declared_mismatch
      from j
  ), why as (
    select coalesce(jsonb_object_agg(reason, n), '{}'::jsonb) as reasons from (
      select coalesce(parse_reason, 'not_tried') as reason, count(*) as n from j
       where state in ('pending', 'retry', 'failed') group by 1) x
  ), ref as (
    select greatest(
      coalesce((select count(*) from public.titans_13f_filers where period = v_prior), 0),
      coalesce((select count(*) from public.titans_13f_filers where period = v_next), 0),
      (select filers_expected from a)) as filers
  )
  select jsonb_build_object(
    'period', v_period, 'indexed', a.indexed, 'filers_indexed', a.filers_indexed,
    'eligible', a.eligible, 'processed', a.parsed + a.valid_empty, 'parsed', a.parsed,
    'valid_empty', a.valid_empty, 'pending', a.pending, 'retrying', a.retrying, 'failed', a.failed,
    'excluded', a.excluded, 'amendments', a.amendments, 'reasons', why.reasons,
    'filers_with_holdings', a.filers_parsed, 'unparsed', a.pending + a.failed,
    'holding_rows', a.holding_rows, 'declared_known', a.declared_known, 'declared_mismatch', a.declared_mismatch,
    'days_planned', d.planned, 'days_pending', d.pending, 'days_failed', d.failed, 'days_truncated', d.truncated,
    'reference_filers', ref.filers,
    'coverage', case when ref.filers > 0 then round(a.filers_parsed::numeric / ref.filers, 3) end,
    'checks', jsonb_build_object(
      'days_discovered', d.planned > 0 and d.pending = 0 and d.failed = 0 and d.truncated = 0,
      'parsed', a.eligible > 0 and (a.pending + a.failed) <= ceil(0.02 * a.eligible),
      'declared_known', a.parsed > 0 and a.declared_known >= 0.9 * a.parsed,
      'declared_match', a.declared_known > 0 and a.declared_mismatch <= floor(0.01 * a.declared_known),
      'coverage', ref.filers > 0 and a.filers_parsed >= 0.9 * ref.filers))
  into r from a, d, ref, why;
  return r || jsonb_build_object('complete',
    (select bool_and(value::boolean) from jsonb_each_text(r -> 'checks')));
end $function$;
revoke all on function public.sec_13f_quarter_completeness(date) from public, anon, authenticated;
grant execute on function public.sec_13f_quarter_completeness(date) to service_role;
commit;
```

## Check

Expect `6`, `t` and `f`. Then one line for each quarter under work: eligible, processed, empty, pending, failed, excluded.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'sec_filings'
          and column_name in ('parse_state', 'parse_reason', 'parse_attempts', 'parse_next_at', 'parsed_at', 'report_type')) as state_columns,
       has_function_privilege('service_role', 'public.sec_13f_quarter_completeness(date)', 'execute') as server,
       has_function_privilege('authenticated', 'public.sec_13f_quarter_completeness(date)', 'execute') as people;
```

```sql
select q.period, q.status, c ->> 'eligible' as eligible, c ->> 'processed' as processed, c ->> 'valid_empty' as empty,
       c ->> 'pending' as pending, c ->> 'failed' as failed, c ->> 'excluded' as excluded, c ->> 'coverage' as coverage
from public.sec_13f_backfill_quarters q, lateral public.sec_13f_quarter_completeness(q.period) c order by q.period desc;
```

## If something breaks

The columns can stay. The jobs read filings without them, as before.
