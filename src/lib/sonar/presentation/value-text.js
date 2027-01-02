/**
 * A figure with its unit, as a reader says it (Jan 2 2027): "$95.30 per barrel", "80th percentile", "#2",
 * "+1.20 pp", "13.96 million barrels per day". A bare 95.3 says nothing, and a price, a change, a place in a range
 * and an amount of oil must never look alike. The number and its unit come apart, so a strip of figures can set the
 * unit smaller beside the number. Units it does not know return null and keep the caller's own format. Pure.
 */
const n = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const grouped = (v, d, pad = d) =>
  v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: pad });
const signed = (v, t) => (v > 0 ? `+${t}` : t);
const ordinal = (v) => {
  const r = Math.round(v);
  const tail =
    r % 100 >= 11 && r % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[r % 10] || 'th';
  return `${r}${tail}`;
};
const MONEY = /^(?:us\$|usd|\$|us dollars?|dollars?)(?:\s+((?:per|an?)\s+.+))?$/i;
const THOUSAND = /^thousand\s+(.+)$/i;

/**
 * @param {number} value
 * @param {string} unit  as the source states it
 * @returns {{ text: string, per: string|null }|null}
 */
export function valueParts(value, unit) {
  const v = n(value);
  const u = String(unit || '').trim();
  if (v == null || !u) return null;
  const money = MONEY.exec(u);
  if (money?.[1]) {
    const d = Math.abs(v) >= 1000 ? 0 : 2;
    return { text: `${v < 0 ? '-' : ''}$${grouped(Math.abs(v), d)}`, per: money[1].toLowerCase() };
  }
  if (/^percentile$/i.test(u)) return { text: ordinal(v), per: 'percentile' };
  if (/^rank$/i.test(u)) return { text: `#${Math.round(v)}`, per: null };
  if (/^(?:percentage points?|pp)$/i.test(u)) return { text: signed(v, grouped(v, 2)), per: 'pp' };
  const k = THOUSAND.exec(u);
  if (k)
    return Math.abs(v) >= 1000
      ? { text: grouped(v / 1000, 2), per: `million ${k[1]}` }
      : { text: grouped(v, 0), per: u.toLowerCase() };
  /* A measure in words of its own: barrels, tonnes, index points. */
  if (
    /^(?:million|billion)?\s*(?:barrels?|tonnes?|metric tons?|ounces?|bushels?|gigawatts?|megawatts?|people|index points?)\b/i.test(
      u,
    )
  )
    // prettier-ignore
    return { text: grouped(v, Math.abs(v) < 100 ? 2 : 0, 0), per: u };
  return null;
}
export const valueText = (value, unit) => {
  const p = valueParts(value, unit);
  return p ? [p.text, p.per].filter(Boolean).join(' ') : null;
};

/** What a price is: an average of a month, a close of a day, a futures price. Said on every chart and tooltip. */
export function basisOf({
  title = '',
  source = '',
  method = '',
  frequency = null,
  points = [],
} = {}) {
  const words = `${title} ${source} ${method}`;
  const x = String(points[0]?.x || '');
  const monthly = frequency === 'M' || /^\d{4}-\d{2}$/.test(x);
  if (monthly) return /pink sheet|average/i.test(words) ? 'Monthly average' : 'Monthly figure';
  if (/^\d{4}$/.test(x)) return 'Yearly figure';
  if (/^\d{4}-?Q[1-4]$/i.test(x)) return 'Quarterly figure';
  if (/futures?|front[- ]month|nearest contract/i.test(words)) return 'Futures, daily close';
  if (/\bspot\b/i.test(words)) return 'Spot price, daily';
  return /^\d{4}-\d{2}-\d{2}/.test(x) ? 'Daily close' : null;
}
