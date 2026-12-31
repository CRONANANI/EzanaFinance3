/**
 * Sonar portfolio intelligence: the permanent benchmark (Dec 27 2026). Synthetic portfolios
 * only (script../src/lib/sonar/dev/portfolio-fixtures.js); no network, no model, no database.
 *   npm run test:sonar-portfolio
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DAYS,
  MARKET,
  PORTFOLIOS,
  REFERENCE,
  account,
  closes,
} from '../src/lib/sonar/dev/portfolio-fixtures.js';

const { runSynthetic, asPrevious, syntheticExtra } =
  await import('../src/lib/sonar/dev/portfolio-run.js');
const lib = (f) => import(`../src/lib/sonar/portfolio/${f}.js`);
const { portfolioIntent, readParams } = await lib('intent');
const { cleanPageContext, cleanPortfolioContext, contextChange } = await lib('context');
const { buildPortfolioAnswer, valueHoldings } = await lib('answer');
const { rebalance, shock, modelledVolatility } = await lib('rebalance');
const { attribution, benchmarkStudy } = await lib('analytics');
const { replayStats, returnsPanel, screenCandidates } = await lib('impact');
const { PORTFOLIO_COMPONENTS } = await lib('components');
const { PORTFOLIO_SCENARIOS } = await lib('scenarios');
const { FUND_UNIVERSE } = await lib('strategies');
const { runFromPayload } = await lib('run-shape');
const { currentRun } = await import('../src/lib/trading/mock-account-history.js');
const { mergeContext, contextFromRoute, contextItems, pageContextFor, composeQuestion } =
  await import('../src/lib/sonar/companion/page-context.js');
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const Q =
  'Comparing my mock portfolio to the S&P 500, here it almost mirrors it. Can you help me come up with some strategies to diversify?';
const PAGE = {
  pageType: 'portfolio',
  portfolio: { source: 'mock', benchmark: 'SPY', period: '6M' },
};
const ask = (
  question,
  acc,
  { page = PAGE, risk = true, previousFocus = null, previous = null } = {},
) =>
  runSynthetic(question, acc, {
    page: page === PAGE ? undefined : page,
    risk,
    previous: previous || (previousFocus ? { focus: previousFocus } : null),
  }).payload;
const text = (p) =>
  [
    p.headline,
    ...p.summary,
    ...p.limitations,
    ...p.strategies.flatMap((s) => [s.why, s.changes, s.reduces, s.adds]),
  ].join(' ');

/* ── the reference question ─────────────────────────────────────────────── */

test('reference: portfolio, benchmark and period come from the page', () => {
  const i = portfolioIntent(Q, PAGE);
  assert.deepEqual(
    [i.source, i.benchmark, i.period, i.primary],
    ['mock', 'SPY', '6M', 'diversification'],
  );
  assert.ok(i.scenarios.includes('benchmark'), 'both intents are kept');
  assert.equal(
    portfolioIntent(Q, null).source,
    'mock',
    'named in the question even without a page',
  );
});

test('reference: verified findings, measured correlation, two to four strategies', () => {
  const p = ask(Q, REFERENCE());
  const m = Object.fromEntries(p.metrics.map((x) => [x.id, x]));
  assert.ok(
    Math.abs(p.concentration.holdings[0].weight - 0.285) < 1e-6 &&
      p.concentration.holdings[0].ticker === 'TKA',
  );
  assert.ok(Math.abs(m.sector.value - 0.733) < 1e-6);
  assert.ok(p.concentration.top5 > 0.75 && p.concentration.top5 < 0.77);
  assert.ok(m.beta.value > 1.2, 'elevated sensitivity');
  /* the correlation in the words is the calculated one */
  const s = benchmarkStudy(REFERENCE().book.points, MARKET.SPY, '6M');
  assert.equal(m.correlation.value, s.correlation);
  assert.match(p.summary[0], new RegExp(`correlation ${s.correlation.toFixed(2)}`));
  assert.ok(p.strategies.length >= 2 && p.strategies.length <= 4);
  for (const x of p.strategies)
    assert.ok(x.why && x.changes && x.reduces && x.adds && x.needs && x.preserves);
  /* The findings are this portfolio's own: how its largest sector behaves, and that the
     options change the size of moves more than their direction. */
  assert.match(text(p), /average 0\.\d\d correlation with each other/);
  assert.match(text(p), /cut volatility from \d+\.\d% to \d+\.\d%/);
  assert.match(text(p), /mock portfolio: simulated money/);
  assert.ok(p.components.includes('concentration') && p.components.includes('performance'));
  assert.ok(
    p.actions.length >= 3 && p.actions.every((a) => portfolioIntent(a.question, PAGE)),
    'every action runs a real scenario',
  );
});

test('reference: old saved prices are found, explained and replaced by one close', () => {
  const p = ask(Q, REFERENCE());
  assert.equal(p.freshness.savedAt, '2026-10-30');
  assert.equal(p.freshness.valuedAt, '2026-12-24');
  assert.equal(p.freshness.aligned, true);
  assert.match(p.freshness.explain, /Oct 30, 2026.*Dec 24, 2026/);
  assert.equal(p.freshness.performance.to, p.freshness.valuedAt);
});

test('no answer promises anything, invents a probability or gives an instruction to trade', () => {
  for (const [k, f] of Object.entries({ ...PORTFOLIOS, reference: REFERENCE }))
    for (const q of [
      Q,
      'Stress test my portfolio: what if technology falls 20%?',
      'Compare the diversification strategies for my portfolio historically.',
    ]) {
      const t = text(ask(q, f()));
      assert.ok(
        !/\b(guarantee\w*|will (outperform|improve|increase)|you should (buy|sell)|expected return of|% (chance|probability))\b/i.test(
          t,
        ),
        `${k}: ${t}`,
      );
      assert.ok(!/NaN|undefined|null|Infinity/.test(t), `${k}: ${t}`);
    }
});

/* ── different portfolios get different answers ─────────────────────────── */

const DIV = 'How could I diversify my portfolio?';
test('generalization: the answer follows the portfolio, not the reference case', () => {
  const heads = {};
  const strat = {};
  for (const [k, f] of Object.entries(PORTFOLIOS)) {
    const p = ask(DIV, f());
    heads[k] = p.headline;
    strat[k] = p.strategies.map((s) => s.id).join(',');
    assert.ok(
      !/TKA/.test(text(p)) || p.concentration.holdings.some((h) => h.ticker === 'TKA'),
      `${k} names a holding it does not have`,
    );
  }
  assert.ok(new Set(Object.values(strat)).size >= 5, JSON.stringify(strat));
  assert.match(heads.tech_heavy, /concentration/);
  assert.ok(!strat.diversified_etf.includes('sector_balanced'));
  assert.ok(!strat.with_bonds.includes('multi_asset'), 'already holds bonds');
  assert.ok(!strat.international.includes('international'), 'already holds international funds');
  assert.ok(!strat.dividend.includes('lower_beta'), 'beta is already low');
  assert.ok(strat.tech_heavy.includes('sector_balanced'));
  /* Three options are three different sets of trades. */
  for (const f of Object.values(PORTFOLIOS)) {
    const s = ask(DIV, f()).strategies.filter((x) => x.allocation);
    assert.equal(new Set(s.map((x) => JSON.stringify(x.allocation.rows))).size, s.length);
  }
});

test('judgement: funds are not single-company risk, premises are checked, limits fit', () => {
  for (const k of ['diversified_etf', 'international']) {
    const p = ask(DIV, PORTFOLIOS[k]());
    assert.match(p.headline, /broad funds|one kind of asset/, k);
    assert.ok(
      !p.actions.some((a) => a.id === 'trim') &&
        !p.strategies.some((s) => s.id === 'position_limit' || s.id === 'risk_budget'),
      k,
    );
  }
  assert.ok(!/several companies/.test(text(ask(DIV, PORTFOLIOS.single_stock()))));
  assert.match(
    text(ask('Why did my mock portfolio underperform SPY over 6M?', REFERENCE())),
    /did not trail SPY/,
  );
  const m = ask('How sensitive is my portfolio to interest rates?', REFERENCE());
  assert.match(m.headline, /10-year Treasury yield/);
  assert.equal(m.stress, null, 'a market fall is not a rate move');
  assert.equal(m.strategies.length, 0, 'no strategies for a question that did not ask for them');
  assert.match(text(ask(DIV, PORTFOLIOS.cash_heavy())), /Cash is 75\.0%/);
  for (const s of ask(DIV, PORTFOLIOS.dividend()).strategies)
    assert.equal(s.rules.maxPosition ?? null, null, 'no limit below even weights');
  assert.match(text(ask(DIV, REFERENCE())), /TKA is 26\.3% of the account/);
});

