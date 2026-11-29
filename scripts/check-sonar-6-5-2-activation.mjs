/**
 * Sonar 6.5.2 final activation (Nov 29 2026): award-universe backfill controls.
 *
 * Pure tests over src/lib/contractors/award-backfill.js, the award-scope gate and a source
 * check of /api/cron/backfill-usaspending. No network, no database, no model calls.
 */
import { llmRequests } from './lib/no-llm-guard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const B = await import('../src/lib/contractors/award-backfill.js');
const Sc = await import('../src/lib/contractors/award-scope.js');
const Ts = await import('../src/lib/sec/ticker-scope.js');
const FY26 = { from: '2025-10-01', to: '2026-09-30' };
const route = readFileSync(
  new URL('../src/app/api/cron/backfill-usaspending/route.js', import.meta.url),
  'utf8',
);

test('splitWindow halves a window exactly, deterministically, and refuses a single day', () => {
  const oct = { start_date: '2025-10-01', end_date: '2025-10-31' };
  const [a, b] = B.splitWindow(oct);
  assert.deepEqual(a, { start_date: '2025-10-01', end_date: '2025-10-16' });
  assert.deepEqual(b, { start_date: '2025-10-17', end_date: '2025-10-31' });
  assert.deepEqual(B.splitWindow(oct), [a, b]);
  const two = B.splitWindow({ start_date: '2025-10-01', end_date: '2025-10-02' });
  assert.deepEqual(two, [
    { start_date: '2025-10-01', end_date: '2025-10-01' },
    { start_date: '2025-10-02', end_date: '2025-10-02' },
  ]);
  assert.equal(B.splitWindow({ start_date: '2025-10-05', end_date: '2025-10-05' }), null);
});

test('advanceWindow: next page, exhausted window, split at the 10k ceiling, gap on one day', () => {
  const win = { start_date: '2025-10-01', end_date: '2025-10-31' };
  const base = { pageLimit: 100, maxPageIndex: 100, win, pending: [] };
  assert.equal(
    B.advanceWindow({ ...base, page: 3, resultsLen: 100, hasNext: true }).action,
    'next_page',
  );
  assert.equal(B.advanceWindow({ ...base, page: 3, resultsLen: 100, hasNext: true }).page, 4);
  const done = B.advanceWindow({ ...base, page: 7, resultsLen: 42, hasNext: false });
  assert.equal(done.action, 'window_done');
  assert.equal(done.slice, null);
  const split = B.advanceWindow({ ...base, page: 100, resultsLen: 100, hasNext: true });
  assert.equal(split.action, 'split');
  assert.equal(split.slice.end_date, '2025-10-16');
  assert.equal(split.pending[0].start_date, '2025-10-17');
  assert.equal(split.page, 1);
  // The queued half is taken when the first half finishes.
  const next = B.advanceWindow({
    ...base,
    win: split.slice,
    pending: split.pending,
    page: 2,
    resultsLen: 5,
    hasNext: false,
  });
  assert.equal(next.slice.start_date, '2025-10-17');
  const day = { start_date: '2025-10-05', end_date: '2025-10-05' };
  const gap = B.advanceWindow({ ...base, win: day, page: 100, resultsLen: 100, hasNext: true });
  assert.equal(gap.action, 'gap');
});

test('reconcileWindow and finalStatus: only a fully reconciled walk with no gaps is done', () => {
  assert.equal(B.reconcileWindow(420, 420).state, 'reconciled');
  assert.equal(B.reconcileWindow(419, 420).state, 'count_mismatch');
  assert.equal(B.reconcileWindow(420, null).state, 'fully_paginated');
  const ok = { a: { state: 'reconciled' }, b: { state: 'split' } };
  assert.equal(B.finalStatus({ gaps: [], windows: ok }), 'done');
  assert.equal(B.finalStatus({ gaps: ['x'], windows: ok }), 'done_with_gaps');
  assert.equal(
    B.finalStatus({ gaps: [], windows: { ...ok, c: { state: 'count_mismatch' } } }),
    'done_with_gaps',
  );
  assert.equal(
    B.finalStatus({ gaps: [], windows: { ...ok, c: { state: 'fully_paginated' } } }),
    'paginated',
  );
  assert.equal(B.finalStatus({ gaps: [], windows: {} }), 'paginated');
});

test('backfillState maps every checkpoint to one of the six completion states', () => {
  assert.equal(B.backfillState(null), 'not_started');
  assert.equal(B.backfillState({ status: 'running' }), 'partially_ingested');
  assert.equal(B.backfillState({ status: 'paginated' }), 'fully_paginated');
  assert.equal(B.backfillState({ status: 'done', detail: {} }), 'reconciled');
  assert.equal(B.backfillState({ status: 'done_with_gaps' }), 'partially_ingested');
  assert.equal(B.backfillState({ status: 'unavailable' }), 'unavailable');
  assert.equal(B.backfillState({ status: 'failed' }), 'failed');
  // Legacy checkpoint: "done" with skipped capped months is not reconciled.
  assert.equal(
    B.backfillState({ status: 'done', detail: { reasons: { month_capped: 3 } } }),
    'partially_ingested',
  );
  for (const s of ['running', 'paginated', 'done', 'done_with_gaps', 'unavailable', 'failed'])
    assert.ok(B.BACKFILL_STATES.includes(B.backfillState({ status: s, detail: {} })));
});

