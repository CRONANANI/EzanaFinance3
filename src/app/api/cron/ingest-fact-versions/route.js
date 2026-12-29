import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { disclosureTickers } from '@/lib/disclosures/filings';
import { governmentTickers } from '@/lib/disclosures/government-revenue';
import { FACT_VERSIONS, versionsOf } from '@/lib/sec/fact-versions';
import { getCompanyFacts } from '@/lib/sec/xbrl';
import { getSubmissions, getTickerMap, secRequestCount } from '@/lib/sec-edgar';

/**
 * GET /api/cron/ingest-fact-versions[?tickers=NVDA,AMD]
 *
 * Phase VII (Dec 29 2026): each reported figure as first published, and each later change, with the day it was
 * filed (docs/security/sql/17). One request a company, for the companies whose filings are read already.
 *
 * Resumable: a company read in the last 30 days is not read again (ingest_progress). Writing the same versions
 * twice changes nothing. Without the table nothing is fetched.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const RUN_BUDGET_MS = 220_000;
const JOB = 'fact-versions';
const FRESH_MS = 30 * 864e5;

async function run(request) {
  const started = Date.now();
  const left = () => RUN_BUDGET_MS - (Date.now() - started);
  const only = (new URL(request.url).searchParams.get('tickers') || '')
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);
  const admin = getAdminClient();
  const { error: gone } = await admin.from('company_fact_versions').select('cik').limit(1);
  if (gone) {
    const absent = ['42P01', 'PGRST205'].includes(gone.code);
    return NextResponse.json(
      absent
        ? { ok: true, skipped: true, reason: 'SQL 17 has not been run' }
        : { ok: false, error: gone.message },
      { status: absent ? 200 : 500 },
    );
  }
  const { data: before } = await admin
    .from('ingest_progress')
    .select('detail')
    .eq('job', JOB)
    .maybeSingle();
  const readAt = before?.detail?.version === FACT_VERSIONS ? { ...before.detail.read_at } : {};
  const cikOf = new Map();
  for (const row of Object.values((await getTickerMap()) || {}))
    if (row?.ticker && !cikOf.has(row.ticker))
      cikOf.set(String(row.ticker).toUpperCase(), String(row.cik_str));
  const all = (
    only.length ? only : [...new Set([...disclosureTickers(), ...governmentTickers()])]
  ).filter((t) => cikOf.has(t));
  const due = all
    .filter((t) => only.length || !(Date.now() - Date.parse(readAt[t]) < FRESH_MS))
    .sort((a, b) => String(readAt[a] || '').localeCompare(String(readAt[b] || '')));
  const errors = [];
  let companies = 0;
  let written = 0;
  let changed = 0;
  for (const ticker of due) {
    if (left() < 20_000) break;
    const cik = cikOf.get(ticker);
    try {
      // eslint-disable-next-line no-await-in-loop
      const [facts, list] = await Promise.all([
        getCompanyFacts(cik),
        getSubmissions(cik).catch(() => null),
      ]);
      /* When the SEC accepted each recent filing, to the second. Older ones keep the day only. */
      const recent = list?.filings?.recent;
      const accepted = new Map(
        (recent?.accessionNumber || []).map((a, i) => [a, recent.acceptanceDateTime?.[i] || null]),
      );
      const rows = versionsOf(facts)
        /* A figure dated before its own period ended is a mistake in the filing, and is not kept. */
        .filter((r) => r.filed_at >= r.period_end)
        .map((r) => ({
          ...r,
          cik,
          ticker,
          accepted_at: accepted.get(r.accession_no) || null,
        }));
      for (let i = 0; i < rows.length; i += 500) {
        // eslint-disable-next-line no-await-in-loop
        const { error } = await admin.from('company_fact_versions').upsert(rows.slice(i, i + 500), {
          onConflict: 'cik,concept,period_type,period_start,period_end,version',
        });
        if (error) throw new Error(error.message);
      }
      readAt[ticker] = new Date().toISOString();
      companies += 1;
      written += rows.length;
      changed += rows.filter((r) => r.version > 1).length;
    } catch (e) {
      errors.push(`${ticker}: ${e?.message || e}`);
    }
  }
  const done = all.filter((t) => readAt[t]).length;
  if (!only.length)
    await admin.from('ingest_progress').upsert(
      {
        job: JOB,
        status: done === all.length ? 'done' : 'partial',
        detail: {
          version: FACT_VERSIONS,
          requested: all.length,
          finished: done,
          read_at: readAt,
          errors: errors.slice(0, 20),
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'job' },
    );
  return NextResponse.json({
    ok: errors.length === 0,
    companies,
    left: all.length - done,
    versions: written,
    changed_later: changed,
    sec_requests: secRequestCount(),
    errors: errors.slice(0, 20),
  });
}

export const GET = cronRoute('ingest-fact-versions', run, { ttlSeconds: 330 });
