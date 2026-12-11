/**
 * Sign-in door decides the app version (Dec 10 2026): src/lib/auth/portal.js.
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs --test scripts/check-portal-mode.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* A minimal document/window for the cookie helpers. */
let jar = '';
globalThis.document = {
  get cookie() {
    return jar;
  },
  set cookie(v) {
    const [pair] = v.split(';');
    const [k] = pair.split('=');
    jar = [...jar.split('; ').filter((c) => c && !c.startsWith(`${k}=`)), pair].join('; ');
  },
};
globalThis.window = { location: { protocol: 'https:' } };

const P = await import('../src/lib/auth/portal.js');
const read = (p) => readFileSync(p, 'utf8');

test('the door decides the portal', () => {
  assert.equal(P.portalForSignIn('user', '/home'), 'member');
  assert.equal(P.portalForSignIn(undefined, '/home'), 'member');
  assert.equal(P.portalForSignIn('partner', '/home'), 'partner');
  assert.equal(P.portalForSignIn('org', '/home'), 'org');
  assert.equal(P.portalForSignIn(undefined, '/org-team-hub'), 'org', 'org OAuth returns to /org-*');
  assert.equal(P.portalForPath('/partner-dashboard/competitions'), 'partner');
  assert.equal(P.portalForPath('/settings'), null);
});

test('a super admin (partner + org member) sees the version of the door used', () => {
  assert.equal(P.partnerModeFor(true, 'member'), false, 'regular door: member app');
  assert.equal(P.orgModeFor(true, 'member'), false);
  assert.equal(P.partnerModeFor(true, 'partner'), true, 'partner door: partner app');
  assert.equal(P.orgModeFor(true, 'partner'), false);
  assert.equal(P.orgModeFor(true, 'org'), true, 'org door: org app');
  assert.equal(P.partnerModeFor(true, 'org'), false);
  assert.equal(P.partnerModeFor(true, null), true, 'no choice yet: behaves as before');
  assert.equal(P.orgModeFor(true, null), true);
  assert.equal(P.partnerModeFor(false, 'partner'), false, 'the cookie never grants partner chrome');
  assert.equal(P.orgModeFor(false, 'org'), false);
});

test('cookie round trip, and unknown values are ignored', () => {
  P.setPortal('partner');
  assert.equal(P.readPortal(), 'partner');
  assert.match(jar, /ez_portal=partner/);
  P.setPortal('admin');
  assert.equal(P.readPortal(), 'partner');
  P.setPortal('member');
  assert.equal(P.readPortal(), 'member');
  jar = 'ez_portal=evil';
  assert.equal(P.readPortal(), null);
});

test('wiring: sign-in doors set it, chrome reads it', () => {
  const card = read('src/components/auth/SignInCard.js');
  assert.match(card, /if \(isPartner && variant === 'partner'\) \{/, 'regular form no longer forces the partner app');
  assert.match(card, /setPortal\(portalForSignIn\(variant, dest\.path\)\)/);
  const cb = read('src/app/auth/callback/AuthCallbackClient.js');
  assert.match(cb, /if \(isPartner && type === 'partner'\) \{/);
  assert.match(cb, /setPortal\(portalForSignIn\(type, dest\)\)/);
  assert.equal((read('src/components/auth/OrgSignInCard.js').match(/setPortal\('org'\)/g) || []).length, 2);
  for (const f of ['src/components/Layout/ConditionalNavbar.js', 'src/components/Layout/MobileBottomNav.jsx', 'src/app/(dashboard)/layout.js', 'src/components/partner/PartnerChromeEffects.jsx']) {
    const s = read(f);
    assert.match(s, /partnerMode/, f);
    assert.doesNotMatch(s, /isLoading && isPartner &&/, f);
  }
  for (const f of ['src/components/Layout/Navbar.js', 'src/components/home/HomeTerminalSummary.jsx', 'src/components/org/OrgHomeCards.jsx']) {
    assert.match(read(f), /orgMode: isOrgUser/, f);
  }
  /* Presentation only: route gates never read the portal cookie. */
  assert.doesNotMatch(read('src/middleware.js'), /ez_portal/);
});
