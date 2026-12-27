/**
 * The one server-side read of the Empire scoring backbone. Every Empire
 * surface reads through here (directly or via buildEmpireModel): the Global
 * Power Rankings dataset page, the OECD explorer's empire mode, Sonar's
 * country research and dossier, the Ezana API's empire.* endpoints and
 * /api/empire/scores. One snapshot year, one country universe, one score
 * direction, so the same country gets the same score and rank everywhere.
 *
 * What changed in phase 1 (Dec 19, 2026), each a confirmed production cause
 * of countries going missing:
 *   - Year: "the newest year with any score" chose 2025, when only 9 of 60
 *     countries met the composite coverage rule. The year now comes from the
 *     coverage-aware policy in src/lib/empire/snapshot-year.js.
 *   - Universe: the country list was "countries that have a score". It is now
 *     the whole registry (empire_countries, minus regional aggregates), so a
 *     country with no usable data still appears, unranked, with N/A.
 *   - Completeness: reads used .limit(20000)/.limit(40000), which PostgREST
 *     silently caps at 1,000 rows. They are now complete, counted, paged
 *     reads (src/lib/empire/paged-read.js) that fail rather than truncate.
 *
 * Phase 1B (Dec 19, 2026): readers serve the PUBLISHED SNAPSHOT
 * (empire_snapshots / empire_snapshot_scores, see
 * src/lib/empire/snapshot-publish.js), resolved once per request, so a page
 * never mixes two snapshots and never shows staged or partially ingested
 * scores. Each payload carries the snapshot id, observation year, methodology
 * version, source vintage and dimension set. Until the snapshot migration
 * (20261219150000) is applied, or while no snapshot is published, the store
 * falls back to the phase 1 read of the staging matview.
 *
 * HONESTY: live-only, no mock fallback. Any failure resolves `null`, the
 * surfaces render their "unavailable" state. Never throws.
 *
 * Returns a JSON-serializable snapshot:
 *   {
 *     year, yearPolicy: { policy, reason, newestYear, skipped, candidates },
 *     methodology: { version, compositeCoverage, scoreDirection },
 *     dimensions: [{ id, name, category, higher_is_better, display_order, has_data }],
 *     scores:     [{ iso3, dimensionId, score, contributing }],  // 0-100 STRENGTH
 *     countries:  [{ code, name, flag, iso2, entityType, sovereignRanking,
 *                    region, subregion, blocs, altNames }],
 *   }
 */
import { getServerSupabase } from '@/lib/supabase/server';
import {
  metricLabel,
  metricUnitLabel,
  metricDirection,
  dimensionShort,
} from '@/lib/empire-metric-directions';
import { readAllRows } from '@/lib/empire/paged-read';
import {
  chooseSnapshotYear,
  candidatesFromRows,
  COMPOSITE_COVERAGE,
} from '@/lib/empire/snapshot-year';
import { dimensionLabel } from '@/lib/empire/dimension-labels';
import { DIMENSION_SET, DIMENSION_SET_VERSION, MIN_DIMENSIONS } from '@/lib/empire/dimension-set';
import {
  METHODOLOGY_VERSION,
  readPublishedSnapshot,
  yearCoverage,
} from '@/lib/empire/snapshot-publish';

export { METHODOLOGY_VERSION };
const METRIC_MAX_AGE_YEARS = 6;
const CANDIDATE_YEARS = 12;

/* ── shared pieces ─────────────────────────────────────────────────────── */

/**
 * The snapshot year: the caller's year when given, else the coverage policy.
 * Uses the empire_snapshot_candidates() RPC; before that migration is applied
 * it computes the same candidates from the score matview (bounded, paged).
 */
