/**
 * The ground a predictive signal has to stand on before anyone may call it one (Phase VI, Dec 28 2026).
 *
 *   point in time     an event counts from the first session after it was public, not from its own date
 *   survivorship      names that stopped trading stay in, and a list without them says so
 *   benchmark         every return is beside the market over the same days
 *   costs             a round trip is charged before anything is called a return
 *   many tests        every horizon and rule tried is counted, and the bar rises with the count
 *   walk-forward      a rule is chosen on the past and measured on days it has not seen
 *
 * This file does arithmetic on rows it is given. Nothing in Sonar's answers reads it yet: registry.js says
 * why. Pure.
 */
import { fit } from '../scenario/regression.js';

export const SIGNAL_VERSION = 'signal-study-v1';
export const MIN_EVENTS = 30;
export const DEFAULTS = { horizons: [5, 21, 63], costBps: 20, alpha: 0.05, folds: 4 };
const DAY = 864e5;
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

/**
 * Events as they could have been acted on. `publicAt` is when the record could first be read. An event
 * without one is refused, because its own date would let the study see the future.
 * @param {Array<{ ticker, eventAt?, publicAt, value? }>} events
 * @param {string[]} sessions  trading days, oldest first
 */
export function pointInTime(events, sessions) {
  const usable = [];
  const refused = { noPublicDate: 0, publicBeforeEvent: 0, outsideWindow: 0, duplicate: 0 };
  const seen = new Set();
  for (const e of events || []) {
    const pub = e.publicAt ? String(e.publicAt).slice(0, 10) : null;
    if (!pub || !/^\d{4}-\d\d-\d\d$/.test(pub)) refused.noPublicDate += 1;
    else if (e.eventAt && String(e.eventAt).slice(0, 10) > pub) refused.publicBeforeEvent += 1;
    else {
      /* Strictly after: a record that came out during or after a session is acted on the next day. */
      const entry = sessions.findIndex((d) => d > pub);
      const key = `${e.ticker}:${entry}`;
      if (entry < 0) refused.outsideWindow += 1;
      else if (seen.has(key)) refused.duplicate += 1;
      else {
        seen.add(key);
        usable.push({
          ...e,
          publicAt: pub,
          entry,
          lagDays: e.eventAt
            ? Math.round((new Date(pub) - new Date(String(e.eventAt).slice(0, 10))) / DAY)
            : null,
        });
      }
    }
  }
  return { events: usable.sort((a, b) => a.entry - b.entry), refused };
}

/** Whether names that no longer trade are in the prices. A list of survivors flatters any rule. */
export function survivorship({ events, delisted = null, prices }) {
  const names = [...new Set(events.map((e) => e.ticker))];
  const without = names.filter((t) => !prices[t]?.size);
  return {
    names: names.length,
    withoutPrices: without,
    knowsDelisted: Array.isArray(delisted),
    delisted: (delisted || []).filter((t) => names.includes(t)).length,
    ok: Array.isArray(delisted) && without.length === 0,
  };
}

/**
 * The return after each event less the market's, for each horizon in sessions, after costs. A name whose
 * prices stop inside the window is held to its last price and counted, never dropped.
 */
export function eventReturns({
  events,
  prices,
  benchmark,
  sessions,
  horizons = DEFAULTS.horizons,
  costBps = DEFAULTS.costBps,
}) {
  const cost = (2 * costBps) / 1e4;
  return horizons.map((h) => {
    const rows = [];
    let stopped = 0;
    let unfinished = 0;
    for (const e of events) {
      const px = prices[e.ticker];
      const a = sessions[e.entry];
      const endAt = e.entry + h;
      if (endAt >= sessions.length) {
        unfinished += 1;
        continue;
      }
      if (!px?.has(a) || !benchmark.has(a)) continue;
      let k = endAt;
      while (k > e.entry && !px.has(sessions[k])) k -= 1;
      if (k <= e.entry) continue;
      if (k < endAt) stopped += 1;
      const b = sessions[endAt];
      if (!benchmark.has(b)) continue;
      const own = px.get(sessions[k]) / px.get(a) - 1;
      const market = benchmark.get(b) / benchmark.get(a) - 1;
      rows.push({
        ticker: e.ticker,
        entry: e.entry,
        date: a,
        gross: own - market,
        net: own - market - cost,
      });
    }
    return { horizon: h, rows, stopped, unfinished, ...inference(rows, h) };
  });
}

/** Mean, error and p-value. Events whose windows overlap share days, so their errors allow for it. */
export function inference(rows, horizon) {
  if (rows.length < MIN_EVENTS) return { n: rows.length, enough: false };
  const x = [...rows].sort((a, b) => a.entry - b.entry);
  const y = x.map((r) => r.net);
  /* The most events open at once is how far one is linked to the next. */
  let lags = 0;
  for (let i = 0; i < x.length; i += 1) {
    let j = i;
    while (j + 1 < x.length && x[j + 1].entry - x[i].entry < horizon) j += 1;
    lags = Math.max(lags, j - i);
  }
  const f = fit(y, [], { lags: Math.min(lags, Math.floor(x.length / 3)) });
  const c = f?.coef[0];
  return {
    n: x.length,
    enough: true,
    mean: mean(y),
    meanGross: mean(x.map((r) => r.gross)),
    hit: y.filter((v) => v > 0).length / y.length,
    se: c?.se ?? null,
    t: c?.t ?? null,
    p: c?.t == null ? null : twoSided(c.t),
  };
}

