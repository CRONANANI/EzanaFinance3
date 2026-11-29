'use client';

/**
 * Shared helpers for the Sonar 6.7 dashboard cards (Nov 29 2026): finite-value scales, a
 * shared scrub index driven by pointer and keyboard, and short labels. Pure apart from the
 * hook. The cards never compute a reported figure: a change chip, a rebased line or a share
 * is a stated transformation of the payload's own values.
 */
import { useCallback, useState } from 'react';

export const finite = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** [lo, hi] over finite values, padded; a flat series gets a symmetric band. */
export function extent(values, pad = 0.08) {
  const vs = values.map(finite).filter((v) => v !== null);
  if (!vs.length) return [0, 1];
  let lo = Math.min(...vs);
  let hi = Math.max(...vs);
  if (hi - lo < 1e-12) {
    const d = Math.abs(hi) * 0.05 || 1;
    return [lo - d, hi + d];
  }
  const span = hi - lo;
  lo -= span * pad;
  hi += span * pad;
  return [lo, hi];
}

/** Position of index i of n across 0..100. */
export const xPct = (i, n) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
/** Value v on [lo, hi] as 0 (top) .. 100 (bottom). */
export const yPct = (v, [lo, hi]) => 100 - ((v - lo) / (hi - lo || 1)) * 100;

/** SVG path through finite points; a missing value breaks the line (a gap, never a zero). */
export function linePath(values, ext) {
  const n = values.length;
  let d = '';
  let pen = false;
  values.forEach((raw, i) => {
    const v = finite(raw);
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${xPct(i, n).toFixed(3)} ${yPct(v, ext).toFixed(3)} `;
    pen = true;
  });
  return d.trim();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-10-14" -> "Oct 14, 2026"; any other label as it is. */
export function shortDate(x, { year = true } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x ?? ''));
  if (!m) return String(x ?? '');
  const s = `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}`;
  return year ? `${s}, ${m[1]}` : s;
}

/**
 * A shared index across a series of n points: null shows the latest. Arrow keys move one
 * step (Shift: seven), Home and End jump, Escape returns to the latest.
 */
export function useScrub(n) {
  const [index, setIndex] = useState(null);
  const onKeyDown = useCallback(
    (e) => {
      if (n < 1) return;
      const cur = index ?? n - 1;
      const step = e.shiftKey ? 7 : 1;
      let next;
      if (e.key === 'ArrowLeft') next = Math.max(0, cur - step);
      else if (e.key === 'ArrowRight') next = Math.min(n - 1, cur + step);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = n - 1;
      else if (e.key === 'Escape') next = null;
      else return;
      e.preventDefault();
      setIndex(next);
    },
    [index, n],
  );
  const onPointer = useCallback(
    (e) => {
      if (n < 1) return;
      const r = e.currentTarget.getBoundingClientRect();
      const f = (e.clientX - r.left) / (r.width || 1);
      setIndex(Math.max(0, Math.min(n - 1, Math.round(f * (n - 1)))));
    },
    [n],
  );
  const clear = useCallback(() => setIndex(null), []);
  return { index, setIndex, onKeyDown, onPointer, clear, at: index ?? n - 1 };
}

/** Change from a to b: percentage points for a percent measure, else percent change. */
export function changeOf(a, b, unit) {
  const A = finite(a);
  const B = finite(b);
  if (A === null || B === null) return null;
  const pp = /^(percent|%|pp)$/i.test(String(unit || ''));
  if (pp) return { value: B - A, unit: 'pp' };
  if (A === 0) return null;
  return { value: ((B - A) / Math.abs(A)) * 100, unit: '%' };
}

/** "+1.2%", "−0.4 pp" (true minus); a change that rounds to zero carries no sign. */
export function changeText(c, digits = 1) {
  if (!c) return 'N/A';
  const r = Number(c.value.toFixed(digits));
  const sign = r > 0 ? '+' : r < 0 ? '−' : '';
  return `${sign}${Math.abs(r).toFixed(digits)}${c.unit === 'pp' ? ' pp' : '%'}`;
}

/** Units the shared formatter does not know: crypto amounts, gas, basis points, shares. */
const NATIVE_UNITS = /^(gwei|eth|btc|sol|bps|shares?)$/i;

/**
 * Format an amount: a native unit keeps sensible decimals and its label ("0.214 ETH",
 * "9.4 gwei"); everything else goes through the shared Sonar formatter.
 */
export function fmtAmount(v, unit, formatFigure, { currency = null, compact = false } = {}) {
  const n = finite(v);
  const u = String(unit || '');
  if (n !== null && NATIVE_UNITS.test(u)) {
    const a = Math.abs(n);
    const digits = a < 10 ? 3 : a < 1000 ? 2 : 0;
    const label = /^gwei$/i.test(u) ? 'gwei' : /^shares?$/i.test(u) ? 'shares' : u.toUpperCase();
    return `${n.toLocaleString('en-US', { maximumFractionDigits: digits })} ${label}`;
  }
  return formatFigure(v, unit, { currency, compact });
}
