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
