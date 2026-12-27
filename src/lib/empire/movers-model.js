/**
 * Macro movers for the Global Empire Lighthouse page (pure; tested).
 *
 * A move is one country's change in one indicator between two CONSECUTIVE
 * annual observations. Movers are only ever ranked inside one indicator, never
 * across indicators, because a change in inflation (percentage points) and a
 * change in hours worked (hours) are not comparable. Modes:
 *
 *   comparable  every row ends in the same year: the newest year that most
 *               countries with a consecutive pair have reported
 *   available   each country's own latest consecutive pair, whatever the year
 *   extremes    the largest consecutive-year changes in the whole loaded history
 */
export const MOVER_MODES = ['comparable', 'available', 'extremes'];

/** Changes between two rates are percentage points, never percent. */
export function changeUnit(unit) {
  return /%|percent|growth rate/i.test(String(unit || '')) ? 'pp' : String(unit || '').trim();
}

const finite = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** { iso, name, y0, v0, y1, v1 } -> a row with its change, or null. */
export function moverRow(o) {
  const v0 = finite(o.v0);
  const v1 = finite(o.v1);
  const y0 = Number(o.y0);
  const y1 = Number(o.y1);
  if (v0 == null || v1 == null || y1 - y0 !== 1) return null;
  return { iso: o.iso, name: o.name || o.iso, y0, y1, v0, v1, change: v1 - v0 };
}

const bySize = (a, b) => Math.abs(b.change) - Math.abs(a.change) || a.name.localeCompare(b.name);

/** The end year most rows share (newest on a tie), or null. */
export function comparableYear(rows) {
  const n = new Map();
  for (const r of rows) n.set(r.y1, (n.get(r.y1) || 0) + 1);
  let best = null;
  for (const [y, c] of n) if (!best || c > best.c || (c === best.c && y > best.y)) best = { y, c };
  return best?.y ?? null;
}

/**
 * One indicator's movers. `pairs` is the latest pair per country; `history`
 * (optional) is every pair on record, for the extremes mode.
 */
export function buildMovers({ id, label, unit, pairs, history = null, limit = 10 }) {
  const latest = pairs.map(moverRow).filter(Boolean);
  const year = comparableYear(latest);
  const same = latest.filter((r) => r.y1 === year);
  return {
    id,
    label,
    unit,
    changeUnit: changeUnit(unit),
    year,
    countries: { comparable: same.length, available: latest.length },
    comparable: [...same].sort(bySize).slice(0, limit),
    available: [...latest].sort(bySize).slice(0, limit),
    extremes: history ? history.map(moverRow).filter(Boolean).sort(bySize).slice(0, limit) : null,
  };
}

/** Consecutive pairs from observations sorted by area then year. */
export function pairsFromHistory(obs) {
  const out = [];
  for (let i = 1; i < obs.length; i += 1) {
    const a = obs[i - 1];
    const b = obs[i];
    if (a.iso === b.iso && b.year - a.year === 1)
      out.push({ iso: b.iso, name: b.name, y0: a.year, v0: a.value, y1: b.year, v1: b.value });
  }
  return out;
}
