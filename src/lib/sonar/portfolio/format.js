/** Number and list wording shared by the portfolio answer, its facts and its narrative. */
export const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
/* Rounded from the decimal value, so 0.285 never prints as 28%, and never a negative zero. */
export const fix = (x, d) =>
  (Math.round(Math.abs(x) * 10 ** d + 1e-7) / 10 ** d)
    .toFixed(d)
    .replace(/^/, () => (x < 0 && Math.round(Math.abs(x) * 10 ** d + 1e-7) !== 0 ? '-' : ''));
export const pct = (x, d = 1) => (isNum(x) ? `${fix(x * 100, d)}%` : 'N/A');
export const sgn = (x, d = 1) =>
  isNum(x) ? `${Math.round(x * 100 * 10 ** d) > 0 ? '+' : ''}${fix(x * 100, d)}%` : 'N/A';
export const num = (x, d = 2) => (isNum(x) ? fix(x, d) : 'N/A');
export const points = (x) => (isNum(x) ? `${fix(Math.abs(x * 100), 1)} percentage points` : 'N/A');
export const usd = (x) =>
  isNum(x)
    ? new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
      }).format(x)
    : 'N/A';
export const day = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'an unknown date';
export const list = (xs) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
export const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const PERIOD_WORDS = {
  '1M': 'one month',
  '3M': 'three months',
  '6M': 'six months',
  YTD: 'this year',
  '1Y': 'one year',
  ALL: 'the full history',
};
