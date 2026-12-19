/**
 * Global Power Rankings phase 1: the data foundation. No network.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs \
 *     --test scripts/check-empire-foundation.mjs
 *
 * Covers: the worldwide registry migration, the single score inversion,
 * complete paged reads (>1,000 and >40,000 rows), the coverage-aware year,
 * unranked-but-visible countries, the sync's multi-dimension fan-out and run
 * status, World Bank pagination and partial failure, and cross-surface parity.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { buildEmpireModel, empireComposite, normScore } =
  await import('../src/app/datasets/oecd-macro/oecd-empire-model.js');
const page = await import('../src/app/datasets/global-empire-lighthouse/empire-rankings-model.js');
const { readAllRows, EmpireReadError } = await import('../src/lib/empire/paged-read.js');
const { chooseSnapshotYear, candidatesFromRows } =
  await import('../src/lib/empire/snapshot-year.js');
const sync = await import('../src/lib/empire/sync.js');
const wb = await import('../src/lib/empire/sources/world-bank.js');
const insights = await import('../src/lib/ezana-api/insights/lighthouse.js');
const { empireDossier } = await import('../src/lib/sonar/empire-dossier.js');
const { empireWarnings } = await import('../src/lib/health/empire-status.js');

/* ── 1. Registry migration ─────────────────────────────────────────────── */

const MIGRATION = readFileSync(
  new URL('../supabase/migrations/20261219100000_empire_worldwide_registry.sql', import.meta.url),
  'utf8',
);
const ROW =
  /^ {2}\('([A-Z]{3})', '((?:[^']|'')*)', (null|'[^']*'), '([^']*)', (null|'[A-Z]{2}'), (null|'[A-Z]{3}'), (null|\d+), '([^']*)', '([^']*)', '([a-z_]+)', (true|false),/gm;
const registry = [...MIGRATION.matchAll(ROW)].map((m) => ({
  code: m[1],
  name: m[2].replace(/''/g, "'"),
  flag: m[3] === 'null' ? null : m[3].slice(1, -1),
  iso2: m[5] === 'null' ? null : m[5].slice(1, -1),
  isoAlpha3: m[6] === 'null' ? null : m[6].slice(1, -1),
  m49: m[7] === 'null' ? null : Number(m[7]),
  region: m[8],
  subregion: m[9],
  entityType: m[10],
  sovereign: m[11] === 'true',
}));

test('registry: 219 entities, 195 in the sovereign ranking, no aggregates', () => {
  assert.equal(registry.length, 219);
  const by = (t) =>
    registry
      .filter((r) => r.entityType === t)
      .map((r) => r.code)
      .sort();
  assert.equal(by('sovereign').length, 193);
  assert.deepEqual(by('observer_state'), ['PSE', 'VAT']);
  assert.deepEqual(by('special_status'), ['TWN', 'XKX']);
  assert.equal(by('territory').length, 22);
  assert.ok(by('territory').includes('HKG') && by('territory').includes('MAC'));
  assert.equal(registry.filter((r) => r.sovereign).length, 195);
  assert.equal(by('regional_aggregate').length, 0);
  assert.equal(new Set(registry.map((r) => r.code)).size, 219, 'codes are unique');
});

test('registry: representative countries are all present', () => {
  const codes = new Set(registry.map((r) => r.code));
  for (const c of 'USA CHN IND RUS CAN BRA IDN VNM PAK GHA TZA LUX ISL UZB COD FJI TWN'.split(' '))
    assert.ok(codes.has(c), `${c} registered`);
});

test('registry: no invented codes; M49 only where the UN lists the entity', () => {
  const get = (c) => registry.find((r) => r.code === c);
  assert.equal(get('XKX').isoAlpha3, null);
  assert.equal(get('XKX').iso2, null);
  assert.equal(get('CHI').isoAlpha3, null);
  assert.equal(get('TWN').m49, null);
  assert.equal(get('XKX').m49, null);
  assert.equal(get('USA').m49, 840);
  assert.equal(get('CHN').m49, 156);
  const m49 = registry.map((r) => r.m49).filter((v) => v != null);
  assert.equal(new Set(m49).size, m49.length, 'M49 codes are unique');
  for (const r of registry) {
    assert.ok(['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'].includes(r.region), r.code);
    assert.ok(r.subregion, r.code);
  }
});

test('registry: every row fills the NOT NULL columns (name, flag, region)', () => {
  // production empire_countries declares name, flag and region NOT NULL;
  // a null flag (Kosovo, Channel Islands) aborted the whole migration.
  for (const r of registry) {
    assert.ok(r.name, `${r.code} has a name`);
    assert.notEqual(r.flag, null, `${r.code} has a non-null flag`);
    assert.ok(r.region, `${r.code} has a region`);
  }
});

test('registry migration keeps existing rows and is idempotent', () => {
  assert.match(MIGRATION, /on conflict \(code\) do update set/);
  const set = MIGRATION.slice(MIGRATION.indexOf('on conflict (code) do update set'));
  const updateBlock = set.slice(0, set.indexOf(';'));
  for (const kept of ['name =', 'flag =', 'region =', 'economic_rank', 'included ='])
    assert.ok(!new RegExp(`^\\s+${kept}`, 'm').test(updateBlock), `${kept} is not overwritten`);
  assert.match(MIGRATION, /add column if not exists sovereign_ranking/);
  assert.match(MIGRATION, /refresh materialized view concurrently/);
});

/* ── 2. One score direction ────────────────────────────────────────────── */

/* The SQL view, in JS: min-max per (dimension, metric, year), inverted once
   where the metric map says so, weighted mean per (country, dimension). */
