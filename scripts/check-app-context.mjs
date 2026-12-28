#!/usr/bin/env node
/* Which version of Ezana opens, and who may open it (Dec 27 2026).
   The real middleware and API handlers, with the real Supabase client, against a stand-in
   Supabase (scripts/app-context/). Every account type of the brief goes through every door.
   Usage: npm run test:app-context */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { ACCOUNTS, ADMIN_EMAILS, ORG_A, ORG_B, account } from './app-context/accounts.mjs';
import { SERVICE_KEY, startStub, tokenFor } from './app-context/supabase-stub.mjs';
import { browserClass } from './app-context/browser.mjs';

const stub = await startStub();
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: stub.url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  ADMIN_EMAILS,
});
delete process.env.MFA_ENFORCED;
register('./app-context/loader.mjs', import.meta.url);
test.after(() => stub.close());

const { NextRequest } = await import('next/server.js');
const core = await import('../src/lib/app-context/core.js');
const { contextSecrets, readContext, signContext } =
  await import('../src/lib/app-context/token.js');
const { middleware } = await import('../src/middleware.js');
const api = (p) => import(`../src/app/api/${p}/route.js`);
const { GET: getContext, POST: postContext } = await api('app-context');

const Browser = await browserClass();

const SHARED = [
  '/company-research',
  '/market-analysis',
  '/watchlist',
  '/for-the-quants',
  '/settings',
  '/ezana-echo/some-article',
  '/sonar',
];

/* ── the reported defect ───────────────────────────────────────────────── */

test('reported: a super admin who is also a partner signs in at the Personal door and stays in Personal', async () => {
  for (const key of ['super', 'super-no-council', 'all-three', 'personal-partner']) {
    const b = new Browser(account(key));
    assert.deepEqual(await b.door('user'), { at: '/home', context: 'member' }, key);
    for (const p of SHARED) assert.equal((await b.open(p)).context, 'member', `${key} ${p}`);
  }
});

test('reported: a session with no recorded choice is Personal, never Partner', async () => {
  const b = new Browser(account('super'));
  for (const p of SHARED.filter((x) => !x.startsWith('/ezana-echo')))
    assert.equal((await b.open(p)).context, 'member', p);
  assert.equal((await b.open('/home')).at, '/home', 'membership does not send Home to Team Hub');
});

test('reported: an open Partner tab, or a stale choice, does not decide the next sign-in', async () => {
  const b = new Browser(account('super'));
  assert.equal((await b.door('partner')).at, '/partner-home');
  assert.equal((await b.open('/company-research')).context, 'partner');
  /* Old tab on /partner-home, new sign-in at the Personal door. */
  assert.equal((await b.door('user')).context, 'member');
  assert.equal((await b.page('/partner-home')).to, '/auth/switch?to=partner&next=%2Fpartner-home');
  assert.equal(
    (await b.open('/company-research')).context,
    'member',
    'visiting the link changed nothing',
  );
  /* The same after Organization. */
  await b.door('org');
  assert.equal((await b.door('user')).context, 'member');
});

/* ── every account, every door ─────────────────────────────────────────── */

const may = (a) => ({ user: true, partner: a.partner, org: a.orgs.length > 0 });
for (const a of ACCOUNTS.filter((x) => !x.disabled))
  test(`${a.key}: each door opens its own version or refuses`, async () => {
    const b = new Browser(a);
    const doors = {
      user: ['member', '/home'],
      partner: ['partner', '/partner-home'],
      org: ['org', '/org-team-hub'],
    };
    for (const [door, [context, home]] of Object.entries(doors)) {
      const r = await b.door(door);
      if (!may(a)[door]) assert.deepEqual(r, { refused: 403, code: 'not_allowed' }, door);
      else if (door === 'org' && a.orgs.length > 1) {
        assert.deepEqual(r, { refused: 409, code: 'choose_organization' });
        assert.equal((await b.choose('org', ORG_B)).status, 200);
        assert.equal(b.jar.get('ez_org'), ORG_B);
      } else {
        assert.deepEqual(r, { at: home, context }, door);
        for (const p of SHARED) assert.equal((await b.open(p)).context, context, `${door} ${p}`);
        /* Refresh, and a new tab with the same cookies. */
        assert.equal((await b.open('/company-research')).context, context);
      }
    }
    const list = await b.call(getContext, '/api/app-context');
    assert.deepEqual(
      list.data.environments.map((e) => e.id),
      ['member', a.partner && 'partner', a.orgs.length && 'org'].filter(Boolean),
      'the switcher offers only what the account may open',
    );
  });

