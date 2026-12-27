/* Global Empire Lighthouse page: view model, macro movers, labels and the
   shadow composite. Run through `npm run test:empire`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const L = await import('../src/app/datasets/global-empire-lighthouse/lighthouse-model.js');
const { buildMovers, changeUnit, comparableYear, moverRow, pairsFromHistory } =
  await import('../src/lib/empire/movers-model.js');
const { DIMENSION_LABELS, dimensionLabel } = await import('../src/lib/empire/dimension-labels.js');
const S = await import('../src/lib/empire/shadow-composite.js');

const DIMS = Array.from({ length: 11 }, (_, i) => `d${i}`);
const row = (n, v) => DIMS.map((_, i) => (i < n ? v : null));
const country = (code, region) => ({
  code,
  name: code,
  iso2: code.slice(0, 2),
  region,
  entityType: 'sovereign',
  sovereignRanking: true,
  blocs: [],
  altNames: [],
});
const EMPIRE = {
  year: 2024,
  methodology: { minDimensions: 8 },
  dimensions: DIMS.map((id, i) => ({
    id,
    name: id.toUpperCase(),
    category: 'Economic',
    display_order: i,
    has_data: true,
    metricSpecs:
      i === 0
        ? [
            { metricId: 'm', weight: 1 },
            { metricId: 'n', weight: 0.5, invert: true },
          ]
        : [],
  })),
  countries: [
    country('AAA', 'Asia'),
    country('BBB', 'Asia'),
    country('CCC', 'Europe'),
    country('DDD', 'Europe'),
  ],
  metrics: { m: { label: 'M', unit: '%' }, n: { label: 'N', unit: 'US$' } },
  metricValues: [
    { iso3: 'AAA', metricId: 'm', year: 2024, value: 1 },
    { iso3: 'BBB', metricId: 'm', year: 2021, value: 2 },
    { iso3: 'CCC', metricId: 'n', year: 2024, value: 3 },
  ],
  seriesIds: { m: 'SER.M' },
  scores: [],
};
const HISTORY = {
  years: [2022, 2023, 2024],
  dims: DIMS,
  scores: {
    AAA: [row(11, 40), row(11, 50), row(11, 60)],
    BBB: [row(11, 60), row(11, 55), row(11, 50)],
    CCC: [row(4, 90), row(11, 90), row(5, 90)],
  },
};
EMPIRE.scores = Object.entries(HISTORY.scores).flatMap(([iso3, y]) =>
  y[2].map((score, i) => ({ iso3, dimensionId: DIMS[i], score })).filter((s) => s.score != null),
);
const model = L.modelForYear(EMPIRE, HISTORY, 2024);
const observed = L.observedSet(EMPIRE);

test('coverage: registered, observed, scored and ranked are four different counts', () => {
  const c = L.coverageCounts(model, observed);
  assert.deepEqual([c.registered, c.observed, c.scored, c.ranked], [4, 3, 3, 2]);
  assert.equal(c.rankedPct, 50);
  assert.equal(c.observedPct, 75);
  const by = L.coverageByRegion(model, observed);
  assert.equal(
    by.reduce((s, r) => s + r.registered, 0),
    4,
  );
  assert.equal(
    by.reduce((s, r) => s + r.ranked, 0),
    2,
  );
});

test('explorer: unranked countries stay, with the real reason and no zero score', () => {
  const rows = L.explorerRows(model, 'all', observed);
  assert.equal(rows.length, 4);
  const by = Object.fromEntries(rows.map((r) => [r.iso, r]));
  assert.equal(by.CCC.unranked, 'coverage');
  assert.equal(by.DDD.unranked, 'not_loaded', 'never loaded is not "no data exists"');
  assert.equal(by.DDD.composite, null);
  assert.equal(by.CCC.rank, null);
  assert.ok(L.REASON_LABEL.not_loaded && L.REASON_LABEL.coverage);
});

test('reporting year: another year of the same snapshot, with its own ranks', () => {
  const m23 = L.modelForYear(EMPIRE, HISTORY, 2023);
  assert.equal(L.explorerRows(m23, 'all', observed)[0].iso, 'CCC');
  assert.deepEqual(L.selectableYears(EMPIRE, HISTORY)[0], 2024);
  assert.deepEqual(L.selectableYears(EMPIRE, null), [2024]);
});

test('momentum: a constant panel, so nobody moves because someone else dropped out', () => {
  const m = L.momentum(model, HISTORY, L.yearlyComposites(HISTORY), 2023, 2024);
  assert.equal(m.panel, 2, 'CCC does not qualify in 2024');
  const a = m.rows.find((r) => r.iso === 'AAA');
  assert.deepEqual([a.rankFrom, a.rankTo, a.moved, a.change], [2, 1, 1, 10]);
  assert.equal(L.momentum(model, HISTORY, {}, 1999, 2024), null);
});

test('comparison: a missing score is set apart, never treated as zero', () => {
  const c = L.comparison([
    { id: 'x', a: 80, b: 20 },
    { id: 'y', a: 10, b: 30 },
    { id: 'z', a: null, b: 5 },
    { id: 'w', a: null, b: null },
  ]);
  assert.deepEqual(
    c.both.map((r) => r.id),
    ['x', 'y'],
  );
  assert.deepEqual(
    c.missing.map((r) => r.id),
    ['z', 'w'],
  );
  assert.equal(c.leadA.id, 'x');
  assert.equal(c.leadB.id, 'y');
});

test('dimension evidence: weights, direction, series and countries in the year', () => {
  const [m, n] = L.dimensionEvidence(EMPIRE, 'd0');
  assert.deepEqual([m.series, m.inYear, m.latestYear], ['SER.M', 1, 2024]);
  assert.ok(Math.abs(m.share - 2 / 3) < 1e-9);
  assert.equal(n.invert, true);
  assert.equal(n.series, null);
});

test('movers: consecutive years only, one shared end year, percentage points', () => {
  assert.equal(moverRow({ iso: 'A', y0: 2021, y1: 2024, v0: 1, v1: 2 }), null);
  assert.equal(moverRow({ iso: 'A', y0: 2023, y1: 2024, v0: null, v1: 2 }), null);
  assert.equal(changeUnit('% a year'), 'pp');
  assert.equal(changeUnit('hours'), 'hours');
  const pairs = [
    { iso: 'VEN', name: 'V', y0: 2015, v0: 0, y1: 2016, v1: 500 },
    { iso: 'AAA', name: 'A', y0: 2023, v0: 1, y1: 2024, v1: 4 },
    { iso: 'BBB', name: 'B', y0: 2023, v0: 1, y1: 2024, v1: -4 },
  ];
  assert.equal(comparableYear(pairs.map(moverRow)), 2024);
  const m = buildMovers({ id: 'i', label: 'I', unit: '%', pairs });
  assert.deepEqual(
    m.comparable.map((r) => r.iso),
    ['BBB', 'AAA'],
    'the 2016 pair is not recent',
  );
  assert.equal(m.available[0].iso, 'VEN');
  assert.equal(m.extremes, null);
  const obs = [2019, 2020, 2022].map((year) => ({ iso: 'A', name: 'A', year, value: year }));
  assert.equal(pairsFromHistory(obs).length, 1, 'a gap year is not a one-year change');
});

test('labels: names say what is measured; ids are untouched', () => {
  assert.equal(
    dimensionLabel('military_strength', 'Military Strength'),
    'Military Expenditure Intensity',
  );
  assert.equal(dimensionLabel('trade', 'Trade'), 'Trade');
  assert.deepEqual(Object.keys(DIMENSION_LABELS), ['military_strength', 'innovation_technology']);
});

const MAP = [
  { dimension_id: 'economic_output', metric_id: 'gdp_current_usd', weight: 1, invert: false },
  { dimension_id: 'debt_burden', metric_id: 'central_gov_debt_pct_gdp', weight: 1, invert: true },
];
const RAW = [
  ['AAA', 'gdp_current_usd', 2024, 100],
  ['BBB', 'gdp_current_usd', 2024, 50],
  ['CCC', 'gdp_current_usd', 2022, 10],
  ['AAA', 'central_gov_debt_pct_gdp', 2024, 90],
  ['BBB', 'central_gov_debt_pct_gdp', 2024, 10],
  ['CCC', 'central_gov_debt_pct_gdp', 2024, 50],
].map(([iso3, metricId, year, value]) => ({ iso3, metricId, year, value }));

test('shadow: `current` is the published arithmetic; carrying forward only adds observations', () => {
  const now = S.shadowComposite({ raw: RAW, map: MAP, year: 2024 }, 'current');
  assert.equal(now.dims.get('economic_output').get('AAA'), 100);
  assert.equal(now.dims.get('debt_burden').get('AAA'), 0, 'highest debt is weakest');
  assert.ok(!now.dims.get('economic_output').has('CCC'));
  const latest = S.shadowComposite({ raw: RAW, map: MAP, year: 2024 }, 'latest5');
  assert.equal(latest.dims.get('economic_output').get('CCC'), 0);
  assert.throws(() => S.shadowComposite({ raw: RAW, map: MAP, year: 2024 }, 'nope'));
});

test('shadow: no variant names a country, and nothing live imports it', () => {
  const src = readFileSync(
    new URL('../src/lib/empire/shadow-composite.js', import.meta.url),
    'utf8',
  );
  assert.ok(!/'(USA|CHN|IRL|RUS|DEU)'/.test(src));
  const root = new URL('../src/', import.meta.url);
  const hits = readdirSync(root, { recursive: true })
    .filter((f) => /\.(js|jsx|ts|tsx)$/.test(f) && !f.endsWith('shadow-composite.js'))
    .filter((f) => readFileSync(new URL(f, root), 'utf8').includes('shadow-composite'));
  assert.deepEqual(hits, []);
});

test('page: no request from the browser, no emoji flags, no hardcoded counts', () => {
  const dir = new URL('../src/app/datasets/global-empire-lighthouse/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.jsx'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.ok(!/\bfetch\(/.test(src), `${f} fetches`);
    assert.ok(!/[\u{1F1E6}-\u{1F1FF}]/u.test(src), `${f} emoji flag`);
    assert.ok(!/\b(219|195|193|59|60) (of|ranked|countries|UN)\b/.test(src), `${f} literal count`);
  }
});
