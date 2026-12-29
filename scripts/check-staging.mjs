#!/usr/bin/env node
/* Staging refuses to start, and its made-up data refuses to be written, while anything could reach
   production, money or people. Usage: npm run test:staging */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PRODUCTION_DATABASE,
  assertHarmlessStaging,
  keysInPreview,
  unsafeForStaging,
} from '../src/lib/env-guard/staging.js';
import { refuse, rows, seed } from './staging/seed.mjs';
import { ACCOUNTS } from './app-context/accounts.mjs';

const jwt = (ref) => `e.${Buffer.from(JSON.stringify({ ref })).toString('base64url')}.s`;
const GOOD = {
  EZANA_ENV: 'staging',
  VERCEL_ENV: 'preview',
  NEXT_PUBLIC_SUPABASE_URL: 'https://stagingref.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt('stagingref'),
  SUPABASE_SERVICE_ROLE_KEY: jwt('stagingref'),
  STRIPE_SECRET_KEY: 'sk_test_x',
  PLAID_ENV: 'sandbox',
  ALPACA_BROKER_BASE_URL: 'https://broker-api.sandbox.alpaca.markets',
  RESEND_API_KEY: 're_staging_off',
  NEXT_PUBLIC_SITE_URL: 'https://staging.ezana.world',
  STAGING_PASSWORD: 'x'.repeat(16),
};

test('the planned settings start, and nothing else is affected', () => {
  assert.deepEqual(unsafeForStaging(GOOD), []);
  assertHarmlessStaging(GOOD);
  assertHarmlessStaging({ VERCEL_ENV: 'production', STRIPE_SECRET_KEY: 'sk_live_x' });
});

test('each setting that could reach production, money or people stops it', () => {
  const bad = {
    NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_DATABASE}.supabase.co`,
    SUPABASE_SERVICE_ROLE_KEY: jwt(PRODUCTION_DATABASE),
    DATABASE_URL: `postgres://x@db.${PRODUCTION_DATABASE}.supabase.co/postgres`,
    STRIPE_SECRET_KEY: 'sk_live_x',
    PLAID_ENV: 'production',
    ALPACA_ENV: 'production',
    ALPACA_BROKER_BASE_URL: 'https://broker-api.alpaca.markets',
    SNAPTRADE_CONSUMER_KEY: 'snap-value',
    RESEND_API_KEY: 're_real',
    VAPID_PRIVATE_KEY: 'vapid-value',
    NEXT_PUBLIC_SITE_URL: 'https://ezana.world',
  };
  for (const [k, v] of Object.entries(bad)) {
    assert.throws(() => assertHarmlessStaging({ ...GOOD, [k]: v }), new RegExp(k), k);
    /* The reason names the setting, never its value. */
    assert.ok(
      !unsafeForStaging({ ...GOOD, [k]: v })
        .join()
        .includes(v),
      k,
    );
  }
});

test('a preview says which production keys it was given, by name', () => {
  const env = { VERCEL_ENV: 'preview', STRIPE_SECRET_KEY: 'sk_live_value', CRON_SECRET: ' ' };
  assert.deepEqual(keysInPreview(env), ['STRIPE_SECRET_KEY']);
  assert.deepEqual(keysInPreview({ ...env, VERCEL_ENV: 'production' }), []);
  assert.deepEqual(keysInPreview(GOOD), [], 'staging has its own rules');
});

test('the setting on Production by mistake is reported and does not take the site down', () => {
  const said = [];
  const before = console.error;
  console.error = (...x) => said.push(x.join(' '));
  try {
    assertHarmlessStaging({ ...GOOD, VERCEL_ENV: 'production' });
  } finally {
    console.error = before;
  }
  assert.match(said[0], /set on Production/);
});

test('the made-up data only goes to staging', async () => {
  assert.deepEqual(refuse(GOOD), []);
  assert.notEqual(refuse({ ...GOOD, EZANA_ENV: undefined }).length, 0);
  assert.notEqual(refuse({ ...GOOD, STAGING_PASSWORD: 'short' }).length, 0);
  assert.notEqual(
    refuse({ ...GOOD, NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_DATABASE}.supabase.co` })
      .length,
    0,
  );
  const wrote = [];
  await seed(
    {
      auth: { admin: { createUser: async (u) => (wrote.push(u.email), {}) } },
      from: (t) => ({ upsert: async () => (wrote.push(t), {}) }),
    },
    'x',
  );
  assert.ok(wrote.filter((x) => x.includes('@')).every((x) => x.endsWith('@example.test')));
  assert.deepEqual(
    wrote.filter((x) => !x.includes('@')),
    [
      'organizations',
      'org_members',
      'partners',
      'admin_users',
      'mock_trades',
      'org_positions',
      'org_research_notes',
      'sonar_research_runs',
    ],
  );
});

test('both councils, a member who left and a removed partner are there', () => {
  const r = rows();
  assert.equal(r.organizations.length, 2);
  assert.ok(r.org_members.some((m) => !m.is_active));
  assert.ok(r.partners.some((p) => p.status !== 'active'));
});

test('invented work belongs to made-up accounts, and each council has its own', () => {
  const r = rows();
  const people = new Set(ACCOUNTS.map((a) => a.id));
  for (const t of ['mock_trades', 'org_positions', 'org_research_notes', 'sonar_research_runs']) {
    assert.equal(new Set(r[t].map((x) => x.id)).size, r[t].length, `${t}: ids`);
    for (const x of r[t]) assert.ok(people.has(x.user_id || x.author_id || x.added_by_user_id), t);
  }
  assert.equal(new Set(r.org_positions.map((x) => x.org_id)).size, 2);
  /* A council's research, and research from a portfolio, never starts out public. */
  for (const x of r.sonar_research_runs)
    if (x.org_id || /portfolio/.test(x.question)) assert.equal(x.report.dataScope.scope, 'private');
});

test('the server asks before it answers anything', () => {
  assert.match(readFileSync('instrumentation.js', 'utf8'), /assertHarmlessStaging\(\)/);
});
