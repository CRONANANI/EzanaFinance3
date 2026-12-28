/**
 * The financial methods behind the relationships: matched 13F managers, government revenue, uses of
 * cash, valuation and what a price change is made of. Figures checked by hand. No network.
 *   npm run test:sonar-methods
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cohortOf, cohortText, splitBetween } from '../src/lib/sonar/finance/ownership-cohort.js';
import { decomposePrice, earningsBase, knownOn } from '../src/lib/sonar/finance/earnings-base.js';
import { relate, statedMultiple } from '../src/lib/sonar/reasoning/relationships.js';
import { buildContracts } from '../src/lib/sonar/engine/sources-positioning.js';
import { METRICS } from '../src/lib/sec/concept-map.js';

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const one = (panels, id, objectives, more = {}) =>
  relate(panels, { objectives, also: [id], ...more }).find((r) => r.id === id);

/* ── institutional ownership ───────────────────────────────────────────── */

/* Microsoft, June to September 2026, as read from production on December 28, 2026. */
const MSFT = {
  period: '2026-09-30',
  priorPeriod: '2026-06-30',
  now: {
    cusip: '594918104',
    shares: 2303427828,
    value_usd: 1180484071960,
    managers: 1263,
    comparable_now: 1242,
    comparable_prior: 1221,
    new_managers: 45,
    exited_managers: 24,
    shares_now_cmp: 2083560204,
    shares_prior_cmp: 2181016211,
  },
  prior: { cusip: '594918104', shares: 2187041980, value_usd: 815027579837 },
  cusipPrior: '594918104',
  filers: 1604,
  filersPrior: 1663,
  matchedFilers: 1572,
  outstandingNow: 7426194552,
  outstandingPrior: 7425545491,
};

test('the same managers can hold less while the reported total rises', () => {
  const c = cohortOf(MSFT);
  assert.equal(c.status, 'matched');
  near(c.reported.shares, 0.0532, 1e-3);
  near(c.matched.change, -0.0447, 1e-3);
  near(c.reported.value, 0.4484, 1e-3);
  near(c.priceChange, 0.3752, 1e-3);
  assert.equal(c.coverage.notRefiled, 91);
  const text = cohortText(c, 'Microsoft');
  assert.match(text, /down 4\.5%/);
  assert.match(text, /the other way/);
  assert.match(text, /not current trading/);
  const r = one({ positioning: { cohort: c } }, 'ownership_matched', ['ownership']);
  assert.equal(r.reading, 'coverage_led');
  const v = one({ positioning: { cohort: c } }, 'ownership_vs_price', ['ownership']);
  assert.equal(v.reading, 'price_led');
});

test('one quarter stays a snapshot, and nothing is compared that cannot be', () => {
  const only = cohortOf({ ...MSFT, priorPeriod: null, prior: null });
  assert.equal(only.status, 'one_quarter');
  assert.ok(!('matched' in only) && !('reported' in only));
  assert.match(cohortText(only, 'Microsoft'), /No change is stated/);
  assert.equal(cohortOf({ ...MSFT, cusipPrior: '000000000' }).status, 'changed_security');
  const none = { ...MSFT, now: { ...MSFT.now, shares_prior_cmp: null } };
  assert.equal(cohortOf(none).status, 'no_match');
  for (const c of [only, cohortOf(none)]) {
    const r = one({ positioning: { cohort: c } }, 'ownership_matched', ['ownership']);
    assert.notEqual(r.status, 'measured');
  }
});

test('a split is restated when the share count confirms it, and stops the comparison when not', () => {
  const split = {
    ...MSFT,
    now: {
      ...MSFT.now,
      shares: 4000,
      value_usd: 400_000,
      shares_now_cmp: 4000,
      shares_prior_cmp: 1000,
    },
    prior: { ...MSFT.prior, shares: 1000, value_usd: 380_000 },
  };
  const ok = cohortOf({ ...split, outstandingNow: 40_000, outstandingPrior: 10_000 });
  assert.equal(ok.split.factor, 4);
  near(ok.matched.change, 0);
  near(ok.priceChange, 100 / 95 - 1);
  const unsure = cohortOf({ ...split, outstandingNow: null, outstandingPrior: null });
  assert.equal(unsure.status, 'possible_split');
  assert.equal(
    splitBetween({ priceNow: 50, pricePrior: 100, outstandingNow: 10, outstandingPrior: 10 }),
    null,
    'a price that halved is not a split when the share count did not move',
  );
});

