/**
 * The same scenario for several companies (Phase VI-B, Dec 28 2026).
 *
 * One set of assumptions is applied to all of them. Where a company has to bring its own (its margin, its
 * multiple), the figure says so in its own column. A cell that cannot be compared is empty and names the
 * reason. No company is called the better one. Pure: each company's figures arrive as a base.js record.
 */
import { assume, firstOf, stated } from './assumptions.js';
import { project } from './earnings.js';
import { figure, money, ok, pct, share, signed, times } from './figures.js';

export const COMPARE_VERSION = 'company-comparison-v1';
/** How many companies one answer may compare, by depth. */
export const COMPARE_MOST = { quick: 0, standard: 3, deep: 5 };

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const L = (id, re, label, unit, text, get, x = {}) => ({ id, re, label, unit, text, get, ...x });
const missing = (why) => ({ why });
const ratio = (v) => `${v.toFixed(1)}x`;

/* Each: get(base, shared) -> a number, or { why }. `kind`: calculated from results, or hypothetical. */
const LINES = [
  L(
    'implied_growth',
    /implied|priced|price|valuation|reverse|expect|need|expensive|cheap/i,
    'Earnings growth a year the price needs',
    'share',
    pct,
    (b, a) =>
      b.pe
        ? ((b.pe * (1 + a.ret.value) ** a.years.value) / a.multiple.value) ** (1 / a.years.value) -
          1
        : missing('a loss, or no price'),
    { kind: 'hypothetical', uses: ['ret', 'multiple', 'years'] },
  ),
  L(
    'pe',
    /implied|priced|price|valuation|expensive|cheap|multiple/i,
    'Price to earnings now',
    'times',
    times,
    (b) => b.pe ?? missing('a loss, or no price'),
    { kind: 'calculated' },
  ),
  L(
    'eps_change',
    /earnings|scenario|eps|growth|slow|fall|margin|case|bear|bull/i,
    'Change in earnings a share',
    'share',
    signed,
    (b, a) => {
      if (!(b.operatingIncome > 0) || !(b.netIncome > 0) || !(b.shares > 0))
        return missing('no profit to start from');
      const out = project(
        b,
        {
          growth: a.growth.value,
          margin: b.margin + (a.marginMove?.value || 0),
          belowLine: b.netIncome / b.operatingIncome,
          shareChange: 0,
          multiple: null,
        },
        a.years.value,
      );
      return out.rows.at(-1).eps / b.eps - 1;
    },
    { kind: 'hypothetical', uses: ['growth', 'marginMove', 'years'], own: 'margin' },
  ),
  L(
    'fcf_fall',
    /cash|resilien|survive|fall|recession|downturn|break/i,
    'Fall in revenue before free cash flow is zero',
    'share',
    pct,
    (b, a) => {
      if (!(b.fcf > 0) || !ok(b.margin)) return missing('no free cash flow, or not read');
      return Math.min(1, b.fcf / (b.revenue * (1 - (1 - b.margin) * (1 - a.fixed.value))));
    },
    { kind: 'hypothetical', uses: ['fixed'] },
  ),
  L(
    'operating_leverage',
    /leverage|margin|cost|fixed|operating/i,
    'Change in operating income if revenue falls 10%',
    'share',
    signed,
    (b, a) =>
      b.operatingIncome > 0
        ? (-0.1 * (1 - (1 - b.margin) * (1 - a.fixed.value))) / b.margin
        : missing('an operating loss'),
    { kind: 'hypothetical', uses: ['fixed'] },
  ),
  L(
    'interest_cover',
    /debt|interest|borrow|refinanc|cover|credit|solven/i,
    'Operating income over interest at the shared rate',
    'times',
    ratio,
    (b, a) =>
      !ok(b.debt)
        ? missing('debt not fully tagged')
        : b.debt === 0
          ? missing('no debt')
          : b.operatingIncome > 0
            ? b.operatingIncome / (b.debt * a.rate.value)
            : missing('an operating loss'),
    { kind: 'hypothetical', uses: ['rate'] },
  ),
  L(
    'debt_years',
    /debt|borrow|leverage|credit/i,
    'Debt over free cash flow, in years',
    'times',
    ratio,
    (b) =>
      !ok(b.debt)
        ? missing('debt not fully tagged')
        : b.fcf > 0
          ? b.debt / b.fcf
          : missing('no free cash flow'),
    { kind: 'calculated' },
  ),
  L(
    'returned',
    /capital allocation|dividend|buyback|repurchase|return|payout|shareholder/i,
    'Free cash flow paid out as dividends and buybacks',
    'share',
    pct,
    (b) =>
      b.fcf > 0 && ok(b.dividends) && ok(b.buybacks)
        ? (b.dividends + b.buybacks) / b.fcf
        : missing('payouts or cash flow not read'),
    { kind: 'calculated' },
  ),
  L(
    'reinvested',
    /capital allocation|capex|invest|spend/i,
    'Capital spending, share of revenue',
    'share',
    pct,
    (b) => (ok(b.capex) ? b.capex / b.revenue : missing('not read')),
    { kind: 'calculated' },
  ),
  L(
    'margin',
    /margin|profit|quality/i,
    'Operating margin',
    'share',
    pct,
    (b) => b.margin ?? missing('not read'),
    { kind: 'calculated' },
  ),
  L(
    'growth',
    /growth|grow/i,
    'Revenue growth last fiscal year',
    'share',
    pct,
    (b) => b.revenueGrowth?.[0]?.value ?? missing('not read'),
    { kind: 'calculated' },
  ),
];
const BASIC = ['implied_growth', 'pe', 'eps_change', 'fcf_fall', 'growth', 'margin'];

