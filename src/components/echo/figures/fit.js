import { useEffect, useState } from 'react';

/**
 * Text fitting for the Echo SVG figures. SVG text neither wraps nor clips,
 * so every label that can be long or can land near an edge goes through
 * here. Widths are estimates (there is no DOM at render time): JetBrains
 * Mono runs ~0.6em per glyph, the serif/sans faces ~0.52em. The audit script
 * (scripts/check-echo-figures.mjs) measures the real boxes in Chromium, so an
 * estimate that is off shows up there, not on the page.
 */

export const MONO_EM = 0.6;
export const PROSE_EM = 0.52;

/** Estimated rendered width of `text` at `fontSize`, in viewBox units. */
export function textWidth(text, fontSize, { mono = true, letterSpacing = 0 } = {}) {
  const s = String(text ?? '');
  return (
    s.length * fontSize * (mono ? MONO_EM : PROSE_EM) + Math.max(0, s.length - 1) * letterSpacing
  );
}

/**
 * Keep a label inside [min, max]. Returns the x and textAnchor to use: the
 * preferred anchor when it fits, otherwise start at the left edge or end at
 * the right edge. `pad` is the gap kept from the edge.
 */
export function clampLabel(x, width, min, max, prefer = 'middle', pad = 4) {
  const half = width / 2;
  if (prefer === 'middle') {
    if (x - half < min + pad) return { x: min + pad, anchor: 'start' };
    if (x + half > max - pad) return { x: max - pad, anchor: 'end' };
    return { x, anchor: 'middle' };
  }
  if (prefer === 'start') {
    if (x + width > max - pad) return { x: max - pad, anchor: 'end' };
    return { x, anchor: 'start' };
  }
  if (x - width < min + pad) return { x: min + pad, anchor: 'start' };
  return { x, anchor: 'end' };
}

/** The x-range a label occupies given its anchor. */
export function labelSpan(x, width, anchor) {
  if (anchor === 'start') return [x, x + width];
  if (anchor === 'end') return [x - width, x];
  return [x - width / 2, x + width / 2];
}

/** Cut `text` to fit `maxWidth`, with an ellipsis. Never shorter than 4 chars + …. */
export function truncate(text, maxWidth, fontSize, opts) {
  const s = String(text ?? '');
  if (textWidth(s, fontSize, opts) <= maxWidth) return s;
  const per = textWidth('M', fontSize, opts);
  const n = Math.max(4, Math.floor(maxWidth / per) - 1);
  return `${s.slice(0, n).trimEnd()}…`;
}

/**
 * Pack labels into rows so none overlap horizontally. Items carry an
 * x-span [x0, x1]; each takes the first row whose last span ends before its
 * start (minus `gap`). Returns the row index per item, in input order.
 * Rows are capped at `maxRows`; beyond that items cycle, which is still
 * better than every item on one row.
 */
export function packRows(spans, { gap = 10, maxRows = 4 } = {}) {
  const order = spans.map((s, i) => [s, i]).sort((a, b) => a[0][0] - b[0][0]);
  const rowEnds = [];
  const rows = new Array(spans.length).fill(0);
  for (const [[x0, x1], i] of order) {
    let r = rowEnds.findIndex((end) => end + gap <= x0);
    if (r === -1) {
      if (rowEnds.length < maxRows) {
        r = rowEnds.length;
        rowEnds.push(x1);
      } else {
        r = rowEnds.indexOf(Math.min(...rowEnds));
        rowEnds[r] = x1;
      }
    } else rowEnds[r] = x1;
    rows[i] = r;
  }
  return rows;
}

/**
 * Which of n evenly spaced category labels to keep so neighbours do not
 * touch: every k-th, with k the smallest step that fits the widest label.
 */
export function thinStep(labels, bandWidth, fontSize, opts) {
  const widest = Math.max(0, ...labels.map((l) => textWidth(l, fontSize, opts)));
  return Math.max(1, Math.ceil((widest + 12) / Math.max(1, bandWidth)));
}

/**
 * Push a column of labels apart vertically so none overlaps, keeping their
 * order. `ys` are desired centres; returns adjusted centres within [min,max].
 */
export function spreadVertical(ys, minGap, min = -Infinity, max = Infinity) {
  const idx = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const out = new Array(ys.length);
  let last = -Infinity;
  for (const [y, i] of idx) {
    const v = Math.max(y, last + minGap, min);
    out[i] = v;
    last = v;
  }
  /* If the stack ran past max, shift everything up by the overflow. */
  const over = Math.max(...out) - max;
  if (over > 0) for (let i = 0; i < out.length; i++) out[i] -= over;
  return out;
}

/* ── Numbers on phones (Nov 18 2026) ─────────────────────────────────────
   On a phone a figure is read at a glance, so every number drawn inside a
   figure is a whole number; on larger screens it keeps up to two decimals
   with floating-point noise removed (112.20000000000002 reads 112.2). The
   flag starts false so the server render and first paint agree; phones
   switch after mount. */
export const FIG_PHONE_QUERY = '(max-width: 720px)';

