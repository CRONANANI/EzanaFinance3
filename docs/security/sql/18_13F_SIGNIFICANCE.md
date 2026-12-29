# SQL 18: which managers are missing from a 13F quarter, and how much they held

**Status: run on production by the owner on December 29, 2026, before 04:12 UTC.** The function is in place, for the server only. Tested on a local database (`npm run test:sonar-cross`).
It adds one read-only function. No row is changed.

A quarter can have 98% of its filings and still miss a manager that holds a tenth of everything. Counting filings does not
show that. This compares each quarter with the one before it: managers that reported then and are not read now, and the
share of last quarter's reported value they held. It is an estimate, because a manager may have closed or sold.

## Before

Expect `0`.

```sql
select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'sec_13f_quarter_significance';
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
create or replace function public.sec_13f_quarter_significance(p_period date, p_top integer default 100)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with q as (
    select (date_trunc('quarter', p_period) + interval '3 months' - interval '1 day')::date as now,
           (date_trunc('quarter', p_period) - interval '1 day')::date as prior
  ), was as (
    select f.cik, f.filer_name, f.book, row_number() over (order by f.book desc, f.cik) as place
      from public.titans_13f_filers f, q where f.period = q.prior and f.book > 0
  ), here as (
    -- Read, or on file with a cover that says it holds nothing or that others report for it.
    select distinct s.cik, coalesce(s.parse_state, case when h.accession_no is not null then 'holdings' end) as state
      from q join public.sec_filings s on s.form_family = 'institutional' and s.period_of_report = q.now
      left join lateral (select x.accession_no from public.sec_13f_holdings x where x.accession_no = s.accession_no limit 1) h on true
  ), j as (
    select w.*, exists (select 1 from here where here.cik = w.cik and here.state in ('holdings', 'empty', 'notice')) as is_read,
           exists (select 1 from here where here.cik = w.cik) as filed
      from was w
  )
  select jsonb_build_object(
    'prior_managers', count(*),
    'matched_managers', count(*) filter (where is_read),
    'matched_value_share', round(coalesce(sum(book) filter (where is_read), 0) / nullif(sum(book), 0), 4),
    'largest', p_top,
    'largest_read', count(*) filter (where place <= p_top and is_read),
    'largest_missing', coalesce((select jsonb_agg(jsonb_build_object('cik', m.cik, 'name', m.filer_name, 'place', m.place,
        'share', round(m.book / nullif((select sum(book) from was), 0), 4), 'filed_not_read', m.filed) order by m.place)
      from (select * from j where place <= p_top and not is_read order by place limit 20) m), '[]'::jsonb))
  from j;
$$;
revoke all on function public.sec_13f_quarter_significance(date, integer) from public, anon, authenticated;
grant execute on function public.sec_13f_quarter_significance(date, integer) to service_role;
commit;
```

## Check

Expect `t` and `f`.

```sql
select has_function_privilege('service_role', 'public.sec_13f_quarter_significance(date, integer)', 'execute') as server,
       has_function_privilege('authenticated', 'public.sec_13f_quarter_significance(date, integer)', 'execute') as people;
```

## If something breaks

Drop nothing. The job records a quarter without these figures, and the page says they are not known.
