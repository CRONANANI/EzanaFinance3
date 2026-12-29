/**
 * Whose entitlement decides what research shows (Phase V-B): the resolver, the public link, and
 * docs/security/sql/10_ORGANIZATION_LICENCES.md run exactly as written on a throwaway local Postgres.
 *   npm run test:sonar-entitlement-scope
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPg } from './lib/pg-harness.mjs';
import {
  LICENSABLE,
  PUBLIC_DATASETS,
  RESEARCH_KINDS,
  activeLicence,
  entitlementsFor,
  licenceStatus,
  resolveEntitlement,
} from '../src/lib/sonar/entitlement-scope.js';
import { organizationLicence } from '../src/lib/sonar/licence-server.js';
import { getSonarEntitlements } from '../src/lib/sonar/entitlements.js';
import { datasetsFor } from '../src/lib/sonar/presentation/stored-access.js';
import { limitForReader, notForPublic } from '../src/lib/sonar/saved-server.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const FREE = getSonarEntitlements({ planTier: 0, version: 'org' });
const PAID = getSonarEntitlements({ planTier: 9, version: 'org' });
const DAY = '2026-12-28';
const row = (x = {}) => ({
  org_id: 'o1',
  kind: 'site',
  status: 'active',
  datasets: ['echo', 'macro', '13f'],
  starts_on: '2026-09-01',
  ends_on: null,
  ...x,
});
const council = (plan, x = {}) =>
  resolveEntitlement({
    kind: 'council_library',
    plan,
    member: true,
    licence: licenceStatus([row()], DAY),
    ...x,
  });

test('council research follows the council’s licence and not a member’s own subscription', () => {
  for (const kind of [
    'organization',
    'organization_portfolio',
    'council_library',
    'investment_committee',
  ]) {
    const a = council(FREE, { kind });
    const b = council(PAID, { kind });
    assert.deepEqual(a, b, `${kind}: every member sees the same report`);
    assert.equal(a.governedBy, 'organization');
    assert.ok(a.datasets.includes('13f') && a.datasets.includes('org-internal'));
    assert.ok(!a.datasets.includes('congress'), 'and nothing that was not licensed');
  }
});

test('a council from before licences keeps each member on their own subscription', () => {
  for (const licence of [
    licenceStatus([], DAY),
    licenceStatus([row({ starts_on: '2027-01-01' })], DAY),
  ]) {
    const r = council(FREE, { licence });
    assert.deepEqual([r.datasets, r.governedBy], [FREE.datasets, 'person'], licence.state);
    assert.ok(!r.datasets.includes('13f'));
  }
});

test('what a council lost does not come back through a member’s own subscription', () => {
  const lost = {
    expired: [row({ ends_on: '2026-12-27' })],
    suspended: [row({ status: 'suspended' })],
    ended: [row({ status: 'ended' })],
    unreadable: null,
  };
  for (const [state, rows] of Object.entries(lost)) {
    const licence = licenceStatus(rows, DAY);
    assert.equal(licence.state, state);
    assert.equal(licence.licence, null);
    const paid = council(PAID, { licence });
    assert.ok(!paid.datasets.includes('13f') && !paid.datasets.includes('lobbying'), state);
    assert.ok(paid.datasets.includes('org-internal'), 'the council’s own records stay');
    assert.deepEqual(paid, council(FREE, { licence }), 'the same for every member');
    const deep = entitlementsFor(
      { ...PAID, deepRunsPerDay: 5 },
      { kind: 'organization', member: true, licence },
    );
    assert.deepEqual(datasetsFor(deep, 'deep'), deep.datasets);
    assert.deepEqual(council(PAID, { kind: 'personal', licence }).datasets, PAID.datasets);
  }
});

test('a renewal beside the licence it follows, and a state for every record', () => {
  const old = row({ ends_on: '2026-11-30' });
  const at = (...rows) => licenceStatus(rows, DAY).state;
  assert.equal(
    at(old, row({ starts_on: '2026-12-01', kind: 'pilot', ends_on: '2027-03-01' })),
    'pilot',
  );
  assert.equal(at(old, row({ starts_on: '2027-01-01' })), 'expired', 'a gap is a gap');
  assert.equal(at(row(), row()), 'unreadable', 'two for one day say two things');
  assert.equal(at(row({ status: 'something' })), 'unreadable');
  assert.equal(at(row({ kind: 'gift' })), 'unreadable');
  assert.equal(at(row({ ends_on: DAY })), 'site', 'its last day counts');
  assert.equal(at(row({ status: 'ended', starts_on: '2025-01-01' }), row()), 'site');
});

test('an active licence is read strictly', () => {
  for (const bad of [
    null,
    {},
    row({ status: 'suspended' }),
    row({ status: 'ended' }),
    row({ starts_on: '2027-01-01' }),
    row({ starts_on: null }),
    row({ ends_on: '2026-12-27' }),
    row({ datasets: null }),
    row({ datasets: '13f' }),
  ])
    assert.equal(activeLicence(bad, DAY), null, JSON.stringify(bad));
  assert.ok(activeLicence(row({ ends_on: DAY }), DAY), 'its last day counts');
  assert.deepEqual(
    activeLicence(row({ datasets: ['13f', 'partner-analytics', 'org-internal', 'x'] }), DAY)
      .datasets,
    ['13f'],
  );
});

test('a former member, an unknown kind and a visitor get nothing extra', () => {
  assert.deepEqual(council(PAID, { member: false }), { datasets: [], governedBy: 'none' });
  assert.deepEqual(council(PAID, { kind: 'something_new' }), { datasets: [], governedBy: 'none' });
  assert.deepEqual(
    resolveEntitlement({ kind: 'public_link', plan: PAID }).datasets,
    PUBLIC_DATASETS,
  );
  assert.equal(RESEARCH_KINDS.imported_from_personal, 'both');
  const both = council(FREE, { kind: 'imported_from_personal' }).datasets;
  assert.ok(!both.includes('13f') && !both.includes('congress'), 'a dataset has to be in each');
  /* Personal research never gains from a council. */
  for (const kind of ['personal', 'personal_portfolio'])
    assert.deepEqual(council(FREE, { kind }).datasets, FREE.datasets);
});

