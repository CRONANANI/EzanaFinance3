/**
 * Sonar questions: where the question may sit (Dec 27 2026).
 *
 * The rule is absolute: the question never covers a component card, a figure, text or a
 * control on the page. Given what is on screen, this picks the first place that is completely
 * clear, in this order, or none:
 *
 *   above   over the icon, right edges aligned
 *   beside  next to the icon, on its own line
 *   near    any clear space close to the icon: a gap under a short column, an empty corner
 *   bar     the app's own top bar and the strip under it, as one compact line. The bar is empty
 *           between the logo and the account button, and it does not scroll with the page.
 *
 * With none the question waits (question-rotation.js) and Sonar's window lists the questions;
 * nothing is ever drawn over the page, and the page is never moved to make room. Away from the
 * icon the question carries the ibex, so it is plain who is asking.
 *
 * Pure geometry; the page is read in components/sonar/companion/page-obstacles.js.
 */

/** Clear space kept around the bubble, and between it and the icon. */
export const CLEARANCE = 8;
export const GAP = 10;
/** Widths tried, widest first. */
export const WIDTHS = [300, 264, 228, 192, 156];
/** The compact line for the top bar: one line where it fits, else two. */
export const BAR_WIDTHS = [400, 360, 320, 280, 240, 204, 176];
const BAR_CLEARANCE = 5;
const EDGE = 8;
/* How far from the icon "near" reaches, and the steps it is searched in. */
const REACH = { x: 460, y: 220 };
const STEP = 12;
/* How far under the top bar the strip reaches. */
export const STRIP = 60;

export const overlaps = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const grow = (r, by) => ({
  left: r.left - by,
  top: r.top - by,
  right: r.right + by,
  bottom: r.bottom + by,
});
const rect = (left, top, width, height) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

/** The part of the screen near the icon that a spot could use; only this is read there. */
export function searchArea(icon, viewport) {
  return {
    left: Math.max(0, icon.left - REACH.x - CLEARANCE),
    right: Math.min(viewport.width, icon.right + REACH.x + CLEARANCE),
    top: Math.max(0, icon.top - REACH.y - CLEARANCE),
    bottom: Math.min(viewport.height, icon.bottom + 60),
  };
}
/** The top bar and the strip under it. */
export const barArea = (barBottom, viewport) => ({
  left: 0,
  right: viewport.width,
  top: 0,
  bottom: Math.min(viewport.height, barBottom + STRIP),
});

/**
 * Around the icon.
 * @param {object} p
 *   icon       the launcher's rect
 *   viewport   { width, height }
 *   top        the lowest edge of the fixed navigation bar
 *   side       'right' | 'left'
 *   heightAt   (width) => the bubble's height at that width
 *   obstacles  rects of everything the bubble must not touch
 * @returns {{ spot: 'above'|'beside'|'near', left, top, width, height } | null}
 */
export function placeBubble({ icon, viewport, top = 0, side = 'right', heightAt, obstacles }) {
  const near = obstacles.map((o) => grow(o, CLEARANCE));
  const fits = (r) =>
    r.left >= EDGE &&
    r.right <= viewport.width - EDGE &&
    r.top >= top + EDGE &&
    r.bottom <= viewport.height - EDGE &&
    !near.some((o) => overlaps(r, o));
  const out = (spot, r, width, height) => ({ spot, left: r.left, top: r.top, width, height });
  for (const width of WIDTHS) {
    const height = heightAt(width);
    const above = rect(
      side === 'left' ? icon.left : icon.right - width,
      icon.top - GAP - height,
      width,
      height,
    );
    if (fits(above)) return out('above', above, width, height);
    const beside = rect(
      side === 'left' ? icon.right + GAP : icon.left - GAP - width,
      icon.top + (icon.bottom - icon.top - height) / 2,
      width,
      height,
    );
    if (width >= 192 && fits(beside)) return out('beside', beside, width, height);
  }
  /* Close by: the clear place with the shortest way to the icon. */
  const cx = (icon.left + icon.right) / 2;
  const cy = (icon.top + icon.bottom) / 2;
  const clearOfIcon = grow(icon, GAP);
  for (const width of WIDTHS.slice(0, 4)) {
    const height = heightAt(width);
    let best = null;
    for (let dy = 0; dy <= REACH.y; dy += STEP)
      for (let dx = 0; dx <= REACH.x; dx += STEP) {
        const r = rect(
          side === 'left' ? icon.left + dx : icon.right - width - dx,
          icon.bottom - height - dy,
          width,
          height,
        );
        const far = Math.hypot((r.left + r.right) / 2 - cx, (r.top + r.bottom) / 2 - cy);
        if ((best && far >= best.far) || overlaps(r, clearOfIcon) || !fits(r)) continue;
        best = { far, r };
      }
    if (best) return out('near', best.r, width, height);
  }
  return null;
}

/**
 * In the top bar, else in the strip under it: on the icon's side first, as one compact line.
 * @param {object} p  barBottom: the bar's lower edge; the rest as placeBubble()
 * @returns {{ spot: 'bar', left, top, width, height, fixed: boolean } | null}  `fixed` when it
 *   sits wholly inside the bar, which stays put while the page scrolls
 */
export function placeInBar({ barBottom, viewport, side = 'right', heightAt, obstacles }) {
  const near = obstacles.map((o) => grow(o, BAR_CLEARANCE));
  const lowest = Math.min(viewport.height, barBottom + STRIP);
  const most = Math.min(BAR_WIDTHS[0], viewport.width - 2 * EDGE);
  let two = null;
  for (const width of [most, ...BAR_WIDTHS.filter((w) => w < most)]) {
    const height = heightAt(width);
    const centre = (barBottom - height) / 2;
    const tops = centre >= 2 ? [centre] : [];
    /* From the bar's own lower edge, which is empty under its icons. */
    for (let y = barBottom - 3; y + height <= lowest; y += 4) tops.push(y);
    for (const y of tops) {
      for (let dx = EDGE; dx + width <= viewport.width - EDGE; dx += STEP) {
        const r = rect(side === 'left' ? dx : viewport.width - dx - width, y, width, height);
        if (near.some((o) => overlaps(r, o))) continue;
        /* No wider than its words need. It stays inside the place just found clear. */
        const snug = Math.min(
          width,
          ...BAR_WIDTHS.filter((w) => w < width && heightAt(w) <= height),
        );
        const spot = {
          spot: 'bar',
          left: side === 'left' ? r.left : r.right - snug,
          top: r.top,
          width: snug,
          height,
          fixed: r.bottom <= barBottom,
        };
        /* One line reads fastest; the widest two-line place is kept in case there is none. */
        if (height <= 38) return spot;
        two = two || spot;
      }
    }
  }
  return two;
}
