/**
 * Global Power Rankings phase 1B + 2 (Dec 19, 2026): ranking populations,
 * the fixed dimension set, the coverage-v2 year policy at worldwide scale,
 * the publication boundary, WGI ingestion (shadow), the Market Analysis
 * power-layer mapping, cross-surface parity and the migration's security.
 * Pure: no network, no database (fakes stand in for both).
 *
 *   npm run test:empire
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  parseScope,
  inScope,
  scopeOptions,
  scopeLabel,
  dimensionScopeFor,
  SCOPE_LABEL,
  SCOPE_NOTE,
} from '../src/lib/empire/scopes.js';
import { DIMENSION_SET, MIN_DIMENSIONS, DIMENSION_SET_VERSION } from '../src/lib/empire/dimension-set.js';
import { chooseSnapshotYear, candidatesFromRows } from '../src/lib/empire/snapshot-year.js';
import {
  validateSnapshot,
  stageAndPublish,
  METHODOLOGY_VERSION,
  PUBLISH_GATES,
} from '../src/lib/empire/snapshot-publish.js';
import {
  estimateRows,
  valueRows,
  resolveSeries,
  ingestWgi,
  WGI_SERIES,
  WGI_INDICATOR_IDS,
  WGI_CI_Z,
} from '../src/lib/empire/wgi.js';
import { powerLayerScores, EMPIRE_POWER_LAYERS } from '../src/lib/empire/power-layers.js';
import {
  buildEmpireModel,
  empireComposite,
  empireRankWithin,
} from '../src/app/datasets/oecd-macro/oecd-empire-model.js';
import {
  compositeTableRows,
  countryProfile,
  dimensionTableRows,
  unrankedReason,
} from '../src/app/datasets/global-empire-lighthouse/empire-rankings-model.js';
import { empireRankings, empireCountry } from '../src/lib/ezana-api/insights/lighthouse.js';
import { empireDossier } from '../src/lib/sonar/empire-dossier.js';
import { UI_DIMENSION_TO_ID } from '../src/lib/empire-dimension-groups.js';

const MIGRATION = readFileSync(
  new URL('../supabase/migrations/20261219150000_empire_snapshots_and_indicators.sql', import.meta.url),
  'utf8',
);

/* ── fixture: an 11-dimension snapshot over sovereign states, separately
   reported economies and a territory ─────────────────────────────────── */

const DIMS = DIMENSION_SET.map((id, i) => ({
  id,
  name: id === 'expected_growth' ? 'Real Economic Growth' : id,
  category: 'Economic',
  higher_is_better: !['debt_burden', 'wealth_gaps'].includes(id),
  display_order: i + 1,
  has_data: true,
}));
const META = [
  // code, sovereign, entityType, region, blocs, iso2
  ['USA', true, 'sovereign', 'Americas', ['G7', 'G20', 'NATO', 'OECD'], 'US'],
  ['CHN', true, 'sovereign', 'Asia', ['G20', 'BRICS'], 'CN'],
  ['DEU', true, 'sovereign', 'Europe', ['G7', 'G20', 'EU', 'NATO', 'OECD'], 'DE'],
  ['NGA', true, 'sovereign', 'Africa', [], 'NG'],
  ['FJI', true, 'sovereign', 'Oceania', [], 'FJ'],
  ['TWN', false, 'special_status', 'Asia', [], 'TW'],
  ['HKG', false, 'territory', 'Asia', [], 'HK'],
  ['XKX', false, 'special_status', 'Europe', [], null],
  ['VAT', true, 'observer_state', 'Europe', [], 'VA'],
];
/* Scores: a strict per-dimension order so ranks are easy to reason about.
   FJI has 7 of 11 (below the 8-dimension bar); VAT has none. */
