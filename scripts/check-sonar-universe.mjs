/**
 * Groups of companies: who is in one, comparisons, industry figures, divergences, shared dependencies, materiality,
 * what to look into next, planned studies, economic vintages and outcome records (Phase VII-B, Dec 29 2026).
 * Expected figures are worked out by hand. SQL 19 runs exactly as written on a throwaway local Postgres. No
 * network and no model.
 *   npm run test:sonar-universe
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';

const at = (f) => import(`../src/lib/${f}.js`);
const { checkUniverse, universeOf } = await at('sonar/universe/contract');
const { groupIn, universeAsk } = await at('sonar/universe/ask');
const M = await at('sonar/universe/measures');
const { amongPeers, materiality } = await at('sonar/universe/materiality');
const { divergences } = await at('sonar/universe/divergence');
const { partyKey, sharedDependencies, taggedStatements } = await at('sonar/universe/dependencies');
const { checkFinding, discover } = await at('sonar/universe/discovery');
const S = await at('sonar/universe/studies');
const { federalYear, readUniverse, readUniverseFacts } = await at('sonar/universe/read');
const { checkStudy } = await at('sonar/scenario/figures');
const { CAPABILITY_OF, withUniverse } = await at('sonar/scenario/ask');
const { forwardItems, forwardLines, runForward } = await at('sonar/scenario/run');
const { RESEARCH_CAPABILITY } = await at('sonar/capabilities/research-capabilities');
const { FIGURES } = await at('sonar/finance/figure-contract');
const { panelComponents } = await at('sonar/presentation/panel-components');
const { gateFor, limitPanels } = await at('sonar/presentation/stored-access');
const { SOURCE_DATASET } = await at('sonar/engine/planner');
const { planStudy, runStudy } = await at('sonar/signals/execution');
const { knownOn, releaseDatesKnown, revisions } = await at('macro/vintages');
const { researchRecord, learningUse } = await at('sonar/learning/outcome-record');
const { customerLinks, matchOn, openDeals } = await at('sonar/entities/timeline');
const { versionsOf } = await at('sec/fact-versions');
const { factsOf } = await at('filings/ixbrl-facts');

const NOW = new Date('2026-12-29T00:00:00Z');
const near = (a, b, tol = 1e-9) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const year = (ticker, end, f) =>
  Object.entries(f).map(([concept, value]) => ({
    ticker,
    concept,
    period_end: end,
    value: value * 1e6,
  }));
/* revenue, operating income, gross profit, net income, cash from operations, capital spending; in millions */
const two = (t, now, before, end = '2025-12-31', was = '2024-12-31') => {
  const f = (v) => ({
    revenue: v[0],
    operating_income: v[1],
    gross_profit: v[2],
    net_income: v[3],
    operating_cash_flow: v[4],
    capex: v[5],
  });
  return [...year(t, end, f(now)), ...year(t, was, f(before))];
};
const ROWS = [
  /* Sales +20%, margin 20% to 15%, all of it in the gross margin (50% to 45%). */
  ...two('AAA', [1200, 180, 540, 150, 200, 60], [1000, 200, 500, 140, 190, 50]),
  /* Net income +10%, cash from operations -20%. */
  ...two('BBB', [500, 100, 250, 88, 80, 20], [500, 95, 250, 80, 100, 20]),
  ...two('CCC', [200, 20, 80, 10, 30, 30], [100, 10, 40, 5, 25, 10]),
  ...two('DDD', [100, -10, 30, -12, 5, 5], [100, 5, 35, 2, 8, 5]),
  ...two('EEE', [300, 60, 150, 40, 60, 15], [300, 60, 150, 40, 60, 15]),
];
const members = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'].map((ticker) => ({ ticker }));
const U = universeOf({
  kind: 'industry',
  label: 'Widgets',
  members,
  criteria: 'Files with the SEC under industry code 0000',
  source: 'SEC company register',
  observedOn: '2026-12-29',
});
const dod = (now, before, other = 0) => ({
  year: 2026,
  now: (now + other) * 1e6,
  before: before * 1e6,
  agencies: [
    { agency: 'Department of Defense', amount: now * 1e6 },
    ...(other ? [{ agency: 'NASA', amount: other * 1e6 }] : []),
  ],
});
const X = {
  now: NOW,
  contracts: { AAA: dod(600, 300), BBB: dod(100, 100), EEE: dod(6, 5) },
  positions: {
    AAA: {
      now: 80,
      before: 100,
      managers: 1607,
      from: '2026-06-30',
      to: '2026-09-30',
      split: false,
    },
    BBB: {
      now: 300,
      before: 100,
      managers: 1607,
      from: '2026-06-30',
      to: '2026-09-30',
      split: true,
    },
  },
  disclosures: {
    AAA: [
      {
        kind: 'customer_concentration',
        party: 'the U.S. government',
        quote: 'Half of sales.',
        filedAt: '2026-02-01',
      },
      {
        kind: 'export_risk',
        party: 'China',
        quote: 'Rules limit our sales.',
        filedAt: '2026-02-01',
      },
    ],
    CCC: [
      {
        kind: 'export_risk',
        party: 'China',
        quote: 'Rules limit our sales.',
        filedAt: '2026-02-01',
      },
    ],
    BBB: [
      { kind: 'customer_concentration', party: 'distributors', quote: 'x', filedAt: '2026-02-01' },
    ],
    EEE: [
      { kind: 'customer_concentration', party: 'distributors', quote: 'x', filedAt: '2026-02-01' },
    ],
  },
};
const RECORDS = M.companyRecords(ROWS, U.members, X);
const READ = {
  universeContracts: { asked: true, why: null },
  universePositions: { asked: true, why: null, limit: '1,607 managers reported in both quarters.' },
};
const GROUP = {
  universe: U,
  records: RECORDS,
  read: READ,
  measures: [],
  rank: null,
  lowest: false,
  focus: null,
};