/**
 * @param {object[]} bases  base.js records, the company asked about first
 * @param {{ question, said, dropped?: Array<{ ticker, why }> }} q
 */
export function compareStudy(bases, { question = '', said = {}, dropped = [] } = {}) {
  const id = 'company_comparison';
  const title = 'The same assumptions for each company';
  const use = (bases || []).filter((b) => b?.revenue > 0);
  if (use.length < 2)
    return {
      id,
      title,
      status: 'none',
      entity: use[0]?.ticker || null,
      why: 'Reported results were read for fewer than two of the companies.',
    };
  const pick = LINES.filter((l) => l.re.test(question));
  const chosen = (pick.length ? pick : LINES.filter((l) => BASIC.includes(l.id))).slice(0, 7);
  const med = mean(use.map((b) => b.revenueGrowth?.[0]?.value).filter(ok));
  const shared = {
    ret: firstOf(
      stated(said, 'required_return'),
      stated(said, 'discount_rate', { as: 'required_return' }),
      assume('required_return', 0.08, 'illustrative', {
        basis: 'a round figure for every company',
      }),
    ),
    multiple: firstOf(
      stated(said, 'multiple'),
      assume('multiple', 20, 'illustrative', {
        basis: 'the same multiple at the end for every company',
      }),
    ),
    years: firstOf(
      stated(said, 'years'),
      assume('years', 5, 'default', { basis: 'a five-year view' }),
    ),
    growth: firstOf(
      stated(said, 'revenue_growth', { from: med }),
      assume('revenue_growth', 0.05, 'illustrative', {
        basis: 'the same growth for every company, not a view on any of them',
      }),
    ),
    marginMove: said.operating_margin?.change
      ? assume('others_change', said.operating_margin.value, 'user', {
          as: 'margin_move',
          label: 'Change in the operating margin',
          basis: `“${said.operating_margin.text}”`,
        })
      : null,
    fixed: assume('fixed_costs', 0.5, 'illustrative', {
      basis: 'how each company’s costs would behave is not known',
    }),
    rate: firstOf(
      stated(said, 'interest_rate'),
      assume('interest_rate', 0.06, 'illustrative', {
        basis: 'the same rate for every company, not what any of them pays',
      }),
    ),
  };
  if (['ret', 'multiple', 'years', 'growth', 'rate'].some((k) => !shared[k]))
    return {
      id,
      title,
      status: 'none',
      entity: use[0].ticker,
      why: 'An assumption is outside what can be calculated.',
    };
  const own = chosen.some((l) => l.own)
    ? use
        .map(
          (b) =>
            ok(b.margin) &&
            assume('operating_margin', b.margin, 'history', {
              as: `margin_${b.ticker}`,
              label: `Operating margin, ${b.ticker} only`,
              basis: b.period.label,
            }),
        )
        .filter(Boolean)
    : [];
  const empty = new Map();
  const rows = chosen.map((l) => ({
    l,
    cells: use.map((b) => {
      const v = l.get(b, shared);
      if (ok(v)) return { value: v, text: l.text(v) };
      const why = v?.why || 'not read';
      empty.set(`${b.ticker}: ${why}`, true);
      return { value: null, text: 'n/a', why };
    }),
  }));
  const kept = rows.filter((r) => r.cells.filter((c) => c.value != null).length > 1);
  if (!kept.length)
    return {
      id,
      title,
      status: 'none',
      entity: use[0].ticker,
      why: `No line can be compared. ${[...empty.keys()].slice(0, 4).join('; ')}.`,
    };
  const idsFor = (l, b) => [
    ...(l.uses || []).map((k) => shared[k]?.id).filter(Boolean),
    ...(l.own && own.some((a) => a.id === `margin_${b.ticker}`) ? [`margin_${b.ticker}`] : []),
  ];
  const used = new Set(kept.flatMap(({ l }) => use.flatMap((b) => idsFor(l, b))));
  const panels = [
    ...new Set(
      use.flatMap((b) => [
        ...b.panels,
        ...(b.price ? ['expectations'] : []),
        ...(ok(b.debt) ? ['balanceSheet'] : []),
      ]),
    ),
  ];
  const lead = kept[0];
  const range = lead.cells
    .map((c, i) => ({ c, b: use[i] }))
    .filter((x) => x.c.value != null)
    .sort((a, b) => b.c.value - a.c.value);
  const ends = use.map((b) => b.period.end).sort();
  const apart = (Date.parse(ends.at(-1)) - Date.parse(ends[0])) / 864e5;
  return {
    id,
    title,
    status: empty.size || dropped.length ? 'partial' : 'ok',
    entity: use.map((b) => b.ticker).join(', '),
    says: `${lead.l.label}: ${range.map((x) => `${x.b.ticker} ${x.c.text}`).join(', ')}.`,
    horizon: shared.years.text,
    assumptions: [...Object.values(shared), ...own].filter((a) => a && used.has(a.id)),
    inputs: use.map((b) =>
      figure(`revenue_${b.ticker}`, b.revenue, 'observed', {
        label: `Revenue, ${b.ticker}`,
        text: money(b.revenue),
        unit: 'USD',
        date: b.period.end,
        panels: b.panels,
      }),
    ),
    outputs: kept.flatMap(({ l, cells }) =>
      cells
        .map((c, i) =>
          c.value == null
            ? null
            : figure(`${l.id}_${use[i].ticker}`, c.value, l.kind, {
                label: `${l.label}, ${use[i].ticker}`,
                text: c.text,
                unit: l.unit,
                date: l.kind === 'calculated' ? use[i].period.end : null,
                horizon: l.kind === 'hypothetical' ? shared.years.text : null,
                assumptions: idsFor(l, use[i]),
                panels,
              }),
        )
        .filter(Boolean),
    ),
    table: {
      corner: 'Under the same assumptions',
      columns: use.map((b) => ({ id: b.ticker, label: b.ticker, kind: 'hypothetical' })),
      rows: [
        ...kept.map(({ l, cells }) => ({
          id: l.id,
          label: `${l.label}${l.kind === 'calculated' ? ' (reported)' : ''}`,
          cells: cells.map((c) => ({ text: c.text, value: c.value, why: c.why || null })),
        })),
        { id: 'period', label: 'Results used', cells: use.map((b) => ({ text: b.period.label })) },
      ],
    },
    method: `Each line is the same equation for every company. ${kept.map(({ l }) => l.label).join('; ')}.`,
    version: COMPARE_VERSION,
    limits: [
      'One set of assumptions seldom suits every company equally. It shows how they differ, and does not rank them.',
      ...(apart > 45
        ? [`The companies’ years end up to ${Math.round(apart / 30)} months apart.`]
        : []),
      ...(empty.size ? [`Not compared: ${[...empty.keys()].slice(0, 5).join('; ')}.`] : []),
      ...(dropped.length
        ? [`Left out: ${dropped.map((d) => `${d.ticker} (${d.why})`).join(', ')}.`]
        : []),
      'Accounting choices, business mix and stock pay differ and are not adjusted for.',
    ],
    panels,
  };
}
