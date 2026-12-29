/**
 * Sonar's forward-looking methods (Phase VI, Dec 28 2026): assumptions, scenarios, reverse valuation,
 * break-evens, capital allocation, thesis conditions, sensitivities, stress tests and signal research.
 * Expected figures are worked out here by hand or by a second route, not read from the code under test.
 *   npm run test:sonar-scenario
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const lib = (f) => import(`../src/lib/sonar/scenario/${f}.js`);
const { checkStudy, figure } = await lib('figures');
const { readAssumptions, assume, stated, refused } = await lib('assumptions');
const { solveFor } = await lib('solve');
const { baseOf } = await lib('base');
const { earningsStudy, project } = await lib('earnings');
const { matrixStudy, priceStudy, reverseStudy, assumptionsOf } = await lib('valuation');
const { breakEvenStudy } = await lib('breakeven');
const { allocationStudy, usesAsked } = await lib('allocation');
const { readConditions, thesisStudy, testCondition } = await lib('thesis');
const { fit, vif } = await lib('regression');
const { factorSensitivity, sensitivityStudy } = await lib('sensitivity');
const { stressTest } = await lib('stress');
const { forwardAsk } = await lib('ask');
const { runForward, forwardItems, forwardLines, forwardOutcome } = await lib('run');
const { runDcf, outputOf } = await import('../src/lib/sonar/finmodel/dcf.js');
const { withAssumptions } = await import('../src/lib/sonar/finmodel/analysis.js');
const { shocksIn, portfolioIntent } = await import('../src/lib/sonar/portfolio/intent.js');
const study = await import('../src/lib/sonar/signals/study.js');
const { SIGNALS, validatedSignals } = await import('../src/lib/sonar/signals/registry.js');
const { governmentRevenue } = await import('../src/lib/disclosures/government-revenue.js');

const { panelComponents } = await import('../src/lib/sonar/presentation/panel-components.js');
const { drawable } = await import('../src/lib/sonar/presentation/answer-dashboard.js');
const { limitPanels, gateFor } = await import('../src/lib/sonar/presentation/stored-access.js');
const { buildStoredDashboard, readStoredDashboard, limitStoredRun } =
  await import('../src/lib/sonar/presentation/stored-dashboard.js');
const { modelReason, resolveIntent } = await import('../src/lib/sonar/semantic/resolve-intent.js');
const { readResearchIntent } = await import('../src/lib/sonar/semantic/research-intent.js');

const near = (a, b, tol = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const fine = (s) => assert.deepEqual(checkStudy(s), [], s.id);
const B = 1e9;

/* Four quarters: revenue 100, operating income 25, net income 20, cash flow 24 less 4 of capex. */
const quarter = (periodEnd, k = 1) => ({
  periodEnd,
  revenue: 25 * B * k,
  gross_profit: 15 * B * k,
  operating_income: 6.25 * B * k,
  net_income: 5 * B * k,
  operating_cash_flow: 6 * B * k,
  capex: 1 * B * k,
  dividends_paid: -1.25 * B * k,
  buybacks: -1 * B * k,
});
const year = (periodEnd, revenue, margin) => ({
  periodEnd,
  revenue: revenue * B,
  operating_income: revenue * margin * B,
});
const PANELS = {
  financials: {
    ticker: 'TEST',
    name: 'Test Co',
    quarters: ['2026-09-30', '2026-06-30', '2026-03-31', '2025-12-31'].map((d) => quarter(d)),
    years: [
      year('2025-12-31', 92, 0.24),
      year('2024-12-31', 80, 0.22),
      year('2023-12-31', 72, 0.2),
    ],
    earningsBase: [{ periodEnd: '2026-09-30', netIncome: 20 * B, shares: 2 * B }],
  },
  expectations: { marketCap: 500 * B, asOf: '2026-12-24', forward: [] },
  balanceSheet: { cash: 30 * B, debt: 40 * B, debtStatus: 'complete', asOf: '2026-09-30' },
};
const base = baseOf(PANELS, { ticker: 'TEST', name: 'Test Co' });

const SPEC = {
  entity: { ticker: 'TEST' },
  currency: 'USD',
  valuationDate: '2026-12-24',
  baseline: { revenue: { value: 100 * B, currency: 'USD' }, period: { label: 'TTM' } },
  horizon: 5,
  assumptions: {
    growth: { value: [0.08, 0.08, 0.08, 0.08, 0.08], source: 'documented_default' },
    ebitMargin: 0.25,
    taxRate: 0.2,
    daPct: 0.04,
    capexPct: 0.05,
    nwcPct: 0.02,
    wacc: { value: 0.09, source: 'documented_default' },
    terminal: { method: 'perpetuity', growth: 0.025 },
  },
  bridge: { cash: { value: 30 * B }, debt: { value: 40 * B }, minority: { value: 0 } },
  shares: { diluted: 2 * B, asOf: '2026-09-30', basis: 'diluted' },
  market: {
    price: 250,
    asOf: '2026-12-24',
    source: 'stored close',
    currency: 'USD',
    shares: 2 * B,
  },
};
const valuationOf = (spec) => ({
  modelling: { dcf: { result: runDcf(spec), snapshot: { spec } } },
});

test('the starting figures come from one period, and a missing one stays missing', () => {
  near(base.revenue, 100 * B);
  near(base.fcf, 20 * B);
  near(base.eps, 10);
  near(base.price, 250);
  near(base.pe, 25);
  assert.equal(base.basis, 'four_quarters');
  const gap = structuredClone(PANELS);
  delete gap.financials.quarters[2].capex;
  assert.equal(baseOf(gap).fcf, null, 'three quarters of capital spending are not a year');
  gap.balanceSheet.debtStatus = 'partial';
  assert.equal(baseOf(gap).debt, null);
  assert.equal(baseOf({ expectations: PANELS.expectations }), null);
});

test('assumptions: a reader’s value is kept as said, and one that cannot be used is named', () => {
  const a = readAssumptions(
    'What if revenue growth slows to 8% and margins fall by 2 points percent?',
  );
  assert.equal(a.revenue_growth.value, 0.08);
  const b = readAssumptions('at a 10% discount rate and 3% terminal growth');
  assert.deepEqual([b.discount_rate.value, b.terminal_growth.value], [0.1, 0.03]);
  assert.equal(readAssumptions('revenue falls 10%').revenue_growth.value, -0.1);
  assert.equal(stated(b, 'discount_rate').origin, 'user');
  assert.equal(assume('terminal_growth', 0.2, 'user'), null, 'refused, not bent to fit');
  assert.match(
    refused(readAssumptions('20% terminal growth'), new Set())[0],
    /outside what can be/,
  );
  assert.throws(() => assume('nonsense', 1, 'user'));
});

test('solving: one value, several values, none', () => {
  near(solveFor((x) => x * x, 0.25, { lo: 0, hi: 2 }).roots[0], 0.5, 1e-6);
  assert.equal(solveFor((x) => x * x, 0.25, { lo: -2, hi: 2 }).state, 'several');
  assert.equal(solveFor((x) => x, 9, { lo: 0, hi: 1 }).state, 'none');
});

test('earnings scenarios: the arithmetic, three sets without likelihoods, and the reader’s own case', () => {
  const s = earningsStudy(base);
  fine(s);
  assert.deepEqual(
    s.table.columns.map((c) => c.id),
    ['now', 'bear', 'base', 'bull'],
  );
  assert.doesNotMatch(JSON.stringify(s), /probab|most likely/i);
  /* No analyst estimate, so last year's growth of 15% carries on. Three years, no margin change. */
  const eps = s.outputs.find((o) => o.id === 'eps_base');
  near(eps.value, 10 * 1.15 ** 3);
  assert.equal(eps.kind, 'hypothetical');
  assert.ok(eps.assumptions.includes('revenue_growth'));
  const mine = earningsStudy(
    base,
    readAssumptions('if revenue growth slows to 5% and operating margin falls to 20%'),
  );
  fine(mine);
  near(mine.outputs.find((o) => o.id === 'eps_yours').value, 10 * 1.05 ** 3 * 0.8);
  assert.ok(mine.assumptions.some((a) => a.origin === 'user' && a.value === 0.05));
  const p = project(
    base,
    { growth: 0, margin: 0.25, belowLine: 0.8, shareChange: -0.5, multiple: 10 },
    1,
  );
  near(p.price, 200);
  const loss = earningsStudy({ ...base, operatingIncome: -1 });
  assert.equal(loss.status, 'none');
  assert.match(loss.why, /operating loss/);
});

test('reverse valuation: the solved value gives the price back, and is not called an expectation', () => {
  const v = valuationOf(SPEC);
  assert.ok(v.modelling.dcf.result.perShare > 0, JSON.stringify(v.modelling.dcf.result.issues));
  const s = reverseStudy(v, { ticker: 'TEST', asks: ['revenue_growth'] });
  fine(s);
  const g = s.outputs.find((o) => o.id === 'needed_revenue_growth').value;
  near(
    outputOf(runDcf(withAssumptions(SPEC, { growth: Array(5).fill(g) })), 'perShare'),
    250,
    1e-4,
  );
  assert.match(s.limits.join(' '), /do not show what investors expect/);
  /* What is solved is not also listed as something it rests on. */
  const own = s.outputs.find((o) => o.id === 'needed_revenue_growth');
  assert.ok(
    !own.assumptions.includes('revenue_growth') && own.assumptions.includes('discount_rate'),
  );
  assert.ok(assumptionsOf(SPEC).every((a) => a.origin && a.text));
  const far = reverseStudy(valuationOf({ ...SPEC, market: { ...SPEC.market, price: 1e6 } }), {
    ticker: 'TEST',
  });
  assert.ok(far.records.every((r) => r.state !== 'solved'));
  assert.equal(reverseStudy(null, { ticker: 'TEST' }).status, 'none');
});

test('matrices: every cell is a run of the method, and an invalid pair is marked', () => {
  const m = matrixStudy({
    base,
    valuation: valuationOf(SPEC),
    question: 'discount rate and terminal growth',
  });
  fine(m);
  const [r, c] = [0, 4];
  near(
    m.matrix.cells[r][c].value,
    outputOf(
      runDcf(withAssumptions(SPEC, { wacc: 0.07, terminal: { growth: 0.035 } })),
      'perShare',
    ),
  );
  assert.equal(m.matrix.cells[2][2].base, true);
  const tight = {
    ...SPEC,
    assumptions: {
      ...SPEC.assumptions,
      wacc: 0.05,
      terminal: { method: 'perpetuity', growth: 0.025 },
    },
  };
  const t = matrixStudy({ base, valuation: valuationOf(tight), question: 'wacc' });
  if (t.status === 'ok') assert.ok(t.matrix.cells.flat().some((x) => x.value == null && x.why));
  const e = matrixStudy({ base, valuation: null, question: 'earnings growth and multiple' });
  fine(e);
  near(e.matrix.cells[2][2].value, 10 * 1.08 ** 5 * 25);
  /* A discount rate needs the cash flow model. Another pair is not put in its place. */
  assert.equal(matrixStudy({ base, valuation: null, question: 'discount rate' }).status, 'none');
});

test('price from earnings alone: the growth found earns the return asked for', () => {
  const s = priceStudy(
    base,
    readAssumptions('a 10% annual return over 5 years at 20 times earnings'),
  );
  fine(s);
  const g = s.outputs.find((o) => o.unit === 'share').value;
  near(10 * (1 + g) ** 5 * 20, 250 * 1.1 ** 5, 1e-4);
});

test('break-evens: each threshold holds when put back into its own condition', () => {
  const m = breakEvenStudy(base, {
    question: 'How far can margins fall?',
    said: readAssumptions('revenue grows 10%'),
  });
  fine(m);
  near(100 * 1.1 * m.outputs[0].value, 25);
  const d = breakEvenStudy(base, { question: 'Is the dividend safe?' });
  near(d.outputs[0].value, 5 * B);
  assert.match(d.records[0].text, /75\.0%/);
  const i = breakEvenStudy(base, { question: 'Can it afford its debt?', said: {} });
  near(i.outputs[0].value, 2.4 * B);
  assert.equal(i.assumptions.find((a) => a.id === 'interest_rate').origin, 'illustrative');
  const part = breakEvenStudy(
    { ...base, debt: null, partDebt: 5 },
    { question: 'Can it afford its debt?' },
  );
  assert.equal(part.status, 'none');
  assert.match(part.why, /only part/);
  const x = breakEvenStudy(base, {
    question: 'growth to offset multiple compression to 20 times earnings',
    said: readAssumptions('multiple to 20 times earnings'),
  });
  near(20 * (1 + x.outputs[0].value) ** 3, 25);
});

test('capital allocation: a buyback lifts earnings a share by dividing them, and says so', () => {
  const s = allocationStudy(base, {
    question: 'Should it buy back shares or pay a dividend or repay debt with $10 billion?',
    said: readAssumptions('$10 billion'),
  });
  fine(s);
  const v = (id) => s.outputs.find((o) => o.id === id).value;
  /* 40m shares fewer; 10bn x 4% x 79% of interest lost. */
  near(v('eps_buyback'), (20 * B - 0.316 * B) / (1.96 * B));
  near(v('eps_dividend'), (20 * B - 0.316 * B) / (2 * B));
  near(v('eps_repay'), (20 * B + 10 * B * 0.06 * 0.79 - 0.316 * B) / (2 * B));
  near(v('net_debt_buyback'), v('net_debt_dividend'));
  near(v('net_debt_repay'), 10 * B, 1e-9);
  assert.match(s.says, /not from the business earning more/);
  assert.match(s.limits[0], /do not show which use creates more value/);
  const a = allocationStudy(base, {
    question: 'What if it acquires a rival for $10 billion?',
    said: readAssumptions('$10 billion'),
  });
  assert.match(a.notes.join(' '), /not assumed/);
  assert.deepEqual(usesAsked('What if it refinances?'), ['refinance']);
  assert.equal(
    allocationStudy(base, { question: 'What if it refinances its debt?' }).status,
    'none',
  );
});