export async function resolveEmpireYear(supabase, requestedYear = null) {
  if (Number.isInteger(requestedYear)) {
    return { year: requestedYear, policy: 'requested', reason: 'year requested by the caller' };
  }
  const rpc = await supabase.rpc('empire_snapshot_candidates', { p_years: CANDIDATE_YEARS });
  let candidates = null;
  if (!rpc.error && Array.isArray(rpc.data)) {
    candidates = rpc.data;
  } else {
    const { data: latest, error } = await supabase
      .from('country_dimension_scores_mat')
      .select('year')
      .order('year', { ascending: false })
      .limit(1);
    if (error) throw new Error(`year lookup: ${error.message}`);
    const newest = latest?.[0]?.year;
    if (newest == null) return null;
    const rows = await readAllRows(
      supabase,
      'country_dimension_scores_mat',
      'year, country_iso3, dimension_id',
      (q) =>
        q
          .gte('year', newest - CANDIDATE_YEARS + 1)
          .not('score', 'is', null)
          .order('year')
          .order('country_iso3')
          .order('dimension_id'),
      { maxRows: 80000 },
    );
    let sovereign = null;
    try {
      const reg = await readEmpireRegistry(supabase);
      sovereign = new Set(reg.filter((c) => c.sovereignRanking).map((c) => c.code));
    } catch {
      sovereign = null;
    }
    candidates = candidatesFromRows(rows, { sovereign });
  }
  return chooseSnapshotYear(candidates);
}

/**
 * The published snapshot as { row, policy } or null when none is published or
 * the snapshot tables are not installed. policy carries the year reasoning.
 */
export async function resolvePublishedSnapshot(supabase) {
  const { snapshot, available } = await readPublishedSnapshot(supabase);
  if (!available || !snapshot) return null;
  let candidates = snapshot.validation?.candidates ?? null;
  if (!Array.isArray(candidates)) {
    try {
      candidates = await yearCoverage(supabase, snapshot.id);
    } catch {
      candidates = [];
    }
  }
  const chosen = chooseSnapshotYear(candidates);
  const stored = snapshot.validation?.yearPolicy;
  return {
    row: snapshot,
    policy: {
      year: snapshot.observation_year,
      policy: snapshot.year_policy,
      reason: stored?.reason ?? chosen?.reason ?? 'published snapshot',
      newestYear: stored?.newestYear ?? chosen?.newestYear ?? snapshot.observation_year,
      skipped: stored?.skipped ?? chosen?.skipped ?? [],
      candidates: chosen?.candidates ?? [],
    },
  };
}

/** Public description of a snapshot row (no internals). */
export function snapshotMeta(row) {
  if (!row) return null;
  return {
    id: row.id,
    status: row.status,
    observationYear: row.observation_year,
    methodologyVersion: row.methodology_version,
    yearPolicy: row.year_policy,
    dimensionSetVersion: row.dimension_set_version,
    dimensionSet: row.dimension_set,
    sourceVintage: row.source_vintage ?? {},
    universe: row.universe ?? {},
    publishedAt: row.published_at,
  };
}

/** The registry (every entity but regional aggregates), legacy-schema safe. */
export async function readEmpireRegistry(supabase) {
  const { data, error } = await supabase
    .from('empire_countries')
    .select('*')
    .order('economic_rank', { ascending: true, nullsFirst: false })
    .order('code', { ascending: true });
  if (error) throw new Error(`registry: ${error.message}`);
  const rows = data ?? [];
  /* Before the 20261219100000 registry migration the classification columns
     do not exist: fall back to the old universe (included rows, all
     rank-eligible) so nothing regresses until it is applied. */
  const classified = rows.some((r) => r.entity_type != null);
  return rows
    .filter((r) => (classified ? r.entity_type !== 'regional_aggregate' : r.included !== false))
    .map((r) => ({
      code: r.code,
      name: r.name,
      flag: r.flag ?? null,
      economicRank: r.economic_rank ?? null,
      iso2: r.iso2 ? String(r.iso2).trim() : null,
      entityType: classified ? r.entity_type : 'sovereign',
      sovereignRanking: classified ? r.sovereign_ranking === true : true,
      region: r.un_region ?? r.region ?? null,
      subregion: r.un_subregion ?? null,
      blocs: Array.isArray(r.blocs) ? r.blocs : [],
      altNames: Array.isArray(r.alt_names) ? r.alt_names : [],
    }));
}