test('a licence covers a council’s deep research too, and no more than it includes', () => {
  const plan = { ...PAID, deepRunsPerDay: 5 };
  const licensed = entitlementsFor(plan, {
    kind: 'organization',
    member: true,
    licence: licenceStatus([row()], DAY),
  });
  assert.deepEqual(datasetsFor(licensed, 'deep'), licensed.datasets);
  assert.equal(datasetsFor(plan, 'deep'), null, 'unchanged for a person');
  assert.equal(licensed.deepRunsPerDay, 5, 'how many runs is not the licence’s to say');
});

const client = (answer) => ({
  from: () => {
    const q = { select: () => q, eq: () => q, order: () => q, limit: async () => answer };
    return q;
  },
});
test('no licence and a licence that cannot be read are different answers', async () => {
  const now = row({ starts_on: '2020-01-01' });
  const state = async (answer, org = 'o1') =>
    (await organizationLicence(client(answer), org)).state;
  assert.equal(await state({ data: [now] }), 'site');
  assert.equal(await state({ data: [] }), 'legacy');
  assert.equal(await state({ error: { code: '42P01' } }), 'legacy', 'the table was never made');
  assert.equal(await state({ error: { code: '57014' } }), 'unreadable');
  assert.equal(await state({ data: null }), 'unreadable');
  assert.equal(await state({ data: [now] }, 'o2'), 'unreadable', 'another council’s row');
  assert.equal((await organizationLicence(null, 'o1')).state, 'unreadable');
  assert.equal(await organizationLicence(null, null), null, 'no council, no question');
  const down = {
    from: () => {
      throw new Error('down');
    },
  };
  assert.equal((await organizationLicence(down, 'o1')).state, 'unreadable');
});

const REPORT = {
  headline: 'Funds hold it',
  summary: 'Many funds hold it.',
  evidence: [{ marker: 'M1', title: '13F', source: 'holder_positioning', text: 'x' }],
};
test('a stored council report opens on the council’s licence, and closes without one', async () => {
  const saved = { depth: 'standard', snapshot: { report: REPORT, run: REPORT } };
  const at = (licence) =>
    limitForReader(null, 'u', saved, {
      planOf: async () => FREE,
      orgId: 'o1',
      licenceOf: async () => licence,
    });
  assert.deepEqual((await at(licenceStatus([row()], DAY))).withheld, []);
  assert.equal((await at(licenceStatus([]))).withheld.length, 1);
  const broken = await limitForReader(null, 'u', saved, {
    planOf: async () => FREE,
    orgId: 'o1',
    licenceOf: async () => {
      throw new Error('down');
    },
  });
  assert.equal(broken.withheld.length, 1, 'a check that cannot be answered refuses');
});

test('a public link shows only what anyone may read, whoever makes it', () => {
  assert.equal(notForPublic({ report: REPORT }).length, 1);
  const open = {
    headline: 'Sales rose',
    summary: 'Sales rose.',
    evidence: [{ marker: 'M1', title: 'News', source: 'news', text: 'x' }],
  };
  assert.deepEqual(notForPublic({ report: open }), []);
  /* A calculated finding is as restricted as what it was calculated from. */
  const derived = {
    ...open,
    evidence: [
      {
        marker: 'M1',
        title: 'Calculated',
        source: 'analysis_step',
        restsOn: ['holder_positioning'],
      },
    ],
  };
  assert.equal(notForPublic({ report: derived }).length, 1);
  const route = read('src/app/api/sonar/saved/[id]/publication/route.js');
  assert.ok(route.indexOf("using !== 'member'") < route.indexOf('mayPublishRun(db'));
  assert.ok(route.indexOf('mayPublishRun(db') < route.indexOf('notForPublic(run)'));
});