test('a universe says its rule, its source and what was cut, and never claims the past', () => {
  assert.deepEqual(checkUniverse(U), []);
  const many = universeOf({
    ...U,
    members: Array.from({ length: 300 }, (_, i) => ({ ticker: `T${i}` })),
    basis: 'the largest by revenue',
  });
  assert.deepEqual([many.members.length, many.eligible, many.cut], [120, 300, 180]);
  assert.match(many.limits[0], /120 of 300 companies were read, the largest by revenue/);
  assert.deepEqual(checkUniverse(many), []);
  assert.ok(checkUniverse({ ...many, limits: [] }).includes('a cut is not said'));
  assert.ok(checkUniverse({ ...U, historical: true }).length);
  /* Two share classes are one company. */
  const one = universeOf({
    ...U,
    members: [
      { ticker: 'X', cik: '0001' },
      { ticker: 'XB', cik: '1' },
    ],
  });
  assert.equal(one.eligible, 1);
  assert.match(one.limits.join(' '), /1 second share class is counted once/);
});

test('questions: which group, what is asked, and what belongs to another answer', () => {
  const ask = (q, companies = [], x) => universeAsk(q, { companies, ...x });
  const co = (...t) => t.map((ticker) => ({ ticker, name: ticker }));
  assert.deepEqual(groupIn('How do semiconductor companies compare?'), {
    kind: 'industry',
    id: 'semiconductors',
  });
  assert.deepEqual(groupIn('energy stocks and cash'), { kind: 'sector', id: 'Energy' });
  assert.equal(groupIn('Which federal contractors grew?').kind, 'contractors');
  assert.equal(
    groupIn('Are our council’s holdings alike?'.replace('’', "'")).kind,
    'council_positions',
  );
  assert.equal(groupIn('Is the software update late?'), null, 'a word is not a group');
  const is = (q, asks, c) => assert.deepEqual(ask(q, c)?.asks, asks, q);
  is('How do chip makers compare on margins?', ['universe_statistics']);
  is('Compare these on margins', ['universe_comparison'], co('A', 'B'));
  is('Do these share the same customers?', ['shared_dependencies'], co('A', 'B', 'C'));
  is('What should I look into next in software companies?', ['research_discovery']);
  is('Did sales grow while margins fell?', ['financial_divergence'], co('A'));
  is('Do chip makers that spend more on capex grow revenue faster?', ['universe_relationship']);
  for (const [q, c] of [
    ['What is its revenue?', co('A')],
    ['Why did the shares fall last week?', co('A')],
    ['Why are chip stocks falling today?', []],
    ['How is inflation affecting restaurants?', []],
    ['Which bank stocks is Congress buying?', []],
    ['Explain what gross margin means', []],
  ])
    assert.equal(ask(q, c), null, q);
  /* One set of assumptions for each company already answers a comparison. */
  assert.equal(ask('Compare these on margins', co('A', 'B'), { compares: true }), null);
  assert.equal(ask('Which chip makers have the fastest revenue growth?').rank, 'revenue_growth');
  assert.ok(ask('Which chip makers have the lowest margins?').lowest);
});

