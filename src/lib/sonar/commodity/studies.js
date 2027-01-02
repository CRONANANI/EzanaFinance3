/**
 * What past events did to commodity prices, as studies (Jan 2 2027). The shape is scenario/figures.js, so the full
 * page and the assistant draw them with the components they already have.
 *
 *   figures      the largest rise and fall among the cases, another market, and the latest price
 *   lines        every case on one axis: months from the event, and 100 in the month before it
 *   history      the prices and changes behind the lines
 *   older        cases from before the benchmark existed, on the benchmark of their time, never joined to it
 *   daily        the same by trading day, where daily prices reach back to the event
 *   commodities  what other markets did over the same months of one case
 *   peaks        the same case further on, and when each market was highest
 *   correlation  how closely each moves with the lead, month by month, over one long sample
 *   stability    the same in shorter windows, because it changes
 *   supply       oil output of the countries involved, before and after
 *   cases        what was behind each case, with its source
 *   paths        how a shock reaches costs, trade and prices
 *
 * Each study needs only its own observations. One market without data leaves its own row out and says so; the
 * rest stands. Nothing is a forecast, and no change is called an effect of its event. Pure.
 */
import {
  MIN_CHANGES,
  STEADY_CHANGES,
  correlateMonthly,
  eventStudyDaily,
  eventStudyMonthly,
  extremesMonthly,
  monthIndex,
  monthOf,
  rollingCorrelation,
} from '../finmodel/event-study.js';
import { figure, ok } from '../scenario/figures.js';
import { COMMODITY, COMMODITY_SOURCE, COMPARED } from './universe.js';
import { episodesFor } from './episodes.js';