/* ── government ────────────────────────────────────────────────────────── */

const said = (quote, more = {}) => ({
  disclosures: [
    {
      kind: 'customer_concentration',
      form: '10-K',
      filedAt: '2026-02-01',
      quotes: [{ quote, ...more }],
    },
  ],
});
const gov = (p) => one(p, 'government_revenue_reported', ['government_dependency']);

test('the company’s own government share is the measure of dependence', () => {
  const g = gov(said('Sales to the U.S. Government accounted for 73% of our net sales in 2025.'));
  assert.equal(g.reading, 'large');
  near(g.left.value, 0.73);
  assert.match(g.says, /net sales came from (?:the )?U\.S\. Government/);
  for (const q of [
    'One distributor accounted for 73% of our net sales in 2025.',
    'The U.S. Government accounted for 73% of accounts receivable, and 12% of our revenue was foreign.',
    'Sales to the U.S. Government were not material.',
    'Sales to state and local government customers were 73% of revenue.',
  ])
    assert.equal(gov(said(q)).status, 'missing', q);
});

test('money taken back is netted, and pushes no agency above the whole', () => {
  const row = (awarding_agency, total_amount, fiscal_year = 2025) => ({
    awarding_agency,
    total_amount,
    fiscal_year,
    award_count: 1,
  });
  const k = buildContracts([row('A', 100), row('B', 50), row('C', -30)], {
    now: new Date('2026-06-01'),
  });
  const y = k.years[0];
  assert.deepEqual([y.amount, y.takenBack], [120, -30]);
  assert.deepEqual(
    y.agencies.map((a) => [a.agency, Number(a.share.toFixed(3))]),
    [
      ['A', 0.667],
      ['B', 0.333],
      ['C', 0],
    ],
  );
  const r = one(
    { contractsProfile: k, financials: { years: [{ periodEnd: '2025-12-31', revenue: 200 }] } },
    'obligations_vs_revenue',
    ['government_dependency'],
  );
  assert.match(r.says, /scale of procurement and not the share of revenue/);
  assert.match(r.limitation, /taken back/);
  assert.match(r.limitation, /92 days apart/);
  const back = buildContracts([row('A', 10), row('B', -50)], { now: new Date('2026-06-01') });
  assert.equal(
    one(
      { contractsProfile: back, financials: { years: [{ periodEnd: '2025-12-31', revenue: 9 }] } },
      'obligations_vs_revenue',
      ['government_dependency'],
    ).status,
    'incompatible',
  );
});

/* ── cash ──────────────────────────────────────────────────────────────── */

const Y = (periodEnd, x) => ({ periodEnd, ...x });
const CAPEX = {
  years: [
    Y('2026-06-30', {
      revenue: 1210,
      capex: 200,
      operating_cash_flow: 300,
      fcf: 100,
      sbc: 40,
      acquisitions: 90,
      dividends_paid: 30,
      buybacks: 50,
    }),
    Y('2025-06-30', { revenue: 1100, capex: 150, operating_cash_flow: 280, fcf: 130 }),
    Y('2024-06-30', { revenue: 1000, capex: 100, operating_cash_flow: 250, fcf: 150 }),
    Y('2023-06-30', { revenue: 900, capex: 80, operating_cash_flow: 230, fcf: 150 }),
  ],
};
const cash = (id, p = { capex: CAPEX }) => one(p, id, ['fundamentals']);

test('spending is set beside later growth at one and two years, and bought growth is named', () => {
  const r = cash('capex_vs_later_revenue');
  near(r.left.value, 0.5);
  near(r.right.value, 0.1);
  assert.equal(r.reading, 'not_yet');
  assert.match(r.says, /when spending changed \+25\.0%, revenue had changed \+21\.0%/);
  assert.match(r.limitation, /paid .*90.* for acquisitions/);
  assert.match(r.limitation, /not a return on the spending/);
  const hole = structuredClone(CAPEX);
  hole.years.splice(1, 1);
  assert.equal(cash('capex_vs_later_revenue', { capex: hole }).status, 'incompatible');
});

