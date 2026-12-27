/**
 * Readiness check (reliability audit P3). The database decides the status
 * (3 s timeout); external providers are reported but never turn the answer
 * into a 503, so an upstream outage does not page anyone about Ezana.
 * Anonymous callers get the status only; operators get the breakdown.
 */
import { getAdminClient } from '@/lib/supabase';
import { empireStatus, empireWarnings } from '@/lib/health/empire-status';
import { DIMENSION_SET, MIN_DIMENSIONS } from '@/lib/empire/dimension-set';
import { chooseSnapshotYear } from '@/lib/empire/snapshot-year';
import { contextSecretState } from '@/lib/app-context/token';

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function checkDatabase() {
  const t0 = Date.now();
  try {
    const { error } = await withTimeout(
      getAdminClient().from('profiles').select('id', { head: true, count: 'planned' }).limit(1),
      3000,
    );
    return { status: error ? 'unhealthy' : 'healthy', ms: Date.now() - t0 };
  } catch (e) {
    return { status: 'unhealthy', ms: Date.now() - t0, error: e.message };
  }
}

async function checkFinnhub() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return { status: 'skipped' };
  try {
    /* The key goes in a header, never the URL (URLs end up in logs). */
    const res = await fetch('https://finnhub.io/api/v1/quote?symbol=SPY', {
      headers: { 'X-Finnhub-Token': key },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    return { status: res.ok ? 'healthy' : 'unhealthy' };
  } catch {
    return { status: 'unhealthy' };
  }
}

/* Informational: the Empire Rankings backbone (catalog seed + populated
   materialized view). Never turns readiness into a 503. */
async function checkEmpire() {
  try {
    const db = getAdminClient();
    const count = async (table) => {
      const { count: n, error } = await withTimeout(
        db.from(table).select('*', { head: true, count: 'exact' }),
        3000,
      );
      return error ? null : n;
    };
    const [dims, metricMap, countries, latest] = await Promise.all([
      count('empire_dimensions'),
      count('dimension_metric_map'),
      count('empire_countries'),
      withTimeout(
        db
          .from('country_dimension_scores_mat')
          .select('year')
          .order('year', { ascending: false })
          .limit(1),
        3000,
      ),
    ]);
    /* An unpopulated materialized view errors on read (55000). */
    const populated = !latest.error;
    const latestYear = Number(latest.data?.[0]?.year);

    /* Coverage monitor (phase 1): classified registry rows, the snapshot
       year the coverage policy picks and its eligible count, and the sync log.
       Each read is optional; a missing migration reads as null. */
    const [classifiedRes, candRes, runsRes, snapRes, wgiRes] = await Promise.all([
      withTimeout(
        db
          .from('empire_countries')
          .select('code', { head: true, count: 'exact' })
          .not('entity_type', 'is', null),
        3000,
      ).catch(() => ({ error: true })),
      withTimeout(
        db.rpc('empire_year_coverage', {
          p_dims: [...DIMENSION_SET],
          p_min_dims: MIN_DIMENSIONS,
          p_snapshot: null,
          p_years: 12,
        }),
        3000,
      )
        .then((r) =>
          r.error ? withTimeout(db.rpc('empire_snapshot_candidates', { p_years: 12 }), 3000) : r,
        )
        .catch(() => ({ error: true })),
      withTimeout(
        db
          .from('ingest_runs')
          .select('status, started_at')
          .eq('source', 'empire-sync')
          .order('started_at', { ascending: false })
          .limit(20),
        3000,
      ).catch(() => ({ error: true })),
      withTimeout(
        db
          .from('empire_snapshots')
          .select('id, observation_year, methodology_version, published_at')
          .eq('status', 'published')
          .limit(1),
        3000,
      ).catch(() => ({ error: true })),
      withTimeout(
        db
          .from('country_indicator_observations')
          .select('country_iso3', { head: true, count: 'exact' })
          .like('indicator_id', 'wgi_%'),
        3000,
      ).catch(() => ({ error: true })),
    ]);
    const snap = snapRes.error ? undefined : (snapRes.data?.[0] ?? null);
    const classified = classifiedRes.error ? null : classifiedRes.count;
    const policy = candRes.error ? null : chooseSnapshotYear(candRes.data);
    const chosen = policy?.candidates.find((c) => c.year === policy.year);
    const runs = runsRes.error ? [] : runsRes.data || [];
    const coverage = {
      classified,
      snapshotYear: policy?.year ?? null,
      newestYear: policy?.newestYear ?? null,
      eligible: chosen?.eligibleAll ?? null,
      scored: chosen?.countriesScored ?? null,
      liveDims: chosen?.liveDims ?? null,
      lastSync: runs[0] ? { status: runs[0].status, at: runs[0].started_at } : null,
      lastComplete: runs.find((r) => r.status === 'ok')?.started_at ?? null,
      eligibleSovereign: chosen?.eligibleSovereign ?? null,
      published:
        snap === undefined
          ? undefined
          : snap
            ? {
                id: snap.id,
                year: snap.observation_year,
                methodology: snap.methodology_version,
                at: snap.published_at,
              }
            : null,
      wgiObservations: wgiRes.error ? null : wgiRes.count,
    };
    return {
      status: empireStatus({ dims, metricMap, countries, populated, latestYear }),
      dims,
      metricMap,
      countries,
      populated,
      latestYear: Number.isFinite(latestYear) ? latestYear : null,
      coverage,
      warnings: empireWarnings(coverage),
    };
  } catch (e) {
    return { status: 'unknown', error: e.message };
  }
}

export async function readiness() {
  const [database, finnhub, empire] = await Promise.all([
    checkDatabase(),
    checkFinnhub(),
    checkEmpire(),
  ]);
  const ready = database.status === 'healthy';
  return {
    ready,
    body: {
      status: ready ? 'ok' : 'unavailable',
      timestamp: new Date().toISOString(),
      services: { database, providers: { finnhub }, data: { empire } },
      /* 'shared' = APP_CONTEXT_SECRET is not set yet (docs/security). Never the key itself. */
      security: { contextKey: contextSecretState() },
    },
  };
}

export const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };
