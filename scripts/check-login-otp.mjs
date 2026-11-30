/**
 * Email sign-in codes (Nov 30 2026).
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-login-otp.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  needsLoginOtp,
  sessionIdFromAccessToken,
  signLoginOtpCookie,
  readLoginOtpCookie,
  maskEmail,
  LOGIN_OTP_PAGE,
} from '../src/lib/auth/login-otp.js';
import { hashLoginCode, newLoginCode, checkLoginCode } from '../src/lib/auth/login-otp-server.js';

const secret = 'test-secret';
const jwt = (payload) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

test('who needs a code', () => {
  assert.equal(
    needsLoginOtp({ login_otp_enabled: false, login_otp_first_verified_at: null }),
    true,
  );
  assert.equal(
    needsLoginOtp({ login_otp_enabled: false, login_otp_first_verified_at: '2026-01-01' }),
    false,
  );
  assert.equal(
    needsLoginOtp({ login_otp_enabled: true, login_otp_first_verified_at: '2026-01-01' }),
    true,
  );
  /* Columns missing (migration not applied): fail open. */
  assert.equal(needsLoginOtp({}), false);
  assert.equal(needsLoginOtp(null), false);
});

test('session id from the access token', () => {
  assert.equal(sessionIdFromAccessToken(jwt({ session_id: 'abc' })), 'abc');
  assert.equal(sessionIdFromAccessToken('garbage'), null);
});

test('cookie is bound to user, session and kind, and expires', async () => {
  const c = await signLoginOtpCookie({ userId: 'u1', sessionId: 's1', kind: 'ok', secret });
  assert.equal(await readLoginOtpCookie(c, { userId: 'u1', sessionId: 's1', secret }), 'ok');
  assert.equal(await readLoginOtpCookie(c, { userId: 'u2', sessionId: 's1', secret }), null);
  assert.equal(await readLoginOtpCookie(c, { userId: 'u1', sessionId: 's2', secret }), null);
  assert.equal(
    await readLoginOtpCookie(c, { userId: 'u1', sessionId: 's1', secret: 'other' }),
    null,
  );
  const forged = c.replace('.ok.', '.na.');
  assert.equal(await readLoginOtpCookie(forged, { userId: 'u1', sessionId: 's1', secret }), null);
  const later = Date.now() + 31 * 86400 * 1000;
  assert.equal(
    await readLoginOtpCookie(c, { userId: 'u1', sessionId: 's1', secret, now: later }),
    null,
  );
  assert.equal(await signLoginOtpCookie({ userId: 'u1', sessionId: 's1', secret: '' }), null);
});

test('codes: six digits, hashed per user', () => {
  for (let i = 0; i < 50; i += 1) assert.match(newLoginCode(), /^\d{6}$/);
  assert.notEqual(hashLoginCode('u1', '123456', secret), hashLoginCode('u2', '123456', secret));
  assert.equal(maskEmail('noah@ezana.world'), 'no••@ezana.world');
});

function fakeAdmin(row) {
  const calls = [];
  const q = (table) => {
    const b = {
      _table: table,
      select: () => b,
      eq: () => b,
      is: () => b,
      order: () => b,
      limit: () => b,
      maybeSingle: async () => ({ data: row, error: null }),
      update: (v) => {
        calls.push([table, v]);
        return b;
      },
      then: (r) => r({ error: null }),
    };
    return b;
  };
  return { from: q, calls };
}

test('checking a code: right, wrong, expired, too many tries', async () => {
  process.env.LOGIN_OTP_SECRET = secret;
  const future = new Date(Date.now() + 60_000).toISOString();
  const good = fakeAdmin({
    id: 'r1',
    code_hash: hashLoginCode('u1', '111222', secret),
    expires_at: future,
    attempts: 0,
  });
  assert.deepEqual(await checkLoginCode(good, 'u1', '111222'), { ok: true });
  assert.ok(good.calls.some(([t, v]) => t === 'profiles' && v.login_otp_first_verified_at));
  const wrong = await checkLoginCode(good, 'u1', '999999');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.retry, true);
  const expired = fakeAdmin({ id: 'r1', code_hash: 'x', expires_at: '2020-01-01', attempts: 0 });
  assert.equal((await checkLoginCode(expired, 'u1', '111222')).status, 410);
  const spent = fakeAdmin({ id: 'r1', code_hash: 'x', expires_at: future, attempts: 5 });
  assert.equal((await checkLoginCode(spent, 'u1', '111222')).status, 429);
  assert.equal((await checkLoginCode(good, 'u1', '12')).status, 400);
});

test('wiring: middleware gate fails open, page and settings exist', () => {
  const mw = fs.readFileSync('src/middleware.js', 'utf8');
  assert.match(mw, /Email sign-in code gate/);
  assert.match(mw, /needsLoginOtp\(flags\.value\?\.data\)/);
  assert.ok(fs.existsSync(`src/app${LOGIN_OTP_PAGE}/page.js`));
  assert.match(fs.readFileSync('src/components/auth/SignInCodeCard.jsx', 'utf8'), /OtpInput/);
  assert.match(
    fs.readFileSync('src/components/settings/SettingsPanels.jsx', 'utf8'),
    /<LoginCodeToggle \/>/,
  );
});