test('candidates are measured, never in the crowded sector, never already held', () => {
  const p = ask(DIV, PORTFOLIOS.tech_heavy());
  const c = p.strategies.flatMap((s) => s.candidates);
  assert.ok(c.length > 0);
  for (const x of c)
    assert.ok(Number.isFinite(x.correlation) && Number.isFinite(x.beta) && x.observations > 60);
  const e = ask(DIV, PORTFOLIOS.with_bonds()).strategies.flatMap((s) =>
    s.candidates.map((x) => x.ticker),
  );
  assert.ok(!e.includes('AGG'));
  assert.ok(FUND_UNIVERSE.every((f) => f.sector !== 'Information Technology'));
  assert.deepEqual(
    ask(DIV, PORTFOLIOS.tech_heavy(), { risk: false }).strategies.flatMap((s) => s.candidates),
    [],
    'none without a measurement',
  );
});

test('short history: no correlation, beta or matrix is stated', () => {
  const p = ask(Q, PORTFOLIOS.short_history());
  assert.ok(!p.metrics.some((m) => ['correlation', 'beta', 'volatility'].includes(m.id)));
  assert.match(text(p), /too few/);
  assert.equal(p.risk.status, 'none');
  assert.ok(!p.components.includes('matrix'));
});

test('missing and stale closes: disclosed, and no dollar amounts', () => {
  for (const k of ['stale_prices', 'delisted']) {
    const p = ask('Reduce TKA to 20% in my portfolio', PORTFOLIOS[k]());
    assert.equal(p.freshness.aligned, false, k);
    assert.equal(p.book.invested, null, k);
    assert.match(p.freshness.note, /withheld/, k);
  }
  const v = valueHoldings([{ ticker: 'X', quantity: 2, price: 5, value: 10, asOf: '2026-10-30' }], {
    X: [{ date: '2026-12-23', close: 7 }],
  });
  assert.equal(v.positions[0].value, 14);
});

test('cash is measured against the account and is never a holding', () => {
  const p = ask('What is my asset allocation?', PORTFOLIOS.cash_heavy());
  assert.equal(p.concentration.classes[0].id, 'cash');
  assert.ok(Math.abs(p.concentration.classes.reduce((s, c) => s + c.weight, 0) - 1) < 1e-9);
  const beta = (k) => ask(Q, PORTFOLIOS[k]()).metrics.find((m) => m.id === 'beta').value;
  assert.ok(beta('cash_heavy') < 0.6, 'mostly cash barely moves');
});

test('ETF overlap only from filed holdings, with the missing funds named', () => {
  const p = ask('Do my ETFs overlap in my portfolio?', PORTFOLIOS.overlapping_etfs());
  assert.ok(Math.abs(p.fundMatrix.share[0][1] - 0.07) < 1e-9, 'min(4,7) + min(3,5)');
  const tka = p.look.companies.find((x) => x.ticker === 'TKA');
  assert.ok(Math.abs(tka.weight - (0.2 + 0.4 * 0.06)) < 1e-6);
  assert.match(p.headline, /You own more TKA than it looks/);
  const none = ask('Do my ETFs overlap in my portfolio?', PORTFOLIOS.international());
  assert.match(text(none), /not on file/);
  assert.equal(none.strategies.length, 0);
});

test('council fund: labelled, never compared as if it had no cash flows', () => {
  const p = ask('How could we diversify our fund?', PORTFOLIOS.org_fund());
  assert.equal(p.context.label, 'Council fund');
  assert.equal(p.study, null);
  assert.match(text(p), /deposits and withdrawals/);
});

/* ── context ────────────────────────────────────────────────────────────── */

test('page context carries a choice, never a value or an id', () => {
  const c = cleanPortfolioContext({
    source: 'mock',
    benchmark: 'QQQ',
    period: '3M',
    total: 9e9,
    holdings: [1],
    userId: 'x',
    portfolioId: 'y',
  });
  assert.deepEqual(c, { source: 'mock', benchmark: 'QQQ', period: '3M' });
  assert.equal(cleanPortfolioContext({ source: '../other-user' }), null);
  assert.equal(
    cleanPageContext({ portfolio: { source: 'admin' }, previousRunId: "1' or 1=1" }),
    null,
  );
  assert.equal(
    cleanPortfolioContext({ source: 'mock', benchmark: 'HACK', period: '9Z' }).benchmark,
    'SPY',
  );
});

test('the page selection reaches the question; a stray ticker does not', () => {
  const ctx = mergeContext(contextFromRoute('/company-research', { ticker: 'NVDA' }), PAGE);
  assert.equal(ctx.entity, undefined);
  assert.equal(composeQuestion('can I diversify this?', ctx), 'can I diversify this?');
  assert.equal(contextItems(ctx)[0].label, 'Mock portfolio · SPY · 6M');
  assert.deepEqual(pageContextFor(ctx).portfolio, PAGE.portfolio);
  assert.equal(pageContextFor(ctx, ['portfolio']), null, 'a removed chip is not sent');
  assert.equal(
    contextFromRoute(
      '/org-team-hub/fund',
      {},
      { org: { orgId: '00000000-0000-4000-8000-00000000a001' } },
    ).portfolio.source,
    'fund',
  );
  assert.equal(
    contextFromRoute('/org-team-hub/fund', {}).portfolio,
    undefined,
    'no membership, no fund',
  );
});

test('references resolve from the page and the last answer', () => {
  for (const q of [
    'Can I diversify this?',
    'Why is this portfolio moving like this?',
    'How do these holdings compare with the benchmark?',
    'What happens if I reduce this position to 10%?',
  ])
    assert.equal(portfolioIntent(q, PAGE)?.source, 'mock', q);
  assert.equal(
    portfolioIntent('Can I diversify this?', null),
    null,
    'nothing selected: not a guess',
  );
  const prev = { portfolio: { source: 'connected', benchmark: 'QQQ', period: '3M' }, focus: 'TKB' };
  const i = portfolioIntent('What happens if I reduce this position to 10%?', null, prev);
  assert.deepEqual([i.source, i.benchmark, i.primary], ['connected', 'QQQ', 'rebalancing']);
  const p = ask('What happens if I reduce this position to 10%?', REFERENCE(), {
    previousFocus: 'TKB',
  });
  assert.ok(
    Math.abs(p.scenarioResult.result.rows.find((r) => r.ticker === 'TKB').proposed - 0.1) < 1e-9,
  );
});

test('a named portfolio, benchmark or period wins over the page', () => {
  const i = portfolioIntent('Compare my connected portfolio with the Nasdaq this year', PAGE);
  assert.deepEqual([i.source, i.benchmark, i.period], ['connected', 'QQQ', 'YTD']);
  const d = portfolioIntent(DIV, null);
  assert.equal(d.source, null, 'no selection: the server uses the only portfolio, or asks');
});

test('switching portfolio, benchmark or period is announced, not silently merged', () => {
  const was = { source: 'mock', benchmark: 'SPY', period: '6M' };
  assert.equal(contextChange(was, was), null);
  assert.match(
    contextChange(was, { ...was, benchmark: 'QQQ' }),
    /used Mock portfolio · SPY · 6M.*QQQ/,
  );
  assert.match(contextChange(was, { ...was, source: 'connected' }), /connected portfolio/);
});

test('questions about others, watchlists and companies stay on the ordinary route', () => {
  for (const q of [
    "What is in Warren Buffett's portfolio?",
    'Which stocks on my watchlist fell?',
    'Why did NVDA fall today?',
    'What are the largest holdings of Berkshire?',
    'What is driving the technology sector?',
    'Explain the latest earnings of Apple',
  ])
    assert.equal(portfolioIntent(q, PAGE), null, q);
});

/* ── every scenario ─────────────────────────────────────────────────────── */

