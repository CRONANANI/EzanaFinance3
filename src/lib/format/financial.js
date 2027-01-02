/**
 * Financial figures as text: the one place their precision is set (January 2, 2027).
 * docs/EZANA_DESIGN_SYSTEM.md, section 9.
 *
 *   money          $240,050.12      a balance, a price, a cost
 *   moneyCompact   $240.05K         a large figure in little room. Give the full one as the title (fullMoney)
 *   signedMoney    +$76,445.00      a gain or a loss
 *   percent        21.63%           a weight, a yield, a rate, a hit rate
 *   signedPercent  +46.13%          a return
 *   points         +36.65 pp        the gap between two percentages. Never a percent
 *   basisPoints    +25 bps          a change in a rate or a yield, given in percent
 *   multiple       24.6x            price to earnings and the like. A loss has none
 *   ratio          1.24             Sharpe, beta, current ratio
 *   count          1,204            companies, trades, members
 *
 * These only write a figure down. None of them changes a unit: a fraction is multiplied by 100 by the caller, who
 * knows it is one. What is missing reads N/A and never zero. Zero has no sign. Pure, and the same on every device.
 */
export const NA = 'N/A';
const LOCALE = 'en-US';

/** A finite number, or null. An empty string is missing and not zero. */
export function finite(v) {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
const fixed = (abs, digits) =>
  abs.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
/* The sign of what is printed, so -0.001 at two places reads 0.00 and not -0.00. */
const signOf = (n, digits, plus) => {
  const shown = Number(n.toFixed(digits));
  return shown < 0 ? '-' : shown > 0 && plus ? '+' : '';
};
const write = (v, digits, { plus = false, before = '', after = '' } = {}) => {
  const n = finite(v);
  return n == null
    ? NA
    : `${signOf(n, digits, plus)}${before}${fixed(Math.abs(n), digits)}${after}`;
};

export const money = (v, digits = 2) => write(v, digits, { before: '$' });
export const signedMoney = (v, digits = 2) => write(v, digits, { before: '$', plus: true });
export const percent = (v, digits = 2) => write(v, digits, { after: '%' });
export const signedPercent = (v, digits = 2) => write(v, digits, { after: '%', plus: true });
export const points = (v, digits = 2) => write(v, digits, { after: ' pp', plus: true });
/** From a change in percent: 0.25 is 25 basis points. */
export const basisPoints = (v) => {
  const n = finite(v);
  return n == null ? NA : write(n * 100, 0, { after: ' bps', plus: true });
};
export const ratio = (v, digits = 2) => write(v, digits);
export const count = (v) => write(v, 0);
/** A multiple of a loss means nothing, so it is said in words and not shown as a negative number. */
export const multiple = (v, digits = 1) => {
  const n = finite(v);
  if (n == null) return NA;
  return n > 0 ? `${fixed(n, digits)}x` : 'Not meaningful';
};

const SCALE = [
  [1e12, 'T'],
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'K'],
];
export function moneyCompact(v, digits = 2) {
  const n = finite(v);
  if (n == null) return NA;
  const abs = Math.abs(n);
  const [by, unit] = SCALE.find(([s]) => abs >= s) || [1, ''];
  return `${n < 0 ? '-' : ''}$${(abs / by).toFixed(digits)}${unit}`;
}
/** The exact amount, for the title of a compact one. Nothing when the compact one already is exact. */
export const fullMoney = (v) => {
  const n = finite(v);
  return n == null || Math.abs(n) < 1e3 ? undefined : money(n);
};

/** 'pos' | 'neg' | null, from the figure as printed: a return that reads 0.00% has no colour. */
export function toneOfFigure(v, digits = 2) {
  const n = finite(v);
  if (n == null) return null;
  const s = signOf(n, digits, true);
  return s === '+' ? 'pos' : s === '-' ? 'neg' : null;
}
