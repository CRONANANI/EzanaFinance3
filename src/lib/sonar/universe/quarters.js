/**
 * The newest quarter, the last twelve months and the price against them, for several companies
 * (Phase VIII, Dec 29 2026).
 *
 *   quarter      a quarter against the same quarter a year before, so the season is the same on both sides
 *   change       that growth less the growth of the quarter before it, in points: faster or slower
 *   last 12 mo.  the last fiscal year, plus the quarters filed since, less the same quarters a year before.
 *                A single quarter is never multiplied by four
 *   price        market value over the last twelve months. Market value is a stored closing price times the shares
 *                on the newest report's cover
 *
 * A company whose quarters do not line up has an empty figure with the reason, and is never guessed. Pure. Worked
 * out by hand in scripts/check-sonar-lessons.mjs.
 */
import { figure, ok, pct, points, signed } from '../scenario/figures.js';

export const QUARTERS_VERSION = 'universe-quarters-v1';
export const QUARTER_CONCEPTS = ['revenue', 'operating_income', 'net_income'];
const DAY = 864e5;
const gap = (a, b) => (Date.parse(a) - Date.parse(b)) / DAY;
const near = (d, want, by) => Math.abs(d - want) <= by;
const grow = (a, b) => (ok(a) && ok(b) && b > 0 ? a / b - 1 : null);

/** Period ends of one company and concept, newest first. */
const series = (rows, ticker, concept, type) =>
  rows
    .filter((r) => r.ticker === ticker && r.concept === concept && r.period_type === type)
    .map((r) => ({ end: String(r.period_end).slice(0, 10), v: Number(r.value) }))
    .filter((r) => Number.isFinite(r.v))
    .sort((a, b) => b.end.localeCompare(a.end));

/**
 * The last twelve months to the newest quarter, or why it cannot be worked out.
 * @returns {{ value: number|null, end?: string, from?: string, why?: string }}
 */
export function lastTwelveMonths(years, quarters) {
  const [y] = years;
  if (!y) return { value: null, why: 'no yearly figure' };
  const since = quarters.filter((q) => gap(q.end, y.end) > 45);
  if (!since.length) return { value: y.v, end: y.end, from: 'the fiscal year' };
  if (since.length > 3) return { value: null, why: 'the newest yearly figure is missing' };
  let value = y.v;
  for (const [i, q] of since.entries()) {
    /* Each quarter since the year ended, one after another, and its own quarter a year before. */
    if (!near(gap(q.end, y.end), 91.3 * (since.length - i), 12))
      return { value: null, why: 'a quarter since the year ended is missing' };
    const was = quarters.find((x) => near(gap(q.end, x.end), 365, 12));
    if (!was) return { value: null, why: 'the same quarter a year before is missing' };
    value += q.v - was.v;
  }
  return {
    value,
    end: since[0].end,
    from: `the fiscal year and ${since.length} later quarter${since.length > 1 ? 's' : ''}`,
  };
}

/** From one close to the next, a move this large may be a split. */
export const SPLIT = 1.7;
/** Market value, or why the price and the share count cannot be put together. */
export function marketValue(px, shares, now) {
  if (!px?.close) return { value: null, why: 'no stored price' };
  if ((now - Date.parse(px.date)) / DAY > 8)
    return { value: null, why: `newest stored price is from ${px.date}` };
  if (!ok(shares?.v)) return { value: null, why: 'no share count on file' };
  if ((now - Date.parse(shares.end)) / DAY > 200)
    return { value: null, why: 'the share count is old' };
  /* A split between the two dates would make one of them wrong. */
  if (px.jump)
    return { value: null, why: 'the price jumped by a split’s size since the shares were counted' };
  return { value: px.close * shares.v, date: px.date, shares: shares.end };
}

/**
 * @param {Array<{ ticker, concept, period_type, period_end, value }>} rows
 * @param {Array<{ ticker, name? }>} members
 * @param {{ prices?: Record<string, { close, date, jump? }>, now?: Date }} x
 */
