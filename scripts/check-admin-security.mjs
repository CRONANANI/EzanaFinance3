#!/usr/bin/env node
/* Who may run an administrative operation, and what is written down about it (Dec 27 2026).
   Every operation of src/lib/admin/operations.js against every kind of account, through the real
   middleware, guard and handlers, on a stand-in Supabase. The second half reads the source: it
   fails when a route goes around the guard. Usage: npm run test:admin-security */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { ACCOUNTS, ADMIN_EMAILS, ORG_A, account } from './app-context/accounts.mjs';
import { SERVICE_KEY, startStub } from './app-context/supabase-stub.mjs';
import { browserClass } from './app-context/browser.mjs';

const stub = await startStub();
const CRON = 'cron-secret-for-tests-only';
const COMP = 'competitions-secret-for-tests';
const SHARED = 'the-old-shared-admin-secret';
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: stub.url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  CRON_SECRET: CRON,
  COMPETITIONS_SERVICE_SECRET: COMP,
  ADMIN_LOCK_SECRET: SHARED,
  RESEND_API_KEY: 're_test',
  STRIPE_SECRET_KEY: 'sk_test_x',
});
for (const k of ['MFA_ENFORCED', 'ADMIN_MFA_ENFORCED', 'COMMUNITY_DEMO_EMAILS'])
  delete process.env[k];
register('./app-context/loader.mjs', import.meta.url);
test.after(() => stub.close());

const { ADMIN_OPERATIONS } = await import('../src/lib/admin/operations.js');
const { CAPABILITIES, ROLES, capabilitiesFor } = await import('../src/lib/admin/capabilities.js');
const { withAdmin, isOperator } = await import('../src/lib/admin/guard.js');
const { hasCapability, forgetCapabilities } = await import('../src/lib/admin/identity.js');
const { safeDetails } = await import('../src/lib/admin/audit.js');
const Browser = await browserClass();

const load = (route) => import(`../src/app${route}/route.js`);
const OPS = Object.entries(ADMIN_OPERATIONS);
const urlOf = (op) => op.route.replace('[id]', '00000000-0000-4000-8000-0000000000ff');
const PARAMS = { id: '00000000-0000-4000-8000-0000000000ff' };
const quiet = console.error;
console.error = () => {};
test.after(() => (console.error = quiet));

const roleRow = (key, role, status = 'active', extra = []) => ({
  user_id: account(key).id,
  role,
  status,
  extra_capabilities: extra,
});
/** The table is the authority: the owner plus whoever the test names. */
function authority(...rows) {
  stub.db.admin_users = [roleRow('super-no-council', 'super_admin'), ...rows];
  forgetCapabilities();
}
const fresh = () => {
  stub.reset();
  stub.db.rate_limit_buckets = [];
  stub.log.length = 0;
  forgetCapabilities();
};
test.beforeEach(fresh);
const rows = (type) =>
  stub.db.security_audit_log.filter(
    (r) => r.event_type.startsWith('admin') && (!type || r.event_type === type),
  );
const run = (b, id, extra = {}) => {
  const op = ADMIN_OPERATIONS[id];
  return b.call(
    withAdmin(id, extra.handler || (async () => Response.json({ ok: true }))),
    urlOf(op),
    {
      method: op.method === 'OPTIONS' ? 'GET' : op.method,
      params: PARAMS,
      ...extra,
    },
  );
};

/* ── who may ───────────────────────────────────────────────────────────── */

for (const role of [null, ...Object.keys(ROLES)]) {
  test(`${role || 'no role'}: exactly its capabilities, on every operation`, async () => {
    authority(...(role ? [roleRow('personal', role)] : []));
    const b = new Browser(account('personal'));
    const caps = capabilitiesFor(role);
    for (const [id, op] of OPS) {
      if (op.servicesOnly || op.mfa === 'always') continue;
      stub.db.rate_limit_buckets = [];
      const { status } = await run(b, id);
      const may = caps.has(op.capability);
      assert.equal(status, may ? 200 : op.hide ? 404 : 403, `${role} ${id}`);
    }
  });
}

test('no account type of the platform opens a real admin route, and nothing is written', async () => {
  authority();
  const people = ACCOUNTS.filter((a) => a.key !== 'super-no-council' && !a.disabled);
  for (const [id, op] of OPS) {
    const handler = (await load(op.route))[op.method];
    for (const who of [null, ...people]) {
      stub.db.rate_limit_buckets = [];
      stub.log.length = 0;
      const b = new Browser(who);
      const { status } = await b.call(handler, urlOf(op), {
        method: op.method === 'OPTIONS' ? 'GET' : op.method,
        params: PARAMS,
        body: op.method === 'GET' || op.method === 'OPTIONS' ? undefined : { userId: PARAMS.id },
      });
      const want = !who || op.servicesOnly ? 401 : op.hide ? 404 : 403;
      assert.equal(status, want, `${who?.key || 'signed out'} ${id}`);
      const wrote = stub.log.filter(
        (l) => l.method !== 'GET' && l.method !== 'HEAD' && !/audit|rate_limit/.test(l.table),
      );
      assert.deepEqual(wrote, [], `${who?.key} ${id} wrote`);
    }
  }
});