test('thesis: the reader’s conditions are tested as written, and suggestions are never theirs', () => {
  const q = 'I own it because revenue growth stays above 12% and margins stay above 26%';
  assert.deepEqual(
    readConditions(q).map((c) => [c.metric, c.side, c.threshold]),
    [
      ['revenue_growth', 'above', 0.12],
      ['operating_margin', 'above', 0.26],
    ],
  );
  const s = thesisStudy(base, { question: q });
  fine(s);
  assert.equal(s.yours, true);
  assert.equal(s.conditions.find((c) => c.metric === 'revenue_growth').state, 'supported');
  assert.equal(
    s.conditions.find((c) => c.metric === 'operating_margin').state,
    'contradicted',
    'two periods below',
  );
  const t = (c) => testCondition(c, base).state;
  assert.equal(t({ metric: 'operating_margin', side: 'above', threshold: 0.235 }), 'approaching');
  assert.equal(t({ metric: 'operating_margin', side: 'above', threshold: 0.23 }), 'approaching');
  assert.equal(t({ metric: 'operating_margin', side: 'above', threshold: 0.2 }), 'supported');
  assert.equal(
    testCondition({ metric: 'pe', side: 'below', threshold: 30 }, { ...base, pe: null }).state,
    'insufficient',
  );
  const own = thesisStudy(base, { question: 'What would prove the thesis wrong?' });
  assert.equal(own.yours, false);
  assert.match(own.says, /suggestions/);
  assert.match(own.limits[0], /not your view/);
});

/* Prices made from known links: 1.2 times the market, -8% for a one-point rise in the yield. */
const made = (() => {
  let s = 7;
  const u = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const out = { closes: [], market: [], y: [], usd: [], oil: [], inf: [] };
  let [p, m, y, d, o, i] = [100, 100, 4, 100, 70, 2.3];
  for (let t = Date.UTC(2025, 0, 1); out.closes.length < 480; t += 864e5) {
    if ([0, 6].includes(new Date(t).getUTCDay())) continue;
    const date = new Date(t).toISOString().slice(0, 10);
    const [a, b] = [0.01 * g(), 0.05 * g()];
    m *= 1 + a;
    y += b;
    d *= 1 + 0.004 * g();
    o *= 1 + 0.02 * g();
    i += 0.02 * g();
    p *= 1 + 1.2 * a - 0.08 * b + 0.006 * g();
    out.closes.push({ date, close: p });
    out.market.push({ date, close: m });
    out.y.push({ date, value: y });
    out.usd.push({ date, value: d });
    out.oil.push({ date, value: o });
    out.inf.push({ date, value: i });
  }
  return out;
})();
const series = { DGS10: made.y, DTWEXBGS: made.usd, DCOILWTICO: made.oil, T10YIE: made.inf };

test('sensitivities: changes and not levels, errors shown, and a link that is not there is not found', () => {
  const r = factorSensitivity({ closes: made.closes, market: made.market, series });
  const rates = r.rows.find((x) => x.key === 'rates');
  assert.ok(Math.abs(rates.perUnit + 0.08) < 3 * (rates.error / rates.step), `${rates.perUnit}`);
  assert.equal(rates.state, 'clear');
  assert.ok(Math.abs(r.beta.value - 1.2) < 0.15);
  assert.ok(r.together.rows.every((x) => x.vif < 1.5));
  const s = sensitivityStudy({ ticker: 'TEST', ...r }, { ticker: 'TEST', asked: ['rates'] });
  fine(s);
  assert.equal(s.records[0].id, 'rates');
  assert.ok(s.outputs.every((o) => o.kind === 'estimated'));
  /* Two lines that both only rise are not a link. */
  const up = (k) =>
    made.closes.map(({ date }, i) => ({
      date,
      value: 100 * (1 + k) ** i,
      close: 100 * (1 + k) ** i,
    }));
  const trend = factorSensitivity({
    closes: up(0.001),
    market: made.market,
    series: { DTWEXBGS: up(0.0005) },
  });
  assert.ok(!trend.rows?.some((x) => x.state === 'clear'));
  assert.equal(
    factorSensitivity({ closes: made.closes.slice(0, 60), market: made.market, series }).status,
    'none',
  );
});

test('regression: known coefficients, wider errors for linked days, crowded columns seen', () => {
  const x = Array.from({ length: 200 }, (_, i) => Math.sin(i));
  const f = fit(
    x.map((v) => 2 + 3 * v),
    [x],
  );
  near(f.coef[1].value, 3);
  near(f.coef[0].value, 2);
  assert.ok(vif([x, x.map((v, i) => v + 0.001 * Math.cos(7 * i))])[0] > 100);
  assert.equal(fit([1, 2, 3], [[1, 2, 3]]), null);
});

test('stress: each holding moves once, by the most specific shock; shorts and cash keep their sign', () => {
  const q = {
    holdings: [
      { ticker: 'AAA', weight: 0.4, sector: 'Information Technology' },
      { ticker: 'BBB', weight: 0.3, sector: 'Information Technology' },
      { ticker: 'CCC', weight: 0.2, sector: 'Energy' },
      { ticker: 'DDD', weight: -0.1, sector: 'Utilities' },
      { ticker: 'EEE', weight: 0.1, sector: 'Utilities' },
    ],
    cash: 0.1,
    betas: { AAA: 1.5, BBB: 1.2, CCC: 1, DDD: 0.5 },
    shocks: [
      { kind: 'security', target: 'AAA', size: -0.4 },
      { kind: 'sector', target: 'Information Technology', size: -0.2 },
      { kind: 'market', target: null, size: -0.1 },
    ],
  };
  const r = stressTest(q);
  near(r.impact, 0.4 * -0.4 + 0.3 * -0.2 + 0.2 * -0.1 + -0.1 * -0.05);
  assert.deepEqual(r.unmodelled, ['EEE'], 'no beta: named, not given an average');
  assert.ok(r.overlaps.includes('AAA') && r.shorts.includes('DDD'));
  assert.ok(r.leverage > 1);
  /* A 1-point rise in the yield, for the one holding with a clear link. */
  const f = stressTest({
    ...q,
    shocks: [{ kind: 'factor', target: 'rates', size: 0.01 }],
    links: {
      AAA: { rates: { perUnit: -0.08, state: 'clear' } },
      BBB: { rates: { perUnit: -0.9, state: 'unclear' } },
    },
  });
  near(f.impact, 0.4 * -0.08);
  assert.ok(f.unmodelled.includes('BBB'));
  assert.match(r.assumption, /not a likely loss/);
});