test('scope gate: a backfill that skipped capped months, has gaps or is only paginated is not complete', () => {
  const inc = {
    job: 'incremental-usaspending',
    status: 'done',
    detail: { last_run_ingested: 9981 },
  };
  const legacy = {
    job: 'backfill-usaspending',
    status: 'done',
    detail: { reasons: { month_capped: 2 } },
  };
  assert.equal(Sc.scopeFromProgress([inc, legacy], FY26).complete, false);
  const gaps = {
    job: 'backfill-usaspending',
    status: 'done_with_gaps',
    detail: { gaps: ['2025-10-05..2025-10-05'] },
  };
  assert.equal(Sc.scopeFromProgress([inc, gaps], FY26).complete, false);
  const pag = { job: 'backfill-usaspending:fy2026-2026', status: 'paginated', detail: {} };
  assert.equal(Sc.scopeFromProgress([inc, pag], FY26).complete, false);
  const rec = { job: 'backfill-usaspending:fy2026-2026', status: 'done', detail: { gaps: [] } };
  assert.equal(Sc.scopeFromProgress([inc, rec], FY26).complete, true);
  // A reconciled FY2026 segment does not cover FY2025.
  assert.equal(
    Sc.scopeFromProgress([inc, rec], { from: '2024-10-01', to: '2025-09-30' }).complete,
    false,
  );
});

test('route: count mode writes no award rows; backfill splits, reconciles, checkpoints and stops on errors', () => {
  const count = route.slice(
    route.indexOf('async function countMode'),
    route.indexOf('// ── Validate'),
  );
  assert.doesNotMatch(count, /upsert|insert\(|\.from\(/);
  assert.match(route, /advanceWindow\(/);
  assert.match(route, /reconcileWindow\(/);
  assert.match(route, /finalStatus\(/);
  assert.match(route, /RUN_BUDGET_MS/);
  assert.match(route, /haltStatus = 'failed'/);
  assert.match(route, /onConflict: 'generated_award_id'/);
  assert.doesNotMatch(route, /hit 10k page cap, sub-slice needed/);
  // Not scheduled: the backfill runs only when invoked with the cron secret.
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(!(vercel.crons || []).some((c) => /backfill-usaspending/.test(c.path)));
});

test('the walk ends at the current federal fiscal year and the checkpoint records its range', () => {
  assert.doesNotMatch(route, /const END_FY = 2026;/);
  assert.match(route, /const END_FY = federalFiscalYearOf\(/);
  assert.match(route, /fy_range: \[startFy, endFy\]/);
  const inc = { job: 'incremental-usaspending', status: 'done', detail: {} };
  const full = {
    job: 'backfill-usaspending',
    status: 'done',
    detail: { gaps: [], fy_range: [2008, 2027] },
  };
  assert.equal(
    Sc.scopeFromProgress([inc, full], { from: '2026-10-01', to: '2026-11-29' }).complete,
    true,
  );
  const old = { job: 'backfill-usaspending', status: 'done', detail: { gaps: [] } };
  assert.equal(
    Sc.scopeFromProgress([inc, old], { from: '2026-10-01', to: '2026-11-29' }).complete,
    false,
  );
});

test('SEC ticker scope: a staged backfill writes only the named tickers', () => {
  const s = Ts.parseTickerScope('XOM,dmrc, XPRO');
  assert.deepEqual([...s], ['XOM', 'DMRC', 'XPRO']);
  assert.equal(Ts.inTickerScope(s, 'XOM'), true);
  assert.equal(Ts.inTickerScope(s, 'SUPN'), false);
  assert.equal(Ts.parseTickerScope(''), null);
  assert.equal(Ts.parseTickerScope(null), null);
  assert.equal(Ts.inTickerScope(null, 'SUPN'), true);
  assert.match(Ts.parseTickerScope('XOM;DROP').error, /invalid/);
  const fund = readFileSync(
    new URL('../src/app/api/cron/ingest-fundamentals/route.js', import.meta.url),
    'utf8',
  );
  assert.match(fund, /parseTickerScope\(searchParams\.get\('tickers'\)\)/);
  assert.match(fund, /if \(!inTickerScope\(scope, ticker\)\) continue;/);
  assert.match(fund, /\.eq\('verified', true\)/);
  assert.match(fund, /onConflict: 'cik,concept,frame'/);
});

test('no model provider was called', () => {
  assert.equal(llmRequests.length, 0);
});