function viewScores(raw, map) {
  const out = [];
  const groups = new Map();
  for (const r of raw) {
    const k = `${r.dim}|${r.metric}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const per = new Map();
  for (const [k, rows] of groups) {
    const spec = map[k];
    const lo = Math.min(...rows.map((r) => r.v));
    const hi = Math.max(...rows.map((r) => r.v));
    for (const r of rows) {
      let s = hi === lo ? 50 : ((r.v - lo) / (hi - lo)) * 100;
      if (spec.invert) s = 100 - s;
      const key = `${r.iso}|${r.dim}`;
      if (!per.has(key)) per.set(key, { sum: 0, w: 0, iso: r.iso, dim: r.dim });
      const p = per.get(key);
      p.sum += s * spec.weight;
      p.w += spec.weight;
    }
  }
  for (const p of per.values()) out.push({ iso3: p.iso, dimensionId: p.dim, score: p.sum / p.w });
  return out;
}

const DIR_DIMS = [
  {
    id: 'debt_burden',
    name: 'Debt Burden',
    higher_is_better: false,
    display_order: 1,
    has_data: true,
  },
  {
    id: 'wealth_gaps',
    name: 'Wealth Gaps',
    higher_is_better: false,
    display_order: 17,
    has_data: true,
  },
  {
    id: 'internal_conflict',
    name: 'Internal Conflict',
    higher_is_better: false,
    display_order: 3,
    has_data: true,
  },
  {
    id: 'resource_efficiency',
    name: 'Resource Efficiency',
    higher_is_better: true,
    display_order: 13,
    has_data: true,
  },
];
const DIR_MAP = {
  'debt_burden|central_gov_debt_pct_gdp': { invert: true, weight: 1 },
  'wealth_gaps|gini_index': { invert: true, weight: 1 },
  'internal_conflict|conflict_intensity': { invert: true, weight: 1 },
  'resource_efficiency|energy_use_per_gdp': { invert: true, weight: 1 },
};
const RAW = [
  // HIGH: more debt, more inequality, more conflict, more energy per unit of GDP
  { iso: 'HIG', dim: 'debt_burden', metric: 'central_gov_debt_pct_gdp', v: 180 },
  { iso: 'LOW', dim: 'debt_burden', metric: 'central_gov_debt_pct_gdp', v: 30 },
  { iso: 'HIG', dim: 'wealth_gaps', metric: 'gini_index', v: 55 },
  { iso: 'LOW', dim: 'wealth_gaps', metric: 'gini_index', v: 25 },
  { iso: 'HIG', dim: 'internal_conflict', metric: 'conflict_intensity', v: 9 },
  { iso: 'LOW', dim: 'internal_conflict', metric: 'conflict_intensity', v: 1 },
  { iso: 'HIG', dim: 'resource_efficiency', metric: 'energy_use_per_gdp', v: 300 },
  { iso: 'LOW', dim: 'resource_efficiency', metric: 'energy_use_per_gdp', v: 80 },
];
const dirModel = buildEmpireModel({
  year: 2024,
  dimensions: DIR_DIMS,
  countries: [
    { code: 'HIG', name: 'High', sovereignRanking: true },
    { code: 'LOW', name: 'Low', sovereignRanking: true },
  ],
  scores: viewScores(RAW, DIR_MAP),
});

for (const [dim, what] of [
  ['debt_burden', 'higher debt'],
  ['wealth_gaps', 'higher inequality'],
  ['internal_conflict', 'higher conflict intensity'],
  ['resource_efficiency', 'lower resource efficiency (more energy per unit of GDP)'],
]) {
  test(`direction: ${what} never improves the ${dim} strength score`, () => {
    const d = DIR_DIMS.find((x) => x.id === dim);
    const hig = normScore(d, dirModel.scoreMap.get('HIG').get(dim));
    const low = normScore(d, dirModel.scoreMap.get('LOW').get(dim));
    assert.ok(low > hig, `${dim}: LOW ${low} should beat HIG ${hig}`);
    const table = page.dimensionTableRows(dirModel, d);
    assert.equal(table[0].iso, 'LOW');
  });
}

test('direction: normScore only scales, it never inverts', () => {
  assert.equal(normScore({ higher_is_better: false }, 80), 0.8);
  assert.equal(normScore({ higher_is_better: true }, 80), 0.8);
  assert.equal(normScore(null, null), null);
});

/* ── 3. Complete paged reads ───────────────────────────────────────────── */

/** A PostgREST stand-in: filters, order, range, a 1,000-row cap, counts. */
function fakeSupabase(tables, { cap = 1000, failPage = null, shrinkAfterCount = 0 } = {}) {
  let pageCalls = 0;
  const api = {
    pageCalls: () => pageCalls,
    from(table) {
      const all = tables[table] || [];
      const state = { filters: [], orders: [], head: false, count: null, range: null };
      const q = {
        select(_cols, opts = {}) {
          state.head = !!opts.head;
          state.count = opts.count || null;
          return q;
        },
        eq: (c, v) => (state.filters.push((r) => r[c] === v), q),
        neq: (c, v) => (state.filters.push((r) => r[c] !== v), q),
        gte: (c, v) => (state.filters.push((r) => r[c] >= v), q),
        lte: (c, v) => (state.filters.push((r) => r[c] <= v), q),
        in: (c, v) => (state.filters.push((r) => v.includes(r[c])), q),
        not: (c, _op, _v) => (state.filters.push((r) => r[c] != null), q),
        order: (c) => (state.orders.push(c), q),
        range: (a, b) => ((state.range = [a, b]), q),
        then(resolve, reject) {
          try {
            let rows = all.filter((r) => state.filters.every((f) => f(r)));
            if (state.head) {
              resolve({ data: null, count: rows.length, error: null });
              return;
            }
            pageCalls += 1;
            if (failPage != null && pageCalls === failPage) {
              resolve({ data: null, error: { message: 'boom' } });
              return;
            }
            rows = [...rows].sort((x, y) => {
              for (const o of state.orders) {
                if (x[o] < y[o]) return -1;
                if (x[o] > y[o]) return 1;
              }
              return 0;
            });
            if (shrinkAfterCount) rows = rows.slice(0, rows.length - shrinkAfterCount);
            const [a, b] = state.range || [0, rows.length - 1];
            resolve({ data: rows.slice(a, Math.min(b + 1, a + cap)), error: null });
          } catch (e) {
            reject(e);
          }
        },
      };
      return q;
    },
  };
  return api;
}

const codesN = (n) =>
  Array.from({ length: n }, (_, i) => `C${String(i).padStart(2, '0')}`.padEnd(3, 'X').slice(0, 3));

function scoreRows(countries, dims, years) {
  const rows = [];
  for (const y of years)
    for (const c of countries)
      for (let d = 0; d < dims; d += 1)
        rows.push({
          year: y,
          country_iso3: c,
          dimension_id: `d${String(d).padStart(2, '0')}`,
          score: 50,
        });
  return rows;
}

test('paged read: 195 countries x 18 dimensions (3,510 rows) arrive complete, no duplicates', async () => {
  const countries = Array.from({ length: 195 }, (_, i) => `K${String(i).padStart(3, '0')}`);
  const rows = scoreRows(countries, 18, [2024]);
  const sb = fakeSupabase({ mat: rows });
  /* The bug: one select with a big .limit() returns the 1,000-row cap. */
  const capped = await sb.from('mat').select('*').eq('year', 2024).range(0, 39999);
  assert.equal(capped.data.length, 1000);
  const got = await readAllRows(sb, 'mat', '*', (q) =>
    q.eq('year', 2024).order('country_iso3').order('dimension_id'),
  );
  assert.equal(got.length, 3510);
  assert.equal(new Set(got.map((r) => `${r.country_iso3}|${r.dimension_id}`)).size, 3510);
});

test('paged read: more than 40,000 historical rows arrive complete and in order', async () => {
  const countries = Array.from({ length: 219 }, (_, i) => `H${String(i).padStart(3, '0')}`);
  const rows = scoreRows(
    countries,
    18,
    [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029],
  );
  assert.ok(rows.length > 40000);
  const sb = fakeSupabase({ raw: rows });
  const got = await readAllRows(
    sb,
    'raw',
    '*',
    (q) => q.order('country_iso3').order('dimension_id').order('year'),
    { maxRows: 60000 },
  );
  assert.equal(got.length, rows.length);
  for (let i = 1; i < got.length; i += 1) {
    const a = got[i - 1];
    const b = got[i];
    assert.ok(
      a.country_iso3 < b.country_iso3 ||
        (a.country_iso3 === b.country_iso3 &&
          (a.dimension_id < b.dimension_id ||
            (a.dimension_id === b.dimension_id && a.year < b.year))),
      'stable order',
    );
  }
});

test('paged read: a failed page, an oversized read or a short total throws, never truncates', async () => {
  const rows = scoreRows(
    ['AAA', 'BBB'],
    18,
    Array.from({ length: 40 }, (_, i) => 1990 + i),
  );
  await assert.rejects(
    readAllRows(fakeSupabase({ t: rows }, { failPage: 2 }), 't', '*', (q) => q.order('year')),
    (e) => e instanceof EmpireReadError && e.code === 'page_failed',
  );
  await assert.rejects(
    readAllRows(fakeSupabase({ t: rows }), 't', '*', (q) => q.order('year'), { maxRows: 100 }),
    (e) => e.code === 'too_many_rows',
  );
  await assert.rejects(
    readAllRows(fakeSupabase({ t: rows }, { shrinkAfterCount: 5 }), 't', '*', (q) =>
      q.order('year'),
    ),
    (e) => e.code === 'incomplete',
  );
});

/* ── 4. Reporting year ─────────────────────────────────────────────────── */

/* Production on Dec 19, 2026 (empire_snapshot_candidates, read-only). */
const PROD = [
  { year: 2025, live_dims: 9, countries_scored: 60, eligible: 9, score_rows: 335 },
  { year: 2024, live_dims: 11, countries_scored: 60, eligible: 59, score_rows: 563 },
  { year: 2023, live_dims: 11, countries_scored: 60, eligible: 60, score_rows: 599 },
  { year: 2022, live_dims: 11, countries_scored: 60, eligible: 60, score_rows: 612 },
];

test('year: the sparse newest year is skipped for the newest year with full coverage', () => {
  const p = chooseSnapshotYear(PROD);
  assert.equal(p.year, 2024);
  assert.equal(p.newestYear, 2025);
  assert.deepEqual(p.skipped, [2025]);
  assert.equal(p.policy, 'coverage-v2');
});

test('year: a full newest year is used; with no qualifying year, the most eligible wins', () => {
  assert.equal(chooseSnapshotYear([{ ...PROD[1], year: 2026 }, ...PROD.slice(1)]).year, 2026);
  const p = chooseSnapshotYear([
    { year: 2025, live_dims: 11, eligible: 10 },
    { year: 2024, live_dims: 9, eligible: 40 },
    { year: 2023, live_dims: 10, eligible: 40 },
  ]);
  assert.equal(p.year, 2024);
  assert.match(p.reason, /most eligible/);
  assert.equal(chooseSnapshotYear([]), null);
});

test('year: candidates from score rows match the RPC shape and arithmetic', () => {
  const rows = [];
  for (const iso of ['A', 'B', 'C'])
    for (const d of ['x', 'y', 'z']) rows.push({ year: 2024, country_iso3: iso, dimension_id: d });
  rows.push({ year: 2025, country_iso3: 'A', dimension_id: 'x' });
  /* A fixed 3-dimension set: 70% = 3 of 3. Only A, B count as sovereign. */
  const c = candidatesFromRows(rows, { dims: ['x', 'y', 'z'], sovereign: new Set(['A', 'B']) });
  assert.deepEqual(c, [
    { year: 2025, dims_live: 1, countries_scored: 1, eligible_all: 0, eligible_sovereign: 0, score_rows: 1 },
    { year: 2024, dims_live: 3, countries_scored: 3, eligible_all: 3, eligible_sovereign: 2, score_rows: 9 },
  ]);
});

/* ── 5. Visibility: registered, scored, ranked ─────────────────────────── */

const VIS_DIMS = ['a', 'b', 'c', 'd'].map((id, i) => ({
  id,
  name: id.toUpperCase(),
  category: 'Economic',
  higher_is_better: true,
  display_order: i + 1,
  has_data: true,
}));
const VIS = {
  year: 2024,
  dimensions: VIS_DIMS,
  countries: [
    { code: 'USA', name: 'United States', sovereignRanking: true, entityType: 'sovereign' },
    { code: 'GHA', name: 'Ghana', sovereignRanking: true, entityType: 'sovereign' },
    { code: 'FJI', name: 'Fiji', sovereignRanking: true, entityType: 'sovereign' },
    { code: 'HKG', name: 'Hong Kong', sovereignRanking: false, entityType: 'territory' },
    { code: 'TWN', name: 'Taiwan', sovereignRanking: false, entityType: 'special_status' },
    { code: 'VAT', name: 'Holy See', sovereignRanking: true, entityType: 'observer_state' },
  ],
  scores: [
    ...['a', 'b', 'c', 'd'].map((d) => ({ iso3: 'USA', dimensionId: d, score: 90 })),
    ...['a', 'b', 'c'].map((d) => ({ iso3: 'GHA', dimensionId: d, score: 40 })),
    { iso3: 'FJI', dimensionId: 'a', score: 60 },
    ...['a', 'b', 'c', 'd'].map((d) => ({ iso3: 'HKG', dimensionId: d, score: 95 })),
  ],
};
const vis = buildEmpireModel(VIS);

test('visibility: every registered country is in the model, scored or not', () => {
  assert.equal(vis.countries.length, 6);
  assert.equal(vis.scoredCountries.length, 4);
  assert.ok(vis.countries.some((c) => c.iso === 'TWN' && !c.scored));
});

test('visibility: the composite ranks sovereign entities meeting 70% only', () => {
  const comp = empireComposite(vis, vis.liveDims, 'sovereign').map((c) => c.iso);
  assert.deepEqual(comp, ['USA', 'GHA']);
  assert.ok(!comp.includes('HKG'), 'a territory never enters the sovereign composite');
});

test('visibility: unranked rows stay in the table with the reason', () => {
  const rows = page.compositeTableRows(vis, 'sovereign');
  assert.equal(rows.length, 6, 'no registered country is dropped');
  const why = Object.fromEntries(rows.map((r) => [r.iso, r.unranked]));
  assert.equal(why.USA, null);
  assert.equal(why.HKG, 'not_sovereign');
  assert.equal(why.FJI, 'coverage');
  assert.equal(why.TWN, 'no_data');
  assert.equal(why.VAT, 'no_data');
});

test('visibility: a country with no observations still gets a profile, all N/A', () => {
  const p = page.countryProfile(vis, 'TWN', 'sovereign');
  assert.ok(p);
  assert.equal(p.rank, null);
  assert.equal(p.present, 0);
  assert.equal(p.unranked, 'no_data');
  assert.equal(page.countryProfile(vis, 'NOPE'), null);
  /* per-dimension tables still rank the territory */
  assert.equal(page.dimensionTableRows(vis, VIS_DIMS[0])[0].iso, 'HKG');
});

test('ties: equal composites order by name, equal dimension scores share a rank', () => {
  const m = buildEmpireModel({
    year: 2024,
    dimensions: VIS_DIMS.slice(0, 1),
    countries: [
      { code: 'ZZZ', name: 'Zed', sovereignRanking: true },
      { code: 'AAA', name: 'Ay', sovereignRanking: true },
    ],
    scores: [
      { iso3: 'ZZZ', dimensionId: 'a', score: 70 },
      { iso3: 'AAA', dimensionId: 'a', score: 70 },
    ],
  });
  assert.deepEqual(
    empireComposite(m, m.liveDims).map((c) => c.iso),
    ['AAA', 'ZZZ'],
  );
  assert.deepEqual(
    page.dimensionTableRows(m, VIS_DIMS[0]).map((r) => r.rank),
    [1, 1],
  );
});

test('scopes: bloc filters keep every member present in the rows', () => {
  const rows = page.compositeTableRows(vis);
  const g20 = page.applyScope(rows, 'g20').map((r) => r.iso);
  assert.deepEqual(g20, ['USA']);
});

/* ── 6. Sync ───────────────────────────────────────────────────────────── */

test('sync: a metric mapped to two dimensions feeds both (the old map kept one)', () => {
  const map = [
    { metric_id: 'gdp', source: 'world_bank', dimension_id: 'economic_output' },
    { metric_id: 'gdp', source: 'world_bank', dimension_id: 'markets' },
    { metric_id: 'gini', source: 'world_bank', dimension_id: 'wealth_gaps' },
    { metric_id: 'x', source: 'placeholder', dimension_id: 'rule_of_law' },
  ];
  const by = sync.dimensionsByMetric(map, 'world_bank');
  assert.deepEqual(by.get('gdp'), ['economic_output', 'markets']);
  assert.equal(by.has('x'), false);
  const rows = sync.toRawRows(
    [
      { countryIso3: 'USA', metricId: 'gdp', year: 2024, rawValue: 1 },
      { countryIso3: 'USA', metricId: 'gdp', year: 2024, rawValue: 1 }, // duplicate
      { countryIso3: 'USA', metricId: 'gini', year: 2024, rawValue: 40 },
    ],
    by,
    'world_bank',
  );
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.dimension_id).sort(), [
    'economic_output',
    'markets',
    'wealth_gaps',
  ]);
});

test('sync: run status is complete only when every indicator completed', () => {
  assert.equal(
    sync.runStatus([{ complete: true }, { complete: true, unavailable: true }]),
    'complete',
  );
  assert.equal(
    sync.runStatus([
      { complete: true, rows: 5 },
      { complete: false, rows: 0 },
    ]),
    'partial',
  );
  assert.equal(sync.runStatus([{ complete: false, rows: 0, error: 'x' }]), 'failed');
  assert.deepEqual(sync.orderByCheckpoint(['a', 'b', 'c'], ['c', 'zz']), ['c', 'a', 'b']);
  assert.deepEqual(Object.keys(sync.MACRO_REUSE).sort(), [
    'gdp_current_usd',
    'gdp_growth_annual',
    'gdp_per_capita_ppp',
    'gdp_ppp_current',
  ]);
});

/* ── 7. World Bank fetcher ─────────────────────────────────────────────── */

const codes = new Set(['USA', 'GHA', 'FJI']);
const obs = (iso, date, value) => ({ countryiso3code: iso, date: String(date), value });

test('world bank: walks every page, drops aggregates and unregistered codes', async () => {
  const pages = {
    1: [
      { page: 1, pages: 2, total: 4 },
      [obs('USA', 2024, 1), obs('WLD', 2024, 9), obs('EUU', 2024, 9)],
    ],
    2: [{ page: 2, pages: 2, total: 4 }, [obs('GHA', 2024, 2), obs('FJI', 2023, null)]],
  };
  const fake = async (url) => pages[Number(new URL(url).searchParams.get('page'))];
  const { observations, result } = await wb.fetchIndicator('gdp_current_usd', {
    codes,
    yearStart: 2020,
    yearEnd: 2024,
    fetchJsonImpl: fake,
  });
  assert.equal(result.complete, true);
  assert.equal(result.pagesRead, 2);
  assert.deepEqual(
    observations.map((o) => o.countryIso3),
    ['USA', 'GHA'],
  );
  assert.equal(result.countries, 2);
});

test('world bank: a failed page is a partial result, never reported complete', async () => {
  const fake = async (url) => {
    if (new URL(url).searchParams.get('page') === '2') throw new Error('api.worldbank.org 503');
    return [{ page: 1, pages: 3 }, [obs('USA', 2024, 1)]];
  };
  const { observations, result } = await wb.fetchIndicator('gdp_current_usd', {
    codes,
    yearStart: 2020,
    yearEnd: 2024,
    fetchJsonImpl: fake,
  });
  assert.equal(result.complete, false);
  assert.match(result.error, /503/);
  assert.equal(observations.length, 1, 'rows already read are kept, flagged partial');
});

test('world bank: a retired series is unavailable, a malformed body is an error', async () => {
  const retired = await wb.fetchIndicator('co2_emissions_per_gdp', {
    codes,
    yearStart: 2020,
    yearEnd: 2024,
    fetchJsonImpl: async () => [
      {
        message: [
          { id: '120', key: 'Invalid value', value: 'The provided parameter value is not valid' },
        ],
      },
    ],
  });
  assert.equal(retired.result.complete, true);
  assert.equal(retired.result.unavailable, true);
  const bad = await wb.fetchIndicator('gdp_current_usd', {
    codes,
    yearStart: 2020,
    yearEnd: 2024,
    fetchJsonImpl: async () => ({ not: 'an array' }),
  });
  assert.equal(bad.result.complete, false);
  assert.match(bad.result.error, /not an array/);
});

test('world bank: indicators past the time budget are deferred, not dropped', async () => {
  const out = await wb.fetchIndicators(['gdp_current_usd', 'gini_index'], {
    codes,
    yearStart: 2020,
    yearEnd: 2024,
    deadline: Date.now() - 1,
    fetchJsonImpl: async () => [{ pages: 1 }, []],
  });
  assert.equal(out.results.length, 2);
  assert.ok(out.results.every((r) => r.deferred && !r.complete));
});

/* ── 8. Cross-surface parity ───────────────────────────────────────────── */

test('parity: page, Ezana API and Sonar dossier give the same rank and score', () => {
  const rows = page.compositeTableRows(vis).filter((r) => r.rank != null);
  const api = insights.empireRankings(vis);
  for (const r of rows) {
    const a = api.find((x) => x.iso3 === r.iso);
    assert.equal(a.rank, r.rank, `${r.iso} API rank`);
    assert.equal(a.composite, r.composite, `${r.iso} API composite`);
    const d = empireDossier(vis, { iso3: r.iso });
    assert.equal(d.rank, r.rank, `${r.iso} dossier rank`);
    assert.equal(d.composite, r.composite, `${r.iso} dossier composite`);
    const p = page.countryProfile(vis, r.iso);
    assert.equal(p.rank, r.rank);
  }
  for (const dim of vis.liveDims) {
    const t = page.dimensionTableRows(vis, dim);
    const a = insights.empireDimension(vis, dim.id).rows;
    assert.deepEqual(
      a.map((x) => [x.iso3, x.rank, x.score]),
      t.map((x) => [x.iso, x.rank, x.score]),
    );
  }
});

/* ── 9. Monitoring ─────────────────────────────────────────────────────── */

test('monitoring: warnings name the registry, coverage drops and sync state', () => {
  const now = new Date('2026-12-19T00:00:00Z');
  const w = empireWarnings(
    {
      classified: null,
      eligible: 9,
      snapshotYear: 2025,
      newestYear: 2025,
      lastSync: { status: 'partial', at: '2026-12-15' },
      lastComplete: null,
    },
    now,
  );
  assert.ok(w.some((x) => /registry not applied/.test(x)));
  assert.ok(w.some((x) => /coverage dropped: 9/.test(x)));
  assert.ok(w.some((x) => /partial/.test(x)));
  assert.ok(w.some((x) => /No complete Empire sync/.test(x)));
  assert.deepEqual(
    empireWarnings(
      {
        classified: 219,
        eligible: 150,
        snapshotYear: 2024,
        newestYear: 2025,
        lastSync: { status: 'ok' },
        lastComplete: '2026-12-15',
      },
      now,
    ),
    [],
  );
});