test('signed out: every app page goes to the right door, and the API refuses', async () => {
  const b = new Browser();
  assert.match((await b.page('/home')).to, /^\/auth\/signin\?/);
  assert.match((await b.page('/partner-home')).to, /^\/auth\/partner\/signin\?/);
  assert.match((await b.page('/org-team-hub/pitches')).to, /^\/auth\/org-login\?/);
  assert.equal((await b.call(getContext, '/api/app-context')).status, 401);
  assert.equal((await b.choose('partner')).status, 401);
});

test('suspended: no version opens', async () => {
  const b = new Browser(account('suspended'));
  assert.equal((await b.choose('partner')).status, 403);
  for (const p of ['/home', '/partner-home', '/org-team-hub', '/company-research'])
    /* The first refusal also signs the session out, so each page gets a fresh one. */
    assert.equal((await new Browser(account('suspended')).page(p)).to, '/account-locked', p);
});

/* ── switching, sessions, revocation ───────────────────────────────────── */

test('switching: explicit, checked, and it changes no role', async () => {
  const b = new Browser(account('all-three'));
  await b.door('user');
  const before = JSON.stringify([stub.db.partners, stub.db.org_members, stub.db.profiles]);
  for (const [c, home] of [
    ['partner', '/partner-home'],
    ['org', '/org-team-hub'],
    ['member', '/home'],
  ]) {
    assert.deepEqual((await b.choose(c)).data, { ok: true, context: c, home });
    assert.equal((await b.open('/home')).at, home);
    assert.equal(
      (await b.open('/home-dashboard')).at,
      { partner: '/partner-dashboard', org: '/org-team-hub', member: '/home-dashboard' }[c],
    );
  }
  assert.equal(JSON.stringify([stub.db.partners, stub.db.org_members, stub.db.profiles]), before);
});

test('an environment’s page never opens inside another one', async () => {
  const b = new Browser(account('all-three'));
  await b.door('partner');
  assert.match(
    (await b.page('/org-team-hub/pitches?x=1')).to,
    /to=org&next=%2Forg-team-hub%2Fpitches%3Fx%3D1/,
  );
  await b.choose('org');
  assert.match((await b.page('/partner-learning')).to, /to=partner/);
  assert.equal(core.landingFor('member', '/partner-home'), '/home');
  assert.equal(core.landingFor('org', '/company-research'), '/company-research');
});

test('a link to an environment’s page opens it only when nothing was chosen yet', async () => {
  const yes = new Browser(account('council'));
  assert.deepEqual(await yes.open('/org-team-hub/pitches'), {
    at: '/org-team-hub/pitches',
    context: 'org',
  });
  const no = new Browser(account('personal'));
  assert.match((await no.page('/org-team-hub')).to, /^\/auth\/switch\?to=org/);
});

test('the unsigned cookie from before is not read at all', async () => {
  const b = new Browser(account('partner'));
  b.jar.set('ez_portal', 'partner');
  assert.equal((await b.open('/company-research')).context, 'member', 'even for a real partner');
});

test('revoked access: the next check falls back to Personal; pages and APIs already refuse', async () => {
  const b = new Browser(account('all-three'));
  await b.door('partner');
  stub.db.partners.find((p) => p.user_id === b.user.id).status = 'revoked';
  assert.equal((await b.call(getContext, '/api/app-context')).data.context, 'member');
  assert.equal((await b.open('/company-research')).context, 'member', 'the cookie was replaced');
  assert.equal((await b.choose('partner')).status, 403);
  await b.choose('org');
  stub.db.org_members.filter((m) => m.user_id === b.user.id).forEach((m) => (m.is_active = false));
  assert.equal((await b.call(getContext, '/api/app-context')).data.context, 'member');
  stub.reset();
});