test('several shocks are read from one question; one that matches nothing is named', () => {
  const known = {
    tickers: ['NVDA', 'XOM'],
    names: { NVDA: 'NVIDIA Corporation', XOM: 'Exxon Mobil' },
  };
  const of = (q) => shocksIn(q, known).map((s) => [s.kind, s.target, s.size]);
  assert.deepEqual(
    of('What if Nvidia falls 40%, tech falls 20% and rates rise 100 basis points?'),
    [
      ['security', 'NVDA', -0.4],
      ['sector', 'Information Technology', -0.2],
      ['factor', 'rates', 0.01],
    ],
  );
  assert.equal(of('What if tech falls 20% and Zorblatt falls 10%?')[1][0], 'unknown');
  assert.deepEqual(of('Reduce NVDA to 15%'), []);
  assert.equal(
    portfolioIntent('What happens to my portfolio if rates rise 1%?').primary,
    'stress_test',
  );
  assert.equal(
    portfolioIntent('How sensitive is my portfolio to interest rates?').primary,
    'macro',
  );
});

test('planning: forward questions find their method, and others are left alone', () => {
  const asks = (q) => forwardAsk(q, { company: 'TEST' })?.asks || null;
  for (const [q, id] of [
    ['What revenue growth does it need to justify the price?', 'reverse_dcf'],
    ['Is its growth already priced in?', 'reverse_dcf'],
    ['How sensitive is the valuation to the discount rate?', 'sensitivity_matrix'],
    ['Give me a bear, base and bull case', 'earnings_scenarios'],
    ['What happens to EPS if margins fall to 20%?', 'earnings_scenarios'],
    ['How far can margins fall before earnings decline?', 'break_even'],
    ['Is the dividend safe?', 'break_even'],
    ['Should it buy back shares or pay a dividend?', 'capital_allocation'],
    ['What would prove my thesis wrong?', 'thesis_conditions'],
    ['How do the shares react to interest rates?', 'factor_sensitivity'],
  ])
    assert.equal(asks(q)?.[0], id, q);
  for (const q of [
    'Why did it fall last month?',
    'Is it overvalued?',
    'Who owns the stock?',
    'How strong is the balance sheet?',
    'How much does it depend on government contracts?',
    'What are the biggest risks?',
    'Compare its margins with its peers',
  ])
    assert.equal(asks(q), null, q);
  const two = forwardAsk(
    'Give me a bear and bull case and how far margins can fall before earnings drop',
    { company: 'TEST' },
  );
  assert.deepEqual([...two.asks].sort(), ['break_even', 'earnings_scenarios']);
  const f = forwardAsk('Will the stock go up next year?', { company: 'TEST' });
  assert.ok(f.modes[0] === 'forecast_request' && f.forecast);
  assert.equal(forwardAsk('Give me a bear case', {}), null, 'no company, no method');
});

test('the panel: sources on every study, no forecast claimed, evidence says it is hypothetical', () => {
  const question = 'Give me a bear, base and bull case. Will the stock go up?';
  const f = runForward(forwardAsk(question, { company: 'TEST' }), {
    panels: PANELS,
    ticker: 'TEST',
    question,
  });
  assert.deepEqual(f.problems, []);
  assert.ok(
    f.studies.every((s) => s.sources.length && s.sources.every((x) => !x.startsWith('panel:'))),
  );
  const [e] = forwardItems(f);
  assert.match(e.text, /hypothetical/);
  assert.deepEqual(e.restsOn, f.studies[0].sources);
  assert.match(forwardLines(f).join(' '), /does not make one/);
  /* The stored record holds ids and states only. */
  assert.doesNotMatch(JSON.stringify(forwardOutcome(f)), /TEST|\$|%/);
  const none = runForward(forwardAsk('Is the dividend safe?', { company: 'TEST' }), {
    panels: {},
    ticker: 'TEST',
    question: 'Is the dividend safe?',
  });
  assert.equal(none.studies[0].status, 'none');
  assert.match(forwardLines(none).join(' '), /could not be calculated/);
  assert.equal(forwardItems(none).length, 0);
});

test('a study that breaks a rule is refused', () => {
  const s = earningsStudy(base);
  assert.ok(checkStudy({ ...s, limits: [] }).length);
  assert.ok(
    checkStudy({ ...s, outputs: [figure('x', 1, 'hypothetical', { unit: 'USD', horizon: 'y' })] })
      .length,
  );
  assert.ok(
    checkStudy({
      ...s,
      outputs: [
        figure('x', 1, 'hypothetical', { unit: 'USD', horizon: 'y', assumptions: ['made_up'] }),
      ],
    }).length,
  );
  assert.ok(checkStudy({ ...s, table: { rows: [{ cells: [{ value: NaN }] }] } }).length);
});

test('signals: no look-ahead, survivors named, many tests counted, nothing promoted', () => {
  const sessions = made.closes.map((x) => x.date);
  const pit = study.pointInTime(
    [
      { ticker: 'A', eventAt: sessions[5], publicAt: sessions[20] },
      { ticker: 'B', eventAt: sessions[5] },
      { ticker: 'C', eventAt: sessions[30], publicAt: sessions[10] },
    ],
    sessions,
  );
  assert.equal(pit.events[0].entry, 21, 'the session after it was public');
  assert.deepEqual([pit.refused.noPublicDate, pit.refused.publicBeforeEvent], [1, 1]);
  const t = study.manyTests([{ p: 0.04 }, { p: 0.5 }], { tried: 20 });
  assert.ok(!t[0].stands, 'one of twenty at 4% is what chance gives');
  assert.ok(study.manyTests([{ p: 0.0001 }], { tried: 20 })[0].stands);
  near(study.twoSided(1.96), 0.05, 0.01);
  /* A planted effect of 3% in the week after each event. */
  const bench = new Map(made.market.map((x) => [x.date, x.close]));
  const events = Array.from({ length: 80 }, (_, i) => ({
    ticker: `T${i}`,
    eventAt: sessions[i * 5],
    publicAt: sessions[i * 5 + 1],
  }));
  const prices = Object.fromEntries(
    events.map((e, i) => {
      const at = i * 5 + 2;
      return [
        e.ticker,
        new Map(
          made.market.map((x, k) => [
            x.date,
            x.close * (1 + Math.min(5, Math.max(0, k - at)) * 0.006 + 0.004 * Math.sin(k * i)),
          ]),
        ),
      ];
    }),
  );
  const r = study.runStudy({
    id: 'planted',
    events,
    prices,
    benchmark: bench,
    sessions,
    delisted: [],
    horizons: [5, 21],
  });
  const five = r.tests.find((x) => x.horizon === 5);
  assert.ok(Math.abs(five.mean - (0.03 - 0.004)) < 0.004, `${five.mean}`);
  assert.ok(five.stands);
  assert.equal(r.status, 'exploratory', 'a clean study is still only exploratory');
  const unsure = study.runStudy({
    id: 'x',
    events,
    prices,
    benchmark: bench,
    sessions,
    horizons: [5],
  });
  assert.ok(!unsure.readyForReview && /survivors/.test(unsure.problems.join()));
  assert.equal(validatedSignals().length, 0);
  assert.ok(SIGNALS.every((s) => s.status === 'exploratory' && s.blockers.length && s.publicAt));
});