export const SHOCKS_VERSION = 'commodity-shocks-v1';
export const SHOCK_PANEL = 'marketHistory';
/* One sample for every pair, long enough to hold calm years and troubled ones. */
const SAMPLE_FROM = '2000-02';
const BEFORE = 3;
const AFTER = 12;
const MARK = 1;

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
export const monthName = (p, short = false) => {
  const [y, m] = p.split('-');
  const n = MONTHS[Number(m) - 1];
  return `${short ? n.slice(0, 3) : n} ${y}`;
};
const pct = (v) =>
  ok(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1).replace(/^-0\.0$/, '0.0')}%` : 'N/A';
const price = (v) =>
  ok(v)
    ? `$${v.toLocaleString('en-US', v >= 1000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'N/A';
const coef = (r) => `${r > 0 ? '+' : ''}${r.toFixed(2)}`.replace(/^[-+]0\.00$/, '0.00');
const and = (xs) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
const label = (e) => `${e.name}, ${monthName(e.month, true)}`;
/* "2008 recession" has its year already. */
const dated = (e) => (/\d{4}/.test(e.name) ? e.name : `${e.name}, ${e.month.slice(0, 4)}`);

const PRICE_LIMITS = [
  'Prices are monthly averages in dollars of the day, not adjusted for inflation. A daily high can be well above them.',
  'A change after an event is not the effect of the event. Stocks, demand, other producers, interest rates and what was expected beforehand moved prices too.',
];
const study = (id, title, x) => ({
  id,
  version: SHOCKS_VERSION,
  title,
  status: 'ok',
  why: null,
  says: null,
  inputs: [],
  outputs: [],
  assumptions: [],
  notes: [],
  panels: [SHOCK_PANEL],
  horizon: null,
  ...x,
});
const change = (id, v, date) => figure(id, v, 'calculated', { unit: 'percent', date });

/* Why a market has no figures, in a reader's words. The reader's outcome decides, never a guess. */
const WHY = {
  failed: 'The stored prices did not answer in time',
  timeout: 'The stored prices did not answer in time',
  empty: 'No stored price covers these months',
};

function usable(series, id) {
  const c = COMMODITY[id];
  const s = series?.[id];
  if (!c || !s?.rows?.length) return null;
  const rows = s.rows
    .filter((r) => r.period >= c.from && (!c.until || r.period <= c.until))
    .map((r) => ({ period: r.period, price: r.value }));
  return rows.length ? { c, rows, last: rows.at(-1).period } : null;
}

/** Each case measured on one benchmark, those it has a price for. */
const measured = (m, episodes) =>
  episodes
    .map((e) => ({ e, s: eventStudyMonthly(m.rows, e.month) }))
    .filter((x) => x.s.status !== 'missing-baseline' && x.s.points.some((p) => p.price != null));
const at = (x, offset) => x.s.points.find((p) => p.offset === offset);

/* ── the price itself, with the events on it ───────────────────────────── */

/* What a reader meets first: the whole history on record, with each event where it happened. */
function priceStudy(m, cases, older) {
  const points = m.rows.filter((r) => ok(r.price)).map((r) => ({ x: r.period, y: r.price }));
  if (points.length < 24) return null;
  const low = points.reduce((a, b) => (b.y < a.y ? b : a));
  const high = points.reduce((a, b) => (b.y > a.y ? b : a));
  const row = (x, o) => {
    const p = at(x, o);
    return p?.changePct == null
      ? null
      : {
          label: o === 1 ? 'One month on' : `${o} months on`,
          text: `${pct(p.changePct)}, ${price(p.price)}`,
          tone: p.changePct > 0 ? 'pos' : p.changePct < 0 ? 'neg' : null,
        };
  };
  return study('shock_price', `${m.c.label}, with the events marked`, {
    entity: m.c.label,
    horizon: `${monthName(points[0].x)} to ${monthName(points.at(-1).x)}`,
    says: `Between ${monthName(points[0].x)} and ${monthName(points.at(-1).x)}, the monthly average was lowest in ${monthName(low.x)} (${price(low.y)}) and highest in ${monthName(high.x)} (${price(high.y)}).`,
    series: {
      unit: `US$ ${m.c.unit.replace(/^an? /, 'per ')}`,
      basis: 'Monthly average',
      short: m.c.label,
      points,
      events: cases.map((x) => ({
        id: x.e.id,
        title: x.e.name,
        x: x.e.month,
        when: monthName(x.e.month, true),
        text: `${x.e.dated ? `${x.e.dated}. ` : ''}${x.e.mechanism}`,
        rows: [
          { label: 'Month before', text: price(x.s.baseline), tone: null },
          row(x, 1),
          row(x, 3),
          row(x, 12),
        ].filter(Boolean),
        source: x.e.source,
        limit: 'The change is measured around the event. Other things moved the price too.',
      })),
    },
    outputs: [
      figure('low', low.y, 'observed', { unit: 'USD', date: low.x }),
      figure('high', high.y, 'observed', { unit: 'USD', date: high.x }),
    ],
    method:
      'Monthly average prices as published. Each event stands in the first month in which the market could respond, and its changes are from the average of the month before.',
    limits: [
      ...PRICE_LIMITS,
      'Events were chosen for their weight in this market and the evidence on record. They are not every event of the period.',
      ...(older.length
        ? ['Earlier events were measured on another benchmark and have a table of their own.']
        : []),
    ],
  });
}

/* ── what else moves with it ───────────────────────────────────────────── */

/* Gold pays no interest and is priced in dollars. Both are measured here; what central banks buy is not. */
function driversStudy(m, drivers) {
  const as = (r) => (r?.rows || []).map((x) => ({ period: x.period, price: x.value }));
  const dollar = as(drivers?.dollar);
  const cpi = new Map(as(drivers?.cpi).map((r) => [monthIndex(r.period), r.price]));
  /* The rate less what prices rose over the same year, where both are on record. */
  const real = as(drivers?.policy).flatMap((r) => {
    const i = monthIndex(r.period);
    const [now, then] = [cpi.get(i), cpi.get(i - 12)];
    return ok(r.price) && ok(now) && ok(then) && then > 0
      ? [{ period: r.period, price: r.price - 100 * (now / then - 1) }]
      : [];
  });
  const rows = [
    ['dollar', 'US dollar', dollar, 'log'],
    ['real', 'US interest rate after inflation', real, 'difference'],
  ]
    .map(([key, name, b, second]) => {
      if (b.length < STEADY_CHANGES + 1) return null;
      const to = [m.last, b.at(-1).period].sort()[0];
      const from = monthOf(
        Math.max(
          monthIndex(b[0].period),
          monthIndex(m.rows[0].period),
          monthIndex(SAMPLE_FROM) - 1,
        ) + 1,
      );
      const c = correlateMonthly(m.rows, b, { from, to, second });
      return c.r == null ? null : { key, name, c, from, to };
    })
    .filter(Boolean);
  if (!rows.length) return null;
  const how = (r) => (r <= -0.1 ? 'against' : r >= 0.1 ? 'with' : 'independently of');
  return study('shock_drivers', `What ${m.c.label} moves against`, {
    entity: m.c.label,
    says: `${rows.map((x, i) => `${i ? 'it' : m.c.label} moved ${how(x.c.r)} the ${x.name} (${coef(x.c.r)})`).join(', and ')}.`,
    bars: {
      unit: 'correlation, -1 to +1',
      scale: 'correlation',
      noun: 'measures',
      rows: rows.map((x) => ({
        key: x.key,
        label: `${x.name} (${x.c.n} months)`,
        value: x.c.r,
        text: coef(x.c.r),
      })),
      note: `Below zero, the two usually moved in opposite directions. ${rows.map((x) => `${x.name}: ${monthName(x.from, true)} to ${monthName(x.to, true)}`).join('. ')}.`,
    },
    outputs: rows.map((x) =>
      figure(x.key, x.c.r, 'estimated', { unit: 'correlation', date: x.to }),
    ),
    method:
      'Correlation of monthly changes. The dollar is its broad value against trading partners (Bank for International Settlements). The interest rate is the US policy rate less the rise in consumer prices over the same year (BIS and IMF), and its change is in points.',
    limits: [
      'Moving together is not one causing the other, and the link was stronger in some years than in others.',
      'What central banks buy, and what inflation people expect, are not measured here.',
    ],
  });
}

/* ── the cases on one axis ─────────────────────────────────────────────── */

const axis = Array.from({ length: BEFORE + AFTER + 1 }, (_, i) => i - BEFORE);
const axisName = (o) =>
  o === -1
    ? 'Month before'
    : o < 0
      ? `${-o} months before`
      : o === 0
        ? 'Month of the event'
        : `${o} ${o === 1 ? 'month' : 'months'} after`;

function linesStudy(m, cases) {
  const lines = cases.map(({ e }) => ({
    id: e.id,
    label: label(e),
    points: eventStudyMonthly(m.rows, e.month, axis).points.map((p) => ({
      x: axisName(p.offset),
      y: p.index == null ? null : Math.round(p.index * 10) / 10,
    })),
  }));
  const rose = cases.filter((x) => (at(x, MARK)?.changePct ?? 0) > 0);
  const fell = cases.filter((x) => (at(x, MARK)?.changePct ?? 0) < 0);
  const counted = rose.length + fell.length;
  return study('shock_lines', `${m.c.label} before and after each event`, {
    entity: m.c.label,
    horizon: `${BEFORE} months before to ${AFTER} months after`,
    says:
      counted < 2
        ? null
        : rose.length && fell.length
          ? `One month on, ${m.c.label} was higher than in the month before the event in ${rose.length} of these ${counted} cases and lower in ${fell.length}.`
          : `One month on, ${m.c.label} was ${rose.length ? 'higher' : 'lower'} than in the month before the event in all ${counted} of these cases.`,
    lines: {
      unit: '100 is the average of the month before the event',
      base: 100,
      show: axis.indexOf(MARK),
      event: axis.indexOf(0),
      lines,
    },
    outputs: cases.map((x) => change(`${x.e.id}_1m`, at(x, MARK)?.changePct, at(x, MARK)?.period)),
    method:
      'Each monthly average divided by the average of the month before the event, times 100. Months are counted from the event, so cases from different years share one axis.',
    limits: [
      ...PRICE_LIMITS,
      'The cases were chosen for their weight in the market, not at random. How many rose says nothing about the next one.',
    ],
  });
}

function historyStudy(m, cases, id = 'shock_history', title = null, limits = []) {
  const offs = [0, 1, 3, 6, 12];
  return study(id, title || `${m.c.label}, case by case`, {
    entity: m.c.label,
    table: {
      corner: 'Event',
      unit: `Dollars ${m.c.unit}, change from the month before`,
      columns: [
        { id: 'base', label: 'Month before' },
        ...offs.map((o) => ({
          id: `m${o}`,
          label: o === 0 ? 'Event month' : `${o} ${o === 1 ? 'month' : 'months'} on`,
        })),
      ],
      rows: cases.map((x) => ({
        id: x.e.id,
        label: label(x.e),
        cells: [
          { text: price(x.s.baseline), sub: monthName(x.s.baselinePeriod, true) },
          ...offs.map((o) => {
            const p = at(x, o);
            return p?.price == null
              ? { text: 'N/A', sub: null, why: `No price for ${monthName(p.period)} yet` }
              : { text: pct(p.changePct), sub: price(p.price) };
          }),
        ],
      })),
    },
    outputs: cases.flatMap((x) =>
      x.s.points
        .filter((p) => p.price != null)
        .map((p) => change(`${x.e.id}_${p.offset}m`, p.changePct, p.period)),
    ),
    method:
      'The change is the monthly average over the average of the month before the event, less one. Every column uses the same baseline.',
    limits: [...PRICE_LIMITS, ...limits],
  });
}

/** Daily closes of the nearest contract. Another price than the monthly average, so it has its own table. */
function dailyStudy(m, cases, daily) {
  if (!daily?.points?.length) return null;
  const rows = daily.points.map((p) => ({ date: p.d, price: p.v }));
  const got = cases
    .filter(({ e }) => e.day)
    .map(({ e }) => ({ e, s: eventStudyDaily(rows, e.day) }))
    .filter((x) => x.s.points.some((p) => p.price != null) && x.s.priorPct != null);
  if (!got.length) return null;
  const cell = (v, sub) =>
    v == null ? { text: 'N/A', why: 'Not that many trading days yet' } : { text: pct(v), sub };
  return study('shock_daily', `${m.c.label} by trading day`, {
    entity: m.c.label,
    table: {
      corner: 'Event',
      unit: 'Change from the last close before the event',
      columns: [
        { id: 'prior', label: '20 days before' },
        ...got[0].s.points.map((p) => ({
          id: `d${p.offset}`,
          label: `Day ${p.offset}`,
        })),
      ],
      rows: got.map(({ e, s }) => ({
        id: e.id,
        label: e.name,
        cells: [
          cell(s.priorPct, 'up to the event'),
          ...s.points.map((p) => cell(p.changePct, p.price == null ? null : price(p.price))),
        ],
      })),
    },
    outputs: got.flatMap(({ e, s }) =>
      s.points
        .filter((p) => p.price != null)
        .map((p) => change(`${e.id}_d${p.offset}`, p.changePct, p.date)),
    ),
    notes: ['Day 1 is the first trading day that could respond.'],
    method:
      'Daily closing prices of the nearest futures contract. Each change is from the last close before the day of the event, counted in trading days.',
    limits: [
      'A futures price, which is not the monthly average used above, and the contract changes each month.',
      PRICE_LIMITS[1],
      'Daily prices go back five years, so earlier events are not here.',
    ],
  });
}

/* ── other markets over the same months ────────────────────────────────── */

/** The case that touched most markets, out of those the question is about. The named one comes first. */
const widest = (cases, ask) =>
  cases.find((x) => ask.named[0] === x.e.id && ask.named.length === 1) ||
  [...cases].sort((a, b) => b.e.touches.length - a.e.touches.length)[0] ||
  null;

function marketsStudies(all, lead, x) {
  const { e } = x;
  const got = all
    .map((m) => ({ m, s: eventStudyMonthly(m.rows, e.month), x: extremesMonthly(m.rows, e.month) }))
    .filter((r) => r.s.points.find((p) => p.offset === MARK)?.price != null);
  if (got.length < 2) return [];
  const one = (r, o) => r.s.points.find((p) => p.offset === o);
  const rows = [...got].sort((a, b) => one(b, MARK).changePct - one(a, MARK).changePct);
  const base = monthName(monthOf(monthIndex(e.month) - 1));
  const then = monthName(monthOf(monthIndex(e.month) + MARK));
  const top = rows[0];
  const bottom = rows.at(-1);
  const bars = study('shock_commodities', `Other markets: ${label(e)}`, {
    entity: lead.c.label,
    horizon: `${base} to ${then}`,
    says: `From ${base} to ${then}, ${top.m.c.label} changed by ${pct(one(top, MARK).changePct)}, the most of these markets, and ${bottom.m.c.label} by ${pct(one(bottom, MARK).changePct)}, the least.`,
    caseName: e.name,
    bars: {
      unit: '% change',
      noun: 'markets',
      rows: rows.map((r) => ({
        key: r.m.c.id,
        label: r.m.c.label,
        value: one(r, MARK).changePct / 100,
        text: pct(one(r, MARK).changePct),
        on: r.m.c.id === lead.c.id,
      })),
      note: `${base} average to ${then} average, each in its own price. The marked bar is ${lead.c.label}.`,
    },
    outputs: rows.map((r) => change(r.m.c.id, one(r, MARK).changePct, one(r, MARK).period)),
    method:
      'The same two months for every market: the month before the event and the month after it.',
    limits: [
      ...PRICE_LIMITS,
      'One event. A market that rose here may not rise after another, and a large rise does not mean it follows oil.',
      ...new Set(rows.map((r) => r.m.c.note).filter(Boolean)),
    ],
  });
  const peaks = study('shock_peaks', 'The same markets over the following year', {
    entity: lead.c.label,
    table: {
      corner: 'Market',
      unit: `Change from ${base}`,
      columns: [
        { id: 'm1', label: '1 month on' },
        { id: 'm6', label: '6 months on' },
        { id: 'm12', label: '12 months on' },
        { id: 'high', label: 'Highest month' },
      ],
      rows: rows.map((r) => ({
        id: r.m.c.id,
        label: r.m.c.label,
        cells: [
          ...[1, 6, 12].map((o) => {
            const p = one(r, o);
            return p?.price == null
              ? { text: 'N/A', why: 'No price for that month yet' }
              : { text: pct(p.changePct) };
          }),
          {
            text: pct(100 * (r.x.high.price / r.s.baseline - 1)),
            sub: monthName(r.x.high.period, true),
          },
        ],
      })),
    },
    notes: ['Each market was highest in its own month, so the last column is not one moment.'],
    method:
      'Changes from the month before the event. The highest month is the highest monthly average from the event month to twelve months after it.',
    limits: PRICE_LIMITS,
  });
  return [bars, peaks];
}

/* ── how closely they move ─────────────────────────────────────────────── */

function correlationStudies(all, lead, { from, to, around }) {
  const others = all.filter((m) => m.c.id !== lead.c.id);
  const start = from;
  const got = others.map((m) => {
    const first = [start, monthOf(monthIndex(m.rows[0].period) + 1)].sort().at(-1);
    return {
      m,
      c:
        first <= to
          ? correlateMonthly(lead.rows, m.rows, { from: first, to })
          : { r: null, n: 0, missing: 0 },
    };
  });
  const rows = got.filter((x) => x.c.r != null).sort((a, b) => b.c.r - a.c.r);
  if (rows.length < 2) return [];
  const ns = rows.map((x) => x.c.n).sort((a, b) => a - b);
  const usual = ns[Math.floor(ns.length / 2)];
  const short = rows.some((x) => x.c.n < STEADY_CHANGES);
  const gone = got.filter((x) => x.c.r == null).map((x) => x.m.c.label);
  const gaps = rows.filter((x) => x.c.missing > 0);
  const top = rows[0];
  const low = rows.at(-1);
  const span = `${monthName(start)} to ${monthName(to)}`;
  const chart = study('shock_correlation', `How closely each moves with ${lead.c.label}`, {
    entity: lead.c.label,
    horizon: span,
    says: `From ${span}, ${top.m.c.label} moved most like ${lead.c.label} from month to month (${coef(top.c.r)}) and ${low.m.c.label} least (${coef(low.c.r)}).`,
    bars: {
      unit: 'correlation, -1 to +1',
      scale: 'correlation',
      noun: 'markets',
      rows: rows.map((x) => ({
        key: x.m.c.id,
        label: x.c.n === usual ? x.m.c.label : `${x.m.c.label} (${x.c.n} months)`,
        value: x.c.r,
        text: coef(x.c.r),
      })),
      note: `+1 is always the same direction, 0 is no pattern. ${usual} monthly changes for each, ${span}.`,
    },
    outputs: rows.map((x) =>
      figure(x.m.c.id, x.c.r, 'estimated', { unit: 'correlation', date: to }),
    ),
    method: `Pearson correlation of monthly log changes in average prices, over the months both have and only between months that follow each other. At least ${MIN_CHANGES} changes are needed.`,
    limits: [
      'Moving together is not one causing the other. Both can follow demand, the dollar or the same news.',
      'This covers all months, calm ones included. It does not measure what happens in a war.',
      ...(short
        ? [
            `Fewer than ${STEADY_CHANGES} changes is a small sample, and the figure could be quite different in another period.`,
          ]
        : []),
      ...(gaps.length
        ? [
            `Months without a price are left out: ${and(gaps.map((x) => `${x.m.c.label} ${x.c.missing}`))}.`,
          ]
        : []),
      ...(gone.length ? [`Too few months for ${and(gone)}.`] : []),
      ...new Set(rows.map((x) => x.m.c.note).filter(Boolean)),
    ],
  });
  const near = around
    ? { from: monthOf(monthIndex(around.month) - 12), to: monthOf(monthIndex(around.month) + 11) }
    : null;
  const picks = rows.slice(0, 10);
  const table = study('shock_stability', 'Does that hold in every period?', {
    entity: lead.c.label,
    says: `The same measure over shorter periods. It changes, so no single figure is a fixed relationship.`,
    table: {
      corner: 'Market',
      unit: `Correlation with ${lead.c.label}`,
      columns: [
        { id: 'w24', label: '24 months' },
        { id: 'w36', label: '36 months' },
        { id: 'w60', label: '60 months' },
        ...(near ? [{ id: 'near', label: `Around ${monthName(around.month, true)}` }] : []),
      ],
      rows: picks.map(({ m }) => {
        const last = [m.last, to].sort()[0];
        const w = rollingCorrelation(lead.rows, m.rows, { to: last });
        const n = near && near.to <= m.last ? correlateMonthly(lead.rows, m.rows, near) : null;
        const cell = (c, months) =>
          c?.r == null
            ? { text: 'N/A', why: 'Too few months on record' }
            : { text: coef(c.r), sub: c.n === months ? null : `${c.n} months` };
        return {
          id: m.c.id,
          label: m.c.label,
          cells: [...w.map((c) => cell(c, c.months)), ...(near ? [cell(n, 24)] : [])],
        };
      }),
    },
    notes: [
      `${near ? 'The first three end' : 'Each ends'} in ${monthName(to)}.`,
      ...(near
        ? [
            `Around ${monthName(around.month, true)} is twelve months before the event and twelve from it.`,
          ]
        : []),
    ],
    method: 'The same correlation, in windows that end with the latest month on record.',
    limits: [
      `Under ${STEADY_CHANGES} monthly changes, one unusual month can change the figure.`,
      'Moving together is not one causing the other.',
    ],
  });
  return [chart, table];
}

/* ── supply, cases and how it spreads ──────────────────────────────────── */

const LAND = {
  RUS: 'Russia',
  LBY: 'Libya',
  SAU: 'Saudi Arabia',
  IRQ: 'Iraq',
  ARE: 'the United Arab Emirates',
  KWT: 'Kuwait',
  IRN: 'Iran',
};
function supplyStudy(cases, output) {
  if (!output) return null;
  const rows = cases
    .filter((x) => x.e.output.length)
    .map(({ e }) => {
      const from = monthOf(monthIndex(e.month) - 1);
      const to = monthOf(monthIndex(e.month) + 3);
      const v = e.output.map((c) => [output[c]?.[from], output[c]?.[to]]);
      if (!v.every(([a, b]) => ok(a) && ok(b))) return null;
      const sum = (i) => v.reduce((s, r) => s + r[i], 0);
      return { e, from, to, before: sum(0), after: sum(1), change: sum(1) - sum(0) };
    })
    .filter(Boolean);
  if (!rows.length) return null;
  const mb = (v) => `${v > 0 ? '+' : ''}${(v / 1000).toFixed(2)}m`;
  return study('shock_supply', 'Oil output in the countries involved', {
    entity: 'Crude oil',
    says: and(
      rows.map(
        (r) =>
          `${r.e.name}: ${(r.before / 1000).toFixed(1)} to ${(r.after / 1000).toFixed(1)} million barrels a day`,
      ),
    ).concat('.'),
    bars: {
      unit: 'barrels a day',
      noun: 'cases',
      rows: rows.map((r) => ({
        key: r.e.id,
        label: label(r.e),
        value: r.change * 1000,
        text: mb(r.change),
      })),
      note: 'Change in daily crude output from the month before the event to three months after it.',
    },
    records: rows.map((r) => ({
      id: r.e.id,
      label: label(r.e),
      text: `${mb(r.change)} barrels a day from ${monthName(r.from)} to ${monthName(r.to)}, in ${and(r.e.output.map((c) => LAND[c] || c))}.`,
    })),
    outputs: rows.map((r) =>
      figure(r.e.id, r.change * 1000, 'calculated', { unit: 'barrels a day', date: r.to }),
    ),
    method: `Crude output by country from the US Energy Information Administration, added up for the countries involved: ${rows.map((r) => `${r.e.name} ${and(r.e.output.map((c) => LAND[c] || c))}`).join('; ')}.`,
    limits: [
      'Monthly output by country is on record from 2010, so earlier cases are not shown.',
      'Output is not exports, and other producers can make up part of a loss. Output also changes for reasons that have nothing to do with the event.',
    ],
  });
}

const casesStudy = (m, cases) =>
  study('shock_cases', 'What was behind each case', {
    entity: m.c.label,
    records: cases.map(({ e }) => ({
      id: e.id,
      label: label(e),
      text: `${e.dated ? `${e.dated}. ` : ''}${e.mechanism}`,
      status: e.source.publisher,
    })),
    method: 'The background of each event from a public economic source, named beside it.',
    limits: ['Background, and not a measured cause of the price change.'],
  });

/* General economics, each with what decides its size. No amount is given, because none is measured here. */
const PATHS = {
  oil: [
    'Oil supply',
    'Buyers pay more when they expect less oil, before any is lost. Spare capacity, stocks and reserve releases decide how much and for how long.',
  ],
  gas: [
    'Gas and power',
    'Gas markets are regional. Where gas sets the price of electricity, factories and households pay more; elsewhere little changes.',
  ],
  grain: [
    'Food',
    'Closed ports and export bans cut trade in grain. Fuel, fertilizer and freight add cost later.',
  ],
  rice: ['Food', 'Export bans cut trade in a market where little is traded.'],
  haven: [
    'Safety',
    'Investors may buy gold for safety. Higher real interest rates or a stronger dollar work against it.',
  ],
  metal: [
    'Industry',
    'Metals depend on building and factories. Dear energy raises the cost of smelting, and a weak economy lowers demand.',
  ],
  importers: [
    'Importing economies',
    'They pay more abroad for the same energy, which widens the trade deficit and can weaken the currency.',
  ],
  exporters: [
    'Exporting economies',
    'They earn more on each barrel, as long as they can still ship it and are not under sanctions.',
  ],
  inflation: [
    'Consumer prices',
    'Fuel prices follow within weeks. Goods and services follow later and by less, and central banks often look past the first part.',
  ],
  transport: [
    'Airlines and shipping',
    'Fuel is one of their largest costs. Hedges, surcharges and demand decide how much of it reaches profit.',
  ],
  industry: [
    'Energy-heavy industry',
    'Chemicals, metals and farming use much energy. Contracts and prices they can pass on decide the effect on margins.',
  ],
};
function pathsStudy(m, ask, groups) {
  const ids = [
    m.c.group === 'coal' || m.c.group === 'fertilizer' ? 'gas' : m.c.group,
    ...groups,
    ...ask.reach,
    'importers',
    'inflation',
  ];
  const seen = new Set();
  const rows = ids
    .filter((i) => PATHS[i] && !seen.has(PATHS[i][0]) && seen.add(PATHS[i][0]))
    .slice(0, 6);
  return study('shock_paths', 'How it reaches costs and prices', {
    entity: m.c.label,
    records: rows.map((i) => ({ id: i, label: PATHS[i][0], text: PATHS[i][1] })),
    method: 'How such a shock can travel, in general terms.',
    limits: ['Mechanisms, without amounts. None is measured here for one country or company.'],
  });
}

/* ── the answer ────────────────────────────────────────────────────────── */

function figuresStudy(m, cases, markets, together, older, moved = null) {
  const sized = cases.filter((x) => at(x, MARK)?.changePct != null);
  if (!sized.length) sized.push(...older.filter((x) => at(x, MARK)?.changePct != null));
  const by = [...sized].sort((a, b) => at(b, MARK).changePct - at(a, MARK).changePct);
  const facts = [];
  const add = (id, x) => {
    const p = at(x, MARK);
    facts.push({
      id,
      label: dated(x.e),
      text: pct(p.changePct),
      sub: `${(x.of || m.c).label}, ${monthName(x.s.baselinePeriod, true)} to ${monthName(p.period, true)}`,
    });
  };
  if (by.length) add('most', by[0]);
  if (by.length > 1) add('least', by.at(-1));
  const other = markets?.bars.rows.find((r) => r.key !== m.c.id);
  /* Gold is read against the dollar, and the market that moved most beside it says little about it. */
  const dollar = moved?.bars.rows.find((r) => r.key === 'dollar');
  if (dollar)
    facts.push({
      id: 'dollar',
      label: `${m.c.label} and the US dollar`,
      text: dollar.text,
      sub: 'Correlation of monthly changes',
    });
  else if (other)
    facts.push({
      id: 'other',
      label: `${other.label}, ${markets.caseName}`,
      text: other.text,
      sub: markets.horizon,
    });
  /* A question about markets moving together has that as its figures. */
  if (together) {
    const rows = together.bars.rows;
    facts.unshift(
      ...[rows[0], rows.at(-1)].map((r, i) => ({
        id: i ? 'apart' : 'alike',
        label: `${r.label} and ${m.c.label}`,
        text: r.text,
        sub: i ? 'Moves least like it' : 'Moves most like it',
      })),
    );
    facts.splice(3);
  }
  const last = m.rows.filter((r) => ok(r.price)).at(-1);
  facts.push({
    id: 'latest',
    label: `${m.c.label} now`,
    text: price(last.price),
    per: m.c.unit.replace(/^an? /, 'per '),
    sub: `${monthName(last.period, true)} average`,
  });
  return study('shock_figures', 'At a glance', {
    entity: m.c.label,
    facts,
    outputs: [figure('latest', last.price, 'observed', { unit: 'USD', date: last.period })],
    method: 'Change from the average of the month before each event to the month after it.',
    limits: PRICE_LIMITS,
  });
}

/**
 * @param {{ ask: object, series: object, output?: object|null, outcomes?: object, now?: Date }} q
 *   `series`: id to `{ rows: { period, value }[] }` (read.js). `outcomes`: why a market is missing
 */
export function shockStudies({
  ask,
  series,
  output = null,
  daily = null,
  drivers = null,
  outcomes = {},
  now = new Date(),
}) {
  const lead = usable(series, ask.lead);
  const asOf = now.toISOString().slice(0, 7);
  const c = COMMODITY[ask.lead];
  const picked = episodesFor({
    kinds: ask.kinds,
    named: ask.named,
    group: c.group,
    years: ask.years,
    asOf,
  });
  const oldM = picked.older.length ? usable(series, 'arab_light') : null;
  const older = oldM ? measured(oldM, picked.older) : [];
  const olderStudy = older.length
    ? historyStudy(oldM, older, 'shock_older', 'Before Brent was the benchmark', [oldM.c.note])
    : null;
  if (!lead)
    return [
      ...(olderStudy ? [olderStudy, casesStudy(oldM, older)] : []),
      {
        id: 'shock_lines',
        title: `${c.label} before and after each event`,
        status: 'none',
        why: `${WHY[outcomes[ask.lead]] || WHY.empty}.`,
      },
    ];
  const wanted = [...new Set([ask.lead, ...ask.compare, ...COMPARED])];
  const all = wanted.map((id) => usable(series, id)).filter(Boolean);
  const lost = wanted.filter((id) => !usable(series, id)).map((id) => COMMODITY[id].label);
  const cases = ask.events ? measured(lead, picked.main) : [];
  const around = widest(cases, ask);
  const [markets, peaks] = around ? marketsStudies(all, lead, around) : [];
  const last = lead.last;
  /* A question about one year gets the changes of that year and the one before it, and is told they are few. */
  const to = ask.years && ask.years.to !== '9999' ? [`${ask.years.to}-12`, last].sort()[0] : last;
  const from = ask.years
    ? `${ask.years.from === ask.years.to ? Number(ask.years.from) - 1 : ask.years.from}-02`
    : SAMPLE_FROM;
  const [together, stable] =
    from <= to ? correlationStudies(all, lead, { from, to, around: around?.e || null }) : [];
  const second =
    ask.compare.length === 1 && c.group === COMMODITY[ask.compare[0]]?.group
      ? usable(series, ask.compare[0])
      : null;
  const shown = cases.length ? cases : [];
  const lines = shown.length
    ? [
        linesStudy(lead, shown),
        historyStudy(lead, shown),
        /* Two benchmarks of one market, asked for together, each on its own table. */
        ...(second ? [historyStudy(second, measured(second, picked.main), 'shock_second')] : []),
      ]
    : [];
  if (lines.length && !picked.direct && !picked.named)
    lines[0].limits = [
      ...lines[0].limits,
      `Few of these events touched ${c.label} directly. They show how it moved around them.`,
    ];
  if (markets && lost.length)
    markets.limits = [...markets.limits, `No stored price answered for ${and(lost)}.`];
  const priced = shown.length ? priceStudy(lead, shown, older) : null;
  const moved = drivers && c.group === 'haven' ? driversStudy(lead, drivers) : null;
  const byDay = lines.length ? dailyStudy(lead, shown, daily) : null;
  const tail = [
    byDay,
    c.group === 'oil' && shown.length ? supplyStudy(shown, output) : null,
    shown.length || older.length ? casesStudy(lead, [...shown, ...older]) : null,
    ask.events
      ? pathsStudy(
          lead,
          ask,
          ask.compare.map((i) => COMMODITY[i].group),
        )
      : null,
  ];
  /* What was asked leads: how markets move together, which moved most, or what happened around the events. The two
     rankings of markets stand side by side, and the tables behind them follow. */
  const events = [priced, ...lines, olderStudy];
  const order = ask.together
    ? [together, stable, ...events, markets, peaks]
    : ask.all
      ? [markets, together, peaks, ...events, stable]
      : [...events, moved, markets, together, peaks, stable];
  return [
    figuresStudy(
      lead,
      shown,
      markets,
      ask.together ? together : null,
      older.map((x) => ({ ...x, of: oldM.c })),
      moved,
    ),
    ...order,
    ...tail,
  ].filter(Boolean);
}

/** The public sources behind the cases, as records of their own, so a sentence about one can cite it. */
export function shockReferences({ ask, now = new Date() }) {
  if (!ask.events) return [];
  const p = episodesFor({
    kinds: ask.kinds,
    named: ask.named,
    group: COMMODITY[ask.lead].group,
    years: ask.years,
    asOf: now.toISOString().slice(0, 7),
  });
  return [...p.main, ...p.older].map((e) => ({
    title: `${e.name}: ${e.source.title}`,
    publisher: e.source.publisher,
    url: e.source.url,
    text: `${e.name} (${e.region}). ${e.dated ? `${e.dated}. ` : ''}${e.mechanism}`,
    date: `${e.month}-01`,
  }));
}
export { COMMODITY_SOURCE };
