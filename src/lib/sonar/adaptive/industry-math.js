/**
 * Sonar adaptive research: deterministic arithmetic for the analytical components (Dec 13
 * 2026, extended Dec 14). Pure and client-safe. Every figure a component shows that is not a
 * stored observation is computed here, never by a model.
 *
 * A missing observation is a gap (null), never zero or interpolated.
 */
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const monthLabel = (ym) => {
  const [y, m] = String(ym || '')
    .slice(0, 7)
    .split('-')
    .map(Number);
  return y && m ? `${MONTHS[m - 1]} ${y}` : '';
};
const shiftMonth = (ym, by) => {
  const [y, m] = String(ym).slice(0, 7).split('-').map(Number);
  const t = y * 12 + (m - 1) + by;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};

/** The point a year before the last one, matched by month (YYYY-MM), or null. */
export function yearOnYear(points) {
  const pts = (points || []).filter((p) => p?.period && num(p.value) != null);
  if (pts.length < 2) return null;
  const last = pts.at(-1);
  const want = shiftMonth(last.period, -12);
  const prior = pts.find((p) => String(p.period).slice(0, 7) === want);
  if (!prior || !prior.value) return { last, prior: null, changePct: null };
  return { last, prior, changePct: ((last.value - prior.value) / prior.value) * 100 };
}

/** Change on the month before, matched by month; null when that month is missing. */
export function monthOnMonth(points) {
  const pts = (points || []).filter((p) => p?.period && num(p.value) != null);
  if (pts.length < 2) return null;
  const last = pts.at(-1);
  const prior = pts.find((p) => String(p.period).slice(0, 7) === shiftMonth(last.period, -1));
  if (!prior) return { last, prior: null, change: null, changePct: null };
  return {
    last,
    prior,
    change: last.value - prior.value,
    changePct: prior.value ? ((last.value - prior.value) / prior.value) * 100 : null,
  };
}

/** Latest, high, low and the change over a window of the last `months` observations. */
export function windowStats(points, months) {
  const pts = (points || []).filter((p) => num(p.value) != null);
  const w = Number.isFinite(months) ? pts.slice(-months) : pts;
  if (w.length < 2) return null;
  let hi = w[0];
  let lo = w[0];
  for (const p of w) {
    if (p.value > hi.value) hi = p;
    if (p.value < lo.value) lo = p;
  }
  const first = w[0];
  const last = w.at(-1);
  return {
    first,
    last,
    high: hi,
    low: lo,
    change: last.value - first.value,
    changePct: first.value ? ((last.value - first.value) / first.value) * 100 : null,
  };
}

/**
 * Several monthly series on one axis, each rebased to 100 at the first month every series
 * has a value. Months missing from a series are null (a gap), never zero or interpolated.
 */
export function rebaseMonthly(list) {
  const usable = (list || []).filter((s) => s?.points?.length >= 12);
  if (!usable.length) return null;
  const maps = usable.map(
    (s) => new Map(s.points.map((p) => [String(p.period).slice(0, 7), p.value])),
  );
  const months = [
    ...new Set(usable.flatMap((s) => s.points.map((p) => String(p.period).slice(0, 7)))),
  ].sort();
  const base = months.find((m) => maps.every((mp) => num(mp.get(m)) != null && mp.get(m) !== 0));
  if (!base) return null;
  const cats = months.slice(months.indexOf(base));
  return {
    base,
    months: cats,
    categories: cats.map(monthLabel),
    series: usable.map((s, i) => ({
      name: s.name,
      values: cats.map((m) => {
        const v = maps[i].get(m);
        return num(v) == null ? null : Number(((v / maps[i].get(base)) * 100).toFixed(1));
      }),
    })),
  };
}

/**
 * Concentration of a ranked list. Shares, top-3, top-5 and the Herfindahl-Hirschman Index
 * need the full denominator: `total` is the source's own total for the same measure and
 * period. HHI also needs the whole distribution, so it is computed only when the listed rows
 * account for the total (within 0.5%); otherwise it is null with the reason.
 */
export function concentration(rows, total) {
  const vals = (rows || []).map((r) => num(r.value)).filter((v) => v != null && v >= 0);
  const sum = vals.reduce((a, b) => a + b, 0);
  const t = num(total);
  if (!vals.length) return null;
  if (t == null || t <= 0 || t < sum * 0.995)
    return {
      shares: null,
      top3: null,
      top5: null,
      hhi: null,
      reason: 'The source gives no total for this measure, so shares are not computed.',
    };
  const sorted = [...vals].sort((a, b) => b - a);
  const share = (v) => (v / t) * 100;
  const complete = Math.abs(sum - t) / t <= 0.005;
  return {
    shares: vals.map((v) => Number(share(v).toFixed(1))),
    top3:
      sorted.length >= 3
        ? Number(share(sorted.slice(0, 3).reduce((a, b) => a + b, 0)).toFixed(1))
        : null,
    top5:
      sorted.length >= 5
        ? Number(share(sorted.slice(0, 5).reduce((a, b) => a + b, 0)).toFixed(1))
        : null,
    hhi: complete ? Math.round(vals.reduce((a, v) => a + share(v) ** 2, 0)) : null,
    reason: complete
      ? null
      : 'The listed suppliers do not cover the whole total, so the Herfindahl-Hirschman Index is not computed.',
  };
}

/**
 * Two observations of one measure. A percentage measured in percent changes in percentage
 * points (64% to 76% is +12 pp), and its relative change is reported separately.
 */
export function compareChange(previous, latest, unit) {
  const a = num(previous);
  const b = num(latest);
  if (a == null || b == null) return null;
  const isPct = unit === '%';
  return {
    absolute: Number((b - a).toFixed(4)),
    pp: isPct ? Number((b - a).toFixed(2)) : null,
    pct: a !== 0 ? Number((((b - a) / Math.abs(a)) * 100).toFixed(2)) : null,
    direction: b > a ? 'up' : b < a ? 'down' : 'flat',
  };
}

/**
 * The tone of a change given what the measure means to the reader: `adverseWhen` 'up' (an
 * input cost, a pressure index), 'down' (capacity, supply), or null (neutral, no reading).
 */
export function toneOf(direction, adverseWhen) {
  if (!adverseWhen || !direction || direction === 'flat') return 'neutral';
  return direction === adverseWhen ? 'adverse' : 'favorable';
}

export const mean = (vals) => {
  const v = (vals || []).filter((x) => num(x) != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