const SAMPLES = {
  etf_overlap: 'Do the ETFs in my portfolio overlap?',
  stress_test: 'What happens to my portfolio in a market crash?',
  rebalancing: 'Help me rebalance my portfolio',
  strategy_history: 'Compare diversification strategies for my portfolio historically',
  benchmark_suitability: 'Is the S&P 500 the right benchmark for my portfolio?',
  attribution: 'Why did my portfolio underperform?',
  risk_contribution: 'Which of my holdings contribute the most risk?',
  correlation: 'How correlated are my holdings?',
  drawdown: 'What was the worst drawdown of my portfolio?',
  factor: 'What is the beta of my portfolio?',
  geography: 'How international are my holdings?',
  asset_class: 'What is my asset class allocation?',
  income: 'What dividend yield does my portfolio have?',
  liquidity: 'How is the liquidity of my holdings?',
  macro: 'How sensitive is my portfolio to interest rates?',
  thesis: 'Do my holdings match my investment thesis?',
  optimization: 'Optimize my portfolio',
  position_concentration: 'Is my largest position too big in my portfolio?',
  sector_index: 'How does my technology exposure compare with the S&P 500?',
  benchmark_why: 'Why has my portfolio behaved similarly to the S&P 500?',
  sector_concentration: 'Which sectors are my holdings in?',
  diversification: DIV,
  construction: 'How should I improve my portfolio?',
  benchmark: 'How closely does my portfolio track the S&P 500?',
  overview: 'Tell me about my portfolio',
  contracts: 'How exposed is my portfolio to government spending?',
  congress: 'Has Congress been trading my holdings?',
  insiders: 'Have insiders at companies I own bought?',
  shared_exposure: 'Which of my holdings share the same customers?',
  risk_adjusted: 'What is the Sharpe ratio of my portfolio?',
  addition: 'Which investments would add different economic exposures to my portfolio?',
};
const { sharedExposures } = await import('../src/lib/sonar/portfolio/exposures.js');
test('every scenario is reached, answers, and says what it cannot calculate', () => {
  for (const s of PORTFOLIO_SCENARIOS) {
    const p = ask(SAMPLES[s.id], REFERENCE());
    assert.equal(p.scenario.primary, s.id, SAMPLES[s.id]);
    assert.ok(p.headline && p.summary.length, s.id);
    if (s.missing) assert.ok(p.limitations.includes(s.missing), s.id);
    for (const id of p.components)
      assert.equal(PORTFOLIO_COMPONENTS[id].validate(p), null, `${s.id}/${id}`);
    assert.ok(JSON.stringify(p).length < 120_000, `${s.id} payload size`);
  }
});

/* ── the arithmetic ─────────────────────────────────────────────────────── */

const BOOK = {
  cash: 0.1,
  holdings: [
    { ticker: 'A', sector: 'Tech', weight: 0.285 },
    { ticker: 'B', sector: 'Tech', weight: 0.448 },
    { ticker: 'C', sector: 'Health', weight: 0.267 },
  ],
};
test('rebalance: overlapping cuts are counted once and everything adds up', () => {
  const r = rebalance(BOOK, {
    maxPosition: 0.15,
    targets: {},
    sectorCaps: { Tech: 0.4 },
    keep: ['B', 'C'],
  });
  const tech = r.sectors.find((s) => s.sector === 'Tech');
  assert.ok(r.ok);
  assert.ok(r.warnings.length, 'kept positions make the limit unreachable, and it says so');
  const one = rebalance(BOOK, { targets: { A: 0.15 }, sectorCaps: { Tech: 0.6 } });
  assert.ok(
    Math.abs(one.sectors[0].proposed - 0.598) < 1e-9,
    'A alone brings Tech to 59.8%, so the sector limit cuts nothing more',
  );
  assert.ok(Math.abs(one.turnover - 0.135) < 1e-9);
  assert.ok(Math.abs(one.cash.proposed - 0.235) < 1e-9);
  assert.ok(tech.proposed <= tech.current);
  for (const to of ['cash', 'holdings', [{ ticker: 'F', label: 'Fund', share: 1 }]]) {
    const x = rebalance(BOOK, { sectorCaps: { Tech: 0.4 }, to });
    const sum = x.rows.reduce((s, y) => s + y.proposed, 0) + x.cash.proposed;
    assert.ok(x.ok && Math.abs(sum - 1.1) < 1e-6, String(to));
  }
  assert.equal(rebalance(BOOK, { targets: { ZZ: 0.1 } }).ok, false);
  assert.equal(rebalance(BOOK, { targets: { A: 0.9 } }).ok, false, 'not enough cash');
  assert.equal(rebalance(BOOK, { maxPosition: 2 }).ok, false);
  assert.ok(Math.abs(rebalance(BOOK, { shift: 0.2 }).turnover - 0.2) < 1e-9);
});

test('shock: sector arithmetic is direct exposure only; market uses betas and names gaps', () => {
  const s = shock({ ...BOOK, kind: 'sector', sector: 'Tech', size: 0.2 });
  assert.ok(Math.abs(s.loss + (0.733 * 0.2) / 1.1) < 1e-6);
  assert.match(s.assumption, /nothing else moves/);
  const m = shock({ ...BOOK, kind: 'market', size: 0.1, betas: { A: 2, C: 0.5 } });
  assert.deepEqual(m.missing, ['B']);
});

test('risk shares sum to one and match the covariance matrix', () => {
  const p = ask('Which of my holdings contribute the most risk?', REFERENCE());
  const r = p.risk;
  assert.ok(Math.abs(r.holdings.reduce((s, h) => s + h.riskShare, 0) - 1) < 0.002);
  const w = Object.fromEntries(p.book.holdings.map((h) => [h.ticker, h.weight]));
  assert.ok(Math.abs(modelledVolatility(w, r.matrix, p.book.cash) - r.volatility) < 0.002);
  for (let i = 0; i < r.matrix.tickers.length; i += 1)
    for (let j = 0; j < i; j += 1) assert.equal(r.matrix.corr[i][j], r.matrix.corr[j][i]);
});

test('correlation uses returns, not price levels, and beta is not correlation', () => {
  const calm = DAYS.map((date, i) => ({ date, close: MARKET.SPY[i].close }));
  let v = 100;
  const pts = DAYS.map((day, i) => {
    if (i) v *= 1 + 2 * (MARKET.SPY[i].close / MARKET.SPY[i - 1].close - 1);
    return { day, value: v };
  });
  const s = benchmarkStudy(pts, calm, 'ALL');
  assert.ok(s.correlation > 0.999 && Math.abs(s.beta - 2) < 0.01);
  assert.equal(
    benchmarkStudy(
      pts.map((p) => ({ ...p, value: 100 })),
      calm,
      'ALL',
    ).correlation,
    null,
    'zero variance is N/A, not zero',
  );
});

test('attribution adds up to the account return, with a trade inside the period', () => {
  const acc = account({
    h: [
      ['TKA', 0.5, 'T', { beta: 1.4 }],
      ['FNA', 0.5, 'F', { beta: 1 }],
    ],
    cash: 50_000,
  });
  const s = benchmarkStudy(acc.book.points, MARKET.SPY, '6M');
  const start = acc.book.points.find((p) => p.day === s.from).value;
  const a = attribution({
    trades: acc.book.trades,
    closes: acc.closes,
    from: s.from,
    to: s.to,
    startValue: start,
  });
  assert.ok(Math.abs(a.total - s.portfolioReturn) < 1e-4, `${a.total} ${s.portfolioReturn}`);
  const flat = [
    { date: '2026-01-02', close: 10 },
    { date: '2026-01-05', close: 20 },
  ];
  const sold = attribution({
    trades: [
      {
        ticker: 'X',
        quantity: 10,
        trade_type: 'buy',
        total_amount: 100,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        ticker: 'X',
        quantity: 10,
        trade_type: 'sell',
        total_amount: 150,
        created_at: '2026-01-04T00:00:00Z',
      },
    ],
    closes: { X: flat },
    from: '2026-01-02',
    to: '2026-01-05',
    startValue: 100,
  });
  assert.equal(sold.total, 0.5, 'a position sold in the period keeps its gain');
});

test('replay: same days for every allocation, and today’s weights match the risk report', () => {
  const p = ask(
    'Compare the diversification strategies for my portfolio historically.',
    REFERENCE(),
  );
  const c = p.comparison;
  assert.equal(c.status, 'ok');
  assert.equal(c.rows[0].id, 'current');
  assert.ok(Math.abs(c.rows[0].volatility - p.risk.volatility) < 0.002);
  assert.ok(c.rows.every((r) => r.path[0].v === 0 && r.path.at(-1).day === c.to));
  assert.match(text(p), /replay fixed weights, not your account/);
  assert.match(text(p), /hindsight/);
  assert.equal(
    replayStats(
      { NOPE: 1 },
      returnsPanel({ tickers: ['SPY'], closes: MARKET, benchmark: MARKET.SPY }),
    ),
    null,
  );
});

