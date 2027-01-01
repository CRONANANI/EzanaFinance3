#!/usr/bin/env node
/* QA remediation (Retail-B): community image paths + bucket policy (MIG-2/R29),
   server-priced mock trades (RET-10), server-graded quizzes (RET-14),
   quote posts (RET-16), login-lockout proof (RET-9), email preferences (RET-7).
   Usage: node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-retail-qa.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { buildCommunityImagePath } from '../src/lib/community-utils.js';
import { createMockSupabase } from './lib/mock-supabase.mjs';
import { normalizePost } from '../src/components/community/redesign_v2/normalizePost.js';
import { shouldSendEmail, canEmailUser, EMAIL_CATEGORIES } from '../src/lib/email/preferences.js';
import {
  executeMockTrade,
  resetMockPortfolio,
  applyTrade,
  freshPortfolio,
} from '../src/lib/trading/mock-portfolio.js';

const UID = '11111111-1111-4111-8111-111111111111';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

/* ── MIG-2 / R29 ─────────────────────────────────────────────────────── */

test('community image path starts with the uploader uid (bucket policy folder)', () => {
  const p = buildCommunityImagePath(UID, 'My Photo (1).PNG', 123);
  assert.equal(p, `${UID}/123-My-Photo-1-.PNG`);
  assert.equal(p.split('/')[0], UID);
});

test('community image path strips directories and traversal', () => {
  const p = buildCommunityImagePath(UID, '../../etc/passwd', 5);
  assert.equal(p, `${UID}/5-passwd`);
  assert.equal(buildCommunityImagePath(UID, '...', 5), `${UID}/5-image`);
  assert.throws(() => buildCommunityImagePath('', 'a.png'));
});

test('every community composer uses the uid-first path and surfaces upload errors', () => {
  for (const f of [
    'src/components/community/redesign_v2/EvoComposer.jsx',
    'src/components/community/_legacy/FeedComposer.jsx',
    'src/components/community/_legacy_v1/Composer.jsx',
  ]) {
    const src = read(f);
    assert.ok(!src.includes('community/${user.id}'), `${f}: legacy community/ prefix`);
    assert.ok(src.includes('buildCommunityImagePath('), `${f}: path helper`);
    assert.ok(src.includes('COMMUNITY_IMAGE_UPLOAD_ERROR'), `${f}: upload error shown`);
  }
});

