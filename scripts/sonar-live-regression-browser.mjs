/**
 * Sonar 6.7 repair (Nov 30 2026): the rendered live-regression check. Opens the dev QA page
 * (src/app/dev/sonar-dashboards, the real ResearchBoard and CompositionReport) for the
 * captured semiconductor screen and the other families at 1440, 1280, 1024, 768, 390 and
 * 320 px, asserts the page structure and writes a screenshot per width.
 *
 *   SONAR_DEV_FIXTURES=1 npx next dev -p 3123   (in another shell)
 *   node scripts/sonar-live-regression-browser.mjs [baseUrl] [outDir]
 *
 * Needs a Playwright install (PLAYWRIGHT_CORE env var or playwright-core resolvable). This
 * verifies the fixture rendering only; it is not a production check.
 */
import { mkdirSync } from 'node:fs';

const base = process.argv[2] || 'http://localhost:3123';
const out = process.argv[3] || '/tmp/sonar-live-regression';
const pw = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { chromium } = pw.default || pw;
mkdirSync(out, { recursive: true });

const WIDTHS = [1440, 1280, 1024, 768, 390, 320];
const CASES = ['live-semis-screen', 'msft-dcf', 'nvda-technical', 'pltr-government'];
const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.log(`FAIL ${msg}`);
};

/* WCAG contrast of each element's text against the background actually painted behind it
   (translucent layers composited down to the page), read from computed styles. */
const CONTRAST = `(() => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const parse = (c) => { if (!c || c === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }; cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 }; };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => { const layers = []; for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 10, g: 14, b: 19, a: 1 }; for (const l of layers.reverse()) base = over(l, base); return base; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const out = [];
  for (const sel of [
    /* cards and numbers */ '.sds-headline', '.sds-summary p', '.sds-takeaways li', '.sds-src-name', '.srb-kpi-row .ds-smetric__value', '.srb-kpi-row .ds-smetric__label', '.ssd-title', '.ssd-sub', '.ssd-table td.is-accent', '.ssd-table td.is-num', '.ssd-check', '.ssd-gaps li', '.srb-chart-title', '.srb-bars-val',
    /* buttons and controls */ '.srb-suggest-q > span:first-child', '.srb-pill', '.srb-view', '.ssa-btn', '.stl-title', '.srb-disclose-sum',
    /* an open dropdown and a chart tooltip, when the page has them */ '.stl-pop:not([hidden]) .stl-ev-name', '.stl-pop:not([hidden]) .src-label', '.src-tip-val', '.sxb-chart-tip span',
  ]) {
    const el = document.querySelector(sel); if (!el) continue;
    const fg = parse(getComputedStyle(el).color); const bg = bgOf(el);
    const cs = getComputedStyle(el); const size = parseFloat(cs.fontSize); const bold = Number(cs.fontWeight) >= 700;
    /* WCAG large text (18px, or 14px bold) needs 3:1; everything else 4.5:1. */
    out.push({ sel, ratio: Math.round(ratio(over(fg, bg), bg) * 100) / 100, large: size >= 24 || (bold && size >= 18.66) });
  }
  return out;
})()`;

const browser = await chromium.launch();
for (const key of CASES) {
  for (const w of WIDTHS) {
    for (const theme of ['dark', 'light']) {
      if (theme === 'light' && ![1440, 390].includes(w)) continue;
      const page = await browser.newPage({ viewport: { width: w, height: 1000 } });
      await page.goto(`${base}/dev/sonar-dashboards?case=${key}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.srb .sag', { timeout: 60000 });
      /* A light-mode account: the app is light, the Sonar run forces dark. */
      /* Dark: the app is dark too (the light-mode class removed). */
      await page.evaluate((light) => {
        for (const el of [document.documentElement, document.body])
          el.classList.toggle('light-mode', light);
      }, theme === 'light');
      /* Open the first tools dropdown and hover the first chart, so the dropdown and a
         tooltip are on screen when contrast is measured. */
      const head = page.locator('.stl-head').nth(1);
      if (await head.count()) await head.click().catch(() => {});
      const plot = page.locator('.src-body, .sar-tech-grid').first();
      if (await plot.count()) {
        await plot.scrollIntoViewIfNeeded().catch(() => {});
        const bb = await plot.boundingBox();
        if (bb) await page.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.3);
      }
      await page.waitForTimeout(300);
      for (const c of await page.evaluate(CONTRAST))
        if (c.ratio < (c.large ? 3 : 4.5))
          fail(`${key}@${w} ${theme}: ${c.sel} contrast ${c.ratio} (< 4.5)`);
      const r = await page.evaluate(() => {
        const text = document.body.innerText;
        const cards = [...document.querySelectorAll('.srb .sag-cell')].map((c) => ({
          id: c.getAttribute('data-card-id') || c.id || '',
          text: c.innerText.slice(0, 80),
        }));
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const kpis = [...document.querySelectorAll('.srb-kpi-row .ds-smetric')].map(
          (k) => getComputedStyle(k).textAlign,
        );
        const screen = document.querySelector('[data-visual="screen-dashboard"]');
        const ctx = document.querySelector('.srb-cell--additional-context details');
        const panelEmpty = text.includes('No source was cited');
        return {
          text,
          cards,
          overflow,
          kpis,
          screen: Boolean(screen),
          screens: document.querySelectorAll('[data-visual="screen-dashboard"]').length,
          contextOpen: ctx ? ctx.open : null,
          panelEmpty,
        };
      });
      await page.screenshot({ path: `${out}/${key}-${w}-${theme}.png`, fullPage: true });
      const tag = `${key}@${w} ${theme}`;
      if (r.overflow > 1) fail(`${tag}: horizontal overflow ${r.overflow}px`);
      if (r.kpis.some((a) => a !== 'left' && a !== 'start'))
        fail(`${tag}: KPI tiles not left-aligned`);
      if (r.panelEmpty) fail(`${tag}: evidence panel says no source was cited`);
      if (key === 'live-semis-screen') {
        if (r.screens !== 1) fail(`${tag}: ${r.screens} screen dashboards (expected 1)`);
        for (const bad of [
          'Federal contract obligations',
          'Disclosed revenue from China',
          'Share price performance',
          'Top 3 snapshot',
          '280 listed semiconductor',
          'single quarter',
        ])
          if (r.text.includes(bad)) fail(`${tag}: shows "${bad}"`);
        for (const good of ['Pending data review', 'Verified matches', 'Additional context'])
          if (!r.text.includes(good)) fail(`${tag}: missing "${good}"`);
        if (r.contextOpen !== false) fail(`${tag}: Additional context is not collapsed`);
      }
      await page.close();
    }
  }
}
await browser.close();
console.log(failures.length ? `${failures.length} failures` : 'all browser checks passed');
process.exit(failures.length ? 1 : 0);
