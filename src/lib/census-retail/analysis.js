/**
 * Consumer Spending Trends: every derived figure the page shows, computed once from the
 * stored Census observations (Dec 5 2026 redesign). Pure and deterministic.
 *
 * Inputs are seasonally adjusted, nominal monthly series ({ [code]: [{ period, value }] })
 * plus, optionally, the stored U.S. consumer price index (not seasonally adjusted), which
 * is only ever compared year over year. Every comparison is by calendar month, never by
 * array position, and returns null when a month it needs is missing. Nothing is filled.
 */
import { CATEGORIES, CORE_CODE, GROUPS, TOTAL_CODE } from './categories.js';
import { indexSeries, mom, momentum3, shiftMonth, yoy } from './metrics.js';

/** The categories compared with each other: published subsectors, total excluded. */
export const COMPONENTS = CATEGORIES.filter((c) => c.code !== TOTAL_CODE);
/** Within this band a change counts as flat, so a 0.04% move is not "growth". */
export const NEUTRAL_BAND = { mom: 0.1, yoy: 0.25 };
/** Momentum acceleration threshold, percentage points of average monthly growth. */
export const ACCEL_BAND = 0.1;

const label = (code) => CATEGORIES.find((c) => c.code === code)?.label || code;
const round = (v, d = 1) => (Number.isFinite(v) ? Number(v.toFixed(d)) : null);

/** Value at a month, or null. */
export function at(points, period) {
  return indexSeries(points).byPeriod.get(period) ?? null;
}

/** % change over n months ending at `period` (calendar months), or null. */
export function changeOver(points, period, months) {
  const { byPeriod } = indexSeries(points);
  const cur = byPeriod.get(period);
  const base = byPeriod.get(shiftMonth(period, -months));
  return Number.isFinite(cur) && Number.isFinite(base) && base > 0 ? (cur / base - 1) * 100 : null;
}

/** The trailing `n` calendar months ending at `period`, oldest first. */
export function monthsEnding(period, n) {
  return Array.from({ length: n }, (_, i) => shiftMonth(period, i - (n - 1)));
}

/**
 * Sum of member series per month, only for months where every member has a value
 * (a derived grouping of distinct subsectors; never of overlapping aggregates).
 */
export function sumSeries(series, members) {
  const idx = members.map((m) => indexSeries(series[m]).byPeriod);
  if (idx.some((m) => !m.size)) return [];
  const periods = [...idx[0].keys()].sort();
  const out = [];
  for (const p of periods) {
    let total = 0;
    let ok = true;
    for (const m of idx) {
      const v = m.get(p);
      if (!Number.isFinite(v)) {
        ok = false;
        break;
      }
      total += v;
    }
    if (ok) out.push({ period: p, value: total });
  }
  return out;
}

/** Share of the trailing 12 months of a component in the total, or null. */
export function share12(points, totalPoints, period) {
  let a = 0;
  let b = 0;
  for (const p of monthsEnding(period, 12)) {
    const v = at(points, p);
    const t = at(totalPoints, p);
    if (!Number.isFinite(v) || !Number.isFinite(t)) return null;
    a += v;
    b += t;
  }
  return b > 0 ? (a / b) * 100 : null;
}

/** Average monthly growth over three months ending at `period`, or null. */
function avgMom3(points, period) {
  const vals = [0, 1, 2].map((i) => mom(points, shiftMonth(period, -i)));
  return vals.every(Number.isFinite) ? (vals[0] + vals[1] + vals[2]) / 3 : null;
}

/**
 * Momentum acceleration: the latest three months' average monthly growth against the
 * three before. improving / weakening beyond ACCEL_BAND points, else unchanged.
 */
export function acceleration(points, period) {
  const recent = avgMom3(points, period);
  const prior = avgMom3(points, shiftMonth(period, -3));
  if (recent == null || prior == null) return null;
  const diff = recent - prior;
  return {
    recent,
    prior,
    diff,
    state: diff > ACCEL_BAND ? 'improving' : diff < -ACCEL_BAND ? 'weakening' : 'unchanged',
  };
}

/** Cell class for the momentum matrix. */
export function classify(v, mode = 'mom') {
  if (!Number.isFinite(v)) return 'missing';
  const band = NEUTRAL_BAND[mode] ?? 0.1;
  if (Math.abs(v) < band) return 'flat';
  return v > 0 ? 'up' : 'down';
}

/** Cell intensity 0..1 for the matrix colour scale (capped so one outlier does not wash out the rest). */
export function intensity(v, mode = 'mom') {
  if (!Number.isFinite(v)) return 0;
  const cap = mode === 'yoy' ? 15 : 2;
  return Math.min(1, Math.abs(v) / cap);
}