const ORDER = ['TWN', 'USA', 'DEU', 'HKG', 'CHN', 'XKX', 'NGA', 'FJI'];
const SCORES = [];
for (const d of DIMENSION_SET) {
  ORDER.forEach((iso, i) => {
    if (iso === 'FJI' && DIMENSION_SET.indexOf(d) >= 7) return;
    SCORES.push({ iso3: iso, dimensionId: d, score: 90 - i * 10, contributing: 1 });
  });
}
const SNAP = {
  year: 2024,
  yearPolicy: { policy: 'coverage-v2', reason: 'test', newestYear: 2025, skipped: [2025] },
  methodology: { version: METHODOLOGY_VERSION, minDimensions: MIN_DIMENSIONS, dimensionSetVersion: DIMENSION_SET_VERSION },
  snapshot: { id: 7, observationYear: 2024, methodologyVersion: METHODOLOGY_VERSION },
  dimensionSet: [...DIMENSION_SET],
  dimensions: DIMS,
  scores: SCORES,
  countries: META.map(([code, sov, entityType, region, blocs, iso2]) => ({
    code,
    name: code,
    iso2,
    entityType,
    sovereignRanking: sov,
    region,
    blocs,
    altNames: code === 'TWN' ? ['Chinese Taipei'] : [],
  })),
};
const model = buildEmpireModel(SNAP);

/* ── 1. ranking populations ─────────────────────────────────────────── */

test('scopes: parsing is strict and case-tolerant; junk is rejected', () => {
  assert.equal(parseScope('').id, 'all'); // approved default (Dec 19, 2026)
  assert.equal(parseScope('all').id, 'all');
  assert.equal(parseScope('region:africa').id, 'region:Africa');
  assert.equal(parseScope('bloc:g20').id, 'bloc:G20');
  assert.deepEqual(parseScope('custom:usa, chn,xx,USA').codes, ['USA', 'CHN']);
  assert.equal(parseScope('region:atlantis'), null);
  assert.equal(parseScope('bloc:nope'), null);
  assert.equal(parseScope('custom:'), null);
  assert.equal(parseScope('drop table'), null);
  assert.equal(parseScope(`custom:${Array.from({ length: 60 }, (_, i) => `A${String(i).padStart(2, '0')}`.slice(0, 3).replace(/\d/g, 'Q')).join(',')}`).codes.length <= 40, true);
});

test('scopes: membership follows the registry; aggregates are never in any scope', () => {
  const meta = new Map(SNAP.countries.map((c) => [c.code, c]));
  const members = (s) => [...meta.keys()].filter((c) => inScope(s, c, meta.get(c)));
  assert.deepEqual(members('sovereign'), ['USA', 'CHN', 'DEU', 'NGA', 'FJI', 'VAT']);
  assert.deepEqual(members('other'), ['TWN', 'HKG', 'XKX']);
  assert.equal(members('all').length, 9);
  assert.deepEqual(members('region:Asia'), ['CHN', 'TWN', 'HKG']);
  assert.deepEqual(members('bloc:G7'), ['USA', 'DEU']);
  assert.deepEqual(members('custom:TWN,USA'), ['USA', 'TWN']);
  assert.equal(inScope('all', 'EUR', { entityType: 'regional_aggregate' }), false);
  const opts = scopeOptions(meta);
  assert.ok(opts.some((o) => o.id === 'other' && o.count === 3));
  assert.ok(!opts.some((o) => o.id === 'region:Americas' && o.count === 0));
});

test('scopes: labels are neutral statistical classifications', () => {
  const copy = JSON.stringify({ SCOPE_LABEL, SCOPE_NOTE }).toLowerCase();
  for (const word of ['recogni', 'country status', 'legitimate', 'disputed', 'province of'])
    assert.ok(!copy.includes(word), word);
  assert.equal(scopeLabel('other'), 'Other economies');
  assert.equal(dimensionScopeFor('sovereign'), 'all');
  assert.equal(dimensionScopeFor('region:Asia'), 'region:Asia');
});

test('scopes: scores never change with the population, only ranks do', () => {
  const sov = empireComposite(model, model.liveDims, 'sovereign');
  const all = empireComposite(model, model.liveDims, 'all');
  const other = empireComposite(model, model.liveDims, 'other');
  const usaSov = sov.find((c) => c.iso === 'USA');
  const usaAll = all.find((c) => c.iso === 'USA');
  assert.equal(usaSov.composite, usaAll.composite);
  assert.equal(sov.findIndex((c) => c.iso === 'USA') + 1, 1);
  assert.equal(all.findIndex((c) => c.iso === 'USA') + 1, 2); // Taiwan first among all
  assert.deepEqual(other.map((c) => c.iso), ['TWN', 'HKG', 'XKX']);
  assert.ok(!sov.some((c) => c.iso === 'TWN'));
  assert.equal(empireRankWithin(model, model.liveDims[0], 'USA', 'all').rank, 2);
  assert.equal(empireRankWithin(model, model.liveDims[0], 'USA', 'sovereign').rank, 1);
});