test('once the table decides, the email list and token roles count for nothing', async () => {
  authority();
  /* On ADMIN_EMAILS, but without a row. */
  assert.equal((await run(new Browser(account('super')), 'waitlist.list')).status, 403);
  const claimed = { ...account('personal'), app_metadata: { role: 'admin' } };
  assert.equal((await run(new Browser(claimed), 'moderation.queue')).status, 403);
});

test('the switch is one way: an empty, missing or broken table opens nothing to anyone', async () => {
  const { adminIdentity, ADMIN_AUTHORITY } = await import('../src/lib/admin/identity.js');
  assert.equal(ADMIN_AUTHORITY, 'admin_users');
  /* On the old list, confirmed, and carrying the old token role. */
  process.env.ADMIN_EMAILS = ADMIN_EMAILS;
  const old = { ...account('super'), app_metadata: { role: 'admin' } };
  for (const [state, status] of [
    [[], 403],
    [[roleRow('personal', 'staff')], 403],
    [[roleRow('super', 'super_admin', 'revoked')], 403],
    [[roleRow('super', 'owner')], 403],
    [null, 503],
    ['down', 503],
  ]) {
    stub.db.admin_users = state;
    forgetCapabilities();
    assert.equal((await run(new Browser(old), 'waitlist.list')).status, status);
    assert.equal(await hasCapability(old, 'console.access'), false);
  }
  /* The rule is written down in code, and nothing in the module reads a setting. */
  assert.doesNotMatch(read('src/lib/admin/identity.js'), /process\.env/);
  assert.equal((await adminIdentity(null)).role, null);
});

test('what a user can edit never helps', async () => {
  const me = account('personal');
  const before = { u: me.user_metadata };
  me.user_metadata = { role: 'admin', is_admin: true, partner_role: 'both' };
  Object.assign(
    stub.db.profiles.find((p) => p.id === me.id),
    { is_partner: true, role: 'admin' },
  );
  const b = new Browser(me);
  for (const headers of [
    { 'x-ez-context': 'org' },
    { 'x-admin': '1' },
    { 'x-ezana-uid': account('super').id },
  ])
    assert.equal((await run(b, 'waitlist.list', { headers })).status, 403);
  const unconfirmed = { id: 'x', email: account('super').email, email_confirmed_at: null };
  assert.equal(await hasCapability(unconfirmed, 'console.access'), false, 'address not confirmed');
  me.user_metadata = before.u;
});

test('a role that cannot be read is refused, never assumed', async () => {
  stub.db.admin_users = 'down';
  for (const key of ['super', 'personal'])
    assert.equal((await run(new Browser(account(key)), 'waitlist.list')).status, 503);
  assert.equal(await hasCapability({ id: 'x', email: 'a@b.c' }, 'testing.paid_features'), false);
});

test('a removed role stops working on the next request of the same session', async () => {
  authority(roleRow('personal', 'administrator'));
  const b = new Browser(account('personal'));
  assert.equal((await run(b, 'users.lock')).status, 200);
  stub.db.admin_users[1].status = 'revoked';
  assert.equal((await run(b, 'users.lock')).status, 403);
  stub.db.admin_users[1] = roleRow('personal', 'staff');
  assert.equal((await run(b, 'users.lock')).status, 403, 'and so does a lower one');
});

test('a locked administrator, and a request from another site, are refused', async () => {
  authority(roleRow('personal', 'administrator'));
  const b = new Browser(account('personal'));
  for (const headers of [{ origin: 'https://evil.example' }, { 'sec-fetch-site': 'cross-site' }])
    assert.equal((await run(b, 'waitlist.approve', { headers })).status, 403);
  const own = { origin: 'https://ezana.world', host: 'ezana.world' };
  assert.equal((await run(b, 'waitlist.approve', { headers: own })).status, 200);
  stub.db.profiles.find((p) => p.id === b.user.id).is_disabled = true;
  assert.equal((await run(b, 'waitlist.approve')).status, 403);
});

/* ── an administrator is not everyone ──────────────────────────────────── */