test('government revenue is read from the company’s own sentence, never worked out', () => {
  const of = (t) => governmentRevenue(t).map((x) => x.share);
  assert.deepEqual(
    of(
      'We derive most of our revenue from the U.S. government, which was 69% of our consolidated revenue in 2025.',
    ),
    [0.69],
  );
  assert.deepEqual(
    of('The U.S. government accounted for 41% of receivables and 30% of revenue.'),
    [],
  );
  assert.deepEqual(
    of('Our federal government obligations of $4 billion equal 12% of revenue.'),
    [],
  );
  assert.ok(!governmentRevenue('We were awarded $4 billion of federal contracts in 2025.').length);
});

/* ── on the page, in storage and in the plan ───────────────────────────── */

const forwardFor = (question, more = {}) =>
  runForward(forwardAsk(question, { company: 'TEST' }), {
    panels: PANELS,
    ticker: 'TEST',
    question,
    ...more,
  });

test('presentation: the method leads, its assumptions follow it, and a gap is one line', () => {
  const q = 'Give me a bear, base and bull case. Is the dividend safe?';
  const c = panelComponents({ ...PANELS, forward: forwardFor(q) }, ['fundamentals']);
  assert.deepEqual(
    c.forward.map((x) => x.id),
    ['break_even', 'forward_assumptions', 'earnings_scenarios'],
  );
  assert.ok(c.forward.every(drawable) && c.hypothetical);
  assert.ok(c.forward.every((x) => x.sources.length));
  const table = c.forward.find((x) => x.type === 'matrix');
  assert.ok(table.rows.every((r) => r.cells.length === table.columns.length));
  assert.ok(table.about.method && table.about.limits.length);
  assert.ok(c.charts.length <= 2);
  assert.ok(!c.notDrawn.some((x) => /undefined/.test(x)));
  const gap = panelComponents({ forward: forwardFor('Is the dividend safe?', { panels: {} }) }, []);
  assert.equal(gap.forward.length, 1);
  assert.match(gap.forward[0].rows[0].text, /was not read/);
  assert.equal(gap.hypothetical, false);
  const grid = panelComponents(
    { forward: forwardFor('discount rate sensitivity table', { valuation: valuationOf(SPEC) }) },
    [],
  ).forward[0];
  assert.equal(grid.rows.flatMap((r) => r.cells).filter((x) => x.on).length, 1);
  /* Nothing asked for looks forward: the panel is not there and nothing changes. */
  assert.deepEqual(panelComponents(PANELS, ['fundamentals']).forward, []);
});

test('plans: a study goes with a dataset its reader does not have, table and evidence together', () => {
  const f = forwardFor('Give me a bear, base and bull case');
  const locked = {
    ...f,
    studies: [...f.studies, { ...f.studies[0], id: 'x', sources: ['institutional_13f'] }],
  };
  const gates = { sourceDataset: { institutional_13f: '13f' } };
  const out = limitPanels({ forward: locked }, gateFor([], gates));
  assert.deepEqual(
    out.forward.studies.map((s) => s.id),
    ['earnings_scenarios'],
  );
  assert.equal(
    limitPanels(
      { forward: { ...f, studies: [{ ...f.studies[0], sources: ['institutional_13f'] }] } },
      gateFor([], gates),
    ).forward,
    undefined,
  );
  assert.equal(
    limitPanels(
      { forward: { ...f, studies: [{ ...f.studies[0], sources: undefined }] } },
      gateFor([], gates),
    ).forward,
    undefined,
    'unknown is refused',
  );
});

test('storage: a reopened answer keeps the scenario, its assumptions and its method version', () => {
  const f = forwardFor('Give me a bear, base and bull case');
  const state = {
    status: 'complete',
    plan: {
      plan: { brief: { intent: 'fundamentals', capabilities: { views: [] } } },
      spec: { question: 'q' },
      subject: { kind: 'company', id: 'TEST' },
    },
    panels: { ...PANELS, forward: f },
    report: { executiveConclusion: { text: 'x' }, keyFindings: [] },
    evidence: { selected: [] },
    analysis: { metrics: [], visualizations: [] },
  };
  const record = buildStoredDashboard(state, { question: 'Give me a bear, base and bull case' });
  const back = readStoredDashboard(JSON.parse(JSON.stringify(record)));
  assert.equal(back.dashboard.primary.id, 'earnings_scenarios');
  assert.equal(back.dashboard.primary.version, f.studies[0].version);
  assert.match(back.dashboard.nature, /hypothetical/);
  assert.ok(back.dashboard.secondary.some((c) => c.id === 'forward_assumptions'));
  const cut = limitStoredRun(
    {
      evidence: [],
      dashboard: {
        ...record,
        dashboard: {
          ...record.dashboard,
          primary: { ...record.dashboard.primary, sources: ['institutional_13f'] },
        },
      },
    },
    [],
    { sourceDataset: { institutional_13f: '13f' } },
  );
  assert.equal(cut.report.dashboard.dashboard.primary, null);
});

test('the model is asked about a sure reading that leaves something out, and is still off', async () => {
  const of = (q, forward = null) => {
    const reading = readResearchIntent(q, {
      company: { ticker: 'TEST', name: 'Test Co' },
      companies: [{ ticker: 'TEST', name: 'Test Co' }],
    });
    return modelReason({
      question: q,
      reading,
      settled: reading,
      facts: { clauses: [q] },
      forward,
    });
  };
  const q = 'What if Test Co loses its government contracts?';
  assert.equal(of(q), 'supposition_not_covered');
  assert.equal(of(q, { asks: ['earnings_scenarios'] }), null, 'a method covers it');
  assert.equal(of('How much revenue does Test Co get from government contracts?'), null);
  let calls = 0;
  const r = await resolveIntent(q, readResearchIntent(q, { company: { ticker: 'TEST' } }), {
    env: { SONAR_SEMANTIC_ROUTING: 'off' },
    call: async () => (calls += 1),
  });
  assert.equal(calls, 0);
  assert.equal(r.resolution.modelMode, 'off');
});

/* ── Phase VI-B ────────────────────────────────────────────────────────── */

const { guidanceStudy, guidedGrowth, endOf } = await lib('guided');
const { debtStudy, refinance, refinancingStudy } = await lib('debt');
const { segmentStudy, segmentScenarioStudy } = await lib('segments');
const { returnsOf, returnsStudy } = await lib('returns');
const { compareStudy } = await lib('compare');
const { factorStress, canAdd, saysOnTop } = await lib('factor-stress');
const { stabilityOf, stabilityStudy } = await lib('sensitivity');
const { DATASETS, HISTORY_NEEDS } = await import('../src/lib/sonar/readiness/contracts.js');
const { STATES, holdBack, readinessLines, readinessOf } =
  await import('../src/lib/sonar/readiness/state.js');
const { factsPanel, guidancePanel } = await import('../src/lib/sonar/engine/filing-panels.js');
const { buildComparePanels } = await import('../src/lib/sonar/engine/compare-panels.js');