test('tabs: one version per browser; a page left open in another one is told, not answered', async () => {
  const { GET: history } = await api('sonar/history');
  const b = new Browser(account('all-three'));
  await b.door('user');
  const from = (drawnIn) =>
    b.call(history, '/api/sonar/history', { headers: { [core.PAGE_CONTEXT_HEADER]: drawnIn } });
  assert.equal((await from('member')).status, 200);
  /* Another tab signs in at, or switches to, Partner; then two switch at once: the last wins. */
  await b.choose('partner');
  assert.deepEqual(
    [(await from('member')).status, (await from('member')).data.code],
    [409, 'context_changed'],
  );
  assert.equal((await from('partner')).status, 200);
  await Promise.all([b.choose('org'), b.choose('member')]);
  const now = (await b.open('/company-research')).context;
  assert.ok(['org', 'member'].includes(now));
  assert.equal((await from(now)).status, 200);
  assert.equal((await from('partner')).status, 409, 'an old tab cannot bring its version back');
  assert.equal((await b.open('/company-research')).context, now);
  /* Choosing a version and signing out are always answered. */
  const choose = await b.call(postContext, '/api/app-context', {
    method: 'POST',
    body: { context: 'member' },
    headers: { [core.PAGE_CONTEXT_HEADER]: 'partner' },
  });
  assert.equal(choose.status, 200);
  assert.equal((await from('nonsense')).status, 200, 'an unknown label is ignored');
});

