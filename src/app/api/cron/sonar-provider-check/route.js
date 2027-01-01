import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { readProvider } from '@/lib/sonar/engine/provider';
import { getCompanyFacts } from '@/lib/sec/xbrl';
import { buildCikTickerIndex, getTickerMap } from '@/lib/sec-edgar';
import { CHECKS, shapeOf } from '@/lib/sonar/valuation/provider-check';

/**
 * GET /api/cron/sonar-provider-check (Dec 31 2026), once a day.
 *
 * Asks the market-data provider for each record a valuation needs, for a company it has long covered and for
 * ones that listed recently, and keeps what came back: answered, empty, not in the plan, limited, late. So
 * "no data" has a reason a person can read. About 40 ordinary requests within the plan; no model is called.
 * The result is the `provider-check` row of ingest_progress, which only the service role can read.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

async function run() {
  const admin = getAdminClient();
  const results = [];
  const queue = [...CHECKS];
  const worker = async () => {
    while (queue.length) {
      const c = queue.shift();
      // eslint-disable-next-line no-await-in-loop -- three at a time
      const r = await readProvider(c.path, c.params, 8000, { fresh: true });
      results.push({
        subject: c.subject,
        path: c.path,
        outcome: r.outcome,
        status: r.status,
        ...shapeOf(r.data),
      });
    }
  };
  await Promise.all([worker(), worker(), worker()]);

  /* What the company itself has filed, as figures: a new listing has none before its first report. */
  const filed = [];
  try {
    const cikOf = new Map();
    for (const [cik, ticker] of buildCikTickerIndex(await getTickerMap()))
      cikOf.set(String(ticker).toUpperCase(), cik);
    for (const t of new Set(CHECKS.map((c) => c.subject).filter((x) => /^[A-Z.]+$/.test(x)))) {
      const cik = cikOf.get(t);
      if (!cik) {
        filed.push({ subject: t, cik: null });
        continue;
      }
      try {
        // eslint-disable-next-line no-await-in-loop -- the SEC's own pace
        const facts = await getCompanyFacts(cik);
        const gaap = facts?.facts?.['us-gaap'] || {};
        const revenue = Object.entries(gaap).filter(([k]) => /^Revenue/.test(k));
        filed.push({
          subject: t,
          cik: String(cik),
          concepts: Object.keys(gaap).length,
          revenue: revenue.map(([k, v]) => {
            const rows = Object.values(v.units || {}).flat();
            return {
              concept: k,
              rows: rows.length,
              newest: rows
                .map((x) => x.end)
                .sort()
                .at(-1),
            };
          }),
        });
      } catch (e) {
        filed.push({ subject: t, cik: String(cik), error: String(e?.message || e).slice(0, 120) });
      }
    }
  } catch (e) {
    filed.push({ error: String(e?.message || e).slice(0, 120) });
  }

  const bad = results.filter((r) => !['ok', 'empty'].includes(r.outcome));
  const { error } = await admin.from('ingest_progress').upsert(
    {
      job: 'provider-check',
      status: bad.length ? 'partial' : 'done',
      detail: { at: new Date().toISOString(), results, filed },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'job' },
  );
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({
    ok: true,
    rowsRead: results.length,
    rowsWritten: 1,
    refused: bad.map((r) => `${r.subject} ${r.path}: ${r.outcome}`).slice(0, 12),
  });
}

export const GET = cronRoute('sonar-provider-check', run, { ttlSeconds: 150 });
