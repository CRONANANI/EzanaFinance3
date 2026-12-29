/**
 * Break-even points (Phase VI, Dec 28 2026): how far one figure can move before a stated condition is
 * reached, the others held still. A threshold is arithmetic. It says nothing about whether it will be
 * reached. Pure.
 */
import { assume, firstOf, stated } from './assumptions.js';
import { figure, money, ok, pct, points, signed, times } from './figures.js';

export const BREAKEVEN_VERSION = 'break-even-v1';

const B = (id, x) => ({ id, ...x });
/** Each returns { text, value, unit, uses, needs, equation, limit } or { missing }. */
export const BREAK_EVENS = [
  B('margin_for_flat_profit', {
    label: 'Operating margin at which operating income stops growing',
    re: /margins?/i,
    run(b, said) {
      if (!(b.operatingIncome > 0)) return { missing: 'a year of operating income above zero' };
      const past = b.revenueGrowth[0];
      const g = firstOf(
        stated(said, 'revenue_growth', { from: past?.value }),
        past &&
          assume('revenue_growth', past.value, 'history', {
            basis: `growth in the fiscal year ended ${past.end}`,
          }),
      );
      if (!g) return { missing: 'a growth rate for revenue' };
      const m = b.margin / (1 + g.value);
      return {
        value: m,
        unit: 'share',
        uses: [g],
        text:
          g.value > 0
            ? `${pct(m)}, against ${pct(b.margin)} last year. If revenue grows ${pct(g.value)}, the margin can fall ${points(b.margin - m).replace('+', '')} in a year before operating income falls.`
            : `${pct(m)}, against ${pct(b.margin)} last year. If revenue changes ${signed(g.value)}, the margin has to rise ${points(m - b.margin).replace('+', '')} to keep operating income level.`,
        equation: 'Margin now / (1 + revenue growth)',
      };
    },
  }),
  B('cash_for_dividend', {
    label: 'Free cash flow needed to pay the dividend',
    re: /dividends?|payout/i,
    run(b, said) {
      if (!ok(b.dividends)) return { missing: 'dividends paid in the same year' };
      if (b.dividends === 0) return { missing: 'a dividend: none was paid in the year' };
      const d = stated(said, 'dividend_change');
      const need = b.dividends * (1 + (d?.value || 0));
      return {
        value: need,
        unit: 'USD',
        uses: [
          d || assume('dividend_change', 0, 'default', { basis: 'the dividend stays as it was' }),
        ],
        text: ok(b.fcf)
          ? b.fcf >= need
            ? `${money(need)} a year. Free cash flow was ${money(b.fcf)}, so it could fall ${pct(1 - need / b.fcf)} before it no longer covered the dividend.`
            : `${money(need)} a year. Free cash flow was ${money(b.fcf)}, which does not cover it.`
          : `${money(need)} a year. Free cash flow was not read, so it cannot be compared.`,
        equation: 'Dividends paid x (1 + change)',
        limit: 'Buybacks and debt repayments also need cash and are not in this.',
      };
    },
  }),
  B('income_for_interest', {
    label: 'Operating income needed to pay interest',
    re: /debt|interest|leverag|solven|borrow|refinanc/i,
    panels: ['balanceSheet'],
    run(b, said) {
      if (!ok(b.debt))
        return {
          missing: b.partDebt
            ? 'all of the company’s debt: only part of it is tagged'
            : 'reported debt',
        };
      if (!(b.debt > 0)) return { missing: 'debt: the company reports none' };
      const r = firstOf(
        stated(said, 'interest_rate'),
        assume('interest_rate', 0.06, 'illustrative', {
          basis: 'a round figure. The company’s own rate was not read',
        }),
      );
      const c = assume('coverage', 1, 'default', { basis: 'income that just covers interest' });
      const need = b.debt * r.value;
      return {
        value: need,
        unit: 'USD',
        uses: [r, c],
        text: `${money(need)} a year on ${money(b.debt)} of debt at ${pct(r.value)}.${
          b.operatingIncome > 0
            ? b.operatingIncome > need
              ? ` Operating income was ${money(b.operatingIncome)}, so it could fall ${pct(1 - need / b.operatingIncome)} first.`
              : ` Operating income was ${money(b.operatingIncome)}, which is less.`
            : ''
        }`,
        equation: 'Debt x interest rate',
        limit:
          'All the debt is taken to cost the same rate. Repayments when debt falls due are not in it.',
      };
    },
  }),
  B('growth_for_lower_multiple', {
    label: 'Earnings growth that would offset a lower multiple',
    re: /multiple|p\/?e\b|compress|de-?rat|valuation/i,
    panels: ['expectations'],
    run(b, said) {
      if (!b.pe) return { missing: 'a price to earnings ratio' };
      const m = firstOf(
        stated(said, 'multiple'),
        assume('multiple', b.pe * 0.75, 'illustrative', { basis: 'three quarters of today’s' }),
      );
      const y = firstOf(
        stated(said, 'years'),
        assume('years', 3, 'default', { basis: 'a three-year view' }),
      );
      if (!m || !y) return { missing: 'a multiple and a number of years that can be used' };
      const g = (b.pe / m.value) ** (1 / y.value) - 1;
      return {
        value: g,
        unit: 'share',
        uses: [m, y],
        text:
          g > 0
            ? `${pct(g)} a year for ${y.text}, if the multiple goes from ${times(b.pe)} to ${times(m.value)}. The share price would then be where it is now.`
            : `None. ${times(m.value)} is not below today’s ${times(b.pe)}.`,
        equation: '(Multiple now / multiple then)^(1 / years) - 1',
        limit: 'Dividends are left out.',
      };
    },
  }),
  B('revenue_fall_for_cash', {
    label: 'Fall in revenue at which free cash flow reaches zero',
    re: /cash|burn|survive|revenue (?:fall|drop|declin)/i,
    run(b) {
      if (!(b.fcf > 0)) return { missing: 'a year of free cash flow above zero' };
      if (!ok(b.operatingIncome)) return { missing: 'operating income' };
      const costs = assume('fixed_costs', 0.5, 'illustrative', {
        basis: 'how this company’s costs would behave is not known',
      });
      /* Each dollar of revenue lost takes its margin and the costs that do not go with it. */
      const lost = 1 - (1 - b.margin) * (1 - costs.value);
      const drop = b.fcf / (b.revenue * lost);
      return {
        value: -drop,
        unit: 'share',
        uses: [
          {
            ...costs,
            origin: 'illustrative',
            originLabel: 'Illustration, not a forecast',
            value: 0.5,
          },
        ],
        text:
          drop < 1
            ? `${pct(drop)} below ${money(b.revenue)}, if ${pct(costs.value, 0)} of operating costs stay when revenue falls.`
            : 'None: free cash flow stays above zero even without revenue in this arithmetic, which shows its limits.',
        equation:
          'Free cash flow / (revenue x (1 - costs over revenue x the part that falls with it))',
        limit: 'Tax and capital spending are held still.',
      };
    },
  }),
];

