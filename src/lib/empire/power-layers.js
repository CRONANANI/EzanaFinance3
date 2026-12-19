/**
 * Market Analysis power-map layers that measure the SAME concept as a Global
 * Power Rankings dimension, served from the published Empire snapshot (pure;
 * tested for parity in scripts/check-empire-phase2.mjs).
 *
 * Before Dec 19, 2026 every power-map layer was a hand-typed table of 22 to
 * 63 countries in src/hooks/useGlobalPowerMap.ts, so the map and the rankings
 * page disagreed (the map had the United States first on trade at 94; the
 * rankings scored trade from World Bank exports). Only exact concept matches
 * are mapped; the other layers (conflict, interest rates, energy, demographics,
 * GDP size, population, births, wealth, billionaires, governance) measure
 * different things and keep their own sources. Governance waits for the WGI
 * shadow review: it is not an approved Empire dimension.
 *
 * Score direction: Empire scores are strength scores (higher = stronger), the
 * map's convention too (its debt layer had Japan at 8: heavily indebted =
 * weak), so values pass through unchanged, rounded to integers.
 */

export const EMPIRE_POWER_LAYERS = Object.freeze({
  trade: 'trade',
  economic: 'economic_output',
  military: 'military_strength',
  infrastructure: 'infrastructure',
  debt: 'debt_burden',
});

/**
 * @param {{ scores: {iso3:string, dimensionId:string, score:number}[],
 *           countries: {code:string, iso2:string|null, name:string}[] }} snapshot
 * @returns {{ layers: Record<string, Record<string, number>>,
 *             names: Record<string, string> }} keyed by ISO2 (the map's key)
 */
export function powerLayerScores(snapshot) {
  const iso2By = new Map();
  const names = {};
  for (const c of snapshot?.countries || []) {
    if (c.iso2 && /^[A-Z]{2}$/.test(c.iso2)) {
      iso2By.set(c.code, c.iso2);
      names[c.iso2] = c.name;
    }
  }
  const layers = Object.fromEntries(Object.keys(EMPIRE_POWER_LAYERS).map((k) => [k, {}]));
  const layerByDim = new Map(Object.entries(EMPIRE_POWER_LAYERS).map(([k, d]) => [d, k]));
  for (const r of snapshot?.scores || []) {
    const layer = layerByDim.get(r.dimensionId);
    const iso2 = iso2By.get(r.iso3);
    if (!layer || !iso2 || r.score == null || !Number.isFinite(Number(r.score))) continue;
    layers[layer][iso2] = Math.round(Number(r.score));
  }
  return { layers, names };
}
