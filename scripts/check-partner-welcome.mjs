/**
 * Ezana Partner Launch, the six-step partner tour (Dec 2026).
 *   node --no-warnings --test scripts/check-partner-welcome.mjs
 * Renders the real component in jsdom (sucrase for JSX) and drives it with clicks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const req = createRequire(path.join(ROOT, 'package.json'));

/* jsdom first: react-dom picks up the globals when it loads. */
const { JSDOM } = req('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'https://ezana.world/partner-dashboard/welcome',
});
for (const k of [
  'window',
  'document',
  'navigator',
  'HTMLElement',
  'Node',
  'localStorage',
  'sessionStorage',
  'getComputedStyle',
]) {
  Object.defineProperty(globalThis, k, {
    value: k === 'window' ? dom.window : dom.window[k],
    configurable: true,
    writable: true,
  });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);

const pushes = [];
const Module = req('module');
const { addHook } = req('pirates');
const { transform } = req('sucrase');
const origResolve = Module._resolveFilename;
const origLoad = Module._load;
Module._resolveFilename = function resolve(request, parent, ...rest) {
  if (request.startsWith('@/')) request = path.join(ROOT, 'src', request.slice(2));
  return origResolve.call(this, request, parent, ...rest);
};
Module._load = function load(request, ...rest) {
  if (request === 'next/navigation')
    return {
      useRouter: () => ({ push: (to) => pushes.push(to) }),
      usePathname: () => '/partner-dashboard/welcome',
    };
  if (request === 'next/link') {
    const React = req('react');
    return {
      __esModule: true,
      default: ({ href, children, ...p }) => React.createElement('a', { href, ...p }, children),
    };
  }
  return origLoad.call(this, request, ...rest);
};
Module._extensions['.css'] = () => {};
addHook(
  (code, filename) =>
    transform(code, {
      transforms: ['jsx', 'imports'],
      jsxRuntime: 'automatic',
      production: true,
      filePath: filename,
    }).code,
  {
    exts: ['.js', '.jsx'],
    ignoreNodeModules: true,
    matcher: (f) => f.startsWith(path.join(ROOT, 'src')),
  },
);

const React = req('react');
const { act } = React;
const { createRoot } = req('react-dom/client');
const W = req(path.join(ROOT, 'src/components/competitions/retail/PartnerWelcome.jsx'));
const DEMO = req(path.join(ROOT, 'src/components/competitions/retail/partner-welcome-demo.js'));
const { PRESETS } = req(path.join(ROOT, 'src/lib/competitions/retail/rules.js'));

let root;
let host;
async function mount(url = 'https://ezana.world/partner-dashboard/welcome') {
  dom.reconfigure({ url });
  host = document.createElement('div');
  document.body.innerHTML = '';
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(React.createElement(W.PartnerWelcome)));
}
async function unmount() {
  await act(async () => root.unmount());
}
const byText = (sel, text) =>
  [...host.querySelectorAll(sel)].find((el) => el.textContent.trim().startsWith(text));
const click = async (el) =>
  act(async () => el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })));
const heading = () => host.querySelector('h1').textContent;
const count = () => host.querySelector('.pl-count').textContent;

test.beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  pushes.length = 0;
});

test('opens on step 1 with Back disabled and six progress segments', async () => {
  await mount();
  assert.equal(heading(), 'Bring your investing community together.');
  assert.match(count(), /^Step 1 of 6: Your partner journey starts here\./);
  assert.equal(byText('button', 'Back').disabled, true);
  const bar = host.querySelector('[role="progressbar"]');
  assert.equal(bar.getAttribute('aria-valuenow'), '1');
  assert.equal(bar.querySelectorAll('li').length, 6);
  assert.match(host.textContent, /Example competition/);
  await unmount();
});

test('Continue and Back move one step, focus the heading, and never mark the tour done', async () => {
  await mount();
  await click(byText('button', 'Continue'));
  assert.equal(heading(), 'Five areas, one top bar.');
  assert.equal(document.activeElement, host.querySelector('h1'), 'focus follows the step');
  assert.equal(host.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '2');
  await click(byText('button', 'Continue'));
  await click(byText('button', 'Back'));
  assert.equal(heading(), 'Five areas, one top bar.');
  assert.equal(localStorage.getItem(W.SEEN_KEY), null, 'moving between steps is not completion');
  assert.equal(sessionStorage.getItem(W.STEP_KEY), '1');
  await unmount();
});

test('Skip stores completion under the existing key and goes to Competitions', async () => {
  await mount();
  await click(byText('button', 'Skip the tour'));
  assert.equal(localStorage.getItem('ez-partner-welcome-seen'), '1');
  assert.deepEqual(pushes, ['/partner-dashboard/competitions']);
  assert.equal(sessionStorage.getItem(W.STEP_KEY), null);
  await unmount();
});

test('the last step offers the studio on the beginner preset and completes the tour', async () => {
  await mount();
  for (let n = 0; n < 5; n += 1) await click(byText('button', 'Continue'));
  assert.equal(heading(), "Let's create your first competition.");
  assert.equal(byText('button', 'Continue'), undefined);
  assert.equal(byText('button', 'Skip the tour'), undefined);
  await click(byText('button', 'Create your first competition'));
  assert.deepEqual(pushes, ['/partner-dashboard/competitions/new?preset=casual']);
  assert.equal(localStorage.getItem(W.SEEN_KEY), '1');
  await unmount();
});

