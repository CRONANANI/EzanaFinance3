/**
 * Client-side model for every Empire surface (the Global Power Rankings page,
 * the OECD explorer's EMPIRE mode, Sonar's dossier and the Ezana API). Turns
 * the serializable snapshot from `getEmpireScoresForExplorer()` into the
 * lookups the radar, profile and rankings need. Live-only: dimensions without
 * data never become axes; there is no mock path. Pure: no React.
 *
 * SCORE DIRECTION CONTRACT (fixed Dec 19, 2026): the backbone `score` is a
 * 0-100 STRENGTH score. The SQL view already inverts each metric flagged
 * `dimension_metric_map.invert`, once. `higher_is_better` on a dimension only
 * describes the raw concept (higher debt is worse) and is a label. normScore()
 * used to invert again for those dimensions, so on Debt Burden and Wealth Gaps
 * the most indebted and most unequal countries ranked strongest. It no longer
 * inverts: scores are only scaled to 0-1 here.
 *
 * COUNTRY UNIVERSE: `countries` is the whole registry from the snapshot, not
 * only the countries that happen to have scores, so a country without usable
 * data stays visible (unranked, N/A). The composite ranks only entities with
 * `sovereignRanking` (the 193 UN members and two observer states) that meet
 * the 70% coverage rule; every scored entity still ranks per dimension.
 */
import { dimensionIdsForFocus } from '@/lib/empire-dimension-groups';

/** null when the backbone is unavailable (unsynced / fetch failed). */
export function buildEmpireModel(empire) {
  if (!empire || !Array.isArray(empire.scores) || empire.scores.length === 0) return null;

  const scoreMap = new Map(); // iso3 -> Map<dimId, score(0-100)>
  for (const r of empire.scores) {
    if (r.score == null) continue;
    if (!scoreMap.has(r.iso3)) scoreMap.set(r.iso3, new Map());
    scoreMap.get(r.iso3).set(r.dimensionId, r.score);
  }

  const dims = Array.isArray(empire.dimensions) ? empire.dimensions : [];
  const liveDims = dims
    .filter((d) => d.has_data)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  const pendingDims = dims.filter((d) => !d.has_data);

  const registry = Array.isArray(empire.countries) ? empire.countries : [];
  const nameByCode = new Map(registry.map((c) => [c.code, c.name]));
  const metaByCode = new Map(
    registry.map((c) => [
      c.code,
      {
        entityType: c.entityType ?? 'sovereign',
        sovereignRanking: c.sovereignRanking !== false,
        region: c.region ?? null,
        subregion: c.subregion ?? null,
        blocs: c.blocs ?? [],
        altNames: c.altNames ?? [],
        flag: c.flag ?? null,
      },
    ]),
  );
  /* Every registered entity, plus any scored code the registry lacks (so a
     score is never dropped for want of a catalogue row). */
  const codes = new Set([...registry.map((c) => c.code), ...scoreMap.keys()]);
  const countries = [...codes]
    .map((code) => ({
      iso: code,
      name: nameByCode.get(code) || code,
      scored: scoreMap.has(code),
      sovereignRanking: metaByCode.get(code)?.sovereignRanking ?? true,
      entityType: metaByCode.get(code)?.entityType ?? 'sovereign',
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    year: empire.year,
    yearPolicy: empire.yearPolicy ?? null,
    methodology: empire.methodology ?? null,
    liveDims,
    pendingDims,
    totalDims: dims.length || 18,
    scoreMap,
    countries,
    scoredCountries: countries.filter((c) => c.scored),
    nameByCode,
    metaByCode,
  };
}

/**
 * 0-1 strength (larger = stronger). The score is already a strength score
 * (see the contract above), so this only scales it; `dim` is kept in the
 * signature for the callers that pass it.
 */
// eslint-disable-next-line no-unused-vars
export function normScore(dim, rawScore) {
  if (rawScore == null || !Number.isFinite(rawScore)) return null;
  return Math.max(0, Math.min(1, rawScore / 100));
}

/** Live dimensions in a Focus group, ordered by display_order. */
export function empireAxesForFocus(model, focus) {
  const ids = dimensionIdsForFocus(focus); // null = all
  if (!ids) return model.liveDims;
  return model.liveDims.filter((d) => ids.has(d.id));
}

/** Rank of one country within a dimension, #1 = strongest, across countries with
 *  data. Returns { rank, n } or null. */
export function empireRankWithin(model, dim, iso) {
  const vals = [];
  let mine = null;
  for (const [code, m] of model.scoreMap) {
    const raw = m.get(dim.id);
    const n = normScore(dim, raw);
    if (n == null) continue;
    vals.push(n);
    if (code === iso) mine = n;
  }
  if (mine == null) return null;
  const sorted = vals.sort((a, b) => b - a);
  return { rank: sorted.indexOf(mine) + 1, n: sorted.length };
}

/**
 * Composite per country over a set of live dimensions: mean of normalized
 * (stronger-oriented) scores. Countries qualify only with coverage ≥ 70% of the
 * dimensions. Returns [{ iso, name, composite(0-100), coverage, present }]
 * sorted desc, plus the per-country strongest/weakest live dimensions.
 */
export function empireComposite(model, dims) {
  const dimList = dims && dims.length ? dims : model.liveDims;
  const need = Math.ceil(dimList.length * 0.7);
  const out = [];
  for (const { iso, name, sovereignRanking } of model.countries) {
    if (sovereignRanking === false) continue;
    const parts = [];
    for (const dim of dimList) {
      const n = normScore(dim, model.scoreMap.get(iso)?.get(dim.id));
      if (n != null) parts.push({ dim, n });
    }
    if (parts.length < need || parts.length === 0) continue;
    const mean = parts.reduce((s, p) => s + p.n, 0) / parts.length;
    const ranked = [...parts].sort((a, b) => b.n - a.n);
    out.push({
      iso,
      name,
      composite: mean * 100,
      coverage: parts.length / dimList.length,
      present: parts.length,
      strongest: ranked.slice(0, 3).map((p) => p.dim.name),
      weakest: ranked
        .slice(-3)
        .reverse()
        .map((p) => p.dim.name),
    });
  }
  /* Ties: higher composite first, then the name, so the order is stable. */
  return out.sort((a, b) => b.composite - a.composite || a.name.localeCompare(b.name));
}
