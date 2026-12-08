/**
 * Waitlist referrals (Dec 8 2026): share codes for waitlist entries, referrer emails,
 * and the reward recorded only at 5 referees who have joined Ezana.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-waitlist-referrals.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

delete process.env.RESEND_API_KEY; /* no real email from tests */
const R = await import('../src/lib/waitlist/referrals.js');
const { isValidCodeFormat, REFERRAL_THRESHOLD } = await import('../src/lib/referrals.js');
const read = (p) => readFileSync(p, 'utf8');

/* A tiny in-memory stand-in for the waitlist table and the supabase-js chain used. */
function fakeDb(rows) {
  const q = (filters = [], patch = null, mode = 'select') => ({
    select() {
      return mode === 'update' ? q(filters, patch, 'update-select') : q(filters, patch, 'select');
    },
    eq(k, v) {
      return q([...filters, (r) => r[k] === v], patch, mode);
    },
    is(k, v) {
      return q([...filters, (r) => (r[k] ?? null) === v], patch, mode);
    },
    update(p) {
      return q(filters, p, 'update');
    },
    maybeSingle() {
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      return Promise.resolve({ data: hit[0] ?? null, error: null });
    },
    then(resolve) {
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (mode.startsWith('update')) {
        if (patch.referral_code && rows.some((r) => r.referral_code === patch.referral_code)) {
          return resolve({ data: null, error: { code: '23505', message: 'duplicate' } });
        }
        hit.forEach((r) => Object.assign(r, patch));
        return resolve({ data: mode === 'update-select' ? hit.map((r) => ({ id: r.id })) : null, error: null });
      }
      return resolve({ data: hit, error: null });
    },
  });
  return { from: () => q() };
}

test('codes use the account alphabet and format', () => {
  for (let i = 0; i < 50; i += 1) assert.ok(isValidCodeFormat(R.newWaitlistCode()));
});

test('a new entry gets its own code and its referrer link', async () => {
  const rows = [
    { id: 'a', email: 'ref@gmail.com', full_name: 'Rita Ref', referral_code: 'ABCDEFGH' },
    { id: 'b', email: 'new@x.com', referral_code: null },
  ];
  const db = fakeDb(rows);
  const referrer = await R.findWaitlistReferrer(db, 'abcdefgh', 'new@x.com');
  assert.equal(referrer.id, 'a', 'codes are case-insensitive');
  const code = await R.assignWaitlistCodes(db, 'b', { referredByCode: referrer.referral_code });
  assert.ok(isValidCodeFormat(code));
  assert.equal(rows[1].referral_code, code);
  assert.equal(rows[1].referred_by_code, 'ABCDEFGH');
});

test('self-referral by the same email identity is ignored', async () => {
  const db = fakeDb([{ id: 'a', email: 'rita.ref@gmail.com', referral_code: 'ABCDEFGH' }]);
  assert.equal(await R.findWaitlistReferrer(db, 'ABCDEFGH', 'ritaref+2@gmail.com'), null);
  assert.equal(await R.findWaitlistReferrer(db, 'not-a-code', 'x@y.com'), null);
});

test('the reward is recorded only at 5 joined referees, and only once', async () => {
  const rows = [{ id: 'ref', email: 'ref@x.com', full_name: 'Rita', referral_code: 'ABCDEFGH', referral_reward_earned_at: null }];
  for (let n = 0; n < 7; n += 1) rows.push({ id: `p${n}`, email: `p${n}@x.com`, referred_by_code: 'ABCDEFGH', joined_at: null });
  const db = fakeDb(rows);
  const earned = () => rows[0].referral_reward_earned_at;

  /* Waitlist sign-ups alone never earn it. */
  assert.deepEqual(await R.referralProgress(db, 'ABCDEFGH'), { onWaitlist: 7, joinedEzana: 0 });
  for (let n = 0; n < REFERRAL_THRESHOLD - 1; n += 1) {
    rows[n + 1].joined_at = '2027-01-01T00:00:00Z';
    await R.creditWaitlistJoin(db, `p${n}`);
    assert.equal(earned(), null, `${n + 1} joined: not yet`);
  }
  rows[REFERRAL_THRESHOLD].joined_at = '2027-01-02T00:00:00Z';
  await R.creditWaitlistJoin(db, `p${REFERRAL_THRESHOLD - 1}`);
  const first = earned();
  assert.ok(first, 'earned at the 5th joined referee');
  rows[REFERRAL_THRESHOLD + 1].joined_at = '2027-01-03T00:00:00Z';
  await R.creditWaitlistJoin(db, `p${REFERRAL_THRESHOLD}`);
  assert.equal(earned(), first, 'recorded once');
});

test('missing columns never break joining the waitlist', async () => {
  const db = { from: () => ({ update: () => ({ eq: () => ({ is: () => Promise.resolve({ error: { code: '42703', message: 'column referral_code does not exist' } }) }) }) }) };
  assert.equal(await R.assignWaitlistCodes(db, 'x'), null);
  await R.creditWaitlistJoin({ from: () => { throw new Error('boom'); } }, 'x');
});

test('wiring: API, join routes, page copy and the landing bar', () => {
  const api = read('src/app/api/waitlist/route.js');
  assert.match(api, /assignWaitlistCodes\(/);
  assert.match(api, /notifyReferrerOfWaitlistJoin\(/);
  assert.match(api, /referralCode: ownCode/);
  assert.match(api, /if \(existing\) \{\s*await emailExistingCode/, 'a repeat sign-up never sees a code on screen');
  for (const p of ['src/app/api/auth/accept-invite/route.js', 'src/app/api/auth/oauth-complete/route.js']) {
    assert.match(read(p), /creditWaitlistJoin\(admin, invite\.id\)/, p);
  }
  const page = read('src/app/auth/signup/page.js');
  assert.match(page, /fromReferral: p\.get\('from'\) === 'referral'/);
  assert.match(page, /your share code appears on the very next screen/);
  assert.match(page, /We email you each time someone you invite joins the waitlist/);
  assert.match(page, /unlocks only once \$\{REFERRAL_THRESHOLD\} of the people you invited are off the waitlist and have joined Ezana/);
  assert.match(read('src/app/auth/continue/page.js'), /params\.set\('from', 'referral'\)/);
  const bar = read('src/components/marketing/ReferralStickyBar.jsx');
  assert.match(bar, /intent=signup&from=referral/);
  const css = read('src/components/marketing/referral-sticky-bar.css');
  assert.doesNotMatch(css, /\.rsb-bar \{\s*display: none;/, 'no longer phones only');
  assert.match(css, /@media \(min-width: 768px\)/);
});