export function breakEvenStudy(base, { question = '', said = {} } = {}) {
  const title = 'Break-even points';
  if (!base)
    return {
      id: 'break_even',
      title,
      status: 'none',
      why: 'A year of reported results was not read.',
      entity: null,
    };
  const asked = BREAK_EVENS.filter((x) => x.re.test(question));
  const use = asked.length ? asked : BREAK_EVENS.slice(0, 2);
  const got = [];
  const missing = [];
  for (const x of use) {
    const r = x.run(base, said);
    if (r.missing) missing.push(`${x.label}: needs ${r.missing}.`);
    else got.push({ ...x, ...r });
  }
  if (!got.length)
    return { id: 'break_even', title, status: 'none', why: missing.join(' '), entity: base.ticker };
  const assumptions = got
    .flatMap((x) => x.uses)
    .filter((a, i, all) => a && all.findIndex((b) => b.id === a.id) === i);
  return {
    id: 'break_even',
    title,
    status: missing.length ? 'partial' : 'ok',
    entity: base.ticker,
    says: `${got[0].label}: ${got[0].text}`,
    horizon: 'one year',
    assumptions,
    inputs: [
      figure('revenue', base.revenue, 'observed', {
        label: 'Revenue',
        text: money(base.revenue),
        unit: 'USD',
        date: base.period.end,
        panels: base.panels,
      }),
      figure('margin', base.margin, 'calculated', {
        label: 'Operating margin',
        text: pct(base.margin),
        unit: 'share',
        date: base.period.end,
        panels: base.panels,
      }),
    ].filter((f) => f.value != null),
    outputs: got.map((x) =>
      figure(x.id, x.value, 'hypothetical', {
        label: x.label,
        text: x.unit === 'USD' ? money(x.value) : pct(x.value),
        unit: x.unit,
        horizon: 'one year',
        assumptions: x.uses.map((a) => a.id),
        panels: [...base.panels, ...(x.panels || [])],
      }),
    ),
    records: got.map((x) => ({
      id: x.id,
      label: x.label,
      text: x.text,
      status: 'Threshold',
      state: 'solved',
      note: `${x.equation}.${x.limit ? ` ${x.limit}` : ''}`,
    })),
    method: got.map((x) => `${x.label}: ${x.equation}.`).join(' '),
    version: BREAKEVEN_VERSION,
    limits: ['A threshold is not a prediction that it will be reached.', ...missing],
    panels: [...new Set([...base.panels, ...got.flatMap((x) => x.panels || [])])],
  };
}
