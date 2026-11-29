/**
 * Public navigation redesign (Nov 29, 2026): the five top-level items, the
 * seven Platform destinations, the account actions, route resolution for
 * every destination, active states, access rules, footer coverage and copy.
 *   node --no-warnings --test scripts/check-public-nav.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NAV_ACTIONS,
  PLATFORM_GROUPS,
  PLATFORM_ITEMS,
  PRIMARY_NAV,
  activePrimaryId,
  navHref,
} from '../src/lib/public-nav.js';
import {
  PUBLIC_ROUTE_EXCEPTIONS,
  USER_DASHBOARD_ROUTES,
  matchesRoutePrefix,
} from '../src/lib/auth/protected-routes.js';

const read = (f) => fs.readFileSync(f, 'utf8');

/* A path resolves when a page file exists for it under src/app, looking
   through route groups such as (dashboard). Hash links resolve to the page
   and the element id they name. */
function routeExists(route) {
  const clean = route.split(/[?#]/)[0];
  const segs = clean.split('/').filter(Boolean);
  const roots = ['src/app', ...fs
    .readdirSync('src/app', { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\(.+\)$/.test(e.name))
    .map((e) => path.join('src/app', e.name))];
  return roots.some((root) =>
    ['page.js', 'page.jsx', 'page.tsx'].some((f) => fs.existsSync(path.join(root, ...segs, f))),
  );
}

const LANDING_IDS = (() => {
  const files = [
    'src/app/page.js',
    ...fs.readdirSync('src/components/landing').map((f) => `src/components/landing/${f}`),
  ].filter((f) => /\.(js|jsx)$/.test(f));
  const ids = new Set();
  for (const f of files) {
    for (const m of read(f).matchAll(/id=(?:"([\w-]+)"|\{[^}]*'([\w-]+)'\})/g)) {
      ids.add(m[1] || m[2]);
    }
  }
  return ids;
})();

function resolves(href) {
  if (href.startsWith('/#')) return LANDING_IDS.has(href.slice(2));
  return routeExists(href);
}

test('exactly five top-level items, in order', () => {
  assert.deepEqual(
    PRIMARY_NAV.map((e) => e.title),
    ['Platform', 'Sonar', 'Quant Lab', 'Organizations', 'Pricing'],
  );
  assert.equal(PRIMARY_NAV.filter((e) => e.menu).length, 1, 'Platform is the only menu');
});

test('account actions: Log in and Get started through /auth/continue', () => {
  assert.equal(NAV_ACTIONS.login.title, 'Log in');
  assert.equal(NAV_ACTIONS.start.title, 'Get started');
  assert.equal(NAV_ACTIONS.login.href, '/auth/continue');
  assert.equal(NAV_ACTIONS.start.href, '/auth/continue?intent=signup');
  assert.ok(routeExists('/auth/continue'));
});

test('Platform: two groups, seven destinations, in order', () => {
  assert.deepEqual(
    PLATFORM_GROUPS.map((g) => [g.heading, g.items.map((i) => i.title)]),
    [
      [
        'Investment intelligence',
        ['Portfolio Intelligence', 'Market Intelligence', 'Datasets', 'API & AI Tools'],
      ],
      ['Community & resources', ['Community', 'Learning Center', 'Ezana Echo']],
    ],
  );
  for (const i of PLATFORM_ITEMS) {
    assert.ok(i.description && i.icon?.startsWith('bi-'), `${i.title}: description and bi icon`);
  }
});

test('API & AI Tools links straight to the existing API documentation', () => {
  const api = PLATFORM_ITEMS.find((i) => i.id === 'api');
  assert.equal(api.href, '/ezana-api');
  assert.equal(api.authedHref, undefined, 'same page signed in or out');
  assert.ok(fs.existsSync('src/app/ezana-api/page.js'), 'documentation page exists');
  assert.ok(!matchesRoutePrefix('/ezana-api', USER_DASHBOARD_ROUTES), 'docs stay public');
});

test('every destination resolves, signed in and signed out', () => {
  const entries = [...PRIMARY_NAV.filter((e) => !e.menu), ...PLATFORM_ITEMS];
  for (const e of entries) {
    for (const auth of [false, true]) {
      const href = navHref(e, auth);
      assert.ok(resolves(href), `${e.title} (${auth ? 'signed in' : 'signed out'}): ${href}`);
    }
  }
  for (const href of ['/help-center', '/auth/partner/apply', '/auth/org-login', '/auth/signup']) {
    assert.ok(routeExists(href), href);
  }
});

test('access rules unchanged: no menu item opens a protected page without sign-in', () => {
  /* Protected product pages are linked as-is so the middleware's sign-in
     redirect still applies; nothing is added to the public exceptions. */
  assert.deepEqual(PUBLIC_ROUTE_EXCEPTIONS, ['/sonar/shared']);
  for (const r of ['/sonar', '/for-the-quants', '/community', '/learning-center', '/home-dashboard', '/market-analysis', '/org-team-hub']) {
    assert.ok(matchesRoutePrefix(r, USER_DASHBOARD_ROUTES), `${r} still protected`);
  }
  assert.ok(!matchesRoutePrefix('/organizations', USER_DASHBOARD_ROUTES), 'overview is public');
  const page = read('src/app/organizations/page.js');
  assert.doesNotMatch(page, /href="\/org-team-hub/, 'overview never links into the Team Hub');
});

test('active states', () => {
  const cases = {
    '/sonar': 'sonar',
    '/sonar/research/abc': 'sonar',
    '/for-the-quants': 'quant',
    '/pricing': 'pricing',
    '/organizations': 'organizations',
    '/ezana-api': 'platform',
    '/community': 'platform',
    '/ezana-echo/some-story': 'platform',
    '/datasets/politician-tracker': 'platform',
    '/': null,
    '/sonarx': null,
  };
  for (const [p, id] of Object.entries(cases)) assert.equal(activePrimaryId(p), id, p);
});

test('wiring: Navbar renders PublicNav for the public header; old items are gone', () => {
  const nav = read('src/components/Layout/Navbar.js');
  assert.match(nav, /<PublicNav\b/);
  assert.match(nav, /isOrganizations \|\|/);
  assert.doesNotMatch(nav, /Become a Partner<\/a>|>\s*Help Center\s*</);
  const pub = read('src/components/Layout/PublicNav.jsx');
  for (const gone of ['Social', 'FAQ', 'Help Center', 'Become a Partner']) {
    assert.ok(!pub.includes(`>${gone}<`), `${gone} not in the header`);
  }
  assert.match(pub, /aria-expanded=\{menuOpen\}/);
  assert.match(pub, /e\.key === 'Escape'/);
  /* The signed-in app nav is untouched. */
  assert.match(nav, /<NavDial/);
  assert.match(nav, /<MobileAuthNavDrawer/);
});

test('footer keeps FAQ, Help Center, legal, contact, API and Organizations', () => {
  const f = read('src/components/ui/footer-section.jsx');
  for (const href of ['/#faq', '/help-center', '/privacy-policy', '/terms-of-service', '/ezana-api', '/organizations', '/auth/partner/apply']) {
    assert.ok(f.includes(`href="${href}"`), href);
  }
  assert.match(f, /data-support-trigger/);
});

test('copy and styles: no em dashes, tokens only', () => {
  for (const f of [
    'src/lib/public-nav.js',
    'src/components/Layout/PublicNav.jsx',
    'src/components/Layout/public-nav.css',
    'src/app/organizations/page.js',
    'src/app/organizations/organizations.css',
  ]) {
    const src = read(f);
    assert.ok(!src.includes('—'), `${f}: em dash`);
    if (f.endsWith('.css')) {
      assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b(?![\w-])/, `${f}: hex`);
      assert.doesNotMatch(src, /rgba?\(/, `${f}: raw rgb`);
    }
  }
});