/** One year's scores, from the snapshot when given, else the matview. */
export async function readYearScores(supabase, year, snapshotId = null) {
  if (snapshotId != null) {
    return readAllRows(
      supabase,
      'empire_snapshot_scores',
      'country_iso3, dimension_id, score, contributing_metrics',
      (q) =>
        q
          .eq('snapshot_id', snapshotId)
          .eq('year', year)
          .order('country_iso3')
          .order('dimension_id'),
      { maxRows: 20000 },
    );
  }
  return readAllRows(
    supabase,
    'country_dimension_scores_mat',
    'country_iso3, dimension_id, score, contributing_metrics',
    (q) => q.eq('year', year).order('country_iso3').order('dimension_id'),
    { maxRows: 20000 },
  );
}

async function readDimensions(supabase) {
  const { data, error } = await supabase
    .from('empire_dimensions')
    .select('id, name, category, higher_is_better, display_order')
    .order('display_order', { ascending: true });
  if (error) throw new Error(`dimensions: ${error.message}`);
  return (data ?? []).map((d) => ({ ...d, name: dimensionLabel(d.id, d.name) }));
}

/* ── the snapshot ──────────────────────────────────────────────────────── */

export async function getEmpireScoresForExplorer() {
  let supabase;
  try {
    supabase = getServerSupabase();
  } catch {
    return null; // env not configured: degrade, never throw
  }

  try {
    const published = await resolvePublishedSnapshot(supabase);
    const policy = published ? published.policy : await resolveEmpireYear(supabase);
    if (!policy) return null;
    const { year } = policy;
    const snapshotId = published?.row?.id ?? null;

    const [scoreRows, dimRows, countries] = await Promise.all([
      readYearScores(supabase, year, snapshotId),
      readDimensions(supabase),
      readEmpireRegistry(supabase),
    ]);
    if (scoreRows.length === 0) return null; // unsynced backbone: unavailable state

    const dimensionsWithData = new Set(scoreRows.map((r) => r.dimension_id));
    const dimensions = dimRows.map((d) => ({
      id: d.id,
      name: d.name,
      category: d.category,
      higher_is_better: d.higher_is_better,
      display_order: d.display_order,
      has_data: dimensionsWithData.has(d.id),
    }));

    const scores = scoreRows
      .filter((r) => r.score != null)
      .map((r) => ({
        iso3: r.country_iso3,
        dimensionId: r.dimension_id,
        score: Number(r.score),
        contributing: r.contributing_metrics ?? null,
      }));

    return {
      year,
      yearPolicy: {
        policy: policy.policy,
        reason: policy.reason,
        newestYear: policy.newestYear ?? year,
        skipped: policy.skipped ?? [],
        candidates: policy.candidates ?? [],
      },
      methodology: {
        version: published?.row?.methodology_version ?? METHODOLOGY_VERSION,
        compositeCoverage: COMPOSITE_COVERAGE,
        minDimensions: MIN_DIMENSIONS,
        dimensionSetVersion: published?.row?.dimension_set_version ?? DIMENSION_SET_VERSION,
        scoreDirection: 'strength',
      },
      snapshot: published
        ? snapshotMeta(published.row)
        : { id: null, status: 'unpublished-staging', observationYear: year },
      dimensionSet: published?.row?.dimension_set ?? [...DIMENSION_SET],
      dimensions,
      scores,
      countries,
    };
  } catch (err) {
    console.warn('[empire] snapshot unavailable:', err?.message || err);
    return null;
  }
}

/** Alias with the name new callers should use. */
export const getEmpireSnapshot = getEmpireScoresForExplorer;

/**
 * Matrix payload for the empire-dimension view of the OECD explorer: the
 * snapshot plus the metric map and each country's latest raw observation
 * between (year - 6) and the snapshot year, each value with its own year.
 *
 *   { ...snapshot, dimensions[].metricIds/metricSpecs/short,
 *     metrics: { [metricId]: { label, unit, higherIsBetter } },
 *     metricValues: [{ iso3, metricId, value, year }] }
 */
