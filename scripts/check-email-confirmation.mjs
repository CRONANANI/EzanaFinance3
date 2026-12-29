#!/usr/bin/env node
/* What email is used for when someone signs in: confirming an address, recovering a password, accepting an
   invite. The emailed sign-in code that guarded pages and not the data behind them was retired on December 29,
   2026: the second step is the authenticator. Usage: npm run test:email-confirmation */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { hmacHex, safeEqual, sessionIdFromAccessToken } from '../src/lib/auth/session-signing.js';

const read = (f) => readFileSync(f, 'utf8');
const jwt = (payload) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;

test('the retired sign-in code is gone: no page, route, switch, query or cookie', () => {
  for (const f of [
    'src/app/api/auth/login-code',
    'src/app/auth/sign-in-code',
    'src/components/settings/LoginCodeToggle.jsx',
    'docs/security/sql/13_SIGN_IN_CODES.md',
  ])
    assert.ok(!existsSync(f), f);
  let left = '';
  try {
    left = execFileSync(
      'git',
      ['grep', '-lE', 'login_otp|auth_login_codes|ez_lotp|login-code|sign-in-code', '--', 'src'],
      { encoding: 'utf8' },
    );
  } catch {
    /* nothing found */
  }
  assert.equal(left, '');
});

test('confirming an address, recovery and passwordless sign-in are still there', () => {
  for (const f of [
    'src/app/api/auth/send-verification/route.js',
    'src/app/api/auth/verify-code/route.js',
    'src/app/auth/verify-email/page.js',
    'src/app/auth/forgot-password/page.js',
    'src/app/auth/callback/page.js',
    'src/app/api/auth/accept-invite/route.js',
    'src/app/api/org/invites/accept/route.js',
    'src/app/auth/mfa/page.js',
  ])
    assert.ok(existsSync(f), f);
  assert.match(
    read('src/middleware.js'),
    /email_verified !== true[\s\S]{0,120}\/auth\/verify-email/,
  );
});

test('an invite link alone never counts as a confirmed address', () => {
  const partner = read('src/lib/competitions/retail/partner-invites.js');
  assert.doesNotMatch(partner.replace(/\/\*[\s\S]*?\*\//g, ''), /email_verified/);
  assert.match(partner, /We then email you a code to confirm this address/);
  assert.match(read('src/app/partner/join/PartnerJoinClient.jsx'), /we email a six-digit code to/);
  assert.doesNotMatch(
    read('src/app/api/org/invites/accept/route.js').replace(/\/\*[\s\S]*?\*\//g, ''),
    /email_verified: true/,
  );
});

test('the tools the application context signs with', async () => {
  assert.equal(sessionIdFromAccessToken(jwt({ session_id: 'abc' })), 'abc');
  assert.equal(sessionIdFromAccessToken('garbage'), null);
  const a = await hmacHex('k', 'm');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, await hmacHex('other', 'm'));
  assert.ok(safeEqual(a, a) && !safeEqual(a, 'x') && !safeEqual(a, null));
});