test('measures: one fiscal year beside the one before, and a missing figure is never zero', () => {
  const r = Object.fromEntries(RECORDS.map((x) => [x.ticker, x]));
  const v = (id, t) => M.MEASURE[id].get(r[t]);
  near(v('revenue_growth', 'AAA'), 0.2);
  near(v('margin_change', 'AAA'), -0.05);
  near(v('fcf_margin', 'AAA'), 140 / 1200);
  near(v('federal_share', 'AAA'), 0.5);
  near(v('share_change', 'AAA'), -0.2);
  assert.equal(v('share_change', 'BBB'), null, 'a split is not buying');
  assert.equal(v('federal_share', 'CCC'), null, 'no record is not zero');
  assert.equal(r.FFF.why, 'no yearly results on file');
  const old = M.companyRecords(
    two('OLD', [1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1], '2024-12-31', '2023-12-31'),
    [{ ticker: 'OLD' }],
    { now: NOW },
  )[0];
  assert.equal(old.now, null);
  assert.match(old.why, /2024-12-31/);
});

test('a group is described twice, and never by averaging ratios', () => {
  const g = M.groupStatistic('operating_margin', RECORDS, { eligible: U.eligible });
  /* 15%, 20%, 10%, -10%, 20%: the middle is 15%. Together 350 over 2,300. The plain average would be 11%. */
  near(g.middle, 0.15);
  near(g.together, 350 / 2300);
  assert.deepEqual([g.companies, g.eligible, g.missing], [5, 6, ['FFF']]);
  near(M.groupStatistic('revenue_growth', RECORDS).together, 2300 / 2000 - 1);
  const [s] = S.statisticsStudies(GROUP);
  assert.deepEqual(checkStudy(s), []);
  assert.match(s.says, /15\.0%|\+?0\.0%|5 of 6 companies/);
  const thin = S.statisticsStudies({ ...GROUP, universe: { ...U, eligible: 40, cut: 34 } })[0];
  assert.equal(thin.status, 'partial');
  assert.match(thin.limits[0], /under half of the group/);
  assert.match(thin.says, /the 5 companies read/);
  assert.equal(S.statisticsStudies({ ...GROUP, records: RECORDS.slice(0, 3) })[0].status, 'none');
});

test('an order needs one stated figure, and small bases are left out of growth and counted', () => {
  const g = {
    ...GROUP,
    records: RECORDS.map((r) =>
      r.ticker === 'CCC' ? { ...r, prior: { ...r.prior, revenue: 4e7 } } : r,
    ),
  };
  const [order, whole] = S.statisticsStudies({
    ...g,
    measures: ['revenue_growth'],
    rank: 'revenue_growth',
  });
  assert.equal(order.id, 'universe_order');
  assert.equal(order.table.rows[0].id, 'AAA', 'CCC grew 400% from a small base');
  assert.match(order.limits.join(' '), /1 companies with under \$50 million/);
  assert.match(order.limits[0], /not a list of better investments/);
  assert.equal(whole.id, 'universe_statistics');
  assert.equal(
    S.statisticsStudies({ ...GROUP, measures: ['revenue_growth'] }).length,
    1,
    'no order unless asked',
  );
});