export async function getEmpireMatrixData() {
  const snap = await getEmpireScoresForExplorer();
  if (!snap) return null;
  let supabase;
  try {
    supabase = getServerSupabase();
  } catch {
    return null;
  }

  try {
    const { year } = snap;
    const [{ data: mapRows, error: mapErr }, rawRows] = await Promise.all([
      supabase
        .from('dimension_metric_map')
        .select('dimension_id, metric_id, source, invert, weight'),
      readAllRows(
        supabase,
        'country_scores_raw',
        'country_iso3, metric_id, year, raw_value',
        (q) =>
          q
            .neq('source', 'placeholder')
            .gte('year', year - METRIC_MAX_AGE_YEARS)
            .lte('year', year)
            .not('raw_value', 'is', null)
            .order('country_iso3')
            .order('metric_id')
            .order('year')
            .order('dimension_id')
            .order('source'),
        { maxRows: 80000 },
      ),
    ]);
    if (mapErr) return null;

    /* Real edges only: placeholder rows have no source and never become
       "contributing metrics". A metric can feed several dimensions at
       different weights, so weight/invert stay per (dimension, metric). */
    const edges = (mapRows ?? []).filter((m) => m.source !== 'placeholder');
    const metricIdsByDim = new Map();
    const metricSpecsByDim = new Map();
    const invertByMetric = new Map();
    for (const m of edges) {
      if (!metricIdsByDim.has(m.dimension_id)) metricIdsByDim.set(m.dimension_id, []);
      const list = metricIdsByDim.get(m.dimension_id);
      if (!list.includes(m.metric_id)) list.push(m.metric_id);
      if (!metricSpecsByDim.has(m.dimension_id)) metricSpecsByDim.set(m.dimension_id, []);
      const specs = metricSpecsByDim.get(m.dimension_id);
      if (!specs.some((s) => s.metricId === m.metric_id)) {
        specs.push({
          metricId: m.metric_id,
          weight: m.weight == null ? null : Number(m.weight),
          invert: m.invert === true,
        });
      }
      if (!invertByMetric.has(m.metric_id)) invertByMetric.set(m.metric_id, m.invert);
    }

    const dimHibById = new Map(snap.dimensions.map((d) => [d.id, d.higher_is_better]));
    const dimensions = snap.dimensions.map((d) => ({
      ...d,
      short: dimensionShort(d.id, d.name),
      metricIds: metricIdsByDim.get(d.id) ?? [],
      metricSpecs: metricSpecsByDim.get(d.id) ?? [],
    }));

    const metrics = {};
    for (const [metricId, invert] of invertByMetric) {
      const parentDim = edges.find((m) => m.metric_id === metricId)?.dimension_id;
      metrics[metricId] = {
        label: metricLabel(metricId),
        unit: metricUnitLabel(metricId),
        higherIsBetter: metricDirection(metricId, invert, dimHibById.get(parentDim)),
      };
    }

    // Latest year per (country, metric): rows arrive in year order per key.
    const latestByKey = new Map();
    for (const r of rawRows) {
      latestByKey.set(`${r.country_iso3}|${r.metric_id}`, {
        iso3: r.country_iso3,
        metricId: r.metric_id,
        value: Number(r.raw_value),
        year: r.year,
      });
    }

    return { ...snap, dimensions, metrics, metricValues: [...latestByKey.values()] };
  } catch (err) {
    console.warn('[empire] matrix unavailable:', err?.message || err);
    return null;
  }
}

/**
 * Every set-dimension score of the published snapshot for the last `span`
 * years, compact: scores[iso3][yearIndex][dimIndex] (null when missing). One
 * methodology version and one country load, so years can be compared; which
 * indicators each country reported still varies by year. Null without a
 * published snapshot (the staging matview is never charted as history).
 */
