/**
 * Two related figures that moved apart (Phase VII-B, Dec 29 2026).
 *
 * A pair is measured on one company and one pair of years. Each has its own two lines, stated with it, so a small
 * wobble is not called a divergence. What was measured and what could explain it are kept apart: where another
 * figure on file narrows it down, that is said, and otherwise it stays unexplained. Nothing here says that a price
 * is wrong, or what a manager intended. Pure.
 */
import { ok, pct, points, signed } from '../scenario/figures.js';
import { MEASURE } from './measures.js';

export const DIVERGENCE_VERSION = 'divergence-v1';
const g = (id, r) => MEASURE[id].get(r);
const grow = (a, b) => (ok(a) && ok(b) && b > 0 ? a / b - 1 : null);
const P = (id, words, label, x) => ({ id, words, label, panels: ['universe'], ...x });

export const PAIRS = [
  P('sales_and_margin', ['revenue', 'margin'], 'Sales grew and the operating margin fell', {
    a: (r) => g('revenue_growth', r),
    b: (r) => g('margin_change', r),
    test: (a, b) => a >= 0.05 && b <= -0.01,
    line: 'sales up at least 5% and the margin down at least one point',
    say: (a, b) => `Revenue ${signed(a)}, operating margin ${points(b)}`,
    narrows: (r) => {
      const now = r.now?.gross_profit / r.now?.revenue;
      const was = r.prior?.gross_profit / r.prior?.revenue;
      if (!ok(now) || !ok(was)) return null;
      return now - was <= MEASURE.margin_change.get(r) / 2
        ? `At least half of the fall is in the gross margin (${points(now - was)}), so it began with prices or the cost of what is sold.`
        : `The gross margin moved ${points(now - was)}, so most of the fall is in running costs.`;
    },
    others: ['A different mix of products', 'Costs taken once', 'Spending ahead of later sales'],
    ask: (r) => `What drove the change in ${r.ticker}'s operating margin?`,
  }),
  P('profit_and_cash', ['earnings', 'cash'], 'Profit rose and cash from operations fell', {
    a: (r) => grow(r.now?.net_income, r.prior?.net_income),
    b: (r) => grow(r.now?.operating_cash_flow, r.prior?.operating_cash_flow),
    test: (a, b) => a >= 0.05 && b <= -0.05,
    line: 'net income up at least 5% and operating cash flow down at least 5%',
    say: (a, b) => `Net income ${signed(a)}, cash from operations ${signed(b)}`,
    others: [
      'Customers paying later, or more stock on the shelves',
      'A gain in profit that brought no cash',
      'Taxes or settlements paid in one year',
    ],
    ask: (r) => `Why did ${r.ticker}'s cash flow fall while its profit rose?`,
  }),
  P(
    'investment_and_cash',
    ['capex', 'cash'],
    'Capital spending grew faster than the cash that pays for it',
    {
      a: (r) => g('capex_growth', r),
      b: (r) => grow(r.now?.operating_cash_flow, r.prior?.operating_cash_flow),
      test: (a, b, r) =>
        a - b >= 0.2 && a > 0 && r.now.capex >= 0.25 * Math.max(r.now.operating_cash_flow, 0),
      line: 'capital spending growing at least 20 points faster, and at least a quarter of operating cash flow',
      say: (a, b, r) =>
        `Capital spending ${signed(a)}, cash from operations ${signed(b)}${r.now.operating_cash_flow > 0 ? `. Spending took ${pct(r.now.capex / r.now.operating_cash_flow, 0)} of that cash` : ''}`,
      others: [
        'Capacity built ahead of demand',
        'Large projects that end',
        'Replacing old equipment',
      ],
      ask: (r) => `How is ${r.ticker} paying for its capital spending?`,
    },
  ),
  P('contracts_and_sales', ['contracts', 'revenue'], 'Federal commitments grew and sales did not', {
    panels: ['universe', 'universeContracts'],
    a: (r) => g('federal_change', r),
    b: (r) => g('revenue_growth', r),
    test: (a, b, r) => a >= 0.2 && b <= 0 && g('federal_share', r) >= 0.05,
    line: 'commitments up at least 20%, sales flat or down, and commitments equal to at least 5% of revenue',
    say: (a, b) => `Federal commitments ${signed(a)}, revenue ${signed(b)}`,
    others: [
      'Work on an award takes years, so revenue comes later',
      'The federal year ends in September and the company’s may not',
      'Commercial sales fell by more',
    ],
    ask: (r) => `How do federal contracts show up in ${r.ticker}'s revenue?`,
  }),
  P('owners_and_sales', ['owners', 'revenue'], 'Managers held fewer shares while sales grew', {
    panels: ['universe', 'universePositions'],
    a: (r) => g('share_change', r),
    b: (r) => g('revenue_growth', r),
    test: (a, b) => a <= -0.05 && b >= 0.1,
    line: 'shares held by the same managers down at least 5% and sales up at least 10%',
    say: (a, b) => `Shares held by the same managers ${signed(a)}, revenue ${signed(b)}`,
    others: [
      'Funds trimming a position that had grown',
      'Money leaving the funds themselves',
      'Shares bought back by the company',
    ],
    ask: (r) => `Who holds ${r.ticker} and how did their positions change?`,
  }),
];

/**
 * @param {object[]} records  measures.js companyRecords()
 * @param {{ words?: string[] }} q  figures the question named: the pairs it is about lead, or are the only ones
 * @returns {{ found: object[], tested: Array<{ id, label, line, companies }> }}
 */
export function divergences(records, { words = [] } = {}) {
  const asked = PAIRS.filter((p) => p.words.filter((w) => words.includes(w)).length === 2);
  const use = asked.length ? asked : PAIRS;
  const found = [];
  const tested = use.map((p) => {
    let n = 0;
    for (const r of records) {
      const [a, b] = [p.a(r), p.b(r)];
      if (!ok(a) || !ok(b)) continue;
      n += 1;
      if (!p.test(a, b, r)) continue;
      found.push({
        pair: p.id,
        label: p.label,
        ticker: r.ticker,
        name: r.name,
        a,
        b,
        period: { from: r.before, to: r.end },
        text: p.say(a, b, r),
        narrows: p.narrows?.(r) || null,
        others: p.others,
        settled: false,
        next: p.ask(r),
        panels: p.panels,
        size: Math.abs(a - b),
        line: p.line,
      });
    }
    return { id: p.id, label: p.label, line: p.line, companies: n };
  });
  return { found: found.sort((x, y) => y.size - x.size), tested };
}