test('a Super Admin gets no version, council, partner or private data from the role', async () => {
  authority(roleRow('personal', 'super_admin'));
  const b = new Browser(account('personal'));
  const { GET } = await load('/api/app-context');
  const { data } = await b.call(GET, '/api/app-context');
  assert.deepEqual([data.context, data.environments.map((e) => e.id)], ['member', ['member']]);
  assert.equal((await b.choose('partner')).status, 403);
  assert.equal((await b.choose('org', ORG_A)).status, 403);
  const history = await load('/api/sonar/history');
  const others = stub.db.sonar_research_runs.find((r) => r.user_id === account('council').id);
  assert.equal((await b.call(history.GET, `/api/sonar/history?id=${others.id}`)).status, 404);
  const { data: mine } = await b.call(history.GET, '/api/sonar/history');
  assert.ok(mine.items.every((i) => i.question === 'personal question'));
  assert.ok(
    !Object.keys(CAPABILITIES).some((c) =>
      /portfolio|conversation|research\.|position|council\.read/.test(c),
    ),
  );
});

test('testing access is a capability of its own, and staff do not have it', async () => {
  authority(
    roleRow('personal', 'staff'),
    roleRow('partner', 'staff', 'active', ['testing.paid_features', 'roles.manage']),
  );
  const u = (k) => ({ id: account(k).id, email: account(k).email });
  assert.equal(await hasCapability(u('personal'), 'testing.paid_features'), false);
  assert.equal(
    await hasCapability(u('partner'), 'testing.paid_features'),
    true,
    'granted by itself',
  );
  assert.equal(await hasCapability(u('partner'), 'roles.manage'), false, 'never by itself');
});

test('partner access needs an active partner record; flags and claims are only labels', async () => {
  const { isActivePartner } = await import('../src/lib/partner-access.js');
  const { getAdminClient } = await import('../src/lib/supabase/index.js');
  const stale = { ...account('revoked'), app_metadata: { partner_role: 'both' } };
  stub.db.profiles.find((p) => p.id === stale.id).is_partner = true;
  assert.equal(await isActivePartner(getAdminClient(), stale), false);
  assert.equal(await isActivePartner(getAdminClient(), account('partner')), true);
  const b = new Browser(stale);
  assert.equal((await b.choose('partner')).status, 403);
  const calls = await load('/api/community/creator-calls');
  const made = await b.call(calls.POST, '/api/community/creator-calls', {
    method: 'POST',
    body: { ticker: 'AAPL' },
  });
  assert.equal(made.status, 403);
});

/* ── the second step ───────────────────────────────────────────────────── */

test('the second step: owed codes stop every API; sensitive work asks for a recent one', async () => {
  const me = account('personal');
  me.factors = [{ id: 'f', factor_type: 'totp', status: 'verified' }];
  authority(roleRow('personal', 'super_admin'));
  const b = new Browser();
  const at = (minutes) => [
    { method: 'totp', timestamp: Math.floor(Date.now() / 1000) - minutes * 60 },
  ];
  b.signIn(me, 's1', 'aal1');
  const owed = await run(b, 'waitlist.list');
  assert.deepEqual([owed.status, owed.data.error], [401, 'mfa_required'], 'on without a setting');
  const { requireUser } = await import('../src/lib/supabase/index.js');
  const seen = await b.call(async (r) => {
    await assert.rejects(requireUser(r));
    assert.ok((await requireUser(r, { beforeSecondStep: true })).user);
    return Response.json({});
  }, '/api/x');
  assert.equal(seen.status, 200);

  b.signIn(me, 's2', 'aal2', at(120));
  assert.equal((await run(b, 'roles.list')).status, 200);
  assert.deepEqual([(await run(b, 'roles.set')).data.code], ['mfa_step_up'], 'the code is too old');
  assert.equal((await run(b, 'users.lock')).status, 200, 'not enforced yet elsewhere');
  process.env.ADMIN_MFA_ENFORCED = 'true';
  assert.equal((await run(b, 'users.lock')).data.code, 'mfa_step_up');
  assert.equal((await run(b, 'waitlist.approve')).status, 200, 'ordinary work needs aal2 only');
  b.signIn(me, 's3', 'aal2', at(5));
  assert.equal((await run(b, 'users.lock')).status, 200);
  assert.equal((await run(b, 'roles.set')).status, 200);

  me.factors = [];
  b.signIn(me, 's4', 'aal1');
  assert.equal((await run(b, 'waitlist.list')).data.code, 'mfa_enrollment_required');
  delete process.env.ADMIN_MFA_ENFORCED;
  assert.equal((await run(b, 'roles.set')).data.code, 'mfa_enrollment_required', 'roles always');
  process.env.MFA_ENFORCED = 'false';
  me.factors = [{ id: 'f', factor_type: 'totp', status: 'verified' }];
  b.signIn(me, 's5', 'aal1');
  assert.equal((await run(b, 'waitlist.list')).status, 200, 'the documented emergency switch');
  delete process.env.MFA_ENFORCED;
  delete me.factors;
});

