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

const browser = await chromium.launch();
for (const key of CASES) {
  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 1000 } });
    await page.goto(`${base}/dev/sonar-dashboards?case=${key}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.srb-grid', { timeout: 60000 });
    const r = await page.evaluate(() => {
      const text = document.body.innerText;
      const cards = [...document.querySelectorAll('.srb-grid > *')].map((c) => ({
        id: c.getAttribute('data-card-id') || c.id || '',
        text: c.innerText.slice(0, 80),
      }));
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const kpis = [...document.querySelectorAll('.srb-kpi')].map(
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
    await page.screenshot({ path: `${out}/${key}-${w}.png`, fullPage: true });
    const tag = `${key}@${w}`;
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
await browser.close();
console.log(failures.length ? `${failures.length} failures` : 'all browser checks passed');
process.exit(failures.length ? 1 : 0);
