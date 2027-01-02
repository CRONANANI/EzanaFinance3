/**
 * Demo accounts for prospects: what one may open (src/lib/auth/demo-scope.js), as the real middleware
 * answers it, and how a link is made, opened, switched off and started again (src/lib/demo/access.js).
 * The database side is check-demo-access-db.mjs. Usage: npm run test:middleware
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';

register('./demo-test-loader.mjs', import.meta.url);
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://stub.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'stub';
delete process.env.DEMO_ACCESS;

const S = await import('../src/lib/auth/demo-scope.js');
const { NextRequest } = await import('next/server');
const { middleware } = await import('../src/middleware.js');

const ME = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'aaaaaaaa-0000-4000-8000-000000000002';
const SITE = 'https://ezana.world';
const later = () => new Date(Date.now() + 86400000).toISOString();
const demoUser = (until = later()) => ({
  id: ME,
  email: 'demo@demo.ezana.world',
  app_metadata: { access_scope: 'demo', demo_id: 'd', demo_until: until },
});
const PROFILE = {
  is_disabled: false,
  email_verified: true,
  investor_questionnaire_completed: true,
};
const as = (user, more = {}) => {
  globalThis.demoTest = { user, profile: PROFILE, hits: [], ...more };
  return globalThis.demoTest;
};
const ask = (path, method = 'GET') =>
  middleware(
    new NextRequest(`${SITE}${path}`, { method, headers: { cookie: 'sb-stub-auth-token=x' } }),
  );
/* The address keeps the slash at its end that the visitor typed. */
const goesTo = (res) =>
  res.headers.get('location')
    ? new URL(res.headers.get('location')).pathname.replace(/(.)\/$/, '$1')
    : null;

test('the six pages left out are closed, and so are their own data', async () => {
  as(demoUser());
  assert.deepEqual([...S.DEMO_LEFT_OUT].sort(), [
    '/betting-markets',
    '/centaur-intelligence',
    '/for-the-quants',
    '/inside-the-capitol',
    '/kairos-signal',
    '/real-estate',
  ]);
  for (const page of S.DEMO_LEFT_OUT)
    for (const path of [page, `${page}/`, `${page}/anything/below`, `${page}?tab=1`])
      assert.equal(goesTo(await ask(path)), S.DEMO_CLOSED_PAGE, path);
  assert.equal(
    goesTo(await ask('/%69nside-the-capitol')),
    S.DEMO_CLOSED_PAGE,
    'written another way',
  );
  for (const api of [
    '/api/betting/odds',
    '/api/centaur/analyze',
    '/api/kairos/signal',
    '/api/real-estate/listings',
    '/api/quant/backtest',
    '/api/fmp/congress-latest',
    '/api/fmp/%63ongress-latest',
  ]) {
    const res = await ask(api);
    assert.equal(res.status, 403, api);
    assert.equal((await res.json()).code, 'DEMO_SCOPE', api);
  }
});

test('the rest of the member app opens', async () => {
  as(demoUser());
  for (const path of [
    '/home',
    '/home-dashboard',
    '/company-research',
    '/market-analysis',
    '/alternative-markets',
    '/ezana-echo',
    '/sonar',
    '/watchlist',
    '/community',
    '/learning-center',
    '/trading',
    '/trading/mock',
    '/professional',
    '/datasets',
    `/profile/${ME}`,
  ])
    assert.equal(goesTo(await ask(path)), null, path);
});

