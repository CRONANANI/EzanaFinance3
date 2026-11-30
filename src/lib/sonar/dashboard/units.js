/**
 * Unit-aware chart payloads (Sonar 6.7 repair, Nov 30 2026). Every chart states its unit,
 * scale and format. A retrieved visualization that arrives without a unit gets one inferred
 * from its metric name and its values, or is marked `unitUnknown` so the renderer labels the
 * axis "value, unit not stated" instead of printing raw numbers as if they meant something.
 * Pure; tested in scripts/check-sonar-ownership-repair.mjs.
 */

const values = (vis) =>
  [
    ...(vis?.rows || []).map((r) => r?.value),
    ...(vis?.series || []).flatMap((s) =>
      (s?.points || s?.data || []).map((p) => p?.value ?? p?.y),
    ),
  ]
    .map(Number)
    .filter(Number.isFinite);

/** -> 'ratio' | 'percent' | 'USD' | 'count' | null */
export function inferUnit(vis) {
  const what = `${vis?.metric || ''} ${vis?.id || ''} ${vis?.title || ''}`
    .toLowerCase()
    .replace(/_/g, ' ');
  const vals = values(vis);
  const maxAbs = vals.length ? Math.max(...vals.map(Math.abs)) : 0;
  if (/\bshare\b|\bratio\b|margin|weight/.test(what)) return maxAbs <= 1.5 ? 'ratio' : 'percent';
  if (/change|return|growth|ytd|performance/.test(what) && !/count|holders|managers/.test(what))
    return maxAbs <= 1.5 && /share|ratio/.test(what) ? 'ratio' : 'percent';
  if (/usd|dollar|value|revenue|obligation|amount|spend|award|income|cash|market cap/.test(what))
    /* Values no larger than 1.5 under a money-like name are shares of it (a revenue share by
       region), not dollar amounts. */
    return vals.length && maxAbs <= 1.5 ? 'ratio' : 'USD';
  if (/holders|managers|count|number of|filers/.test(what)) return 'count';
  return null;
}

const FORMAT = { ratio: 'percent', percent: 'percent', USD: 'currency', count: 'integer' };

/** The visualizations with unit, format and scale stated (existing units kept). */
export function withUnits(list) {
  return (Array.isArray(list) ? list : []).map((v) => {
    if (!v || typeof v !== 'object') return v;
    const unit = v.unit || inferUnit(v);
    return {
      ...v,
      unit: unit || null,
      format: v.format || FORMAT[unit] || null,
      scale: v.scale || (unit ? 'linear' : null),
      unitUnknown: !unit,
    };
  });
}
