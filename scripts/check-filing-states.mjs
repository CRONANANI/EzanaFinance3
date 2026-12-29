/**
 * What becomes of each 13F filing, a quarter's honest count, and the politician returns job (Phase VI-B,
 * Dec 28 2026). SQL 14 and SQL 15 run exactly as written on a throwaway local Postgres. No network.
 *   npm run test:filing-states
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
import { PARSE_DONE, parseCover, parseOutcome } from '../src/lib/sec/13f-backfill.js';
import {
  REALIZED_METHOD,
  memberRealized,
  realizedPairs,
} from '../src/lib/politicians/realized-returns.js';

const root = new URL('../', import.meta.url);
const doc = (f) => readFileSync(new URL(`docs/security/sql/${f}`, root), 'utf8');
const block = (d, head, i = 0) =>
  [
    ...d
      .split(`\n## ${head}\n`)[1]
      .split('\n## ')[0]
      .matchAll(/```sql\n([\s\S]*?)```/g),
  ][i][1];
const cover = (type, entries) =>
  parseCover(
    `<edgarSubmission><reportType>${type}</reportType>${entries == null ? '' : `<tableEntryTotal>${entries}</tableEntryTotal>`}</edgarSubmission>`,
  );
let pg = null;
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
test.before(async () => {
  pg = await startPg();
});
test.after(() => pg?.stop?.());

test('a filing is empty only when it says so, and unreadable is never read', () => {
  const at = (q) => parseOutcome(q).parse_state;
  assert.equal(at({ cover: cover('13F HOLDINGS REPORT', 3), rows: 3, table: 'read' }), 'holdings');
  assert.equal(at({ cover: cover('13F HOLDINGS REPORT', 0), rows: 0, table: 'read' }), 'empty');
  assert.equal(at({ cover: cover('13F HOLDINGS REPORT', 0), table: 'missing' }), 'empty');
  assert.equal(at({ cover: cover('13F NOTICE', null), table: 'missing' }), 'notice');
  assert.equal(
    at({ cover: cover('13F COMBINATION REPORT', 5), rows: 5, table: 'read' }),
    'holdings',
  );
  /* It declares holdings that were not read. */
  const bad = parseOutcome({ cover: cover('13F HOLDINGS REPORT', 40), rows: 0, table: 'read' });
  assert.deepEqual([bad.parse_state, bad.parse_reason], ['retry', 'unreadable']);
  assert.equal(
    at({ cover: null, rows: 0, table: 'read' }),
    'retry',
    'nothing says that it is empty',
  );
  assert.equal(parseOutcome({ table: 'unavailable' }).parse_reason, 'unavailable');
  assert.equal(at({ cover: cover('13F HOLDINGS REPORT', 0), table: 'unavailable' }), 'retry');
  assert.deepEqual(
    [at({ table: 'text' }), parseOutcome({ table: 'text' }).parse_reason],
    ['failed', 'unsupported'],
  );
  assert.equal(
    parseOutcome({ cover: cover('13F HOLDINGS REPORT', 9), rows: 8, table: 'read' }).parse_reason,
    'rows_differ',
  );
});

test('tries are further and further apart, and end as failed', () => {
  const now = new Date('2026-12-28T00:00:00Z');
  let last = 0;
  for (let attempts = 0; attempts < 5; attempts += 1) {
    const o = parseOutcome({ table: 'unavailable', attempts }, now);
    const wait = Date.parse(o.parse_next_at) - now;
    assert.ok(o.parse_state === 'retry' && wait > last);
    last = wait;
  }
  const end = parseOutcome({ table: 'unavailable', attempts: 5 }, now);
  assert.deepEqual([end.parse_state, end.parse_next_at, end.parse_attempts], ['failed', null, 6]);
  assert.ok(PARSE_DONE.has('failed') && !PARSE_DONE.has('retry'));
});

test('SQL 15: a quarter with an empty filing can be complete, and a failed one is not counted as read', (t) => {
  if (need(t)) return;
  const d = doc('15_FILING_STATES.md');
  pg.sql(`
    create table if not exists public.sec_filings (accession_no text primary key, filer_name text, cik text, form_family text,
      form_type text, period_of_report date, filed_at date, table_entry_total integer);
    create table if not exists public.sec_13f_holdings (id bigint generated always as identity, accession_no text);
    create table if not exists public.titans_13f_filers (period date, cik text);
    create table if not exists public.sec_13f_backfill_days (period date, day date, status text);
    create table if not exists public.sec_13f_backfill_quarters (period date, status text);
    create or replace function public.sec_13f_quarter_completeness(p_period date) returns jsonb language sql as 'select null::jsonb';
    alter table public.sec_filings alter column filer_name drop not null, alter column filed_at drop not null;
    alter table public.sec_filings add column if not exists table_entry_total integer;
    truncate public.sec_filings, public.sec_13f_holdings, public.titans_13f_filers, public.sec_13f_backfill_days;`);
  pg.sql(block(d, 'Before'));
  pg.sql(block(d, 'Run'));
  pg.sql(block(d, 'Run'));
  assert.equal(pg.sql(block(d, 'Check')), '6|t|f');
  pg.sql(`insert into public.sec_13f_backfill_days values ('2026-06-30', '2026-08-14', 'done');
    insert into public.sec_filings (accession_no, cik, form_family, form_type, period_of_report, table_entry_total)
      select 'h' || i, i::text, 'institutional', '13F-HR', '2026-06-30', 1 from generate_series(1, 50) i;
    insert into public.sec_13f_holdings (accession_no) select 'h' || i from generate_series(1, 50) i;
    insert into public.sec_filings (accession_no, cik, form_family, form_type, period_of_report, parse_state, parse_reason) values
      ('e1', '901', 'institutional', '13F-HR', '2026-06-30', 'empty', 'declared_none'),
      ('n1', '902', 'institutional', '13F-HR', '2026-06-30', 'notice', 'reported_by_other_managers')`);
  const c = () => JSON.parse(pg.sql(`select public.sec_13f_quarter_completeness('2026-06-30')`));
  const a = c();
  assert.deepEqual(
    [a.eligible, a.processed, a.valid_empty, a.pending, a.failed, a.excluded, a.complete],
    [51, 51, 1, 0, 0, 1, true],
  );
  /* Three that could not be read: more than 2% of the quarter. */
  pg.sql(`insert into public.sec_filings (accession_no, cik, form_family, form_type, period_of_report, parse_state, parse_reason) values
      ('f1', '903', 'institutional', '13F-HR', '2026-06-30', 'failed', 'unreadable'),
      ('f2', '904', 'institutional', '13F-HR', '2026-06-30', 'retry', 'unavailable'),
      ('f3', '905', 'institutional', '13F-HR', '2026-06-30', null, null)`);
  const b = c();
  assert.deepEqual(
    [b.processed, b.pending, b.retrying, b.failed, b.complete],
    [51, 2, 1, 1, false],
  );
  assert.deepEqual(b.reasons, { unreadable: 1, unavailable: 1, not_tried: 1 });
  assert.throws(
    () => pg.sql(`update public.sec_filings set parse_state = 'fine' where accession_no = 'f1'`),
    /check/,
  );
});