test('parameters: limits and shocks are read from the words', () => {
  const o = { tickers: ['TKA', 'ORCL'], names: { ORCL: 'Oracle Corporation' } };
  assert.deepEqual(
    [readParams('reduce Oracle to 15%', o).ticker, readParams('reduce Oracle to 15%', o).target],
    ['ORCL', 0.15],
  );
  assert.equal(readParams('what if tech falls 25%', o).shock, 0.25);
  assert.equal(readParams('what if tech falls 25%', o).sector, 'Information Technology');
  assert.equal(readParams('bring technology down to 40%', o).target, 0.4);
});

/* ── when an account began ─────────────────────────────────────────────── */

test('a recorded reset date decides which trades count; without one the start is inferred and said', async () => {
  const buy = (ticker, quantity, price, at) => ({
    ticker,
    quantity,
    price,
    trade_type: 'buy',
    total_amount: quantity * price,
    created_at: at,
  });
  const old = buy('OLD', 10, 10, '2026-01-05T10:00:00Z');
  const now = buy('NEW', 5, 100, '2026-06-01T10:00:00Z');
  const portfolio = {
    startingCash: 1000,
    cash: 500,
    positions: { NEW: { symbol: 'NEW', qty: 5 } },
  };
  const rec = currentRun({
    trades: [old, now],
    portfolio: { ...portfolio, startedAt: '2026-05-01T00:00:00Z' },
  });
  assert.deepEqual(
    [rec.reconciled, rec.boundary, rec.earlier, rec.trades.length],
    [true, 'recorded', 1, 1],
  );
  const inf = currentRun({ trades: [old, now], portfolio });
  assert.deepEqual([inf.reconciled, inf.boundary, inf.ambiguous], [true, 'inferred', false]);
  /* A recorded date that does not explain the account is not overruled by a lucky match. */
  const wrong = currentRun({
    trades: [old, now],
    portfolio: { ...portfolio, startedAt: '2026-07-01T00:00:00Z' },
  });
  assert.equal(wrong.reconciled, false);
  /* Two starts fit: an earlier round trip that netted to nothing. The later one is used. */
  const sell = { ...old, trade_type: 'sell', created_at: '2026-02-01T10:00:00Z' };
  const first = buy('X', 1, 5, '2025-12-01T10:00:00Z');
  const two = currentRun({ trades: [first, old, sell, now], portfolio });
  assert.deepEqual([two.reconciled, two.ambiguous, two.trades.length], [true, true, 1]);
  const { freshPortfolio, normalizePortfolio } =
    await import('../src/lib/trading/mock-portfolio.js');
  const f = freshPortfolio(5000, '2026-12-27T00:00:00.000Z');
  assert.equal(
    normalizePortfolio(JSON.parse(JSON.stringify(f))).startedAt,
    '2026-12-27T00:00:00.000Z',
    'kept by every later trade',
  );
  assert.ok(!('startedAt' in normalizePortfolio({ startingCash: 1, startedAt: 'nonsense' })));
});

/* ── the account's own history ──────────────────────────────────────────── */

test('mock history: only trades since the last reset, from the recorded starting cash', () => {
  const t = (ticker, quantity, price, trade_type, day) => ({
    ticker,
    quantity,
    price,
    trade_type,
    total_amount: quantity * price,
    created_at: `2026-04-${day}T00:00:00Z`,
  });
  const old = [t('AAA', 100, 50, 'buy', '01'), t('BBB', 10, 10, 'buy', '02')];
  const now = [t('AAA', 10, 60, 'buy', '20'), t('CCC', 5, 20, 'buy', '21')];
  const portfolio = {
    startingCash: 5000,
    cash: 4300,
    positions: { AAA: { qty: 10 }, CCC: { qty: 5 } },
  };
  const r = currentRun({ trades: [...old, ...now], portfolio });
  assert.deepEqual([r.reconciled, r.earlier, r.trades.length], [true, 2, 2]);
  assert.equal(currentRun({ trades: now, portfolio }).earlier, 0);
  assert.equal(
    currentRun({ trades: [...old, ...now], portfolio: { ...portfolio, cash: 9 } }).reconciled,
    false,
  );
  assert.equal(
    currentRun({ trades: old, portfolio: { startingCash: 100, cash: 100, positions: {} } }).trades
      .length,
    0,
    'just reset',
  );
});

/* ── what the reader wants ─────────────────────────────────────────────── */

const T_SECTOR = 'Information Technology';
const { readObjectives } = await lib('objectives');
const { planPortfolio, PORTFOLIO_TOOLS } = await lib('plan');
const { checkSentence, synthesize, synthesisInput, validateReply, allowedTickers } =
  await lib('synthesis');

test('goals, observations and constraints are told apart', () => {
  const o = (q) => readObjectives(q, { tickers: ['ORCL'], names: { ORCL: 'Oracle Corp' } });
  const a = o('My portfolio moves like SPY, but I want less downside risk.');
  assert.deepEqual([a.goals, a.observed], [['drawdown'], ['correlation']]);
  assert.deepEqual(
    o('How can I diversify without giving up my technology exposure?').keep[0].value,
    T_SECTOR,
  );
  const g = o('Can I reduce my Oracle position and still maintain a growth-oriented portfolio?');
  assert.deepEqual(
    g.keep.map((k) => k.kind),
    ['growth'],
  );
  const c = o('I want less volatility without holding too much cash.');
  assert.deepEqual([c.goals, c.avoid, c.maxCash], [['volatility'], ['cash'], 0.1]);
  assert.deepEqual(
    o('How can I diversify while maintaining dividend income?').keep[0].kind,
    'income',
  );
  assert.deepEqual(o('Would international equities improve this portfolio?').goals, ['geography']);
  assert.deepEqual(
    o('Which investments would introduce genuinely different economic exposures?').goals,
    ['distinct'],
  );
  assert.deepEqual(o('Diversify it for me').keep, [], '"it" is not a sector');
});

test('different goals lead to different answers', () => {
  const a = REFERENCE();
  const ids = (q) =>
    ask(q, a)
      .strategies.map((s) => s.id)
      .join();
  const vol = ask('I want less volatility in my portfolio', a);
  const corr = ask('I want my portfolio to be less like the S&P 500', a);
  assert.notEqual(vol.summary.at(-1), corr.summary.at(-1));
  assert.notEqual(
    ids('How can I diversify my portfolio while maintaining dividend income?'),
    ids(DIV),
  );
  assert.ok(
    !/lower_beta|sector_balanced/.test(
      ids('Can I diversify my portfolio and still keep a growth tilt?'),
    ),
  );
  const noCash = ask('I want less volatility in my portfolio without holding too much cash', a);
  assert.ok(noCash.strategies.every((s) => s.id !== 'short_bonds'));
  assert.ok(noCash.strategies.every((s) => s.allocation.cash.account.proposed < 0.1));
  /* A strategy is offered only if it did what it says it does. */
  for (const k of Object.keys(PORTFOLIOS))
    for (const s of ask('I want less volatility in my portfolio', PORTFOLIOS[k]()).strategies)
      if (['multi_asset', 'risk_budget', 'short_bonds'].includes(s.id) && s.effect)
        assert.ok(s.effect.volatility.change < 0, `${k}/${s.id}`);
});

test('a broad portfolio gets an answer: what it holds, what is left, and only a measured option', () => {
  const p = ask(DIV, PORTFOLIOS.diversified_etf());
  assert.match(text(p), /Opened up, shares are/);
  assert.match(text(p), /further funds screened/);
  assert.ok(p.strategies.every((s) => s.effect.volatility.change < 0));
  assert.ok(
    p.strategies.every((s) => !['position_limit', 'risk_budget', 'sector_balanced'].includes(s.id)),
  );
  assert.ok(p.components.includes('lookthrough'));
});

test('a position limit never cuts a broad fund', () => {
  const p = ask(DIV, PORTFOLIOS.with_bonds());
  for (const s of p.strategies.filter((x) => x.rules.maxPosition && !x.rules.shift))
    assert.ok(!s.allocation.reduced.includes('AGG'), s.id);
});