test('uses of cash stay apart, and no part of capital spending is called growth', () => {
  const u = cash('uses_of_cash');
  near(u.right.value, 370);
  assert.equal(u.reading, 'more_than_earned');
  assert.match(u.limitation, /do not say which part/);
  assert.equal(cash('free_cash_after_stock_pay').reading, 'large');
  const keys = METRICS.map((m) => m.key);
  for (const k of ['acquisitions', 'capitalized_software', 'financing_cash_flow', 'buybacks'])
    assert.ok(keys.includes(k), k);
  const debt = (debtStatus) =>
    one(
      { capex: CAPEX, balanceSheet: { asOf: '2026-06-30', debt: 1500, debtStatus } },
      'debt_vs_operating_cash',
      ['company_risk'],
    );
  assert.equal(debt('complete').reading, 'heavy');
  assert.equal(debt('partial').status, 'incompatible', 'part of the debt is not the debt');
});

/* ── valuation and price ───────────────────────────────────────────────── */

test('yield and the reader’s own multiple are arithmetic on dated figures', () => {
  const p = { expectations: { asOf: '2026-12-28', pe: 25, marketCap: 5000 }, capex: CAPEX };
  const y = one(p, 'free_cash_yield', ['valuation']);
  near(y.left.value, 0.02);
  assert.equal(y.reading, 'low');
  assert.equal(statedMultiple('What if it traded at 20 times earnings?'), 20);
  assert.equal(statedMultiple('What if the multiple fell to 15?'), 15);
  assert.equal(statedMultiple('Sales grew 20 times since 2010'), null);
  const at = one(p, 'multiple_at_stated_assumption', ['valuation'], {
    question: 'What if the P/E fell to 20?',
  });
  assert.match(at.says, /20\.0% lower/);
  assert.match(at.says, /not a forecast/);
  assert.equal(one(p, 'multiple_at_stated_assumption', ['valuation']), undefined);
  assert.equal(
    one(p, 'valuation_vs_history', ['valuation']).status,
    'missing',
    'deep research only',
  );
});

const ROWS = [
  ...[
    ['2025-03-31', 10],
    ['2025-06-30', 10],
    ['2025-09-30', 10],
    ['2026-03-31', 12],
    ['2026-06-30', 12],
    ['2026-09-30', 12],
  ].map(([period_end, value]) => ({
    concept: 'net_income',
    period_type: 'quarter',
    period_end,
    value,
  })),
  { concept: 'net_income', period_type: 'annual', period_end: '2025-12-31', value: 40 },
  { concept: 'net_income', period_type: 'annual', period_end: '2026-12-31', value: 99 },
  ...['2025-10-25', '2026-02-10', '2026-04-25', '2026-07-25', '2026-10-25'].map((period_end) => ({
    concept: 'shares_outstanding',
    period_type: 'instant',
    period_end,
    value: 10,
  })),
];

test('earnings count from the day they could be read', () => {
  const base = earningsBase(ROWS);
  const at = (d) => knownOn(base, d)?.periodEnd;
  assert.equal(at('2026-10-15'), '2026-06-30', 'the September quarter had ended and was not out');
  assert.equal(at('2026-11-01'), '2026-09-30');
  near(knownOn(base, '2026-02-20').eps, 4);
  near(knownOn(base, '2026-11-01').eps, 4.6);
});

test('a price change is earnings times multiple, without dividends and without a reason', () => {
  const base = earningsBase(ROWS);
  const q = { base, from: '2026-02-20', to: '2026-11-01', priceReturn: -0.2 };
  const d = decomposePrice(q);
  near(d.earnings, 0.15);
  near((1 + d.earnings) * (1 + d.multiple), 0.8);
  assert.equal(decomposePrice({ ...q, basis: 'total' }).status, 'incompatible');
  assert.equal(decomposePrice({ ...q, from: '2020-01-01' }).status, 'missing');
  const doubled = base.map((b, i) => (i ? b : { ...b, shares: 20 }));
  assert.equal(decomposePrice({ ...q, base: doubled }).status, 'incompatible', 'a split');
  const lost = base.map((b) => ({ ...b, eps: -1 }));
  assert.equal(decomposePrice({ ...q, base: lost }).status, 'incompatible');
  const r = one(
    {
      financials: { earningsBase: base },
      catalysts: { return: -0.2, window: { from: q.from, to: q.to }, returnBasis: 'price' },
    },
    'price_made_of',
    ['price_move'],
  );
  assert.equal(r.reading, 'multiple_fell');
  assert.match(r.limitation, /does not say why/);
});