test('scopes: every registered entity stays discoverable with a reason', () => {
  assert.equal(compositeTableRows(model).length, 9); // default: all economies
  const rows = compositeTableRows(model, 'sovereign');
  assert.equal(rows.length, 9); // the sovereign view also lists every registered entity
  const by = Object.fromEntries(rows.map((r) => [r.iso, r]));
  assert.equal(by.TWN.unranked, 'not_sovereign');
  assert.equal(by.FJI.unranked, 'coverage'); // 7 of 11
  assert.equal(by.VAT.unranked, 'no_data');
  const asia = compositeTableRows(model, 'region:Asia');
  assert.deepEqual(asia.map((r) => r.iso), ['TWN', 'HKG', 'CHN']);
  assert.equal(unrankedReason(model, 'USA', 11, 'region:Asia'), 'not_in_scope');
  const p = countryProfile(model, 'TWN', 'sovereign');
  assert.equal(p.rank, null);
  assert.equal(p.unranked, 'not_sovereign');
  assert.equal(p.dims[0].rank, 1); // still ranked per dimension, across all economies
  assert.equal(countryProfile(model, 'TWN', 'all').rank, 1);
});

/* ── 2. the fixed dimension set ─────────────────────────────────────── */

test('dimension set: 11 dimensions, 8 needed, versioned', () => {
  assert.equal(DIMENSION_SET.length, 11);
  assert.equal(MIN_DIMENSIONS, 8);
  assert.equal(DIMENSION_SET_VERSION, 'dimension-set-v1');
  for (const pending of ['rule_of_law', 'internal_conflict', 'character_social_contracts'])
    assert.ok(!DIMENSION_SET.includes(pending), pending);
});

test('dimension set: a dimension missing everywhere does not lower the bar', () => {
  /* Wealth Gaps and Education have no data at all this year: under the old
     rule (70% of the dimensions with data = 7 of 9) a 7-dimension country
     qualified; against the fixed set it needs 8 of 11. */
  const gone = new Set(['wealth_gaps', 'education']);
  const sparse = {
    ...SNAP,
    dimensions: DIMS.map((d) => ({ ...d, has_data: !gone.has(d.id) })),
    scores: SCORES.filter((s) => !gone.has(s.dimensionId)).filter(
      (s) => !(s.iso3 === 'NGA' && ['trade', 'infrastructure'].includes(s.dimensionId)),
    ),
  };
  const m = buildEmpireModel(sparse);
  assert.equal(m.liveDims.length, 11); // the set, not the dimensions with data
  const ranked = empireComposite(m, m.liveDims, 'sovereign').map((c) => c.iso);
  assert.ok(!ranked.includes('NGA')); // 7 of 11
  assert.ok(ranked.includes('USA')); // 9 of 11
  const legacy = buildEmpireModel({ ...sparse, dimensionSet: undefined });
  assert.equal(legacy.liveDims.length, 9); // what the old rule saw
  assert.ok(empireComposite(legacy, legacy.liveDims, 'sovereign').some((c) => c.iso === 'NGA'));
});

/* ── 3. coverage-v2 year policy at worldwide scale ─────────────────────── */

/* Production on Dec 19, 2026 (60 scored), with the fixed set. */
const PROD_V2 = [
  { year: 2025, dims_live: 9, countries_scored: 60, eligible_all: 1, eligible_sovereign: 1 },
  { year: 2024, dims_live: 11, countries_scored: 60, eligible_all: 59, eligible_sovereign: 59 },
  { year: 2023, dims_live: 11, countries_scored: 60, eligible_all: 60, eligible_sovereign: 60 },
];

test('year v2: the sparse newest year is skipped (production numbers)', () => {
  const p = chooseSnapshotYear(PROD_V2);
  assert.equal(p.year, 2024);
  assert.equal(p.policy, 'coverage-v2');
  assert.deepEqual(p.skipped, [2025]);
  assert.equal(p.minDimensions, 8);
});

