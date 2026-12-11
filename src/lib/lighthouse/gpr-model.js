/**
 * Geopolitical Risk index: pure summaries and formatting shared by the
 * server read (gpr.js), the page and the tests. No I/O, no `@/` imports.
 *
 * Wording rules this file supports:
 *   - A country index is compared with its own history (its long-run
 *     average, its percentile), never ranked as "most dangerous": the
 *     authors warn that country indexes are not a cross-country ranking.
 *   - Missing months stay null and read N/A; nothing is interpolated.
 */

const round = (v, d) => (v == null || !Number.isFinite(v) ? null : Number(v.toFixed(d)));

export function mean(values) {
  const v = values.filter((x) => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Index of the last month with a value, or -1. */
export function lastIndex(values) {
  for (let i = values.length - 1; i >= 0; i -= 1) if (values[i] != null) return i;
  return -1;
}

/**
 * Up to `n` spikes: months that are the highest value within `radius`
 * months either side, largest first, at least `gap` months apart.
 */
export function findPeaks(months, values, { n = 6, radius = 6, gap = 18 } = {}) {
  const cands = [];
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v == null) continue;
    let top = true;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j += 1) {
      if (j !== i && values[j] != null && (values[j] > v || (values[j] === v && j < i))) {
        top = false;
        break;
      }
    }
    if (top) cands.push({ i, month: months[i], value: v });
  }
  cands.sort((a, b) => b.value - a.value);
  const out = [];
  for (const c of cands) {
    if (out.every((p) => Math.abs(p.i - c.i) >= gap)) out.push(c);
    if (out.length >= n) break;
  }
  return out.map(({ month, value }) => ({ month, value: round(value, 1) }));
}

export function summarizeGlobal(months, gpr, threats = null, acts = null) {
  const li = lastIndex(gpr);
  const latest = li >= 0 ? gpr[li] : null;
  const prior = li > 0 ? gpr[li - 1] : null;
  const baseIdx = months
    .map((m, i) => (m >= '1985-01' && m <= '2019-12' ? i : -1))
    .filter((i) => i >= 0);
  const baseline = mean(baseIdx.map((i) => gpr[i]));
  const last12 = gpr.slice(Math.max(0, li - 11), li + 1).filter((v) => v != null);
  const sub = (s) => {
    if (!s) return null;
    const i = lastIndex(s);
    return i >= 0
      ? { month: months[i], value: round(s[i], 1), prior: i > 0 ? round(s[i - 1], 1) : null }
      : null;
  };
  return {
    latest: li >= 0 ? { month: months[li], value: round(latest, 1), prior: round(prior, 1) } : null,
    change: latest != null && prior != null ? round(latest - prior, 1) : null,
    baseline: round(baseline, 1),
    vsBaselinePct: latest != null && baseline ? round((latest / baseline - 1) * 100, 0) : null,
    high12: last12.length ? round(Math.max(...last12), 1) : null,
    low12: last12.length ? round(Math.min(...last12), 1) : null,
    threats: sub(threats),
    acts: sub(acts),
    peaks: findPeaks(months, gpr),
    series: {
      gpr: gpr.map((v) => round(v, 1)),
      threats: threats ? threats.map((v) => round(v, 1)) : null,
      acts: acts ? acts.map((v) => round(v, 1)) : null,
    },
  };
}

export function summarizeCountry(months, c) {
  const v = c.values;
  const li = lastIndex(v);
  const latest = li >= 0 ? v[li] : null;
  const prior = li > 0 ? v[li - 1] : null;
  const present = v.filter((x) => x != null);
  const longRun = mean(present);
  const avg12 = mean(v.slice(Math.max(0, li - 11), li + 1));
  let maxI = -1;
  for (let i = 0; i < v.length; i += 1) if (v[i] != null && (maxI < 0 || v[i] > v[maxI])) maxI = i;
  const firstI = v.findIndex((x) => x != null);
  return {
    iso3: c.iso3,
    name: c.name,
    month: li >= 0 ? months[li] : null,
    latest: round(latest, 3),
    prior: round(prior, 3),
    change: latest != null && prior != null ? round(latest - prior, 3) : null,
    avg12: round(avg12, 3),
    longRun: round(longRun, 3),
    /* Latest reading as a multiple of the country's own average since its
       first month on record; null when the average is zero. */
    vsOwn: latest != null && longRun ? round(latest / longRun, 2) : null,
    /* Share of the country's own months at or below the latest reading. */
    percentile:
      latest != null && present.length
        ? Math.round((present.filter((x) => x <= latest).length / present.length) * 100)
        : null,
    max: maxI >= 0 ? { month: months[maxI], value: round(v[maxI], 3) } : null,
    first: firstI >= 0 ? months[firstI] : null,
    observed: present.length,
    missing: firstI >= 0 ? v.slice(firstI).filter((x) => x == null).length : 0,
    values: v.map((x) => round(x, 3)),
  };
}

/** Largest rises in index points since the month before. */
export function biggestRises(countries, n = 5) {
  return countries
    .filter((c) => c.change != null && c.change > 0)
    .sort((a, b) => b.change - a.change || a.name.localeCompare(b.name))
    .slice(0, n);
}

/** Highest latest reading against the country's own long-run average. */
export function aboveOwnAverage(countries, n = 5) {
  return countries
    .filter((c) => c.vsOwn != null && c.vsOwn > 1)
    .sort((a, b) => b.vsOwn - a.vsOwn || a.name.localeCompare(b.name))
    .slice(0, n);
}

/* ── Formatting ── */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** '2026-11' → 'Nov 2026' (or 'November 2026'); null → 'N/A'. */
export function monthLabel(ym, long = false) {
  const m = /^(\d{4})-(\d{2})/.exec(String(ym || ''));
  if (!m) return 'N/A';
  return `${(long ? LONG : MONTHS)[Number(m[2]) - 1]} ${m[1]}`;
}

export function num(v, d = 2) {
  return v == null || !Number.isFinite(Number(v)) ? 'N/A' : Number(v).toFixed(d);
}

export function signed(v, d = 2) {
  if (v == null || !Number.isFinite(Number(v))) return 'N/A';
  const n = Number(v);
  if (Number(n.toFixed(d)) === 0) return (0).toFixed(d);
  return `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(d)}`;
}

/** Ranges for the charts, in months back from the latest. */
export const RANGES = [
  { key: '1Y', months: 12 },
  { key: '5Y', months: 60 },
  { key: '10Y', months: 120 },
  { key: 'ALL', months: Infinity },
];