test('divergence: what moved is measured, and why it did stays open unless a figure narrows it', () => {
  const d = divergences(RECORDS);
  const pair = (p, t) => d.found.find((f) => f.pair === p && f.ticker === t);
  assert.match(
    pair('sales_and_margin', 'AAA').narrows,
    /At least half of the fall is in the gross margin \(-5\.0 points\)/,
  );
  assert.equal(pair('profit_and_cash', 'BBB').narrows, null);
  assert.ok(pair('contracts_and_sales', 'AAA') === undefined, 'its sales grew');
  assert.ok(pair('owners_and_sales', 'AAA'));
  assert.ok(!d.found.some((f) => f.ticker === 'EEE'), 'nothing moved there');
  assert.ok(d.found.every((f) => f.settled === false && f.others.length));
  const s = S.divergenceStudy({ ...GROUP, question: 'sales and margins' });
  assert.deepEqual(checkStudy(s), []);
  assert.ok(
    s.records.every((r) => /margin/.test(r.label)),
    'the pair in the question only',
  );
  const flat = S.divergenceStudy({ ...GROUP, focus: 'EEE' });
  assert.match(flat.says, /None found/);
  assert.match(flat.records[0].text, /The line is/);
});

test('dependencies: a record for each company, unnamed customers share nothing, and overlap is said', () => {
  const s = sharedDependencies(RECORDS);
  const by = Object.fromEntries(s.rows.map((f) => [f.id, f]));
  assert.deepEqual(
    by['agency:Department of Defense'].companies.map((c) => c.ticker),
    ['AAA', 'BBB'],
  );
  assert.ok(
    !s.rows.some((f) => /distributor/i.test(f.label)),
    'two "distributors" are not one customer',
  );
  assert.deepEqual(
    by['rule:export_china'].companies.map((c) => c.ticker),
    ['AAA', 'CCC'],
  );
  assert.deepEqual([s.once.sort(), s.overlap], [['AAA', 'BBB', 'CCC'], ['AAA']]);
  const none = S.dependencyStudy({
    ...GROUP,
    records: RECORDS.map((r) => ({
      ...r,
      contracts: null,
      disclosures: [{ kind: 'x', quote: '' }],
    })),
  });
  assert.match(none.why, /Being in one industry is not one/);
  assert.equal(partyKey('The Acme Corp.'), partyKey('Acme Corporation'));
  assert.deepEqual(checkStudy(S.dependencyStudy(GROUP)), []);
});

test('materiality: always a share of something, with no line where none exists', () => {
  const m = materiality('customer', { amount: 60, against: 500, period: '2026' });
  assert.deepEqual([m.value, m.crosses], [0.12, true]);
  assert.match(m.why || materiality('revenue').missing, /amount/);
  assert.equal(materiality('operating_income', { amount: 5, against: 10 }).crosses, null);
  /* The line for one customer is not a line for anything else. */
  for (const b of ['revenue', 'procurement'])
    assert.equal(materiality(b, { amount: 60, against: 500 }).crosses, null);
  assert.equal(materiality('debt', { amount: 5 }).missing, 'total debt');
  assert.equal(
    materiality('cash_flow', { amount: 5, against: -3 }).missing,
    'cash from operations',
  );
  assert.equal(materiality('company_statement').missing, 'a quote from the filing');
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 100];
  assert.deepEqual([amongPeers(100, v).far, amongPeers(9, v).far], [true, false]);
  assert.equal(amongPeers(1, v.slice(0, 5)).status, 'none');
});

test('discovery: each finding is whole, has a question to ask next, and no score', () => {
  const d = discover(RECORDS);
  assert.ok(d.findings.length >= 3);
  for (const f of d.findings) {
    assert.deepEqual(checkFinding(f), []);
    assert.ok(f.against.length && f.next.endsWith('?') && f.panels.length);
    assert.ok(!('score' in f));
  }
  assert.ok(
    d.findings.some((f) => f.kind === 'procurement' && f.entities[0] === 'AAA'),
    'commitments up by 25% of revenue',
  );
  assert.ok(
    !discover(
      RECORDS.map((r) => ({
        ...r,
        contracts: r.contracts && { ...r.contracts, before: r.contracts.now * 0.99 },
      })),
    ).findings.some((f) => f.kind === 'procurement'),
    'an ordinary change is not one',
  );
  assert.ok(discover(RECORDS, { focus: 'BBB' }).findings.every((f) => f.entities.includes('BBB')));
  const quiet = S.discoveryStudy({ ...GROUP, records: RECORDS.filter((r) => r.ticker === 'EEE') });
  assert.match(quiet.why, /not a sign that nothing is there/);
});

