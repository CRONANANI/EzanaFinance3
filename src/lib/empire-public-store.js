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

export const METHODOLOGY_VERSION = 'empire-v1.1';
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
    candidates = candidatesFromRows(rows);
  }
  return chooseSnapshotYear(candidates);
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

async function readYearScores(supabase, year) {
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
  return data ?? [];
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
    const policy = await resolveEmpireYear(supabase);
    if (!policy) return null;
    const { year } = policy;

    const [scoreRows, dimRows, countries] = await Promise.all([
      readYearScores(supabase, year),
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
        version: METHODOLOGY_VERSION,
        compositeCoverage: COMPOSITE_COVERAGE,
        scoreDirection: 'strength',
      },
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