test('a refusal by the middleware stops the request, instead of being passed over', async () => {
  const { GET: history } = await api('sonar/history');
  const b = new Browser(account('personal'));
  await b.door('user');
  assert.equal((await b.call(history, '/api/sonar/history')).status, 200);
  stub.db.profiles.find((p) => p.id === b.user.id).is_disabled = true;
  const locked = await b.call(history, '/api/sonar/history');
  assert.deepEqual([locked.status, locked.data.code], [403, 'ACCOUNT_DISABLED']);
  stub.reset();
  /* A status set beside headers copied from NextResponse.next() is ignored by Next.js. */
  const src = readFileSync('src/middleware.js', 'utf8');
  assert.doesNotMatch(src, /\.\.\.Object\.fromEntries\(response\.headers\)/);
  for (const m of src.matchAll(/status: (\d+),\s*headers: response\.headers/g))
    assert.equal(m[1], '200', 'only the CORS preflight may pass them on');
  for (const code of ['RATE_LIMITED', 'context_changed']) {
    const at = src.indexOf(`code: '${code}'`);
    assert.match(src.slice(at, at + 160), /headers: refusalHeaders\(response/, code);
  }
  assert.match(src, /const refuseLock = [\s\S]{0,240}headers: refusalHeaders\(response/);
});

test('another site cannot switch the version', async () => {
  const b = new Browser(account('partner'));
  await b.door('user');
  for (const headers of [{ origin: 'https://evil.example' }, { 'sec-fetch-site': 'cross-site' }])
    assert.equal(
      (
        await b.call(postContext, '/api/app-context', {
          method: 'POST',
          body: { context: 'partner' },
          headers,
        })
      ).status,
      403,
    );
  assert.equal((await b.open('/company-research')).context, 'member');
});

test('another person on the same browser starts clean', async () => {
  const b = new Browser(account('super'));
  await b.door('partner');
  const left = b.jar.get(core.CONTEXT_COOKIE);
  b.signIn(account('partner'));
  assert.equal(b.jar.get(core.CONTEXT_COOKIE), left, 'the cookie is still there');
  assert.equal((await b.open('/company-research')).context, 'member', 'and means nothing for them');
  const { GET: signOut } = await api('auth/signout');
  const res = await signOut(b.request('/api/auth/signout'));
  b.keep(res);
  for (const c of [core.CONTEXT_COOKIE, 'ez_portal', 'ez_org']) assert.ok(!b.jar.has(c), c);
});

test('"use a different account" signs out first, and goes only to our own pages', async () => {
  const { POST } = await api('auth/signout');
  const send = async (fields) => {
    const b = new Browser(account('personal'));
    const shell = b.request('/api/auth/signout');
    const res = await POST(
      new shell.constructor(shell.url, {
        method: 'POST',
        headers: {
          cookie: shell.headers.get('cookie'),
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(fields).toString(),
      }),
    );
    assert.equal(res.status, 303);
    const to = new URL(res.headers.get('location'));
    return to.pathname + to.search;
  };
  assert.equal(await send({}), '/auth/login');
  assert.equal(
    await send({ to: 'signin', next: '/watchlist' }),
    '/auth/signin?redirect=%2Fwatchlist',
  );
  assert.equal(
    await send({ to: 'signup', next: '/home', ref: 'ab12' }),
    '/auth/signup?redirect=%2Fhome&ref=AB12',
  );
  for (const next of ['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)'])
    assert.equal(await send({ to: 'signin', next }), '/auth/signin?redirect=%2Fhome', next);
  assert.equal(await send({ to: 'https://evil.test' }), '/auth/login');
  assert.equal(await send({ to: 'signup', ref: '<script>' }), '/auth/signup?redirect=%2Fhome');
  /* Nothing answers a Server Action: there are none (scripts/check-security-invariants.mjs). */
  const { middleware } = await import('../src/middleware.js');
  const call = new Browser(account('personal')).request('/auth/continue', {
    method: 'POST',
    headers: { 'next-action': 'abc' },
  });
  assert.equal((await middleware(call)).status, 404);
});

/* ── tampering ─────────────────────────────────────────────────────────── */

test('the record cannot be edited, moved, replayed in a new session or outlive its date', async () => {
  const who = { userId: 'u1', sessionId: 's1' };
  const ids = { ...who, secret: 'k', secrets: ['k'] };
  const v = await signContext({ context: 'member', ...ids });
  assert.equal(await readContext(v, ids), 'member');
  assert.equal(await readContext(v.replace('member', 'partner'), ids), null);
  assert.equal(await readContext(v, { ...ids, userId: 'u2' }), null);
  assert.equal(await readContext(v, { ...ids, sessionId: 's2' }), null);
  assert.equal(await readContext(v, { ...ids, secrets: ['other'] }), null);
  assert.equal(await readContext(v, { ...ids, now: Date.now() + 40 * 864e5 }), null);
  assert.equal(await signContext({ context: 'admin', ...ids }), null);
  assert.equal(await signContext({ context: 'org', ...ids, secret: '' }), null);

  /* Keys: the dedicated one replaces the shared one at once; the last one is accepted while it
     is named, then not. A short key is the same as none. */
  const env = (e) => contextSecrets({ SUPABASE_SERVICE_ROLE_KEY: 'x', ...e });
  const [k1, k2] = ['a'.repeat(32), 'b'.repeat(32)];
  assert.deepEqual(env({ APP_CONTEXT_SECRET: k1 }), [k1]);
  assert.deepEqual(env({ APP_CONTEXT_SECRET: k2, APP_CONTEXT_SECRET_PREVIOUS: k1 }), [k2, k1]);
  assert.ok(!env({ APP_CONTEXT_SECRET: 'short' }).includes('short'));
  const old = await signContext({ context: 'partner', ...who, secret: k1 });
  assert.equal(await readContext(old, { ...who, secrets: [k2, k1] }), 'partner');
  assert.equal(await readContext(old, { ...who, secrets: [k2] }), null);
  process.env.APP_CONTEXT_SECRET = k1;
  const b = new Browser(account('partner'));
  await b.door('partner');
  process.env.APP_CONTEXT_SECRET = k2;
  assert.equal((await b.open('/company-research')).context, 'member', 'Personal, still signed in');
  delete process.env.APP_CONTEXT_SECRET;
});

test('forged cookies, headers, metadata and ids open nothing', async () => {
  const b = new Browser({ ...account('personal') });
  await b.door('user');
  b.jar.set(core.CONTEXT_COOKIE, 'v1.partner.4102444800.deadbeef');
  assert.equal((await b.open('/company-research')).context, 'member');
  const header = { [core.CONTEXT_HEADER]: 'org' };
  assert.equal(
    (await b.page('/company-research', { headers: header })).context,
    'member',
    'a client’s own header is dropped',
  );
  /* user_metadata is written by its owner: it counts for nothing. */
  account('personal').user_metadata = { partner_role: 'both', role: 'admin', is_super_admin: true };
  assert.equal((await b.choose('partner')).status, 403);
  delete account('personal').user_metadata;
  assert.equal((await b.choose('org', ORG_A)).status, 403);
  assert.equal((await b.choose('superadmin')).status, 400);
  const c = new Browser(account('council'));
  assert.equal((await c.choose('org', ORG_B)).status, 403, 'a council they are not in');
  c.jar.set('ez_org', ORG_B);
  assert.equal((await c.choose('org')).status, 200);
  assert.equal(c.jar.get('ez_org'), ORG_A, 'a forged council cookie is replaced by their own');
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(
    stub.db.security_audit_log.some((r) => r.event_type === 'app_context_denied'),
    'refusals are recorded',
  );
});

test('admin rights: checked on the server, the same in every version, and they pick none', async () => {
  const { GET: isAdmin } = await api('auth/is-admin');
  const { GET: learning } = await api('admin/waitlist');
  const s = new Browser(account('super'));
  for (const door of ['user', 'partner', 'org']) {
    await s.door(door);
    assert.equal((await s.call(isAdmin, '/api/auth/is-admin')).data.isAdmin, true, door);
    assert.equal((await s.call(learning, '/api/admin/waitlist')).status, 200, door);
  }
  for (const key of ['personal', 'partner', 'council', 'all-three']) {
    const b = new Browser(account(key));
    assert.equal((await b.call(isAdmin, '/api/auth/is-admin')).data.isAdmin, false, key);
    assert.equal((await b.call(learning, '/api/admin/waitlist')).status, 403, key);
  }
  const none = new Browser(account('super-no-council'));
  assert.equal((await none.door('org')).refused, 403, 'admin rights are not a council membership');
});

/* ── Sonar, plans and council data follow the version in use ───────────── */

test('Sonar: the seat and datasets are those of the version in use', async () => {
  const { GET } = await api('sonar/entitlements');
  const seat = async (b) => {
    const { data } = await b.call(GET, '/api/sonar/entitlements');
    const ids = data.available.map((d) => d.id);
    return [
      data.version,
      ids.includes('org-internal'),
      ids.includes('partner-analytics'),
      data.planTier,
    ];
  };
  const b = new Browser(account('super'));
  await b.door('user');
  assert.deepEqual(await seat(b), ['regular', false, false, 2]);
  await b.door('partner');
  assert.deepEqual(await seat(b), ['partner', false, true, 2]);
  await b.door('org');
  assert.deepEqual(await seat(b), ['org', true, false, 2]);
  const lapsed = new Browser(account('lapsed'));
  await lapsed.door('user');
  assert.deepEqual(await seat(lapsed), ['regular', false, false, 0], 'a cancelled plan is free');
});

test('Sonar: Personal has no council scope for the research engine', async () => {
  const { resolveResearchAccess } = await import('../src/lib/sonar/engine/access.js');
  const { getAdminClient } = await import('../src/lib/supabase/index.js');
  const { resolveOrgContext } = await import('../src/lib/sonar/adaptive/org-deps.js');
  const run = async (b) => {
    let out;
    await b.call(async (req) => {
      const a = await resolveResearchAccess(req, getAdminClient());
      const org = await resolveOrgContext(req, a.user, getAdminClient());
      out = [a.scope.orgId, a.version, org?.orgId || null];
      return Response.json({});
    }, '/api/sonar/research');
    return out;
  };
  const b = new Browser(account('super'));
  await b.door('user');
  assert.deepEqual(await run(b), [null, 'regular', null]);
  await b.door('org');
  assert.deepEqual(await run(b), [ORG_A, 'org', ORG_A]);
  await b.door('partner');
  assert.deepEqual(await run(b), [null, 'partner', null]);
});

test('Sonar history: a council’s questions are listed and opened only in that council', async () => {
  const { GET } = await api('sonar/history');
  const b = new Browser(account('two-councils'));
  const list = async () =>
    (await b.call(GET, '/api/sonar/history')).data.items.map((i) => i.question);
  await b.door('user');
  assert.deepEqual(await list(), ['personal question']);
  const councilRun = stub.db.sonar_research_runs.find(
    (r) => r.user_id === b.user.id && r.org_id === ORG_A,
  );
  assert.equal((await b.call(GET, `/api/sonar/history?id=${councilRun.id}`)).status, 404);
  await b.choose('org', ORG_A);
  assert.deepEqual(await list(), ['council question 1']);
  assert.equal((await b.call(GET, `/api/sonar/history?id=${councilRun.id}`)).status, 200);
  await b.choose('org', ORG_B);
  assert.deepEqual(await list(), ['council question 2']);
  assert.equal((await b.call(GET, `/api/sonar/history?id=${councilRun.id}`)).status, 404);
});

/* Dec 28 2026, the owner's decision: what else an account may open neither helps nor hinders
   sharing. Where the research was made does, so switching to Personal still publishes nothing of a
   council's (test:sonar-scope has every kind of account). */
test('sharing: a council’s research stays put when its author switches to Personal', async () => {
  const { isPublishable } = await import('../src/lib/sonar/data-scope.js');
  const me = account('personal-council').id;
  const made = (context, org_id = null) => ({
    user_id: me,
    org_id,
    report: { dataScope: { scope: 'public', rule: 2, reasons: [], context } },
  });
  assert.equal(isPublishable(made('organization', ORG_A), me), false);
  assert.equal(isPublishable(made('organization'), me), false, 'even with the council left off');
  assert.equal(isPublishable(made('partner'), me), false);
  assert.equal(isPublishable(made('personal'), me), true);
  assert.equal(isPublishable(made('personal'), account('super').id), false, 'not their own');
});

test('plans: Personal uses the Personal plan; admin access is one documented exception', async () => {
  const { resolvePlanAccess, accessAllows } = await import('../src/lib/billing/feature-access.js');
  const access = async (key, door) => {
    const b = new Browser(account(key));
    await b.door(door);
    let out;
    await b.call(async () => {
      out = await resolvePlanAccess({
        id: b.user.id,
        email: b.user.email,
        email_confirmed_at: '2026-01-01',
        created_at: '2025-01-01',
        app_metadata: {},
      });
      return Response.json({});
    }, '/api/quants/x');
    return [out.scope, accessAllows(out, 'quant-lab')];
  };
  assert.deepEqual(await access('partner', 'user'), ['retail', false]);
  assert.deepEqual(await access('partner', 'partner'), ['partner', true]);
  assert.deepEqual(await access('council', 'user'), ['retail', false]);
  assert.deepEqual(await access('council', 'org'), ['org', true]);
  assert.deepEqual(await access('super', 'user'), ['admin', true]);
});

test('council routes check membership whatever version is claimed', async () => {
  const { GET } = await api('org/status');
  for (const key of ['personal', 'partner', 'super-no-council', 'revoked']) {
    const b = new Browser(account(key));
    b.jar.set('ez_org', ORG_A);
    const r = await b.call(GET, '/api/org/status', { headers: { [core.CONTEXT_HEADER]: 'org' } });
    assert.equal(r.data.isOrgUser, false, key);
    assert.ok(!JSON.stringify(r.data).includes('Alpha'), key);
  }
});

test('an archived council is closed everywhere at once, and opening it gives back the same access', async () => {
  const { GET: status } = await api('org/status');
  const { POST: switchOrg } = await api('org/switch');
  const { GET: history } = await api('sonar/history');
  const { GET: invite } = await api('org/invites/accept');
  const { getOrgMemberForUser } = await import('../src/lib/org-trading-server.js');
  const { councilMemberPostingRefusal } =
    await import('../src/lib/community/council-member-gate.js');
  const { getAdminClient } = await import('../src/lib/supabase/index.js');
  const set = (open) => {
    for (const m of stub.db.org_members)
      if (m.org_id === ORG_A) m.organizations = { ...m.organizations, is_active: open };
    stub.db.org_invites = [
      {
        id: 'i',
        token: 'a'.repeat(32),
        org_id: ORG_A,
        email: 'n@example.test',
        role: 'analyst',
        status: 'pending',
        organizations: { is_active: open },
      },
    ];
  };
  const look = async (key) => {
    const b = new Browser(account(key));
    const door = await b.door('org');
    const s = (await b.call(status, '/api/org/status')).data;
    const envs = (await b.call(getContext, '/api/app-context')).data;
    const sw = await b.call(switchOrg, '/api/org/switch', {
      method: 'POST',
      body: { orgId: ORG_A },
    });
    const runs = (await b.call(history, '/api/sonar/history')).data.items.map((i) => i.question);
    /* The server's own key does not see past it either. */
    const byServer = await getOrgMemberForUser(getAdminClient(), b.user.id, {
      preferredOrgId: ORG_A,
    });
    return {
      door: door.refused || 'open',
      member: s.isOrgUser === true,
      offered: envs.organizations.map((o) => o.id),
      switched: sw.status,
      runs,
      byServer: byServer?.org_id || null,
      blockedFromCommunity: Boolean(await councilMemberPostingRefusal(getAdminClient(), b.user.id)),
    };
  };
  set(true);
  const before = {
    one: await look('council'),
    three: await look('all-three'),
    left: await look('revoked'),
  };
  assert.deepEqual([before.one.door, before.one.member, before.one.switched], ['open', true, 200]);
  /* A page already open, in a session that chose the council. */
  const open = new Browser(account('council'));
  await open.door('org');
  assert.equal((await open.call(status, '/api/org/status')).data.isOrgUser, true);

  set(false);
  assert.equal((await open.call(status, '/api/org/status')).data.isOrgUser, false, 'at once');
  assert.deepEqual(
    (await open.call(history, '/api/sonar/history')).data.items.map((i) => i.question),
    ['personal question'],
  );
  for (const key of ['council', 'all-three', 'super']) {
    const r = await look(key);
    assert.equal(r.door, 403, key);
    assert.deepEqual(
      [r.member, r.offered, r.switched, r.byServer, r.blockedFromCommunity],
      [false, [], 403, null, false],
      key,
    );
    assert.ok(!r.runs.some((q) => /council/.test(q)), key);
  }
  const two = await look('two-councils');
  assert.deepEqual([two.offered, two.byServer], [[ORG_B], ORG_B], 'the other council stays');
  const inv = await new Browser().call(invite, `/api/org/invites/accept?token=${'a'.repeat(32)}`);
  assert.deepEqual([inv.status, inv.data.code], [410, 'archived']);

  set(true);
  assert.deepEqual(
    {
      one: await look('council'),
      three: await look('all-three'),
      left: await look('revoked'),
    },
    before,
  );
  /* A state that cannot be read is closed. */
  for (const m of stub.db.org_members) if (m.org_id === ORG_A) m.organizations = null;
  assert.equal((await look('council')).door, 403);
});

test('every place that decides a council seat asks whether the council is open', () => {
  /* The caller's own seat: a membership looked up by the signed-in person's id. */
  const files = readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f));
  const seats = files.filter((f) => {
    const s = readFileSync(`src/${f}`, 'utf8');
    return [...s.matchAll(/from\('org_members'\)[\s\S]{0,260}?;/g)].some(
      (m) =>
        /\.eq\('user_id', (?:user\.id|userId|user\?\.id)\)/.test(m[0]) &&
        !/is_active \)|organizations|councilIsOpen/.test(m[0]),
    );
  });
  assert.deepEqual(seats.sort(), [
    'app/(dashboard)/onboarding/page.js' /* which questionnaire to show; the database hides an archived seat */,
    'app/api/org/invites/accept/route.js' /* whether they joined before; the invite was checked */,
    'app/api/sonar/research/route.js' /* after the seat was resolved for the same council */,
    'components/TutorialWalkthrough.js' /* which tour to show; as above */,
    'lib/account/last-in-charge.js' /* who may close their account */,
  ]);
});

