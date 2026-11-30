/**
 * Compose auto-configuration in a real browser (Nov 30 2026 regression). Opens the landing
 * page Sonar bar, types the question, waits for Compose to auto-configure, then presses
 * Enter and clicks the run arrow, and reports what happened: the row status, any
 * "Fix before running" message, and whether a research request left the page.
 *
 *   npx next dev -p 3123   (in another shell)
 *   PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs node scripts/sonar-compose-browser.mjs [baseUrl] [path]
 *
 * Local only: without a signed-in session the request reaches the guest path or the API's
 * auth check; that is still past the client-side validation this script checks.
 */
const base = process.argv[2] || 'http://localhost:3123';
const path = process.argv[3] || '/datasets';
const pw = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { chromium } = pw.default || pw;

const QUESTIONS = [
  [
    'semis screen',
    'Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?',
    true,
  ],
  ['plain research', 'What is the outlook for US inflation next year?', false],
];

const browser = await chromium.launch();
let failed = 0;
for (const [name, q, expectScreen] of QUESTIONS) {
  for (const how of ['enter', 'click']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const sent = [];
    page.on('request', (r) => {
      if (/\/api\/sonar\/(research|ping|run|answer)/.test(r.url())) sent.push(r.url());
    });
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
    const input = page.locator('.sqb-input').first();
    await input.waitFor({ timeout: 60000 });
    await input.click();
    await input.fill(q);
    if (expectScreen) await page.getByText('Financial Screen').first().waitFor({ timeout: 30000 });
    else await page.waitForTimeout(1500);
    const status = expectScreen
      ? await page.locator('.scr-row', { hasText: 'Financial Screen' }).first().innerText()
      : '';
    if (how === 'enter') await input.press('Enter');
    else await page.locator('button[type="submit"]').first().click();
    await page.waitForTimeout(2500);
    const text = await page.locator('body').innerText();
    const blocked = /Fix before running/.test(text);
    const ready = /READY|Ready/.test(status);
    const ok = !blocked && (!expectScreen || ready);
    if (!ok) failed += 1;
    console.log(
      `${ok ? 'PASS' : 'FAIL'} ${name} (${how}): ready=${ready} blocked=${blocked} requests=${sent.length} url=${page.url()}`,
    );
    if (blocked) console.log(`  ${text.match(/Fix before running[^\n]*/)[0]}`);
    await page.screenshot({ path: `/tmp/compose-${name.replace(/\s/g, '-')}-${how}.png` });
    await page.close();
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