test('the driver counts what it reached, so filings without holdings cannot hold up the check', () => {
  const s = readFileSync(new URL('src/app/api/cron/sec-13f-backfill/route.js', root), 'utf8');
  assert.match(s, /remaining: \(rows \|\| \[\]\)\.length - reached/);
  assert.match(s, /settled > 0/);
  const h = readFileSync(new URL('src/app/api/cron/ingest-sec-holdings/route.js', root), 'utf8');
  assert.doesNotMatch(h, /if \(!parsed\.length\) continue;/);
});

test('SQL 14: the job can store what it computes, under the id a trade really has', (t) => {
  if (need(t)) return;
  const d = doc('14_POLITICIAN_RETURNS.md');
  const old = readFileSync(
    new URL('supabase/migrations/20261127090000_politician_realized_returns.sql', root),
    'utf8',
  );
  pg.sql(old);
  const put = `insert into public.politician_realized_trades (purchase_id, bioguide_id, ticker, buy_date, sell_date, weight)
    values ('79ec1576-fbde-4e0d-b05f-35bf0d306c8c', 'A000001', 'X', '2026-01-05', '2026-02-05', 1)`;
  assert.throws(
    () => pg.sql(put),
    /invalid input syntax for type bigint/,
    'the failure in production',
  );
  pg.sql(`insert into public.politician_realized_trades (purchase_id, bioguide_id, ticker, buy_date, sell_date, weight)
    values (7, 'A000001', 'Y', '2026-01-05', '2026-02-05', 1)`);
  assert.equal(pg.sql(block(d, 'Before')), 'bigint|1');
  pg.sql(block(d, 'Run'));
  pg.sql(block(d, 'Run'));
  assert.equal(pg.sql(block(d, 'Check')), 'text|4|3');
  pg.sql(put);
  assert.equal(
    pg.sql('select count(*) from public.politician_realized_trades'),
    '2',
    'no row is lost',
  );
});

test('a realized trade keeps when it was made and when it became public, and its market comparison', () => {
  const [p] = realizedPairs([
    {
      id: 'u1',
      bioguide_id: 'A',
      type: 'purchase',
      transaction_date: '2026-01-05',
      disclosure_date: '2026-02-10',
      ticker: 'X',
      amount_mid: 8000,
    },
    {
      id: 'u2',
      bioguide_id: 'A',
      type: 'sale',
      transaction_date: '2026-03-05',
      disclosure_date: '2026-04-01',
      ticker: 'X',
      amount_mid: 8000,
    },
  ]);
  assert.deepEqual(
    [p.buyDate, p.buyDisclosed, p.sellDate, p.sellDisclosed],
    ['2026-01-05', '2026-02-10', '2026-03-05', '2026-04-01'],
  );
  const row = (pct, benchmark, weight = 1) => ({ bioguide: 'A', pct, benchmark, weight });
  const r = memberRealized([row(10, 4, 3), row(-2, 8, 1)]).A;
  assert.deepEqual([r.pct, r.benchmark], [7, 5]);
  assert.equal(
    memberRealized([row(10, 4), row(1, null)]).A.benchmark,
    null,
    'half of the trades is not a comparison',
  );
  for (const k of ['holding', 'amounts', 'prices', 'benchmark', 'dates', 'limits'])
    assert.ok(REALIZED_METHOD[k], k);
  assert.match(REALIZED_METHOD.limits, /Not the member’s actual result/);
});

test('the page says how many filings were read, and nothing before they were counted', async () => {
  const { readCoverage } =
    await import('../src/lib/datasets/institutional/filing-progress-model.js');
  assert.equal(readCoverage(null), null);
  assert.equal(readCoverage({ period: '2026-09-30', completeness: null }), null);
  const c = readCoverage({
    period: '2026-09-30',
    completeness: { eligible: 9000, processed: 7000, pending: 1900, failed: 100 },
  });
  assert.equal(c.text, '7,000 of 9,000 filings read, 1,900 waiting, 100 could not be read');
  assert.equal(c.whole, false);
});