const says = (o) => JSON.stringify(o);
const guided = (x) => ({
  metric: 'revenue',
  unit: 'money',
  currency: 'USD',
  low: 99 * B,
  high: 103 * B,
  point: null,
  growth: false,
  period: 'FY2026',
  basis: null,
  resolved: true,
  accession: 'a',
  publishedAt: '2026-08-01',
  ...x,
});
const CALENDAR = { fiscalYear: 2025, period: 'FY', end: '2025-12-31' };

test('guidance: in force, compared only on the same basis, and used before analysts’ estimates', () => {
  assert.ok(
    Math.abs(Date.parse(endOf('Q3 FY2026', CALENDAR)) - Date.parse('2026-09-30')) < 5 * 864e5,
  );
  const guidance = guidancePanel(
    [
      guided({}),
      guided({
        period: 'FY2025',
        low: 90 * B,
        high: 91 * B,
        accession: 'z',
        publishedAt: '2025-11-01',
      }),
      guided({
        metric: 'operating_margin',
        unit: 'share',
        low: 0.3,
        high: 0.31,
        period: 'FY2025',
        basis: 'non_gaap',
        accession: 'z',
        publishedAt: '2025-11-01',
      }),
    ],
    { calendar: CALENDAR, read: 2, from: '2025-11-01' },
  );
  const panels = { ...PANELS, guidance };
  const b = baseOf(panels, { ticker: 'TEST' });
  const s = guidanceStudy({ guidance, panels, base: b, ticker: 'TEST' });
  fine(s);
  assert.match(s.says, /In force: Revenue, FY2026/);
  const text = says(s.records);
  assert.match(text, /Reported: \$92 billion, above the range/);
  assert.ok(
    !/adjusted[^"]*"[^}]*Reported/.test(text),
    'an adjusted margin is not set beside a reported one',
  );
  near(guidedGrowth(guidance, b).value, 101 / 92 - 1);
  const e = earningsStudy(b, {});
  assert.equal(
    e.assumptions.find((a) => a.of === 'revenue_growth' && a.origin === 'guidance')?.origin,
    'guidance',
  );
  assert.ok(e.panels.includes('guidance'));
  const own = earningsStudy(b, readAssumptions('What if revenue growth is 3%?'));
  assert.ok(
    own.assumptions.some((a) => a.origin === 'user' && a.value === 0.03),
    'the reader’s value stays',
  );
  const none = guidanceStudy({ guidance: guidancePanel([]), panels, base: b, ticker: 'TEST' });
  assert.ok(none.status === 'none' && none.why);
});

const fact = (kind, metric, value, x = {}) => ({
  kind,
  metric,
  value,
  member: '',
  label: null,
  span: 'instant',
  end: '2025-12-31',
  ...x,
});
const DEBT = [
  fact('debt', 'due_year_1', 10 * B),
  fact('debt', 'due_year_2', 5 * B),
  fact('debt', 'due_year_3', 5 * B),
  fact('debt', 'due_year_4', 0),
  fact('debt', 'due_year_5', 10 * B),
  fact('debt', 'due_later', 10 * B),
  fact('debt', 'long_term_debt', 40 * B),
  fact('debt', 'cash', 30 * B),
  fact('debt', 'interest_expense', 1.2 * B, { span: 'year', start: '2025-01-01' }),
];

test('debt: only what falls due is refinanced, and no rate is made up', () => {
  const run = (q, facts = DEBT) =>
    runForward(forwardAsk(q, { company: 'TEST' }), {
      panels: { ...PANELS, filingFacts: { facts } },
      ticker: 'TEST',
      question: q,
    });
  const f = run('What happens if it has to refinance its debt at 6%?');
  const [d, r] = ['debt_maturity', 'refinancing'].map((id) => f.studies.find((s) => s.id === id));
  [d, r].forEach(fine);
  /* 1.2 on 40 is 3%. Three points more on 10, then 15, 20, 20 and 30. */
  near(r.outputs.find((o) => o.id === 'added_0_0').value, 0.3 * B);
  near(r.outputs.find((o) => o.id === 'added_0_4').value, 0.9 * B);
  assert.deepEqual(
    refinance([10, null, 10], 0.03, 0.05).map((v) => Number(v.toFixed(4))),
    [0.2, 0.2, 0.4],
  );
  assert.match(says(r.limits), /not worked out from Treasury/);
  assert.deepEqual(d.sources, ['filing_facts']);
  /* Nothing filed about a rate: it says so. */
  const bare = run(
    'What happens if it has to refinance its debt at 6%?',
    DEBT.filter((x) => x.metric !== 'interest_expense'),
  );
  assert.equal(bare.studies.find((s) => s.id === 'refinancing').status, 'none');
  assert.equal(debtStudy({ profile: null, ticker: 'TEST' }).status, 'none');
});

test('segments: the company total holds after one changes, and corporate costs stay', () => {
  const s = (metric, member, value, end) =>
    fact(member ? 'segment' : 'total', metric, value * B, {
      member: member || '',
      label: member || null,
      span: 'year',
      end,
    });
  const facts = [
    s('revenue', 'Cloud', 60, '2025-12-31'),
    s('revenue', 'Cloud', 40, '2024-12-31'),
    s('operating_income', 'Cloud', 24, '2025-12-31'),
    s('revenue', 'Devices', 35, '2025-12-31'),
    s('revenue', 'Devices', 35, '2024-12-31'),
    s('operating_income', 'Devices', 5, '2025-12-31'),
    s('revenue', null, 92, '2025-12-31'),
    s('operating_income', null, 22, '2025-12-31'),
  ];
  const a = segmentStudy({ facts, ticker: 'TEST' });
  fine(a);
  assert.match(says(a.table), /Corporate and eliminations/);
  const q = 'What if the Cloud segment revenue grows 10%?';
  const b = segmentScenarioStudy({ facts, ticker: 'TEST', question: q, said: readAssumptions(q) });
  fine(b);
  near(b.outputs.find((o) => o.id === 'total_0').value, 98 * B);
  near(b.outputs.find((o) => o.id === 'income_0').value, (22 + 66 * 0.4 - 24) * B);
  assert.equal(segmentStudy({ facts: [], ticker: 'TEST' }).status, 'none');
});

test('returns: a price then, its value today, price return and total return are four figures', () => {
  const r = returnsOf({
    eps: 10,
    growth: 0.1,
    multiple: 20,
    years: 2,
    rate: 0.1,
    price: 200,
    dividend: 4,
    dividendGrowth: 0,
  });
  near(r.price, 242);
  near(r.value, 200);
  near(r.change, 0.21);
  near(r.yearly, 0.1);
  near(r.total, (242 + 8) / 200 - 1);
  near(r.dividendValue, 4 / 1.1 + 4 / 1.21);
  /* The yearly total return gives the price back. */
  near(4 / (1 + r.totalYearly) + 246 / (1 + r.totalYearly) ** 2, 200, 1e-4);
  const s = returnsStudy(base, { said: {} });
  fine(s);
  const label = Object.fromEntries(s.outputs.map((o) => [o.id, o.label]));
  assert.match(label.price_return, /not total return/);
  assert.ok(label.total_return);
  const dry = returnsStudy({ ...base, dividends: null }, { said: {} });
  assert.ok(
    !dry.outputs.some((o) => /total/.test(o.id)),
    'no dividend assumption, no total return',
  );
  assert.ok(!/fair value/i.test(says(s.outputs)));
});

