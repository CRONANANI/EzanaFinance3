/**
 * Disclosed trades by members of Congress beside company events and prices (Phase VII, Dec 29 2026).
 *
 * Every return starts at the first session after a trade was disclosed, because nobody else could act before.
 * The trade's own date is shown and never used. Several disclosures on one day are one event. With few events it
 * lists and averages and tests nothing. The arithmetic is signals/study.js. Pure.
 */
import { MIN_EVENTS, eventReturns, pointInTime } from '../signals/study.js';

export const DISCLOSURE_STUDY_VERSION = 'disclosure-events-v1';
export const HORIZONS = [5, 21];
const DAY = 864e5;
const day = (x) => String(x || '').slice(0, 10);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
};

/**
 * @param {{ ticker, trades: Array<{ type, transaction_date, disclosure_date, amount_min, amount_max, member? }>,
 *   closes, market: Array<{ date, close }>, events?: Array<{ filedAt, label }> }} q
 */
export function disclosureStudy({ ticker, trades = [], closes = [], market = [], events = [] }) {
  const known = trades.filter((t) => t.disclosure_date);
  const lags = known
    .map((t) => (Date.parse(t.disclosure_date) - Date.parse(t.transaction_date)) / DAY)
    .filter((d) => d >= 0);
  const px = new Map(closes.filter((c) => c.close > 0).map((c) => [day(c.date), c.close]));
  const mk = new Map(market.filter((c) => c.close > 0).map((c) => [day(c.date), c.close]));
  const sessions = [...mk.keys()].sort();
  const side = (types) => {
    const list = known.filter((t) => types.includes(t.type));
    const pit = pointInTime(
      list.map((t) => ({ ticker, eventAt: t.transaction_date, publicAt: t.disclosure_date })),
      sessions,
    );
    const rows = eventReturns({
      events: pit.events,
      prices: { [ticker]: px },
      benchmark: mk,
      sessions,
      horizons: HORIZONS,
      costBps: 0,
    });
    return {
      disclosures: list.length,
      events: pit.events.length,
      refused: pit.refused,
      horizons: rows.map((r) => ({
        horizon: r.horizon,
        n: r.rows.length,
        unfinished: r.unfinished,
        average: r.rows.length ? r.rows.reduce((s, x) => s + x.gross, 0) / r.rows.length : null,
        median: median(r.rows.map((x) => x.gross)),
        above: r.rows.filter((x) => x.gross > 0).length,
        /* A test only with enough events, and never called a signal. */
        se: r.enough ? r.se : null,
        t: r.enough ? r.t : null,
        enough: r.enough,
      })),
    };
  };
  /* Company events within a week before a disclosure or its trade. A date beside a date. */
  const near = known.flatMap((t) =>
    events
      .filter(
        (e) =>
          e.filedAt && Math.abs(Date.parse(e.filedAt) - Date.parse(t.transaction_date)) <= 7 * DAY,
      )
      .map((e) => ({
        trade: day(t.transaction_date),
        disclosed: day(t.disclosure_date),
        type: t.type,
        member: t.member || null,
        event: e.label,
        filed: day(e.filedAt),
      })),
  );
  return {
    ticker,
    version: DISCLOSURE_STUDY_VERSION,
    trades: trades.length,
    withoutDisclosure: trades.length - known.length,
    members: new Set(trades.map((t) => t.member).filter(Boolean)).size,
    medianLag: median(lags),
    late: lags.filter((d) => d > 45).length,
    from: known.map((t) => day(t.disclosure_date)).sort()[0] || null,
    to:
      known
        .map((t) => day(t.disclosure_date))
        .sort()
        .at(-1) || null,
    hasPrices: px.size > 0 && mk.size > 0,
    purchases: side(['purchase']),
    sales: side(['sale', 'sale_partial']),
    near: near.slice(0, 6),
    nearCount: near.length,
    least: MIN_EVENTS,
  };
}
