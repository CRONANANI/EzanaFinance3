/**
 * Statistics for how two things have moved, with what each one cannot show (Phase VII, Dec 29 2026).
 *
 *   rolling       correlation over a moving window. The windows overlap, so it draws a path and is no test
 *   lagged        one series against another some periods later. Every lag tried is counted
 *   shifted       whether a coefficient differs between two stretches that share no day
 *   acrossNames   rank correlation over companies at one time, for small and uneven samples
 *
 * Errors allow for linked and uneven days (scenario/regression.js, Newey-West). Pure.
 */
import { fit } from '../scenario/regression.js';
import { manyTests, twoSided } from '../signals/study.js';

export const STATS_VERSION = 'relationship-stats-v1';
const ok = (x) => typeof x === 'number' && Number.isFinite(x);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

export function correlation(x, y) {
  const n = Math.min(x.length, y.length);
  if (n < 3) return null;
  const [mx, my] = [mean(x), mean(y)];
  let [sxy, sxx, syy] = [0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}
/** 95% interval by Fisher's transform. Too narrow where observations are linked, and said to be. */
export function correlationInterval(r, n) {
  if (!ok(r) || n < 5 || Math.abs(r) >= 1) return null;
  const z = Math.atanh(r);
  const e = 1.96 / Math.sqrt(n - 3);
  return [Math.tanh(z - e), Math.tanh(z + e)];
}

/** @param {Array<{ date, x, y }>} rows  changes, not levels, oldest first */
export function rolling(rows, { window = 63, step = 21 } = {}) {
  const r = rows.filter((v) => ok(v.x) && ok(v.y));
  if (r.length < window + step)
    return {
      status: 'none',
      why: `${r.length} shared observations, and ${window + step} are needed.`,
    };
  const points = [];
  for (let end = r.length; end >= window; end -= step) {
    const cut = r.slice(end - window, end);
    const c = correlation(
      cut.map((v) => v.x),
      cut.map((v) => v.y),
    );
    if (c != null) points.unshift({ date: cut.at(-1).date, value: c });
  }
  const v = points.map((p) => p.value);
  return {
    status: 'ok',
    window,
    observations: r.length,
    points,
    low: Math.min(...v),
    high: Math.max(...v),
    whole: correlation(
      r.map((x) => x.x),
      r.map((x) => x.y),
    ),
    changesSign: Math.min(...v) < -0.1 && Math.max(...v) > 0.1,
  };
}

/**
 * y some periods after x. A lag of 0 is the same period. A negative lag, where y comes first, is refused: it would
 * let the later figure explain the earlier one.
 */
export function lagged(rows, { lags = [0, 1, 2], least = 12 } = {}) {
  const x = rows.map((r) => r.x);
  const y = rows.map((r) => r.y);
  const tests = lags
    .filter((l) => l >= 0)
    .map((lag) => {
      const pairs = y.map((v, i) => [x[i - lag], v]).filter(([a, b]) => ok(a) && ok(b));
      if (pairs.length < least) return { lag, n: pairs.length, enough: false, p: null };
      const f = fit(
        pairs.map((p) => p[1]),
        [pairs.map((p) => p[0])],
      );
      const c = f?.coef[1];
      return {
        lag,
        n: pairs.length,
        enough: Boolean(c),
        value: c?.value ?? null,
        se: c?.se ?? null,
        t: c?.t ?? null,
        r2: f?.r2 ?? null,
        p: c?.t == null ? null : twoSided(c.t),
      };
    });
  const enough = tests.filter((t) => t.enough);
  return {
    status: enough.length ? 'ok' : 'none',
    why: enough.length ? null : `Fewer than ${least} matching periods.`,
    tests: [...manyTests(enough, { tried: lags.length }), ...tests.filter((t) => !t.enough)].sort(
      (a, b) => a.lag - b.lag,
    ),
  };
}

/** Two estimates from stretches that share no day. Overlapping ones cannot be compared this way. */
export function shifted(a, b) {
  if (![a?.value, a?.se, b?.value, b?.se].every(ok) || !(a.se > 0) || !(b.se > 0)) return null;
  const z = (a.value - b.value) / Math.sqrt(a.se ** 2 + b.se ** 2);
  return { difference: a.value - b.value, z, p: twoSided(z), clear: Math.abs(z) >= 1.96 };
}

const ranks = (v) => {
  const s = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const out = Array(v.length);
  for (let i = 0; i < s.length;) {
    let j = i;
    while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j += 1;
    for (let k = i; k <= j; k += 1) out[s[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
};
export function acrossNames(rows, { least = 10 } = {}) {
  const r = rows.filter((v) => ok(v.x) && ok(v.y));
  if (r.length < least)
    return {
      status: 'none',
      n: r.length,
      why: `${r.length} companies have both figures, and ${least} are needed.`,
    };
  const value = correlation(ranks(r.map((v) => v.x)), ranks(r.map((v) => v.y)));
  return { status: 'ok', n: r.length, value, interval: correlationInterval(value, r.length) };
}