test('year v2: adding scored territories cannot move the sovereign year', () => {
  /* 22 territories reported in 2025 inflate eligible_all but not the
     sovereign count, so 2025 is still not chosen. */
  const withTerritories = PROD_V2.map((c) =>
    c.year === 2025 ? { ...c, eligible_all: 23, countries_scored: 82 } : c,
  );
  assert.equal(chooseSnapshotYear(withTerritories).year, 2024);
});

test('year v2: registered entities without provider data do not distort the choice', () => {
  /* 159 newly registered entities with no rows add nothing to any count. */
  const rows = [];
  for (const iso of ['USA', 'CHN'])
    for (const d of DIMENSION_SET) rows.push({ year: 2024, country_iso3: iso, dimension_id: d });
  const c = candidatesFromRows(rows, { sovereign: new Set(['USA', 'CHN', 'GHA', 'TUV']) });
  assert.equal(c[0].countries_scored, 2);
  assert.equal(c[0].eligible_sovereign, 2);
});

test('year v2: a year needs every set dimension live', () => {
  const p = chooseSnapshotYear([
    { year: 2025, dims_live: 10, eligible_sovereign: 190 },
    { year: 2024, dims_live: 11, eligible_sovereign: 180 },
  ]);
  assert.equal(p.year, 2024);
});

/* ── 4. publication gates ───────────────────────────────────────────── */

const GOOD = {
  integrity: { score_rows: 1200, out_of_range: 0, null_scores: 0 },
  chosen: chooseSnapshotYear(PROD_V2),
  previous: { eligibleSovereign: 59, observationYear: 2024 },
  methodologyVersion: METHODOLOGY_VERSION,
};

test('publish gates: a complete, covered snapshot passes', () => {
  const v = validateSnapshot(GOOD);
  assert.equal(v.ok, true, JSON.stringify(v.checks.filter((c) => !c.ok)));
  assert.equal(v.eligibleSovereign, 59);
});

test('publish gates: every failure mode blocks publication', () => {
  const fails = (patch) => validateSnapshot({ ...GOOD, ...patch }).checks.filter((c) => !c.ok).map((c) => c.id);
  assert.deepEqual(fails({ complete: false }), ['ingestion_complete']);
  assert.deepEqual(fails({ integrity: { score_rows: 10, out_of_range: 1, null_scores: 0 } }), ['integrity']);
  assert.deepEqual(fails({ previous: { eligibleSovereign: 190, observationYear: 2024 } }), ['no_coverage_regression']);
  assert.deepEqual(fails({ previous: { eligibleSovereign: 59, observationYear: 2025 } }), ['year_not_older']);
  assert.deepEqual(fails({ methodologyVersion: 'empire-v0' }), ['methodology']);
  const thin = chooseSnapshotYear([{ year: 2024, dims_live: 11, eligible_sovereign: 30 }]);
  assert.ok(fails({ chosen: thin, previous: null }).includes('min_sovereign_eligible'));
  assert.equal(PUBLISH_GATES.minSovereignEligible, 50);
});

function fakeSupabase({ coverage, staged, published = null, publishError = null }) {
  const calls = [];
  return {
    calls,
    rpc: async (name, args) => {
      calls.push(name);
      if (name === 'empire_year_coverage') return { data: coverage, error: null };
      if (name === 'empire_stage_snapshot') return { data: staged, error: null };
      if (name === 'empire_publish_snapshot') return { data: { published: staged.id }, error: publishError };
      if (name === 'empire_reject_snapshot') return { data: null, error: null, args };
      return { data: null, error: { message: `unexpected ${name}` } };
    },
    from: () => {
      const q = {
        select: () => q,
        eq: () => q,
        limit: async () => ({ data: published ? [published] : [], error: null }),
      };
      return q;
    },
  };
}

test('publication boundary: a passing snapshot is published', async () => {
  const sb = fakeSupabase({
    coverage: PROD_V2,
    staged: { id: 12, score_rows: 900, out_of_range: 0, null_scores: 0 },
    published: { id: 11, observation_year: 2024, validation: { eligibleSovereign: 59 } },
  });
  const out = await stageAndPublish(sb, {});
  assert.equal(out.published, true);
  assert.deepEqual(sb.calls, ['empire_year_coverage', 'empire_stage_snapshot', 'empire_publish_snapshot']);
});