test('a reload or a detour resumes the step; ?replay=1 starts over, even after completion', async () => {
  sessionStorage.setItem(W.STEP_KEY, '3');
  await mount();
  assert.equal(heading(), 'Six short steps, four starting points.');
  await unmount();
  localStorage.setItem(W.SEEN_KEY, '1');
  await mount('https://ezana.world/partner-dashboard/welcome?replay=1');
  assert.equal(heading(), 'Bring your investing community together.');
  await unmount();
  sessionStorage.setItem(W.STEP_KEY, '99');
  await mount();
  assert.equal(
    heading(),
    'Bring your investing community together.',
    'a bad stored step falls back to 1',
  );
  await unmount();
});

test('workspace demo: choosing an area changes the caption only', async () => {
  sessionStorage.setItem(W.STEP_KEY, '1');
  await mount();
  const community = byText('.pl-ws-item', '4Community');
  assert.ok(community, 'area buttons are real buttons');
  await click(community);
  assert.equal(community.getAttribute('aria-pressed'), 'true');
  assert.match(host.querySelector('.pl-ws-caption').textContent, /^Community\./);
  assert.deepEqual(pushes, [], 'no navigation');
  await unmount();
});

test('studio demo: presets switch locally and show only real settings', async () => {
  sessionStorage.setItem(W.STEP_KEY, '3');
  await mount();
  const on = (label) =>
    [...host.querySelectorAll('.pl-toggle')]
      .find((t) => t.textContent.startsWith(label))
      ?.querySelector('.pl-switch')
      ?.hasAttribute('data-on');
  assert.equal(byText('.pl-preset', 'Beginner').getAttribute('aria-pressed'), 'true');
  assert.equal(on('Short selling'), PRESETS.casual.rules.shortSelling);
  assert.equal(on('Margin'), PRESETS.casual.rules.margin);
  await click(byText('.pl-preset', 'Advanced trading competition'));
  assert.equal(on('Short selling'), PRESETS.strict.rules.shortSelling, 'mirrors the real preset');
  for (const label of ['Mutual funds', 'OTC', 'Toronto']) {
    const badge = [...host.querySelectorAll('.pl-badge')].find((b) =>
      b.textContent.includes(label),
    );
    if (badge)
      assert.ok(
        !badge.hasAttribute('data-on') && /not available yet/.test(badge.textContent),
        label,
      );
  }
  assert.deepEqual(pushes, []);
  await unmount();
});

test('illustrative controls are not keyboard targets', async () => {
  for (let s = 0; s < 6; s += 1) {
    sessionStorage.setItem(W.STEP_KEY, String(s));
    await mount();
    const preview = host.querySelector('.pl-preview');
    const focusable = [
      ...preview.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])'),
    ];
    const allowed = s === 1 ? 5 : s === 3 ? 4 : 0;
    assert.equal(focusable.length, allowed, `step ${s + 1}`);
    assert.equal(preview.querySelectorAll('.pl-chip button, .pl-chip a').length, 0);
    await unmount();
  }
});

test('one fictional competition, consistent across steps, with no data calls', () => {
  const src = ['PartnerWelcome.jsx', 'PartnerWelcomePreview.jsx', 'partner-welcome-demo.js']
    .map((f) => read(`src/components/competitions/retail/${f}`))
    .join('\n');
  assert.doesNotMatch(src, /\bfetch\(|\/api\/|supabase|\bapi\(/, 'previews never call an API');
  assert.equal(
    DEMO.DEMO_SERIES[0],
    DEMO.DEMO_GAME.startingCash,
    'the chart starts at the starting cash',
  );
  const leaderRet =
    ((DEMO.DEMO_SERIES.at(-1) - DEMO.DEMO_GAME.startingCash) / DEMO.DEMO_GAME.startingCash) * 100;
  assert.ok(
    Math.abs(leaderRet - DEMO.DEMO_STANDINGS[0].ret) < 0.01,
    'chart end matches the leader on the standings',
  );
  const sorted = [...DEMO.DEMO_STANDINGS].sort((a, b) => b.ret - a.ret);
  assert.deepEqual(sorted, DEMO.DEMO_STANDINGS, 'standings are in rank order');
  assert.equal(DEMO.DEMO_LABEL, 'Example competition');
});

test('route, access and styles', () => {
  const page = read('src/app/(dashboard)/partner-dashboard/welcome/page.js');
  assert.ok(
    page.indexOf("import '@/styles/partner-welcome.css'") < page.indexOf('import { PartnerCanvas'),
    'home-canvas.css stays last',
  );
  const routes = read('src/lib/auth/protected-routes.js');
  assert.match(routes, /'\/partner-dashboard'/, 'the welcome route stays partner-only');
  assert.match(
    read('src/components/competitions/retail/HostedCompetitionsList.jsx'),
    /\/partner-dashboard\/welcome\?replay=1/,
  );
  assert.match(
    read('src/app/partner/join/PartnerJoinClient.jsx'),
    /switchTo\('partner', \{ next: '\/partner-dashboard\/welcome' \}\)/,
  );
  const css = read('src/styles/partner-welcome.css');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'tokens only');
  assert.doesNotMatch(css, /box-shadow/, 'no shadows');
  for (const m of css.matchAll(/font-family:\s*([^;]+);/g))
    assert.match(m[1], /^var\(--font-(mono|sans)\)$/, 'fonts come from tokens');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(
    css,
    /@media \(max-width: 640px\)[\s\S]*\.pl-foot \{\s*position: sticky/,
    'Continue stays reachable on phones',
  );
  assert.doesNotMatch(css, /(^|\n)\s*\.hc-/, 'shared hc- styles are not changed here');
});
