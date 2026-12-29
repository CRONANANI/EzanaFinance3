/**
 * Which disclosed trades are news (Phase VII, Dec 29 2026). Read from Ezana's own records, because the supplier's
 * list that this used was withdrawn.
 *
 * A record counts when it was disclosed in the last few days and stored in the last few days. A backfill stores old
 * disclosures today, and a late copy of an old one is no news either, so neither is ever sent. Pure.
 */
export const CAPITOL_LIMITS = { disclosedDays: 5, storedDays: 3, most: 5 };
const DAY = 864e5;
/* Off until the owner turns it on. Anything else, a mistake included, is off. */
export const capitolDelivery = (env = process.env) => env.CAPITOL_NOTIFICATIONS === 'on';

/** @param {Array} rows  congress_trades, with `member` as a name */
export function freshDisclosures(rows, { now = new Date(), limits = CAPITOL_LIMITS } = {}) {
  const t = now.getTime();
  const seen = new Set();
  return (rows || [])
    .filter((r) => r.ticker && r.disclosure_date && r.created_at)
    .filter((r) => {
      const age = t - Date.parse(`${String(r.disclosure_date).slice(0, 10)}T00:00:00Z`);
      return (
        age >= 0 &&
        age <= limits.disclosedDays * DAY &&
        t - Date.parse(r.created_at) <= limits.storedDays * DAY
      );
    })
    .sort(
      (a, b) =>
        String(b.disclosure_date).localeCompare(String(a.disclosure_date)) ||
        Number(b.amount_max || 0) - Number(a.amount_max || 0),
    )
    .filter((r) => {
      /* Two sources, or two lots on one day, are one piece of news. */
      const k = fingerprintOf(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limits.most);
}
export const memberName = (r) => r.member || 'A member of Congress';
export const kindOf = (r) =>
  r.type === 'purchase' ? 'Purchase' : r.type === 'exchange' ? 'Exchange' : 'Sale';
/* The same shape as before, so nobody hears twice about a trade they were told of. */
export const fingerprintOf = (r) =>
  `capitol-${String(r.transaction_date || r.disclosure_date || '').slice(0, 10)}-${String(r.ticker).toUpperCase()}-${memberName(r)}`.slice(
    0,
    450,
  );

/** People who kept the notification on and follow the ticker. Nobody else, however few trades there are. */
export const readersOf = (profiles, ticker) =>
  (profiles || []).filter(
    (p) =>
      (p.notification_prefs || {}).congressional_trades !== false &&
      Boolean(p.ticker_scores?.[String(ticker).toUpperCase()]),
  );
