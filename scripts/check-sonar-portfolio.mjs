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

const lib = (f) => import(`../src/lib/sonar/portfolio/${f}.js`);
const { portfolioIntent, readParams } = await lib('intent');
const { cleanPageContext, cleanPortfolioContext, contextChange } = await lib('context');
const { buildPortfolioAnswer, valueHoldings } = await lib('answer');
const { rebalance, shock, modelledVolatility } = await lib('rebalance');
const { attribution, benchmarkStudy, replayAllocations } = await lib('analytics');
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
const ask = (question, acc, { page = PAGE, risk = true, previousFocus = null } = {}) => {
  const src = acc.book.source;
  const intent = portfolioIntent(question, {
    ...page,
    portfolio: { ...page.portfolio, source: src },
  });
  assert.ok(intent, `not read as a portfolio question: ${question}`);
  return buildPortfolioAnswer({
    question,
    intent,
    book: { ...acc.book },
    closes: acc.closes,
    access: { risk },
    fundHoldings: acc.fundHoldings || {},
    previousFocus,
    readAt: '2026-12-26T12:00:00Z',
  });
};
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
  assert.match(text(p), /different goals/);
  assert.match(text(p), /names, not independent risks/);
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
  assert.ok(
    strat.tech_heavy.includes('sector_balanced') && strat.tech_heavy.includes('lower_beta'),
  );
});

test('judgement: funds are not single-company risk, premises are checked, limits fit', () => {
  for (const k of ['diversified_etf', 'international']) {
    const p = ask(DIV, PORTFOLIOS[k]());
    assert.match(p.headline, /broad funds/, k);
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
  assert.match(m.headline, /not calculated/);
  assert.match(text(ask(DIV, PORTFOLIOS.cash_heavy())), /Cash is 75\.0%/);
  for (const s of ask(DIV, PORTFOLIOS.dividend()).strategies)
    assert.equal(s.rules.maxPosition ?? null, null, 'no limit below even weights');
  assert.match(text(ask(DIV, REFERENCE())), /TKA is 28\.5%/);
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
  const f = p.overlap.rows.find((r) => r.kind === 'fund');
  assert.ok(Math.abs(f.share - 0.07) < 1e-9, 'min(4,7) + min(3,5)');
  const tka = p.overlap.lookThrough.find((x) => x.ticker === 'TKA');
  assert.ok(Math.abs(tka.weight - (0.2 + 0.4 * 0.06)) < 1e-6);
  const none = ask('Do my ETFs overlap in my portfolio?', PORTFOLIOS.diversified_etf());
  assert.match(text(none), /No public holdings are stored/);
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
  sector_concentration: 'Which sectors are my holdings in?',
  diversification: DIV,
  construction: 'How should I improve my portfolio?',
  benchmark: 'How closely does my portfolio track the S&P 500?',
  overview: 'Tell me about my portfolio',
};
test('every scenario is reached, answers, and says what it cannot calculate', () => {
  for (const s of PORTFOLIO_SCENARIOS) {
    const p = ask(SAMPLES[s.id], REFERENCE());
    assert.equal(p.scenario.primary, s.id, SAMPLES[s.id]);
    assert.ok(p.headline && p.summary.length, s.id);
    if (s.support !== 'full') assert.ok(p.limitations.includes(s.missing), s.id);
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
  assert.match(text(p), /hypothetical/i);
  assert.match(text(p), /hindsight/);
  assert.equal(
    replayAllocations({
      sets: [{ id: 'x', label: 'x', weights: { NOPE: 1 } }],
      series: {},
      benchmark: MARKET.SPY,
    }).status,
    'none',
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

/* ── the learning benchmark, scored against the engine ─────────────────── */

const BENCH = JSON.parse(read('sonar-learning/benchmarks/portfolio-intelligence.json'));
for (const c of BENCH.cases)
  test(`benchmark ${c.split}: ${c.id}`, () => {
    const e = c.expect;
    if (e.notPortfolio) return assert.equal(portfolioIntent(c.question, null), null);
    const p = ask(c.question, c.fixture === 'reference' ? REFERENCE() : PORTFOLIOS[c.fixture]());
    const t = `${p.headline} ${text(p)}`;
    assert.equal(p.scenario.primary, e.scenario);
    for (const w of e.says || []) assert.ok(t.includes(w), `says ${w}: ${t}`);
    for (const w of e.saysNot || []) assert.ok(!t.includes(w), `must not say ${w}: ${t}`);
    const ids = p.strategies.map((x) => x.id);
    for (const id of e.strategiesInclude || []) assert.ok(ids.includes(id), `${id} in ${ids}`);
    for (const id of e.strategiesExclude || []) assert.ok(!ids.includes(id), id);
    if (e.minStrategies) assert.ok(ids.length >= e.minStrategies && ids.length <= e.maxStrategies);
    if (e.noCorrelation)
      assert.ok(!p.metrics.some((m) => m.id === 'correlation' || m.id === 'beta'));
  });

/* ── the server loader, against a fake database ─────────────────────────── */

/* Refuses any read of a private table that is not filtered to one owner, and records them. */
function fakeAdmin(tables) {
  const reads = [];
  const PRIVATE = {
    mock_portfolios: 'user_id',
    mock_trades: 'user_id',
    plaid_holdings: 'user_id',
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

test('comparing "these strategies" keeps the ones that were shown', () => {
  const a = REFERENCE();
  const shown = ask(Q, a).strategies.map((s) => s.id);
  const q = 'Compare the diversification strategies for my portfolio historically.';
  const p = buildPortfolioAnswer({
    question: q,
    intent: portfolioIntent(q, PAGE),
    book: a.book,
    closes: a.closes,
    access: { risk: true },
    previousStrategies: shown,
    readAt: '2026-12-26T12:00:00Z',
  });
  assert.deepEqual(
    p.strategies.map((s) => s.id),
    shown,
  );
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

test('privacy: a personal answer is private and never filed under an organization', () => {
  const run = runFromPayload(ask(Q, REFERENCE()), { runId: 'r', startedAt: '', durationMs: 1 });
  assert.equal(run.private, true);
  assert.equal(run.orgId, null);
  const route = read('src/app/api/sonar/research/route.js');
  assert.match(route, /answered && !run\.private \? rememberRun/);
  assert.match(route, /orgId: portfolioAsk \? run\.orgId : orgId/);
  assert.match(
    route,
    /\.eq\('user_id', access\.user\.id\)/,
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
  assert.match(read('src/lib/sonar/saved.js'), /panels: r\.portfolio/);
});
