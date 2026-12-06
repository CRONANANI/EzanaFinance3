/**
 * Shared context menu, real-browser behaviour tests (Dec 6 2026).
 *   CM_ESBUILD=/path/to/esbuild-package node --test scripts/check-context-menu-browser.mjs
 *
 * Bundles scripts/context-menu-harness/entry.jsx with esbuild (not an app dependency; point
 * CM_ESBUILD at an installed esbuild package, or install it next to the repo), loads it in
 * Chrome through Playwright with the app's theme tokens, menu CSS and Bootstrap Icons, and
 * drives it: right-click, keyboard, type-ahead, submenus, edges, scroll, long press, native
 * menus, focus restore and screenshots. Skips (does not fail) when esbuild or a Chrome
 * binary is unavailable, so CI without a browser is unaffected.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.CM_OUT || path.join(ROOT, '.context-menu-harness');
const SHOTS = process.env.CM_SHOTS || null;
const require = createRequire(import.meta.url);

async function loadEsbuild() {
  const candidates = [process.env.CM_ESBUILD, 'esbuild'].filter(Boolean);
  for (const c of candidates) {
    try {
      return await import(c.startsWith('/') ? pathToFileURL(path.join(c, 'lib/main.js')).href : c);
    } catch {
      /* next */
    }
  }
  return null;
}
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(
  (p) => existsSync(p),
);
const esbuild = await loadEsbuild();
let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}
const skip =
  !esbuild || !CHROME || !chromium ? 'esbuild, playwright or Chrome not available' : false;

