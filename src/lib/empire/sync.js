/**
 * @fileoverview
 * Empire backbone sync: registry -> provider observations -> country_scores_raw
 * -> refreshed score matview. Run by /api/cron/sync-empire-data.
 *
 * Phase 1 (Dec 19, 2026) changes, each fixing an audited defect:
 *   - Worldwide universe: every registered entity flagged `included` (219
 *     after the registry migration), not a fixed 60.
 *   - One metric, many dimensions: the old map kept ONE dimension per
 *     (metric, source), so a metric feeding two dimensions silently fed only
 *     the last. Observations now fan out to every mapped dimension.
 *   - No duplicate downloads: series the macro_indicators pipeline already
 *     stores worldwide (GDP, PPP GDP, GDP per capita PPP, real GDP growth;
 *     same World Bank WDI series, refreshed weekly) are read from it when
 *     fresh, not fetched a second time.
 *   - Honest completion: every indicator reports complete/partial/failed. A
 *     run is 'complete' only when every mapped indicator completed. The score
 *     matview is refreshed only after a complete run, CONCURRENTLY once the
 *     registry migration is applied, so a partial run never replaces the last
 *     good snapshot. (Upserts never delete rows.)
 *   - Bounded runs: incremental mode re-reads the last 8 years (the World Bank
 *     revises recent years); backfill mode (yearStart given) reaches further
 *     back. Indicators not started within the time budget are deferred and the
 *     next run starts with them (the checkpoint is kept in ingest_runs).
 *
 * Phase 1B (Dec 19, 2026): publication boundary. A complete run refreshes the
 * matview (now only a staging area) and then stages, validates and publishes
 * a snapshot (src/lib/empire/snapshot-publish.js). Readers serve only the
 * published snapshot, so a refresh in the middle of a multi-window backfill
 * never reaches a page: pass { publish: false } for every window but the last.
 *
 * Idempotent: upserts on (country_iso3, dimension_id, metric_id, year, source).
 */

import { getServerSupabase } from '@/lib/supabase/server';
import { readAllRows } from './paged-read';
import { worldBankFetcher, METRIC_REGISTRY } from './sources/world-bank';
import { stageAndPublish } from './snapshot-publish';

const INCREMENTAL_YEARS = 8;
const DEFAULT_BUDGET_MS = 230_000;
const UPSERT_CHUNK_SIZE = 1000;
const MACRO_FRESH_DAYS = 10;

/** Empire metrics whose World Bank series macro_indicators already holds. */
export const MACRO_REUSE = {
  gdp_current_usd: 'NY.GDP.MKTP.CD',
  gdp_ppp_current: 'NY.GDP.MKTP.PP.CD',
  gdp_per_capita_ppp: 'NY.GDP.PCAP.PP.CD',
  gdp_growth_annual: 'NY.GDP.MKTP.KD.ZG',
};

/**
 * metric_id -> [dimension_id, ...] for one source (pure; tested). A metric
 * mapped to several dimensions keeps all of them.
 */
export function dimensionsByMetric(mapRows, sourceId) {
  const out = new Map();
  for (const r of mapRows || []) {
    if (r.source !== sourceId) continue;
    if (!out.has(r.metric_id)) out.set(r.metric_id, []);
    const list = out.get(r.metric_id);
    if (!list.includes(r.dimension_id)) list.push(r.dimension_id);
  }
  return out;
}

/** Observations -> raw-table rows, one per mapped dimension (pure; tested). */
export function toRawRows(observations, dimsByMetric, sourceId) {
  const rows = [];
  const seen = new Set();
  for (const o of observations) {
    for (const dimensionId of dimsByMetric.get(o.metricId) || []) {
      const key = `${o.countryIso3}|${dimensionId}|${o.metricId}|${o.year}`;
      if (seen.has(key)) continue; // a provider repeating a row never doubles it
      seen.add(key);
      rows.push({
        country_iso3: o.countryIso3,
        dimension_id: dimensionId,
        metric_id: o.metricId,
        year: o.year,
        raw_value: o.rawValue,
        unit: o.unit ?? null,
        source: sourceId,
        source_series_id: o.sourceSeriesId ?? null,
      });
    }
  }
  return rows;
}

/** Run status from per-indicator results (pure; tested). */
export function runStatus(results) {
  if (!results.length) return 'complete';
  const done = results.filter((r) => r.complete).length;
  if (done === results.length) return 'complete';
  return done > 0 || results.some((r) => (r.rows ?? 0) > 0) ? 'partial' : 'failed';
}

