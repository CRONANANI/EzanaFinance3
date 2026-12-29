import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import { getTickerMap, buildCikTickerIndex, secRequestCount } from '@/lib/sec-edgar';
import { METRICS, framePeriods, getFrame, pickFirstConcept, periodTypeOf } from '@/lib/sec/xbrl';
import { indexSuccessions, tickerForFact } from '@/lib/sec/registrant-map';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { inTickerScope, parseTickerScope } from '@/lib/sec/ticker-scope';
import { backfillJobKey, completionReport, requestedCombos } from '@/lib/sec/backfill-completion';

/**
 * Daily company fundamentals from the SEC XBRL frames API into
 * sec_fundamentals: for every metric in METRICS, the last three calendar years
 * and the last four quarters (instant frames for balance-sheet metrics). One
 * frames request returns every filer's value for that concept and period;
 * when a metric has several concepts, the first concept a company reports for
 * the period wins. Only companies with a ticker in company_tickers.json are
 * stored. Nothing is derived: ratios and growth are computed at read time.
 *
 * About 100 requests at the shared 6 req/s throttle. The upserts dominate the
 * run, so metrics rotate their starting point by day and the run stops cleanly
 * at the time budget; every metric is refreshed at least every few days.
 * Auth: Bearer cron secret (cronRoute).   GET /api/cron/ingest-fundamentals[?metrics=revenue,cash]
 *
 * Nov 2026: this calendar year's annual frame is read too (fiscal years that
 * end mid-year land there), and `?backfill=1` widens the window to six
 * calendar years and twelve quarters, so trends and year-over-year quarters
 * have their history. A backfill run is heavy: pass `metrics` to split it.
 *
 * Phase VI (Dec 28 2026): a backfill keeps its place in ingest_progress. A run that stops on its
 * time budget, or meets the SEC's rate limit, goes on from there, and the dispatcher stops asking
 * once nothing is left.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const RUN_BUDGET_MS = 240_000;
const CHUNK = 1000;

async function run(request) {
  const started = Date.now();
  const outOfTime = () => Date.now() - started > RUN_BUDGET_MS;
  const { searchParams } = new URL(request.url);
  const only = (searchParams.get('metrics') || '').split(',').filter(Boolean);
  const backfill = searchParams.get('backfill') === '1';
  /* Sonar 6.5.2 final activation: ?tickers=XOM,DMRC,XPRO restricts what a staged run writes
     (the frames API is universe-wide). lib/sec/ticker-scope.js. */
  const scope = parseTickerScope(searchParams.get('tickers'));
  if (scope?.error)
    return NextResponse.json({ ok: false, error: `tickers: ${scope.error}` }, { status: 400 });
  const perTicker = {};

  const admin = getAdminClient();
  const errors = [];
  const perMetric = {};
  const conceptHits = {};
  const predecessorRows = {};

  let tickers;
  try {
    tickers = buildCikTickerIndex(await getTickerMap());
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: `ticker map: ${e?.message || e}` },
      { status: 502 },
    );
  }

  /* Sonar 6.4 final integration: verified predecessor registrants (Form 8-K12B successors),
     used only when SEC_PREDECESSOR_MAPPING=1 or, for one staged and approved run, when the
     cron-authenticated request carries ?predecessors=1 (with ?metrics= to go one metric at
     a time), and only for periods ending before the succession (lib/sec/registrant-map.js).
     docs/SONAR_6_4_INTEGRATION_COMPATIBILITY.md has the procedure. */
  let successions = new Map();
  const mapPredecessors =
    process.env.SEC_PREDECESSOR_MAPPING === '1' || searchParams.get('predecessors') === '1';
  if (mapPredecessors) {
    try {
      const { data } = await admin
        .from('sec_registrant_successions')
        .select(
          'ticker, successor_cik, predecessor_cik, effective_date, relationship, source_accession, verified, applies_from, applies_to',
        )
        .eq('verified', true);
      successions = indexSuccessions((data || []).filter((r) => inTickerScope(scope, r.ticker)));
    } catch {
      successions = new Map();
    }
  }

  const { durations, instants } = framePeriods(
    new Date(),
    backfill ? { years: 6, quarters: 12, currentYear: true } : { currentYear: true },
  );
  let metrics = only.length ? METRICS.filter((m) => only.includes(m.key)) : METRICS;
  const day = Math.floor(Date.now() / 86400000);
  const shift = metrics.length ? day % metrics.length : 0;
  metrics = [...metrics.slice(shift), ...metrics.slice(0, shift)];
  const requested = requestedCombos(metrics, { durations, instants });
  const finished = new Set();
  const progressJob = backfill
    ? backfillJobKey(
        scope instanceof Set ? scope : ['ALL'],
        metrics.map((m) => m.key),
      )
    : null;
  if (progressJob && !(scope instanceof Set)) {
    const { data } = await admin
      .from('ingest_progress')
      .select('status, detail')
      .eq('job', progressJob)
      .maybeSingle();
    /* This year's frames still change, so a new start reads everything again. */
    if (data?.status === 'partial')
      for (const c of data.detail?.done || []) if (requested.includes(c)) finished.add(c);
  }
  const before = finished.size;

  for (const metric of metrics) {
    if (outOfTime()) break;
    const periods = metric.instant ? instants : durations;
    let written = 0;
    for (const period of periods) {
      if (outOfTime()) break;
      if (finished.has(`${metric.key}|${period}`)) continue;
      const frames = [];
      let periodFailed = false;
      for (const qualified of metric.concepts) {
        const [taxonomy, concept] = qualified.split(':');
        try {
          // eslint-disable-next-line no-await-in-loop
          const data = await getFrame(taxonomy, concept, metric.unit, period);
          frames.push({ concept: qualified, data });
          conceptHits[qualified] = (conceptHits[qualified] || 0) + (data?.data?.length || 0);
        } catch (e) {
          // 404 = nobody reported that concept for that period; not an error.
          if (!/ 404 /.test(` ${e?.message} `)) {
            errors.push(`${qualified} ${period}: ${e?.message || e}`);
            periodFailed = true;
          }
          conceptHits[qualified] = conceptHits[qualified] || 0;
        }
      }
      const picked = pickFirstConcept(frames);
      const rows = [];
      /* The successor's own fact for a frame wins over its predecessor's. */
      const direct = new Set([...picked.values()].map((p) => tickers.get(p.cik)).filter(Boolean));
      for (const p of picked.values()) {
        const hit = tickerForFact(p.cik, p.end, tickers, successions);
        if (!hit) continue;
        if (hit.via === 'predecessor' && direct.has(hit.ticker)) continue;
        const ticker = hit.ticker;
        if (!inTickerScope(scope, ticker)) continue;
        perTicker[ticker] = (perTicker[ticker] || 0) + 1;
        if (hit.via === 'predecessor') predecessorRows[ticker] = (predecessorRows[ticker] || 0) + 1;
        rows.push({
          cik: p.cik,
          concept: metric.key,
          frame: period,
          ticker,
          entity_name: p.entityName,
          period_type: periodTypeOf(period),
          period_end: p.end,
          value: p.val,
          unit: metric.unit,
          taxonomy_concept: p.concept,
          accession_no: p.accn,
          synced_at: new Date().toISOString(),
        });
      }
      for (let i = 0; i < rows.length; i += CHUNK) {
        // eslint-disable-next-line no-await-in-loop
        const { error } = await admin
          .from('sec_fundamentals')
          .upsert(rows.slice(i, i + CHUNK), { onConflict: 'cik,concept,frame' });
        if (error) {
          errors.push(`${metric.key} ${period}: ${error.message}`);
          periodFailed = true;
          break;
        }
        written += Math.min(CHUNK, rows.length - i);
      }
      if (!periodFailed) finished.add(`${metric.key}|${period}`);
    }
    perMetric[metric.key] = written;
  }

  const completion = completionReport(requested, finished, errors.length);
  /* A ticker-scoped backfill records its outcome for the dispatcher's gates; "done" only when
     every requested metric-period finished with no error. */
  if (progressJob) {
    const job = progressJob;
    const { error: pErr } = await admin.from('ingest_progress').upsert(
      {
        job,
        status: completion.complete ? 'done' : 'partial',
        detail: {
          requested: completion.requested,
          finished: completion.finished,
          done: scope instanceof Set ? undefined : [...finished],
          resumed_from: before,
          rows_per_metric: perMetric,
          unfinished: completion.unfinished.slice(0, 200),
          errors: errors.slice(0, 20),
          rows_per_ticker: scope instanceof Set ? perTicker : undefined,
          predecessor_rows: predecessorRows,
          started_at: new Date(started).toISOString(),
          out_of_time: outOfTime(),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'job' },
    );
    if (pErr) errors.push(`progress: ${pErr.message}`);
  }

  const total = Object.values(perMetric).reduce((s, n) => s + n, 0);
  if (total) {
    revalidateTag('titans', { expire: 0 });
    revalidateTag('hubs', { expire: 0 });
  }

  return NextResponse.json({
    ok: errors.length === 0 && (!backfill || completion.complete),
    completion: {
      requested: completion.requested,
      finished: completion.finished,
      complete: completion.complete,
      unfinished: completion.unfinished.slice(0, 50),
    },
    periods: { durations, instants },
    rows_per_metric: perMetric,
    ticker_scope: scope ? { tickers: [...scope], rows: perTicker } : 'all',
    concept_points: conceptHits,
    predecessor_mapping: mapPredecessors
      ? { successions: successions.size, rows: predecessorRows }
      : 'off',
    sec_requests: secRequestCount(),
    errors: errors.slice(0, 20),
  });
}

export const GET = cronRoute('ingest-fundamentals', run, { ttlSeconds: 360 });