test('every group study passes the study rules, reaches the page, the writer and the plan limits', () => {
  const asks = [
    'universe_comparison',
    'universe_statistics',
    'universe_relationship',
    'financial_divergence',
    'shared_dependencies',
    'research_discovery',
  ];
  for (const a of asks) {
    assert.ok(RESEARCH_CAPABILITY[CAPABILITY_OF[a]]?.forward, a);
    assert.ok(FIGURES[a], a);
  }
  const f = runForward(
    withUniverse(null, {
      asks: ['research_discovery', 'shared_dependencies', 'universe_comparison'],
    }),
    {
      panels: {},
      group: GROUP,
      ticker: null,
      question: 'What stands out?',
      now: NOW,
    },
  );
  assert.deepEqual(
    f.studies.map((s) => s.id),
    ['research_discovery', 'shared_dependencies', 'universe_comparison', 'universe_coverage'],
  );
  assert.deepEqual(f.problems, []);
  assert.deepEqual(f.group, { kind: 'industry', read: 5, eligible: 6, unread: [] });
  assert.ok(forwardItems(f).length === 4);
  const lines = forwardLines(f).join(' ');
  assert.match(lines, /never speak for a whole industry/);
  assert.match(lines, /Do not score them/);
  const drawn = panelComponents({ forward: f }, [], { ticker: null });
  const all = JSON.stringify(drawn);
  assert.match(all, /Which companies this is about/);
  assert.ok(!all.includes('—'));
  /* A plan without federal contracts loses every study that rests on them, and keeps the rest. */
  const plan = Object.values(SOURCE_DATASET).filter((d) => d !== 'gov-contracts');
  const kept =
    limitPanels(
      { forward: f },
      gateFor(plan, { sourceDataset: SOURCE_DATASET }),
    ).forward?.studies.map((s) => s.id) || [];
  assert.ok(!kept.includes('shared_dependencies') && !kept.includes('research_discovery'));
  assert.ok(kept.includes('universe_comparison'));
  /* Nothing read is a reason. */
  const no = runForward(withUniverse(null, { asks: ['universe_statistics'] }), {
    panels: {},
    group: { why: 'Sign in to use your watchlists' },
    question: '',
    now: NOW,
  });
  assert.equal(no.studies[0].why, 'Sign in to use your watchlists.');
});

test('a private list is read for its owner only, never cached for others, and leaves no name in the record', async () => {
  const calls = [];
  const admin = {
    from(table) {
      const q = { table, filters: [] };
      calls.push(q);
      const p = new Proxy(
        {},
        {
          get: (_, k) =>
            k === 'then'
              ? (ok) =>
                  ok({
                    data: table === 'user_watchlist_items' ? [{ ticker: 'aaa' }] : [],
                    error: null,
                  })
              : (...a) => {
                  q.filters.push([k, ...a]);
                  return p;
                },
        },
      );
      return p;
    },
    rpc: async () => ({ data: [], error: null }),
  };
  assert.match((await readUniverse(admin, { kind: 'watchlist' }, { scope: {} })).why, /Sign in/);
  assert.match(
    (await readUniverse(admin, { kind: 'council_positions' }, { scope: { userId: 'u' } })).why,
    /not in an active council/,
  );
  assert.equal(calls.length, 0, 'nothing is read without an owner');
  const { universe } = await readUniverse(
    admin,
    { kind: 'watchlist' },
    { scope: { userId: 'u1' }, now: NOW },
  );
  assert.ok(calls[0].filters.some((f) => f[0] === 'eq' && f[1] === 'user_id' && f[2] === 'u1'));
  assert.equal(universe.scope, 'user_private');
  const facts = await readUniverseFacts({
    admin,
    universe,
    asks: ['research_discovery'],
    question: '',
    now: NOW,
    may: (s) => s !== 'contracts_history',
  });
  assert.match(facts.read.universeContracts.why, /plan does not include/);
  assert.ok(!calls.some((c) => ['sonar_cache', 'company_contract_history'].includes(c.table)));
  const f = runForward(withUniverse(null, { asks: ['universe_comparison'] }), {
    panels: {},
    group: { ...GROUP, universe: { ...U, scope: 'user_private', kind: 'watchlist' } },
    question: '',
    now: NOW,
  });
  assert.deepEqual([f.group.kind, f.group.read, f.group.eligible], ['private_list', null, null]);
  assert.equal(federalYear(NOW), 2026);
  assert.equal(federalYear(new Date('2026-09-30T00:00:00Z')), 2025);
});

