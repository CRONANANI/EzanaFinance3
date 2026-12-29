/**
 * The scheduled data jobs repaired on Dec 29, 2026: a member's closed trades by year, a price source that was busy,
 * the bulk file behind the BIS series, and the lobbying and contracts list.
 *   npm run test:data-jobs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { annualRealized, mayRank } from '../src/lib/politicians/annual-realized.js';
import { bis, bulkRow, bulkRows, parseBisCsv } from '../src/lib/macro-sync/sources/bis.js';
import { startPg } from './lib/pg-harness.mjs';

const read = (p) => readFileSync(p, 'utf8');
const M = [{ bioguide_id: 'X1', full_name: 'Test Member', chamber: 'Senate', party: 'R' }];
const T = (more) => ({
  bioguide_id: 'X1',
  ticker: 'AAA',
  sell_date: '2025-03-01',
  weight: 8000,
  pct: 10,
  status: 'ok',
  benchmark_pct: 4,
  ...more,
});

test('closed trades by year of sale: weighted, compared, and unpriced ones counted', () => {
  const rows = annualRealized(
    [
      T(),
      T({ ticker: 'BBB', weight: 2000, pct: -20 }),
      T({ status: 'no_price', pct: null }),
      T({ sell_date: '2024-12-31', pct: -5 }),
      T({ sell_date: '2023-05-01', status: 'no_price', pct: null }),
      T({ bioguide_id: 'unknown' }),
    ],
    M,
  );
  const y = rows.find((r) => r.year === 2025);
  assert.equal(y.num_trades, 2);
  assert.equal(y.unpriced_trades, 1);
  assert.equal(y.estimated_pnl, 400);
  assert.equal(y.estimated_return_pct, 4);
  assert.equal(y.benchmark_return_pct, 4);
  assert.equal(y.biggest_winner_symbol, 'AAA');
  assert.equal(rows.find((r) => r.year === 2024).biggest_winner_symbol, null);
  assert.ok(!rows.some((r) => r.year === 2023), 'a year with no priced trade has no figure');
  assert.ok(!rows.some((r) => r.politician_id === 'unknown'));
});

test('a benchmark known for less than half the money is not shown', () => {
  const [r] = annualRealized([T({ benchmark_pct: null }), T({ weight: 1000 })], M);
  assert.equal(r.benchmark_return_pct, null);
});

test('a few trades, or mostly unpriced ones, are not ranked', () => {
  assert.equal(mayRank({ num_trades: 4, unpriced_trades: 0 }), false);
  assert.equal(mayRank({ num_trades: 5, unpriced_trades: 5 }), false);
  assert.equal(mayRank({ num_trades: 6, unpriced_trades: 4 }), true);
});

test('a refused price request is not stored as "no price", and the job slows down', async () => {
  const src = read('src/lib/politicians/realized-returns-job.js');
  assert.match(src, /bars\.refused[\s\S]{0,300}continue;/);
  assert.match(src, /refusedInARow < MOST_REFUSED/);
  /* Several workers wait their turn for one last ticker: those that get none stop, and the run finishes. */
  assert.match(
    src,
    /await turn\(\);[\s\S]{0,160}const next = queue\.shift\(\);\s+if \(!next\) break;/,
  );
  const real = globalThis.fetch;
  process.env.FMP_API_KEY = 'test';
  const { getDailyOhlcv } = await import('../src/lib/prices/daily-bars.js');
  const answer = async (status, body = '[]') => {
    globalThis.fetch = async () => new Response(body, { status });
    return getDailyOhlcv('ZZZZ', '2025-01-01', '2025-02-01', { priceReturn: true });
  };
  try {
    assert.equal((await answer(429)).refused, true);
    assert.equal((await answer(503)).refused, true);
    assert.equal((await answer(200)).refused, false);
    assert.equal((await answer(404)).refused, false);
  } finally {
    globalThis.fetch = real;
    delete process.env.FMP_API_KEY;
  }
});

const CSV = `STRUCTURE,FREQ:Frequency,REF_AREA:Reference area,TIME_PERIOD:Time period or range,OBS_VALUE:Observation Value,TITLE
dataflow,M: Monthly,US: United States,2025-01,4.33,"a, b"
dataflow,D: Daily,US: United States,2025-01-02,4.33,x
dataflow,M: Monthly,US: United States,1999-12,5.5,x
`;
const B = { flow: 'WS_CBPOL', key: 'M.', name: 'Central bank policy rates', since: '2000' };
test('the BIS bulk file gives the same row as the service, and only what is asked for', async () => {
  const rows = await bulkRows(zipSync({ 'WS_CBPOL.csv': strToU8(CSV) }), B);
  const same = parseBisCsv('FREQ,REF_AREA,TIME_PERIOD,OBS_VALUE\nM,US,2025-01,4.33\n', B);
  assert.deepEqual(rows, same);
  assert.equal(rows.length, 1);
  assert.throws(() => bulkRow({ FREQ: 'M' }, B), /has no REF_AREA/);
  await assert.rejects(
    bulkRows(Buffer.from('<html>not a file at all, sorry</html>'), B),
    /not a zip/,
  );
});

test('BIS: the bulk file is asked only when the service is down', async () => {
  const asked = [];
  const run = (status) =>
    bis.fetchBatch(B, async (url) => {
      asked.push(url);
      if (url.includes('bulk'))
        return new Response(zipSync({ 'WS_CBPOL.csv': strToU8(CSV) }), { status: 200 });
      return new Response(
        status === 200 ? 'FREQ,REF_AREA,TIME_PERIOD,OBS_VALUE\nM,US,2025-01,4.33\n' : '',
        { status },
      );
    });
  assert.equal((await run(200)).length, 1);
  assert.equal(asked.length, 1);
  assert.equal((await run(503)).length, 1);
  assert.equal(asked.filter((u) => u.includes('/bulk/')).length, 1);
  assert.deepEqual(await run(404), []);
});

test('no scheduled job is left without its code, and the retired two are gone', () => {
  const { crons } = JSON.parse(read('vercel.json'));
  for (const c of crons)
    assert.ok(
      ['route.js', 'route.ts'].some((f) => {
        try {
          return read(`src/app${c.path.split('?')[0]}/${f}`);
        } catch {
          return false;
        }
      }),
      c.path,
    );
  assert.ok(!crons.some((c) => /index-polymarket|politician-performance/.test(c.path)));
});

const pg = await startPg();
test(
  'the lobbying and contracts list: joined once, same rows',
  { skip: !pg && 'no Postgres' },
  () => {
    pg.sql(`create table public.politician_annual_performance (politician_id text, year int);
    create table public.mv_contract_award_tickers (ticker text, award_amount numeric, action_date date);
    create function public.hub_lobbying_by_ticker(p int) returns table (ticker text, client_name text, company_label text, spend numeric)
      language sql stable as $$ values ('AAA','a','A',10::numeric),('BBB','b','B',5),('CCC','c','C',1) $$;
    insert into public.mv_contract_award_tickers values
      ('AAA',100,current_date-1),('AAA',50,current_date-2),('BBB',900,current_date-3),('BBB',9999,current_date-400),('DDD',1,current_date);`);
    pg.sql(read('supabase/migrations/20261229140000_capitol_lobbying_and_annual_returns.sql'));
    assert.equal(
      pg
        .sql(
          `select string_agg(ticker||':'||awards||':'||award_value, ' ' order by award_value desc) from public.hub_lobbying_contracts(2026, 10)`,
        )
        .trim(),
      'BBB:1:900 AAA:2:150',
    );
  },
);
test.after?.(() => pg?.stop());
