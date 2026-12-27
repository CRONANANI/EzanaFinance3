/**
 * Optional constrained optimization of the CURRENT holdings (Dec 27 2026). Pure.
 *
 * Long only, invested share unchanged, position and sector limits, named positions kept.
 * Weights are fitted on the first 70% of the window and judged on the last 30%, which the fit
 * never saw: that out-of-sample figure is the one shown first, because a fit always looks good
 * on its own data. The covariance matrix is shrunk toward a diagonal one (Ledoit and Wolf,
 * 2004) to tame noise. No expected return is used, so none is implied.
 */
import { TRADING_DAYS, mean, stdev } from '../../quants/metrics.js';

const r = (x, d = 5) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const mul = (m, v) => m.map((row) => dot(row, v));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
export const MIN_TRAIN = 120;

/** Sample covariance shrunk toward average variance on the diagonal. rets: one array per asset. */
export function shrunkCovariance(rets) {
  const p = rets.length;
  const n = rets[0].length;
  const x = rets.map((c) => {
    const m = mean(c);
    return c.map((v) => v - m);
  });
  const S = x.map((a) => x.map((b) => dot(a, b) / n));
  const mu = sum(S.map((row, i) => row[i])) / p;
  let d2 = 0;
  for (let i = 0; i < p; i += 1)
    for (let j = 0; j < p; j += 1) d2 += (S[i][j] - (i === j ? mu : 0)) ** 2;
  let b2 = 0;
  for (let t = 0; t < n; t += 1)
    for (let i = 0; i < p; i += 1)
      for (let j = 0; j < p; j += 1) b2 += (x[i][t] * x[j][t] - S[i][j]) ** 2;
  b2 = Math.min(b2 / (n * n), d2);
  const k = d2 > 0 ? b2 / d2 : 0;
  return {
    cov: S.map((row, i) => row.map((v, j) => (1 - k) * v + (i === j ? k * mu : 0))),
    intensity: k,
  };
}

/** Nearest weights that add to 1, stay inside [lo, hi] and under every group cap. */
export function project(v, { lo, hi, groups = [] }) {
  let w = [...v];
  const simplex = (u) => {
    let a = Math.min(...u.map((x, i) => x - hi[i]));
    let b = Math.max(...u.map((x, i) => x - lo[i]));
    for (let k = 0; k < 44; k += 1) {
      const m = (a + b) / 2;
      const s = sum(u.map((x, i) => Math.min(hi[i], Math.max(lo[i], x - m))));
      if (s > 1) a = m;
      else b = m;
    }
    return u.map((x, i) => Math.min(hi[i], Math.max(lo[i], x - (a + b) / 2)));
  };
  /* Dykstra's method: alternate the two sets, carrying each one's correction. */
  let p = w.map(() => 0);
  const q = groups.map(() => w.map(() => 0));
  let last = w;
  for (let k = 0; k < 80; k += 1) {
    const y = simplex(w.map((x, i) => x + p[i]));
    p = w.map((x, i) => x + p[i] - y[i]);
    /* Settled: another pass would return the same weights. The first pass settles at once when
       no group limit binds. */
    const settled =
      k > 0
        ? Math.max(...y.map((x, i) => Math.abs(x - last[i]))) < 1e-10
        : groups.every((g) => sum(g.members.map((i) => y[i])) <= g.cap);
    w = y;
    if (settled) break;
    last = y;
    groups.forEach((g, gi) => {
      const u = w.map((x, i) => x + q[gi][i]);
      const over = sum(g.members.map((i) => u[i])) - g.cap;
      const z = over > 0 ? u.map((x, i) => (g.set.has(i) ? x - over / g.members.length : x)) : u;
      q[gi] = u.map((x, i) => x - z[i]);
      w = z;
    });
    if (!groups.length) break;
  }
  return w;
}

const METHODS = {
  min_variance: {
    label: 'Lowest variance',
    grad: ({ C, w }) => mul(C, w).map((x) => 2 * x),
  },
  risk_parity: {
    label: 'Equal risk from each holding',
    /* Gradient of the squared gaps between each holding's risk and the average. */
    grad: ({ C, w }) => {
      const m = mul(C, w);
      const rc = w.map((x, i) => x * m[i]);
      const avg = sum(rc) / w.length;
      const e = rc.map((x) => x - avg);
      const scale = avg * avg || 1;
      return w.map(
        (_, i) => (4 * (e[i] * m[i] + sum(w.map((wj, j) => e[j] * wj * C[j][i])))) / scale / 200,
      );
    },
  },
  max_diversification: {
    label: 'Most diversified',
    grad: ({ C, w }) => {
      const s = C.map((row, i) => Math.sqrt(row[i]));
      const m = mul(C, w);
      const v = Math.sqrt(dot(w, m));
      const top = dot(w, s);
      return w.map((_, i) => -(s[i] / v - (top * m[i]) / v ** 3) / 40);
    },
  },
  benchmark: {
    label: 'Closest to the benchmark',
    grad: ({ C, w, cb }) => mul(C, w).map((x, i) => 2 * (x - cb[i])),
  },
};

