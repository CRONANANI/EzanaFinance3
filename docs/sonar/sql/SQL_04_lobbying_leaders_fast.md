# SQL 4: Lobbying leaders, fast version

Adds one read-only function that Sonar uses for questions such as "Who spends the most on energy lobbying?". The current function passed its time limit in 4 of 5 production runs. This one reads the indexed summary the Lobbying page already uses. The same query took about 0.3 seconds against production.

It changes no table, row, policy or existing function. Until it is run, Sonar keeps using the old function.

```sql
-- Sonar lobbying leaders from the indexed filing summary (Dec 27 2026).
-- sonar_lobbying_leaders() rebuilds a cleaned client name for every filing on each call and
-- passed its time limit in 4 of 5 production runs. This reads lobbying_page_fact, which stores
-- that name: about 0.5 s for one issue area over three years instead of 10 s.
-- Rules, per client and quarter: the newest report of each registrant; a client's own report
-- alone where it filed one (it includes outside firms), otherwise its outside firms' reports.
-- Adds one function. No table, row, policy or existing function is changed. The application
-- uses it when it exists and the older function when it does not.
create or replace function public.sonar_lobbying_leaders_fast(
  p_codes text[], p_from integer, p_to integer, p_limit integer default 20
)
returns table(client_name text, ticker text, total_amount numeric, filings bigint,
              registrants bigint, self_filed boolean, by_year jsonb)
language sql
stable
security invoker
set search_path to 'public'
as $$
  with latest as materialized (
    select distinct on (f.client_key, f.year, f.quarter, f.firm_key)
           f.client_key ck, f.firm_key rk, f.client_name, f.year, f.quarter, f.amount
      from lobbying_page_fact f
     where f.paid and f.year between p_from and p_to and f.client_key <> ''
       and (p_codes is null or f.issue_codes && p_codes)
     order by f.client_key, f.year, f.quarter, f.firm_key, f.posted desc
  ), own as (
    select ck, year, quarter from latest where ck = rk group by 1, 2, 3
  ), counted as materialized (
    select l.*, o.ck is not null as own_quarter
      from latest l left join own o using (ck, year, quarter)
     where o.ck is null or l.ck = l.rk
  ), top as materialized (
    select ck, max(counted.client_name) as name, sum(amount) as total, count(*) as n,
           count(distinct rk) as regs, bool_or(own_quarter) as self
      from counted group by ck
     order by 3 desc
     limit least(greatest(coalesce(p_limit, 20), 1), 100)
  ), yr as (
    select c.ck, c.year, sum(c.amount) as amt
      from counted c join top on top.ck = c.ck group by 1, 2
  )
  select t.name,
         (select upper(x.ticker)
            from lobbying_page_fact p
            join lobbying_client_tickers x on x.client_name = p.client_name and x.verified
           where p.client_key = t.ck limit 1),
         t.total, t.n, t.regs, t.self,
         (select jsonb_object_agg(yr.year::text, yr.amt) from yr where yr.ck = t.ck)
    from top t
   order by t.total desc;
$$;
revoke all on function public.sonar_lobbying_leaders_fast(text[], integer, integer, integer) from public, anon, authenticated;
grant execute on function public.sonar_lobbying_leaders_fast(text[], integer, integer, integer) to service_role;

-- Check: ten organisations, largest first.
select client_name, ticker, total_amount, filings
  from public.sonar_lobbying_leaders_fast(array['ENG','ENV','CAW','FUE','NAT','WAS'], 2024, 2026, 10);
```

To undo it: `drop function public.sonar_lobbying_leaders_fast(text[], integer, integer, integer);`
