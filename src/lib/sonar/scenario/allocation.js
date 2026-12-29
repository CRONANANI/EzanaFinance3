/**
 * What a use of cash does to the accounts (Phase VI, Dec 28 2026).
 *
 * The same amount spent in different ways, one year on, everything else held still. These are accounting
 * effects. Earnings a share rise in a buyback because they are divided by fewer shares, and that is not the
 * same as shareholders being better off: that depends on what a share is worth beside what was paid, which
 * is not known here. No benefit from an acquisition or an investment is assumed. Pure.
 */
import { assume, firstOf, stated } from './assumptions.js';
import { figure, money, ok, pct, share, signed, times } from './figures.js';

export const ALLOCATION_VERSION = 'allocation-v1';
const U = (id, label, re) => ({ id, label, re });
export const USES = [
  U('buyback', 'Buy back shares', /buy(?:s|ing)?[- ]?backs?|repurchas\w*|buys? back/i),
  U('dividend', 'Pay a dividend', /dividends?|pay ?outs?/i),
  U(
    'repay',
    'Repay debt',
    /(?:repay|pay(?:s|ing)? (?:down|off)|reduc\w+|retir\w+) (?:its |the |of |some )*(?:\$?[\d.,]+ ?\w+ )?(?:of )?debt|debt (?:repayment|reduction)|deleverag\w*/i,
  ),
  U('refinance', 'Refinance debt', /refinanc\w*/i),
  U(
    'acquire',
    'Buy a company',
    /acqui(?:re|res|ring|sition)\w*|takeover|merger|buys? (?:a|another) company/i,
  ),
  U(
    'invest',
    'Invest in the business',
    /(?:capex|capital (?:spending|expenditure|investment)|invest(?:s|ing)? (?:more|in (?:the business|capacity|plants?|data cent)))/i,
  ),
  U('working_capital', 'Add to working capital', /working capital|inventor(?:y|ies)|receivables/i),
  U('keep', 'Keep the cash', /(?:keep|retain|hold|hoard|sit(?:s|ting)? on)\w*(?: \w+){0,3} cash/i),
];
export const usesAsked = (q) => USES.filter((u) => u.re.test(String(q || ''))).map((u) => u.id);

const NOTE = {
  buyback:
    'Fewer shares divide the same income. Whether owners gain depends on the price paid beside what a share is worth.',
  dividend: 'Owners receive the cash, and the company no longer has it.',
  repay: 'Interest saved, less the interest the cash earned.',
  refinance: 'The debt stays. Only its rate changes.',
  acquire:
    'The price only. What the bought company earns is not assumed, so it is not in these figures.',
  invest: 'The cost only. What the investment earns is not assumed, so it is not in these figures.',
  working_capital: 'Cash moves into stock and unpaid bills. It can come back later.',
  keep: 'Cash earns interest and stays available.',
};

