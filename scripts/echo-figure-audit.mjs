/**
 * Looks at every figure of every Echo article in a real browser and reports what a reader would
 * see as broken: words that touch, spill out of their column, are cut, sit on a line or crowd a
 * box, loose line spacing, and drawings with an empty band.
 *
 *   npm run build && npm start            (with the Supabase settings of a development project)
 *   npm run echo:figure-audit -- --width 1890 --out /tmp/figures
 *
 * Look at the pictures as well: a clean list says that nothing collides, not that it looks good.
 * Options: --base http://localhost:3000  --width 1440  --slug one,two  --out folder  --browser path
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { devFixtureRows } from '../src/lib/echo/curated-seed.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const base = arg('base', 'http://localhost:3000');
const width = Number(arg('width', 1440));
const out = arg('out', '');
const slugs = arg('slug', '')
  ? arg('slug', '').split(',')
  : devFixtureRows().map((a) => a.article_slug);

/* Runs in the page. */
function inspect() {
  return [...document.querySelectorAll('.echo-article-body > *')]
    .filter((e) =>
      e.matches(
        '.echo-fig,.echo-chart,.echo-chart-cta-wrapper,.echo-africa-map,.tnp,.thiel-pie,figure,[class*=network]',
      ),
    )
    .map((f, k) => {
      f.setAttribute('data-k', k);
      const iss = [];
      const T = [];
      const push = (r, t, el) => {
        if (r.width > 1 && r.height > 1)
          T.push({ t: t.slice(0, 28), x: r.left, y: r.top, r: r.right, b: r.bottom, el });
      };
      const wk = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
      let q;
      while ((q = wk.nextNode())) {
        if (!q.textContent.trim()) continue;
        const e = q.parentElement;
        const cs = getComputedStyle(e);
        if (
          e.closest('.sr-only,[aria-hidden=true] .x') ||
          cs.visibility === 'hidden' ||
          cs.display === 'none' ||
          +cs.opacity === 0
        )
          continue;
        if (/rotate/.test(e.getAttribute('transform') || '')) continue;
        const g = document.createRange();
        g.selectNodeContents(q);
        for (const r of g.getClientRects()) push(r, q.textContent.trim(), e);
      }
      for (let i = 0; i < T.length; i++)
        for (let j = i + 1; j < T.length; j++) {
          const a = T[i],
            d = T[j];
          if (a.el === d.el) continue;
          const ox = Math.min(a.r, d.r) - Math.max(a.x, d.x),
            oy = Math.min(a.b, d.b) - Math.max(a.y, d.y);
          if (ox > 2 && oy > Math.min(a.b - a.y, d.b - d.y) * 0.35)
            iss.push(`overlap "${a.t}" x "${d.t}"`);
        }
      // text wider than its own column, or touching the edge of a box
      for (const e of f.querySelectorAll('*')) {
        if (
          e.closest('svg,.sr-only') ||
          ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())
        )
          continue;
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const g = document.createRange();
        g.selectNodeContents(e);
        const rr = [...g.getClientRects()].filter((r) => r.width > 1);
        if (!rr.length) continue;
        const R = Math.max(...rr.map((r) => r.right)),
          Lx = Math.min(...rr.map((r) => r.left)),
          Tp = Math.min(...rr.map((r) => r.top)),
          Bt = Math.max(...rr.map((r) => r.bottom));
        {
          const tops = [...new Set(rr.map((r) => Math.round(r.top)))].sort((a, b) => a - b);
          if (tops.length > 1) {
            const pitch = (tops.at(-1) - tops[0]) / (tops.length - 1),
              fz = parseFloat(cs.fontSize);
            if (pitch / fz > 1.72 && tops.length < 6)
              iss.push(
                `loose lines ${(pitch / fz).toFixed(2)} "${e.textContent.trim().slice(0, 20)}"`,
              );
          }
        }
        let box = e;
        while (box !== f && getComputedStyle(box).display.startsWith('inline'))
          box = box.parentElement;
        const B = box.getBoundingClientRect();
        if (R > B.right + 1.5 && getComputedStyle(box).overflowX === 'visible')
          iss.push(`spills ${Math.round(R - B.right)}px "${e.textContent.trim().slice(0, 24)}"`);
        if (cs.overflow === 'hidden' && e.scrollWidth > e.clientWidth + 1 && !e.title)
          iss.push(`cut "${e.textContent.trim().slice(0, 24)}"`);
        let q = e;
        while (q && q !== f) {
          const c = getComputedStyle(q);
          const framed = ['Left', 'Right'].every(
            (k) =>
              parseFloat(c['border' + k + 'Width']) > 0 &&
              c['border' + k + 'Style'] !== 'none' &&
              !/, 0\)$/.test(c['border' + k + 'Color']),
          );
          if (framed && q.offsetWidth > 40) {
            const b = q.getBoundingClientRect();
            const m = Math.min(b.right - R, Lx - b.left, Tp - b.top + 2, b.bottom - Bt + 2);
            if (m < 4)
              iss.push(`tight box ${m.toFixed(0)}px "${e.textContent.trim().slice(0, 20)}"`);
            break;
          }
          q = q.parentElement;
        }
      }
      // words printed across a drawn line, or a big empty band at the top or bottom of a drawing
      for (const svg of f.querySelectorAll('svg.echo-fig-svg,svg.echo-multiaxis-svg')) {
        const m = svg.getScreenCTM();
        if (!m) continue;
        const V = svg.getBoundingClientRect();
        const T = [...svg.querySelectorAll('text')]
          .map((t) => ({ t, r: t.getBoundingClientRect() }))
          .filter((o) => o.r.width > 1);
        for (const pa of svg.querySelectorAll('path')) {
          if (getComputedStyle(pa).fill !== 'none') continue;
          const L = pa.getTotalLength();
          if (L < 60) continue;
          const hit = new Set();
          for (let k = 0; k <= L; k += 4) {
            const q = pa.getPointAtLength(k).matrixTransform(m);
            for (const o of T)
              if (
                q.x > o.r.left + 2 &&
                q.x < o.r.right - 2 &&
                q.y > o.r.top + 4 &&
                q.y < o.r.bottom - 4
              )
                hit.add(o.t.textContent.slice(0, 26));
          }
          for (const h of hit) iss.push(`line through "${h}"`);
        }
        const kids = [...svg.querySelectorAll('text,rect,path,circle')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width + r.height > 3;
          })
          .map((e) => e.getBoundingClientRect());
        const tp = Math.min(...kids.map((r) => r.top)) - V.top,
          bt = V.bottom - Math.max(...kids.map((r) => r.bottom)),
          rt = V.right - Math.max(...kids.map((r) => r.right));
        if (tp > 36) iss.push(`empty top ${tp | 0}px`);
        if (bt > 36) iss.push(`empty bottom ${bt | 0}px`);
        if (rt > 90) iss.push(`empty right ${rt | 0}px`);
      }
      // two framed or filled boxes that touch
      for (const btn of f.querySelectorAll('button')) {
        if (btn.scrollWidth > btn.clientWidth + 1 || btn.scrollHeight > btn.clientHeight + 2)
          iss.push(`button overflow "${btn.innerText.slice(0, 24)}"`);
      }
      for (const s of f.querySelectorAll('svg')) {
        const R = s.getBoundingClientRect();
        if (R.width < 60) continue;
        for (const t of s.querySelectorAll('text')) {
          if (/rotate/.test(t.getAttribute('transform') || '')) continue;
          const r = t.getBoundingClientRect();
          if (
            r.width &&
            (r.left < R.left - 2 ||
              r.right > R.right + 2 ||
              r.top < R.top - 2 ||
              r.bottom > R.bottom + 2) &&
            getComputedStyle(s).overflow !== 'visible'
          )
            iss.push(`clipped "${t.textContent.slice(0, 28)}"`);
        }
        const small = [...s.querySelectorAll('text')]
          .map((t) => {
            const m = s.viewBox?.baseVal?.width ? R.width / s.viewBox.baseVal.width : 1;
            return parseFloat(getComputedStyle(t).fontSize) * m;
          })
          .filter((x) => x < 9);
        if (small.length)
          iss.push(`small text x${small.length} (${Math.min(...small).toFixed(1)}px)`);
      }
      const sc = f.querySelector('.echo-fig-scroll');
      if (sc && sc.scrollWidth > sc.clientWidth + 1)
        iss.push(`scrolls sideways ${sc.scrollWidth}/${sc.clientWidth}`);
      return {
        k,
        label:
          (f.querySelector('.echo-fig-label,.echo-chart-title,.echo-africa-map-title,h3,h4') || {})
            .textContent || f.className,
        h: Math.round(f.getBoundingClientRect().height),
        cls: (f.querySelector('.echo-fig-scroll > *') || f).getAttribute('class') || '',
        iss: [...new Set(iss)],
      };
    });
}

if (out) fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: arg('browser', undefined) });
const context = await browser.newContext({
  viewport: { width, height: 1000 },
  reducedMotion: 'reduce',
});
let total = 0;
let bad = 0;
for (const slug of slugs) {
  const page = await context.newPage();
  await page.goto(`${base}/ezana-echo/${slug}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 700) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
    document.querySelectorAll('.echo-fig').forEach((f) => f.classList.add('is-revealed'));
  });
  await page.waitForTimeout(500);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (wide > 0) console.log(`${slug} | the page scrolls sideways by ${wide}px`);
  for (const r of await page.evaluate(inspect)) {
    total += 1;
    if (r.iss.length) {
      bad += 1;
      console.log(`${slug} | ${r.label.slice(0, 60)} | ${r.iss.join('; ')}`);
    }
    if (out) {
      const file = path.join(out, `${slug}-${String(r.k).padStart(2, '0')}.png`);
      await page.locator(`[data-k="${r.k}"]`).screenshot({ path: file });
    }
  }
  await page.close();
}
await browser.close();
console.log(`${total} figures at ${width}px, ${bad} to look at`);