test('a study runs by a plan fixed first, reports every test, and is held back where the past is not known', () => {
  const base = {
    id: 's',
    method: 'rank',
    hypothesis: 'h',
    universe: { label: 'u', criteria: 'c', historical: false },
    known: 'filing date',
    benchmark: 'none',
    sample: 'all',
    coverage: 10,
    tests: [
      { id: 'a', x: 'x', y: 'y' },
      { id: 'b', x: 'x', y: 'z' },
    ],
  };
  assert.throws(() => planStudy({ ...base, benchmark: '' }), /benchmark/);
  assert.throws(() => runStudy({ ...base }, { rows: [] }), /planStudy/);
  const plan = planStudy(base);
  assert.throws(() => {
    'use strict';
    plan.tests.push({});
  });
  const rows = Array.from({ length: 20 }, (_, i) => ({ x: i, y: i, z: (i * 7) % 20 }));
  const r = runStudy(plan, { rows });
  assert.deepEqual(
    r.results.map((t) => [t.id, t.stands]),
    [
      ['a', true],
      ['b', false],
    ],
    'the one that found nothing is there too',
  );
  assert.equal(r.results[0].tried, 2);
  assert.equal(r.class, 'exploratory');
  assert.equal(runStudy(planStudy({ ...base, predictive: true }), { rows }).status, 'held');
  assert.match(
    runStudy(planStudy({ ...base, needs: [{ dataset: 'fundamentals', asKnown: true }] }), { rows })
      .note,
    /cannot be rebuilt/,
  );
  assert.equal(runStudy(planStudy({ ...base, coverage: 50 }), { rows }).results[0].enough, false);
  const s = S.relationshipStudy({ ...GROUP, measures: ['revenue_growth', 'capex_share'] });
  assert.match(s.why, /10 are needed/);
  const big = Array.from({ length: 12 }, (_, i) => ({
    ...RECORDS[0],
    ticker: `T${i}`,
    now: {
      ...RECORDS[0].now,
      revenue: 1.2e9 + i * 1e8,
      capex: (1.2e9 + i * 1e8) * (0.01 + i / 100),
    },
  }));
  const t = S.relationshipStudy({
    ...GROUP,
    records: big,
    measures: ['revenue_growth', 'capex_share'],
  });
  assert.deepEqual(checkStudy(t), []);
  assert.match(t.says, /tend to be high together \(rank correlation 1\.00\)/);
  assert.match(t.limits[0], /predicts nothing/);
});

test('economic figures as known on a day, and no release date where the archive does not have one', () => {
  const v = (date, value, from) => ({ date, value, from, to: '9999-12-31' });
  const rows = [
    v('2026-01-01', 1, '2026-02-10'),
    v('2026-01-01', 1.5, '2026-03-10'),
    v('2025-12-01', 9, '2026-01-15'),
  ];
  assert.deepEqual(
    knownOn(rows, '2026-02-20').map((r) => r.value),
    [9, 1],
  );
  assert.deepEqual(
    knownOn(rows, '2026-12-01').map((r) => r.value),
    [9, 1.5],
  );
  assert.equal(knownOn(rows, '2026-01-01').length, 0);
  const jan = revisions(rows)[1];
  assert.deepEqual(
    [jan.published, jan.lagDays, jan.change, jan.versions],
    ['2026-02-10', 40, 0.5, 2],
  );
  assert.deepEqual(
    releaseDatesKnown(rows).map((r) => r.date),
    ['2026-01-01'],
  );
});

