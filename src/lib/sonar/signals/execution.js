/**
 * Running a historical study by a plan written down first (Phase VII-B, Dec 29 2026).
 *
 * The plan names the companies, the dates that decide what was known, the comparison, the sample, the coverage it
 * needs and every test it will make. It is fixed before the data is touched. Every test in it is reported, the
 * ones that found nothing too, and the bar rises with how many there were. A plan that needs a past the data
 * cannot rebuild does not run. What comes out is exploratory at most: nothing here makes a signal. Pure.
 */
import { acrossNames, correlationInterval, lagged, rolling, shifted } from '../cross/stats.js';
import { fit } from '../scenario/regression.js';
import { DATASET } from '../readiness/contracts.js';
import { MIN_EVENTS, eventReturns, manyTests, pointInTime, twoSided } from './study.js';

export const EXECUTION_VERSION = 'study-execution-v1';
export const METHODS = {
  event: 'Returns after an event, beside the market',
  matched_companies: 'Companies beside similar ones',
  matched_managers: 'The same managers in two quarters',
  rank: 'Order of companies on two figures',
  lagged: 'One figure some periods after another',
  rolling: 'Correlation over a moving window',
  several: 'Several figures at once',
  stability: 'Two stretches that share no day',
};
const NEEDS = [
  'id',
  'method',
  'hypothesis',
  'universe',
  'known',
  'benchmark',
  'sample',
  'coverage',
  'tests',
];

/**
 * Fixes a plan. Throws when a part is missing, so a study cannot be described after its result is known.
 * @param {{ id, method, hypothesis, universe: { label, criteria, historical: boolean }, known: string,
 *   benchmark: string, sample: string, coverage: number, tests: Array<{ id }>, needs?: Array<{ dataset, asKnown }> }} x
 *   `known`: which date decides what a reader could know. `coverage`: the least number of observations
 */
export function planStudy(x) {
  const lacks = NEEDS.filter(
    (k) => x?.[k] == null || x[k] === '' || (Array.isArray(x[k]) && !x[k].length),
  );
  if (lacks.length) throw new Error(`A study plan needs ${lacks.join(', ')}`);
  if (!METHODS[x.method]) throw new Error(`Unknown method ${x.method}`);
  const ids = x.tests.map((t) => t.id);
  if (new Set(ids).size !== ids.length) throw new Error('Two tests have one name');
  const blockers = (x.needs || [])
    .filter((n) => n.asKnown && DATASET[n.dataset]?.pointInTime?.ready !== 'yes')
    .map(
      (n) =>
        `${DATASET[n.dataset]?.label || n.dataset}: a past day cannot be rebuilt as it was known.`,
    );
  /* Today's list of companies has only the ones that survived. It can describe today and test nothing past. */
  if (x.predictive && !x.universe.historical)
    blockers.push(
      'The companies are the ones listed today, so ones that stopped trading are missing.',
    );
  return Object.freeze({
    ...x,
    version: EXECUTION_VERSION,
    methodLabel: METHODS[x.method],
    tests: Object.freeze(x.tests.map((t) => Object.freeze({ ...t }))),
    blockers: Object.freeze(blockers),
  });
}

