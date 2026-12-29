/**
 * Sector view of US Equities (Dec 6 2026): the Company view's heatmap format for sectors.
 * Run: npm run test:sector-heatmap
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  HEATMAP_SECTOR_ETFS,
  HEATMAP_PRICED_SYMBOLS,
  HEATMAP_SYMBOLS,
  HEATMAP_PERIODS,
} from '../src/lib/research/heatmap-universe.js';
import { CANONICAL_SECTORS } from '../src/lib/fmp/sector-performance.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('every one of the eleven sectors has its Select Sector SPDR ETF, and nothing else', () => {
  assert.deepEqual(Object.keys(HEATMAP_SECTOR_ETFS).sort(), [...CANONICAL_SECTORS].sort());
  assert.deepEqual(Object.values(HEATMAP_SECTOR_ETFS).sort(), [
    'XLB',
    'XLC',
    'XLE',
    'XLF',
    'XLI',
    'XLK',
    'XLP',
    'XLRE',
    'XLU',
    'XLV',
    'XLY',
  ]);
});

test('the returns route prices the company stocks and the sector ETFs, the company map is unchanged', () => {
  assert.deepEqual(HEATMAP_PRICED_SYMBOLS.slice(0, HEATMAP_SYMBOLS.length), [...HEATMAP_SYMBOLS]);
  for (const etf of Object.values(HEATMAP_SECTOR_ETFS))
    assert.ok(HEATMAP_PRICED_SYMBOLS.includes(etf));
  assert.match(
    read('src/lib/research/heatmap-returns.js'),
    /HEATMAP_PRICED_SYMBOLS\.map\(toProvider\)/,
  );
  assert.doesNotMatch(
    read('src/components/company-research/StockHeatmap.jsx'),
    /HEATMAP_SECTOR_ETFS/,
  );
});

test('the sector map has the company map’s format: periods, treemap, readout, keyboard', () => {
  const s = read('src/components/company-research/SectorReturnHeatmap.jsx');
  assert.match(s, /import '\.\/stock-heatmap\.css'/, 'the same stylesheet');
  assert.match(s, /HEATMAP_PERIODS\.map/, 'the same period selector');
  assert.equal(HEATMAP_PERIODS.length, 7);
  assert.match(s, /squarify\(shown, 0, 0, W, H\)/, 'a squarified treemap');
  assert.match(
    s,
    /weight: Math\.max\(Math\.abs\(r\.ch\), MIN_WEIGHT\)/,
    'tile size by return magnitude',
  );
  assert.match(s, /\/api\/market\/heatmap-returns/, 'the same live returns');
  assert.match(s, /className="shm-tip"/);
  assert.match(s, /e\.key === 'Enter' && hot/);
  assert.match(s, /typeof r\.ch === 'number' && Number\.isFinite\(r\.ch\)/, 'no figure, no tile');
  assert.match(s, /direction === 'advancing' \? r\.ch > 0/, 'the Sectors filter narrows the tiles');
});

test('the Sector view leads with the heatmap card, keeps the theme panel and the sector panel', () => {
  const v = read('src/components/research/market/SectorView.jsx');
  assert.match(v, /<PinnableCard cardId="sector-heatmap"/);
  assert.match(v, /<SectorReturnHeatmap/);
  assert.doesNotMatch(v, /ObsidianPanel/, 'the theme panel is not shown in this view');
  assert.match(v, /<SectorDetailModal/);
  assert.match(v, /range=\{modal\?\.period/, 'the panel opens at the period being viewed');
  assert.match(
    read('src/components/research/market/MarketPortfolioView.jsx'),
    /<SectorView direction=\{direction\} \/>/,
  );
});

test('the button reads Sector; ?view=sector and old ?view=industry links both open it', () => {
  assert.match(read('src/components/research/dossier/ViewToggle.jsx'), /label: 'Sector'/);
  assert.doesNotMatch(read('src/components/research/dossier/ViewToggle.jsx'), /label: 'Industry'/);
  assert.match(read('src/components/research/ResearchFilterMenu.jsx'), /industry: 'Sector'/);
  const page = read('src/app/(dashboard)/company-research/page.js');
  assert.match(page, /rawView === 'sector' \|\| rawView === 'industry' \|\| rawView === 'market'/);
  assert.match(page, /next === 'industry' \? 'sector' : next/);
});