/** Two-sided p-value from the normal distribution. */
export function twoSided(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return Math.min(1, poly * Math.exp(-x * x));
}

/** Benjamini-Hochberg: which of many tests stand once all of them are counted, the untold ones too. */
export function manyTests(tests, { alpha = DEFAULTS.alpha, tried = tests.length } = {}) {
  const m = Math.max(tried, tests.length);
  const sorted = tests.map((t, i) => ({ i, p: t.p ?? 1 })).sort((a, b) => a.p - b.p);
  let floor = 1;
  const q = Array(tests.length);
  for (let k = sorted.length - 1; k >= 0; k -= 1) {
    floor = Math.min(floor, (sorted[k].p * m) / (k + 1));
    q[sorted[k].i] = floor;
  }
  return tests.map((t, i) => ({ ...t, q: q[i], stands: q[i] <= alpha, tried: m }));
}

/**
 * Picks the best horizon on the past and measures it on the next stretch, fold after fold. Events whose
 * window reaches into the test stretch are left out of the choice.
 */
export function walkForward(study, { folds = DEFAULTS.folds } = {}) {
  const all = study.flatMap((s) => s.rows.map((r) => r.entry));
  if (!all.length) return { status: 'none', why: 'no events' };
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const width = (hi - lo + 1) / (folds + 1);
  const out = [];
  for (let k = 1; k <= folds; k += 1) {
    const a = lo + width * k;
    const b = a + width;
    const scored = study
      .map((s) => ({ h: s.horizon, rows: s.rows.filter((r) => r.entry + s.horizon < a) }))
      .filter((s) => s.rows.length >= MIN_EVENTS)
      .map((s) => ({ ...s, mean: mean(s.rows.map((r) => r.net)) }))
      .sort((x, y) => y.mean - x.mean);
    if (!scored.length) continue;
    const test = study
      .find((s) => s.horizon === scored[0].h)
      .rows.filter((r) => r.entry >= a && r.entry < b);
    if (!test.length) continue;
    out.push({
      fold: k,
      horizon: scored[0].h,
      chosenOn: scored[0].rows.length,
      inSample: scored[0].mean,
      n: test.length,
      outOfSample: mean(test.map((r) => r.net)),
    });
  }
  if (!out.length)
    return {
      status: 'none',
      why: `fewer than ${MIN_EVENTS} finished events before the first test stretch`,
    };
  const n = out.reduce((s, f) => s + f.n, 0);
  return {
    status: 'ok',
    folds: out,
    n,
    outOfSample: out.reduce((s, f) => s + f.outOfSample * f.n, 0) / n,
    inSample: mean(out.map((f) => f.inSample)),
    sameSign: out.every((f) => f.outOfSample > 0) || out.every((f) => f.outOfSample < 0),
  };
}

/** The whole study, with every reason it may not be believed. It never returns "validated". */
export function runStudy({
  id,
  events,
  prices,
  benchmark,
  sessions,
  delisted = null,
  tried = null,
  ...opt
}) {
  const o = { ...DEFAULTS, ...opt };
  const pit = pointInTime(events, sessions);
  const alive = survivorship({ events: pit.events, delisted, prices });
  const study = eventReturns({ events: pit.events, prices, benchmark, sessions, ...o });
  const tests = manyTests(
    study.filter((s) => s.enough),
    { alpha: o.alpha, tried: tried || o.horizons.length },
  );
  const forward = walkForward(study, o);
  const problems = [
    ...(pit.refused.noPublicDate
      ? [`${pit.refused.noPublicDate} events have no publication date and were left out.`]
      : []),
    ...(alive.knowsDelisted
      ? []
      : ['It is not known which names stopped trading, so the result may only show survivors.']),
    ...(alive.withoutPrices.length ? [`${alive.withoutPrices.length} names have no prices.`] : []),
    ...(tests.length ? [] : [`Fewer than ${MIN_EVENTS} finished events.`]),
    ...(tests.length && !tests.some((t) => t.stands)
      ? ['Nothing stands once every test tried is counted.']
      : []),
    ...(forward.status !== 'ok' ? [`No test on unseen days: ${forward.why}.`] : []),
    ...(forward.status === 'ok' && !forward.sameSign
      ? ['The effect changes sign on days it was not chosen on.']
      : []),
  ];
  return {
    id,
    version: SIGNAL_VERSION,
    status: 'exploratory',
    /* Clean means that a person may look at it. It does not mean that it works. */
    readyForReview: problems.length === 0,
    problems,
    pointInTime: pit.refused,
    survivorship: alive,
    tests: tests.map(({ rows, ...t }) => ({ ...t, events: rows.length })),
    forward,
    costBps: o.costBps,
  };
}