test('organizations: an administrator closes and opens a council, and sees nothing inside one', async () => {
  const { GET, POST } = await load('/api/admin/organizations');
  const calls = [];
  stub.rpc.set_council_archived = (args) => (calls.push(args), true);
  const url = '/api/admin/organizations';
  const ask = (b, body) => b.call(POST, url, { method: 'POST', body });
  const id = stub.db.organizations[0].id;
  const change = { organizationId: id, archived: true, reason: 'Contract ended' };

  authority(roleRow('personal', 'administrator'), roleRow('partner', 'staff'));
  const admin = new Browser(account('personal'));
  const list = await admin.call(GET, url);
  assert.equal(list.status, 200);
  assert.ok(!/SECRET|council question|m-council|@example/.test(JSON.stringify(list.data)));
  assert.deepEqual(Object.keys(list.data.organizations[0]).sort(), [
    'archived',
    'archivedAt',
    'id',
    'keepUntil',
    'legalHold',
    'members',
    'name',
  ]);
  assert.equal((await ask(admin, { ...change, reason: 'x' })).status, 400, 'a reason is needed');
  assert.equal((await ask(admin, change)).status, 200);
  assert.deepEqual(calls, [
    { p_org: id, p_archived: true, p_by: account('personal').id, p_reason: 'Contract ended' },
  ]);
  const said = rows().filter((r) => r.details?.operation === 'organizations.archive');
  assert.deepEqual([...new Set(said.map((r) => r.event_type))].sort(), [
    'admin_action',
    'admin_failed',
    'admin_started',
  ]);
  assert.ok(
    !JSON.stringify(said).includes('Contract ended'),
    'the reason is kept with the archive',
  );

  /* An executive of that council, staff, and nobody at all: refused before anything is touched. */
  calls.length = 0;
  for (const key of ['council', 'all-three', 'partner'])
    assert.equal((await ask(new Browser(account(key)), change)).status, 403, key);
  assert.equal((await ask(new Browser(), change)).status, 401);
  /* The server's key is used only after the second step, once that is required. */
  process.env.ADMIN_MFA_ENFORCED = 'true';
  assert.equal((await ask(admin, change)).data.code, 'mfa_enrollment_required');
  delete process.env.ADMIN_MFA_ENFORCED;
  assert.deepEqual(calls, []);
  delete stub.rpc.set_council_archived;
  assert.equal((await ask(admin, change)).status, 503, 'before the database has it');
});

test('legal hold: a sensitive change of its own, for administrators only', async () => {
  const { POST } = await load('/api/admin/organizations/hold');
  const calls = [];
  stub.rpc.set_council_hold = (args) => (calls.push(args), true);
  const id = stub.db.organizations[0].id;
  const ask = (b, body) => b.call(POST, '/api/admin/organizations/hold', { method: 'POST', body });
  const hold = { organizationId: id, hold: true, reason: 'A dispute' };
  authority(roleRow('personal', 'administrator'), roleRow('partner', 'staff'));
  const admin = new Browser(account('personal'));
  assert.equal((await ask(admin, { ...hold, reason: '' })).status, 400);
  assert.equal((await ask(admin, hold)).status, 200);
  assert.deepEqual(calls, [
    { p_org: id, p_hold: true, p_by: account('personal').id, p_reason: 'A dispute' },
  ]);
  for (const key of ['council', 'all-three', 'partner'])
    assert.equal((await ask(new Browser(account(key)), hold)).status, 403, key);
  assert.equal((await ask(new Browser(), hold)).status, 401);
  assert.equal(calls.length, 1);
  delete stub.rpc.set_council_hold;
  assert.equal((await ask(admin, hold)).status, 503, 'before the database has it');
});

/* ── machines ──────────────────────────────────────────────────────────── */

test('machine credentials: named, narrow, and never a person', async () => {
  authority();
  const nobody = new Browser();
  const as = (secret) => ({ headers: { authorization: `Bearer ${secret}` } });
  for (const [id, op] of OPS) {
    stub.db.rate_limit_buckets = [];
    for (const [name, secret] of [
      ['cron', CRON],
      ['competitions', COMP],
      ['monitor', SHARED],
    ]) {
      const { status } = await run(nobody, id, as(secret));
      assert.equal(status, (op.services || []).includes(name) ? 200 : 401, `${name} ${id}`);
    }
    if (op.kind === 'sensitive') assert.ok(!op.services, `${id} is for people`);
  }
  const op = (secret) =>
    nobody.call(async (r) => Response.json({ is: await isOperator(r) }), '/api/readyz', as(secret));
  assert.equal((await op(SHARED)).data.is, true, 'the uptime monitor sees health details');
  assert.equal((await op('wrong-secret-entirely')).data.is, false);
});

