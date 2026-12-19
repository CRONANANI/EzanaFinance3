/**
 * Shadow methodology analysis for proposed (NOT approved) changes (pure).
 * Nothing here changes a published score; the live runner prints these
 * results for review (scripts/empire-live.mjs shadow).
 *
 *   correlationMatrix  Pearson and Spearman correlations among indicators in
 *                      one year, pairwise-complete
 *   governanceShadow   the proposed WGI mapping applied to the published
 *                      snapshot as extra dimensions, with rank changes
 */
import { empireComposite } from '../../app/datasets/oecd-macro/oecd-empire-model.js';

function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

function ranks(values) {
  const idx = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(values.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j += 1;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) r[idx[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

/**
 * @param {{iso3:string, indicatorId:string, year:number, value:number}[]} obs
 * @param {string[]} ids
 * @param {number} year
 * @returns {{ year, ids, pearson: number[][], spearman: number[][], n: number[][] }}
 */
export function correlationMatrix(obs, ids, year) {
  const by = new Map(ids.map((id) => [id, new Map()]));
  for (const o of obs || []) {
    if (o.year !== year || !by.has(o.indicatorId) || !Number.isFinite(o.value)) continue;
    by.get(o.indicatorId).set(o.iso3, o.value);
  }
  const size = ids.length;
  const P = Array.from({ length: size }, () => new Array(size).fill(null));
  const S = Array.from({ length: size }, () => new Array(size).fill(null));
  const N = Array.from({ length: size }, () => new Array(size).fill(0));
  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      const a = by.get(ids[i]);
      const b = by.get(ids[j]);
      const common = [...a.keys()].filter((k) => b.has(k));
      const xs = common.map((k) => a.get(k));
      const ys = common.map((k) => b.get(k));
      N[i][j] = common.length;
      P[i][j] = pearson(xs, ys);
      S[i][j] = common.length >= 3 ? pearson(ranks(xs), ranks(ys)) : null;
    }
  }
  return { year, ids, pearson: P, spearman: S, n: N };
}

/**
 * PROPOSED governance mapping (shadow; needs approval). One indicator per
 * concept, no indicator in two dimensions, estimates only (never an estimate
 * and its 0-100 score or percentile as two inputs):
 *   rule_of_law            <- wgi_rl_est
 *   institutional_quality  <- mean(wgi_ge_est, wgi_cc_est)   (proposed rename
 *                             of Character and Social Contracts)
 * Not mapped: wgi_pv_est (supplemental to a future UCDP-based Internal
 * Conflict, never the whole dimension), wgi_va_est (political accountability,
 * a different concept from national power), wgi_rq_est (correlates with GE;
 * kept for the Regulatory Environment card).
 */
export const PROPOSED_GOVERNANCE_MAPPING = Object.freeze({
  rule_of_law: ['wgi_rl_est'],
  institutional_quality: ['wgi_ge_est', 'wgi_cc_est'],
});

/**
 * Apply the proposed mapping to a built Empire model as extra dimensions,
 * min-max normalized across the entities in the model that report it, and
 * compare composite ranks (default scope). Pure.
 * @returns {{ year, added, baseline:[], shadow:[], changes:[], movedFivePlus }}
 */
export function governanceShadow(model, obs, year, mapping = PROPOSED_GOVERNANCE_MAPPING, scope) {
  const value = new Map(); // `${iso}|${id}` -> value
  for (const o of obs || []) if (o.year === year) value.set(`${o.iso3}|${o.indicatorId}`, o.value);
  const extraDims = [];
  const scoreMap = new Map([...model.scoreMap].map(([k, v]) => [k, new Map(v)]));
  for (const [dimId, ids] of Object.entries(mapping)) {
    const perIso = new Map();
    for (const c of model.countries) {
      const parts = ids.map((id) => value.get(`${c.iso}|${id}`)).filter((v) => Number.isFinite(v));
      if (parts.length === ids.length) perIso.set(c.iso, parts.reduce((a, b) => a + b, 0) / parts.length);
    }
    const vals = [...perIso.values()];
    if (vals.length < 3) continue;
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    for (const [iso, v] of perIso) {
      if (!scoreMap.has(iso)) scoreMap.set(iso, new Map());
      scoreMap.get(iso).set(dimId, hi === lo ? 50 : ((v - lo) / (hi - lo)) * 100);
    }
    extraDims.push({ id: dimId, name: dimId, category: 'Governance (shadow)', has_data: true });
  }
  const shadowModel = { ...model, scoreMap, liveDims: [...model.liveDims, ...extraDims] };
  const baseline = empireComposite(model, model.liveDims, scope);
  const shadow = empireComposite(shadowModel, shadowModel.liveDims, scope);
  const baseRank = new Map(baseline.map((c, i) => [c.iso, i + 1]));
  const changes = shadow
    .map((c, i) => ({ iso: c.iso, name: c.name, before: baseRank.get(c.iso) ?? null, after: i + 1 }))
    .map((c) => ({ ...c, delta: c.before == null ? null : c.before - c.after }));
  return {
    year,
    added: extraDims.map((d) => d.id),
    baselineRanked: baseline.length,
    shadowRanked: shadow.length,
    changes,
    movedFivePlus: changes.filter((c) => c.delta != null && Math.abs(c.delta) >= 5).length,
    governanceWeight: extraDims.length / shadowModel.liveDims.length,
  };
}

/* ── Normalization methods (shadow; Phase 2B, Dec 19 2026) ───────────────
 * One function, every candidate method, an explicit REFERENCE POPULATION
 * and an explicit rule for economies outside it:
 *
 *   minmax        current production method: (x - min) / (max - min) over
 *                 every reporting entity
 *   winsor        bounds = the reference population's p_lo and p_hi
 *                 percentiles (approved candidate: 2nd and 98th)
 *   log_winsor    the same on ln(x), for strictly positive absolute-size
 *                 series (GDP, PPP GDP, exports, personnel, per capita)
 *   percentile    share of the reference population at or below x
 *   fixed         bounds from a fixed historical reference (pass them in)
 *
 * Outside the bounds: the score is clamped to 0 or 100 and the entity is
 * flagged `outside` (shown as "beyond the reference range"), so a territory
 * or outlier never stretches the scale for everyone else and is never given
 * a score above 100 or below 0.
 */

export const LOG_SERIES = new Set([
  'gdp_current_usd',
  'gdp_ppp_current',
  'gdp_per_capita_ppp',
  'merchandise_exports_usd',
  'armed_forces_personnel',
]);

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * @param {{iso3:string, value:number}[]} rows one series, one year
 * @param {{ method:'minmax'|'winsor'|'log_winsor'|'percentile'|'fixed',
 *           reference?: Set<string>|null, lo?: number, hi?: number,
 *           bounds?: [number, number], invert?: boolean }} opts
 * @returns {Map<string, { score:number, outside:boolean }>} 0-100
 */
export function normalizeSeries(rows, opts) {
  const { method, reference = null, lo = 0.02, hi = 0.98, bounds, invert = false } = opts;
  const useLog = method === 'log_winsor';
  const tx = (v) => (useLog ? Math.log(v) : v);
  const valid = (rows || []).filter((r) => Number.isFinite(r.value) && (!useLog || r.value > 0));
  const ref = valid.filter((r) => !reference || reference.has(r.iso3)).map((r) => tx(r.value));
  const sorted = [...ref].sort((a, b) => a - b);
  const out = new Map();
  if (!sorted.length) return out;
  let a;
  let b;
  if (method === 'minmax') {
    const all = valid.map((r) => r.value);
    a = Math.min(...all);
    b = Math.max(...all);
  } else if (method === 'fixed') {
    [a, b] = bounds;
  } else if (method !== 'percentile') {
    a = quantile(sorted, lo);
    b = quantile(sorted, hi);
  }
  for (const r of valid) {
    const x = tx(r.value);
    let s;
    let outside = false;
    if (method === 'percentile') {
      s = sorted.filter((v) => v <= x).length / sorted.length;
      outside = x < sorted[0] || x > sorted[sorted.length - 1];
    } else if (b === a) {
      s = 0.5;
    } else {
      s = (x - a) / (b - a);
      outside = s < 0 || s > 1;
      s = Math.min(1, Math.max(0, s));
    }
    out.set(r.iso3, { score: (invert ? 1 - s : s) * 100, outside });
  }
  return out;
}

/** Spearman rank correlation of two score maps over their common keys. */
export function spearman(a, b) {
  const keys = [...a.keys()].filter((k) => b.has(k));
  if (keys.length < 3) return null;
  const ra = ranks(keys.map((k) => a.get(k)));
  const rb = ranks(keys.map((k) => b.get(k)));
  return pearson(ra, rb);
}

/* ── Economic Scale and Economic Prosperity (approved for shadow) ────────
 * Economic Output today blends size (nominal GDP, PPP GDP) with prosperity
 * (PPP GDP per capita, half weight). Measured Dec 19, 2026 (World Bank 2024,
 * 195 economies): ln nominal GDP vs ln PPP GDP r = 0.984 and ln GDP per
 * capita vs ln PPP GDP per capita r = 0.967 (each pair is nearly redundant),
 * while scale vs prosperity r = 0.39 (distinct concepts).
 *
 * Proposal: Economic Scale = mean(log-winsorized nominal GDP, log-winsorized
 * PPP GDP); Economic Prosperity = log-winsorized PPP GDP per capita. To keep
 * economics at one eleventh of the composite, each enters at HALF weight;
 * full weight would raise economics to 2/12 = 16.7%.
 * Not yet available (needs ingestion): global GDP share (derivable from WLD
 * nominal GDP, already in macro_indicators), manufacturing value added
 * (NV.IND.MANF.CD), industry value added (NV.IND.TOTL.CD), output per worker
 * (SL.GDP.PCAP.EM.KD), life expectancy (SP.DYN.LE00.IN).
 */
export const ECONOMIC_SPLIT = Object.freeze({
  economic_scale: { metrics: ['gdp_current_usd', 'gdp_ppp_current'], weight: 0.5 },
  economic_prosperity: { metrics: ['gdp_per_capita_ppp'], weight: 0.5 },
});

/**
 * @param {{iso3:string, metricId:string, value:number}[]} raw one year
 * @param {{ reference?: Set<string>, method?: string }} opts
 * @returns {Map<string, { economic_scale?:number, economic_prosperity?:number }>}
 */
export function economicSplit(raw, { reference = null, method = 'log_winsor' } = {}) {
  const byMetric = new Map();
  for (const r of raw || []) {
    if (!byMetric.has(r.metricId)) byMetric.set(r.metricId, []);
    byMetric.get(r.metricId).push({ iso3: r.iso3, value: r.value });
  }
  const norm = new Map(
    [...byMetric].map(([m, rows]) => [m, normalizeSeries(rows, { method, reference })]),
  );
  const out = new Map();
  for (const [dim, { metrics }] of Object.entries(ECONOMIC_SPLIT)) {
    const isos = new Set(metrics.flatMap((m) => [...(norm.get(m)?.keys() || [])]));
    for (const iso of isos) {
      const parts = metrics.map((m) => norm.get(m)?.get(iso)?.score).filter(Number.isFinite);
      if (parts.length !== metrics.length) continue; // every input, or no score
      if (!out.has(iso)) out.set(iso, {});
      out.get(iso)[dim] = parts.reduce((x, y) => x + y, 0) / parts.length;
    }
  }
  return out;
}
