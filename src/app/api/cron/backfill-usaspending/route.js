import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { fyWindow, isPlausibleAward, tickerForRecipient, parseIsoYmd } from '@/lib/usaspending';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import {
  advanceWindow,
  finalStatus,
  reconcileWindow,
  windowKey,
} from '@/lib/contractors/award-backfill';
import { federalFiscalYearOf } from '@/lib/contractors/transactions';

/**
 * Resumable historical backfill of federal contract awards, FY2008 to the current FY, from
 * USAspending into public.usaspending_contract_awards. Separate from the
 * incremental cron (ingest-usaspending). Bearer cron secret (cronRoute).
 *
 *   Phase 0, measure (no award rows; the counts are recorded in ingest_progress):
 *     GET /api/cron/backfill-usaspending?mode=count
 *     → per-FY contract counts + 15-year total (for volume/storage sign-off).
 *
 *   Backfill — bounded, resumable:
 *     GET /api/cron/backfill-usaspending?maxPages=25
 *     → processes up to maxPages pages from the checkpoint and returns progress.
 *       Re-invoke until { done: true }. Idempotent (upsert on generated_award_id).
 *
 *   A fiscal-year range, with its own checkpoint (job backfill-usaspending:fy2026-2026):
 *     GET /api/cron/backfill-usaspending?startFy=2026&endFy=2026&maxPages=25
 *     → the same walk over just those years. Used to re-pull rows ingested
 *       before recipient_id was requested, so they pick it up on upsert.
 *
 * USAspending caps spending_by_award pagination at page*limit <= 10,000, so each
 * FY is sub-windowed BY MONTH; a window that still reaches the cap is split in half
 * by date and both halves are walked (Sonar 6.5.2 final activation); a single day
 * that still reaches it is recorded in detail.gaps. Every exhausted window is
 * reconciled against spending_by_award_count (?reconcile=0 turns that off), and the
 * job is "done" only when every window reconciled with no gaps; otherwise
 * "paginated" or "done_with_gaps" (see src/lib/contractors/award-backfill.js).
 * Nothing is fabricated; invalid records are skipped with reasons; DB CHECK
 * constraints are unchanged.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const SEARCH_URL = 'https://api.usaspending.gov/api/v2/search/spending_by_award/';
const COUNT_URL = 'https://api.usaspending.gov/api/v2/search/spending_by_award_count/';
const TABLE = 'usaspending_contract_awards';
const PROGRESS = 'ingest_progress';
const JOB = 'backfill-usaspending';
const COUNT_JOB = 'backfill-usaspending:count';

const START_FY = 2008;
/* The current federal fiscal year (FY2027 from Oct 1 2026); it was hardcoded to 2026, so a
   full walk never reached the current year. */
const END_FY = federalFiscalYearOf(new Date().toISOString()) || 2026;
const PAGE_LIMIT = 100; // API max page size
const MAX_PAGE_INDEX = 100; // API hard cap: page*limit <= 10,000
const MAX_PAGES_DEFAULT = 25;
const UPSERT_BATCH = 100;
const FETCH_TIMEOUT_MS = 20000;
const POLITE_DELAY_MS = 250;
const MAX_RETRIES = 4;
const RUN_BUDGET_MS = 240000; // stop cleanly before maxDuration

const FIELDS = [
  'Award ID',
  'Recipient Name',
  'recipient_id',
  'Award Amount',
  'Awarding Agency',
  'Awarding Sub Agency',
  'Funding Agency',
  'Start Date',
  'Award Type',
];

const pad2 = (n) => String(n).padStart(2, '0');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const generatedId = (r) =>
  r.generated_internal_id || (r.internal_id != null ? String(r.internal_id) : '');