test('a later value is not called a restatement, a split and a rounding are told apart', () => {
  const f = (val, filed, form = '10-K', fy = 2024) => ({
    start: '2024-01-01',
    end: '2024-12-31',
    val,
    filed,
    form,
    accn: filed,
    fy,
    fp: 'FY',
  });
  const facts = (unit, tag, list) => ({
    facts: { 'us-gaap': { [tag]: { units: { [unit]: list } } } },
  });
  const v = versionsOf(
    facts('USD', 'Revenues', [
      f(1234567890, '2025-02-01'),
      f(1235000000, '2026-02-01', '10-K', 2025),
      f(1100000000, '2026-05-01', '10-K', 2025),
    ]),
    { metrics: ['revenue'] },
  );
  assert.deepEqual(
    v.map((r) => [r.change, r.value]),
    [
      ['original', 1234567890],
      ['revised', 1100000000],
    ],
  );
  assert.deepEqual(
    [v[0].fiscal_year, v[1].fiscal_year],
    [2024, null],
    'a later report gives its own year',
  );
});

test('tagged customers and markets: a share of revenue only, and "Customer A" stays unnamed', () => {
  const ctx = (id, dims) =>
    `<xbrli:context id="${id}"><xbrli:entity><xbrli:segment>${Object.entries(dims)
      .map(([k, v]) => `<xbrldi:explicitMember dimension="${k}">${v}</xbrldi:explicitMember>`)
      .join(
        '',
      )}</xbrli:segment></xbrli:entity><xbrli:period><xbrli:startDate>2025-01-01</xbrli:startDate><xbrli:endDate>2025-12-31</xbrli:endDate></xbrli:period></xbrli:context>`;
  const of = (m, what) => ({
    'srt:MajorCustomersAxis': m,
    'us-gaap:ConcentrationRiskByTypeAxis': 'us-gaap:CustomerConcentrationRiskMember',
    'us-gaap:ConcentrationRiskByBenchmarkAxis': what,
  });
  const n = (name, c, v, unit = 'usd') =>
    `<ix:nonFraction name="${name}" contextRef="${c}" unitRef="${unit}"${unit === 'pure' ? ' scale="-2"' : ''}>${v}</ix:nonFraction>`;
  const html = [
    ctx('t', {}),
    ctx('a', of('x:AcmeIncMember', 'us-gaap:SalesRevenueNetMember')),
    ctx('b', of('x:CustomerAMember', 'us-gaap:SalesRevenueNetMember')),
    ctx('r', of('x:AcmeIncMember', 'us-gaap:AccountsReceivableMember')),
    ctx('cn', { 'srt:StatementGeographicalAxis': 'country:CN' }),
    ctx('us', { 'srt:StatementGeographicalAxis': 'country:US' }),
    '<xbrli:unit id="usd"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit><xbrli:unit id="pure"><xbrli:measure>xbrli:pure</xbrli:measure></xbrli:unit>',
    n('us-gaap:Revenues', 't', '1000'),
    n('us-gaap:Revenues', 'cn', '250'),
    n('us-gaap:Revenues', 'us', '750'),
    n('us-gaap:ConcentrationRiskPercentage', 'a', '19', 'pure'),
    n('us-gaap:ConcentrationRiskPercentage', 'b', '12', 'pure'),
    n('us-gaap:ConcentrationRiskPercentage', 'r', '44', 'pure'),
  ].join('');
  const { facts } = factsOf(html);
  assert.deepEqual(
    facts
      .filter((x) => x.kind === 'customer')
      .map((x) => x.value)
      .sort(),
    [0.12, 0.19],
    'a share of receivables is not kept',
  );
  const s = taggedStatements({ facts, filedAt: '2026-02-01', url: null });
  assert.deepEqual(s.map((x) => [x.kind, x.party, x.share]).sort(), [
    ['customer_concentration', 'Acme Inc', 0.19],
    ['market', 'China', 0.25],
  ]);
});

