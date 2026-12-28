/**
 * US Equities, Sector and Portfolio views (Dec 28 2026): the search that follows the view, the
 * order of the Portfolio page, the modeling tabs, and the one summary metric.
 * Rules: docs/EZANA_DESIGN_SYSTEM.md, sections 6, 9 and 10.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SECTORS, searchSectors } from '../src/lib/research/sector-search.js';
import { holdingsKey, matchHoldings, stalePrices } from '../src/lib/portfolio-research/model.js';

const read = (f) => fs.readFileSync(f, 'utf8');
const page = read('src/app/(dashboard)/company-research/page.js');
const workspace = read('src/components/research/portfolio/PortfolioWorkspace.jsx');
const sections = read('src/components/research/portfolio/Sections.jsx');
const models = read('src/components/research/portfolio/ModelSections.jsx');

test('the sector search finds sectors and their ETFs, never a company', () => {
  assert.equal(searchSectors('XLE')[0].sector, 'Energy');
  assert.equal(searchSectors('xlk')[0].etf, 'XLK');
  assert.ok(searchSectors('tech').length >= 1);
  assert.deepEqual(searchSectors('AAPL'), []);
  assert.deepEqual(searchSectors('   '), []);
  for (const s of SECTORS) assert.equal(searchSectors(s.etf)[0].sector, s.sector);
});

test('the holdings search reads ticker, name and sector', () => {
  const list = [
    { ticker: 'AAPL', name: 'Apple Inc.', sector: 'Technology' },
    { ticker: 'XOM', name: 'Exxon Mobil', sector: null },
  ];
  assert.deepEqual(
    matchHoldings(list, 'exx').map((p) => p.ticker),
    ['XOM'],
  );
  assert.equal(matchHoldings(list, 'technology').length, 1);
  assert.equal(matchHoldings(list, '').length, 2);
  assert.equal(matchHoldings(list, 'zzz').length, 0);
});

test('stale prices are counted, dated, and never invented', () => {
  const old = (d) => d === '2026-01-02' || d === '2026-01-05';
  const list = [{ asOf: '2026-01-05' }, { asOf: '2026-01-02' }, { asOf: '2026-12-24' }];
  assert.deepEqual(stalePrices(list, old), {
    count: 2,
    total: 3,
    oldest: '2026-01-02',
    sameDay: false,
  });
  assert.equal(stalePrices([], () => true).count, 0);
  assert.equal(stalePrices([], () => true).oldest, null);
});

test('a changed portfolio has a different key, so old results can be marked', () => {
  const a = [{ ticker: 'AAPL', value: 100 }];
  assert.equal(holdingsKey(a), holdingsKey([{ ...a[0] }]));
  assert.notEqual(holdingsKey(a), holdingsKey([{ ticker: 'AAPL', value: 200 }]));
});

test('one search field, and its placeholder names what the view searches', () => {
  assert.equal(page.match(/<SearchCombo/g).length, 1);
  for (const t of [
    'Search company or ticker',
    'Search sectors or sector ETFs',
    'Search portfolio holdings',
  ])
    assert.ok(page.includes(`placeholder: '${t}'`), t);
  assert.doesNotMatch(sections, /pfw-search|type="search"/, 'no second holdings search');
});

test('the Portfolio view keeps its order', () => {
  const marks = [
    'className="pfw-controls"',
    '<SummaryMetrics label="Portfolio summary"',
    'title="Portfolio performance"',
    '<Allocation ',
    '<Observations ',
    '<RiskDiagnostics',
    '<HoldingsTable',
    '<ModelingWorkspace',
  ].map((m) => workspace.indexOf(m));
  assert.ok(marks.every((i) => i > 0));
  assert.deepEqual(
    marks,
    [...marks].sort((a, b) => a - b),
  );
  assert.equal(
    workspace.match(/<SummaryMetric\n/g).length + workspace.match(/<SummaryMetric /g).length,
    5,
  );
});

test('risk shares are drawn signed and no holding is dropped without a way to see it', () => {
  assert.match(sections, /is-neg/);
  assert.match(sections, /Show all \$\{r\.holdings\.length\} holdings/);
  assert.match(sections, /Risk weight/);
});

test('modeling tools share tabs and stay mounted, so results survive', () => {
  assert.match(models, /tabs="pfw-models"/);
  assert.match(models, /hidden=\{t\.value !== tab\}/);
  assert.match(models, /These results belong to the previous holdings/);
});

test('retired KPI tiles stay retired', () => {
  const walk = (d) =>
    fs
      .readdirSync(d, { withFileTypes: true })
      .flatMap((e) =>
        e.isDirectory()
          ? walk(`${d}/${e.name}`)
          : /\.(jsx?|css)$/.test(e.name)
            ? [`${d}/${e.name}`]
            : [],
      );
  const bad = walk('src').filter((f) =>
    /["'\s.](pfw-kpi|tcc-kpi|omt-kpi|crx-kpi)["'\s{]/.test(read(f)),
  );
  assert.deepEqual(bad, [], 'use SummaryMetric');
});