test('second factor: a door can be chosen before the code; nothing else is told', async () => {
  process.env.MFA_ENFORCED = 'true';
  const a = account('super');
  a.factors = [{ id: 'f', status: 'verified', factor_type: 'totp' }];
  const b = new Browser(a);
  assert.equal((await b.choose('partner')).status, 200);
  assert.equal((await b.call(getContext, '/api/app-context')).data.error, 'mfa_required');
  assert.match((await b.page('/partner-home')).to, /^\/auth\/mfa\?/);
  /* Before the code the database shows it nothing, so no page may decide anything from that: not
     which version this is, not that the account is new, locked or no longer a partner. */
  for (const page of [
    '/home',
    '/home-dashboard',
    '/partner-dashboard',
    '/org-team-hub',
    '/settings',
  ]) {
    const fresh = new Browser(a);
    const r = await fresh.page(page);
    assert.match(r.to, /^\/auth\/mfa\?redirect=/, page);
    assert.equal(fresh.jar.has(core.CONTEXT_COOKIE), false, `${page}: nothing recorded`);
  }
  assert.equal((await b.page('/auth/mfa')).to, null, 'the code page itself opens');
  /* With the code: the version chosen at the door. */
  const door = new Browser(a, 'same-session');
  assert.equal((await door.choose('partner')).status, 200);
  const jar = new Map(door.jar);
  door.signIn(a, 'same-session', 'aal2');
  door.jar.set(core.CONTEXT_COOKIE, jar.get(core.CONTEXT_COOKIE));
  assert.equal((await door.open('/home')).context, 'partner');
  delete a.factors;
  delete process.env.MFA_ENFORCED;
});

