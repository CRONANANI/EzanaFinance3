-- Two repairs for scheduled jobs (Dec 29 2026). No row is changed or removed, and no access rule.
--
-- 1. hub_lobbying_contracts compared every award with every client, which is slow enough to be cut off. The awards are
--    now added up first and joined once: the same rows, in a fraction of the time.
-- 2. politician_annual_performance is now worked out from the matched trades that the realized returns job prices
--    (src/lib/politicians/annual-realized.js). Three columns say how many had no price, what the S&P 500 fund did
--    over the same days, and which method made the row.

create or replace function public.hub_lobbying_contracts(
  p_year integer default (extract(year from current_date))::integer,
  p_limit integer default 10
)
returns table (ticker text, client_name text, company_label text, spend numeric, awards integer, award_value numeric)
language sql
stable
set search_path to 'public'
as $$
  with l as materialized (
    select * from hub_lobbying_by_ticker(p_year)
  ),
  a as materialized (
    select m.ticker, count(*)::int as awards, sum(m.award_amount) as award_value
    from mv_contract_award_tickers m
    where m.action_date between current_date - 365 and current_date
    group by m.ticker
  )
  select l.ticker, l.client_name, l.company_label, l.spend, a.awards, a.award_value
  from l join a using (ticker)
  order by a.award_value desc nulls last
  limit least(greatest(coalesce(p_limit, 10), 1), 50);
$$;

alter table if exists public.politician_annual_performance
  add column if not exists unpriced_trades integer not null default 0,
  add column if not exists benchmark_return_pct numeric,
  add column if not exists method text;