test('screen: staged, bounded, ranked by effect, never by low correlation alone', () => {
  const p = ask('I want less volatility in my portfolio', REFERENCE());
  assert.deepEqual(
    p.screen.stages.map((s) => s.id),
    ['eligible', 'data', 'classified', 'liquidity', 'overlap', 'impact'],
  );
  assert.ok(p.screen.stages.every((s, i, a) => !i || s.left <= a[i - 1].left));
  assert.ok(p.screen.rows.every((r) => r.impact.volatility.change < 0));
  /* An instrument unrelated to the portfolio but wildly volatile is turned away. */
  const a = REFERENCE();
  const { closes: c } = syntheticExtra(a);
  const held = Object.fromEntries(a.book.positions.map((x) => [x.ticker, 1 / 9]));
  const wild = closes(990, { beta: 0, noise: 0.12 });
  const s = screenCandidates({
    pool: [
      { ticker: 'WILD', name: 'Wild', role: 'commodities', asset: 'Commodity' },
      { ticker: 'IEF', name: 'IEF', role: 'bonds', asset: 'Fixed income' },
    ],
    weights: held,
    closes: { ...c, WILD: wild },
    volumes: { WILD: 1e9 },
    benchmark: MARKET.SPY,
    goals: ['volatility'],
  });
  assert.deepEqual(
    s.rows.map((r) => r.ticker),
    ['IEF'],
  );
  assert.match(s.stages.at(-1).out[0].why, /raised portfolio volatility/);
  const thin = screenCandidates({
    pool: [{ ticker: 'IEF', name: 'IEF', role: 'bonds', asset: 'Fixed income' }],
    weights: held,
    closes: c,
    volumes: { IEF: 1000 },
    benchmark: MARKET.SPY,
  });
  assert.equal(thin.status, 'none');
});

/* ── when the data is not there ────────────────────────────────────────── */

test('an answer that cannot be given says so, says why, and does not change the subject', () => {
  const cases = [
    ['What dividend yield does my portfolio have?', ['dividends'], /cannot be calculated/],
    ['How quickly could I sell my holdings?', ['consolidated'], /cannot be estimated/],
    ['How sensitive is my portfolio to interest rates?', ['macro'], /cannot be measured/],
    ['What is the Sharpe ratio of my portfolio?', ['riskFree'], /cannot be calculated/],
    ['How international are my holdings?', ['homeOf', 'funds'], /cannot be shown/],
    ['Has Congress been trading my holdings?', ['congress'], /could not be checked/],
    ['Have insiders at companies I own bought?', ['insiders'], /could not be checked/],
    ['How exposed is my portfolio to government spending?', ['contracts'], /could not be checked/],
    ['Does my portfolio fit my thesis?', ['thesis'], /No thesis is recorded/],
  ];
  for (const [q, drop, re] of cases) {
    const { payload: p } = runSynthetic(q, REFERENCE(), { drop });
    assert.match(p.headline, re, q);
    assert.equal(p.answers, false, q);
    /* The return itself is part of a Sharpe question; nothing else is shown beside a gap. */
    const related = /Sharpe/.test(q) ? ['performance', 'freshness'] : ['freshness'];
    assert.deepEqual(p.components, related, `${q}: no unrelated panel`);
    assert.deepEqual([p.strategies.length, p.metrics.length], [0, 0], q);
    assert.ok(!/concentrat|correlation|fall in/i.test(p.summary.join(' ')), q);
    assert.ok(p.actions.length === 1 && portfolioIntent(p.actions[0].question, PAGE), q);
  }
});

test('a holding that stopped trading does not date the others, and its weight is qualified', () => {
  const p = ask(DIV, PORTFOLIOS.delisted());
  assert.equal(p.freshness.valuedAt, '2026-12-24');
  assert.deepEqual(p.freshness.behind, ['GONE']);
  assert.match(p.freshness.note, /not traded since Nov 2, 2026/);
  assert.equal(p.book.invested, null, 'no dollar amounts');
  assert.ok(p.risk.skipped.includes('GONE'));
  assert.equal(p.risk.to, '2026-12-24');
});

/* ── denominators ──────────────────────────────────────────────────────── */

test('three denominators: today’s invested, the account, and what stays invested', () => {
  const p = ask('Reduce TKA to 15% in my portfolio', REFERENCE());
  const r = p.scenarioResult.result;
  const tka = r.rows.find((x) => x.ticker === 'TKA');
  assert.equal(tka.proposed, 0.15);
  assert.ok(tka.account.proposed < 0.15 && tka.after > 0.15);
  const total = r.rows.reduce((s, x) => s + x.account.proposed, 0) + r.cash.account.proposed;
  assert.ok(Math.abs(total - 1) < 1e-5);
  assert.equal(r.check.before, r.check.after);
  for (const w of [tka.account.proposed, tka.after])
    assert.ok(text(p).includes(`${(w * 100).toFixed(1)}%`), 'both are stated');
});

test('money can go to other places, inside the same limits', () => {
  const book = {
    cash: 0.05,
    vols: { A: 0.4, B: 0.2, C: 0.1, D: 0.2 },
    holdings: [
      { ticker: 'A', sector: 'Tech', weight: 0.5 },
      { ticker: 'B', sector: 'Tech', weight: 0.2 },
      { ticker: 'C', sector: 'Health', weight: 0.2 },
      { ticker: 'D', sector: 'Energy', weight: 0.1 },
    ],
  };
  const w = (r, t) => r.rows.find((x) => x.ticker === t).proposed;
  const cut = { targets: { A: 0.3 } };
  const sectors = rebalance(book, { ...cut, to: 'sectors' });
  assert.equal(w(sectors, 'B'), 0.2, 'nothing goes back into the largest sector');
  assert.ok(Math.abs(w(sectors, 'C') + w(sectors, 'D') - 0.5) < 1e-6);
  const peers = rebalance(book, { ...cut, to: 'peers' });
  assert.ok(Math.abs(w(peers, 'B') - 0.4) < 1e-6);
  const risk = rebalance(book, { ...cut, to: 'risk' });
  assert.ok(w(risk, 'C') - 0.2 > w(risk, 'B') - 0.2, 'the calmest holding gets the most');
  const limited = rebalance(book, { ...cut, maxPosition: 0.3, to: 'sectors' });
  assert.ok(limited.rows.every((x) => x.proposed <= 0.3 + 1e-9));
  const kept = rebalance(book, { shift: 0.2, keep: ['A'] });
  assert.equal(w(kept, 'A'), 0.5);
  assert.match(
    rebalance(book, { maxPosition: 0.3, to: 'cash' }).warnings.join(' '),
    /still be above 30%/,
  );
  assert.equal(rebalance({ ...book, vols: null }, { ...cut, to: 'risk' }).ok, false);
});

/* ── the plan and the interpretation step ──────────────────────────────── */

test('plan: a calculation takes the fast path, a judgement goes to the analyst', () => {
  const path = (q) => planPortfolio(q, portfolioIntent(q, PAGE)).path;
  for (const q of [
    'What is my largest position in my portfolio?',
    'Reduce TKA to 15% in my portfolio',
    'What dividend yield does my portfolio have?',
    'How correlated are my holdings?',
  ])
    assert.equal(path(q), 'fast', q);
  for (const q of [
    Q,
    DIV,
    'Why did my portfolio underperform?',
    'I want less volatility in my portfolio without holding too much cash',
  ])
    assert.equal(path(q), 'analyst', q);
  const plan = planPortfolio(Q, portfolioIntent(Q, PAGE));
  assert.ok(plan.tools.every((t) => PORTFOLIO_TOOLS[t.id] && t.why));
  for (const s of PORTFOLIO_SCENARIOS) for (const n of s.needs) assert.ok(PORTFOLIO_TOOLS[n], n);
});

const say = (o) =>
  JSON.stringify({
    headline: 'Technology is the bigger risk',
    strategies: [],
    wouldChange: '',
    ...o,
  });
const factOf = (p, label) => p.facts.find((f) => f.label.includes(label));

test('interpretation: only sentences that match the calculation are shown', async () => {
  const p = ask(Q, REFERENCE());
  const plan = planPortfolio(Q, portfolioIntent(Q, PAGE));
  const beta = factOf(p, 'Beta to SPY');
  const corr = factOf(p, 'Daily correlation');
  const good = `Your moves are larger than the index, with a beta of ${beta.text}, even though correlation is ${corr.text}.`;
  const bad = [
    `The portfolio has a volatility of ${corr.text}.`,
    'Expect volatility to reach 31.7% next year.',
    'You should sell TKA now.',
    'NVDA would diversify this.',
    'Shares will recover after the Fed meeting.',
    'See https://example.com for more.',
  ];
  for (const b of bad) assert.ok(checkSentence(b, p.facts, { tickers: allowedTickers(p) }), b);
  const reply = say({
    paragraphs: [
      { text: `${good} ${bad[0]}`, facts: [beta.id, corr.id] },
      { text: 'Technology holdings tend to move together here.', facts: [] },
    ],
  });
  const out = await synthesize(p, plan, {
    complete: async () => ({ answer: reply, model: 'test' }),
  });
  assert.equal(out.synthesis.by, 'model');
  assert.equal(out.summary[0], good);
  assert.equal(out.synthesis.removed, 1);
  assert.deepEqual(out.cites[0].sort(), [beta.id, corr.id].sort());
  /* The figures, strategies and components are the calculation's own. */
  for (const k of ['metrics', 'components', 'comparison', 'screen', 'facts', 'book'])
    assert.deepEqual(out[k], p[k], k);
  assert.deepEqual(out.calculated, { headline: p.headline, summary: p.summary });
});