/** Put the indicators left pending by the last run first (pure; tested). */
export function orderByCheckpoint(metricIds, pending) {
  const first = (pending || []).filter((m) => metricIds.includes(m));
  return [...first, ...metricIds.filter((m) => !first.includes(m))];
}

async function readCheckpoint(supabase) {
  try {
    const { data } = await supabase
      .from('ingest_runs')
      .select('validation, status')
      .eq('source', 'empire-sync')
      .order('started_at', { ascending: false })
      .limit(1);
    const v = data?.[0]?.validation;
    if (!v) return [];
    const parsed = JSON.parse(v);
    return Array.isArray(parsed?.pending) ? parsed.pending : [];
  } catch {
    return [];
  }
}

/** Fresh macro_indicators rows for the reusable series, or null if stale. */
async function readMacroReuse(supabase, metricIds, codes, yearStart, yearEnd) {
  const wanted = metricIds.filter((m) => MACRO_REUSE[m]);
  if (!wanted.length) return { observations: [], results: [], reused: [] };
  const observations = [];
  const results = [];
  const reused = [];
  const freshSince = new Date(Date.now() - MACRO_FRESH_DAYS * 86400_000).toISOString();
  for (const metricId of wanted) {
    const indicator = MACRO_REUSE[metricId];
    // eslint-disable-next-line no-await-in-loop
    const { data: fresh, error } = await supabase
      .from('macro_indicators')
      .select('fetched_at')
      .eq('indicator', indicator)
      .eq('source', 'world_bank')
      .gte('fetched_at', freshSince)
      .limit(1);
    if (error || !fresh?.length) continue; // stale or absent: fetch it instead
    // eslint-disable-next-line no-await-in-loop
    const rows = await readAllRows(
      supabase,
      'macro_indicators',
      'iso3, year, value',
      (q) =>
        q
          .eq('indicator', indicator)
          .eq('source', 'world_bank')
          .gte('year', yearStart)
          .lte('year', yearEnd)
          .order('iso3')
          .order('year'),
      { maxRows: 20000 },
    );
    const seen = new Set();
    for (const r of rows) {
      if (!codes.has(r.iso3) || r.value == null) continue;
      observations.push({
        countryIso3: r.iso3,
        metricId,
        year: r.year,
        rawValue: Number(r.value),
        unit: METRIC_REGISTRY[metricId].unit,
        sourceSeriesId: indicator,
      });
      seen.add(r.iso3);
    }
    reused.push(metricId);
    results.push({
      metricId,
      seriesId: indicator,
      via: 'macro_indicators',
      complete: true,
      rows: observations.filter((o) => o.metricId === metricId).length,
      countries: seen.size,
      error: null,
    });
  }
  return { observations, results, reused };
}

/**
 * @param {{ yearStart?: number, yearEnd?: number, budgetMs?: number,
 *   publish?: boolean, metricIds?: string[], countries?: string[] }} opts
 *   yearStart given = backfill; omitted = incremental (last 8 years).
 *   publish (default true): stage + validate + publish after a complete run.
 *   metricIds / countries: restrict the run (the live pilot); a restricted
 *   run never refreshes or publishes.
 */