test('bucket migration: owner folder policies, documents bucket has no policies', () => {
  const sql = read('supabase/migrations/20261026110000_storage_buckets_community_documents.sql');
  assert.match(sql, /\('community-images', 'community-images', true/);
  assert.match(sql, /\('documents', 'documents', false/);
  assert.match(sql, /\(storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
  const createPolicies = sql.match(/create policy[^;]+;/g) || [];
  assert.equal(createPolicies.length, 3);
  for (const p of createPolicies) assert.ok(!p.includes("'documents'"));
});

/* ── RET-10 ──────────────────────────────────────────────────────────── */

const tradeDb = (portfolio) =>
  createMockSupabase({
    unique: { mock_trades: [['user_id', 'client_request_id']], mock_portfolios: [['user_id']] },
    seed: portfolio
      ? {
          mock_portfolios: [{ user_id: UID, portfolio, updated_at: '2026-10-25T00:00:00.000Z' }],
        }
      : {},
  });
const quoteAt = (price) => ({ getQuote: async () => ({ price }) });

test('mock trade ignores the client price and executes at the server quote', async () => {
  const db = tradeDb(freshPortfolio(10_000));
  const r = await executeMockTrade(
    db,
    UID,
    { ticker: 'aapl', side: 'buy', amount: 1000, price: 0.01, total_amount: 1 },
    quoteAt(200),
  );
  assert.equal(r.status, 200);
  assert.equal(r.body.trade.price, 200);
  assert.equal(r.body.trade.quantity, 5);
  assert.equal(r.body.portfolio.cash, 9000);
  assert.equal(r.body.portfolio.positions.AAPL.avgCost, 200);
  const [trade] = db.rows('mock_trades');
  assert.equal(trade.price, 200);
  assert.equal(trade.total_amount, 1000);
  assert.equal(db.rows('mock_portfolios')[0].portfolio.cash, 9000);
});

test('mock trade executes against stored cash: insufficient funds is a 400 and logs nothing', async () => {
  const db = tradeDb(freshPortfolio(500));
  const r = await executeMockTrade(
    db,
    UID,
    { ticker: 'AAPL', side: 'buy', amount: 1000, cash: 1e12 },
    quoteAt(100),
  );
  assert.equal(r.status, 400);
  assert.equal(db.rows('mock_trades').length, 0);
  assert.equal(db.rows('mock_portfolios')[0].portfolio.cash, 500);
});

test('mock trade: no server price is a 503, never a client-priced fill', async () => {
  const db = tradeDb(freshPortfolio());
  const r = await executeMockTrade(
    db,
    UID,
    { ticker: 'AAPL', side: 'buy', amount: 10, price: 1 },
    { getQuote: async () => null },
  );
  assert.equal(r.status, 503);
  assert.equal(db.rows('mock_trades').length, 0);
});

test('mock trade: first trade creates the portfolio row; sell and close work', async () => {
  const db = tradeDb(null);
  assert.equal(
    (await executeMockTrade(db, UID, { ticker: 'MSFT', side: 'buy', amount: 1000 }, quoteAt(100)))
      .status,
    200,
  );
  const s = await executeMockTrade(
    db,
    UID,
    { ticker: 'MSFT', side: 'sell', quantity: 4 },
    quoteAt(150),
  );
  assert.equal(s.status, 200);
  assert.equal(s.body.portfolio.positions.MSFT.qty, 6);
  assert.equal(s.body.portfolio.cash, 100_000 - 1000 + 600);
  const c = await executeMockTrade(
    db,
    UID,
    { ticker: 'MSFT', side: 'sell', close: true },
    quoteAt(50),
  );
  assert.equal(c.status, 200);
  assert.equal(c.body.portfolio.positions.MSFT, undefined);
  assert.equal(db.rows('mock_trades').length, 3);
});

test('mock trade: 10 parallel buys never overdraw; a repeated request id fills once', async () => {
  const db = tradeDb(freshPortfolio(5_000));
  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      executeMockTrade(db, UID, { ticker: 'AAPL', side: 'buy', amount: 1000 }, quoteAt(100)),
    ),
  );
  const filled = results.filter((r) => r.status === 200).length;
  const cash = db.rows('mock_portfolios')[0].portfolio.cash;
  assert.ok(cash >= 0, `cash ${cash}`);
  assert.equal(cash, 5_000 - filled * 1000);
  assert.equal(db.rows('mock_trades').length, filled);

  const db2 = tradeDb(freshPortfolio(5_000));
  const body = { ticker: 'AAPL', side: 'buy', amount: 100, client_request_id: 'req-abcdefgh' };
  const [a, b] = await Promise.all([
    executeMockTrade(db2, UID, body, quoteAt(10)),
    executeMockTrade(db2, UID, body, quoteAt(10)),
  ]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(db2.rows('mock_trades').length, 1);
  assert.equal(db2.rows('mock_portfolios')[0].portfolio.cash, 4_900);
});

/* The version of a portfolio row is its updated_at. With the clock standing still every save falls
   in one millisecond, which is when two of them used to share a version and lose an update. */
test('mock trade: saves in the same millisecond never overwrite each other', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-25T00:00:00.000Z') });
  const db = tradeDb(freshPortfolio(5_000));
  const buy = () =>
    executeMockTrade(db, UID, { ticker: 'AAPL', side: 'buy', amount: 1000 }, quoteAt(100));
  const filled = (await Promise.all(Array.from({ length: 10 }, buy))).filter(
    (r) => r.status === 200,
  ).length;
  assert.ok(filled >= 1);
  const [row] = db.rows('mock_portfolios');
  assert.equal(row.portfolio.cash, 5_000 - filled * 1000);
  assert.equal(row.portfolio.positions.AAPL.qty, filled * 10);
  assert.equal(db.rows('mock_trades').length, filled);
});

test('mock trade: each save is stamped later than the last, also when the clock is behind', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-24T23:59:00.000Z') });
  const db = tradeDb(freshPortfolio(5_000));
  const stamps = [db.rows('mock_portfolios')[0].updated_at];
  for (let i = 0; i < 3; i += 1) {
    const r = await executeMockTrade(
      db,
      UID,
      { ticker: 'AAPL', side: 'buy', amount: 100 },
      quoteAt(10),
    );
    assert.equal(r.status, 200);
    stamps.push(r.body.updated_at);
  }
  await resetMockPortfolio(db, UID, { action: 'reset' });
  stamps.push(db.rows('mock_portfolios')[0].updated_at);
  for (let i = 1; i < stamps.length; i += 1)
    assert.ok(Date.parse(stamps[i]) > Date.parse(stamps[i - 1]), stamps.join(' '));
});

test('mock reset: a trade worked out before the reset cannot undo it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-25T00:00:00.000Z') });
  const db = tradeDb(freshPortfolio(5_000));
  /* The reset lands after the trade read the portfolio and before it saves. */
  let wasReset = false;
  const r = await executeMockTrade(
    db,
    UID,
    { ticker: 'AAPL', side: 'buy', amount: 1000 },
    {
      ...quoteAt(100),
      getActiveThesisId: async () => {
        if (!wasReset) await resetMockPortfolio(db, UID, { action: 'reset' });
        wasReset = true;
        return null;
      },
    },
  );
  assert.equal(r.status, 200);
  assert.equal(db.rows('mock_portfolios')[0].portfolio.cash, 99_000, 'bought from the new account');
});

