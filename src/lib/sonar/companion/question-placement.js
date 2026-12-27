/**
 * Sonar questions: where the bubble may sit (Dec 27 2026).
 *
 * The rule is absolute: the question never covers a component card, a figure, text or a
 * control on the page. Given what is on screen around the icon, this picks the first spot
 * that is completely clear, or none. With none the question waits (question-rotation.js);
 * it is never drawn over the page.
 *
 *   above   over the icon, right edges aligned: the preferred spot
 *   beside  next to the icon, on its own line: the foot of a page, or a gap between rows
 *
 * The bubble narrows to fit the page margin (a 1920px screen has 180px beside the canvas)
 * before it gives up. Pure geometry; the page is read in SonarQuestionBubble.jsx.
 */

/** Clear space kept around the bubble, and between it and the icon. */
export const CLEARANCE = 8;
export const GAP = 10;
/** Widths tried, widest first. */
export const WIDTHS = [300, 264, 228, 192, 156];
const EDGE = 8;

export const overlaps = (a, b) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const grow = (r, by) => ({
  left: r.left - by,
  top: r.top - by,
  right: r.right + by,
  bottom: r.bottom + by,
});

/** The part of the screen any spot could use; only this is read from the page. */
export function searchArea(icon, viewport) {
  const w = WIDTHS[0] + GAP + CLEARANCE;
  return {
    left: Math.max(0, icon.left - w),
    right: Math.min(viewport.width, icon.right + w),
    top: Math.max(0, icon.top - 200),
    bottom: Math.min(viewport.height, icon.bottom + 60),
  };
}

/**
 * @param {object} p
 *   icon       the launcher's rect
 *   viewport   { width, height }
 *   top        the lowest edge of the fixed navigation bar
 *   side       'right' | 'left'
 *   heightAt   (width) => the bubble's height at that width
 *   obstacles  rects of everything the bubble must not touch
 * @returns {{ spot: 'above'|'beside', left, top, width, height } | null}
 */
export function placeBubble({ icon, viewport, top = 0, side = 'right', heightAt, obstacles }) {
  const fits = (r) =>
    r.left >= EDGE &&
    r.right <= viewport.width - EDGE &&
    r.top >= top + EDGE &&
    r.bottom <= viewport.height - EDGE &&
    !obstacles.some((o) => overlaps(grow(r, CLEARANCE), o));
  const rect = (left, y, width, height) => ({
    left,
    top: y,
    right: left + width,
    bottom: y + height,
  });
  for (const width of WIDTHS) {
    const height = heightAt(width);
    const above = rect(
      side === 'left' ? icon.left : icon.right - width,
      icon.top - GAP - height,
      width,
      height,
    );
    if (fits(above)) return { spot: 'above', left: above.left, top: above.top, width, height };
    const beside = rect(
      side === 'left' ? icon.right + GAP : icon.left - GAP - width,
      icon.top + (icon.bottom - icon.top - height) / 2,
      width,
      height,
    );
    if (width >= 192 && fits(beside))
      return { spot: 'beside', left: beside.left, top: beside.top, width, height };
  }
  return null;
}