test('several companies: one set of assumptions, gaps named, a limit on how many', async () => {
  const other = baseOf(
    {
      ...PANELS,
      financials: {
        ...PANELS.financials,
        ticker: 'LOSS',
        quarters: PANELS.financials.quarters.map((x) => ({
          ...x,
          operating_income: -B,
          net_income: -B,
        })),
        earningsBase: [{ periodEnd: '2026-09-30', netIncome: -4 * B, shares: 2 * B }],
      },
    },
    { ticker: 'LOSS' },
  );
  const twin = { ...base, ticker: 'TWIN' };
  const s = compareStudy([base, twin, other], { question: 'Which price needs the most growth?' });
  fine(s);
  const row = s.table.rows.find((r) => r.id === 'implied_growth').cells;
  assert.equal(row[0].text, row[1].text, 'the same figures and assumptions give the same answer');
  assert.ok(row[2].value == null && row[2].why);
  assert.equal(s.status, 'partial');
  assert.ok(!/\b(?:best|better|winner)\b/i.test(s.says));
  const own = compareStudy([base, twin], { question: 'earnings if growth slows' });
  assert.ok(
    own.assumptions.some((a) => /TWIN only/.test(a.label)),
    'a company’s own assumption says whose it is',
  );
  const calls = [];
  const runners = Object.fromEntries(
    ['company_financials', 'estimates', 'capex_monetization', 'balance_sheet'].map((k) => [
      k,
      async ({ ticker }) => {
        calls.push(ticker);
        return ticker === 'C' ? { items: [] } : { layout: { financials: PANELS.financials } };
      },
    ]),
  );
  const got = await buildComparePanels({
    companies: 'A B C D'.split(' ').map((ticker) => ({ ticker })),
    first: 'A',
    depth: 'standard',
    runners,
    ctx: {},
  });
  assert.deepEqual(
    got.read.map((x) => x.ticker),
    ['B'],
  );
  assert.deepEqual(got.dropped.map((x) => x.ticker).sort(), ['C', 'D']);
  assert.ok(
    !calls.includes('A') && !calls.includes('D'),
    'the first is not read twice, one over the limit not at all',
  );
});

test('stress, added up: joint links once each, own moves on top only when said', () => {
  const joint = {
    AAA: {
      crowded: false,
      market: { value: 1.2, t: 9 },
      rows: [
        { key: 'rates', perUnit: -0.05, t: -3 },
        { key: 'oil', perUnit: 0.4, t: 0.5 },
      ],
    },
  };
  const q = {
    holdings: [
      { ticker: 'AAA', weight: 0.5 },
      { ticker: 'BBB', weight: -0.2 },
    ],
    cash: 0.7,
    shocks: [
      { kind: 'market', size: -0.1 },
      { kind: 'factor', target: 'rates', size: 0.01 },
      { kind: 'factor', target: 'oil', size: 0.2 },
      { kind: 'security', target: 'AAA', size: -0.1 },
    ],
    joint,
  };
  near(factorStress({ ...q, onTop: true }).impact, 0.5 * (-0.12 - 0.05 - 0.1));
  const whole = factorStress(q);
  near(whole.impact, 0.5 * -0.1, 1e-9);
  const r = factorStress({ ...q, onTop: true });
  assert.deepEqual([r.unclear.oil, r.unmodelled], [['AAA'], ['BBB']]);
  near(
    r.byFactor.reduce((s, f) => s + f.impact, 0),
    r.impact,
  );
  const floor = factorStress({ ...q, shocks: [{ kind: 'market', size: -0.9 }], joint });
  near(floor.impact, -0.5);
  assert.ok(
    canAdd(q.shocks) &&
      !canAdd([{ kind: 'market' }]) &&
      saysOnTop('and another 10% on top') &&
      !saysOnTop('NVDA falls 10%'),
  );
});

test('windows: each says its days and error, and a link that reversed is not called steady', () => {
  let x = 7;
  const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647 - 0.5) * 0.02;
  const day = (i) => new Date(Date.UTC(2021, 11, 20) + i * 864e5).toISOString().slice(0, 10);
  const make = (link) => {
    const [closes, market, oil] = [[], [], []];
    let [a, m, o] = [100, 100, 60];
    for (let i = 0; i < 1830; i += 1) {
      const [dm, dO] = [rnd(), rnd() * 2];
      m *= 1 + dm;
      o *= 1 + dO;
      a *= 1 + dm + link(i) * dO + rnd() / 4;
      const date = day(i);
      closes.push({ date, close: a });
      market.push({ date, close: m });
      oil.push({ date, value: o });
    }
    return { closes, market, series: { DCOILWTICO: oil } };
  };
  const steady = stabilityOf(make(() => 0.3));
  const key = Object.keys(steady.factors)[0];
  assert.deepEqual(
    steady.windows.map((w) => w.id),
    ['y5', 'y3', 'y2', 'y1', 'm6'],
  );
  assert.ok(['steady', 'shifting'].includes(steady.factors[key]));
  const r = steady.windows[0].rows[0];
  assert.ok(r.low < r.effect && r.effect < r.high && r.r2 > 0.5 && r.observations > 1000);
  assert.equal(stabilityOf(make((i) => (i < 1450 ? 0.5 : -0.5))).factors[key], 'reversed');
  const s = stabilityStudy({ status: 'ok', stability: steady }, { ticker: 'TEST' });
  fine(s);
  const short = make(() => 0.3);
  const cut = stabilityOf({ ...short, closes: short.closes.slice(-400) });
  assert.ok(
    cut.missing.includes('5 years') && !cut.windows.some((w) => w.id === 'y5'),
    'not filled with a shorter one',
  );
});

const NOW = new Date('2026-12-28T00:00:00Z');
const C = Object.fromEntries(DATASETS.map((d) => [d.id, d]));
const state = (id, f, q = {}) =>
  readinessOf(C[id], { checked: true, exists: true, runs: [], ...f }, { now: NOW, ...q });
const okRun = [{ status: 'ok', finished_at: '2026-12-27T00:00:00Z' }];