test('competitions: people create and cancel, the service only starts and scores', async () => {
  authority(roleRow('personal', 'administrator'), roleRow('partner', 'staff'));
  const { POST, PATCH } = await load('/api/admin/competitions');
  const url = '/api/admin/competitions';
  const id = stub.db.competitions[0].id;
  const patch = (b, action, headers) =>
    b.call(PATCH, url, { method: 'PATCH', body: { competition_id: id, action }, headers });
  const nobody = new Browser();
  const service = { authorization: `Bearer ${COMP}` };
  const body = { name: 'New', starts_at: '2027-01-01', ends_at: '2027-02-01' };

  assert.equal((await patch(nobody, 'activate')).status, 401);
  assert.equal(
    (await patch(nobody, 'activate', { authorization: 'Bearer nope-nope-nope-nope' })).status,
    401,
  );
  assert.equal(
    (await patch(nobody, 'activate', { authorization: `Bearer ${SHARED}` })).status,
    401,
    'the old shared secret',
  );
  assert.equal((await patch(new Browser(account('partner')), 'activate')).status, 403, 'staff');
  assert.equal((await patch(nobody, 'cancel', service)).status, 403, 'a person decides that');
  assert.equal(
    (await nobody.call(POST, url, { method: 'POST', body, headers: service })).status,
    401,
  );
  process.env.COMPETITIONS_SERVICE_SECRET_EXPIRES = '2020-01-01';
  assert.equal((await patch(nobody, 'activate', service)).status, 401, 'expired');
  process.env.COMPETITIONS_SERVICE_SECRET_EXPIRES = '2099-01-01';
  assert.equal((await patch(nobody, 'activate', service)).status, 200);
  delete process.env.COMPETITIONS_SERVICE_SECRET_EXPIRES;
  assert.equal(stub.db.competitions[0].status, 'active');
  const last = rows('admin_action').at(-1);
  assert.deepEqual(
    [last.actor_id, last.details.actor_type, last.details.service],
    [null, 'service', 'competitions'],
  );
  const boss = new Browser(account('personal'));
  assert.equal((await boss.call(POST, url, { method: 'POST', body })).status, 200);
  assert.equal((await patch(boss, 'cancel')).status, 200);
});

/* ── what is written down ──────────────────────────────────────────────── */

test('audit: allowed is not the same as done', async () => {
  authority(roleRow('personal', 'administrator'));
  const b = new Browser(account('personal'));
  const answer = (status) => ({
    handler: async (_r, { audit }) => {
      audit.target(PARAMS.id, { decision: 'approve' });
      if (status === 'throw') throw new Error('postgres://user:pass@host');
      return Response.json({}, { status });
    },
  });
  await run(b, 'waitlist.approve', answer(200));
  await run(b, 'waitlist.approve', answer(409));
  const crash = await run(b, 'waitlist.approve', answer('throw'));
  assert.equal(crash.status, 500);
  await run(new Browser(account('council')), 'waitlist.approve');
  const seen = rows().map((r) => [
    r.event_type,
    r.details.authorization,
    r.details.outcome,
    r.details.reason,
  ]);
  assert.deepEqual(seen, [
    ['admin_action', 'granted', 'succeeded', null],
    ['admin_failed', 'granted', 'failed', 'http_409'],
    ['admin_failed', 'granted', 'failed', 'exception'],
    ['admin_denied', 'denied', 'not_run', 'missing_capability'],
  ]);
  const [first] = rows();
  assert.equal(first.actor_id, account('personal').id);
  assert.equal(first.target_id, PARAMS.id);
  for (const k of [
    'operation',
    'capability',
    'resource_type',
    'resource_id',
    'context',
    'request_id',
    'role',
    'method',
  ])
    assert.ok(first.details[k], k);
  assert.ok(!JSON.stringify(rows()).includes('postgres://'));
});

test('audit: a sensitive operation that cannot be recorded does not run', async () => {
  authority(roleRow('personal', 'administrator'));
  const b = new Browser(account('personal'));
  let ran = 0;
  const handler = async () => {
    ran += 1;
    return Response.json({});
  };
  assert.equal((await run(b, 'users.lock', { handler })).status, 200);
  assert.deepEqual(
    rows().map((r) => r.details.outcome),
    ['started', 'succeeded'],
  );
  stub.db.security_audit_log = 'down';
  assert.equal((await run(b, 'users.lock', { handler })).status, 503);
  assert.equal(ran, 1);
});

test('audit: ids and short codes only', () => {
  assert.deepEqual(
    safeDetails({
      action: 'hide',
      count: 3,
      ok: true,
      note: 'He said something private',
      email: 'a@b.c',
      api_key: 'sk_live_1',
      token: 'x',
      why: 'free text with, punctuation!',
      long: 'a'.repeat(200),
      nested: { a: 1 },
    }),
    { action: 'hide', count: 3, ok: true },
  );
});

