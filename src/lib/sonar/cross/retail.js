/**
 * A retailer’s sales beside the sales of all US stores of its kind (Dec 31 2026). Pure.
 *
 * The kind of store follows from the industry code the company has at the SEC, so no company is listed here. A
 * company whose code is not a kind of store Census counts has no comparison, and none is guessed.
 */
import { correlation, correlationInterval } from './stats.js';

export const RETAIL_VERSION = 'retail-category-v1';
const LEAST = 8;
/* SEC industry code to Census kind of business. */
const KIND = {
  5200: '444', 5211: '444',
  5311: '452', 5331: '452', 5399: '452',
  5400: '445', 5411: '445', 5412: '445',
  5500: '441', 5531: '441',
  5600: '448', 5621: '448', 5651: '448', 5661: '448',
  5700: '442', 5712: '442',
  5731: '443', 5734: '443',
  5810: '722', 5812: '722',
  5912: '446',
  5961: '454',
}; // prettier-ignore
const LABEL = {
  441: 'motor vehicle and parts dealers',
  442: 'furniture and home furnishings stores',
  443: 'electronics and appliance stores',
  444: 'building material and garden stores',
  445: 'food and beverage stores',
  446: 'health and personal care stores',
  448: 'clothing stores',
  452: 'general merchandise stores',
  454: 'nonstore retailers',
  722: 'restaurants and bars',
};
export const retailKind = (sic) => KIND[Number(sic)] || null;

/** The three months a quarter covers. One that ends in the first days of a month belongs to the month before. */
export function monthsOf(periodEnd) {
  const d = new Date(Date.parse(periodEnd) - 14 * 864e5);
  return [0, 1, 2].map((i) =>
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7),
  );
}
const yearBack = (m) => `${Number(m.slice(0, 4)) - 1}${m.slice(4)}`;

/**
 * @param {{ sic, series: Record<string, Array<{ period, value }>>, quarters: Array<{ periodEnd, revenue }> }} q
 */
export function retailBesideSales({ sic, series, quarters = [] }) {
  const code = retailKind(sic);
  const at = new Map((series?.[code] || []).map((p) => [p.period, Number(p.value)]));
  if (!code || !at.size) return null;
  const sum = (ms) =>
    ms.every((m) => at.get(m) > 0) ? ms.reduce((s, m) => s + at.get(m), 0) : null;
  const rows = quarters
    .filter((q) => Number(q.revenue) > 0)
    .map((q) => {
      const ms = monthsOf(q.periodEnd);
      const [now, then] = [sum(ms), sum(ms.map(yearBack))];
      const before = quarters.find(
        (x) => Math.abs((Date.parse(q.periodEnd) - Date.parse(x.periodEnd)) / 864e5 - 365) <= 12,
      );
      return {
        end: q.periodEnd,
        category: now && then ? now / then - 1 : null,
        company: before?.revenue > 0 ? q.revenue / before.revenue - 1 : null,
      };
    })
    .filter((r) => r.category != null && r.company != null)
    .sort((a, b) => a.end.localeCompare(b.end));
  const r =
    rows.length >= LEAST
      ? correlation(
          rows.map((x) => x.category),
          rows.map((x) => x.company),
        )
      : null;
  return {
    version: RETAIL_VERSION,
    code,
    label: LABEL[code],
    rows,
    ahead: rows.filter((x) => x.company > x.category).length,
    least: LEAST,
    correlation: r,
    interval: correlationInterval(r, rows.length),
  };
}