test('publication boundary: a regressing snapshot is rejected and the old one stays', async () => {
  const sb = fakeSupabase({
    coverage: PROD_V2.map((c) => (c.year === 2024 ? { ...c, eligible_sovereign: 20 } : { ...c, eligible_sovereign: 20 })),
    staged: { id: 13, score_rows: 900, out_of_range: 0, null_scores: 0 },
    published: { id: 11, observation_year: 2024, validation: { eligibleSovereign: 59 } },
  });
  const out = await stageAndPublish(sb, {});
  assert.equal(out.published, false);
  assert.ok(sb.calls.includes('empire_reject_snapshot'));
  assert.ok(!sb.calls.includes('empire_publish_snapshot'));
});

test('publication boundary: an incomplete ingestion is never published', async () => {
  const sb = fakeSupabase({
    coverage: PROD_V2,
    staged: { id: 14, score_rows: 900, out_of_range: 0, null_scores: 0 },
  });
  const out = await stageAndPublish(sb, { complete: false });
  assert.equal(out.published, false);
  assert.ok(!sb.calls.includes('empire_publish_snapshot'));
});

/* ── 5. WGI (shadow) ────────────────────────────────────────────────── */

test('wgi: six concepts, estimate and 0-100 score each, 2025-revision codes first', () => {
  assert.deepEqual(Object.keys(WGI_SERIES), ['va', 'pv', 'ge', 'rq', 'rl', 'cc']);
  assert.equal(WGI_INDICATOR_IDS.length, 12);
  assert.equal(WGI_SERIES.rl.estimate.candidates[0], 'GOV_WGI_RL_EST');
  assert.equal(WGI_SERIES.rl.score.candidates[0], 'GOV_WGI_RL_SC');
  for (const id of WGI_INDICATOR_IDS) assert.match(MIGRATION, new RegExp(`'${id}'`));
});

test('wgi: uncertainty joins by country and year; bounds only with a standard error', () => {
  const est = [
    { countryIso3: 'USA', year: 2023, value: 1.2 },
    { countryIso3: 'USA', year: 2023, value: 1.2 }, // provider repeat
    { countryIso3: 'GHA', year: 2023, value: 0.1 },
  ];
  const rows = estimateRows('wgi_rl_est', est, [{ countryIso3: 'USA', year: 2023, value: 0.2 }], [
    { countryIso3: 'USA', year: 2023, value: 11 },
  ], 'r');
  assert.equal(rows.length, 2);
  const usa = rows.find((r) => r.country_iso3 === 'USA');
  assert.equal(usa.std_error, 0.2);
  assert.equal(usa.n_sources, 11);
  assert.ok(Math.abs(usa.lower_bound - (1.2 - WGI_CI_Z * 0.2)) < 1e-12);
  const gha = rows.find((r) => r.country_iso3 === 'GHA');
  assert.equal(gha.std_error, null);
  assert.equal(gha.lower_bound, null);
  assert.equal(valueRows('wgi_rl_sc', [{ countryIso3: 'USA', year: 2023, value: 88 }], 'r')[0].value, 88);
});

const page = (rows, lastupdated = '2025-12-15') => [{ page: 1, pages: 1, total: rows.length, lastupdated }, rows];
const obs = (iso, year, value) => ({ countryiso3code: iso, date: String(year), value, country: { id: iso.slice(0, 2) } });

test('wgi: a retired candidate code falls through to the next; the answering code is recorded', async () => {
  const fetchJsonImpl = async (url) => {
    if (url.includes('GOV_WGI_RL_EST')) return [{ message: [{ id: '120', key: 'Invalid value', value: 'The provided parameter value is not valid' }] }];
    if (url.includes('GOV_WGI_RL.EST')) return page([obs('USA', 2023, 1.4), obs('WLD', 2023, 0), obs('GHA', 2023, null)]);
    return page([]);
  };
  const out = await resolveSeries(WGI_SERIES.rl.estimate.candidates, {
    codes: new Set(['USA', 'GHA']),
    yearStart: 2020,
    yearEnd: 2024,
    fetchJsonImpl,
  });
  assert.equal(out.seriesId, 'GOV_WGI_RL.EST');
  assert.equal(out.observations.length, 1); // aggregate dropped, null never becomes 0
  assert.equal(out.result.lastUpdated, '2025-12-15');
  assert.match(fetchJsonImpl.toString(), /Invalid value/);
});