export function quarterRecords(rows, members, { prices = {}, now = new Date() } = {}) {
  return members.map((m) => {
    const of = (c, t) => series(rows, m.ticker, c, t);
    const q = of('revenue', 'quarter');
    const [a, b] = q;
    const yearAgo = (x) => x && q.find((p) => near(gap(x.end, p.end), 365, 12));
    const stale = a && (now - Date.parse(a.end)) / DAY > 200;
    const growth = stale ? null : grow(a?.v, yearAgo(a)?.v);
    const before = b && near(gap(a.end, b.end), 91.3, 12) ? grow(b.v, yearAgo(b)?.v) : null;
    const revenue = lastTwelveMonths(of('revenue', 'annual'), q);
    const profit = lastTwelveMonths(of('net_income', 'annual'), of('net_income', 'quarter'));
    const operating = lastTwelveMonths(
      of('operating_income', 'annual'),
      of('operating_income', 'quarter'),
    );
    const cap = marketValue(
      prices[m.ticker],
      of('shares_outstanding', 'instant')[0] && {
        v: of('shares_outstanding', 'instant')[0].v,
        end: of('shares_outstanding', 'instant')[0].end,
      },
      now.getTime(),
    );
    /* Two figures over one another only when both run to the same day. */
    const same = (x) => ok(x.value) && ok(revenue.value) && x.end === revenue.end;
    return {
      ticker: m.ticker,
      name: m.name || m.ticker,
      end: a?.end || null,
      growth,
      before,
      change: ok(growth) && ok(before) ? growth - before : null,
      why: !a ? 'no quarterly revenue on file' : stale ? `newest quarter is from ${a.end}` : null,
      revenue,
      margin: same(operating) && revenue.value > 0 ? operating.value / revenue.value : null,
      profit,
      cap,
      ps: ok(cap.value) && revenue.value > 0 ? cap.value / revenue.value : null,
      /* A loss has no price to earnings. */
      pe: ok(cap.value) && profit.value > 0 ? cap.value / profit.value : null,
    };
  });
}

const VALUE =
  /\b(?:valuations?|valued|cheap\w*|expensive|pric(?:ey|ed)|multiples?|p\/[es]|price[- ]to[- ](?:sales|earnings)|market (?:value|cap\w*)|overvalued|undervalued|discount|premium)\b/i;
const QUARTER =
  /\b(?:quarter(?:s|ly)?|q[1-4]|accelerat\w*|decelerat\w*|slow(?:ing|ed)(?: down)?|speed(?:ing)? up|picking up|losing (?:steam|momentum)|trailing|ttm|(?:last|past) (?:twelve|12) months|most recent results|latest results|lately|recently)\b/i;
/** What a question about a group wants from here. */
export const quartersAsked = (q) => {
  const s = String(q || '');
  return [
    VALUE.test(s) ? 'universe_valuation' : null,
    QUARTER.test(s) ? 'universe_quarters' : null,
  ].filter(Boolean);
};

const times = (v) => (ok(v) ? `${v.toFixed(v < 10 ? 1 : 0)}x` : 'n/a');
const cell = (v, text, why) => ({
  value: ok(v) ? v : null,
  text: ok(v) ? text(v) : 'n/a',
  why: ok(v) ? null : why || 'not on file',
});
const some = (xs, n = 6) =>
  xs.length <= n ? xs.join(', ') : `${xs.slice(0, n).join(', ')} and ${xs.length - n} more`;
const mid = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length / 2;
  return s.length ? (s[Math.floor(h - 0.5)] + s[Math.floor(h)]) / 2 : null;
};

function study({ id, title, u, rows, shown, says, columns, method, limits, panels, partial }) {
  return {
    id,
    title,
    status: partial || shown.length < rows.length ? 'partial' : 'ok',
    entity: u.label,
    says,
    assumptions: [],
    inputs: [],
    outputs: shown.flatMap((r) =>
      columns
        .filter((c) => c.key && ok(c.get(r)))
        .map((c) =>
          figure(`${c.id}_${r.ticker}`, c.get(r), 'calculated', {
            unit: c.unit || 'share',
            text: c.text(c.get(r)),
            label: `${c.label}, ${r.ticker}`,
            date: r.end || r.revenue.end || null,
            panels,
          }),
        ),
    ),
    table: {
      corner: 'Company',
      unit: 'Calculated',
      columns: columns.map((c) => ({ id: c.id, label: c.label, kind: 'calculated' })),
      rows: shown.map((r) => ({
        id: r.ticker,
        label: r.ticker,
        cells: columns.map((c) =>
          c.get ? cell(c.get(r), c.text, c.why?.(r)) : { value: null, text: c.say(r) },
        ),
      })),
    },
    method,
    version: QUARTERS_VERSION,
    limits,
    panels,
  };
}
const none = (id, title, u, why) => ({ id, title, status: 'none', entity: u?.label || null, why });