test('customers are tied from the day a filing named them, and a closed deal keeps no guess', () => {
  const links = customerLinks('T', [
    { kind: 'customer_concentration', party: 'Acme', filedAt: '2026-02-01' },
    { kind: 'customer_concentration', party: 'NoDate' },
  ]);
  assert.equal(links.length, 1);
  assert.equal(matchOn('Acme Inc', '2026-06-01', links).status, 'matched');
  assert.equal(matchOn('Acme Inc', '2024-06-01', links).status, 'outside_period');
  const d = openDeals([
    { items: [{ item: '2.01' }], eventDate: '2026-03-01', accession: 'x' },
    { items: [{ item: '5.02' }] },
  ]);
  assert.deepEqual([d.length, d[0].status], [1, 'unresolved']);
});

test('an outcome record holds ids and counts, and stays telemetry unless the run was public', () => {
  const r = researchRecord({
    plan: {
      tasks: [{ source: 'news' }],
      brief: {
        reading: {
          primary: 'fundamentals',
          capabilities: ['valuation_multiples', 'What about my shares of ACME?'],
        },
      },
      learning: { lessons: [{ id: 'l1' }] },
    },
    outcome: { sources: { news: 'empty' }, gaps: ['no_periods'], unsupported: ['patents'] },
    forward: {
      studies: [{ id: 'universe_statistics', status: 'ok', says: 'ACME', version: 'v' }],
      problems: [],
      refused: [],
      group: { kind: 'private_list', read: null, eligible: null, unread: [] },
    },
  });
  assert.equal(r.use, 'telemetry');
  assert.deepEqual(
    [r.evidence.empty, r.gaps, r.unsupported, r.lessons],
    [['news'], ['no_periods'], ['patents'], ['l1']],
  );
  assert.ok(!/ACME/.test(JSON.stringify(r)));
  assert.deepEqual(
    [learningUse('public'), learningUse('organization_private'), learningUse(null)],
    ['candidate', 'telemetry', 'telemetry'],
  );
});

test('SQL 19: server only, both quarters or not counted, a put is not a holding', async (t) => {
  const pg = await startPg();
  if (!pg) return t.skip('no local Postgres');
  const doc = (f) => readFileSync(new URL(`../docs/security/sql/${f}`, import.meta.url), 'utf8');
  const block = (d, head) =>
    d
      .split(`\n## ${head}\n`)[1]
      .split('\n## ')[0]
      .match(/```sql\n([\s\S]*?)```/)[1];
  try {
    pg.sql(`drop table if exists public.sec_13f_effective_filings, public.sec_13f_holdings cascade;
      create table public.sec_13f_effective_filings (accession_no text, cik text, period date);
      create table public.sec_13f_holdings (accession_no text, ticker text, shares numeric, share_type text, put_call text);
      insert into public.sec_13f_effective_filings values ('a1', '1', '2026-09-30'), ('a0', '1', '2026-06-30'),
        ('b1', '2', '2026-09-30'), ('b0', '2', '2026-06-30'), ('c0', '3', '2026-06-30');
      insert into public.sec_13f_holdings values ('a1', 'AAA', 150, 'SH', null), ('a0', 'AAA', 100, 'SH', null),
        ('b0', 'aaa', 50, 'SH', null), ('c0', 'AAA', 999, 'SH', null), ('b1', 'AAA', 7, 'SH', 'Put');`);
    pg.sql(block(doc('17_FACT_VERSIONS.md'), 'Run'));
    const d = doc('19_RESEARCH_UNIVERSES.md');
    pg.sql(block(d, 'Run'));
    pg.sql(block(d, 'Run'));
    assert.equal(pg.sql(block(d, 'Check')), '3|t|f');
    const r = JSON.parse(
      pg.sql(
        `select row_to_json(x) from public.sec_13f_universe_cohort(array['AAA'], '2026-09-30', '2026-06-30') x`,
      ),
    );
    /* Manager 3 did not report in September, so its 999 shares are not a sale. */
    assert.deepEqual(
      [r.managers, r.shares_now, r.shares_prior, r.gone, r.entered],
      [2, 150, 150, 1, 0],
    );
  } finally {
    pg.stop?.();
  }
});