async function build() {
  mkdirSync(OUT, { recursive: true });
  const es = esbuild.default || esbuild;
  await es.build({
    entryPoints: [path.join(ROOT, 'scripts/context-menu-harness/entry.jsx')],
    bundle: true,
    outfile: path.join(OUT, 'bundle.js'),
    jsx: 'automatic',
    loader: { '.js': 'jsx' },
    alias: { '@': path.join(ROOT, 'src') },
    define: { 'process.env.NODE_ENV': '"development"' },
    nodePaths: [path.join(ROOT, 'node_modules')],
    logLevel: 'silent',
  });
  const icons = path.dirname(require.resolve('bootstrap-icons/font/bootstrap-icons.css'));
  cpSync(path.join(icons, 'fonts'), path.join(OUT, 'fonts'), { recursive: true });
  const css = [
    readFileSync(path.join(ROOT, 'src/app/theme-variables.css'), 'utf8'),
    readFileSync(path.join(icons, 'bootstrap-icons.css'), 'utf8'),
    readFileSync(path.join(ROOT, 'src/styles/context-menu.css'), 'utf8'),
    'body{margin:0;background:var(--bg-primary);color:var(--text-primary)}',
  ].join('\n');
  writeFileSync(path.join(OUT, 'styles.css'), css);
  writeFileSync(
    path.join(OUT, 'index.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="styles.css"></head><body><div id="root"></div><script src="bundle.js"></script></body></html>',
  );
  return pathToFileURL(path.join(OUT, 'index.html')).href;
}

test('context menu in a real browser', { skip }, async (t) => {
  const url = await build();
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const shot = async (page, name) => {
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.waitForTimeout(250); // let the open animation finish
      await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
    }
  };
  const fresh = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);
    await page.waitForSelector('#list li');
    return { page, ctx, errors };
  };
  const log = (page) => page.locator('#log').innerText();
  const menu = (page) => page.locator('.ezcm__panel:not([data-sub])');

  try {
    await t.test(
      'right-click opens at the pointer with the row actions; hidden items dropped',
      async () => {
        const { page, ctx, errors } = await fresh();
        const row = page.locator('[data-row="r-msft"] .title');
        const box = await row.boundingBox();
        await row.click({ button: 'right' });
        const m = menu(page);
        await m.waitFor();
        const mb = await m.boundingBox();
        assert.ok(
          Math.abs(mb.x - (box.x + box.width / 2)) < 4,
          `menu x ${mb.x} near pointer ${box.x + box.width / 2}`,
        );
        const labels = await m.locator('[role^="menuitem"]').allInnerTexts();
        assert.deepEqual(
          labels.map((s) => s.trim()),
          ['Open', 'Pinned', 'Disabled action', 'Move to folder', 'Remove…'],
        );
        assert.equal(await m.locator('[role="separator"]').count(), 1);
        assert.equal(
          await m.locator('[role="menuitemcheckbox"]').getAttribute('aria-checked'),
          'false',
        );
        await shot(page, 'desktop-1280-middle');
        await m.locator('[data-id="open"]').click();
        assert.equal(await menu(page).count(), 0);
        assert.match(await log(page), /open:r-msft/);
        assert.deepEqual(errors, []);
        await ctx.close();
      },
    );

    await t.test('the correct row is targeted after re-sorting', async () => {
      const { page, ctx } = await fresh();
      await page.click('#sort');
      await page.locator('li').first().locator('.title').click({ button: 'right' });
      await menu(page).locator('[data-id="open"]').click();
      assert.match(await log(page), /open:r-nvda/);
      await ctx.close();
    });

    await t.test(
      'keyboard: Shift+F10 opens on the focused row, arrows skip disabled, Home/End, Escape restores focus',
      async () => {
        const { page, ctx } = await fresh();
        await page.focus('[data-row="r-aapl"]');
        await page.keyboard.press('Shift+F10');
        const m = menu(page);
        await m.waitFor();
        const focused = () =>
          page.evaluate(
            () => document.activeElement?.dataset?.id || document.activeElement?.className,
          );
        assert.equal(await focused(), 'open');
        await page.keyboard.press('ArrowDown');
        assert.equal(await focused(), 'pin');
        await page.keyboard.press('ArrowDown');
        assert.equal(await focused(), 'move', 'disabled item skipped');
        await page.keyboard.press('End');
        assert.equal(await focused(), 'remove');
        await page.keyboard.press('Home');
        assert.equal(await focused(), 'open');
        await page.keyboard.press('Escape');
        assert.equal(await menu(page).count(), 0);
        assert.equal(await page.evaluate(() => document.activeElement?.dataset?.row), 'r-aapl');
        await ctx.close();
      },
    );

    await t.test('keyboard: the ContextMenu key, type-ahead and Enter', async () => {
      const { page, ctx } = await fresh();
      await page.focus('[data-row="r-nvda"]');
      await page.keyboard.press('ContextMenu');
      await menu(page).waitFor();
      await page.keyboard.press('r');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), 'remove');
      await page.waitForTimeout(750); // a pause ends the type-ahead run
      await page.keyboard.press('o');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), 'open');
      await page.keyboard.press('Enter');
      assert.match(await log(page), /open:r-nvda/);
      await ctx.close();
    });

    await t.test(
      'submenu: ArrowRight opens and focuses it, ArrowLeft returns, Enter picks',
      async () => {
        const { page, ctx } = await fresh();
        await page.focus('[data-row="r-msft"]');
        await page.keyboard.press('Shift+F10');
        await menu(page).waitFor();
        await page.keyboard.press('m');
        await page.keyboard.press('ArrowRight');
        const sub = page.locator('.ezcm__panel[data-sub]');
        await sub.waitFor();
        assert.equal(
          await page.evaluate(() => document.activeElement?.textContent?.trim()),
          'Folder one',
        );
        await shot(page, 'desktop-1280-submenu');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), 'move');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        assert.match(await log(page), /move:r-msft:f2/);
        assert.equal(await page.locator('.ezcm__panel').count(), 0);
        await ctx.close();
      },
    );

    await t.test('submenu opens on hover', async () => {
      const { page, ctx } = await fresh();
      await page.locator('[data-row="r-aapl"] .title').click({ button: 'right' });
      await menu(page).locator('[data-id="move"]').hover();
      await page.locator('.ezcm__panel[data-sub]').waitFor();
      await page.locator('.ezcm__panel[data-sub] [role="menuitem"]').first().click();
      assert.match(await log(page), /move:r-aapl:f1/);
      await ctx.close();
    });

    await t.test('disabled items do nothing; outside click dismisses', async () => {
      const { page, ctx } = await fresh();
      await page.locator('[data-row="r-aapl"] .title').click({ button: 'right' });
      await menu(page).locator('[aria-disabled="true"]').click({ force: true });
      assert.equal(await menu(page).count(), 1, 'still open');
      assert.doesNotMatch(await log(page), /disabled-ran/);
      await page.mouse.click(1000, 600);
      assert.equal(await menu(page).count(), 0);
      await ctx.close();
    });

    await t.test(
      'inputs, native-marked links and rows without actions keep the browser menu',
      async () => {
        const { page, ctx } = await fresh();
        const prevented = async (sel) =>
          page.evaluate((s) => {
            const el = document.querySelector(s);
            const r = el.getBoundingClientRect();
            const ev = new MouseEvent('contextmenu', {
              bubbles: true,
              cancelable: true,
              clientX: r.left + 5,
              clientY: r.top + 5,
            });
            el.dispatchEvent(ev);
            return ev.defaultPrevented;
          }, sel);
        assert.equal(await prevented('[data-row="r-aapl"] input'), false);
        assert.equal(await prevented('[data-row="r-aapl"] a'), false);
        assert.equal(await prevented('#empty'), false);
        assert.equal(await menu(page).count(), 0);
        assert.equal(await prevented('[data-row="r-aapl"] .title'), true);
        await ctx.close();
      },
    );

    await t.test('a text selection keeps the browser menu', async () => {
      const { page, ctx } = await fresh();
      const kept = await page.evaluate(() => {
        const el = document.querySelector('[data-row="r-aapl"] .title');
        const range = document.createRange();
        range.selectNodeContents(el);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        const r = el.getBoundingClientRect();
        const ev = new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: r.left + 2,
          clientY: r.top + 2,
        });
        el.dispatchEvent(ev);
        return !ev.defaultPrevented;
      });
      assert.equal(kept, true);
      await ctx.close();
    });

    await t.test(
      'viewport collision: right edge and bottom edge stay inside the window',
      async () => {
        const { page, ctx } = await fresh();
        await page.getByRole('button', { name: 'Edge actions' }).click();
        const m = menu(page);
        await m.waitFor();
        const b = await m.boundingBox();
        assert.ok(b.x + b.width <= 1280 - 7, `right edge ${b.x + b.width}`);
        assert.ok(b.x >= 8);
        await shot(page, 'desktop-1280-right-edge');
        await page.keyboard.press('Escape');
        await page.locator('#bottomrow').click({ button: 'right' });
        const bb = await menu(page).boundingBox();
        assert.ok(bb.y + bb.height <= 800 - 7, `bottom ${bb.y + bb.height}`);
        assert.equal(
          await menu(page).getAttribute('data-side'),
          'top',
          'flipped above the pointer',
        );
        await shot(page, 'desktop-1280-bottom-edge');
        await ctx.close();
      },
    );

    await t.test(
      'scrolling the parent closes a menu so it never floats over the wrong row',
      async () => {
        const { page, ctx } = await fresh();
        await page.locator('#scrollrow').click({ button: 'right' });
        await menu(page).waitFor();
        await shot(page, 'desktop-1280-scroll-box');
        await page.evaluate(() => {
          document.querySelector('#scroller').scrollTop = 80;
        });
        await page.waitForTimeout(50);
        assert.equal(await menu(page).count(), 0);
        await ctx.close();
      },
    );

    await t.test(
      'overflow button opens the same actions, ArrowDown from the button focuses the first item',
      async () => {
        const { page, ctx } = await fresh();
        const btn = page.getByRole('button', { name: 'More actions for MSFT notes' });
        await btn.focus();
        await page.keyboard.press('ArrowDown');
        await menu(page).waitFor();
        assert.equal(await btn.getAttribute('aria-expanded'), 'true');
        assert.equal(await page.evaluate(() => document.activeElement?.dataset?.id), 'open');
        await page.keyboard.press('Escape');
        assert.equal(
          await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
          'More actions for MSFT notes',
        );
        await ctx.close();
      },
    );

    await t.test(
      'a destructive action opens the page confirmation and keeps its focus',
      async () => {
        const { page, ctx } = await fresh();
        await page.locator('[data-row="r-nvda"] .title').click({ button: 'right' });
        await menu(page).locator('[data-id="remove"]').click();
        await page.locator('#dialog').waitFor();
        await page.waitForTimeout(50);
        assert.equal(
          await page.evaluate(() => document.activeElement?.id),
          'confirm',
          'focus stays in the dialog',
        );
        assert.doesNotMatch(await log(page), /removed/, 'nothing removed before confirming');
        await page.click('#confirm');
        assert.match(await log(page), /removed:r-nvda/);
        await ctx.close();
      },
    );

    await t.test(
      'touch: long press opens a bottom sheet on a phone; a scroll-like move cancels; the lift does not click the row',
      async () => {
        const { page, ctx } = await fresh({
          viewport: { width: 390, height: 780 },
          hasTouch: true,
          isMobile: true,
        });
        const row = page.locator('[data-row="r-aapl"] .title');
        const b = await row.boundingBox();
        const cdp = await ctx.newCDPSession(page);
        const touch = (type, x, y) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
          });
        // A move past the slop cancels.
        await touch('touchStart', b.x + 5, b.y + 5);
        await touch('touchMove', b.x + 5, b.y + 40);
        await page.waitForTimeout(650);
        await touch('touchEnd');
        assert.equal(await menu(page).count(), 0, 'moved press does not open');
        // A still press opens the sheet.
        await touch('touchStart', b.x + 5, b.y + 5);
        await page.waitForTimeout(650);
        await touch('touchEnd');
        const m = menu(page);
        await m.waitFor();
        assert.match(await m.getAttribute('class'), /ezcm__panel--sheet/);
        const sb = await m.boundingBox();
        const vh = await page.evaluate(() => window.innerHeight);
        assert.ok(
          Math.abs(sb.y + sb.height - vh) < 2,
          `docked to the bottom: ${sb.y + sb.height} vs ${vh}`,
        );
        await shot(page, 'mobile-390-sheet');
        // Drill into the submenu and back.
        await m.locator('[data-id="move"]').tap();
        await page.locator('[data-id="__back"]').waitFor();
        await shot(page, 'mobile-390-sheet-submenu');
        await page.locator('[data-id="__back"]').tap();
        await m.locator('[data-id="open"]').tap();
        assert.match(await log(page), /open:r-aapl/);
        await ctx.close();
      },
    );

    await t.test('320px: the menu fits the window', async () => {
      const { page, ctx } = await fresh({ viewport: { width: 320, height: 640 } });
      await page.locator('[data-row="r-aapl"] .title').click({ button: 'right' });
      const b = await menu(page).boundingBox();
      assert.ok(b.x >= 8 && b.x + b.width <= 312, `fits: ${b.x}..${b.x + b.width}`);
      await shot(page, 'mobile-320-pointer');
      await ctx.close();
    });

    await t.test('light theme and reduced motion', async () => {
      const { page, ctx } = await fresh({ reducedMotion: 'reduce' });
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-theme', 'light');
        document.documentElement.classList.add('light-mode', 'light');
      });
      await page.locator('[data-row="r-msft"] .title').click({ button: 'right' });
      const anim = await menu(page).evaluate((el) => getComputedStyle(el).animationName);
      assert.equal(anim, 'none');
      await shot(page, 'desktop-1280-light');
      await ctx.close();
    });

    for (const width of [1440, 1024, 768]) {
      await t.test(`renders inside the window at ${width}px`, async () => {
        const { page, ctx } = await fresh({ viewport: { width, height: 800 } });
        await page.locator('[data-row="r-msft"] .title').click({ button: 'right' });
        const b = await menu(page).boundingBox();
        assert.ok(b.x + b.width <= width - 7);
        await shot(page, `desktop-${width}`);
        await ctx.close();
      });
    }
  } finally {
    await browser.close();
  }
});
