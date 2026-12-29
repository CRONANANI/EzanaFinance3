/**
 * What a member's closed trades did, by the year they were sold (Phase VIII-B, Dec 29 2026).
 *
 * It rests on the matched purchases and sales that realized-returns.js defines and the job prices, so there is one
 * method and no second request for prices. It replaces a weekly job that priced every purchase again and valued
 * what was still held at the end of the year.
 *
 *   counted    a disclosed purchase matched to the member's next disclosed sale, in the year of the sale
 *   gain       the middle of the disclosed range times the price change. A range is not an amount, so it is a size
 *              of effect and not dollars earned
 *   return     the price change of those trades, weighted by the same middle
 *   beside it  what the S&P 500 fund did over the same days, where it is known for most of the weight
 *   unpriced   matched trades with no price. They are counted and shown, and never taken as zero
 *
 * It is not a portfolio return: purchases not sold yet, sales with no disclosed purchase, options and private
 * assets are missing. Pure.
 */
import { normalizeParty } from './amount-range.js';

export const ANNUAL_METHOD = 'closed-trades-v1';
/** Fewer trades than this, or less than this share of them priced, and a member is not ranked. */
export const RANK_LEAST = { trades: 5, priced: 0.6 };

/** Whether a member's year (or several added up) can stand in a ranking. */
export const mayRank = ({ num_trades: n = 0, unpriced_trades: u = 0 }) =>
  n >= RANK_LEAST.trades && n / (n + (u || 0)) >= RANK_LEAST.priced;

/**
 * @param {Array<{ bioguide_id, ticker, sell_date, weight, pct, status, benchmark_pct }>} trades  current matches only
 * @param {Array<{ bioguide_id, full_name, first_name, last_name, chamber, party }>} members
 * @returns {object[]} rows of politician_annual_performance
 */
export function annualRealized(trades, members, { now = new Date() } = {}) {
  const who = new Map((members || []).map((m) => [m.bioguide_id, m]));
  const by = new Map();
  for (const t of trades || []) {
    const year = Number(String(t.sell_date).slice(0, 4));
    const m = who.get(t.bioguide_id);
    if (!m || !Number.isInteger(year)) continue;
    const k = `${t.bioguide_id}|${year}`;
    const x = by.get(k) || { m, year, n: 0, none: 0, w: 0, gain: 0, bw: 0, bench: 0, best: null };
    by.set(k, x);
    const w = Number(t.weight);
    const pct = Number(t.pct);
    if (t.status !== 'ok' || t.pct == null || !Number.isFinite(pct) || !(w > 0)) {
      x.none += 1;
      continue;
    }
    const gain = (w * pct) / 100;
    x.n += 1;
    x.w += w;
    x.gain += gain;
    if (t.benchmark_pct != null && Number.isFinite(Number(t.benchmark_pct))) {
      x.bw += w;
      x.bench += w * Number(t.benchmark_pct);
    }
    if (gain > 0 && gain > (x.best?.gain || 0)) x.best = { ticker: t.ticker, gain };
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  return [...by.values()]
    .filter((x) => x.n)
    .map((x) => ({
      politician_id: x.m.bioguide_id,
      politician_name: x.m.full_name || `${x.m.first_name || ''} ${x.m.last_name || ''}`.trim(),
      chamber: String(x.m.chamber || '').toLowerCase() === 'senate' ? 'senate' : 'house',
      party: normalizeParty(x.m.party),
      year: x.year,
      num_trades: x.n,
      unpriced_trades: x.none,
      total_volume_estimated: Math.round(x.w),
      estimated_pnl: Math.round(x.gain),
      estimated_return_pct: r2((x.gain / x.w) * 100),
      benchmark_return_pct: x.bw >= 0.5 * x.w ? r2(x.bench / x.bw) : null,
      biggest_winner_symbol: x.best?.ticker || null,
      biggest_winner_pnl: Math.round(x.best?.gain || 0),
      method: ANNUAL_METHOD,
      computed_at: now.toISOString(),
    }));
}
