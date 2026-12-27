-- The last price of each stock, saved by the server each time a live quote arrives and
-- used (marked as late) when every provider refuses. Read and written only by the service
-- role: src/lib/competitions/retail/pricing.js. Applied in Supabase on Dec 27 2026.
-- Idempotent.
create table if not exists public.market_last_prices (
  symbol          text primary key check (symbol = upper(symbol)),  -- BRK.B, not BRK-B
  price           numeric(18,6) not null check (price > 0),
  quote_at        timestamptz not null,               -- when the price was true
  fetched_at      timestamptz not null default now(), -- when Ezana last got it
  exchange        text,
  name            text,
  previous_close  numeric(18,6),
  source          text not null                       -- 'fmp', 'twelvedata', ...
);
alter table public.market_last_prices enable row level security;
revoke all on public.market_last_prices from anon, authenticated;
grant select, insert, update, delete on public.market_last_prices to service_role;

-- Saves many prices in one call. An older quote never replaces a newer one.
create or replace function public.store_market_last_prices(p_rows jsonb)
returns void
language sql
set search_path = public
as $$
  insert into public.market_last_prices as t
    (symbol, price, quote_at, fetched_at, exchange, name, previous_close, source)
  select distinct on (upper(r.symbol))
         upper(r.symbol), r.price, r.quote_at, now(), r.exchange, r.name, r.previous_close, r.source
  from jsonb_to_recordset(p_rows) as r(
    symbol text, price numeric, quote_at timestamptz, exchange text,
    name text, previous_close numeric, source text)
  where r.symbol is not null and r.price > 0 and r.quote_at is not null and r.source is not null
  order by upper(r.symbol), r.quote_at desc
  on conflict (symbol) do update
    set price = excluded.price, quote_at = excluded.quote_at, fetched_at = excluded.fetched_at,
        exchange = coalesce(excluded.exchange, t.exchange), name = coalesce(excluded.name, t.name),
        previous_close = excluded.previous_close, source = excluded.source
    where excluded.quote_at >= t.quote_at;
$$;
revoke all on function public.store_market_last_prices(jsonb) from public, anon, authenticated;
grant execute on function public.store_market_last_prices(jsonb) to service_role;
