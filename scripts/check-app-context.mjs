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
const { readContext, signContext } = await import('../src/lib/app-context/token.js');
const { middleware } = await import('../src/middleware.js');
const api = (p) => import(`../src/app/api/${p}/route.js`);
const { GET: getContext, POST: postContext } = await api('app-context');

/** One browser: a cookie jar that goes through the middleware, then the handler. */
class Browser {
  jar = new Map();
  constructor(user, session) {
    if (user) this.signIn(user, session);
  }
  signIn(user, session = `s-${user.key}-${Math.random()}`, aal) {
    this.user = user;
    this.session = session;
    const value = {
      access_token: tokenFor(user, session, aal),
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 4102444800,
      user: { id: user.id, email: user.email, factors: user.factors || [] },
    };
    this.jar.set(
      'sb-127-auth-token',
      `base64-${Buffer.from(JSON.stringify(value)).toString('base64url')}`,
    );
  }
  request(url, { method = 'GET', body, headers = {} } = {}) {
    return new NextRequest(new URL(url, 'https://ezana.world'), {
      method,
      headers: {
        cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '),
        'x-forwarded-for': '203.0.113.9',
        ...headers,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }
  keep(res) {
    for (const c of res.cookies.getAll()) {
      if (c.maxAge === 0 || !c.value) this.jar.delete(c.name);
      else this.jar.set(c.name, c.value);
    }
  }
  /** What the page would be rendered with. */
  async page(url, opts) {
    const res = await middleware(this.request(url, opts));
    this.keep(res);
    const loc = res.headers.get('location');
    return {
      context: res.headers.get(`x-middleware-request-${core.CONTEXT_HEADER}`),
      to: loc ? new URL(loc).pathname + new URL(loc).search : null,
    };
  }
  /** Follows redirects like a browser does. */
  async open(url) {
    let at = url;
    for (let i = 0; i < 6; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const p = await this.page(at);
      if (!p.to) return { at, context: p.context };
      at = p.to;
    }
    throw new Error(`redirect loop at ${at}`);
  }
  async call(handler, url, opts = {}) {
    const pre = await middleware(this.request(url, opts));
    if (pre.status >= 400) return { status: pre.status, data: await pre.json() };
    const verified = pre.headers.get(`x-middleware-request-${core.CONTEXT_HEADER}`);
    const headers = { ...(opts.headers || {}) };
    delete headers[core.CONTEXT_HEADER];
    const request = this.request(url, {
      ...opts,
      headers: { ...headers, ...(verified ? { [core.CONTEXT_HEADER]: verified } : {}) },
    });
    globalThis.__request = request;
    const res = await handler(request, { params: {} });
    if (res.cookies) this.keep(res);
    return { status: res.status, data: await res.json().catch(() => null) };
  }
  choose(context, organizationId) {
    return this.call(postContext, '/api/app-context', {
      method: 'POST',
      body: { context, ...(organizationId ? { organizationId } : {}) },
    });
  }
  /** A sign-in door: a new session, then the door's choice. */
  async door(variant, user = this.user) {
    this.signIn(user);
    const r = await this.choose(core.contextForDoor(variant));
    return r.status === 200 ? this.open('/home') : { refused: r.status, code: r.data?.code };
  }
}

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

test('sessions from before: the old cookie is a hint, checked, then gone', async () => {
  const b = new Browser(account('partner'));
  b.jar.set('ez_portal', 'partner');
  assert.equal((await b.open('/company-research')).context, 'partner');
  const forged = new Browser(account('personal'));
  forged.jar.set('ez_portal', 'partner');
  assert.equal((await forged.open('/company-research')).context, 'member');
  await b.choose('member');
  assert.ok(!b.jar.has('ez_portal'));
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

/* ── tampering ─────────────────────────────────────────────────────────── */

test('the record cannot be edited, moved, replayed in a new session or outlive its date', async () => {
  const ids = { userId: 'u1', sessionId: 's1', secret: 'k' };
  const v = await signContext({ context: 'member', ...ids });
  assert.equal(await readContext(v, ids), 'member');
  assert.equal(await readContext(v.replace('member', 'partner'), ids), null);
  assert.equal(await readContext(v, { ...ids, userId: 'u2' }), null);
  assert.equal(await readContext(v, { ...ids, sessionId: 's2' }), null);
  assert.equal(await readContext(v, { ...ids, secret: 'other' }), null);
  assert.equal(await readContext(v, { ...ids, now: Date.now() + 40 * 864e5 }), null);
  assert.equal(await signContext({ context: 'admin', ...ids }), null);
  assert.equal(await signContext({ context: 'org', ...ids, secret: '' }), null);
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

test('sharing: a council member cannot publish research by switching to Personal', async () => {
  const { sonarSeat } = await import('../src/lib/sonar/saved-server.js');
  const { getUserClient } = await import('../src/lib/supabase/index.js');
  const b = new Browser(account('personal-council'));
  await b.door('user');
  await b.call(async () => {
    assert.equal(await sonarSeat(getUserClient(), b.user), 'org');
    return Response.json({});
  }, '/api/sonar/saved');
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

test('second factor: a door can be chosen before the code; nothing else is told', async () => {
  process.env.MFA_ENFORCED = 'true';
  const a = account('super');
  a.factors = [{ id: 'f', status: 'verified', factor_type: 'totp' }];
  const b = new Browser(a);
  assert.equal((await b.choose('partner')).status, 200);
  assert.equal((await b.call(getContext, '/api/app-context')).data.error, 'mfa_required');
  assert.match((await b.page('/partner-home')).to, /^\/auth\/mfa\?/);
  delete a.factors;
  delete process.env.MFA_ENFORCED;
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

test('guard: admin status comes from the server list or app_metadata only', () => {
  for (const f of SRC) {
    const s = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.ok(
      !/user_metadata\??\.(role|partner_role|is_admin|is_super_admin)/.test(s),
      `${f} trusts user_metadata`,
    );
  }
  for (const f of SRC.filter((x) => x.includes('api/admin/')))
    assert.match(
      read(f),
      /isAdminUser|requireAdminAccess|requireWaitlistAdmin|isAdmin\(request\)/,
      f,
    );
});
