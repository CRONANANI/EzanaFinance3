/**
 * Account menu (Dec 6 2026): the top navigation's profile icon opens ProfileMenu in place of
 * the separate settings and log out icons. Run: npm run test:profile-menu
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the nav renders the account menu, not separate settings and log out icons', () => {
  const nav = read('src/components/Layout/Navbar.js');
  assert.match(nav, /<ProfileMenu user=\{user\} onLogout=\{handleLogout\} \/>/);
  assert.doesNotMatch(nav, /nav-settings-gear|nav-logout-btn/);
  assert.match(
    nav,
    /<MobileAuthNavDrawer[\s\S]{0,200}onLogout=\{handleLogout\}/,
    'phones keep log out',
  );
});

test('the menu offers real routes and the real log out, with menu semantics', () => {
  const src = read('src/components/Layout/ProfileMenu.jsx');
  for (const href of ['/settings', '/help-center', '`/profile/${userId}`'])
    assert.ok(src.includes(href), href);
  assert.match(src, /onLogout\?\.\(\)/);
  assert.match(src, /aria-haspopup="menu"/);
  assert.match(src, /aria-expanded=\{open\}/);
  assert.match(src, /role="menu"/);
  assert.match(src, /e\.key === 'Escape'/);
  assert.match(src, /ArrowDown|ArrowUp/);
  assert.match(src, /triggerRef\.current\?\.focus\(\)/, 'focus returns to the trigger');
  assert.doesNotMatch(src, /<style|<svg/, 'one stylesheet, Bootstrap Icons only');
  assert.doesNotMatch(src, /badge: 'New'|Apps/, 'no invented items');
});

test('progress is the real Getting started checklist, hidden when done or unavailable', () => {
  const src = read('src/components/Layout/ProfileMenu.jsx');
  assert.match(src, /useChecklistProgress\(\)/);
  assert.match(src, /if \(p\.loading \|\| p\.error \|\| p\.allDone\) return null;/);
});

test('the profile route reads only the caller’s own row', () => {
  const r = read('src/app/api/profile/me/route.js');
  assert.match(r, /requireUser\(request\)/);
  assert.match(r, /\.eq\('id', user\.id\)/);
  assert.match(r, /safeImage\(/);
  assert.doesNotMatch(r, /getAdminClient/);
});

test('the account icon ends the row: it carries the canvas overhang, and Sonar aligns to it', () => {
  assert.match(
    read('src/components/Layout/profile-menu.css'),
    /\.nav-actions > \.pmn \{\s*margin-right: calc/,
  );
  assert.match(read('src/components/landing/SonarSection.jsx'), /#mainNav \.nav-account-btn i/);
});

test('the partner nav uses the same account menu (Dec 7)', () => {
  const nav = read('src/components/partner/PartnerNavbar.jsx');
  assert.match(nav, /<ProfileMenu user=\{user\} onLogout=\{handleLogout\} \/>/);
  assert.doesNotMatch(nav, /nav-settings-gear|nav-logout-btn|bi-gear|bi-box-arrow-right/);
  assert.match(
    nav,
    /<MobileAuthNavDrawer[\s\S]{0,200}onLogout=\{handleLogout\}/,
    'phones keep log out',
  );
  assert.match(
    read('src/components/Layout/profile-menu.css'),
    /#partnerNav\.main-nav \.nav-account-btn/,
  );
});

test('the menu is solid: no page shows through it (Dec 30, 2026)', () => {
  const css = read('src/components/Layout/profile-menu.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const panel = css.match(/\.pmn-card \{[^}]*\}/)?.[0];
  assert.ok(panel, 'the menu panel has a rule');
  assert.match(panel, /background: var\(--bg-primary\);/);
  assert.doesNotMatch(css, /backdrop-filter/);
});

test('every empty search field shows the blinking line (Dec 30, 2026)', () => {
  const css = read('src/components/ds/ds.css');
  assert.match(css, /input\[type='search'\],\s*input\[placeholder\^='Search' i\]/);
  assert.match(css, /input\[data-search-caret\]/);
  assert.match(css, /@keyframes ds-search-caret/);
});

test('no line under the top bar, for members, councils or partners (Jan 1, 2027)', () => {
  const files = [
    'src/components/Layout/nav-sonar-dark.css',
    'src/app/(dashboard)/partner.css',
    'src/app/(dashboard)/layout.css',
    'src/app/partner-light-mode.css',
    'src/app/light-mode.css',
  ];
  for (const f of files) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      /* The bar itself, not what stands in it: the last part of the selector. */
      const last = selector
        .trim()
        .split(/\s+(?![^()]*\))/)
        .pop();
      if (!/\.(main|partner)-nav(?![\w-])|main-nav--sonar|#partnerNav/.test(last)) continue;
      assert.doesNotMatch(
        body,
        /border(-bottom)?(-color)?:\s*(?!0|none)\S|box-shadow:\s*(?!none)\S/,
        `${f}: ${selector.trim()}`,
      );
    }
  }
  assert.match(read(files[0]), /border-bottom: 0 !important;/);
});

test('Sonar in the logo menu wears the ibex face of the corner assistant (Jan 1, 2027)', () => {
  const dial = read('src/components/Layout/NavDial.jsx');
  assert.match(dial, /item\.variant === 'sonar' \? \(\s*<SonarMark/);
});