test('mock-portfolio POST accepts only a reset', async () => {
  const db = createMockSupabase();
  for (const bad of [
    null,
    { portfolio: { cash: 1e12 } },
    { action: 'set', cash: 1 },
    { action: 'reset', cash: 1e12 },
    { action: 'reset', startingCash: 1e12 },
  ]) {
    assert.equal((await resetMockPortfolio(db, UID, bad)).status, 400, JSON.stringify(bad));
  }
  const ok = await resetMockPortfolio(db, UID, { action: 'reset' });
  assert.equal(ok.status, 200);
  /* The start time is the moment of the reset; two calls can fall in different milliseconds. */
  const { startedAt, ...rest } = ok.body.portfolio;
  const { startedAt: _now, ...fresh } = freshPortfolio();
  assert.deepEqual(rest, fresh);
  assert.ok(Math.abs(Date.now() - Date.parse(startedAt)) < 60_000);
  assert.equal(db.rows('mock_portfolios')[0].portfolio.cash, 100_000);
});

test('applyTrade sells are capped at the held quantity', () => {
  const p = applyTrade(freshPortfolio(1000), { ticker: 'X', side: 'buy', amount: 100 }, 10);
  const s = applyTrade(p.portfolio, { ticker: 'X', side: 'sell', quantity: 999 }, 20);
  assert.equal(s.trade.quantity, 10);
  assert.equal(s.portfolio.cash, 900 + 200);
});

test('gamification migration leaves only owner SELECT on the four tables', () => {
  const sql = read('supabase/migrations/20261026130000_server_only_gamification_writes.sql');
  for (const live of [
    'Users manage own mock portfolio',
    'Users insert own mock trades',
    'Users own course progress',
    'Users own learning badges',
  ]) {
    assert.ok(sql.includes(`drop policy if exists "${live}"`), live);
  }
  for (const p of sql.match(/create policy[^;]+;/g) || []) {
    assert.match(p, /for select to authenticated using \(auth\.uid\(\) = user_id\)/);
  }
  assert.ok(!/for all/i.test(sql.replace(/--.*$/gm, '')));
});