test('the log can be read in pages and by category, by whoever may, and reading it is recorded', async () => {
  authority(roleRow('personal', 'administrator'), roleRow('partner', 'staff'));
  const { GET } = await load('/api/admin/audit');
  const b = new Browser(account('personal'));
  for (let i = 0; i < 3; i += 1) await run(b, 'waitlist.approve');
  const list = async (q = '') => (await b.call(GET, `/api/admin/audit?${q}`)).data.rows;
  const { status, data } = await b.call(GET, '/api/admin/audit?limit=2');
  assert.deepEqual([status, data.rows.length, Boolean(data.next)], [200, 2, true]);
  assert.equal(rows('admin_read').length, 1);
  assert.equal((await new Browser(account('partner')).call(GET, '/api/admin/audit')).status, 403);

  stub.db.security_audit_log.push(
    { id: 'n', event_type: 'global_rate_limit_hit', created_at: '2026-12-01', details: {} },
    {
      id: 's',
      event_type: 'admin_started',
      created_at: '2026-12-02T00:00:00Z',
      details: { operation: 'users.lock', request_id: 'lost', outcome: 'started' },
    },
    {
      id: 'x',
      event_type: 'admin_action',
      created_at: '2026-12-03T00:00:00Z',
      details: { operation: 'partners.set', token: 'abc', email: 'a@b.co', note: 'private words' },
    },
  );
  const ids = (l) => l.map((r) => r.id);
  assert.ok(!ids(await list('limit=100')).includes('n'), 'noise stays out of the main list');
  assert.deepEqual(ids(await list('category=limits')), ['n']);
  assert.deepEqual(ids(await list('category=partners')), ['x']);
  assert.equal((await list('category=denied')).length, 1);
  assert.deepEqual(ids(await list('from=2026-12-03&to=2026-12-03')), ['x']);
  assert.equal((await list('outcome=started')).find((r) => r.id === 's').unfinished, true);
  assert.deepEqual((await list('category=partners'))[0].details, { operation: 'partners.set' });
  assert.ok(Array.isArray(await list("category=';drop&severity=x&actor=1 or 1")), 'odd input');

  const route = await load('/api/admin/audit');
  assert.deepEqual(
    Object.keys(route).filter((k) => /^(POST|PUT|PATCH|DELETE)$/.test(k)),
    [],
  );
});

test('the access page: who holds a role, how safely, and every change by name', async () => {
  authority();
  const { GET, POST, DELETE } = await load('/api/admin/roles');
  const me = account('super-no-council');
  me.factors = [{ id: 'f', status: 'verified', factor_type: 'totp' }];
  const b = new Browser(me);
  b.signIn(me, 'stepped', 'aal2', [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) }]);
  const send = (h, method, body) => b.call(h, '/api/admin/roles', { method, body });
  const why = { reason: 'support rota' };
  const add = await send(POST, 'POST', { ...why, email: account('council').email, role: 'staff' });
  assert.equal(add.status, 200);
  assert.equal(
    (await send(POST, 'POST', { ...why, email: 'no@one.test', role: 'staff' })).status,
    404,
  );
  assert.equal((await send(POST, 'POST', { ...why, email: me.email, role: 'staff' })).status, 403);
  const { data } = await b.call(GET, '/api/admin/roles');
  const [own, other] = [me, account('council')].map((a) =>
    data.people.find((p) => p.user_id === a.id),
  );
  assert.deepEqual([own.self, own.secondStep, own.role], [true, true, 'super_admin']);
  assert.deepEqual([other.self, other.secondStep, other.role], [false, false, 'staff']);
  assert.ok(other.attention.includes('no_second_step'));
  assert.equal(data.history[0].change, 'staff');
  assert.equal((await send(DELETE, 'DELETE', { ...why, userId: other.user_id })).status, 200);
  assert.equal((await b.call(GET, '/api/admin/roles')).data.history[0].change, 'removed');
  assert.ok(!/factor_type|"factors"|access_token/.test(JSON.stringify(data)));
  delete me.factors;
});

/* ── roles and locking ─────────────────────────────────────────────────── */

