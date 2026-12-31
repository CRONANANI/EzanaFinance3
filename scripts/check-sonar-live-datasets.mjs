/**
 * The live datasets of live-datasets.js as Sonar sources (Dec 31 2026). Synthetic rows in the
 * shape of the pages' own loaders, the real planner, no network, no model.
 *   npm run test:sonar-live-datasets
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../src/lib/sonar/engine/live-datasets.js';
import { analyze } from '../src/lib/sonar/engine/analysis.js';
import { understandDeterministic } from '../src/lib/sonar/understand/index.js';
import { liteResolution } from '../src/lib/sonar/research-mode-core.js';
import { buildResearchSpec } from '../src/lib/sonar/engine/research-spec.js';
import { SOURCE_DATASET, paramsFor, planResearch } from '../src/lib/sonar/engine/planner.js';
import { DOMAINS, SOURCES } from '../src/lib/sonar/engine/domains.js';
import { PUBLIC_SOURCES } from '../src/lib/sonar/data-scope.js';
import { SOURCE_OPTIONS } from '../src/lib/sonar/research-controls.js';
import { contractFor } from '../src/lib/sonar/capabilities/contracts.js';
import { datasetsOf } from '../src/lib/sonar/readiness/contracts.js';
import { ALL_DATASET_IDS } from '../src/lib/sonar/entitlements.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const LIVE = [
  'shipping_activity',
  'armed_conflict',
  'crowd_forecasts',
  'fund_holdings',
  'executive_pay',
  'activist_stakes',
  'insider_trades',
  'country_rankings',
  'property_market',
  'consumer_spending',
  'legislation',
];
const plan = (q, entitledDatasets = ALL_DATASET_IDS) => {
  const u = understandDeterministic(q);
  const r = liteResolution(u, []);
  const spec = buildResearchSpec(u, {
    query: q,
    resolution: r,
    depth: 'standard',
    now: new Date('2026-12-31T12:00:00Z'),
  });
  return planResearch(spec, r, { depth: 'standard', entitledDatasets }).tasks.map((t) => t.source);
};

test('each dataset is planned for its own questions, without its name', () => {
  for (const [source, qs] of Object.entries({
    shipping_activity: ['Are fewer ships passing through Suez?', 'Which ports are the busiest?'],
    armed_conflict: ['Which countries have the most conflict deaths?'],
    crowd_forecasts: ['What do forecasters think about AI in 2028?'],
    fund_holdings: ['Which ETFs hold the most NVIDIA?'],
    executive_pay: ['Who are the highest paid CEOs?', 'How much is Apple’s CEO paid?'],
    activist_stakes: ['Which activist investors took new stakes recently?'],
    insider_trades: ['Are insiders buying NVIDIA?', 'What were the largest insider sales?'],
    country_rankings: ['Which countries rank highest on innovation?'],
    property_market: ['How is commercial real estate doing?'],
    consumer_spending: ['Are consumers cutting back?', 'How are retail sales doing?'],
    legislation: ['What bills about semiconductors are moving through Congress?'],
  }))
    for (const q of qs) assert.ok(plan(q).includes(source), `${q}: ${plan(q)}`);
});

test('and for nothing else', () => {
  for (const q of [
    'Is NVIDIA profitable?',
    'What is an ETF?',
    'How would a war in Taiwan affect chipmakers?',
    'Is there insider trading in Congress?',
    'Which stocks are politicians buying?',
    'Should executives be paid in stock?',
    'What moved US stocks in the latest session?',
  ])
    assert.ok(!plan(q).some((s) => LIVE.includes(s)), `${q}: ${plan(q)}`);
});

test('every source has a contract, a gate decision, a label, a scope and a freshness record', () => {
  const report = read('src/components/sonar/research/ResearchReport.jsx');
  for (const s of LIVE) {
    assert.ok(SOURCES[s], s);
    assert.ok(Object.values(DOMAINS).length && PUBLIC_SOURCES.has(s), s);
    assert.equal(SOURCE_OPTIONS.filter((o) => o.match?.test(s)).length, 1, s);
    assert.match(report, new RegExp(`\\b${s}: '`), s);
    assert.ok(contractFor(s)?.status.data, s);
    if (s !== 'country_rankings') assert.ok(datasetsOf([s]).length, s);
  }
  for (const [s, gate] of Object.entries({
    insider_trades: 'insider-buys',
    executive_pay: 'sec-filings',
    activist_stakes: 'sec-filings',
    fund_holdings: 'sec-filings',
    crowd_forecasts: 'prediction-markets',
    legislation: 'congress',
  }))
    assert.equal(SOURCE_DATASET[s], gate);
  assert.ok(!plan('Are insiders buying NVIDIA?', ['echo']).includes('insider_trades'));
  assert.doesNotMatch(
    read('src/lib/sonar/engine/sources-live.js'),
    /fetch\(|\.from\(/,
    'reads the loaders the pages use',
  );
});

test('a sector’s whole list is never taken for the companies a question names', () => {
  const tickers = Array.from({ length: 20 }, (_, i) => `T${i}`);
  const p = paramsFor('insider_trades', { universe: { tickers } }, { rawQuery: 'x' });
  assert.deepEqual(p.tickers, []);
});

const chart = (items) => analyze(items.map((e, i) => ({ id: `E${i}`, ...e }))).visualizations;

test('ship traffic: a named strait leads, a tiny one is not called the largest fall', () => {
  const c = (name, recent, base) => ({
    name,
    recent,
    base,
    change: (recent / base - 1) * 100,
    lastDate: '2026-12-27',
    tankers: 1,
  });
  const d = {
    chokepoints: [
      c('Bering Strait', 0.1, 1.2),
      c('Suez Canal', 30, 60),
      c('Dover Strait', 110, 100),
    ],
    ports: [],
    series: [],
  };
  const items = L.shippingEvidence(d, 'Is traffic through the Suez Canal down?');
  assert.match(items[0].title, /Suez Canal/);
  assert.match(items[0].text, /30 transits a day against 60 a year earlier \(-50\.0%\)/);
  assert.ok(items.every((i) => !/Bering/.test(i.text)));
  assert.deepEqual(
    chart(items)[0].rows.map((r) => Math.round(r.value)),
    [-50, 10],
  );
  assert.deepEqual(L.shippingEvidence(null, 'x'), []);
});

test('conflict: the range and the preliminary months are stated, a fall is not claimed', () => {
  const row = (country, iso3, best) => ({
    country, iso3, best, prior: best * 2, events: 3, civilians: 1, low: 1, high: best * 3, last_event: '2026-11-30',
  }); // prettier-ignore
  const d = {
    asof: '2026-12-10',
    window: { from: '2025-12-10', to: '2026-12-10' },
    kpis: { deaths: 70, deaths_low: 30, deaths_high: 90, countries_with_deaths: 2, civilians: 20 },
    countries: [row('Sudan', 'SDN', 40), row('Ukraine', 'UKR', 30), row('Tanzania', 'TZA', 0)],
    conflicts: [],
  };
  const items = L.conflictEvidence(d, { question: 'How many people died in the war in Sudan?' });
  assert.match(items[0].title, /Sudan/);
  assert.ok(items.every((i) => /range .* to|preliminary/.test(i.text)));
  assert.ok(
    items.every((i) => !/Tanzania/.test(i.text)),
    'no deaths is not ranked',
  );
  assert.deepEqual(L.conflictEvidence({ kpis: {} }), []);
});

test('crowd forecasts: only questions that match, always called play money', () => {
  const f = (question, forecasters) => ({
    question, forecasters, probability: 0.6, indexed_at: '2026-12-31T00:00:00Z', close_date: null, link: 'https://x.y',
  }); // prettier-ignore
  const rows = [f('Will the Fed cut rates in March?', 10), f('Will AI write a film?', 900)];
  const hit = L.crowdEvidence(rows, 'What does the crowd expect from the Fed on rates?');
  assert.deepEqual(
    hit.map((h) => h.title),
    ['Will the Fed cut rates in March?'],
  );
  assert.match(hit[0].text, /60% .*play-money/);
  assert.deepEqual(L.crowdEvidence(rows, 'What do forecasters say about wheat harvests?'), []);
});

test('fund holdings: weights as reported, and which funds are covered', () => {
  const funds = [
    {
      ticker: 'QQQ',
      name: 'Invesco QQQ Trust',
      netAssets: 3e11,
      holdings: 100,
      reportDate: '2026-09-30',
    },
  ];
  assert.equal(L.fundsNamed(funds, 'What does QQQ hold?').length, 1);
  assert.equal(L.fundsNamed(funds, 'what does it hold?').length, 0);
  const items = L.fundEvidence({
    funds,
    ticker: 'NVDA',
    holders: [
      { ticker: 'SMH', fund: 'Chips', pct: 20, value: 1e9, reportDate: '2026-09-30' },
      { ticker: 'QQQ', fund: 'Invesco', pct: 9, value: 3e10, reportDate: '2026-09-30' },
    ],
  });
  assert.match(items[0].text, /2 of 1 tracked|tracked funds hold NVDA/);
  assert.match(items[0].text, /not every fund/);
  assert.equal(chart(items)[0].unit, 'percent');
});

test('executive pay: reported pay and pay actually paid stay apart; old filings do not rank', () => {
  const r = (company, ticker, totalComp, fiscalYear) => ({
    company, ticker, totalComp, fiscalYear, paid: -5e6, filedAt: '2026-04-01', tsr: 150, peerTsr: 120, netIncome: 1e9,
  }); // prettier-ignore
  const rows = [
    r('Old Co', 'OLD', 9e8, 2020),
    r('Big Co', 'BIG', 9e7, 2025),
    r('Mid Co', 'MID', 4e7, 2025),
  ];
  const top = L.payEvidence(rows, { question: 'Who are the highest paid CEOs?' });
  assert.ok(!/Old Co/.test(top[0].text));
  assert.match(top[0].text, /total pay \$90\.0M, actually paid -\$5\.0M/);
  const one = L.payEvidence(rows, { tickers: ['MID'] });
  assert.equal(one.length, 1);
  assert.match(one[0].text, /\$100 invested .* \$150, against \$120/);
  assert.deepEqual(L.payEvidence(rows, { tickers: ['NONE'] }), [], 'no other company stands in');
});

test('stakes: a 13D is not called a campaign, an unconfirmed name is not guessed', () => {
  const s = (form, filer) => ({
    form, filer, subject: 'Acme', ticker: 'ACM', percentOfClass: 7.5, filedAt: '2026-12-08', shares: 10,
  }); // prettier-ignore
  const items = L.stakeEvidence([s('13D', null), s('13G', 'Index House')], {
    question: 'activist stakes',
  });
  assert.equal(items.length, 1);
  assert.match(items[0].title, /not confirmed/);
  assert.match(items[0].text, /not a campaign in itself/);
});

test('insiders: open-market trades only, and a missing one is said', () => {
  const t = (code, value, date = '2026-12-10') => ({
    code, value, date, insider: 'J. Doe', shares: 10, price: 5, ticker: 'ACM', company: 'Acme',
  }); // prettier-ignore
  const items = L.insiderEvidence({ ticker: 'ACM', rows: [t('P', 50), t('S', 70), t('A', 900)] });
  assert.match(items[0].text, /1 purchases by 1 insiders worth \$50, 1 sales .* worth \$70/);
  assert.match(
    L.insiderEvidence({ ticker: 'ACM', rows: [t('A', 9)] })[0].text,
    /No open-market purchase or sale/,
  );
  assert.deepEqual(L.insiderEvidence({ ticker: 'ACM', rows: [] }), []);
  const all = L.insiderEvidence({
    question: 'largest insider sales',
    overview: {
      asOf: '2026-12-30',
      stats: { buys: 1, buyValue: 1, sells: 2, sellValue: 3 },
      topBuys: [t('P', 1)],
      topSells: [t('S', 9), t('S', 8)],
      clusters: [
        { ticker: 'X', company: 'X', insiders: ['a', 'b', 'c'], value: 9, from: 'f', to: 't' },
      ],
    },
  });
  assert.equal(all.length, 1);
  assert.match(all[0].title, /sales/);
});

test('country rankings: the dimension asked for, and only countries that are ranked', () => {
  const dim = (id, name) => ({ id, name, has_data: true });
  const snap = {
    year: 2025,
    dimensionSet: ['innovation_technology', 'education'],
    dimensions: [
      dim('innovation_technology', 'Innovation & Technology'),
      dim('education', 'Education'),
    ],
    countries: [
      { code: 'USA', name: 'United States', sovereignRanking: true },
      { code: 'CHN', name: 'China', sovereignRanking: true },
      { code: 'HKG', name: 'Hong Kong', sovereignRanking: false },
    ],
    scores: ['innovation_technology', 'education'].flatMap((dimensionId) => [
      { iso3: 'USA', dimensionId, score: 80 },
      { iso3: 'CHN', dimensionId, score: 85 },
      { iso3: 'HKG', dimensionId, score: 99 },
    ]),
  };
  const items = L.rankingEvidence(snap, {
    question: 'Which countries rank highest on innovation?',
  });
  assert.equal(items.length, 1);
  assert.match(items[0].text, /1\. China 85; 2\. United States 80/);
  const usa = L.rankingEvidence(snap, { countries: [{ iso3: 'USA', name: 'United States' }] });
  assert.match(usa[0].text, /Education 80 \(2 of 2\)/);
});

test('commercial property: a year earlier needs a year-earlier figure', () => {
  const items = L.propertyEvidence({
    series: [
      {
        id: 'DRCRELEXFACBS',
        points: [
          { date: '2025-07-01', value: 1.4 },
          { date: '2026-07-01', value: 1.6 },
        ],
      },
      { id: 'TLOFCONS', points: [{ date: '2026-10-01', value: 100000 }] },
    ],
  });
  assert.match(items[0].text, /1\.6% at 2026-07-01, against 1\.4% a year earlier/);
  assert.match(items[1].text, /\$100\.00B at 2026-10-01\. United States/);
});
