/**
 * Geopolitical Risk Indices page (/datasets/geopolitical-risk, Dec 2026).
 *   npm run test:geopolitical-risk
 *
 * Pure checks on the model (country summaries, moves, peaks, formatting)
 * plus source guards: explicit read statuses, no hardcoded country count,
 * no daily claim, the shared lighthouseLatest contract left alone, and the
 * page family pieces (EzanaQL link, ticker) kept.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  mean,
  findPeaks,
  summarizeGlobal,
  summarizeCountry,
  biggestRises,
  aboveOwnAverage,
  monthLabel,
  num,
  signed,
} from '../src/lib/lighthouse/gpr-model.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const months = Array.from({ length: 48 }, (_, i) => {
  const y = 2023 + Math.floor(i / 12);
  return `${y}-${String((i % 12) + 1).padStart(2, '0')}`;
});

test('mean ignores nulls and empty input', () => {
  assert.equal(mean([1, null, 3]), 2);
  assert.equal(mean([]), null);
});

test('country summary measures against its own history', () => {
  const values = months.map((_, i) => (i === 47 ? 4 : 1));
  const c = summarizeCountry(months, { iso3: 'UKR', name: 'Ukraine', values });
  assert.equal(c.month, '2026-12');
  assert.equal(c.latest, 4);
  assert.equal(c.prior, 1);
  assert.equal(c.change, 3);
  assert.equal(c.percentile, 100);
  assert.equal(c.max.month, '2026-12');
  assert.equal(c.observed, 48);
  assert.equal(c.missing, 0);
  assert.ok(c.vsOwn > 3.5 && c.vsOwn < 3.8);
});

test('missing months are counted, not filled', () => {
  const values = months.map((_, i) => (i < 6 ? null : i === 20 ? null : 1));
  const c = summarizeCountry(months, { iso3: 'X', name: 'X', values });
  assert.equal(c.first, months[6]);
  assert.equal(c.missing, 1);
  assert.equal(c.observed, 41);
});

test('a zero average gives no ratio rather than Infinity', () => {
  const c = summarizeCountry(months, { iso3: 'TUN', name: 'Tunisia', values: months.map(() => 0) });
  assert.equal(c.vsOwn, null);
});

test('moves lists rank and exclude falls and below-average readings', () => {
  const list = [
    { name: 'A', change: 0.5, vsOwn: 2 },
    { name: 'B', change: -1, vsOwn: 0.5 },
    { name: 'C', change: 1.2, vsOwn: 1.1 },
    { name: 'D', change: null, vsOwn: null },
  ];
  assert.deepEqual(
    biggestRises(list).map((c) => c.name),
    ['C', 'A'],
  );
  assert.deepEqual(
    aboveOwnAverage(list).map((c) => c.name),
    ['A', 'C'],
  );
});

test('peaks are separated by the minimum gap', () => {
  const v = months.map((_, i) => (i === 10 ? 50 : i === 12 ? 45 : i === 40 ? 30 : 5));
  const peaks = findPeaks(months, v, { n: 3, radius: 2, gap: 18 });
  const ms = peaks.map((p) => p.month);
  assert.ok(ms.includes(months[10]));
  assert.ok(!ms.includes(months[12]));
  assert.ok(ms.includes(months[40]));
});

test('global summary works without sub-indexes', () => {
  const g = summarizeGlobal(
    months,
    months.map((_, i) => 100 + i),
  );
  assert.equal(g.latest.month, '2026-12');
  assert.equal(g.series.threats, null);
});

test('formatting uses N/A and a true minus sign', () => {
  assert.equal(monthLabel('2026-11'), 'Nov 2026');
  assert.equal(monthLabel(null), 'N/A');
  assert.equal(num(null), 'N/A');
  assert.equal(signed(-0.5), '−0.50');
  assert.equal(signed(0.001), '0.00');
});

test('read service reports explicit statuses and never hardcodes 44', () => {
  const src = read('src/lib/lighthouse/gpr.js');
  for (const s of ["'ok'", "'partial'", "'empty'", "'error'"]) assert.ok(src.includes(s), s);
  const client = read('src/app/datasets/geopolitical-risk/GeoRiskClient.jsx');
  assert.ok(!/\b44\b/.test(client), 'client must count countries from data');
});

test('shared lighthouseLatest contract untouched', () => {
  const store = read('src/lib/lighthouse/store.js');
  assert.ok(/export (async )?function lighthouseLatest/.test(store));
});

test('no daily claim in the dataset menu', () => {
  const tax = read('src/lib/datasets/taxonomy.js');
  assert.ok(!/44 countries, monthly and daily/.test(tax));
});

test('page keeps the family pieces and drops the old client', () => {
  const client = read('src/app/datasets/geopolitical-risk/GeoRiskClient.jsx');
  assert.ok(client.includes('HubQueryLink'));
  assert.ok(client.includes('usePublishTicker'));
  assert.ok(
    !existsSync(
      new URL('../src/app/datasets/geopolitical-risk/GeopoliticalRiskClient.jsx', import.meta.url),
    ),
  );
  assert.ok(
    !/investment advice\./.test(client) || client.includes('Nothing here is investment advice.'),
  );
});