const one = (r, n, p) => ({ value: r, n, p });
const byRank = (rows) => {
  const a = acrossNames(rows, { least: 10 });
  if (a.status !== 'ok') return { enough: false, n: a.n, why: a.why };
  /* Fisher's transform for a rank correlation, with its slightly larger error. */
  const z = Math.abs(a.value) < 1 ? Math.atanh(a.value) / Math.sqrt(1.06 / (a.n - 3)) : Infinity;
  return {
    ...one(a.value, a.n, Number.isFinite(z) ? twoSided(z) : 0),
    enough: true,
    interval: a.interval,
  };
};
const RUN = {
  rank: (t, d) => byRank(d.rows.map((r) => ({ x: r[t.x], y: r[t.y] }))),
  /* The same companies on both sides. The difference is tested, not each side. */
  matched_companies: (t, d) => paired(d.pairs, t),
  matched_managers: (t, d) => paired(d.pairs, t),
  event: (t, d) => {
    const { events, refused } = pointInTime(d.events, d.sessions);
    const [r] = eventReturns({ ...d, events, horizons: [t.horizon] });
    return r?.enough
      ? { enough: true, n: r.n, value: r.mean, p: r.p, refused }
      : {
          enough: false,
          n: r?.n || 0,
          why: `${r?.n || 0} events, and ${MIN_EVENTS} are needed.`,
          refused,
        };
  },
  lagged: (t, d) => {
    const r = lagged(d.rows, { lags: [t.lag] });
    const x = r.tests[0];
    return x?.enough
      ? { enough: true, n: x.n, value: x.value, p: x.p }
      : { enough: false, n: x?.n || 0, why: r.why || 'A look ahead is refused.' };
  },
  rolling: (t, d) => {
    const r = rolling(d.rows, t);
    return r.status === 'ok'
      ? {
          enough: true,
          n: r.observations,
          value: r.whole,
          p: null,
          path: r.points,
          interval: correlationInterval(r.whole, r.observations),
        }
      : { enough: false, n: d.rows.length, why: r.why };
  },
  several: (t, d) => {
    const rows = d.rows.filter((r) => [t.y, ...t.x].every((k) => Number.isFinite(r[k])));
    /* Fifteen observations a figure, or the fit describes the sample and nothing else. */
    if (rows.length < 15 * t.x.length)
      return {
        enough: false,
        n: rows.length,
        why: `${rows.length} observations, and ${15 * t.x.length} are needed.`,
      };
    const f = fit(
      rows.map((r) => r[t.y]),
      t.x.map((k) => rows.map((r) => r[k])),
    );
    const c = f?.coef[1];
    return c
      ? {
          enough: true,
          n: rows.length,
          value: c.value,
          p: c.t == null ? null : twoSided(c.t),
          r2: f.r2,
        }
      : {
          enough: false,
          n: rows.length,
          why: 'The figures move together too closely to be told apart.',
        };
  },
  stability: (t, d) => {
    const s = shifted(d.before, d.after);
    return s
      ? { enough: true, n: null, value: s.difference, p: s.p }
      : { enough: false, n: 0, why: 'One stretch has no estimate.' };
  },
};
function paired(pairs, t) {
  const v = (pairs || []).map((p) => p[t.a] - p[t.b]).filter(Number.isFinite);
  if (v.length < 10)
    return { enough: false, n: v.length, why: `${v.length} pairs, and 10 are needed.` };
  const m = v.reduce((s, x) => s + x, 0) / v.length;
  const se = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1) / v.length);
  return { enough: se > 0, n: v.length, value: m, p: se > 0 ? twoSided(m / se) : null };
}

/**
 * @returns {{ plan, status: 'held'|'ran', class: 'exploratory', results: object[], note: string }}
 *   every test in the plan has a result, in the plan's order
 */
export function runStudy(plan, data) {
  if (plan?.version !== EXECUTION_VERSION || !Object.isFrozen(plan))
    throw new Error('Run a plan made by planStudy()');
  const as = (x) => ({
    plan,
    class: 'exploratory',
    results: [],
    excluded: data?.excluded || [],
    ...x,
  });
  if (plan.blockers.length) return as({ status: 'held', note: plan.blockers.join(' ') });
  const raw = plan.tests.map((t) => {
    const r = RUN[plan.method](t, data);
    return { ...t, ...r, enough: Boolean(r.enough && (r.n == null || r.n >= plan.coverage)) };
  });
  const tested = manyTests(
    raw.filter((r) => r.enough && r.p != null),
    { tried: plan.tests.length },
  );
  const results = raw.map((r) => tested.find((x) => x.id === r.id) || r);
  return as({
    status: 'ran',
    results,
    note: `${plan.tests.length} ${plan.tests.length === 1 ? 'test was' : 'tests were'} planned, and all are reported.`,
  });
}