test('second factor: a backup authenticator can be added, and its codes are accepted', () => {
  const panel = readFileSync('src/components/settings/MfaSetupPanel.jsx', 'utf8');
  assert.match(panel, /factors\.length === 1 &&[\s\S]*Add a backup authenticator/);
  const card = readFileSync('src/components/auth/MfaChallengeCard.jsx', 'utf8');
  assert.match(card, /for \(const factorId of factorIds\)/);
});

test('tabs: another tab hears about a switch; the one that switched does not', async () => {
  const { announceContext, onContextChange } = await import('../src/lib/app-context/client.js');
  const heard = [];
  const off = onContextChange((m) => heard.push(m.context));
  announceContext('partner');
  const other = new BroadcastChannel('ezana.app-context');
  other.postMessage({ context: 'org', tab: 'other' });
  await new Promise((r) => setTimeout(r, 60));
  other.close();
  off();
  assert.deepEqual(heard, ['org']);
});

/* ── guards against bringing it back ───────────────────────────────────── */

const files = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(js|jsx)$/.test(f) ? [p] : [];
  });
const SRC = files('src').filter((f) => !f.includes('_legacy'));
const read = (f) => readFileSync(f, 'utf8');

test('guard: one source for the active version', () => {
  for (const f of SRC) {
    const s = read(f);
    assert.ok(!/partnerMode|orgMode|setPortal|usePortal|lib\/auth\/portal/.test(s), f);
    if (
      !f.includes('app-context') &&
      !f.endsWith('middleware.js') &&
      !f.endsWith('auth/signout/route.js')
    )
      assert.ok(!/['"]ez_(ctx|portal)['"]/.test(s), `${f} handles the context cookie itself`);
  }
  /* The shell reads the context, never a role. */
  for (const f of [
    'src/components/Layout/ConditionalNavbar.js',
    'src/components/Layout/MobileBottomNav.jsx',
    'src/components/partner/PartnerChromeEffects.jsx',
    'src/app/(dashboard)/layout.js',
  ]) {
    assert.match(read(f), /useAppContext\(\)/, f);
    assert.ok(!/usePartner|hasPartnerAccess|useIsAdmin/.test(read(f)), f);
  }
  for (const f of [
    'src/components/auth/SignInCard.js',
    'src/components/auth/OrgSignInCard.js',
    'src/app/auth/callback/AuthCallbackClient.js',
  ])
    assert.ok(
      !/isActivePartner|from\('partners'\)|from\('org_members'\)|partner_role/.test(read(f)),
      `${f} decides from a role`,
    );
});

test('guard: shared server code takes its council or partner scope from the context', () => {
  /* Files outside the council and partner areas that may ask about membership or partner
     status directly, and why. A new one belongs on contextSeat / contextOrgMember. */
  const ALLOWED = {
    'src/middleware.js': 'the first choice of a session, checked',
    'src/lib/app-context/server.js': 'the resolver',
    'src/lib/partner-access.js': 'the definition',
    'src/app/api/community/creator-calls/route.js': 'publishing a call is a partner capability',
    'src/app/api/community/posts/route.js': 'which post types a partner may publish',
    'src/app/api/community/me/route.js': 'which post types to offer',
    'src/lib/org-trading-server.js': 'the definition',
    'src/lib/partner-server.js': 'the Partner page gate',
    'src/lib/partner-admin.js': 'granting and revoking, admin only',
    'src/lib/partner-payouts.js': 'Partner payouts',
    'src/lib/sonar/saved-server.js': 'the sharing rule restricts by what the account is',
    'src/lib/sonar/adaptive/org-deps.js': 'returns nothing outside Organization',
    'src/lib/competitions/retail/access.js': 'hosting is a Partner capability',
    'src/app/api/partner/status/route.js': 'reports the caller’s own status',
    'src/app/api/echo/writer-application/route.js': 'reports the caller’s own status',
    'src/app/api/market-opportunities/org/route.js': 'a council route, asked for by name',
  };
  const bad = SRC.filter((f) =>
    /\b(getCurrentOrgMember|getOrgMemberForUser|isActivePartner)\(/.test(read(f)),
  )
    .filter(
      (f) =>
        !/(api\/org|\(dashboard\)\/(org-|partner-|council-rankings)|lib\/org|lib\/pitch|lib\/community\/council)/.test(
          f,
        ),
    )
    .filter((f) => !ALLOWED[f]);
  assert.deepEqual(bad, []);
});

test('guard: admin status never comes from what a user can edit', () => {
  for (const f of SRC) {
    const s = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.ok(
      !/user_metadata\??\.(role|partner_role|is_admin|is_super_admin)/.test(s),
      `${f} trusts user_metadata`,
    );
  }
  for (const f of SRC.filter((x) => x.includes('api/admin/')))
    assert.match(read(f), /withAdmin\(/, f);
});