test('readiness: nine states, and a job that ran is not data that is whole', () => {
  assert.equal(Object.keys(STATES).length, 9);
  assert.equal(state('congress', { latest: '2026-12-20', runs: okRun }).state, 'current');
  assert.equal(
    state('congress', { latest: '2026-10-01', runs: okRun }).state,
    'delayed',
    'the job ran, the records are old',
  );
  assert.equal(
    state('congress', { latest: '2026-10-01', runs: Array(3).fill({ status: 'failed' }) }).state,
    'provider_unavailable',
  );
  assert.equal(
    state('congress', { latest: '2026-12-20' }, { entitled: ['13f'] }).state,
    'not_licensed',
  );
  assert.equal(state('congress', { exists: false }).state, 'not_collected');
  assert.equal(
    state(
      'congress',
      { latest: '2026-12-20', earliest: '2014-01-01', runs: okRun },
      { from: '2010-01-01' },
    ).state,
    'unsupported_period',
  );
  const b = state('cash_uses', {
    progress: {
      [C.cash_uses.backfills[0]]: { status: 'partial', detail: { requested: 36, finished: 9 } },
    },
    runs: okRun,
  });
  assert.equal(b.state, 'backfill_underway');
  near(b.coverage, 0.25);
  const q = (period, status, completeness) => ({ period, status, completeness });
  const f13 = (quarters, now) =>
    readinessOf(
      C['13f'],
      { checked: true, exists: true, latest: '2026-09-30', runs: okRun, quarters },
      { now },
    );
  const part = q('2026-09-30', 'backfilling', {
    eligible: 9000,
    processed: 7000,
    pending: 1900,
    failed: 100,
  });
  assert.equal(f13([part], NOW).state, 'partially_ingested');
  assert.match(
    f13([part], NOW).why,
    /7000 of 9000 filings read, 1900 waiting, 100 could not be read/,
  );
  assert.equal(
    f13([part], new Date('2026-10-20')).state,
    'incomplete_reporting',
    'managers may still report',
  );
  assert.equal(
    readinessOf(C.congress, { checked: false }, { now: NOW }).state,
    'not_checked',
    'never taken for current',
  );
  assert.ok(
    readinessLines([state('congress', { latest: '2026-10-01', runs: okRun })])[0].includes(
      '2026-10-01',
    ),
  );
});

test('readiness: a change between two quarters waits for both; one quarter alone does not', () => {
  const r = {
    id: 'ownership_vs_price',
    status: 'measured',
    left: {},
    right: {},
    says: 'x',
    panels: ['positioning'],
  };
  const row = (state, recent) => [{ id: '13f', label: '13F', state, says: STATES[state], recent }];
  assert.equal(holdBack([r], row('partially_ingested', false))[0].status, 'missing');
  assert.equal(
    holdBack([r], row('backfill_underway', true))[0].status,
    'measured',
    'only older quarters are open',
  );
  assert.equal(
    holdBack([{ ...r, id: 'holder_concentration' }], row('partially_ingested', false))[0].status,
    'measured',
  );
  for (const id of Object.values(HISTORY_NEEDS).flat()) assert.ok(C[id]);
});

test('point in time: every dataset says whether a past day can be rebuilt, and what is missing', () => {
  for (const d of DATASETS) {
    assert.ok(['yes', 'partly', 'no'].includes(d.pointInTime?.ready), d.id);
    if (d.pointInTime.ready !== 'yes') assert.ok(d.pointInTime.lacks.length, d.id);
    assert.ok(d.pointInTime.known, d.id);
  }
});

test('planning: the new methods are found by rule, whatever the company', () => {
  const asks = (q, companies = 1) => forwardAsk(q, { company: 'TEST', companies })?.asks || null;
  for (const [q, id] of [
    ['What did management guide for next quarter?', 'guidance_history'],
    ['Has the company raised its outlook this year?', 'guidance_history'],
    ['When does its debt mature?', 'debt_schedule'],
    ['What would refinancing at 7% cost?', 'debt_schedule'],
    ['How are margins by segment?', 'segments'],
    ['What if the largest division shrinks 10%?', 'segments'],
    ['What is the present value of that price at a 10% discount rate?', 'conditional_return'],
    ['What total return would I get over 5 years at 20x earnings?', 'conditional_return'],
  ])
    assert.equal(asks(q)?.[0], id, q);
  assert.equal(
    asks('Which has more growth priced in, this one or that one?', 2)[0],
    'compare_companies',
  );
  assert.equal(
    asks('Compare its margins with its peers', 2),
    null,
    'a plain comparison has its own answer',
  );
  assert.ok(!asks('Which has more growth priced in?', 1)?.includes('compare_companies'));
});

test('filed figures: a plan without filings gets none of them, in any study', () => {
  const guidance = guidancePanel([guided({})], { calendar: CALENDAR, read: 1, from: '2026-08-01' });
  const q = 'Give me a bear, base and bull case and what management guided';
  const forward = runForward(forwardAsk(q, { company: 'TEST' }), {
    panels: { ...PANELS, guidance },
    ticker: 'TEST',
    question: q,
  });
  assert.ok(forward.studies.length >= 2);
  assert.ok(
    forward.studies.every((s) => s.sources.includes('company_guidance')),
    'the scenario that used it too',
  );
  const gate = gateFor(['congress'], { sourceDataset: { company_guidance: 'sec-filings' } });
  assert.equal(limitPanels({ forward }, gate).forward, undefined);
  const two = factsPanel([
    {
      form: '10-Q',
      filedAt: '2026-11-01',
      facts: [fact('debt', 'cash', 1, { end: '2026-09-30' })],
      calendar: null,
    },
    {
      form: '10-K',
      filedAt: '2026-02-01',
      facts: [fact('segment', 'revenue', 5, { span: 'year' })],
      calendar: CALENDAR,
    },
  ]);
  assert.deepEqual([two.facts.length, two.calendar.fiscalYear], [2, 2025]);
  const drawn = panelComponents(
    {
      ...PANELS,
      forward,
      readiness: { rows: [{ id: '13f', label: '13F', state: 'delayed', says: 'Late' }] },
    },
    ['fundamentals'],
    { ticker: 'TEST' },
  );
  assert.ok(drawn.forward.every(drawable));
  assert.ok(drawn.reasoned.some((c) => c.id === 'dataset_readiness' && drawable(c)));
});

test('why a price moved: a lowered outlook inside the move counts for it, one outside does not', async () => {
  const { testHypotheses } = await import('../src/lib/sonar/reasoning/hypotheses.js');
  const run = (publishedAt, about, panels = {}) =>
    testHypotheses(new Set([about]), {
      panels: {
        catalysts: {
          window: { from: '2026-10-01', to: '2026-11-15' },
          return: -0.2,
          benchmark: { return: 0.01 },
          catalysts: [],
        },
        guidance: guidancePanel([
          guided({ publishedAt: '2026-08-01' }),
          guided({ accession: 'b', low: 90 * B, high: 92 * B, publishedAt }),
        ]),
        ...panels,
      },
    }).find((h) => h.id === 'outlook_changed');
  const h = run('2026-11-02', 'falling');
  assert.equal(h.status, 'partially_supported');
  assert.match(h.supporting[0].text, /lowered its own revenue outlook for FY2026 on 2026-11-02/);
  /* With nothing for it, it is behind the others or not listed. */
  assert.ok(!run('2026-12-20', 'falling')?.supporting.length);
  assert.equal(run('2026-11-02', 'rising').against.length, 1);
  assert.equal(run('2026-11-02', 'falling', { guidance: undefined }), undefined, 'not looked for');
});