export async function syncAllSources(opts = {}) {
  const startedAt = Date.now();
  const supabase = getServerSupabase();
  const currentYear = new Date().getUTCFullYear();
  const mode = opts.yearStart != null ? 'backfill' : 'incremental';
  const yearStart = opts.yearStart ?? currentYear - INCREMENTAL_YEARS;
  const yearEnd = opts.yearEnd ?? currentYear;
  const deadline = startedAt + (opts.budgetMs ?? DEFAULT_BUDGET_MS);

  // ─── 1. Registry ────────────────────────────────────────────────────────────
  const { data: registry, error: cErr } = await supabase.from('empire_countries').select('*');
  if (cErr) throw new Error(`[empire-sync] registry load failed: ${cErr.message}`);
  const universe = (registry ?? []).filter(
    (c) =>
      c.included !== false && c.entity_type !== 'regional_aggregate' && /^[A-Z]{3}$/.test(c.code),
  );
  const restrictCountries = Array.isArray(opts.countries) && opts.countries.length > 0;
  const codes = new Set(
    universe.map((c) => c.code).filter((c) => !restrictCountries || opts.countries.includes(c)),
  );
  if (codes.size === 0) return { ok: false, status: 'failed', error: 'no registered entities' };

  // ─── 2. Metric map ──────────────────────────────────────────────────────────
  const { data: mapRows, error: mErr } = await supabase
    .from('dimension_metric_map')
    .select('metric_id, source, dimension_id');
  if (mErr) throw new Error(`[empire-sync] metric map load failed: ${mErr.message}`);

  const source = worldBankFetcher.sourceId;
  const dimsByMetric = dimensionsByMetric(mapRows, source);
  const pending = await readCheckpoint(supabase);
  const restrictMetrics = Array.isArray(opts.metricIds) && opts.metricIds.length > 0;
  const allMetrics = [...dimsByMetric.keys()].sort();
  const metricIds = restrictMetrics
    ? allMetrics.filter((m) => opts.metricIds.includes(m))
    : orderByCheckpoint(allMetrics, pending);
  const restricted = restrictMetrics || restrictCountries;

  // ─── 3. Observations: reuse, then fetch the rest ────────────────────────────
  const macro = await readMacroReuse(supabase, metricIds, codes, yearStart, yearEnd);
  const toFetch = metricIds.filter((m) => !macro.reused.includes(m));
  const fetched = await worldBankFetcher.fetchDetailed(toFetch, {
    codes,
    yearStart,
    yearEnd,
    deadline,
  });
  const results = [...macro.results, ...fetched.results];
  const observations = [...macro.observations, ...fetched.observations];

  // ─── 4. Upsert ──────────────────────────────────────────────────────────────
  const rows = toRawRows(observations, dimsByMetric, source);
  let written = 0;
  const upsertErrors = [];
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK_SIZE) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK_SIZE);
    // eslint-disable-next-line no-await-in-loop
    const { error } = await supabase
      .from('country_scores_raw')
      .upsert(chunk, { onConflict: 'country_iso3,dimension_id,metric_id,year,source' });
    if (error) upsertErrors.push(error.message);
    else written += chunk.length;
  }

  let status = runStatus(results);
  if (upsertErrors.length) status = written > 0 ? 'partial' : 'failed';

  // ─── 5. Refresh the staging matview only after a complete, full run ─────────
  let refreshed = false;
  let refreshError = null;
  if (status === 'complete' && written > 0 && !restricted) {
    const { error } = await supabase.rpc('refresh_empire_scores_mat');
    if (error) refreshError = error.message;
    else refreshed = true;
  }

  // ─── 6. Stage, validate, publish (the publication boundary) ────────────────
  let publication = null;
  if (refreshed && opts.publish !== false) {
    const lastFetched = new Date().toISOString();
    publication = await stageAndPublish(supabase, {
      complete: true,
      sourceVintage: {
        world_bank: { last_fetched_at: lastFetched, years: [yearStart, yearEnd], mode },
        macro_indicators_reused: macro.reused,
      },
      universe: { registered: codes.size, countriesWithObservations: new Set(rows.map((r) => r.country_iso3)).size },
      notes: `empire-sync ${mode} ${yearStart}-${yearEnd}`,
    });
  }

  const left = results.filter((r) => !r.complete).map((r) => r.metricId);
  const countriesWithRows = new Set(rows.map((r) => r.country_iso3)).size;
  return {
    ok: status === 'complete' && !refreshError && !publication?.error,
    status,
    mode,
    years: [yearStart, yearEnd],
    registered: codes.size,
    countriesWithObservations: countriesWithRows,
    fetched: observations.length,
    rowsWritten: written,
    refreshed,
    refreshError,
    restricted,
    publication: publication
      ? {
          published: publication.published,
          snapshotId: publication.snapshotId ?? null,
          observationYear: publication.validation?.observationYear ?? null,
          eligibleSovereign: publication.validation?.eligibleSovereign ?? null,
          failedChecks: (publication.validation?.checks || []).filter((c) => !c.ok).map((c) => c.id),
          error: publication.error ?? null,
        }
      : null,
    indicators: results,
    errors: [
      ...upsertErrors.slice(0, 3),
      ...results
        .filter((r) => r.error)
        .map((r) => `${r.metricId}: ${r.error}`)
        .slice(0, 5),
      ...(refreshError ? [`refresh: ${refreshError}`] : []),
      ...(publication?.error ? [`publish: ${publication.error}`] : []),
    ],
    // Checkpoint read by the next run (ingest_runs.validation, 300 chars).
    validation: JSON.stringify({ pending: left }).slice(0, 300),
    elapsedMs: Date.now() - startedAt,
  };
}