test('interpretation: a number must be cited, unaltered, and point the right way', () => {
  const p = ask(Q, REFERENCE());
  const tickers = allowedTickers(p);
  const v = p.facts.filter((f) => f.of === 'multi_asset' && f.kind === 'volatility');
  const [a, b] = v;
  assert.equal(
    checkSentence(`It lowered volatility from ${a.text} to ${b.text}.`, v, { tickers }),
    null,
  );
  assert.match(
    checkSentence(`It raised volatility from ${a.text} to ${b.text}.`, v, { tickers }),
    /it fell/,
  );
  assert.match(checkSentence(`Volatility was ${a.text}.`, [b], { tickers }), /not in the cited/);
  assert.match(
    checkSentence(`Volatility was about ${Math.round(parseFloat(a.text))}%.`, v, { tickers }),
    /not in the cited/,
  );
  const r = factOf(p, 'Portfolio return over');
  assert.match(
    checkSentence(`It returned +${r.text.replace(/^[-+]/, '')}.`, [r], { tickers }),
    /sign/,
  );
});

test('interpretation: an outage, a slow model, bad JSON or a bad headline keep the calculated words', async () => {
  const p = ask(Q, REFERENCE());
  const plan = planPortfolio(Q, portfolioIntent(Q, PAGE));
  const f = p.facts[3];
  const cases = {
    none: null,
    throws: async () => {
      throw new Error('down');
    },
    slow: () => new Promise((r) => setTimeout(r, 400)),
    prose: async () => ({ answer: 'I think you should be fine.' }),
    ungrounded: async () => ({
      answer: say({ paragraphs: [{ text: 'It is concentrated.', facts: [] }] }),
    }),
    headline: async () => ({
      answer: say({
        headline: 'Up 45% next year',
        paragraphs: [{ text: `One figure is ${f.text}.`, facts: [f.id] }],
      }),
    }),
  };
  for (const [k, complete] of Object.entries(cases)) {
    const out = await synthesize(p, plan, { complete, timeoutMs: 100 });
    assert.equal(out.synthesis.by, 'rules', k);
    assert.deepEqual([out.headline, out.summary], [p.headline, p.summary], k);
  }
  const fast = ask('What is my largest position in my portfolio?', REFERENCE());
  let called = false;
  await synthesize(fast, { path: 'fast' }, { complete: async () => ((called = true), {}) });
  assert.equal(called, false, 'no model call on the fast path');
});

test('what a model receives holds shares and ratios, never money, quantities or identity', () => {
  const a = REFERENCE();
  const p = ask(Q, a);
  const sent = synthesisInput(p, null);
  assert.ok(!/\$\s?\d/.test(sent), 'no dollar amount');
  assert.ok(
    !sent.includes(String(Math.round(p.totals.total))) && !/4,?500,?000|380,?000/.test(sent),
  );
  for (const x of a.book.positions) assert.ok(!sent.includes(String(x.quantity).slice(0, 8)));
  for (const k of ['user_id', 'userId', 'orgId', 'bookKey', 'startingCash'])
    assert.ok(!sent.includes(k), k);
  const inj = validateReply(
    say({ paragraphs: [{ text: '<script>alert(1)</script>', facts: [] }] }),
    p,
  );
  assert.equal(inj.ok, false);
});

test('every figure in the calculated words is in the evidence bundle or on the page', () => {
  /* The narrative and the fact sheet come from the same payload; this keeps them together. */
  const p = ask(Q, REFERENCE());
  const texts = new Set(p.facts.map((f) => f.text.replace(/^[+-]/, '')));
  const nums = p.summary.join(' ').match(/\d+\.\d+%?/g) || [];
  const unknown = nums.filter((n) => !texts.has(n));
  assert.ok(unknown.length <= 2, `only derived counts may be missing: ${unknown}`);
});

/* ── the learning benchmark, scored against the engine ─────────────────── */

/* The learning gate runs the same cases with and without the candidate lessons. Here they run
   with the lessons that are live, so a failure is the engine's and not a lesson's. */
const BENCH = JSON.parse(read('sonar-learning/benchmarks/portfolio-intelligence.json'));
const { runPortfolioGate } = await import('./sonar-learning/portfolio-gate.mjs');
const { SNAPSHOT } = await import('../src/lib/sonar/learning/snapshot.generated.js');
const scored = await runPortfolioGate(BENCH, { champion: SNAPSHOT, challenger: SNAPSHOT });
for (const c of scored.cases)
  test(`benchmark ${c.split}: ${c.id}`, () => {
    const failed = c.failed.filter((x) => !x.startsWith('lessons: '));
    assert.deepEqual(failed, []);
  });

/* ── the server loader, against a fake database ─────────────────────────── */

/* Refuses any read of a private table that is not filtered to one owner, and records them. */
function fakeAdmin(tables) {
  const reads = [];
  const PRIVATE = {
    mock_portfolios: 'user_id',
    mock_trades: 'user_id',
    plaid_holdings: 'user_id',
    mock_theses: 'user_id',
    org_fund_config: 'org_id',
    org_positions: 'org_id',
  };
  return {
    reads,
    from(name) {
      const eq = {};
      const q = {
        select: () => q,
        eq: (k, v) => ((eq[k] = v), q),
        in: () => q,
        not: () => q,
        order: () => q,
        limit: () => q,
        gte: () => q,
        rows() {
          reads.push({ name, eq: { ...eq } });
          if (PRIVATE[name] && !eq[PRIVATE[name]]) throw new Error(`unscoped read of ${name}`);
          return (tables[name] || []).filter((r) =>
            Object.entries(eq).every(([k, v]) => r[k] === undefined || r[k] === v),
          );
        },
        maybeSingle: async () => ({ data: q.rows()[0] || null, error: null }),
        then: (ok, no) =>
          Promise.resolve()
            .then(() => ({ data: q.rows(), error: null }))
            .then(ok, no),
      };
      return q;
    },
  };
}
const { runPortfolioResearch } = await lib('run-core');
function serverCase() {
  const a = REFERENCE();
  const positions = Object.fromEntries(
    a.book.positions.map((p) => [
      p.ticker,
      { symbol: p.ticker, qty: p.quantity, avgCost: p.cost / p.quantity, currentPrice: p.price },
    ]),
  );
  const spent = a.book.trades.reduce((s, t) => s + t.total_amount, 0);
  const before = {
    user_id: 'u1',
    ticker: 'TKA',
    quantity: 5,
    price: 10,
    trade_type: 'buy',
    total_amount: 50,
    created_at: '2026-01-02T00:00:00Z',
  };
  return {
    a,
    tables: {
      mock_portfolios: [
        {
          user_id: 'u1',
          updated_at: '2026-10-30T15:00:00Z',
          portfolio: { startingCash: spent + a.book.cash, cash: a.book.cash, positions },
        },
        {
          user_id: 'u2',
          updated_at: '2026-12-01',
          portfolio: {
            startingCash: 100,
            cash: 0,
            positions: { SECRET: { qty: 1, currentPrice: 100, avgCost: 100 } },
          },
        },
      ],
      mock_trades: [before, ...a.book.trades.map((t) => ({ ...t, user_id: 'u1' }))],
      ticker_sectors: a.book.positions.map((p) => ({
        ticker: p.ticker,
        sector: p.sector,
        is_current: true,
      })),
    },
    getCloses: async (t, from) => (a.closes[t] || []).filter((c) => c.date >= from),
  };
}
const NOW = Date.parse('2026-12-26T12:00:00Z');
const paid = async () => true;
const start = (over = {}) => {
  const c = serverCase();
  const admin = fakeAdmin({ ...c.tables, ...(over.tables || {}) });
  const calls = [];
  const question = over.question || Q;
  const page = 'page' in over ? over.page : PAGE;
  return runPortfolioResearch({
    question,
    intent: portfolioIntent(question, page),
    access: over.access || { user: { id: 'u1' }, scope: { orgId: null } },
    admin,
    runId: 'r1',
    now: NOW,
    getCloses: async (t, ...r) => (calls.push(t), c.getCloses(t, ...r)),
    hasRiskPlan: over.plan || paid,
  }).then((run) => ({ run, p: run.portfolio, admin, calls, a: c.a }));
};