test('roles: only a Super Admin with a fresh code, never on themselves', async () => {
  const me = account('super-no-council');
  me.factors = [{ id: 'f', factor_type: 'totp', status: 'verified' }];
  authority();
  const { POST, DELETE } = await load('/api/admin/roles');
  const b = new Browser();
  b.signIn(me, 's', 'aal2', [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) }]);
  const set = (body, h = POST, method = 'POST') => b.call(h, '/api/admin/roles', { method, body });
  const userId = account('partner').id;
  assert.equal((await set({ userId: me.id, role: 'staff', reason: 'testing it' })).status, 403);
  assert.equal((await set({ userId, role: 'owner', reason: 'testing it' })).status, 400);
  assert.equal((await set({ userId, role: 'staff' })).status, 400, 'a reason is asked for');
  assert.equal(
    (await set({ userId: account('suspended').id, role: 'staff', reason: 'testing it' })).status,
    409,
  );
  assert.equal(
    (await set({ userId, role: 'staff', reason: 'Joined the support team' })).status,
    200,
  );
  const p = new Browser(account('partner'));
  assert.equal((await run(p, 'waitlist.list')).status, 200);
  assert.equal(
    (await set({ userId, reason: 'Left the support team' }, DELETE, 'DELETE')).status,
    200,
  );
  assert.equal((await run(p, 'waitlist.list')).status, 403, 'at once');
  assert.ok(!JSON.stringify(rows()).includes('support team'), 'the reason stays with the role');
  delete me.factors;
});

test('locking: not yourself, not the owner; ordinary accounts yes', async () => {
  authority(roleRow('personal', 'administrator'));
  const { POST } = await load('/api/admin/lock-user');
  const b = new Browser(account('personal'));
  const lock = (key) =>
    b.call(POST, '/api/admin/lock-user', { method: 'POST', body: { email: account(key).email } });
  assert.equal((await lock('personal')).status, 403);
  assert.equal((await lock('super-no-council')).status, 403);
  assert.equal((await lock('council')).status, 200);
  assert.equal(stub.db.profiles.find((p) => p.id === account('council').id).is_disabled, true);
  assert.ok(!JSON.stringify(rows()).includes('@'), 'no address in the log');
});

/* ── Sonar's shared memory ─────────────────────────────────────────────── */

test('Sonar: only public research is remembered for everyone', async () => {
  const { rememberRun } = await import('../src/lib/sonar/engine/memory.js');
  const saved = [];
  const db = { from: () => ({ upsert: async (r) => saved.push(...r) }) };
  const base = {
    runId: 'r',
    researchScope: { subject: { kind: 'company', id: 'AAPL' } },
    executiveConclusion: { evidenceIds: ['e'] },
    evidence: [{ id: 'e', source: 'sec_filings', title: 'x', text: 'y' }],
  };
  await rememberRun(db, base, { orgId: ORG_A });
  await rememberRun(db, base, { attachment: true });
  await rememberRun(db, { ...base, orgId: ORG_A });
  await rememberRun(db, { ...base, private: true });
  assert.equal(saved.length, 0);
  await rememberRun(db, base);
  assert.deepEqual(
    saved.map((r) => r.scope),
    ['public'],
  );
});

/* ── gates: the source cannot drift away from the rules ────────────────── */

const files = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(js|jsx)$/.test(f) ? [p] : [];
  });
const SRC = files('src');
const read = (f) => readFileSync(f, 'utf8');
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');

test('gate: every admin route runs through the guard under its own listed operation', () => {
  const listed = new Map(OPS.map(([id, op]) => [`${op.method} ${op.route}`, id]));
  assert.equal(listed.size, OPS.length, 'one operation per route and method');
  const routes = SRC.filter((f) => /src\/app\/api\/(.+\/)?admin\/.*route\.js$/.test(f));
  assert.ok(routes.length > 30);
  const found = new Set();
  const all = [...routes, ...new Set(OPS.map(([, o]) => `src/app${o.route}/route.js`))];
  for (const f of new Set(all)) {
    assert.ok(existsSync(f), f);
    const route = f.replace('src/app', '').replace('/route.js', '');
    const s = code(f);
    const exported = [
      ...s.matchAll(
        /export (?:async function|function|const|let) (GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\b/g,
      ),
    ].map((m) => m[1]);
    assert.ok(
      !/export \{[^}]*\b(GET|POST|PUT|PATCH|DELETE)\b/.test(s),
      `${f}: export handlers by name`,
    );
    for (const method of exported) {
      const id = listed.get(`${method} ${route}`);
      if (!routes.includes(f) && !id) continue;
      assert.ok(id, `${method} ${route} is not in ADMIN_OPERATIONS`);
      const used = s.match(new RegExp(`export const ${method} = withAdmin\\(\\s*'([^']+)'`))?.[1];
      assert.equal(used, id, `${method} ${route} must run through withAdmin('${id}')`);
      found.add(id);
    }
  }
  assert.deepEqual(
    OPS.map(([id]) => id).filter((id) => !found.has(id)),
    [],
    'listed but not used',
  );
});

test('gate: anything that changes something is audited, and the riskiest are for people', () => {
  for (const [id, op] of OPS) {
    assert.ok(CAPABILITIES[op.capability], `${id}: unknown capability`);
    assert.ok(['read', 'write', 'sensitive'].includes(op.kind), id);
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(op.method))
      assert.notEqual(op.kind, 'read', `${id} changes something`);
    if (['users.manage', 'partners.manage', 'roles.manage'].includes(op.capability))
      assert.ok(!op.services, id);
  }
});