export async function getEmpireScoreHistory(snap, span = 11) {
  const snapshotId = snap?.snapshot?.id;
  if (snapshotId == null || !Array.isArray(snap.dimensionSet)) return null;
  let supabase;
  try {
    supabase = getServerSupabase();
  } catch {
    return null;
  }
  try {
    const from = snap.year - span + 1;
    const rows = await readAllRows(
      supabase,
      'empire_snapshot_scores',
      'country_iso3, dimension_id, year, score',
      (q) =>
        q
          .eq('snapshot_id', snapshotId)
          .gte('year', from)
          .lte('year', snap.year)
          .order('country_iso3')
          .order('dimension_id')
          .order('year'),
      { maxRows: 60000 },
    );
    const dims = snap.dimensionSet;
    const dimAt = new Map(dims.map((d, i) => [d, i]));
    const years = Array.from({ length: span }, (_, i) => from + i);
    const scores = {};
    for (const r of rows) {
      const d = dimAt.get(r.dimension_id);
      const y = Number(r.year) - from;
      if (d == null || r.score == null || y < 0 || y >= span) continue;
      scores[r.country_iso3] ??= years.map(() => dims.map(() => null));
      scores[r.country_iso3][y][d] = Number(r.score);
    }
    return { snapshotId, years, dims, scores };
  } catch (err) {
    console.warn('[empire] history unavailable:', err?.message || err);
    return null;
  }
}

/* ── country indicator store (shadow indicators: WGI) ──────────────────── */

const INDICATOR_ID_RE = /^[a-z0-9_]{2,40}$/;

/**
 * Non-composite country indicators (the Worldwide Governance Indicators
 * first) from the shared store, with source, licence and release metadata.
 * These are NOT Empire scores and never enter the composite.
 *
 * @param {{ indicatorIds: string[], countries?: string[], yearFrom?: number,
 *           yearTo?: number }} opts
 * @returns {Promise<null | { series, observations, coverage }>} null on failure
 */
export async function getCountryIndicators(opts = {}) {
  const ids = (opts.indicatorIds || []).filter((i) => INDICATOR_ID_RE.test(i)).slice(0, 24);
  if (!ids.length) return null;
  let supabase;
  try {
    supabase = getServerSupabase();
  } catch {
    return null;
  }
  try {
    const { data: series, error } = await supabase
      .from('country_indicator_series')
      .select(
        'indicator_id, provider, provider_series_id, provider_database, name, concept, unit, scale, higher_is_better, license, license_url, attribution, source_release, status, last_checked_at',
      )
      .in('indicator_id', ids);
    if (error) return null;
    const countries = (opts.countries || []).filter((c) => /^[A-Z]{3}$/.test(c)).slice(0, 300);
    const rows = await readAllRows(
      supabase,
      'country_indicator_observations',
      'country_iso3, indicator_id, year, value, std_error, n_sources, lower_bound, upper_bound, source_release',
      (q) => {
        let x = q.in('indicator_id', ids);
        if (countries.length) x = x.in('country_iso3', countries);
        if (Number.isInteger(opts.yearFrom)) x = x.gte('year', opts.yearFrom);
        if (Number.isInteger(opts.yearTo)) x = x.lte('year', opts.yearTo);
        return x.order('indicator_id').order('country_iso3').order('year');
      },
      { maxRows: 120000 },
    );
    const observations = rows.map((r) => ({
      iso3: r.country_iso3,
      indicatorId: r.indicator_id,
      year: r.year,
      value: Number(r.value),
      stdError: r.std_error == null ? null : Number(r.std_error),
      nSources: r.n_sources ?? null,
      lower: r.lower_bound == null ? null : Number(r.lower_bound),
      upper: r.upper_bound == null ? null : Number(r.upper_bound),
      release: r.source_release ?? null,
    }));
    const coverage = {};
    for (const id of ids) {
      const mine = observations.filter((o) => o.indicatorId === id);
      const years = mine.map((o) => o.year);
      coverage[id] = {
        observations: mine.length,
        countries: new Set(mine.map((o) => o.iso3)).size,
        firstYear: years.length ? Math.min(...years) : null,
        lastYear: years.length ? Math.max(...years) : null,
      };
    }
    return { series: series ?? [], observations, coverage };
  } catch (err) {
    console.warn('[empire] indicators unavailable:', err?.message || err);
    return null;
  }
}