export function allocationStudy(base, { question = '', said = {} } = {}) {
  const id = 'capital_allocation';
  const title = 'The same cash used in different ways';
  const none = (why) => ({ id, title, status: 'none', why, entity: base?.ticker || null });
  if (!base || !ok(base.netIncome) || !(base.shares > 0))
    return none('A year of net income and a share count were not both read.');
  const asked = usesAsked(question);
  const uses = (asked.length ? asked : ['buyback', 'dividend', 'repay', 'keep']).slice(0, 4);
  const amount = firstOf(
    stated(said, 'amount'),
    base.fcf > 0 &&
      assume('amount', base.fcf, 'illustrative', {
        basis: `one year of free cash flow, ${base.period.label}`,
      }),
  );
  if (!amount)
    return none(
      'The question gives no amount, and free cash flow was not above zero, so there is none to use as an example.',
    );
  const tax = firstOf(
    stated(said, 'tax_rate'),
    assume('tax_rate', 0.21, 'default', { basis: 'the US federal rate' }),
  );
  const cashYield = assume('cash_yield', 0.04, 'illustrative', { basis: 'a round figure' });
  const debtRate = firstOf(
    stated(said, 'interest_rate'),
    assume('interest_rate', 0.06, 'illustrative', {
      basis: 'a round figure. The company’s own rate was not read',
    }),
  );
  const life = assume('asset_life', 10, 'illustrative', { basis: 'a round figure' });
  const X = amount.value;
  const t = 1 - tax.value;
  const lostInterest = X * cashYield.value * t;
  const used = new Set(['amount']);
  const need = (...a) => a.forEach((x) => used.add(x));
  const skipped = [];
  const one = (use) => {
    const r = {
      shares: base.shares,
      income: base.netIncome,
      cash: -X,
      debt: 0,
      fcf: 0,
      dividends: base.dividends,
    };
    if (use === 'buyback') {
      if (!(base.price > 0)) return 'a share price';
      if (X >= base.marketCap * 0.5) return 'an amount below half of the company’s market value';
      need('tax_rate', 'cash_yield');
      r.shares = base.shares - X / base.price;
      r.income -= lostInterest;
    } else if (use === 'dividend') {
      need('tax_rate', 'cash_yield');
      r.income -= lostInterest;
      r.dividends = (base.dividends || 0) + X;
    } else if (use === 'repay') {
      if (!ok(base.debt)) return 'all of the company’s reported debt';
      if (X > base.debt) return `an amount no larger than its debt of ${money(base.debt)}`;
      need('tax_rate', 'cash_yield', 'interest_rate');
      r.income += X * debtRate.value * t - lostInterest;
      r.debt = -X;
    } else if (use === 'refinance') {
      return 'both the old and the new interest rate';
    } else if (use === 'acquire') {
      need('tax_rate', 'cash_yield');
      r.income -= lostInterest;
    } else if (use === 'invest') {
      need('tax_rate', 'cash_yield', 'asset_life');
      r.income -= lostInterest + (X / life.value) * t;
      r.fcf = -X;
    } else if (use === 'working_capital') {
      need('tax_rate', 'cash_yield');
      r.income -= lostInterest;
      r.fcf = -X;
    } else r.cash = 0;
    return r;
  };
  const cols = uses
    .map((use) => {
      const r = one(use);
      const label = USES.find((u) => u.id === use).label;
      if (typeof r === 'string') {
        skipped.push(`${label}: needs ${r}.`);
        return null;
      }
      const eps = r.income / r.shares;
      return { id: use, label, ...r, eps, change: base.eps ? eps / base.eps - 1 : null };
    })
    .filter(Boolean);
  if (!cols.length) return none(skipped.join(' '));
  const assumptions = [amount, tax, cashYield, debtRate, life].filter((a) => a && used.has(a.of));
  const ids = assumptions.map((a) => a.id);
  const net = (c) =>
    ok(base.cash) && ok(base.debt) ? base.debt + c.debt - (base.cash + c.cash) : null;
  const netNow = ok(base.cash) && ok(base.debt) ? base.debt - base.cash : null;
  const rowsOf = [
    ['eps', 'Earnings a share', 'USD', (c) => c.eps, base.eps, share],
    ['change', 'Change in earnings a share', 'share', (c) => c.change, null, signed],
    [
      'shares',
      'Shares (millions)',
      'shares',
      (c) => c.shares,
      base.shares,
      (v) => (ok(v) ? Math.round(v / 1e6).toLocaleString('en-US') : 'N/A'),
    ],
    ['net_income', 'Net income', 'USD', (c) => c.income, base.netIncome, money],
    [
      'fcf',
      'Free cash flow',
      'USD',
      (c) => (ok(base.fcf) ? base.fcf + c.fcf : null),
      base.fcf,
      money,
    ],
    ['net_debt', 'Debt less cash', 'USD', net, netNow, money],
    [
      'cover',
      'Free cash flow over dividends',
      'times',
      (c) => (base.fcf > 0 && c.dividends > 0 ? (base.fcf + c.fcf) / c.dividends : null),
      base.fcf > 0 && base.dividends > 0 ? base.fcf / base.dividends : null,
      times,
    ],
  ].filter(([, , , get]) => cols.some((c) => ok(get(c))));
  const best = cols.find((c) => c.id === 'buyback');
  return {
    id,
    title: cols.length > 1 ? title : `${cols[0].label}: what it does to the accounts`,
    status: skipped.length ? 'partial' : 'ok',
    entity: base.ticker,
    says: best
      ? `Spending ${amount.text} on buybacks at ${share(base.price)} would change earnings a share by ${signed(best.change)}. That comes from ${pct(1 - best.shares / base.shares)} fewer shares, not from the business earning more.`
      : `${cols[0].label} with ${amount.text}: earnings a share would change by ${signed(cols[0].change)}.`,
    horizon: 'one year',
    assumptions,
    inputs: [
      figure('eps', base.eps, 'calculated', {
        label: 'Earnings a share',
        text: share(base.eps),
        unit: 'USD',
        date: base.period.end,
        panels: base.panels,
      }),
      figure('shares', base.shares, 'observed', {
        label: 'Shares',
        text: `${Math.round(base.shares / 1e6).toLocaleString('en-US')} million`,
        unit: 'shares',
        date: base.period.end,
        panels: base.panels,
      }),
    ].filter((f) => f.value != null),
    outputs: rowsOf.flatMap(([rid, label, unit, get, , fmt]) =>
      cols.map((c) =>
        figure(`${rid}_${c.id}`, get(c), 'hypothetical', {
          label,
          text: fmt(get(c)),
          unit,
          horizon: 'one year',
          scenario: c.id,
          assumptions: ids,
          panels: base.panels,
        }),
      ),
    ),
    table: {
      corner: 'One year on',
      columns: [
        { id: 'now', label: 'Reported now', kind: 'observed' },
        ...cols.map((c) => ({ id: c.id, label: c.label, kind: 'hypothetical' })),
      ],
      rows: rowsOf.map(([rid, label, , get, now, fmt]) => ({
        id: rid,
        label,
        cells: [
          { text: ok(now) ? fmt(now) : '' },
          ...cols.map((c) => ({ text: fmt(get(c)), value: get(c) })),
        ],
      })),
    },
    notes: cols.map((c) => `${c.label}: ${NOTE[c.id]}`),
    method:
      'The amount leaves cash. Income loses the interest that cash earned, after tax, and gains or loses what the use itself changes. Shares fall by the amount over the price in a buyback.',
    version: ALLOCATION_VERSION,
    limits: [
      'Accounting effects only. They do not show which use creates more value for owners.',
      'All of the amount is spent at once from cash, at today’s price.',
      ...skipped,
    ],
    panels: [
      ...new Set([
        ...base.panels,
        'expectations',
        ...(ok(base.cash) || ok(base.debt) ? ['balanceSheet'] : []),
      ]),
    ],
  };
}