test('server: reads only the caller, ignores trades before the reset, matches the pure answer', async () => {
  const { run, p, admin, calls, a } = await start();
  assert.equal(p.status, 'ok');
  assert.ok(run.answered && run.private && run.orgId === null);
  for (const r of admin.reads.filter((x) => x.eq.user_id)) assert.equal(r.eq.user_id, 'u1');
  assert.ok(!JSON.stringify(p).includes('SECRET'));
  const direct = benchmarkStudy(a.book.points, MARKET.SPY, '6M');
  assert.ok(
    Math.abs(p.study.portfolioReturn - direct.portfolioReturn) < 1e-3,
    'history of the current run only',
  );
  assert.ok(Math.abs(p.study.beta - direct.beta) < 0.01);
  assert.equal(new Set(calls).size, calls.length, 'each ticker is requested once');
  assert.ok(p.strategies.some((s) => s.candidates.length));
});

test('"these strategies" are the ones that were shown: same limits, same funds, same goals', () => {
  const a = REFERENCE();
  const one = ask(Q, a);
  /* What the route reads back is the stored JSON of the last answer. */
  const previous = asPrevious(JSON.parse(JSON.stringify(one)));
  const two = ask('Compare these strategies for my portfolio over past prices.', a, { previous });
  assert.equal(two.scenario.primary, 'strategy_history');
  assert.ok(two.carried && !two.changed);
  assert.deepEqual(
    two.strategies.map((s) => [s.id, s.rules, s.candidates.map((c) => c.ticker)]),
    one.strategies.map((s) => [s.id, s.rules, s.candidates.map((c) => c.ticker)]),
  );
  assert.deepEqual(
    two.comparison.rows.map((r) => r.id).slice(1),
    one.strategies.map((s) => s.id),
  );
  assert.deepEqual(two.objectives.goals, one.objectives.goals);
  assert.deepEqual([two.context.benchmark, two.context.period], ['SPY', '6M']);
  /* and the numbers are the ones on the cards */
  two.strategies.forEach((s, i) => assert.deepEqual(s.effect, one.strategies[i].effect));
  /* Holdings changed in between: said, with the same strategies. */
  const moved = REFERENCE();
  moved.book.positions[0].quantity *= 0.5;
  const three = ask('Compare these strategies for my portfolio over past prices.', moved, {
    previous,
  });
  assert.ok(three.changed);
  assert.match(text(three), /holdings have changed since/);
});

test('constraints carry into the next question; a figure asked for sets no goal', () => {
  const a = REFERENCE();
  const one = ask('How can I diversify my portfolio without giving up my technology exposure?', a);
  assert.deepEqual(
    one.objectives.keep.map((k) => k.value),
    [T_SECTOR],
  );
  const two = ask('And how could I lower the volatility of my portfolio?', a, {
    previous: asPrevious(JSON.parse(JSON.stringify(one))),
  });
  assert.deepEqual(two.objectives.goals, ['volatility']);
  assert.deepEqual(
    two.objectives.keep.map((k) => k.value),
    [T_SECTOR],
  );
  const held = new Set(a.book.positions.filter((p) => p.sector === T_SECTOR).map((p) => p.ticker));
  for (const s of two.strategies.filter((x) => x.id !== 'within_sector' && !x.rules.targets))
    assert.ok(!s.allocation.reduced.some((t) => held.has(t)), `${s.id} leaves the sector alone`);
  assert.deepEqual(ask('What dividend yield does my portfolio have?', a).objectives.goals, []);
});

test('server: no portfolio, two portfolios, no session and failed reads each say so', async () => {
  const none = await start({
    tables: { mock_portfolios: [], mock_trades: [] },
    question: DIV,
    page: null,
  });
  assert.equal(none.p.status, 'empty');
  assert.equal(none.run.answered, false, 'not charged');
  const plaid = [
    {
      user_id: 'u1',
      ticker_symbol: 'FNA',
      security_type: 'equity',
      quantity: 10,
      price_per_share: 100,
      total_value: 1000,
      synced_at: '2026-12-24',
    },
  ];
  const two = await start({ tables: { plaid_holdings: plaid }, question: DIV, page: null });
  assert.equal(two.p.status, 'clarify');
  assert.deepEqual(two.p.choices.map((c) => portfolioIntent(c.question, null).source).sort(), [
    'connected',
    'mock',
  ]);
  const out = await start({ access: { user: null, scope: {} } });
  assert.equal(out.p.status, 'signin');
  assert.equal(out.admin.reads.length, 0, 'nothing is read without a user');
  const fund = await start({ question: 'How could we diversify our fund?', page: null });
  assert.equal(fund.p.status, 'unavailable', 'no membership, no fund');
});

test('server: provider outage still gives a useful, honest partial answer', async () => {
  const c = serverCase();
  const run = await runPortfolioResearch({
    question: Q,
    intent: portfolioIntent(Q, PAGE),
    access: { user: { id: 'u1' }, scope: {} },
    admin: fakeAdmin(c.tables),
    runId: 'r',
    now: NOW,
    getCloses: async () => {
      throw new Error('down');
    },
    hasRiskPlan: async () => {
      throw new Error('down');
    },
  });
  const p = run.portfolio;
  assert.equal(p.status, 'ok');
  assert.equal(p.study, null);
  assert.equal(p.book.invested, null);
  assert.ok(p.concentration.holdings.length === 9 && p.strategies.length >= 2);
  assert.match(p.freshness.note, /last saved prices/);
  assert.ok(!p.metrics.some((m) => m.id === 'correlation'));
});

/* ── privacy, gates and wiring ──────────────────────────────────────────── */