test('wgi: a transport failure stops the search (not evidence the code is wrong)', async () => {
  let n = 0;
  const out = await resolveSeries(['A', 'B'], {
    codes: new Set(['USA']),
    yearStart: 2020,
    yearEnd: 2024,
    fetchJsonImpl: async () => {
      n += 1;
      throw new Error('ETIMEDOUT');
    },
  });
  assert.equal(n, 1);
  assert.equal(out.seriesId, 'A');
  assert.match(out.result.error, /ETIMEDOUT/);
});

test('wgi: ingest dry run reports per indicator and never writes', async () => {
  const fetchJsonImpl = async (url) =>
    url.includes('_EST') || url.includes('_SC') ? page([obs('USA', 2023, 1)]) : [{ message: [{ key: 'Invalid value' }] }];
  const writes = [];
  const sb = { from: () => ({ upsert: async (r) => writes.push(r), update: () => ({ eq: async () => ({}) }) }) };
  const out = await ingestWgi(sb, { codes: new Set(['USA']), concepts: ['rl', 'cc'], fetchJsonImpl, dryRun: true });
  assert.equal(writes.length, 0);
  assert.equal(out.report.length, 2);
  assert.equal(out.report[0].estimate.seriesId, 'GOV_WGI_RL_EST');
  assert.equal(out.report[0].stdError.seriesId, null);
  assert.equal(out.complete, true);
});

test('wgi: stored in the shadow indicator store, never mapped into the composite', () => {
  assert.doesNotMatch(MIGRATION, /insert into public\.dimension_metric_map/i);
  assert.doesNotMatch(MIGRATION, /insert into public\.country_scores_raw/i);
  assert.match(MIGRATION, /status\s+text not null default 'shadow'/);
  assert.match(MIGRATION, /CC BY 4\.0/);
  assert.match(MIGRATION, /datacatalog\.worldbank\.org\/search\/dataset\/0038026/);
});

/* ── 6. Market Analysis power layers ─────────────────────────────────── */

test('power layers: only same-concept layers map, values equal the snapshot', () => {
  assert.deepEqual(Object.keys(EMPIRE_POWER_LAYERS).sort(), ['debt', 'economic', 'infrastructure', 'military', 'trade']);
  const { layers, names } = powerLayerScores(SNAP);
  const usaTrade = SCORES.find((s) => s.iso3 === 'USA' && s.dimensionId === 'trade').score;
  assert.equal(layers.trade.US, Math.round(usaTrade));
  assert.equal(layers.debt.US, Math.round(SCORES.find((s) => s.iso3 === 'USA' && s.dimensionId === 'debt_burden').score));
  assert.equal(names.TW, 'TWN');
  assert.ok(!('XK' in layers.trade)); // no ISO2 in the registry: not invented
  for (const unrelated of ['conflict', 'energy', 'governance', 'gdp', 'population']) assert.ok(!(unrelated in layers));
});

/* ── 7. cross-surface parity on one snapshot ─────────────────────────── */

test('parity: page, Ezana API and Sonar agree on score, rank, scope and year', () => {
  for (const scope of ['sovereign', 'all', 'region:Asia']) {
    const page = compositeTableRows(model, scope).filter((r) => r.rank != null);
    const api = empireRankings(model, scope);
    assert.deepEqual(
      page.map((r) => [r.iso, r.rank, r.composite]),
      api.map((r) => [r.iso3, r.rank, r.composite]),
      scope,
    );
    for (const iso of ['USA', 'TWN', 'CHN']) {
      const prof = countryProfile(model, iso, scope);
      const apiC = empireCountry(model, iso, scope);
      const sonar = empireDossier(model, { iso3: iso, name: iso }, scope);
      assert.equal(prof.rank, apiC.composite_rank, `${scope} ${iso} api`);
      if (sonar) assert.equal(sonar.rank ?? null, prof.rank, `${scope} ${iso} sonar`);
      const dimTable = dimensionTableRows(model, model.liveDims[0], dimensionScopeFor(scope));
      const inTable = dimTable.find((r) => r.iso === iso);
      const inProfile = prof.dims.find((d) => d.id === model.liveDims[0].id);
      if (inTable && prof.dimScope === dimensionScopeFor(scope))
        assert.equal(inProfile.rank, inTable.rank, `${scope} ${iso} dimension rank`);
    }
  }
  assert.equal(model.year, 2024);
  assert.equal(model.snapshot.id, 7);
  assert.equal(model.methodology.version, METHODOLOGY_VERSION);
});

