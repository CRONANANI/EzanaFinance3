/**
 * SHADOW ONLY. Rebuilds the Global Empire composite from raw indicators under
 * the published method and under candidate methods, so a change can be judged
 * on evidence before anyone approves it. Pure; nothing here is read by a page,
 * an API or a snapshot. Results: docs/empire/POWER_SCORE_AUDIT_2026-12.md.
 *
 * Every candidate is a general rule. None names a country, and no weight was
 * chosen by looking at where a country lands.
 */
import { LOG_SERIES, normalizeSeries } from './shadow-analysis.js';

export const VARIANTS = Object.freeze({
  current: {
    label: 'Published method: same-year values, min-max',
    window: 0,
    method: 'minmax',
  },
  latest5: {
    label: 'Latest value within 5 years, min-max',
    window: 5,
    method: 'minmax',
  },
  winsor: {
    label: 'Latest within 5 years, 2nd to 98th percentile bounds, log for size series',
    window: 5,
    method: 'winsor',
  },
  fixed: {
    label: 'Latest within 5 years, fixed bounds from 2015 to 2019, log for size series',
    window: 5,
    method: 'fixed',
  },
  concepts: {
    label: 'As winsor, with like-for-like concepts (see CONCEPT_MAP)',
    window: 5,
    method: 'winsor',
    concepts: true,
  },
});

/** Dimension inputs for the `concepts` variant. `half` dimensions count half,
 *  so economics as a whole keeps its present share of the composite. */
export const CONCEPT_MAP = Object.freeze({
  economic_output: null, // replaced by the two below
  economic_scale: {
    half: true,
    metrics: [
      ['gdp_current_usd', 1],
      ['gdp_ppp_current', 1],
    ],
  },
  economic_prosperity: { half: true, metrics: [['gdp_per_capita_ppp', 1]] },
  debt_burden: { metrics: [['central_gov_debt_pct_gdp', 1, true]] },
  military_strength: {
    metrics: [
      ['military_spend_usd', 1],
      ['armed_forces_personnel', 0.5],
    ],
  },
  innovation_technology: {
    metrics: [
      ['rd_spend_ppp', 1],
      ['researchers_per_million', 1],
      ['high_tech_exports_pct', 0.5],
    ],
  },
});
const DERIVED_LOG = new Set(['military_spend_usd', 'rd_spend_ppp']);
const isLog = (id) => LOG_SERIES.has(id) || DERIVED_LOG.has(id);

/** metric -> iso -> { value, year }: newest observation in [year-window, year]. */
export function latestValues(raw, year, window) {
  const out = new Map();
  for (const o of raw) {
    if (o.year > year || o.year < year - window || !Number.isFinite(o.value)) continue;
    if (!out.has(o.metricId)) out.set(o.metricId, new Map());
    const m = out.get(o.metricId);
    if (!m.has(o.iso3) || m.get(o.iso3).year < o.year)
      m.set(o.iso3, { value: o.value, year: o.year });
  }
  return out;
}

/** share-of-GDP series x GDP -> an absolute amount (both need a value). */
function derive(vals, shareId, gdpId) {
  const out = new Map();
  for (const [iso, s] of vals.get(shareId) || []) {
    const g = vals.get(gdpId)?.get(iso);
    if (g && s.value > 0)
      out.set(iso, { value: (s.value / 100) * g.value, year: Math.min(s.year, g.year) });
  }
  return out;
}

function dimensionSpecs(map, concepts) {
  const dims = new Map();
  for (const m of map) {
    if (!dims.has(m.dimension_id)) dims.set(m.dimension_id, { half: false, metrics: [] });
    dims.get(m.dimension_id).metrics.push([m.metric_id, Number(m.weight), Boolean(m.invert)]);
  }
  if (concepts)
    for (const [id, spec] of Object.entries(CONCEPT_MAP)) {
      if (spec) dims.set(id, { half: Boolean(spec.half), metrics: spec.metrics });
      else dims.delete(id);
    }
  return dims;
}

const rows = (m) => [...(m || [])].map(([iso3, o]) => ({ iso3, value: o.value }));

/**
 * @param {{ raw: {iso3,metricId,year,value}[], map: object[], year: number,
 *           minCoverage?: number }} input
 * @param {keyof typeof VARIANTS} id
 * @returns {{ id, ranked: {iso,score,rank,present}[], dims: Map<string,Map<string,number>> }}
 */
export function shadowComposite({ raw, map, year, minCoverage = 8 / 11 }, id) {
  const v = VARIANTS[id];
  if (!v) throw new Error(`unknown variant ${id}`);
  const withDerived = (vals) =>
    v.concepts
      ? new Map([
          ...vals,
          ['military_spend_usd', derive(vals, 'military_expenditure_pct_gdp', 'gdp_current_usd')],
          ['rd_spend_ppp', derive(vals, 'rd_expenditure_pct_gdp', 'gdp_ppp_current')],
        ])
      : vals;
  const vals = withDerived(latestValues(raw, year, v.window));
  const normalized = (metricId) => {
    const r = rows(vals.get(metricId));
    if (v.method === 'minmax') return normalizeSeries(r, { method: 'minmax' });
    if (v.method === 'winsor')
      return normalizeSeries(r, { method: isLog(metricId) ? 'log_winsor' : 'winsor' });
    /* fixed: 2nd and 98th percentile of every 2015 to 2019 observation */
    const tx = (x) => (isLog(metricId) ? Math.log(x) : x);
    const ref = raw
      .filter((o) => o.metricId === metricId && o.year >= 2015 && o.year <= 2019)
      .map((o) => tx(o.value))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (ref.length < 5) return new Map();
    const q = (p) => ref[Math.round((ref.length - 1) * p)];
    return normalizeSeries(
      r.map((o) => ({ ...o, value: tx(o.value) })),
      { method: 'fixed', bounds: [q(0.02), q(0.98)] },
    );
  };
  const cache = new Map();
  const norm = (m) => {
    if (!cache.has(m)) cache.set(m, normalized(m));
    return cache.get(m);
  };

  const dims = new Map();
  const specs = dimensionSpecs(map, v.concepts);
  for (const [dimId, spec] of specs) {
    const acc = new Map();
    for (const [metricId, weight, invert] of spec.metrics)
      for (const [iso, { score }] of norm(metricId)) {
        const a = acc.get(iso) || { s: 0, w: 0 };
        a.s += weight * (invert ? 100 - score : score);
        a.w += weight;
        acc.set(iso, a);
      }
    if (acc.size) dims.set(dimId, new Map([...acc].map(([iso, a]) => [iso, a.s / a.w])));
  }

  const weightOf = (d) => (specs.get(d).half ? 0.5 : 1);
  const total = [...dims.keys()].reduce((s, d) => s + weightOf(d), 0);
  const isos = new Set([...dims.values()].flatMap((m) => [...m.keys()]));
  const ranked = [...isos]
    .map((iso) => {
      let s = 0;
      let w = 0;
      for (const [d, m] of dims)
        if (m.has(iso)) {
          s += weightOf(d) * m.get(iso);
          w += weightOf(d);
        }
      return { iso, score: s / w, present: w, of: total };
    })
    .filter((r) => r.present / total >= minCoverage - 1e-9)
    .sort((a, b) => b.score - a.score || a.iso.localeCompare(b.iso))
    .map((r, i) => ({ ...r, rank: i + 1 }));
  return { id, ranked, dims };
}