test('privacy: a personal answer is private and never filed under an organization', async () => {
  const run = runFromPayload(ask(Q, REFERENCE()), { runId: 'r', startedAt: '', durationMs: 1 });
  assert.equal(run.private, true);
  assert.equal(run.orgId, null);
  const route = read('src/app/api/sonar/research/route.js');
  /* Shared memory: the run itself is refused, whatever the route passes beside it. */
  const { classifyRun, mayEnterShared } = await import('../src/lib/sonar/data-scope.js');
  assert.equal(classifyRun(run).scope, 'user_private');
  assert.ok(run.evidence.length > 0 && !run.evidence.some(mayEnterShared(run)));
  assert.match(
    route,
    /const filedUnder = portfolioAsk \? run\.orgId \|\| null : orgId;\s+const madeFrom = \{\s+orgId: filedUnder,\s+attachment: Boolean\(attachment\),\s+parentScope,/,
  );
  assert.match(route, /answered && held \? rememberRun\(admin, run, madeFrom\)/);
  assert.match(route, /orgId: filedUnder,\s+snapshot,/);
  assert.match(route, /readPreviousPortfolio\(\s*admin,\s*access\.user\.id,/);
  assert.match(
    read('src/lib/sonar/portfolio/previous.js'),
    /\.eq\('user_id', userId\)/,
    'the previous answer must belong to the caller',
  );
  const srv = read('src/lib/sonar/portfolio/run-core.js');
  for (const m of srv.matchAll(/from\('(mock_portfolios|mock_trades|plaid_holdings)'\)/g))
    assert.match(srv.slice(m.index, m.index + 260), /\.eq\('user_id', userId\)/, m[1]);
  assert.ok(!/body\.|pageContext/.test(srv), 'the loader never sees the request body');
});

test('plan: without Quant Lab access the basics stay and the rest is named, not faked', () => {
  const p = ask(Q, REFERENCE(), { risk: false });
  assert.equal(p.risk.status, 'plan');
  assert.ok(p.upgrade && p.metrics.some((m) => m.id === 'correlation') && p.strategies.length >= 2);
  assert.ok(!p.components.includes('matrix') && !p.components.includes('risk'));
  assert.ok(
    !p.actions.some((a) => ['corr', 'compare', 'risk'].includes(a.id)),
    'no action that cannot run',
  );
});

test('widget and workspace draw the same payload; nothing can place a trade', () => {
  const ui = read('src/components/sonar/portfolio/PortfolioAnswer.jsx');
  assert.ok(!/fetch\(|mock-trades|dangerouslySetInnerHTML/.test(ui));
  assert.match(
    read('src/components/sonar/companion/SonarCompanionRenderer.jsx'),
    /<PortfolioAnswer/,
  );
  assert.match(
    read('src/components/sonar/research/ResearchReport.jsx'),
    /state\?\.panels\?\.portfolio/,
  );
  assert.match(read('src/lib/sonar/saved.js'), /r\.portfolio \? \{ portfolio: r\.portfolio \}/);
});

/* ── the new analyses, on data with a known answer ─────────────────────── */

test('government spending: shared customers and dependence come from matched awards only', () => {
  const a = REFERENCE();
  a.contracts = {
    year: 2026,
    contracts: [
      {
        ticker: 'TKA',
        awarding_agency: 'Department of Defense',
        total_amount: 9e8,
        award_count: 4,
      },
      {
        ticker: 'TKB',
        awarding_agency: 'Department of Defense',
        total_amount: 2e7,
        award_count: 1,
      },
      {
        ticker: 'SOMEONE',
        awarding_agency: 'Department of Defense',
        total_amount: 9e9,
        award_count: 1,
      },
    ],
    revenue: { TKA: { value: 3e9 }, TKB: { value: 5e10 } },
  };
  const p = ask('How exposed is my portfolio to government spending?', a);
  assert.deepEqual(p.contracts.dependentNames, ['TKA']);
  assert.equal(p.contracts.rows[0].ofRevenue, 0.3);
  assert.deepEqual(p.contracts.common.tickers, ['TKA', 'TKB']);
  assert.ok(!JSON.stringify(p.contracts).includes('SOMEONE'));
});

test('shared exposures: five figures kept apart, one company counted once, and a plan without contracts', () => {
  const [A, B] = REFERENCE().book.positions.map((x) => x.ticker);
  const dod = (ticker, total_amount) => ({
    ticker,
    awarding_agency: 'Department of Defense',
    total_amount,
  });
  const say = (party, quote) => ({ kind: 'customer_concentration', party, quote });
  const x = sharedExposures({
    positions: [
      { ticker: 'AA', value: 600 },
      { ticker: 'BB', value: 300 },
      { ticker: 'SH', value: -50 },
      { ticker: 'FF', value: 50, fund: true },
    ],
    contracts: {
      year: 2026,
      contracts: [dod('AA', 50), dod('BB', 10)],
      revenue: {
        AA: { value: 100, periodEnd: '2026-06-30' },
        BB: { value: 100, periodEnd: '2026-06-30' },
      },
    },
    disclosures: { AA: [say('the U.S. government', 'Half of sales are to the government.')] },
    now: new Date('2026-12-29'),
  });
  const agency = x.rows.find((r) => r.family === 'agency');
  /* 600 + 300 of 1,000 gross; 0.6 x 50% + 0.3 x 10% as a scale, which is no share of sales and carries no what-if. */
  assert.deepEqual(
    [agency.held, agency.scale, agency.ofRevenue, agency.whatIf],
    [0.9, 0.33, null, null],
  );
  assert.equal(x.rows.find((r) => r.family === 'customer').ofRevenue, null, 'not a figure it gave');
  assert.equal(x.together.held, 0.9, 'AA is in two and counted once');
  assert.deepEqual([x.twice, x.shorts, x.funds], [['AA'], ['SH'], ['FF']]);
  assert.deepEqual([x.unread.tickers, x.unread.held], [['SH', 'FF'], 0.1]);
  const a = REFERENCE();
  a.disclosures = {
    [A]: [say('the U.S. government', 'q')],
    [B]: [say('the U.S. government', 'q')],
  };
  a.closed = ['gov-contracts'];
  const p = ask(SAMPLES.shared_exposure, a);
  assert.match(p.headline, /share one exposure/);
  assert.match(p.summary.join(' '), /not what you could lose/);
  assert.match(p.summary.join(' '), /not in your plan/);
});

test('Congress: only trades in the holdings, as counts', () => {
  const a = REFERENCE();
  a.congress = {
    since: '2025-12-26',
    trades: [
      { ticker: 'TKA', type: 'purchase', bioguide_id: 'X1', transaction_date: '2026-05-01' },
      { ticker: 'TKA', type: 'sale_partial', bioguide_id: 'X2', transaction_date: '2026-06-01' },
      { ticker: 'ZZZ', type: 'purchase', bioguide_id: 'X2', transaction_date: '2026-06-01' },
    ],
  };
  const p = ask('Has Congress been trading my holdings?', a);
  assert.match(p.headline, /1 purchases? and 1 sales? disclosed/);
  assert.equal(p.congress.rows.length, 1);
  assert.equal(
    portfolioIntent('What is in Pelosi’s portfolio?', PAGE),
    null,
    'someone else’s portfolio',
  );
});

test('insiders: purchases lead, one trade filed twice is one, and only what is held counts', () => {
  const a = REFERENCE();
  const t = (ticker, code, who, value) => ({ ticker, code, who, date: '2026-11-03', value });
  a.insiders = {
    since: '2026-09-30',
    trades: [
      t('TKA', 'P', '1', 5e5),
      t('TKA', 'P', '1', 5e5),
      t('TKA', 'P', '2', 1e5),
      t('TKB', 'S', '3', 9e6),
      t('ZZZ', 'P', '4', 1e9),
      t('TKA', 'A', '5', 1e9),
    ],
  };
  const p = ask('Have insiders at companies I own bought?', a);
  assert.match(p.headline, /bought shares in 1 of your holdings/);
  assert.deepEqual(
    p.insiders.rows.map((r) => [r.ticker, r.buyers, r.bought, r.sold]),
    [
      ['TKA', 2, 6e5, 0],
      ['TKB', 0, 0, 9e6],
    ],
  );
  assert.match(p.summary.join(' '), /a sale alone says little/);
  a.insiders = { closed: true };
  assert.match(ask('Have insiders at companies I own bought?', a).headline, /not in your plan/);
});

test('thesis: checked against what was written, and each option says if it breaks it', () => {
  const a = REFERENCE();
  a.thesis = {
    name: 'AI infrastructure',
    objective: 'Own the companies building AI capacity.',
    horizon: '3 to 5 years',
    risk: 'moderate',
    sectors: [T_SECTOR],
    excluded: [],
    cap: 0.2,
    rules: null,
  };
  const p = ask('Does my portfolio fit my thesis?', a);
  const by = Object.fromEntries(p.thesis.checks.map((c) => [c.id, c.pass]));
  assert.deepEqual(by, { focus: true, cap: false, risk: false });
  assert.match(text(p), /not recorded, so it cannot be checked/);
  const d = ask(DIV, a);
  assert.ok(
    d.thesis.proposals.length && d.thesis.proposals.every((x) => typeof x.fits === 'boolean'),
  );
});

test('optimization is judged on days it was not fitted to, inside its limits', () => {
  const p = ask('Optimize my portfolio', REFERENCE());
  const o = p.optimum;
  assert.equal(o.rows.length, 4);
  for (const r of o.rows) {
    assert.ok(Math.abs(r.weights.reduce((s, w) => s + w.weight, 0) - 1) < 1e-3, r.id);
    assert.ok(
      r.weights.every((w) => w.weight >= -1e-6 && w.weight <= o.limits.position + 1e-3),
      r.id,
    );
  }
  assert.ok(o.split > o.from && o.split < o.to);
  assert.match(text(p), /not the right answer|not a target/);
});

test('fund kinds: a leveraged, single-stock or sector fund is never called broad', async () => {
  const { fundKind } = await lib('universe');
  const k = (ticker, name = '', type = 'etf') => fundKind({ ticker, name, type })?.kind;
  assert.deepEqual(
    [
      k('TQQQ'),
      k('NVDL'),
      k('XLK'),
      k('ARKK'),
      k('AGG'),
      k('SGOV'),
      k('GLD'),
      k('SPY'),
      k('ABCD', 'Something ETF'),
    ],
    ['leveraged', 'single', 'sector', 'thematic', 'bond', 'cash', 'commodity', 'broad', 'unknown'],
  );
  assert.equal(fundKind({ ticker: 'AAPL', name: 'Apple Inc.', type: 'stock' }), null);
});

test('dividend rows: two providers, one shape; unread is not the same as none', async () => {
  const { fromFmp, fromAlpaca } = await import('../src/lib/prices/dividends.js');
  const a = fromFmp(
    [{ symbol: 'X', date: '2026-05-01', adjDividend: 0.25, dividend: 0.5, frequency: 'Quarterly' }],
    '2025-01-01',
  );
  const b = fromAlpaca(
    {
      corporate_actions: {
        cash_dividends: [{ symbol: 'X', ex_date: '2026-05-01', rate: 0.25, special: false }],
      },
    },
    'X',
    '2025-01-01',
  );
  assert.deepEqual(
    [a[0].exDate, a[0].amount, a[0].special],
    [b[0].exDate, b[0].amount, b[0].special],
  );
  assert.deepEqual(
    [fromFmp([], '2025-01-01'), fromFmp({ error: 'x' }, '2025-01-01'), fromAlpaca(null, 'X', '')],
    [[], null, null],
  );
});