/** The newest quarter of each company against the same one a year before, and whether growth is speeding up. */
export function quarterStudy({ universe: u, quarters = [] }) {
  const id = 'universe_quarters';
  const title = 'Newest quarter, company by company';
  const have = quarters.filter((r) => ok(r.growth)).sort((a, b) => b.growth - a.growth);
  if (have.length < 2)
    return none(
      id,
      title,
      u,
      'Fewer than two of the companies have a recent quarter and the same one a year before.',
    );
  const shown = have.slice(0, 8);
  const moved = have.filter((r) => ok(r.change));
  const [fast, slow] = [
    moved.filter((r) => r.change > 0.01),
    moved.filter((r) => r.change < -0.01),
  ];
  const ends = shown.map((r) => r.end).sort();
  const gone = quarters.filter((r) => !ok(r.growth));
  return study({
    id,
    title,
    u,
    rows: quarters,
    shown,
    says: `Revenue against the same quarter a year before: ${shown
      .slice(0, 3)
      .map((r) => `${r.ticker} ${signed(r.growth)}`)
      .join(
        ', ',
      )}.${moved.length ? ` Growth sped up at ${fast.length} and slowed at ${slow.length} of the ${moved.length} companies with the quarter before.` : ''}`,
    columns: [
      {
        id: 'quarter_growth',
        key: true,
        label: 'Quarter, on a year before',
        get: (r) => r.growth,
        text: signed,
      },
      {
        id: 'quarter_change',
        key: true,
        label: 'Change in growth',
        get: (r) => r.change,
        text: points,
        why: () => 'the quarter before is not on file',
      },
      {
        id: 'ttm_margin',
        key: true,
        label: 'Operating margin, 12 months',
        get: (r) => r.margin,
        text: pct,
      },
      { id: 'end', label: 'Quarter ended', say: (r) => r.end },
    ],
    method:
      'Each quarter against the same quarter a year before, so the season is the same. Change in growth is that figure less the one for the quarter before, in points. Twelve months are the last fiscal year plus the quarters since, less the same quarters a year before.',
    limits: [
      ...(ends.at(-1) !== ends[0]
        ? [
            `The quarters end between ${ends[0]} and ${ends.at(-1)}, so they do not cover the same months.`,
          ]
        : []),
      ...(gone.length
        ? [
            `No comparable quarter for ${gone.length} of ${quarters.length}: ${some(gone.map((r) => r.ticker))}. Many companies do not file a fourth quarter on its own.`,
          ]
        : []),
      ...(have.length > shown.length
        ? [`The table shows ${shown.length} of ${have.length} companies.`]
        : []),
      'Purchases and sales of businesses are not taken out. One quarter is not a trend.',
    ],
    panels: ['universeQuarters'],
  });
}

/** Price against the last twelve months, beside how the business did. */
export function valuationStudy({ universe: u, quarters = [], read = {} }) {
  const id = 'universe_valuation';
  const title = 'Price against the last twelve months';
  if (read.universePrices?.why) return none(id, title, u, `${read.universePrices.why}.`);
  const have = quarters.filter((r) => ok(r.ps)).sort((a, b) => b.ps - a.ps);
  if (have.length < 2)
    return none(
      id,
      title,
      u,
      'Fewer than two of the companies have a stored price, a share count and twelve months of revenue, so they cannot be compared.',
    );
  const shown = have.slice(0, 8);
  const gone = quarters.filter((r) => !ok(r.ps));
  const m = mid(have.map((r) => r.ps));
  const top = have[0];
  /* Above the middle on price and below it on growth, or the other way round. It is a mismatch and not an error. */
  const both = have.filter((r) => ok(r.growth));
  const g = mid(both.map((r) => r.growth));
  const apart =
    both.length >= 5 ? both.filter((r) => r.ps > m && r.growth < g).map((r) => r.ticker) : [];
  return study({
    id,
    title,
    u,
    rows: quarters,
    shown,
    partial: true,
    says: `${top.ticker} has the highest price to sales at ${times(top.ps)}. The middle of the ${have.length} companies is ${times(m)}.${apart.length ? ` ${some(apart, 4)} ${apart.length === 1 ? 'is' : 'are'} priced above the middle with growth below it.` : ''}`,
    columns: [
      {
        id: 'price_sales',
        key: true,
        unit: 'multiple',
        label: 'Price to sales',
        get: (r) => r.ps,
        text: times,
      },
      {
        id: 'price_earnings',
        key: true,
        unit: 'multiple',
        label: 'Price to earnings',
        get: (r) => r.pe,
        text: times,
        why: (r) =>
          r.profit.value <= 0 && ok(r.profit.value)
            ? 'a loss over the twelve months'
            : r.profit.why,
      },
      {
        id: 'quarter_growth',
        key: true,
        label: 'Quarter, on a year before',
        get: (r) => r.growth,
        text: signed,
      },
      { id: 'price_day', label: 'Price of', say: (r) => r.cap.date || 'n/a' },
    ],
    method:
      'Market value is the newest stored closing price times the shares on the cover of the newest report. It is set against revenue and net income of the last twelve months: the last fiscal year plus the quarters since, less the same quarters a year before.',
    limits: [
      ...(gone.length
        ? [
            `Left out: ${some(gone.map((r) => `${r.ticker} (${r.cap.why || r.revenue.why || 'not on file'})`))}.`,
          ]
        : []),
      'Companies with several share classes are often missing, because no single count covers them.',
      'Reported net income includes one-time items. No forecast is used.',
      'A low multiple is not a bargain and a high one is not an error. Margins, growth, debt and risk differ.',
    ],
    panels: ['universeQuarters', 'universePrices'],
  });
}