test('no settings, payment, brokerage, council, partner, admin or other member', async () => {
  as(demoUser());
  for (const path of [
    '/settings',
    '/select-plan',
    '/subscribe',
    '/payment/success',
    '/trading/open-account',
    '/trading/dashboard',
    '/community/messages',
    `/profile/${OTHER}`,
    `/community/profile/${OTHER}`,
    '/leaderboard',
    '/council-rankings',
    '/org-team-hub',
    '/partner-home',
    '/admin',
    '/admin/demo-access',
    '/a-page-made-tomorrow',
  ])
    assert.equal(goesTo(await ask(path)), S.DEMO_CLOSED_PAGE, path);
  for (const [method, path] of [
    ['POST', '/api/stripe/create-checkout-session'],
    ['POST', '/api/stripe/customer-portal'],
    ['POST', '/api/community/posts'],
    ['POST', '/api/community/follow'],
    ['POST', '/api/messages'],
    ['GET', '/api/messages'],
    ['POST', '/api/support/contact'],
    ['POST', '/api/newsletter/marketing/subscribe'],
    ['POST', '/api/plaid/create-link-token'],
    ['POST', '/api/alpaca/orders'],
    ['POST', '/api/account/delete'],
    ['GET', '/api/admin/users/list'],
    ['POST', '/api/admin/demo-access'],
    ['GET', '/api/org/members'],
    ['GET', '/api/datasets/sanctions/export'],
    ['POST', '/api/sonar/saved/1/publication'],
    ['POST', '/api/professional/works/1'],
    ['GET', `/api/elo/user/${OTHER}`],
    ['GET', '/api/an-api-made-tomorrow'],
  ])
    assert.equal((await ask(path, method)).status, 403, `${method} ${path}`);
});

test('every admin, council, partner, payment and message route in the app is closed', () => {
  const routes = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true }))
      if (e.isDirectory()) walk(`${dir}/${e.name}`);
      else if (e.name === 'route.js') routes.push(dir);
  };
  walk('src/app/api');
  const METHODS = /export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/g;
  const SHUT =
    /^\/api\/(admin|org|partner|partner-invite|stripe|alpaca|snaptrade|brokerage|messages|account|employer|professional\/(?:card|connections|events|people|links|visibility|recommendations)|support|newsletter|notifications|cron|pitch|hosted|retail-competitions|judge)(\/|$)/;
  const OPEN = new Set(['GET /api/org/status', 'GET /api/partner/status']);
  let seen = 0;
  for (const dir of routes) {
    const path = dir.slice('src/app'.length).replace(/\[+\.*[^\]]+\]+/g, 'x');
    for (const [, method] of readFileSync(`${dir}/route.js`, 'utf8').matchAll(METHODS)) {
      if (!SHUT.test(path) || OPEN.has(`${method} ${path}`)) continue;
      seen += 1;
      assert.equal(S.demoApiAllowed(method, path, ME), false, `${method} ${path}`);
    }
  }
  assert.ok(seen > 100, `only ${seen} routes looked at`);
});

test('its own work is open: practice trades, lists, lessons, Sonar', async () => {
  as(demoUser());
  for (const [method, path] of [
    ['POST', '/api/mock-trades'],
    ['GET', '/api/mock-portfolio'],
    ['POST', '/api/watchlists'],
    ['DELETE', '/api/watchlists/1'],
    ['POST', '/api/learning/bookmarks'],
    ['GET', '/api/sonar/entitlements'],
    ['GET', '/api/market-data/quotes'],
    ['GET', `/api/elo/user/${ME}`],
    ['POST', '/api/auth/signout'],
  ])
    assert.notEqual((await ask(path, method)).status, 403, `${method} ${path}`);
});

test('questions that cost money are counted, per demo and for all, and stop when they cannot be', async () => {
  let t = as(demoUser());
  await ask('/api/sonar/v2', 'POST');
  const keys = t.hits.filter((h) => h.key.startsWith('demo:'));
  assert.deepEqual(
    keys.map((h) => [h.key, h.limit, h.failClosed]),
    [
      [`demo:questions:${ME}`, S.DEMO_LIMITS.questionsPerDay, true],
      ['demo:questions:all', S.DEMO_LIMITS.questionsPerDayAll, true],
    ],
  );
  assert.equal(
    t.hits.find((h) => h.key === `global:user:${ME}`)?.limit,
    S.DEMO_LIMITS.requestsPerMinute,
  );
  t = as(demoUser(), { allow: (key) => key !== 'demo:questions:all' });
  const res = await ask('/api/ezanaql/generate', 'POST');
  assert.equal(res.status, 429);
  assert.equal((await res.json()).code, 'DEMO_LIMIT');
  await ask('/api/watchlists');
  assert.equal(t.hits.filter((h) => h.key.startsWith('demo:')).length, 2, 'a plain read is free');
});

