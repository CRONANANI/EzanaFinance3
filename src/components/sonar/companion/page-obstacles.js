/**
 * What is on the page around the Sonar icon (Dec 27 2026): the rects a suggested question
 * must never cover. Reads the live layout, so it holds for every page without any page
 * describing itself.
 *
 * Counted: component cards (by class, or a section, article, aside, figure or form that holds
 * no smaller one), anything painted, bordered or shadowed, every line of text, and every
 * image, chart and control, including fixed bars. Not counted: the page ground, meaning
 * wrappers with nothing of their own to show and backdrops as large as the screen.
 */
import { overlaps } from '@/lib/sonar/companion/question-placement';

const CARD_CLASS = /(^|[-_])(card|panel|tile|widget|kpi)s?($|[-_])/i;
const CARD_TAG = 'section, article, aside, figure, form, table, [role="region"], [role="group"]';
/* A screen-sized "panel" that holds cards is the page, not a card. */
const HOLDS_CARDS = `${CARD_TAG}, [class*="card"], [class*="Card"]`;
const MEDIA =
  /^(img|svg|canvas|video|iframe|picture|input|textarea|select|button|hr|object|embed)$/;
const SKIP = /^(script|style|link|meta|noscript|template|br|source|track)$/;

const alpha = (color) => {
  if (!color || color === 'transparent') return 0;
  const m = /^rgba?\(([^)]+)\)$/.exec(color);
  if (!m) return 1;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length > 3 ? Number(parts[3]) : 1;
};

/* A fill in the colour already behind it shows nothing: the page shell is painted that way. */
function painted(cs, behind) {
  if (alpha(cs.backgroundColor) > 0.02 && cs.backgroundColor !== behind) return true;
  if (cs.backgroundImage !== 'none' || cs.boxShadow !== 'none') return true;
  return ['Top', 'Right', 'Bottom', 'Left'].some(
    (s) =>
      parseFloat(cs[`border${s}Width`]) > 0 &&
      cs[`border${s}Style`] !== 'none' &&
      alpha(cs[`border${s}Color`]) > 0.02,
  );
}

const cut = (r, by) => ({
  left: Math.max(r.left, by.left),
  top: Math.max(r.top, by.top),
  right: Math.min(r.right, by.right),
  bottom: Math.min(r.bottom, by.bottom),
});

/**
 * @param {{ left, top, right, bottom }} area  only this part of the screen is read
 * @param {Element[]} own                      Sonar's own elements, left out
 * @param {Element[]} ground                   shell bars the question may sit in: their own box is
 *                                             ground, everything in them still counts
 * @returns {Array<{ left, top, right, bottom }>}
 */
export function pageObstacles(area, own = [], ground = []) {
  const mine = new Set(own.filter(Boolean));
  const shell = new Set(ground.filter(Boolean));
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out = [];
  const range = document.createRange();
  const add = (r, clip) => {
    const c = cut(r, clip);
    if (c.right - c.left > 0.5 && c.bottom - c.top > 0.5 && overlaps(c, area)) out.push(c);
  };

  const visit = (el, clip, behind) => {
    const tag = el.localName;
    if (mine.has(el) || SKIP.test(tag)) return;
    const r = el.getBoundingClientRect();
    const near = overlaps(r, area);
    if (!near && !el.childElementCount) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || Number(cs.opacity) === 0) return;
    /* A box that clips its children and is not here has nothing here. */
    const clips = cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
    if (clips && !near && cs.display !== 'contents' && el !== document.body) return;
    const inner = clips && el !== document.body ? cut(clip, r) : clip;

    if (near && cs.visibility !== 'hidden') {
      const flows = cs.position === 'static' || cs.position === 'relative';
      const isGround =
        shell.has(el) ||
        (r.width >= vw * 0.9 && r.height >= vh * 0.8) ||
        /* A band across a wide screen (a page footer) is ground too; what is in it still counts. */
        (vw > 768 && flows && r.width >= vw * 0.98 && !MEDIA.test(tag));
      const cls = typeof el.className === 'string' ? el.className : '';
      if (MEDIA.test(tag)) {
        if (!isGround) add(r, clip);
        return;
      }
      if (
        (!isGround && painted(cs, behind)) ||
        (cls.split(/\s+/).some((c) => CARD_CLASS.test(c)) &&
          !(isGround && el.querySelector(HOLDS_CARDS))) ||
        (!isGround && el.matches(CARD_TAG) && !el.querySelector(CARD_TAG))
      ) {
        add(r, clip);
        /* The whole box is taken; only something hanging out of it could add more. */
        if (clips) return;
      }
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
        range.selectNodeContents(n);
        for (const line of range.getClientRects()) add(line, inner);
      }
    }
    const over = alpha(cs.backgroundColor) >= 1 ? cs.backgroundColor : behind;
    for (const child of el.children) visit(child, inner, over);
  };
  visit(
    document.body,
    { left: 0, top: 0, right: vw, bottom: vh },
    getComputedStyle(document.documentElement).backgroundColor,
  );
  return out;
}

const shown = (el) =>
  el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

/** A dialog is open, or the reader is typing somewhere on the page. */
export function readerIsBusy(own = []) {
  const active = document.activeElement;
  if (
    active &&
    active !== document.body &&
    !own.some((o) => o?.contains(active)) &&
    (active.isContentEditable ||
      /^(textarea|select)$/.test(active.localName) ||
      (active.localName === 'input' && !/^(button|checkbox|radio|submit|range)$/.test(active.type)))
  )
    return true;
  return [
    ...document.querySelectorAll('[aria-modal="true"], dialog[open], [role="alertdialog"]'),
  ].some((el) => !own.some((o) => o?.contains(el)) && shown(el));
}

/** The app's top bar on this page, or null: { el, bottom, fixed }. */
export function topBar() {
  for (const el of document.querySelectorAll('.main-nav, .navbar--echo-article, .dscat-chrome')) {
    const r = el.getBoundingClientRect();
    if (r.height < 40 || r.height > 120 || r.top > 1 || r.bottom < 40 || !shown(el)) continue;
    return { el, bottom: r.bottom, fixed: /fixed|sticky/.test(getComputedStyle(el).position) };
  }
  return null;
}