export function useFigPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia(FIG_PHONE_QUERY);
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return phone;
}

/** A figure number: whole on phones, at most two clean decimals elsewhere. */
export function figNum(v, phone = false) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v ?? '');
  if (phone) return String(Math.round(n));
  const r = Math.round(n * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
}

/**
 * Axis tick labels: whole numbers on phones unless rounding would make two
 * ticks read the same (a 0.5 step), in which case they keep one decimal.
 * Returns a function from tick value to its label.
 */
export function figTickLabeller(values, phone = false) {
  if (!phone) return (v) => figNum(v, false);
  const whole = values.map((v) => Math.round(Number(v)));
  if (new Set(whole).size === values.length) return (v) => String(Math.round(Number(v)));
  return (v) => String(Math.round(Number(v) * 10) / 10);
}

/* How many drawn things a text box would touch: line samples, stems, and other texts. */
function collisionCounter(lines, stems, taken) {
  const PADDING = 5;
  const samples = lines.flatMap(({ points }) =>
    points.flatMap(([x, y], i) => {
      if (!i) return [[x, y]];
      const [px, py] = points[i - 1];
      const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 4));
      return Array.from({ length: n }, (_, k) => [
        px + ((x - px) * (k + 1)) / n,
        py + ((y - py) * (k + 1)) / n,
      ]);
    }),
  );
  return (b) => {
    const [x0, x1, y0, y1] = [b.x0 - PADDING, b.x1 + PADDING, b.y0 - PADDING, b.y1 + PADDING];
    let n = 0;
    for (const [x, y] of samples) if (x > x0 && x < x1 && y > y0 && y < y1) n += 1;
    for (const [x, y] of stems) if (x > x0 && x < x1 && y > y0) n += 1;
    for (const t of taken) if (x0 < t.x1 && x1 > t.x0 && y0 < t.y1 && y1 > t.y0) n += 50;
    return n;
  };
}
const textBox = (x0, y, w, size) => ({
  x0,
  x1: x0 + w,
  y0: y - size * 0.8,
  y1: y + size * 0.25,
  y,
});
function firstFree(spots, frame, hits) {
  const inside = spots.filter(
    (b) => b.x1 <= frame.right && b.x0 >= frame.left && b.y0 >= frame.top && b.y1 <= frame.bottom,
  );
  let best = null;
  for (const b of inside.length ? inside : spots) {
    const n = hits(b);
    if (!best || n < best.n) best = { b, n };
    if (!n) break;
  }
  return best;
}

/**
 * Where to print each line's name: beside its last point when there is room, otherwise the
 * nearest free spot above or below, walking back along the line. "Free" means that the name
 * touches no line, no marker, no annotation stem and no name placed before it.
 *   lines: [{ label, points: [[x, y], …] }]
 */
export function placeLineLabels(lines, { size, stems = [], taken = [], ...frame }) {
  const used = [...taken];
  const hits = collisionCounter(lines, stems, used);
  return lines.map(({ label, points }) => {
    const w = textWidth(label, size);
    const [ex, ey] = points.at(-1);
    const spots = [textBox(ex + 10, ey + 5, w, size)];
    /* Then along its own line, from the end back: each point and each halfway point, with the
       name ending there or starting there, above or below. */
    const along = points.flatMap((p, i) =>
      i ? [[(p[0] + points[i - 1][0]) / 2, (p[1] + points[i - 1][1]) / 2], p] : [p],
    );
    for (const [px, py] of along.reverse()) {
      for (let gap = 14; gap <= 50; gap += 9) {
        for (const x0 of [px - w, px + 6]) {
          const at = Math.max(frame.left, Math.min(x0, frame.right - w));
          spots.push(textBox(at, py - gap, w, size), textBox(at, py + gap + size * 0.6, w, size));
        }
      }
    }
    const best = firstFree(spots, frame, hits);
    used.push(best.b);
    return { x: best.b.x0, y: best.b.y, clear: best.n === 0 };
  });
}

/** A note above (or, failing that, below) its own point, clear of every line and other note. */
export function placePointLabels(notes, lines, { size, ...frame }) {
  const used = [];
  const hits = collisionCounter(lines, [], used);
  return notes.map(({ label, x, y }) => {
    const w = textWidth(label, size);
    const x0 = Math.max(frame.left, Math.min(x - w / 2, frame.right - w));
    const spots = [];
    for (let gap = 30; gap <= 200; gap += 10) spots.push(textBox(x0, y - gap, w, size));
    for (let gap = 34; gap <= 120; gap += 10) spots.push(textBox(x0, y + gap, w, size));
    const best = firstFree(spots, frame, hits);
    used.push(best.b);
    return { ...best.b, clear: best.n === 0 };
  });
}

/** Words set in lines no wider than `max`; a single longer word keeps its own line. */
export function wrapWords(text, max, size, opts) {
  const out = [];
  for (const word of String(text ?? '').split(/\s+/)) {
    const next = out.length ? `${out.at(-1)} ${word}` : word;
    if (out.length && textWidth(next, size, opts) <= max) out[out.length - 1] = next;
    else out.push(word);
  }
  return out;
}