/** Rows for the growth ranking: components with a comparable YoY at `period`. */
export function ranking(series, period) {
  const rows = [];
  const missing = [];
  for (const c of COMPONENTS) {
    const v = at(series[c.code], period) != null ? yoy(series[c.code], period) : null;
    if (Number.isFinite(v)) rows.push({ code: c.code, label: c.label, yoy: v });
    else missing.push(c.label);
  }
  rows.sort((a, b) => b.yoy - a.yoy);
  return { rows, missing };
}

/** Growth breadth across the components at `period` for `mode` ('mom' | 'yoy'). */
export function breadth(series, period, mode = 'yoy') {
  const counts = { up: 0, down: 0, flat: 0, missing: 0 };
  for (const c of COMPONENTS) {
    const v = mode === 'yoy' ? yoy(series[c.code], period) : mom(series[c.code], period);
    counts[at(series[c.code], period) == null ? 'missing' : classify(v, mode)] += 1;
  }
  return { ...counts, total: COMPONENTS.length };
}

/** The momentum matrix: components x the 12 months ending at `period`. */
export function matrix(series, period, mode = 'mom') {
  const months = monthsEnding(period, 12);
  const rows = COMPONENTS.map((c) => {
    const cells = months.map((p) => {
      const has = at(series[c.code], p) != null;
      const v = has ? (mode === 'yoy' ? yoy(series[c.code], p) : mom(series[c.code], p)) : null;
      return { period: p, value: v, cls: classify(v, mode), level: intensity(v, mode) };
    });
    return {
      code: c.code,
      label: c.label,
      cells,
      latest: cells[cells.length - 1].value,
      yoy: yoy(series[c.code], period),
      momentum: momentum3(series[c.code], period),
    };
  });
  return { months, rows, mode };
}

/** One signal row (latest MoM and YoY) for a series. */
function signal(id, labelText, points, period, extra = {}) {
  const has = at(points, period) != null;
  return {
    id,
    label: labelText,
    mom: has ? mom(points, period) : null,
    yoy: has ? yoy(points, period) : null,
    ...extra,
  };
}

/** Demand signals: official core aggregate, derived groupings, and two components. */
export function demandSignals(series, period, cpi = []) {
  const rows = [
    signal('core', 'Core retail sales (excluding autos and gasoline)', series[CORE_CODE], period, {
      official: true,
      note: 'Census aggregate 44W72.',
    }),
    ...GROUPS.map((g) =>
      signal(g.id, g.label, sumSeries(series, g.members), period, {
        official: false,
        note: g.note,
      }),
    ),
    signal('food', label('722'), series['722'], period, {
      official: true,
      note: 'Census category 722.',
    }),
    signal('nonstore', label('454'), series['454'], period, {
      official: true,
      note: 'Census category 454.',
    }),
  ];
  const total = signal('total', label(TOTAL_CODE), series[TOTAL_CODE], period);
  /* Prices: year over year only (the index is not seasonally adjusted). */
  const cpiAt = at(cpi, period);
  const cpiYoy = cpiAt != null ? yoy(cpi, period) : null;
  const price = {
    period,
    yoy: cpiYoy,
    reason:
      cpiAt == null
        ? 'No consumer price index reading for this month.'
        : cpiYoy == null
          ? 'No reading for the same month a year earlier.'
          : null,
  };
  return { rows, total, price, statements: signalStatements(rows, total, period) };
}