test('learning progress writes run on the admin client; no module-load admin', () => {
  const src = read('src/app/api/learning/progress/route.js');
  assert.ok(!/^const admin = getAdminClient\(\)/m.test(src));
  assert.ok(
    !/await supabase\s*\.from\('user_course_progress'\)\s*\.(insert|update|upsert)/.test(src),
  );
  assert.match(src, /syncTrackAndBadges\(admin,/);
  assert.match(src, /updateBrokerageFlags\(admin,/);
});

/* ── RET-16 ──────────────────────────────────────────────────────────── */

test('feed card shape carries the embedded quoted post', () => {
  const card = normalizePost({
    id: 'p2',
    content: 'my take',
    author: { id: UID, display_name: 'Ann' },
    created_at: new Date().toISOString(),
    quoted_post_id: 'p1',
    quotedPost: {
      id: 'p1',
      author: { id: 'u2', display_name: 'Bo', username: 'bo' },
      excerpt: 'original idea',
      created_at: new Date().toISOString(),
    },
  });
  assert.equal(card.quotedPost.id, 'p1');
  assert.equal(card.quotedPost.content, 'original idea');
  assert.equal(card.quotedPost.author.display_name, 'Bo');
  assert.equal(normalizePost({ id: 'x', content: 'y' }).quotedPost, null);
});

test('community posts route validates, stores and embeds quoted posts', () => {
  const src = read('src/app/api/community/posts/route.js');
  assert.match(src, /body\.quoted_post_id/);
  assert.match(src, /Quoted post not found/);
  assert.match(src, /insertRow, quoted_post_id/);
  assert.match(src, /attachQuotedPosts\(user\?\.id, list, profileMap\)/);
  const composer = read('src/components/community/redesign_v2/EvoComposer.jsx');
  assert.match(composer, /quoted_post_id: quoteMode && quotedPost\?\.id/);
});

/* ── RET-19 ──────────────────────────────────────────────────────────── */

function routeFiles(dir) {
  const out = [];
  for (const name of readdirSync(new URL(`../${dir}`, import.meta.url))) {
    const rel = `${dir}/${name}`;
    if (statSync(new URL(`../${rel}`, import.meta.url)).isDirectory()) out.push(...routeFiles(rel));
    else if (name === 'route.js') out.push(rel);
  }
  return out;
}

test('no community/echo/messages route creates the admin client at module load', () => {
  for (const dir of ['src/app/api/community', 'src/app/api/echo', 'src/app/api/messages']) {
    for (const f of routeFiles(dir)) {
      const src = read(f);
      assert.ok(!/^(const|let) \w+ = getAdminClient\(\)/m.test(src), f);
    }
  }
});

test('poll vote: option validated before the old vote is deleted; support inbox', () => {
  const src = read('src/app/api/community/posts/route.js');
  const patch = src.slice(src.indexOf('export async function PATCH'));
  assert.ok(patch.indexOf('Invalid option') < patch.indexOf(".from('poll_votes')"));
  assert.match(read('src/app/api/support/contact/route.js'), /'support@ezana\.world'/);
});

/* ── RET-9 ───────────────────────────────────────────────────────────── */

test('login lockout cannot be driven by unauthenticated client-reported failures', () => {
  const route = read('src/app/api/auth/record-attempt/route.js');
  assert.ok(
    !/request\.json\(/.test(route),
    'record-attempt must not read email/success from the body',
  );
  assert.match(route, /getCurrentUser\(request, \{ beforeSecondStep: true \}\)/);
  assert.match(route, /status: 401/);
  assert.ok(!existsSync(new URL('../src/app/api/auth/check-lockout/route.js', import.meta.url)));
  const lib = read('src/lib/login-lockout.js');
  assert.match(lib, /success: true/);
  assert.ok(!/success: false|isLockedOut/.test(lib));
  const card = read('src/components/auth/SignInCard.js');
  assert.ok(!card.includes('check-lockout') && !card.includes('423'));
  assert.ok(!/success: !signInError/.test(card));
});

/* ── RET-7 ───────────────────────────────────────────────────────────── */

test('email preferences: opt-out-able categories follow the Settings switches', () => {
  assert.equal(shouldSendEmail({}, 'community'), false); // default off
  assert.equal(shouldSendEmail({ notifications_email_community: true }, 'community'), true);
  assert.equal(shouldSendEmail({}, 'marketing'), false); // email_marketing default off
  assert.equal(shouldSendEmail({ email_marketing: true }, 'marketing'), true);
  assert.equal(
    shouldSendEmail({ email_marketing: true, notifications_email_newsletter: false }, 'marketing'),
    false,
  );
  assert.equal(shouldSendEmail({}, 'security_alert'), true);
  assert.equal(shouldSendEmail({ email_security_alerts: false }, 'security_alert'), false);
  assert.equal(
    shouldSendEmail({ email_transactional_confirmations: false }, 'confirmations'),
    false,
  );
  assert.equal(shouldSendEmail({ notifications_email_alerts: false }, 'price_alert'), false);
  assert.equal(shouldSendEmail({}, 'nope'), false);
});

test('email preferences: security/transactional mail is never suppressed', () => {
  const allOff = {
    email_marketing: false,
    email_security_alerts: false,
    email_transactional_confirmations: false,
    notifications_email_community: false,
    notifications_email_newsletter: false,
  };
  for (const c of ['security', 'transactional', 'internal']) {
    assert.equal(shouldSendEmail(allOff, c), true, c);
  }
});

test('canEmailUser reads profiles.user_settings and fails closed', async () => {
  const db = createMockSupabase({
    seed: { profiles: [{ id: UID, user_settings: { notifications_email_community: true } }] },
  });
  assert.equal(await canEmailUser(db, UID, 'community'), true);
  assert.equal(await canEmailUser(db, 'someone-else', 'community'), false);
  assert.equal(await canEmailUser(db, null, 'security'), true);
  const broken = {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'down' } }) }),
      }),
    }),
  };
  assert.equal(await canEmailUser(broken, UID, 'marketing'), false);
});

test('every Resend sender declares a category or checks preferences', () => {
  let senders = 0;
  for (const f of routeFiles('src/app/api')) {
    const src = read(f);
    const lines = src.split('\n');
    lines.forEach((line, i) => {
      if (!/emails\.send\(/.test(line)) return;
      senders += 1;
      const m = lines
        .slice(Math.max(0, i - 3), i)
        .join('\n')
        .match(/email-category: (\w+)/);
      assert.ok(m, `${f}:${i + 1} sends email without an email-category`);
      assert.ok(EMAIL_CATEGORIES[m[1]], `${f}: unknown category ${m[1]}`);
      if (EMAIL_CATEGORIES[m[1]].optOut) {
        assert.match(src, /canEmailUser\(/, `${f}: opt-out-able mail must check preferences`);
      }
    });
  }
  assert.ok(senders >= 12, `found ${senders} senders`);
});
