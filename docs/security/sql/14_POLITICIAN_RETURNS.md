# SQL 14: the results of the politician returns job can be stored

**Status: approved. Whether it has run is read from the database (Check) and kept in the private notes.** Tested on a local database (`npm run test:filing-states`).
No row is removed.

## Why

The job matches each purchase a member of Congress disclosed to the member's next sale and stores the price change. A
trade's id is a UUID and the results table expected a number, so **every write has failed since the table was
made on November 22**. The other side of a stored result is added at the same time: when each trade became public, and
what the S&P 500 fund did over the same days.

## Before

Expect `bigint` (or `text` when this has run) and the number of stored results.

```sql
select (select data_type from information_schema.columns where table_schema = 'public'
          and table_name = 'politician_realized_trades' and column_name = 'purchase_id') as id_type,
       (select count(*) from public.politician_realized_trades) as stored;
```

## Run

```sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
alter table public.politician_realized_trades alter column purchase_id type text using purchase_id::text;
-- A trade's own date is not the date anyone could read about it. Both are kept.
alter table public.politician_realized_trades
  add column if not exists buy_disclosed date,
  add column if not exists sell_disclosed date,
  add column if not exists benchmark_pct numeric,
  add column if not exists price_source text;
alter table public.politician_realized_returns
  add column if not exists benchmark_pct numeric,
  add column if not exists benchmark_trades integer,
  add column if not exists unpriced integer;
commit;
```

## Check

Expect `text`, `4` and `3`.

```sql
select (select data_type from information_schema.columns where table_schema = 'public'
          and table_name = 'politician_realized_trades' and column_name = 'purchase_id') as id_type,
       (select count(*) from information_schema.columns where table_schema = 'public'
          and table_name = 'politician_realized_trades'
          and column_name in ('buy_disclosed', 'sell_disclosed', 'benchmark_pct', 'price_source')) as trade_columns,
       (select count(*) from information_schema.columns where table_schema = 'public'
          and table_name = 'politician_realized_returns'
          and column_name in ('benchmark_pct', 'benchmark_trades', 'unpriced')) as return_columns;
```

## If something breaks

Leave the columns. The page shows no realized return while the tables are empty. Correct the job forward.