const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
const monthName = (p) => {
  const [y, m] = p.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

/** Deterministic sentences comparing signals with the total, only from real values. */
export function signalStatements(rows, total, period) {
  const out = [];
  if (!Number.isFinite(total.yoy)) return out;
  const comparable = rows.filter((r) => Number.isFinite(r.yoy));
  const core = comparable.find((r) => r.id === 'core');
  if (core) {
    const rel =
      core.yoy > total.yoy ? 'faster than' : core.yoy < total.yoy ? 'slower than' : 'in line with';
    out.push(
      `Core retail sales grew ${fmtPct(core.yoy)} year over year in ${monthName(period)}, ${rel} total retail and food services (${fmtPct(total.yoy)}).`,
    );
  }
  const others = comparable.filter((r) => r.id !== 'core');
  if (others.length) {
    const top = others.reduce((a, b) => (b.yoy > a.yoy ? b : a));
    const low = others.reduce((a, b) => (b.yoy < a.yoy ? b : a));
    if (top.id !== low.id) {
      out.push(
        `${top.label} grew fastest of these signals (${fmtPct(top.yoy)}); ${low.label.charAt(0).toLowerCase()}${low.label.slice(1)} grew least (${fmtPct(low.yoy)}).`,
      );
    }
  }
  return out;
}

/** Selected-category research figures. */
export function categoryDetail(series, code, period) {
  const points = series[code] || [];
  const total = series[TOTAL_CODE] || [];
  const has = at(points, period) != null;
  const y = has ? yoy(points, period) : null;
  const ty = yoy(total, period);
  const c3 = has ? changeOver(points, period, 3) : null;
  const t3 = changeOver(total, period, 3);
  const recent = monthsEnding(period, 6)
    .reverse()
    .map((p) => ({
      period: p,
      value: at(points, p),
      mom: at(points, p) != null ? mom(points, p) : null,
    }));
  let statement = null;
  if (code !== TOTAL_CODE && Number.isFinite(c3) && Number.isFinite(t3)) {
    const dir = (v) => (v > 0 ? 'rose' : v < 0 ? 'fell' : 'were unchanged');
    statement = `${label(code)} sales ${dir(c3)} ${Math.abs(c3).toFixed(1)}% over the three months to ${monthName(period)}, while total retail and food services ${dir(t3)} ${Math.abs(t3).toFixed(1)}%.`;
  }
  return {
    code,
    label: label(code),
    period: has ? period : null,
    latest: has ? at(points, period) : null,
    mom: has ? mom(points, period) : null,
    yoy: y,
    momentum3: has ? momentum3(points, period) : null,
    change3: c3,
    totalChange3: t3,
    relative: Number.isFinite(y) && Number.isFinite(ty) && code !== TOTAL_CODE ? y - ty : null,
    accel: has ? acceleration(points, period) : null,
    recent,
    statement,
  };
}

/** Table rows: summary metrics, 12-month share of the total, and a 12-month trend. */
export function tableRows(series, period) {
  const total = series[TOTAL_CODE] || [];
  return CATEGORIES.map((c) => {
    const points = series[c.code] || [];
    const has = at(points, period) != null;
    return {
      code: c.code,
      label: c.label,
      sector: c.sector,
      period: has ? period : null,
      latest: has ? at(points, period) : null,
      mom: has ? mom(points, period) : null,
      yoy: has ? yoy(points, period) : null,
      momentum3: has ? momentum3(points, period) : null,
      share: c.code === TOTAL_CODE ? (has ? 100 : null) : share12(points, total, period),
      trend: monthsEnding(period, 12).map((p) => ({ period: p, value: at(points, p) })),
    };
  });
}

/* ---------------- What changed this month ---------------- */

/** A: latest aggregate MoM against the average of the three months before it. */
export function findingMomentum(series, period) {
  const t = series[TOTAL_CODE];
  const latest = mom(t, period);
  const prior = [1, 2, 3].map((i) => mom(t, shiftMonth(period, -i)));
  if (!Number.isFinite(latest) || !prior.every(Number.isFinite)) return null;
  const avg = prior.reduce((a, b) => a + b, 0) / 3;
  const rel =
    latest > avg + ACCEL_BAND ? 'above' : latest < avg - ACCEL_BAND ? 'below' : 'in line with';
  return {
    id: 'momentum',
    title:
      rel === 'above'
        ? 'Monthly spending growth picked up'
        : rel === 'below'
          ? 'Monthly spending growth slowed'
          : 'Monthly spending growth held steady',
    text: `Total retail and food services sales changed ${fmtPct(latest)} in ${monthName(period)}, ${rel} the ${fmtPct(avg)} average of the previous three months.`,
    values: { latest, average: avg },
    ref: TOTAL_CODE,
    caveat: 'Nominal, seasonally adjusted; the latest month is an advance estimate.',
  };
}

/** B: strongest and weakest comparable YoY among the components. */
export function findingLeadership(series, period) {
  const { rows } = ranking(series, period);
  if (rows.length < 2) return null;
  const top = rows[0];
  const low = rows[rows.length - 1];
  return {
    id: 'leadership',
    title: `${top.label} led year-over-year growth`,
    text: `${top.label} sales grew ${fmtPct(top.yoy)} from ${monthName(shiftMonth(period, -12))}, the fastest of ${rows.length} categories; ${low.label.charAt(0).toLowerCase()}${low.label.slice(1)} ${low.yoy < 0 ? 'fell' : 'grew'} ${fmtPct(low.yoy)}, the ${low.yoy < 0 ? 'largest decline' : 'slowest'}.`,
    values: { top: top.yoy, low: low.yoy },
    ref: top.code,
    caveat:
      top.code === '447'
        ? 'Gasoline station sales move with fuel prices, not only volumes.'
        : 'Nominal growth, not adjusted for prices.',
  };
}

/** C: one category growing while another contracts, month over month. */
export function findingDivergence(series, period) {
  const vals = COMPONENTS.map((c) => ({ c, v: mom(series[c.code], period) })).filter(
    (x) => Number.isFinite(x.v) && at(series[x.c.code], period) != null,
  );
  const up = vals.filter((x) => classify(x.v) === 'up').sort((a, b) => b.v - a.v)[0];
  const down = vals.filter((x) => classify(x.v) === 'down').sort((a, b) => a.v - b.v)[0];
  if (!up || !down) return null;
  return {
    id: 'divergence',
    title: 'Categories moved in opposite directions',
    text: `${up.c.label} rose ${fmtPct(up.v)} in ${monthName(period)} while ${down.c.label.charAt(0).toLowerCase()}${down.c.label.slice(1)} fell ${fmtPct(down.v)}, month over month.`,
    values: { up: up.v, down: down.v },
    ref: up.c.code,
    caveat: 'One month of change; advance estimates are revised.',
  };
}

/** D: how many components grew versus contracted year over year. */
export function findingBreadth(series, period) {
  const b = breadth(series, period, 'yoy');
  const n = b.up + b.down + b.flat;
  if (n < 3) return null;
  return {
    id: 'breadth',
    title:
      b.up > b.down
        ? 'Growth was broad across categories'
        : b.up < b.down
          ? 'More categories contracted than grew'
          : 'Growth was evenly split',
    text: `${b.up} of ${n} categories grew year over year in ${monthName(period)}, ${b.down} contracted${b.flat ? ` and ${b.flat} were flat` : ''}.`,
    values: b,
    ref: TOTAL_CODE,
    caveat:
      'Counts tracked store categories, not their size; a small category weighs as much as a large one.',
  };
}

/** E: a category whose monthly change reversed after at least three months the other way. */
export function findingInflection(series, period) {
  const hits = [];
  for (const c of COMPONENTS) {
    const latest = mom(series[c.code], period);
    const prior = [1, 2, 3].map((i) => mom(series[c.code], shiftMonth(period, -i)));
    if (!Number.isFinite(latest) || !prior.every(Number.isFinite)) continue;
    const cl = classify(latest);
    const pc = prior.map((v) => classify(v));
    if (cl === 'up' && pc.every((x) => x === 'down')) hits.push({ c, latest, prior, turn: 'up' });
    if (cl === 'down' && pc.every((x) => x === 'up')) hits.push({ c, latest, prior, turn: 'down' });
  }
  if (!hits.length) return null;
  const h = hits.sort((a, b) => Math.abs(b.latest) - Math.abs(a.latest))[0];
  return {
    id: 'inflection',
    title: `${h.c.label} ${h.turn === 'up' ? 'turned up' : 'turned down'}`,
    text: `${h.c.label} sales ${h.turn === 'up' ? 'rose' : 'fell'} ${fmtPct(h.latest)} in ${monthName(period)} after three months of ${h.turn === 'up' ? 'declines' : 'gains'}.`,
    values: { latest: h.latest, prior: h.prior },
    ref: h.c.code,
    caveat: 'A single reversal; it may be revised or not persist.',
  };
}

/** Up to three findings, in priority order, each only when the data supports it. */
export function findings(series, period) {
  const all = [
    findingMomentum(series, period),
    findingLeadership(series, period),
    findingInflection(series, period) || findingDivergence(series, period),
    findingBreadth(series, period),
  ].filter(Boolean);
  return all.slice(0, 3);
}

/* ---------------- the whole model ---------------- */

/** Everything the page shows, from one pass over the series. */
export function analyze({ series = {}, cpi = [] } = {}) {
  const totalIdx = indexSeries(series[TOTAL_CODE]);
  const period = totalIdx.periods[totalIdx.periods.length - 1] || null;
  if (!period) return { period: null, empty: true };
  const total = series[TOTAL_CODE];
  const rank = ranking(series, period);
  return {
    period,
    empty: false,
    firstPeriod: totalIdx.periods[0],
    kpis: {
      total: at(total, period),
      mom: mom(total, period),
      yoy: yoy(total, period),
      /* The same measure a month earlier, to say whether growth slowed. */
      yoyPrior: yoy(total, shiftMonth(period, -1)),
      leader: rank.rows[0] || null,
    },
    signals: demandSignals(series, period, cpi),
    ranking: rank,
    breadth: breadth(series, period, 'yoy'),
    table: tableRows(series, period),
    findings: findings(series, period),
  };
}

export { round };
