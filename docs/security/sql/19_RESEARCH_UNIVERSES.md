# SQL 19: later changes to a reported figure told apart, and one ownership count for many companies

**Status: approved. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a
local database (`npm run test:sonar-universe`). Needs SQL 17. It adds three empty columns, widens one list of
allowed words and adds one read-only function. No row is changed or removed.

## Why

A later value for the same period can be an amendment, a stock split or a changed comparison. SQL 17 could only call it
amended or restated. `revised` now says that a later report shows another figure and the reason is not established, and
`split` that a share figure changed by a whole ratio.

`sec_13f_universe_cohort` counts, for up to 40 companies at once, the managers that reported in both quarters and the shares
they held in each. A manager that did not report in one of them is left out, and is never counted as having sold.

## Before

Expect `0` and `0`.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'company_fact_versions'
          and column_name in ('fiscal_year', 'fiscal_period', 'accepted_at')) as columns,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'sec_13f_universe_cohort') as functions;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';
alter table public.company_fact_versions
  add column if not exists fiscal_year smallint,
  add column if not exists fiscal_period text,
  add column if not exists accepted_at timestamptz;
alter table public.company_fact_versions drop constraint if exists company_fact_versions_change_check;
alter table public.company_fact_versions add constraint company_fact_versions_change_check
  check (change in ('original', 'amended', 'restated', 'revised', 'split'));
create or replace function public.sec_13f_universe_cohort(p_tickers text[], p_period date, p_prior date)
returns table (ticker text, managers integer, held_now integer, held_prior integer, shares_now numeric,
  shares_prior numeric, entered integer, gone integer, middle_ratio numeric)
language sql stable security definer set search_path = ''
as $$
  with f as (
    select e.accession_no, e.cik, e.period from public.sec_13f_effective_filings e where e.period in (p_period, p_prior)
  ), whole as (
    select f.cik from f group by f.cik having count(distinct f.period) = 2
  ), h as (
    select upper(x.ticker) as t, f.cik, f.period, sum(x.shares) as shares
      from public.sec_13f_holdings x join f on f.accession_no = x.accession_no join whole w on w.cik = f.cik
     where upper(x.ticker) = any (p_tickers[1:40]) and x.put_call is null
       and coalesce(x.share_type, 'SH') = 'SH' and x.shares > 0
     group by 1, 2, 3
  ), p as (
    select h.t, h.cik, sum(h.shares) filter (where h.period = p_period) as a, sum(h.shares) filter (where h.period = p_prior) as b
      from h group by 1, 2
  )
  select p.t, (select count(*) from whole)::integer, count(p.a)::integer, count(p.b)::integer,
         coalesce(sum(p.a), 0), coalesce(sum(p.b), 0),
         count(*) filter (where p.b is null)::integer, count(*) filter (where p.a is null)::integer,
         round((percentile_cont(0.5) within group (order by p.a / p.b) filter (where p.a > 0 and p.b > 0))::numeric, 4)
    from p group by p.t;
$$;
revoke all on function public.sec_13f_universe_cohort(text[], date, date) from public, anon, authenticated;
grant execute on function public.sec_13f_universe_cohort(text[], date, date) to service_role;
commit;
```

## Check

Expect `3`, `t`, `f`.

```sql
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'company_fact_versions'
          and column_name in ('fiscal_year', 'fiscal_period', 'accepted_at')) as columns,
       has_function_privilege('service_role', 'public.sec_13f_universe_cohort(text[], date, date)', 'execute') as server,
       has_function_privilege('authenticated', 'public.sec_13f_universe_cohort(text[], date, date)', 'execute') as people;
```

## If something breaks

Leave the columns. Without the function, a comparison says that ownership was not read.