test('it ends on its day, without a day, and when demo access is switched off', async () => {
  for (const until of [new Date(Date.now() - 1000).toISOString(), undefined, 'soon']) {
    const user = demoUser();
    user.app_metadata.demo_until = until;
    const t = as(user);
    assert.equal(goesTo(await ask('/home')), S.DEMO_ENDED_PAGE, String(until));
    assert.ok(t.signedOut);
    assert.equal((await (await ask('/api/watchlists')).json()).code, 'DEMO_ENDED');
  }
  as(demoUser());
  process.env.DEMO_ACCESS = 'off';
  assert.equal(goesTo(await ask('/home')), S.DEMO_ENDED_PAGE);
  delete process.env.DEMO_ACCESS;
  assert.equal(goesTo(await ask('/home')), null);
  as(demoUser(), { profile: { ...PROFILE, is_disabled: true } });
  assert.equal(goesTo(await ask('/home')), S.DEMO_ENDED_PAGE, 'switched off by an administrator');
  assert.equal(goesTo(await ask('/demo/ended')), null, 'and no loop');
});

test('a member is not touched by any of this', async () => {
  const t = as({ id: ME, email: 'm@example.com', app_metadata: {} });
  for (const page of [...S.DEMO_LEFT_OUT, '/home'])
    assert.ok(!String(goesTo(await ask(page))).startsWith('/demo'), page);
  assert.notEqual((await ask('/api/messages')).status, 403);
  assert.equal(t.hits.find((h) => h.key === `global:user:${ME}`)?.limit, 300);
  assert.ok(!t.hits.some((h) => h.key.startsWith('demo:')));
  const items = [{ href: '/inside-the-capitol' }, { url: '#', items: [{ href: '/settings' }] }];
  assert.equal(S.demoMenu(items, { id: ME, app_metadata: {} }), items);
  /* A name in user_metadata, which a person can write, makes nobody a demo account. */
  assert.equal(S.isDemoScoped({ role: 'demo' }), false);
});

test('the menus do not offer what is closed', () => {
  const me = demoUser();
  const menu = S.demoMenu(
    [
      { url: '/home-dashboard' },
      { url: '#', items: [{ href: '/company-research' }, { href: '/inside-the-capitol' }] },
      { url: '#', items: [{ href: '/for-the-quants' }] },
      { href: '/settings' },
      { id: 'logout' },
      { href: (p) => p },
    ],
    me,
  );
  assert.deepEqual(
    menu.map((i) => i.items?.map((x) => x.href) || i.url || i.id || typeof i.href),
    ['/home-dashboard', ['/company-research'], 'logout', 'function'],
  );
});

/* ── Links ──────────────────────────────────────────────────────────────── */
const access = await import('../src/lib/demo/access.js');

/** As much of the database and of sign-in as the links use. */
function fakeDb() {
  const d = {
    tables: { demo_access: [], profiles: [], sonar_research_runs: [], sonar_mode_events: [] },
    users: new Map(),
    revoked: [],
    missing: false,
  };
  const run = (q) => {
    if (d.missing && q.table === 'demo_access')
      return { data: null, error: { code: 'PGRST205', message: 'could not find the table' } };
    const rows = d.tables[q.table];
    const hit = rows.filter((r) => q.where.every(([k, v]) => (r[k] ?? null) === v));
    if (q.insert) {
      const row = { id: crypto.randomUUID(), opens: 0, resets: 0, user_id: null, ...q.insert };
      rows.push(row);
      return { data: { ...row }, error: null };
    }
    if (q.update) hit.forEach((r) => Object.assign(r, q.update));
    if (q.delete) d.tables[q.table] = rows.filter((r) => !hit.includes(r));
    return {
      data: q.one ? (hit[0] ? { ...hit[0] } : null) : hit.map((r) => ({ ...r })),
      error: null,
    };
  };
  const from = (table) => {
    const q = { table, where: [] };
    const api = {
      select: () => api,
      order: () => api,
      limit: () => api,
      insert: (v) => ((q.insert = v), api),
      update: (v) => ((q.update = v), api),
      delete: () => ((q.delete = true), api),
      eq: (k, v) => (q.where.push([k, v]), api),
      is: (k, v) => (q.where.push([k, v]), api),
      single: () => ((q.one = true), api),
      maybeSingle: () => ((q.one = true), api),
      then: (ok, no) => Promise.resolve(run(q)).then(ok, no),
    };
    return api;
  };
  const admin = {
    createUser: async (u) => {
      if ([...d.users.values()].some((x) => x.email === u.email))
        return { data: null, error: { message: 'already registered' } };
      const user = { id: crypto.randomUUID(), ...u };
      d.users.set(user.id, user);
      d.tables.profiles.push({ id: user.id, email: u.email });
      return { data: { user }, error: null };
    },
    getUserById: async (id) =>
      d.users.has(id)
        ? { data: { user: d.users.get(id) }, error: null }
        : { data: null, error: { status: 404, message: 'not found' } },
    deleteUser: async (id) => {
      d.users.delete(id);
      d.tables.profiles = d.tables.profiles.filter((p) => p.id !== id);
      return { error: null };
    },
    generateLink: async ({ email }) => {
      const user = [...d.users.values()].find((x) => x.email === email);
      return { data: { user, properties: { hashed_token: `key-${user.id}` } }, error: null };
    },
  };
  const rpc = async (name, args) => (d.revoked.push([name, args._user_id]), { error: null });
  return Object.assign(d, { from, rpc, auth: { admin } });
}
const ADMIN = { id: 'admin-1' };
const make = async (db, body = { name: 'Ada', company: 'Analytical', days: 7 }) => {
  const r = await access.createDemo(db, ADMIN, body);
  return { ...r, token: r.body.url?.split('/demo/open/')[1] };
};

