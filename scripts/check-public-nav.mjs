/**
 * Public (landing) navigation, Nov 29, 2026: the previous landing header,
 * minus Social and Quant, with API & AI Tools as its own item and Login and
 * Become a Partner on the right. Checks the items, their order, that every
 * destination resolves, that the signed-in nav is untouched, and the footer.
 *   node --no-warnings --test scripts/check-public-nav.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PUBLIC_ROUTE_EXCEPTIONS,
  USER_DASHBOARD_ROUTES,
  matchesRoutePrefix,
} from '../src/lib/auth/protected-routes.js';

const read = (f) => fs.readFileSync(f, 'utf8');
const nav = read('src/components/Layout/Navbar.js');

function routeExists(route) {
  const segs = route.split(/[?#]/)[0].split('/').filter(Boolean);
  const roots = [
    'src/app',
    ...fs
      .readdirSync('src/app', { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^\(.+\)$/.test(e.name))
      .map((e) => path.join('src/app', e.name)),
  ];
  return roots.some((root) =>
    ['page.js', 'page.jsx'].some((f) => fs.existsSync(path.join(root, ...segs, f))),
  );
}

/* The landing branch's desktop list and mobile sheet, cut out of Navbar.js. */
const desktop = nav.slice(
  nav.indexOf('<ul className="nav-menu nav-menu-desktop">'),
  nav.indexOf('{/* Desktop sign-in'),
);
const signIn = nav.slice(nav.indexOf('{/* Desktop sign-in'), nav.indexOf('{/* Mobile menu:'));
const mobile = nav.slice(nav.indexOf('<nav className="mnav-body"'), nav.indexOf('<div className="mnav-foot">'));
const mobileFoot = nav.slice(nav.indexOf('<div className="mnav-foot">'), nav.indexOf('document.body,'));

/* Top-level labels in order: direct links and the Datasets trigger. */
function labels(block, linkClass) {
  const out = [];
  const re = new RegExp(
    `className="${linkClass}[^"]*"[^>]*>\\s*([^<{]+?)\\s*(?:<|\\{)`,
    'g',
  );
  for (const m of block.matchAll(re)) {
    /* onClick={() => ...} contains a '>': keep only the text after the last line break. */
    const text = m[1].split('\n').pop();
    out.push(text.replace(/&amp;/g, '&').trim());
  }
  return out;
}

test('desktop: the previous header minus Social and Quant, plus API & AI Tools', () => {
  assert.deepEqual(labels(desktop, 'nav-link'), [
    'Sonar',
    'Datasets',
    'API & AI Tools',
    'Pricing',
    'Ezana',
    'FAQ',
    'Help Center',
  ]);
  assert.match(desktop, /href="\/ezana-echo"[^>]*>\s*Ezana <span/);
  assert.doesNotMatch(desktop, />\s*(Social|Quant)\s*</);
  assert.match(desktop, /href="\/ezana-api" className="nav-link"/);
});

test('right side: Login and Become a Partner', () => {
  assert.match(signIn, /href="\/auth\/continue" className="nav-link nav-link-text">\s*Login/);
  assert.match(signIn, /href="\/auth\/partner\/apply" className="nav-link nav-link-text">\s*Become a Partner/);
});

test('mobile sheet matches', () => {
  const m = labels(mobile, 'mnav-link');
  assert.deepEqual(m.slice(0, 3), ['Sonar', 'Datasets', 'API & AI Tools']);
  assert.ok(!m.includes('Social') && !m.includes('Quant') && !m.includes('Ezana API'));
  assert.match(mobileFoot, /Become a Partner/);
  assert.match(mobileFoot, /Log in/);
});

test('every destination resolves', () => {
  for (const href of [
    '/ezana-api',
    '/datasets',
    '/pricing',
    '/ezana-echo',
    '/help-center',
    '/auth/continue',
    '/auth/partner/apply',
    '/organizations',
  ]) {
    assert.ok(routeExists(href), href);
  }
  assert.ok(read('src/app/page.js').includes('id="faq"'), '#faq');
  assert.match(read('src/components/landing/SonarSection.jsx'), /'sonar'/, '#sonar');
});

test('access unchanged: API docs and Organizations public, app routes protected', () => {
  assert.deepEqual(PUBLIC_ROUTE_EXCEPTIONS, ['/sonar/shared']);
  assert.ok(!matchesRoutePrefix('/ezana-api', USER_DASHBOARD_ROUTES));
  assert.ok(!matchesRoutePrefix('/organizations', USER_DASHBOARD_ROUTES));
  for (const r of ['/sonar', '/for-the-quants', '/community', '/org-team-hub']) {
    assert.ok(matchesRoutePrefix(r, USER_DASHBOARD_ROUTES), r);
  }
  assert.match(nav, /isOrganizations \|\|/);
});

test('signed-in app nav untouched', () => {
  assert.match(nav, /<NavDial/);
  assert.match(nav, /<MobileAuthNavDrawer/);
});

test('footer keeps FAQ, Help Center, legal, API and Organizations', () => {
  const f = read('src/components/ui/footer-section.jsx');
  for (const href of ['/#faq', '/help-center', '/privacy-policy', '/terms-of-service', '/ezana-api', '/organizations', '/auth/partner/apply']) {
    assert.ok(f.includes(`href="${href}"`), href);
  }
});
