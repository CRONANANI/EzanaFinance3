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

/* ── Dec 16 2026: event dots, event panel, sector moves, Echo stat tiles ── */
const sectors = await import('../src/lib/lighthouse/gpr-sectors.js');
const { GPR_EVENTS } = await import('../src/lib/lighthouse/gpr-events.js');

const SAMPLE = `Header text
  Average Value Weighted Returns -- Daily
         ,NoDur,Durbl,Manuf,Enrgy,Chems,BusEq,Telcm,Utils,Shops,Hlth ,Money,Other
19910116,   0.10,   0.20,   0.30,   0.40,   0.50,   0.60,   0.70,   0.80,   0.90,   1.00,   1.10,   1.20
19910117,   3.10,   5.20,   4.30,  -2.40,   3.50,   4.60,   2.70,   2.80,   4.90,   3.00,   6.10,   4.20
19910118,   0.10,  -0.20,   0.30,  -4.40,   0.50,   0.60,   0.70,   0.80,   0.90,   1.00,   1.10, -99.99

  Average Equal Weighted Returns -- Daily
         ,NoDur,Durbl,Manuf,Enrgy,Chems,BusEq,Telcm,Utils,Shops,Hlth ,Money,Other
19910117,   9.10,   9.20,   9.30,   9.40,   9.50,   9.60,   9.70,   9.80,   9.90,   9.00,   9.10,   9.20
`;

test('French daily parser reads only the value-weighted table', () => {
  const p = sectors.parseFrenchDaily(SAMPLE);
  assert.equal(p.codes.length, 12);
  assert.equal(p.codes[9], 'Hlth');
  assert.deepEqual(p.dates, ['1991-01-16', '1991-01-17', '1991-01-18']);
  assert.equal(p.rows[1][10], 6.1);
  assert.equal(p.rows[2][11], null, 'the -99.99 marker is missing, not a return');
});

test('event sectors: news day best and worst, window spike and drop, pending past data', () => {
  const p = sectors.parseFrenchDaily(SAMPLE);
  const r = sectors.computeEventSectors(
    p,
    [
      { month: '1991-01', newsDate: '1991-01-17' },
      { month: '2026-03', newsDate: '2026-03-02' },
    ],
    10,
  );
  const [gulf, iran] = r.events;
  assert.equal(gulf.tradingDay, '1991-01-17');
  assert.equal(gulf.best.code, 'Money');
  assert.equal(gulf.worst.code, 'Enrgy');
  assert.equal(gulf.spike.ret, 6.1);
  assert.deepEqual([gulf.drop.code, gulf.drop.date, gulf.drop.ret], ['Enrgy', '1991-01-18', -4.4]);
  assert.equal(gulf.status, 'partial', 'only two sessions in the sample');
  assert.equal(iran.status, 'pending');
  assert.equal(r.summary[0].code, 'Money');
});

test('a weekend event is priced on the next session', () => {
  const p = sectors.parseFrenchDaily(SAMPLE);
  const r = sectors.computeEventSectors(p, [{ month: 'x', newsDate: '1991-01-12' }], 10);
  assert.equal(r.events[0].tradingDay, '1991-01-16');
});

test('six catalogued events match the chart peaks and carry news days', () => {
  assert.deepEqual(
    GPR_EVENTS.map((e) => e.month),
    ['1991-01', '2001-10', '2005-07', '2022-03', '2023-10', '2026-03'],
  );
  for (const e of GPR_EVENTS) {
    assert.match(e.newsDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(e.newsDate >= e.eventDate, `${e.month}: news day on or after the event`);
    const wd = new Date(`${e.newsDate}T12:00:00Z`).getUTCDay();
    assert.ok(wd >= 1 && wd <= 5, `${e.month}: news day is a weekday`);
  }
});

test('page wires pulsing event dots, the event panel and the sector table', () => {
  const charts = read('src/app/datasets/geopolitical-risk/charts.jsx');
  assert.ok(charts.includes('EventDot') && charts.includes('gpr-evdot__pulse'));
  const client = read('src/app/datasets/geopolitical-risk/GeoRiskClient.jsx');
  assert.ok(client.includes('<SectorTable') && client.includes('<EventPanel'));
  assert.ok(client.includes("searchParams.set('event'"));
  const css = read('src/app/datasets/geopolitical-risk/geopolitical-risk.css');
  assert.ok(/@keyframes gpr-pulse/.test(css));
  assert.ok(
    /prefers-reduced-motion[\s\S]*gpr-evdot__pulse/.test(css),
    'pulse stops for reduced motion',
  );
});

test('stat strip uses the Echo tile layout, flush to both margins', () => {
  const css = read('src/app/datasets/geopolitical-risk/geopolitical-risk.css');
  const kpi = /\.gpr-kpi \{[^}]*\}/.exec(css)?.[0] || '';
  assert.ok(/text-align: center/.test(kpi) && /background: var\(--card-bg\)/.test(kpi));
  assert.ok(!/\.gpr-kpi:first-child/.test(css), 'no hanging first-tile padding rule');
});

test('dev fixtures never run in production', () => {
  for (const f of ['src/lib/lighthouse/gpr.js', 'src/lib/lighthouse/gpr-sectors.js']) {
    assert.ok(
      read(f).includes(
        "process.env.NODE_ENV !== 'production' && process.env.GPR_DEV_FIXTURES === '1'",
      ),
      f,
    );
  }
});
