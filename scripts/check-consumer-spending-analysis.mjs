/**
 * Consumer Spending redesign (Dec 5 2026): the analysis behind the KPIs, demand signals,
 * growth ranking, momentum matrix, table, selected-category panel and findings.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-consumer-spending-analysis.mjs
 * Uses the real MARTS fixture (44X72, 441, 448, 454, Sep 2024 to Oct 2026) and small
 * constructed series for edge cases.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../src/lib/census-retail/marts.js');
const A = await import('../src/lib/census-retail/analysis.js');
const C = await import('../src/lib/census-retail/categories.js');
const X = await import('../src/lib/census-retail/metrics.js');

const parsed = M.parseMarts(
  readFileSync(new URL('./fixtures/census-marts-sample.csv', import.meta.url), 'utf8'),
);
const sa = (code) =>
  parsed.observations
    .filter((o) => o.code === code && o.adj === 'SA')
    .map(({ period, value }) => ({ period, value }));
const REAL = { '44X72': sa('44X72'), 441: sa('441'), 448: sa('448'), 454: sa('454') };

/* A constructed series: value starts at `start`, multiplied month by month by 1 + r/100. */
function build(rates, start = 100, first = '2025-11') {
  const out = [];
  let v = start;
  let p = first;
  out.push({ period: p, value: v });
  for (const r of rates) {
    v *= 1 + r / 100;
    p = X.shiftMonth(p, 1);
    out.push({ period: p, value: v });
  }
  return out;
}

test('KPIs come from the latest total month; the leader is the top comparable YoY', () => {
  const m = A.analyze({ series: REAL });
  assert.equal(m.period, '2026-10');
  assert.equal(m.kpis.total, 748220);
  assert.equal(m.kpis.yoy.toFixed(3), ((748220 / 700427 - 1) * 100).toFixed(3));
  assert.equal(m.kpis.mom.toFixed(3), ((748220 / 746637 - 1) * 100).toFixed(3));
  assert.equal(m.kpis.leader.code, '454');
  assert.equal(m.firstPeriod, '2024-09');
});

test('empty data gives an empty model, never zeros', () => {
  const m = A.analyze({ series: {} });
  assert.equal(m.empty, true);
  assert.equal(m.period, null);
});

test('growth ranking: comparable categories only, sorted, missing listed', () => {
  const r = A.ranking(REAL, '2026-10');
  assert.deepEqual(
    r.rows.map((x) => x.code),
    ['454', '448', '441'],
  );
  assert.ok(r.rows[0].yoy > r.rows[1].yoy && r.rows[1].yoy > r.rows[2].yoy);
  assert.equal(r.missing.length, A.COMPONENTS.length - 3);
  assert.ok(r.missing.includes('Gasoline stations'));
});

test('breadth counts components by sign, flat band and missing', () => {
  const b = A.breadth(REAL, '2026-10', 'yoy');
  assert.equal(b.up, 3); // 454, 448, 441 all grew
  assert.equal(b.down, 0);
  assert.equal(b.missing, A.COMPONENTS.length - 3);
  assert.equal(b.total, 11);
});

test('matrix cells: up, down, flat and missing classification and intensity', () => {
  assert.equal(A.classify(0.5), 'up');
  assert.equal(A.classify(-0.5), 'down');
  assert.equal(A.classify(0.05), 'flat');
  assert.equal(A.classify(null), 'missing');
  assert.equal(A.classify(0.2, 'yoy'), 'flat');
  assert.equal(A.intensity(4), 1);
  assert.equal(A.intensity(1), 0.5);
  const mx = A.matrix(REAL, '2026-10', 'mom');
  assert.equal(mx.months.length, 12);
  assert.equal(mx.months[0], '2025-11');
  const nonstore = mx.rows.find((r) => r.code === '454');
  assert.equal(nonstore.cells[11].value.toFixed(3), ((128232 / 126661 - 1) * 100).toFixed(3));
  const furniture = mx.rows.find((r) => r.code === '442');
  assert.ok(furniture.cells.every((c) => c.cls === 'missing' && c.value === null));
  const y = A.matrix(REAL, '2026-10', 'yoy');
  assert.equal(
    y.rows.find((r) => r.code === '454').cells[11].value.toFixed(3),
    ((128232 / 114735 - 1) * 100).toFixed(3),
  );
});

test('a gap in the middle stays a gap (months, not array positions)', () => {
  const gap = { ...REAL, 454: REAL['454'].filter((p) => p.period !== '2026-06') };
  const row = A.matrix(gap, '2026-10', 'mom').rows.find((r) => r.code === '454');
  const jun = row.cells.find((c) => c.period === '2026-06');
  const jul = row.cells.find((c) => c.period === '2026-07');
  assert.equal(jun.cls, 'missing');
  assert.equal(jul.value, null); // July needs June
  assert.equal(A.changeOver(gap['454'], '2026-09', 3), null); // needs June
});

test('derived groups sum distinct members only where every member reported', () => {
  const s = { a: build([1, 1]), b: build([2, 2], 50) };
  const sum = A.sumSeries(s, ['a', 'b']);
  assert.equal(sum.length, 3);
  assert.equal(sum[0].value, 150);
  const partial = { a: s.a, b: s.b.slice(1) };
  assert.equal(A.sumSeries(partial, ['a', 'b']).length, 2);
  assert.deepEqual(A.sumSeries({ a: s.a }, ['a', 'missing']), []);
  /* duplicate period rows count once (last one wins), never twice */
  const dup = { a: [...s.a, { period: s.a[0].period, value: 100 }], b: s.b };
  assert.equal(A.sumSeries(dup, ['a', 'b'])[0].value, 150);
  for (const g of C.GROUPS) assert.equal(new Set(g.members).size, g.members.length);
  const all = C.GROUPS.flatMap((g) => g.members);
  assert.equal(new Set(all).size, all.length, 'groups never share a member');
});