/* ── 8. migration: security, idempotency, seed ───────────────────────── */

test('migration: new tables are server-only and functions are service-role only', () => {
  for (const t of [
    'empire_snapshots',
    'empire_snapshot_scores',
    'country_indicator_series',
    'country_indicator_observations',
    'country_indicator_revisions',
  ]) {
    assert.match(MIGRATION, new RegExp(`alter table public\\.${t} enable row level security`), t);
    assert.match(MIGRATION, new RegExp(`create table if not exists public\\.${t}`), t);
  }
  assert.doesNotMatch(MIGRATION, /create policy/i);
  assert.doesNotMatch(MIGRATION, /grant [a-z, ]+ to (anon|authenticated)/i);
  for (const fn of ['empire_stage_snapshot', 'empire_publish_snapshot', 'empire_reject_snapshot', 'empire_year_coverage'])
    assert.match(MIGRATION, new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to service_role;`), fn);
  assert.match(MIGRATION, /revoke all on public\.empire_country_coverage from anon, authenticated/);
});

test('migration: one published snapshot, guarded seed, revisions kept, rename', () => {
  assert.match(MIGRATION, /create unique index if not exists empire_snapshots_one_published[\s\S]*?where status = 'published'/);
  assert.match(MIGRATION, /if exists \(select 1 from empire_snapshots where status = 'published'\) then\s+return;/);
  assert.match(MIGRATION, /where b\.m > 0 and c\.eligible_sovereign >= ceil\(b\.m \* 0\.9\)/);
  assert.match(MIGRATION, /insert into country_indicator_revisions/);
  assert.match(MIGRATION, /set name = 'Real Economic Growth'/);
  assert.equal(UI_DIMENSION_TO_ID['Real Economic Growth'], 'expected_growth');
  assert.equal(UI_DIMENSION_TO_ID['Expected Growth'], 'expected_growth'); // old links still resolve
});

/* ── 9. shadow analysis (proposals only) ─────────────────────────────── */

import {
  correlationMatrix,
  governanceShadow,
  PROPOSED_GOVERNANCE_MAPPING,
} from '../src/lib/empire/shadow-analysis.js';

test('shadow: correlation matrix is pairwise-complete, symmetric and bounded', () => {
  const obs = [];
  ['A', 'B', 'C', 'D', 'E'].forEach((iso, i) => {
    obs.push({ iso3: iso, indicatorId: 'x', year: 2024, value: i });
    obs.push({ iso3: iso, indicatorId: 'y', year: 2024, value: i * 2 + 1 });
    if (iso !== 'E') obs.push({ iso3: iso, indicatorId: 'z', year: 2024, value: -i * i });
  });
  obs.push({ iso3: 'A', indicatorId: 'x', year: 2023, value: 99 }); // other year ignored
  const c = correlationMatrix(obs, ['x', 'y', 'z'], 2024);
  assert.ok(Math.abs(c.pearson[0][1] - 1) < 1e-12);
  assert.ok(Math.abs(c.spearman[0][2] + 1) < 1e-12);
  assert.equal(c.n[0][2], 4);
  assert.equal(c.pearson[1][2], c.pearson[2][1]);
});

test('shadow: proposed mapping never reuses an indicator or pairs an estimate with its score', () => {
  const used = Object.values(PROPOSED_GOVERNANCE_MAPPING).flat();
  assert.equal(new Set(used).size, used.length);
  assert.ok(used.every((id) => id.endsWith('_est')));
  assert.ok(!used.includes('wgi_pv_est')); // never the whole Internal Conflict dimension
});

test('shadow: governance dimensions are added without touching the published model', () => {
  const before = JSON.stringify([...model.scoreMap.get('USA')]);
  const obs = [];
  ORDER.forEach((iso, i) => {
    for (const id of ['wgi_rl_est', 'wgi_ge_est', 'wgi_cc_est'])
      obs.push({ iso3: iso, indicatorId: id, year: 2024, value: 2 - i * 0.5 });
  });
  const g = governanceShadow(model, obs, 2024, PROPOSED_GOVERNANCE_MAPPING, 'all');
  assert.deepEqual(g.added, ['rule_of_law', 'institutional_quality']);
  assert.ok(Math.abs(g.governanceWeight - 2 / 13) < 1e-12);
  assert.equal(JSON.stringify([...model.scoreMap.get('USA')]), before);
  assert.equal(model.liveDims.length, 11);
});

/* ── 10. Phase 2B shadow methods ─────────────────────────────────────── */

import {
  normalizeSeries,
  economicSplit,
  ECONOMIC_SPLIT,
  spearman,
} from '../src/lib/empire/shadow-analysis.js';

const SERIES = [
  { iso3: 'A', value: 1 },
  { iso3: 'B', value: 2 },
  { iso3: 'C', value: 3 },
  { iso3: 'D', value: 4 },
  { iso3: 'E', value: 5 },
  { iso3: 'T', value: 1000 }, // a territory outlier outside the reference
];

test('normalize: an outlier stretches min-max but not the reference winsorization', () => {
  const ref = new Set(['A', 'B', 'C', 'D', 'E']);
  const mm = normalizeSeries(SERIES, { method: 'minmax' });
  assert.ok(mm.get('E').score < 1); // squeezed by the outlier
  const w = normalizeSeries(SERIES, { method: 'winsor', reference: ref });
  assert.equal(w.get('T').score, 100);
  assert.equal(w.get('T').outside, true); // flagged, clamped, never above 100
  assert.ok(w.get('E').score > 95);
  assert.ok(Math.abs(w.get('C').score - 50) < 1e-9);
});

test('normalize: log only for positive values; percentile and inversion', () => {
  const lg = normalizeSeries([...SERIES, { iso3: 'Z', value: 0 }], { method: 'log_winsor' });
  assert.ok(!lg.has('Z')); // ln(0) has no score, it is not given one
  const p = normalizeSeries(SERIES, { method: 'percentile', reference: new Set(['A', 'B', 'C', 'D', 'E']) });
  assert.equal(p.get('E').score, 100);
  assert.equal(p.get('A').score, 20);
  const inv = normalizeSeries(SERIES.slice(0, 5), { method: 'minmax', invert: true });
  assert.equal(inv.get('A').score, 100);
  const fx = normalizeSeries(SERIES.slice(0, 5), { method: 'fixed', bounds: [0, 10] });
  assert.equal(fx.get('E').score, 50);
});

test('economic split: half weights keep economics at one dimension; every input required', () => {
  assert.equal(ECONOMIC_SPLIT.economic_scale.weight + ECONOMIC_SPLIT.economic_prosperity.weight, 1);
  const raw = [];
  ['US', 'SG', 'NG', 'XX'].forEach((iso, i) => {
    raw.push({ iso3: iso, metricId: 'gdp_current_usd', value: [28e12, 5e11, 2.5e11, 1e9][i] });
    if (iso !== 'XX') raw.push({ iso3: iso, metricId: 'gdp_ppp_current', value: [28e12, 9e11, 1.4e12, 2e9][i] });
    raw.push({ iso3: iso, metricId: 'gdp_per_capita_ppp', value: [86000, 150000, 6000, 3000][i] });
  });
  const s = economicSplit(raw, { method: 'minmax' });
  assert.ok(s.get('US').economic_scale > s.get('SG').economic_scale);
  assert.ok(s.get('SG').economic_prosperity > s.get('US').economic_prosperity);
  assert.equal(s.get('XX').economic_scale, undefined); // missing PPP GDP: no scale score
  assert.ok(Number.isFinite(s.get('XX').economic_prosperity));
  assert.ok(spearman(new Map([['a', 1], ['b', 2], ['c', 3]]), new Map([['a', 3], ['b', 2], ['c', 1]])) < -0.99);
});
