/**
 * US Equities heatmap returns (Nov 30, 2026): every period from one provider
 * read, the card's period selector, no hard-coded figures, no legend.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-heatmap-returns.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.FMP_API_KEY = 'test-key';
const calls = [];
let listMode = 'refused';
globalThis.fetch = async (url) => {
  const u = new URL(url);
  const sym = u.searchParams.get('symbol');
  calls.push(sym);
  if (sym.includes(',')) {
    if (listMode === 'refused') return new Response('{}', { status: 402 });
    return new Response(
      JSON.stringify(
        sym.split(',').map((s) => ({
          symbol: s,
          '1D': 1,
          '5D': 2,
          '1M': 3,
          '3M': 4,
          '6M': 5,
          ytd: 6,
          '1Y': 7,
        })),
      ),
      { status: 200 },
    );
  }
  if (sym === 'AMD') return new Response('[]', { status: 200 });
  const row = {
    symbol: sym,
    '1D': -1.5,
    '5D': 2,
    '1M': 3,
    '3M': 4,
    '6M': 5,
    ytd: 12.25,
    '1Y': null,
  };
  return new Response(JSON.stringify([row]), { status: 200 });
};

const { shapeReturns, getHeatmapReturns } = await import('../src/lib/research/heatmap-returns.js');
const { HEATMAP_PRICED_SYMBOLS, HEATMAP_PERIODS } =
  await import('../src/lib/research/heatmap-universe.js');

test('periods map from the provider fields; missing figures are left out', () => {
  const out = shapeReturns([
    { symbol: 'BRK-B', '1D': 0.5, '5D': 1, ytd: 9, '1Y': null, '3M': 'x' },
  ]);
  assert.deepEqual(out, { 'BRK.B': { '1D': 0.5, '1W': 1, YTD: 9 } });
  assert.deepEqual(
    HEATMAP_PERIODS.map((p) => p.id),
    ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y'],
  );
});

test('a refused comma list falls back to one read per symbol', async () => {
  const d = await getHeatmapReturns({ now: 1_000 });
  assert.equal(d.ok, true);
  assert.ok(calls[0].includes(','), 'list tried first');
  assert.equal(calls.length, 1 + HEATMAP_PRICED_SYMBOLS.length);
  assert.ok(calls.includes('BRK-B'), 'provider spelling for class shares');
  assert.equal(d.returns.NVDA.YTD, 12.25);
  assert.equal(d.returns.NVDA['1Y'], undefined, 'null stays absent');
  assert.equal(d.returns.AMD, undefined, 'no figure, no tile');
  assert.equal(d.returns['BRK.B'].YTD, 12.25);
});

test('the card carries no hard-coded returns and no legend', () => {
  const card = readFileSync('src/components/company-research/StockHeatmap.jsx', 'utf8');
  assert.doesNotMatch(card, /\bch: -?\d/);
  assert.doesNotMatch(card, /shm-legend|sized by return magnitude/);
  assert.match(card, /\/api\/market\/heatmap-returns/);
  assert.match(card, /aria-pressed=\{p\.id === period\}/);
  assert.match(card, /Returns are not available right now\./);
});