/* ── the database ───────────────────────────────────────────────────── */
const DOC = read('docs/security/sql/10_ORGANIZATION_LICENCES.md');
const block = (head) => DOC.split(`\n## ${head}\n`)[1].match(/```sql\n([\s\S]*?)```/)[1];
const ORG = 'cccccccc-0000-4000-8000-000000000001';
let pg = null;
const need = (t) => (pg ? false : (t.skip('no local Postgres'), true));
test.before(async () => {
  pg = await startPg();
  if (!pg) return;
  pg.sql(`create table if not exists public.organizations (id uuid primary key);
    insert into public.organizations (id) values ('${ORG}')`);
  assert.equal(pg.sql(block('Before')), '0');
  pg.sql(block('Run'));
});
test.after(() => pg?.stop?.());

test('SQL 10: it adds an empty record that only the server reads', (t) => {
  if (need(t)) return;
  assert.equal(pg.sql(block('Check')), '0|f|f|t');
  const add = (x) =>
    `insert into public.organization_licences (org_id, kind, datasets, ends_on) values ${x}`;
  for (const role of ['anon', 'authenticated', 'service_role'])
    assert.throws(
      () => pg.sql(`set role ${role}; ${add(`('${ORG}', 'site', array['13f'], null)`)}`),
      /permission denied/,
      role,
    );
  for (const role of ['anon', 'authenticated'])
    assert.throws(
      () => pg.sql(`set role ${role}; select * from public.organization_licences`),
      /permission denied/,
    );
});

test('SQL 10: only real datasets, one active licence, a pilot that ends, and a way back', (t) => {
  if (need(t)) return;
  const list = block('Run').match(/datasets <@ array\[([\s\S]*?)\]/)[1];
  assert.deepEqual(
    [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(),
    [...LICENSABLE].sort(),
  );
  const add = (kind, sets, ends = 'null') =>
    `insert into public.organization_licences (org_id, kind, datasets, ends_on) values ('${ORG}', '${kind}', ${sets}, ${ends})`;
  for (const bad of [
    add('site', "array['org-internal']"),
    add('site', "array['everything']"),
    add('site', "'{}'::text[]"),
    add('site', "array['13f', null]"),
    add('pilot', "array['13f']"),
    add('site', "array['13f']", 'current_date - 1'),
  ])
    assert.throws(() => pg.sql(bad), /violates check constraint/, bad);
  pg.sql(block('Giving a council a licence').replace('<council id>', ORG));
  assert.throws(() => pg.sql(add('site', "array['13f']")), /one_active/);
  pg.sql(block('If something breaks').replace('<council id>', ORG));
  assert.equal(
    pg.sql(`select count(*) from public.organization_licences where status = 'active'`),
    '0',
  );
  pg.sql(add('site', "array['13f']"));
});

const NEXT = read('docs/security/sql/12_ORGANIZATION_LICENCE_LIFECYCLE.md');
const next = (head) => NEXT.split(`\n## ${head}\n`)[1].match(/```sql\n([\s\S]*?)```/)[1];
test('SQL 12: a renewal is entered beside the old licence, and two never cover one day', (t) => {
  if (need(t)) return;
  pg.sql('create schema if not exists extensions; delete from public.organization_licences');
  assert.equal(pg.sql(next('Before')), '1|0|0');
  pg.sql(next('Run'));
  pg.sql(next('Run'));
  assert.equal(pg.sql(next('Check')), '1|0|f|f');
  const add = (from, to, status = 'active') =>
    pg.sql(
      `insert into public.organization_licences (org_id, kind, datasets, starts_on, ends_on, status) values ('${ORG}', 'site', array['13f'], ${from}, ${to}, '${status}')`,
    );
  add('current_date - 400', 'current_date - 35');
  add('current_date - 34', 'current_date + 330');
  add('current_date + 331', 'null');
  assert.throws(() => add('current_date', 'current_date + 1'), /no_overlap/);
  assert.throws(() => add('current_date + 900', 'null'), /no_overlap/, 'an open end has no gap');
  add('current_date', 'null', 'ended');
  pg.sql(
    `update public.organization_licences set status = 'suspended' where starts_on = current_date - 34`,
  );
  assert.equal(
    pg.sql('select count(*) from public.organization_licences where updated_at > created_at'),
    '1',
  );
  assert.throws(
    () =>
      pg.sql(`set role service_role; update public.organization_licences set status = 'active'`),
    /permission denied/,
  );
});