/** POST with timeout + retry/backoff on 429/5xx/network. */
async function postJson(url, body) {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        if (attempt < MAX_RETRIES) {
          await sleep(500 * 2 ** attempt); // 0.5s, 1s, 2s, 4s
          continue;
        }
        return { ok: false, status: res.status, json: null };
      }
      if (!res.ok) return { ok: false, status: res.status, json: null };
      return { ok: true, status: res.status, json: await res.json() };
    } catch (err) {
      clearTimeout(timer);
      if (attempt < MAX_RETRIES) {
        await sleep(500 * 2 ** attempt);
        continue;
      }
      return { ok: false, status: 0, json: null, error: err?.message };
    }
  }
  return { ok: false, status: 0, json: null };
}

const filtersFor = (start_date, end_date) => ({
  award_type_codes: ['A', 'B', 'C', 'D'],
  time_period: [{ start_date, end_date }],
});

/** Calendar window for month `i` (0=Oct(y-1) … 11=Sep(y)) of FY `fyEndYear`,
 *  clamped to today; returns null for a month entirely in the future. */
function monthWindow(fyEndYear, i, now = new Date()) {
  const monthIdx0 = (9 + i) % 12; // 9 = Oct
  const calYear = i <= 2 ? fyEndYear - 1 : fyEndYear;
  const start = `${calYear}-${pad2(monthIdx0 + 1)}-01`;
  const lastDay = new Date(Date.UTC(calYear, monthIdx0 + 1, 0)).getUTCDate();
  const monthEnd = `${calYear}-${pad2(monthIdx0 + 1)}-${pad2(lastDay)}`;
  const today = `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
  if (start > today) return null;
  return { start_date: start, end_date: monthEnd < today ? monthEnd : today };
}

// Phase 0: measure only; no award rows, one ingest_progress metadata row
async function countMode() {
  const perFy = [];
  let total = 0;
  for (let y = START_FY; y <= END_FY; y++) {
    const w = fyWindow(y);
    // eslint-disable-next-line no-await-in-loop
    const { ok, json, status } = await postJson(COUNT_URL, {
      filters: filtersFor(w.start_date, w.end_date),
    });
    const count = ok ? Number(json?.results?.contracts ?? 0) : null;
    perFy.push({
      fiscal_year: y,
      partial: w.partial || false,
      count,
      error: ok ? null : `http ${status}`,
    });
    if (count) total += count;
    // eslint-disable-next-line no-await-in-loop
    await sleep(POLITE_DELAY_MS);
  }
  const anomalies = perFy
    .filter((r) => r.count != null && r.count < 1000)
    .map((r) => r.fiscal_year);
  /* Sonar 6.5.2 final activation: the count is recorded (metadata only, no award rows) so the
     award-pilot gate can size the backfill from it. "done" only when every year counted. */
  const failedYears = perFy.filter((r) => r.count == null).map((r) => r.fiscal_year);
  try {
    await getAdminClient()
      .from(PROGRESS)
      .upsert(
        {
          job: COUNT_JOB,
          status: failedYears.length ? 'failed' : 'done',
          detail: { perFy, total_contracts: total, failed_years: failedYears, anomalies },
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'job' },
      );
  } catch {
    /* the response still carries the counts */
  }
  return NextResponse.json({
    count_recorded_as: COUNT_JOB,
    mode: 'count',
    window: `FY${START_FY}-FY${END_FY}`,
    perFy,
    total_contracts: total,
    note: 'Contract awards (types A/B/C/D) per fiscal year. No rows written.',
    anomalies_low_count: anomalies,
  });
}

// ── Validate + shape one API record into a table row (or null) ──────────────
function toRow(r, fyEndYear, nowYear, syncedAt, reasons) {
  const gid = generatedId(r);
  const recipient = String(r['Recipient Name'] || '').trim();
  if (!gid) return bump(reasons, 'missing_id');
  if (!recipient) return bump(reasons, 'missing_recipient');
  if (!isPlausibleAward(r, nowYear)) return bump(reasons, 'implausible_award');
  const d = parseIsoYmd(r['Start Date']);
  const sym = tickerForRecipient(recipient);
  return {
    generated_award_id: gid,
    award_id_piid: r['Award ID'] || null,
    recipient_name: recipient,
    recipient_id: typeof r.recipient_id === 'string' && r.recipient_id ? r.recipient_id : null,
    award_amount: Number(r['Award Amount']),
    awarding_agency: r['Awarding Agency'] || null,
    awarding_sub_agency: r['Awarding Sub Agency'] || null,
    funding_agency: r['Funding Agency'] || null,
    action_date: `${d.y}-${pad2(d.mo)}-${pad2(d.d)}`,
    award_type: r['Award Type'] || null,
    ticker: sym === '–' ? null : sym,
    fiscal_year: fyEndYear,
    raw: r,
    synced_at: syncedAt,
  };
}
function bump(reasons, key) {
  reasons[key] = (reasons[key] || 0) + 1;
  return null;
}

async function run(request) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get('mode') === 'count') {
    try {
      return await countMode();
    } catch (err) {
      return NextResponse.json(
        { mode: 'count', error: err?.message || 'count failed' },
        { status: 500 },
      );
    }
  }

  const maxPages = Math.min(
    Math.max(Number(searchParams.get('maxPages')) || MAX_PAGES_DEFAULT, 1),
    200,
  );
  const fyParam = (k, dflt) => {
    const n = Number(searchParams.get(k));
    return Number.isInteger(n) && n >= START_FY && n <= END_FY ? n : dflt;
  };
  const startFy = fyParam('startFy', START_FY);
  const endFy = Math.max(startFy, fyParam('endFy', END_FY));
  const ranged = startFy !== START_FY || endFy !== END_FY;
  const job = ranged ? `${JOB}:fy${startFy}-${endFy}` : JOB;
  const admin = getAdminClient();
  const syncedAt = new Date().toISOString();
  const nowYear = new Date().getUTCFullYear();

  // Resume from checkpoint (or start at FY2008, month 0, page 1).
  const { data: ck } = await admin.from(PROGRESS).select('*').eq('job', job).maybeSingle();
  let fy = ck?.fiscal_year || startFy;
  let month = ck?.sub_window || 0;
  let page = ck?.page || 1;
  const prior = ck?.detail || {};
  const reasons = { ...(prior.reasons || {}) };
  let slice = prior.slice || null; // current sub-window of the month, null = whole month
  let pending = Array.isArray(prior.pending) ? [...prior.pending] : [];
  const windows = { ...(prior.windows || {}) };
  const gaps = Array.isArray(prior.gaps) ? [...prior.gaps] : [];
  const reconcile = searchParams.get('reconcile') !== '0';
  const startedAt = Date.now();

  let pagesDone = 0;
  let requests = 0;
  let ingested = 0;
  let skipped = 0;
  const errors = [];
  let haltStatus = null; // 'unavailable' | 'failed' when the run stops on an error

  const advanceMonth = () => {
    month += 1;
    if (month > 11) {
      fy += 1;
      month = 0;
    }
  };

  while (pagesDone < maxPages && fy <= endFy && Date.now() - startedAt < RUN_BUDGET_MS) {
    const monthWin = monthWindow(fy, month);
    if (!monthWin) {
      // Month in the future → this FY is complete; advance.
      fy += 1;
      month = 0;
      page = 1;
      slice = null;
      pending = [];
      continue;
    }
    const win = slice || monthWin;
    const key = windowKey(win);

    const body = {
      subawards: false,
      limit: PAGE_LIMIT,
      page,
      order: 'desc',
      sort: 'Award Amount',
      filters: filtersFor(win.start_date, win.end_date),
      fields: FIELDS,
    };
    // eslint-disable-next-line no-await-in-loop
    const { ok, status, json } = await postJson(SEARCH_URL, body);
    requests += 1;
    if (!ok) {
      // Persist checkpoint AS-IS and stop; the next invocation retries this page.
      errors.push(`fy${fy} ${key} p${page}: http ${status}`);
      haltStatus = status === 0 || status === 429 || status >= 500 ? 'unavailable' : 'failed';
      break;
    }

    const results = Array.isArray(json?.results) ? json.results : [];
    const rows = [];
    for (const r of results) {
      const row = toRow(r, fy, nowYear, syncedAt, reasons);
      if (row) rows.push(row);
      else skipped += 1;
    }
    let upsertFailed = false;
    for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
      const batch = rows.slice(i, i + UPSERT_BATCH);
      // eslint-disable-next-line no-await-in-loop
      const { error } = await admin.from(TABLE).upsert(batch, { onConflict: 'generated_award_id' });
      if (error) {
        errors.push(`upsert fy${fy} ${key} p${page}: ${error.message}`);
        upsertFailed = true;
      } else ingested += batch.length;
    }
    if (upsertFailed) {
      // Do not advance past a page whose rows were not stored.
      haltStatus = 'failed';
      break;
    }

    pagesDone += 1;
    const w = windows[key] || { seen: 0, state: 'running' };
    w.seen = (w.seen || 0) + results.length;
    windows[key] = w;

    const step = advanceWindow({
      page,
      resultsLen: results.length,
      hasNext: json?.page_metadata?.hasNext === true,
      pageLimit: PAGE_LIMIT,
      maxPageIndex: MAX_PAGE_INDEX,
      win,
      pending,
    });
    if (step.action === 'window_done') {
      let expected = null;
      if (reconcile) {
        // eslint-disable-next-line no-await-in-loop
        const c = await postJson(COUNT_URL, { filters: filtersFor(win.start_date, win.end_date) });
        requests += 1;
        expected = c.ok ? Number(c.json?.results?.contracts ?? 0) : null;
      }
      windows[key] = { ...reconcileWindow(w.seen, expected) };
    } else if (step.action === 'split') {
      windows[key] = { seen: w.seen, state: 'split' };
      reasons.window_split = (reasons.window_split || 0) + 1;
    } else if (step.action === 'gap') {
      windows[key] = { seen: w.seen, state: 'capped' };
      gaps.push(key);
      reasons.window_capped = (reasons.window_capped || 0) + 1;
      errors.push(`${key}: single-day window reaches the 10k page cap, recorded as a gap`);
    }
    page = step.page;
    pending = step.pending;
    if (step.action === 'next_page') {
      // stay in the same window
    } else if (step.slice) {
      slice = step.slice;
    } else {
      slice = null;
      advanceMonth();
    }
    // eslint-disable-next-line no-await-in-loop
    await sleep(POLITE_DELAY_MS);
  }

  // The hub's contract-award linkage reads a materialized copy of resolved awards.
  if (ingested) {
    const { error: mvErr } = await admin.rpc('refresh_contract_award_tickers');
    if (mvErr) errors.push(`refresh awards mv: ${mvErr.message}`);
  }

  const done = fy > endFy;
  const status = done ? finalStatus({ gaps, windows }) : haltStatus || 'running';
  const { error: ckErr } = await admin.from(PROGRESS).upsert(
    {
      job,
      fiscal_year: done ? endFy : fy,
      sub_window: done ? 11 : month,
      page: done ? 1 : page,
      status,
      detail: {
        reasons,
        fy_range: [startFy, endFy],
        slice: done ? null : slice,
        pending: done ? [] : pending,
        windows,
        gaps,
        last_run_ingested: ingested,
        last_run_skipped: skipped,
        last_run_requests: requests,
        last_errors: errors.slice(0, 10),
      },
      updated_at: syncedAt,
    },
    { onConflict: 'job' },
  );
  if (ckErr) errors.push(`checkpoint: ${ckErr.message}`);

  return NextResponse.json({
    done,
    status,
    job,
    window: `FY${startFy}-FY${endFy}`,
    cursor: { fiscal_year: fy, month, page, slice },
    pages_done: pagesDone,
    usaspending_requests: requests,
    ingested,
    /* Not `skipped`: cronRunOutcome reads a truthy `skipped` as "the run was skipped", which
       logged the Nov 29 2026 pilot runs as skipped although they stored ~2,500 rows each. */
    records_skipped: skipped,
    rowsWritten: ingested,
    reasons,
    gaps: gaps.length,
    errors: errors.slice(0, 20),
  });
}

export const GET = cronRoute('backfill-usaspending', run, { ttlSeconds: 360 });
