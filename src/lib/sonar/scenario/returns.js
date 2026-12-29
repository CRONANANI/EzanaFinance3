/**
 * Four figures that are easily taken for one another (Phase VI-B, Dec 28 2026).
 *
 *   price then             earnings a share in the last year x the multiple. A price on that day, not today's value
 *   value today            the same price brought back at the return the buyer wants
 *   price return           price then over price now. A gain or loss on the price alone, and yearly
 *   total return           with dividends, and only where there is an assumption for them
 *
 * All of them are conditional on the assumptions beside them. Pure.
 */
import { assume, firstOf, stated } from './assumptions.js';
import { centre } from './earnings.js';
import { figure, ok, pct, share, signed, times } from './figures.js';

export const RETURNS_VERSION = 'conditional-return-v1';

/** @returns {{ price, value, change, yearly, dividends, dividendValue, total, totalYearly }} */
export function returnsOf({
  eps,
  growth,
  multiple,
  years,
  rate,
  price,
  dividend = null,
  dividendGrowth = 0,
}) {
  const then = eps * (1 + growth) ** years * multiple;
  const change = then / price - 1;
  const out = {
    price: then,
    value: then / (1 + rate) ** years,
    change,
    yearly: (then / price) ** (1 / years) - 1,
    dividends: null,
    dividendValue: null,
    total: null,
    totalYearly: null,
  };
  if (!ok(dividend)) return out;
  let cash = 0;
  let pv = 0;
  for (let t = 1; t <= years; t += 1) {
    const d = dividend * (1 + dividendGrowth) ** t;
    cash += d;
    pv += d / (1 + rate) ** t;
  }
  out.dividends = cash;
  out.dividendValue = pv;
  /* Dividends as cash, not put back into shares. */
  out.total = (then + cash) / price - 1;
  out.totalYearly = irr(price, dividend, dividendGrowth, then, years);
  return out;
}
/** The yearly rate at which the dividends and the price at the end are worth the price paid. */
function irr(price, d, g, end, n) {
  const f = (r) => {
    let v = end / (1 + r) ** n;
    for (let t = 1; t <= n; t += 1) v += (d * (1 + g) ** t) / (1 + r) ** t;
    return v - price;
  };
  let [lo, hi] = [-0.95, 5];
  if (f(lo) < 0 || f(hi) > 0) return null;
  for (let i = 0; i < 100; i += 1) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

export function returnsStudy(base, { said = {}, question = '' } = {}) {
  const id = 'conditional_return';
  const title = 'Price then, value today and return';
  const none = (why) => ({ id, title, status: 'none', why, entity: base?.ticker || null });
  if (!base?.pe || !(base.price > 0))
    return none(
      base && base.eps <= 0
        ? 'The company reported a loss, so a price cannot be worked out from its earnings.'
        : 'A price and a year of earnings a share were not both read.',
    );
  const years = Math.round(Math.min(10, Math.max(1, said.years?.value || 5)));
  const c = centre(base, {});
  const mid = c.plain;
  const g = firstOf(
    stated(said, 'earnings_growth'),
    stated(said, 'revenue_growth', { from: mid.value }) &&
      assume('earnings_growth', stated(said, 'revenue_growth', { from: mid.value }).value, 'user', {
        basis: 'the revenue growth you gave, with the margin and the number of shares held',
      }),
    assume('earnings_growth', Math.min(0.3, Math.max(-0.2, mid.value)), mid.origin, {
      basis: `${mid.basis}, with the margin and the number of shares held${Math.abs(mid.value) > 0.3 || mid.value < -0.2 ? '. Kept between -20% and 30%, because no company holds more for long' : ''}`,
      asOf: mid.asOf,
    }),
  );
  const m = firstOf(
    stated(said, 'multiple'),
    assume('multiple', base.pe, 'history', {
      basis: `today’s, on ${base.period.label}`,
      asOf: base.priceAsOf,
    }),
  );
  const r = firstOf(
    stated(said, 'discount_rate', { as: 'required_return' }),
    stated(said, 'required_return'),
    assume('required_return', 0.08, 'illustrative', {
      basis: 'a round figure, not a measured cost of capital',
    }),
  );
  if (!g || !m || !r) return none('An assumption is outside what can be calculated.');
  const y =
    stated(said, 'years') || assume('years', years, 'default', { basis: 'a five-year view' });
  const paid =
    ok(base.dividends) && base.dividends > 0 && base.shares > 0
      ? base.dividends / base.shares
      : null;
  const payout = ok(paid)
    ? assume('dividend_yield', paid / base.price, 'history', {
        label: 'Dividend a share, over today’s price',
        text: `${share(paid)} (${pct(paid / base.price)})`,
        basis: `paid in the ${base.period.label}`,
      })
    : null;
  const more =
    payout &&
    (stated(said, 'dividend_change') ||
      assume('dividend_change', Math.max(0, g.value), 'default', {
        label: 'Growth in the dividend a year',
        basis: 'with earnings, and never below the last one',
      }));
  const x = returnsOf({
    eps: base.eps,
    growth: g.value,
    multiple: m.value,
    years: y.value,
    rate: r.value,
    price: base.price,
    dividend: more ? paid : null,
    dividendGrowth: more?.value || 0,
  });
  const horizon = y.text;
  const core = [g.id, m.id, y.id];
  const div = more ? [payout.id, more.id] : [];
  const panels = ['expectations', ...base.panels, ...(g.origin === 'guidance' ? ['guidance'] : [])];
  const H = (k, v, text, unit, label, on) =>
    figure(k, v, 'hypothetical', { label, text, unit, horizon, assumptions: on, panels });
  const outputs = [
    H('price_then', x.price, share(x.price), 'USD', `Price in ${horizon}`, core),
    H('value_today', x.value, share(x.value), 'USD', 'That price in today’s money', [
      ...core,
      r.id,
    ]),
    H('price_return', x.change, signed(x.change), 'share', 'Price return, not total return', core),
    H('price_return_yearly', x.yearly, signed(x.yearly), 'share', 'Price return a year', core),
    ...(more
      ? [
          H(
            'dividends_value',
            x.dividendValue,
            share(x.dividendValue),
            'USD',
            'Dividends in today’s money',
            [y.id, r.id, ...div],
          ),
          H(
            'total_return',
            x.total,
            signed(x.total),
            'share',
            'Total return, with dividends as cash',
            [...core, ...div],
          ),
          ...(ok(x.totalYearly)
            ? [
                H(
                  'total_return_yearly',
                  x.totalYearly,
                  signed(x.totalYearly),
                  'share',
                  'Total return a year',
                  [...core, ...div],
                ),
              ]
            : []),
        ]
      : []),
  ];
  const NOTE = {
    price_then:
      'A price on that day under these assumptions. It is not what the shares are worth now.',
    value_today: `Brought back at ${pct(r.value)} a year. Compare this one with today’s price of ${share(base.price)}.`,
    price_return: `From ${share(base.price)} to ${share(x.price)}, without dividends.`,
    price_return_yearly: 'The same change, spread evenly over the years.',
    dividends_value: `${share(x.dividends)} a share in all, brought back at the same rate.`,
    total_return: 'Price and dividends together.',
    total_return_yearly: 'The yearly rate at which both together are worth today’s price.',
  };
  return {
    id,
    title,
    status: 'ok',
    entity: base.ticker,
    says: `At ${pct(g.value)} growth in earnings a year and ${times(m.value)} earnings, the price in ${horizon} would be ${share(x.price)}, which is ${share(x.value)} in today’s money at ${pct(r.value)}. The price alone would return ${signed(x.yearly)} a year${more && ok(x.totalYearly) ? `, and ${signed(x.totalYearly)} with dividends` : ''}.`,
    horizon,
    assumptions: [g, m, r, y, payout, more].filter(Boolean),
    inputs: [
      figure('price', base.price, 'calculated', {
        label: 'Share price now',
        text: share(base.price),
        unit: 'USD',
        date: base.priceAsOf || base.period.end,
        panels,
      }),
      figure('eps', base.eps, 'calculated', {
        label: 'Earnings a share',
        text: share(base.eps),
        unit: 'USD',
        date: base.period.end,
        panels: base.panels,
      }),
    ],
    outputs,
    records: outputs.map((o) => ({
      id: o.id,
      label: o.label,
      text: `${o.text}. ${NOTE[o.id]}`,
      status: /value/.test(o.id) ? 'Today’s money' : /then/.test(o.id) ? 'On that day' : 'Return',
      state: 'solved',
    })),
    method:
      'Price then = earnings a share x (1 + growth)^years x multiple. Value today = price then / (1 + return wanted)^years. Total return adds each year’s dividend as cash.',
    version: RETURNS_VERSION,
    limits: [
      'Conditional on every assumption listed. It is not a price target.',
      more
        ? 'Dividends are assumed to go on as listed. A company can cut them.'
        : ok(base.dividends)
          ? 'The company paid no dividend in the period, so price return and total return are the same here.'
          : 'Dividends paid were not read, so no total return is given.',
      ...(/\bfair value\b|\bworth\b/i.test(question)
        ? ['The price then is not a fair value for today.']
        : []),
      'Tax and trading costs are left out.',
    ],
    panels,
  };
}