test('a link is made for one person, kept only as a digest, and has an end', async () => {
  const db = fakeDb();
  const { status, body, token } = await make(db);
  assert.equal(status, 201);
  assert.match(token, /^[A-Za-z0-9_-]{40,}$/);
  const row = db.tables.demo_access[0];
  assert.ok(!JSON.stringify(row).includes(token), 'the link itself is not stored');
  assert.ok(!('token_hash' in body.demo) || body.demo.token_hash !== token);
  assert.equal(Date.parse(row.expires_at) - Date.parse(row.created_at), 7 * 86400000);
  assert.equal(db.users.size, 0, 'no account until it is opened');
  for (const bad of [{ name: '' }, { name: 'Ada', days: 31 }, { name: 'Ada', days: 0 }, {}])
    assert.equal((await access.createDemo(db, ADMIN, bad)).status, 422);
});

test('opening it makes one private account, and the next visit uses the same one', async () => {
  const db = fakeDb();
  const { token } = await make(db);
  const first = await access.openDemo(db, token);
  assert.equal(first.status, 200);
  assert.ok(first.key && !JSON.stringify(first.body).includes(first.key), 'the key stays here');
  const [user] = db.users.values();
  assert.equal(user.app_metadata.access_scope, 'demo');
  assert.equal(user.app_metadata.demo_until, db.tables.demo_access[0].expires_at);
  assert.equal(user.password, undefined, 'no password');
  const [p] = db.tables.profiles;
  assert.equal(p.is_demo, true, 'never counted as a member');
  assert.equal(p.user_settings.privacy_show_profile, false);
  assert.equal(p.privacy_show_on_leaderboard, false);
  assert.equal(p.is_partner, undefined);
  const again = await access.openDemo(db, token);
  assert.equal(again.userId, first.userId);
  assert.equal(db.users.size, 1);
  assert.equal(db.tables.demo_access[0].opens, 2);
  assert.ok(db.tables.demo_access[0].first_opened_at);
});

test('a first visit that failed half way is picked up, never doubled', async () => {
  const db = fakeDb();
  const { token } = await make(db);
  await access.openDemo(db, token);
  db.tables.demo_access[0].user_id = null;
  assert.equal((await access.openDemo(db, token)).status, 200);
  assert.equal(db.users.size, 1);
});

test('a member is asked before the demo takes their place in this browser', async () => {
  const db = fakeDb();
  const { token } = await make(db);
  const member = { id: 'm', app_metadata: {} };
  const asked = await access.openDemo(db, token, { signedIn: member });
  assert.equal(asked.status, 409);
  assert.equal(asked.body.code, 'signed_in');
  assert.equal(asked.key, undefined);
  assert.equal(db.users.size, 0);
  assert.equal((await access.openDemo(db, token, { signedIn: member, replace: true })).status, 200);
});

