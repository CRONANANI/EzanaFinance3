#!/usr/bin/env node
/* What happens when an account's lock cannot be checked: nothing private is answered, public data
   is, "locked" and "could not check" stay apart, and nobody is signed out by a slow minute.
   Synthetic accounts, in-memory database, the real middleware and routes.
   Usage: npm run test:fail-closed */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { startStub, SERVICE_KEY, tokenFor } from './app-context/supabase-stub.mjs';
import { account } from './app-context/accounts.mjs';
import { browserClass } from './app-context/browser.mjs';

const stub = await startStub();
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: stub.url,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  RESEND_API_KEY: 're_test',
  STRIPE_SECRET_KEY: 'sk_test_x',
});
register('./app-context/loader.mjs', import.meta.url);
test.after(() => stub.close());
const quiet = [console.error, console.warn];
console.error = console.warn = () => {};
test.after(() => ([console.error, console.warn] = quiet));

const { NextRequest } = await import('next/server.js');
const { lockState, readLock, accountState, isPublicRead, ACCOUNT_HEADER } =
  await import('../src/lib/auth/account-lock.js');
const { withApiGuard } = await import('../src/lib/api-guard.js');
const { requireUser, getAuthUser } = await import('../src/lib/supabase/index.js');
const { middleware } = await import('../src/middleware.js');
const Browser = await browserClass();
test.beforeEach(() => {
  stub.reset();
  stub.db.rate_limit_buckets = [];
});
const ok = async () => Response.json({ secret: 1 });
const bearer = (who, headers = {}) =>
  new NextRequest('https://ezana.world/api/portfolio/summary', {
    headers: { authorization: `Bearer ${tokenFor(who)}`, ...headers },
  });
const lockIt = (who, on = true) => (stub.db.profiles.find((p) => p.id === who.id).is_disabled = on);

test('only a clear answer counts; a malformed or late one is "unknown"', async () => {
  const r = (value) => lockState({ ok: true, value });
  assert.equal(r({ data: { is_disabled: false } }), 'active');
  assert.equal(r({ data: { is_disabled: null } }), 'active');
  assert.equal(r({ data: null, error: null }), 'active', 'no profile row to lock yet');
  assert.equal(r({ data: { is_disabled: true } }), 'locked');
  for (const bad of [undefined, null, 'x', {}, { data: undefined }, { data: {} }, { data: [] }])
    assert.equal(r(bad), 'unknown', JSON.stringify(bad));
  assert.equal(r({ data: { is_disabled: false }, error: { code: '57014' } }), 'unknown');
  assert.equal(r({ data: { is_disabled: 'false' } }), 'unknown');
  assert.equal(lockState({ ok: false, timedOut: true }), 'unknown');
  const chain = { select: () => chain, eq: () => chain, maybeSingle: () => new Promise(() => {}) };
  const t0 = Date.now();
  assert.equal(await readLock({ from: () => chain }, 'u', 60), 'unknown');
  assert.ok(Date.now() - t0 < 1000, 'and it does not hang');
  const throws = () => {
    throw new Error('no client');
  };
  assert.equal(await accountState(bearer(account('personal')), 'u', throws), 'unknown');
});

/* Every area the brief names, on its real address. */
const PROTECTED = [
  ['GET', '/api/portfolio/summary'],
  ['GET', '/api/plaid/holdings'],
  ['POST', '/api/snaptrade/connect'],
  ['POST', '/api/trading/orders'],
  ['PATCH', '/api/user/preferences'],
  ['POST', '/api/stripe/create-checkout-session'],
  ['GET', '/api/billing/status'],
  ['GET', '/api/sonar/history'],
  ['POST', '/api/sonar/research'],
  ['GET', '/api/org/research-notes'],
  ['POST', '/api/org/meetings/1/votes'],
  ['GET', '/api/partner/status'],
  ['GET', '/api/admin/users/list'],
  ['GET', '/api/org/students/1/export'],
  ['POST', '/api/market-data/analyze-event'],
];
test('accounts cannot be checked: every protected area answers 503, and nobody is signed out', async () => {
  const b = new Browser(account('all-three'));
  await b.door('user');
  stub.db.profiles = 'down';
  for (const [method, path] of PROTECTED) {
    stub.db.rate_limit_buckets = [];
    const r = await b.call(ok, path, { method, body: method === 'GET' ? undefined : {} });
    assert.equal(r.status, 503, path);
    assert.equal(r.data.code, 'ACCOUNT_CHECK_UNAVAILABLE', path);
    assert.equal(r.data.secret, undefined);
  }
  stub.reset();
  assert.equal((await b.call(ok, '/api/portfolio/summary')).status, 200, 'and it recovers');
});