function solve(id, ctx, box) {
  const { C } = ctx;
  const step0 = 1 / (2 * Math.max(...C.map((row) => sum(row.map(Math.abs)))));
  const step = ['min_variance', 'benchmark'].includes(id) ? step0 : 0.5;
  let w = project(
    C.map(() => 1 / C.length),
    box,
  );
  for (let k = 0; k < 600; k += 1) {
    const g = METHODS[id].grad({ ...ctx, w });
    const damp = ['min_variance', 'benchmark'].includes(id) ? 1 : 1 / (1 + k / 100);
    const next = project(
      w.map((x, i) => x - step * damp * g[i]),
      box,
    );
    const moved = Math.max(...next.map((x, i) => Math.abs(x - w[i])));
    w = next;
    if (moved < 1e-7) break;
  }
  return w;
}

/**
 * @param {object} input
 *   panel: returnsPanel; weights: today's ACCOUNT weights; sectorOf
 *   maxPosition, sectorCap (shares of invested value), keep: tickers held at no less than today
 */
export function optimizeHoldings({
  panel,
  weights,
  sectorOf = {},
  maxPosition = null,
  sectorCap = null,
  keep = [],
}) {
  const tickers = Object.keys(weights).filter((t) => weights[t] > 1e-9);
  if (tickers.length < 4) return { status: 'none', reason: 'needs at least four holdings' };
  if (!panel || tickers.some((t) => !panel.at.has(t)))
    return { status: 'none', reason: 'some holdings have no shared price history' };
  const cut = Math.floor(panel.n * 0.7);
  if (cut < MIN_TRAIN)
    return {
      status: 'none',
      reason: `needs ${Math.ceil(MIN_TRAIN / 0.7)} shared trading days, ${panel.n} are recorded`,
    };
  const inv = sum(tickers.map((t) => weights[t]));
  const now = tickers.map((t) => weights[t] / inv);
  const cap = Math.max(
    maxPosition ?? Math.max(0.25, 1.5 / tickers.length),
    1 / tickers.length + 0.01,
  );
  const lo = tickers.map((t, i) => (keep.includes(t) ? Math.min(now[i], 1) : 0));
  const hi = tickers.map((t, i) => Math.max(cap, lo[i]));
  const by = new Map();
  tickers.forEach(
    (t, i) => sectorOf[t] && by.set(sectorOf[t], [...(by.get(sectorOf[t]) || []), i]),
  );
  const others = (m) => sum(hi.filter((_, i) => !m.includes(i)));
  /* A sector limit the holdings cannot meet is relaxed to the lowest feasible one and named. */
  const relaxed = [];
  const groups = sectorCap
    ? [...by].map(([s, members]) => {
        const floor = Math.max(1 - others(members), sum(members.map((i) => lo[i])));
        if (floor > sectorCap + 1e-9) relaxed.push(s);
        return {
          sector: s,
          members,
          set: new Set(members),
          cap: Math.max(sectorCap, floor + 1e-6),
        };
      })
    : [];
  const box = { lo, hi, groups };
  const slice = (a, b) => tickers.map((t) => panel.at.get(t).slice(a, b));
  const ctxFor = (a, b) => {
    const rets = slice(a, b);
    const { cov, intensity } = shrunkCovariance(rets);
    const bench = panel.bench.slice(a, b);
    const mb = mean(bench);
    const cb = rets.map((c) => {
      const m = mean(c);
      return sum(c.map((x, t) => (x - m) * (bench[t] - mb))) / c.length;
    });
    return {
      C: cov.map((row) => row.map((x) => x * TRADING_DAYS)),
      cb: cb.map((x) => x * TRADING_DAYS),
      intensity,
    };
  };
  const vol = (w, a, b) => {
    const rets = slice(a, b);
    const d = Array.from({ length: b - a }, (_, t) => sum(w.map((x, i) => x * rets[i][t])));
    return stdev(d) * Math.sqrt(TRADING_DAYS) * inv;
  };
  const train = ctxFor(0, cut);
  const all = ctxFor(0, panel.n);
  const rows = Object.entries(METHODS).map(([id, m]) => {
    const fitted = solve(id, train, box);
    const w = solve(id, all, box);
    return {
      id,
      label: m.label,
      weights: tickers
        .map((ticker, i) => ({ ticker, now: r(now[i]), weight: r(w[i]) }))
        .sort((x, y) => y.weight - x.weight),
      turnover: r(sum(w.map((x, i) => Math.max(0, now[i] - x)))),
      tested: r(vol(fitted, cut, panel.n)),
      fitted: r(vol(fitted, 0, cut)),
      /* How far the answer moves when the window grows: a direct look at instability. */
      drift: r(sum(w.map((x, i) => Math.abs(x - fitted[i]))) / 2),
    };
  });
  const base = { tested: r(vol(now, cut, panel.n)), fitted: r(vol(now, 0, cut)) };
  return {
    status: 'ok',
    from: panel.dates[1],
    split: panel.dates[cut],
    to: panel.dates.at(-1),
    observations: panel.n,
    shrinkage: r(all.intensity, 3),
    limits: { position: r(cap, 3), sector: sectorCap, keep, relaxed },
    current: base,
    rows,
    better: rows.filter((x) => x.tested < base.tested).map((x) => x.id),
  };
}