test('wrong, ended and switched-off links look the same and open nothing', async () => {
  const db = fakeDb();
  const { token } = await make(db);
  await access.openDemo(db, token);
  const id = db.tables.demo_access[0].id;
  const wrong = await access.openDemo(db, 'x'.repeat(43));
  assert.equal(wrong.status, 404);
  for (const t of [null, '', {}, 'short']) assert.deepEqual(await access.openDemo(db, t), wrong);
  assert.equal((await access.switchOffDemo(db, ADMIN, id)).status, 200);
  assert.deepEqual(await access.openDemo(db, token), wrong);
  assert.equal(db.tables.profiles[0].is_disabled, true);
  assert.equal(db.revoked.length, 1, 'whoever was using it is signed out');
  assert.equal((await access.switchOffDemo(db, ADMIN, id)).status, 200, 'and again is safe');
  const old = await make(db);
  db.tables.demo_access[1].expires_at = new Date(Date.now() - 1).toISOString();
  assert.deepEqual(await access.openDemo(db, old.token), wrong);
  const other = await make(db);
  process.env.DEMO_ACCESS = 'off';
  assert.deepEqual(await access.openDemo(db, other.token), wrong);
  delete process.env.DEMO_ACCESS;
  db.missing = true;
  assert.deepEqual(await access.openDemo(db, other.token), wrong);
  assert.equal((await access.listDemos(db)).body.ready, false);
  assert.equal((await make(db)).status, 503);
});

test('starting again deletes that account only, and never anyone else’s', async () => {
  const db = fakeDb();
  const { token } = await make(db);
  const { userId } = await access.openDemo(db, token);
  const row = db.tables.demo_access[0];
  assert.equal((await access.resetDemo(db, row.id)).status, 200);
  assert.ok(!db.users.has(userId));
  assert.equal(row.user_id, null);
  const fresh = await access.openDemo(db, token);
  assert.equal(fresh.status, 200);
  assert.notEqual(fresh.userId, userId);
  /* A line that somehow names a member's account. */
  db.users.set('member', { id: 'member', email: 'm@example.com', app_metadata: {} });
  row.user_id = 'member';
  await access.resetDemo(db, row.id);
  assert.ok(db.users.has('member'));
  row.user_id = 'member';
  await access.switchOffDemo(db, ADMIN, row.id);
  assert.ok(!db.revoked.some(([, id]) => id === 'member'));
});

/* ── What it sees ───────────────────────────────────────────────────────── */
test('Sonar answers a demo with a small daily number and no exports', async () => {
  const { getSonarEntitlements } = await import('../src/lib/sonar/entitlements.js');
  const plan = { planTier: 2 };
  const [member, demo] = [
    getSonarEntitlements(plan),
    getSonarEntitlements({ ...plan, demo: true }),
  ];
  assert.ok(demo.dailyQueries <= 15 && demo.dailyQueries < member.dailyQueries);
  assert.ok(demo.deepRunsPerDay <= 2);
  assert.equal(demo.exportsEnabled, false);
  assert.deepEqual(demo.datasets, member.datasets, 'the same research');
  for (const f of [
    'src/app/api/sonar/v2/route.js',
    'src/app/api/sonar/query/route.js',
    'src/app/api/sonar/entitlements/route.js',
    'src/lib/sonar/engine/access.js',
  ])
    assert.match(readFileSync(f, 'utf8'), /demo: isDemoScoped\(user\.app_metadata\)/, f);
});

test('the community shows marked samples and no member', async () => {
  for (const f of ['feed', 'members', 'contributors', 'overview', 'thread', 'topics', 'search/all'])
    assert.match(
      readFileSync(`src/app/api/community/${f}/route.js`, 'utf8'),
      /isDemoScoped\(user\.app_metadata\)/,
      f,
    );
  const { isDemoViewer } = await import('../src/lib/community/demo-data.js');
  assert.equal(isDemoViewer(demoUser()), true);
  assert.equal(isDemoViewer({ email: 'm@example.com', app_metadata: {} }), false);
});

test('the key in a demo link stays out of logs and reports', async () => {
  const { withoutShareToken, reportWithoutShareTokens } =
    await import('../src/lib/security/share-links.js');
  assert.equal(withoutShareToken('/demo/open/abc_DEF-123?x=1'), '/demo/open/[link]?x=1');
  const report = reportWithoutShareTokens({ request: { url: `${SITE}/demo/open/abc` } });
  assert.equal(report.request.url, `${SITE}/demo/open/[link]`);
});