test('public market data and editorial reads go on without the check', async () => {
  const b = new Browser(account('personal'));
  await b.door('user');
  stub.db.profiles = 'down';
  const open = async () => Response.json({ quotes: 1 });
  for (const p of ['/api/market/batch-quotes', '/api/fmp/quote', '/api/market-data/quotes'])
    assert.equal((await b.call(open, p)).status, 200, p);
  for (const [m, p] of PROTECTED) assert.equal(isPublicRead(m, p), false, p);
  for (const p of ['/api/marketing', '/api/newsletter', '/api/fmp', '/api/market-opportunities'])
    assert.equal(isPublicRead('GET', p), false, p);
});

test('locked is a different answer from unavailable, also with a Bearer token', async () => {
  const who = account('personal');
  const guarded = withApiGuard(ok);
  assert.equal((await guarded(bearer(who))).status, 200);
  lockIt(who);
  const locked = await guarded(bearer(who));
  assert.deepEqual([locked.status, (await locked.json()).code], [403, 'ACCOUNT_DISABLED']);
  await assert.rejects(requireUser(bearer(who)), { status: 403, code: 'ACCOUNT_DISABLED' });
  assert.equal(await getAuthUser(bearer(who)), null);
  stub.db.profiles = 'down';
  const down = await guarded(bearer(who));
  assert.equal(down.status, 503);
  assert.equal(down.headers.get('retry-after'), '10');
  await assert.rejects(requireUser(bearer(who)), { status: 503 });
});

test('no answer is kept: a lock counts on the next request, and so does an unlock', async () => {
  const who = account('personal');
  const b = new Browser(who);
  await b.door('user');
  const status = async () => (await b.call(ok, '/api/portfolio/summary')).status;
  assert.equal(await status(), 200);
  lockIt(who);
  assert.equal(await status(), 403);
  const c = new Browser(who);
  lockIt(who, false);
  assert.equal((await c.call(ok, '/api/portfolio/summary')).status, 200);
});

test('a caller cannot vouch for itself', async () => {
  const who = account('personal');
  lockIt(who);
  const res = await middleware(bearer(who, { [ACCOUNT_HEADER]: who.id }));
  assert.equal(res.headers.get(`x-middleware-request-${ACCOUNT_HEADER}`), null);
});

test('a private page says "one moment" (503), and is never shown or redirected on a guess', async () => {
  const b = new Browser(account('personal'));
  await b.door('user');
  stub.db.profiles = 'down';
  const res = await middleware(b.request('/home'));
  assert.equal(res.status, 503);
  assert.equal(res.headers.has('x-middleware-next'), false);
  assert.match(await res.text(), /still signed in/);
});

test('every route that reads the session by itself is behind the middleware check', () => {
  const src = readFileSync('src/middleware.js', 'utf8');
  assert.match(
    src,
    /if \(!isPublicRead\(request\.method, pathname\)\) return refuseLock\('unknown'\)/,
  );
  const files = readdirSync('src/app/api', { recursive: true }).filter((f) => /route\.js$/.test(f));
  for (const f of files) {
    const s = readFileSync(`src/app/api/${f}`, 'utf8');
    assert.ok(!s.includes('x-ezana-account-ok'), `${f} trusts the header itself`);
  }
});

test('emailed sign-in codes: asked for when on, and an answer that does not come is not a pass', async () => {
  const who = account('personal');
  const me = () => stub.db.profiles.find((p) => p.id === who.id);
  const open = async (b = new Browser(who)) => {
    const res = await middleware(b.request('/watchlist'));
    b.keep(res);
    const to = res.headers.get('location');
    return {
      b,
      status: res.status,
      to: to && new URL(to).pathname,
      runs: res.headers.has('x-middleware-next'),
    };
  };
  const off = await open();
  assert.deepEqual([off.to, off.runs], [null, true]);
  me().login_otp_enabled = true;
  assert.deepEqual([(await open()).to], ['/auth/sign-in-code']);
  /* Asked, and no clear answer. */
  const src = readFileSync('src/middleware.js', 'utf8');
  const gate = src.slice(src.indexOf('Email sign-in code gate'), src.indexOf('MFA gate'));
  assert.match(
    gate,
    /!missing && \(!flags\.ok \|\| flags\.value\?\.error\)\) \{[^}]*return unavailablePage/s,
  );
  assert.match(gate, /if \(!sessRes\.ok\) return unavailablePage/);
  assert.match(gate, /catch \(e\) \{[^}]*return unavailablePage/s);
});