test('gate: nobody decides admin rights outside src/lib/admin', () => {
  for (const f of SRC) assert.ok(!/ADMIN_EMAILS/.test(code(f)), `${f} brings the email list back`);
  for (const f of SRC.filter((x) => !x.startsWith('src/lib/admin/'))) {
    const s = code(f);
    assert.ok(!/ADMIN_LOCK_SECRET/.test(s), `${f} reads an admin setting itself`);
    assert.ok(!/app_metadata\??\.role\b/.test(s), `${f} reads an admin role itself`);
    assert.ok(!/from\('admin_users'\)/.test(s) || f === 'src/app/api/admin/roles/route.js', f);
    assert.ok(
      !/user_metadata\??\.(role|partner_role|is_admin|is_partner|is_super_admin|plan|tier)\b/.test(
        s,
      ),
      `${f} trusts user_metadata`,
    );
  }
});

test('gate: a partner flag or claim never decides access', () => {
  /* Files that may select profiles.is_partner: a badge, a list order or the writer itself. */
  for (const f of SRC.filter(
    (x) => x.includes('/api/') || x.startsWith('src/lib/') || x === 'src/middleware.js',
  )) {
    const s = code(f);
    assert.ok(!/if \([^)]*\bis_partner\b/.test(s), `${f}: a condition on profiles.is_partner`);
    if (f !== 'src/lib/partner-admin.js')
      assert.ok(!/app_metadata\??\.partner_role/.test(s), `${f}: reads partner_role`);
  }
});

test('gate: the active version is signed, and only its own module signs it', () => {
  for (const f of SRC) {
    const s = code(f);
    if (/ez_portal/.test(s))
      assert.equal(f, 'src/app/api/auth/signout/route.js', `${f} uses the old cookie`);
    if (/APP_CONTEXT_SECRET/.test(s)) assert.equal(f, 'src/lib/app-context/token.js', f);
  }
  assert.match(code('src/middleware.js'), /forwardedHeaders\.delete\(CONTEXT_HEADER\)/);
});

test('gate: an async permission check is always awaited', () => {
  const names =
    'hasCapability|isCommunityDemoViewer|isDossierSampleViewer|isQuotaExempt|isOperator|isActivePartner|mayActOnAccount|mfaRequired';
  for (const f of SRC) {
    const s = code(f);
    for (const m of s.matchAll(new RegExp(`(.{0,40})\\b(${names})\\(`, 'g'))) {
      const before = m[1];
      const line = s.slice(
        s.lastIndexOf('\n', m.index) + 1,
        s.indexOf('\n', m.index + m[0].length),
      );
      if (/function\s*$|export const/.test(before) || /export (const|async)/.test(line)) continue;
      const rest = s.slice(m.index + m[0].length, m.index + m[0].length + 80);
      const listed =
        /^\s*$/.test(before.split('\n').pop()) || /\?\s*$|withTimeout\(\s*$/.test(before);
      assert.ok(
        /(await|return|=>)\s*\(?!?\s*$/.test(before) || listed || /\.catch\(/.test(rest),
        `${f}: ${line.trim()}`,
      );
    }
  }
});

test('gate: service-role reads of council and personal tables name whose rows they want', () => {
  /* A static check cannot prove a filter is right, so it only finds queries with no owner or
     council in sight. Each one left on purpose is listed with its reason; a new one needs a
     security review and a line here (docs/security/README.md). */
  const TABLES =
    'org_positions|org_pitches|org_research_notes|org_meetings|org_grades|sonar_research_runs|sonar_saved_research|user_portfolios|portfolio_holdings|mock_portfolios|mock_trades|quant_backtest_runs';
  const OWNER =
    /user_id|org_id|owner|created_by|author|member_id|student_id|\.eq\('id'|\.in\('(id|pitch_id|run_id|note_id|meeting_id)'|\.insert\(|\.upsert\(/;
  const open = [];
  for (const f of SRC.filter((x) => x.includes('/api/') || x.startsWith('src/lib/'))) {
    const s = code(f);
    if (!/getAdminClient|getServerSupabase|getLazyAdminClient/.test(s)) continue;
    for (const m of s.matchAll(new RegExp(`\\.from\\(\\s*'(${TABLES})'\\s*\\)`, 'g'))) {
      const chunk = s.slice(m.index, m.index + 700).split(/;\s*\n/)[0];
      if (!OWNER.test(chunk)) open.push(`${f} ${m[1]}`);
    }
  }
  assert.deepEqual([...new Set(open)].sort(), REVIEWED_UNSCOPED);
});
const REVIEWED_UNSCOPED = [
  /* Two counts for the learning console; no row is read. */
  'src/app/api/admin/sonar/learning/route.js sonar_research_runs',
];