test('12-month share: component over the total it belongs to, 12 full months or null', () => {
  const share = A.share12(REAL['454'], REAL['44X72'], '2026-10');
  const months = A.monthsEnding('2026-10', 12);
  const num = months.reduce((s, p) => s + A.at(REAL['454'], p), 0);
  const den = months.reduce((s, p) => s + A.at(REAL['44X72'], p), 0);
  assert.equal(share.toFixed(4), ((num / den) * 100).toFixed(4));
  assert.equal(A.share12(REAL['454'], REAL['44X72'], '2025-06'), null); // fixture starts Sep 2024
});

test('acceleration uses average monthly growth with an explicit band', () => {
  const up = build([0.1, 0.1, 0.1, 0.6, 0.6, 0.6]);
  assert.equal(A.acceleration(up, up.at(-1).period).state, 'improving');
  const down = build([0.6, 0.6, 0.6, 0.1, 0.1, 0.1]);
  assert.equal(A.acceleration(down, down.at(-1).period).state, 'weakening');
  const same = build([0.3, 0.3, 0.3, 0.32, 0.3, 0.3]);
  assert.equal(A.acceleration(same, same.at(-1).period).state, 'unchanged');
  assert.equal(A.acceleration(build([0.3, 0.3]), '2026-01'), null);
});

test('category detail: relative growth in points vs the total, recent months, statement', () => {
  const d = A.categoryDetail(REAL, '454', '2026-10');
  const ty = (748220 / 700427 - 1) * 100;
  assert.equal(d.relative.toFixed(3), (d.yoy - ty).toFixed(3));
  assert.equal(d.recent.length, 6);
  assert.equal(d.recent[0].period, '2026-10');
  assert.match(
    d.statement,
    /^Nonstore retailers sales rose \d+\.\d% over the three months to October 2026, while total retail and food services rose \d+\.\d%\.$/,
  );
  const t = A.categoryDetail(REAL, '44X72', '2026-10');
  assert.equal(t.relative, null);
  assert.equal(t.statement, null);
  const missing = A.categoryDetail(REAL, '442', '2026-10');
  assert.equal(missing.latest, null);
  assert.equal(missing.yoy, null);
});

test('demand signals: core is the official aggregate; groups need every member; prices YoY only', () => {
  const series = { ...REAL, '44W72': REAL['44X72'].map((p) => ({ ...p, value: p.value * 0.7 })) };
  const cpi = build(Array(12).fill(0.25), 150, '2025-10');
  const s = A.demandSignals(series, '2026-10', cpi);
  const core = s.rows.find((r) => r.id === 'core');
  assert.equal(core.official, true);
  assert.equal(core.yoy.toFixed(3), s.total.yoy.toFixed(3));
  assert.equal(s.rows.find((r) => r.id === 'discretionary').yoy, null); // members missing
  assert.equal(s.rows.find((r) => r.id === 'discretionary').official, false);
  assert.ok(Number.isFinite(s.price.yoy));
  const noYearAgo = A.demandSignals(
    series,
    '2026-10',
    cpi.filter((p) => p.period !== '2025-10'),
  );
  assert.equal(noYearAgo.price.yoy, null);
  assert.match(noYearAgo.price.reason, /year earlier/);
  assert.match(
    s.statements[0],
    /^Core retail sales grew \+\d+\.\d% year over year in October 2026, in line with/,
  );
});

test('findings: momentum, leadership, inflection and breadth only when supported', () => {
  const f = A.findings(REAL, '2026-10');
  assert.ok(f.length >= 2 && f.length <= 3);
  assert.equal(f[0].id, 'momentum');
  assert.match(f[0].text, /Total retail and food services sales changed \+0\.2% in October 2026/);
  assert.equal(f[1].id, 'leadership');
  assert.equal(f[1].ref, '454');
  for (const x of f) assert.ok(x.caveat && x.text && x.title);
  /* inflection: three declines then a rise */
  const turn = {
    '44X72': build(Array(12).fill(0.3)),
    448: build([0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, -0.5, -0.5, -0.5, 0.8]),
  };
  const last = turn['44X72'].at(-1).period;
  const inf = A.findingInflection(turn, last);
  assert.equal(inf.ref, '448');
  assert.match(inf.title, /turned up/);
  /* divergence needs one up and one down */
  const div = A.findingDivergence(
    { '44X72': turn['44X72'], 448: build(Array(12).fill(0.5)), 454: build(Array(12).fill(-0.5)) },
    last,
  );
  assert.match(div.text, /rose \+0\.5% .* fell -0\.5%/);
  /* too little history: no momentum finding */
  assert.equal(A.findingMomentum({ '44X72': build([0.1]) }, '2025-12'), null);
});

test('seasonally adjusted only: the page codes are SA keys and NSA never enters the model', () => {
  const keys = C.PAGE_CODES.map((c) => C.seriesKey(c, 'SA'));
  assert.ok(keys.every((k) => k.endsWith(':SA')));
  assert.ok(C.PAGE_CODES.includes('44W72') && C.PAGE_CODES.includes('451'));
  assert.equal(new Set(C.PAGE_CODES).size, C.PAGE_CODES.length, 'no duplicate series identifiers');
});
