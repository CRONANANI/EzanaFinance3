import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { disclosureTickers } from '@/lib/disclosures/filings';
import { governmentTickers } from '@/lib/disclosures/government-revenue';
import { filingsToRead, readRelease, readReport, submissionsOf } from '@/lib/filings/read';
import { notThere, saveRead } from '@/lib/filings/store';
import { getTickerMap, secRequestCount } from '@/lib/sec-edgar';

/**
 * GET /api/cron/ingest-company-outlook[?tickers=NVDA,AMD]
 *
 * Phase VI-B (Dec 28 2026): management guidance from results releases (Form 8-K item 2.02, exhibit 99.1), and
 * segments, debt repayments and the fiscal calendar from the figures tagged in the latest 10-K and 10-Q. By
 * rule, without a model. Covers the companies whose disclosures are read already.
 *
 * Resumable: a filing is read once (company_outlook_reads) and a failed one stays unread for the next run.
 * Needs docs/security/sql/16. Without it nothing is fetched. Bounded by time and by MAX_FILINGS.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const RUN_BUDGET_MS = 220_000;
const MAX_FILINGS = 60;

async function run(request) {
  const started = Date.now();
  const left = () => RUN_BUDGET_MS - (Date.now() - started);
  const only = (new URL(request.url).searchParams.get('tickers') || '')
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  const admin = getAdminClient();
  const { data: seen, error: missing } = await admin
    .from('company_outlook_reads')
    .select('accession_no')
    .limit(10_000);
  if (missing)
    return NextResponse.json(
      notThere(missing)
        ? { ok: true, skipped: true, reason: 'SQL 16 has not been run' }
        : { ok: false, error: missing.message },
      { status: notThere(missing) ? 200 : 500 },
    );
  const done = new Set(seen.map((x) => x.accession_no));
  const map = await getTickerMap();
  const cikOf = new Map();
  for (const row of Object.values(map || {}))
    if (row?.ticker && !cikOf.has(row.ticker))
      cikOf.set(String(row.ticker).toUpperCase(), String(row.cik_str));

  let tickers = only.length ? only : [...new Set([...disclosureTickers(), ...governmentTickers()])];
  if (!only.length && tickers.length) {
    /* A different start each run, so a run that stops early does not always leave out the same companies. */
    const s = Math.floor(Date.now() / (6 * 36e5)) % tickers.length;
    tickers = [...tickers.slice(s), ...tickers.slice(0, s)];
  }
  const errors = [];
  const rejected = [];
  const stats = { companies: 0, releases: 0, reports: 0, guidance: 0, unresolved: 0, facts: 0 };
  for (const ticker of tickers) {
    if (left() < 30_000 || stats.releases + stats.reports >= MAX_FILINGS) break;
    const cik = cikOf.get(ticker);
    if (!cik) continue;
    let todo = [];
    try {
      // eslint-disable-next-line no-await-in-loop
      todo = filingsToRead(await submissionsOf(cik)).filter((f) => !done.has(f.accession));
    } catch (e) {
      errors.push(`${ticker} filing list: ${e?.message || e}`);
      continue;
    }
    if (todo.length) stats.companies += 1;
    for (const filing of todo) {
      if (left() < 25_000 || stats.releases + stats.reports >= MAX_FILINGS) break;
      try {
        // eslint-disable-next-line no-await-in-loop
        const got = await (filing.kind === 'release' ? readRelease : readReport)(filing, cik);
        // eslint-disable-next-line no-await-in-loop
        const refused = await saveRead(admin, { ticker, cik, filing, got });
        for (const r of refused)
          rejected.push(`${ticker} ${filing.accession} ${r.metric} ${r.period || ''}: ${r.why}`);
        done.add(filing.accession);
        if (filing.kind === 'release') {
          stats.releases += 1;
          stats.guidance += got.rows.filter((r) => r.resolved).length;
          stats.unresolved += got.rows.filter((r) => !r.resolved).length;
        } else {
          stats.reports += 1;
          stats.facts += got.facts.length;
        }
      } catch (e) {
        errors.push(`${ticker} ${filing.accession}: ${e?.message || e}`);
      }
    }
  }
  return NextResponse.json({
    /* A filing that failed is read again next run. Work that was saved makes the run partial, not failed. */
    ok: errors.length === 0 || stats.releases + stats.reports > 0,
    ...stats,
    rejected: rejected.slice(0, 20),
    sec_requests: secRequestCount(),
    errors: [...errors, ...rejected.map((r) => `row refused: ${r}`)].slice(0, 20),
  });
}

export const GET = cronRoute('ingest-company-outlook', run, { ttlSeconds: 330 });
