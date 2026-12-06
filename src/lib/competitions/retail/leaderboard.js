/**
 * Standings for a hosted competition, from ledger-backed account values.
 *
 * Ranking measure: total return on starting cash (labelled as such, never a
 * time-weighted return), compared at 4 decimal places of a percent.
 *
 * Tie rules, in order (TIE_RULES, shown on every game page):
 *   1. Higher total return on starting cash.
 *   2. Lower maximum drawdown, but only when BOTH players have at least
 *      MIN_DRAWDOWN_DAYS daily valuations. With less history, drawdown says
 *      little and is skipped for that pair.
 *   3. Fewer trades (the same result with less churn).
 *   4. Still level: the players share the rank.
 * Players with fewer trades than the game's minimum are listed after the
 * ranked players, unranked.
 *
 * Pure. The same inputs always give the same order, so a final snapshot can
 * be reproduced from its stored valuations.
 */
import { totalReturnPct } from './engine.js';

export const MIN_DRAWDOWN_DAYS = 5;

export const TIE_RULES = Object.freeze([
  'Higher total return on starting cash',
  `Lower maximum drawdown, when both players have at least ${MIN_DRAWDOWN_DAYS} days of valuations`,
  'Fewer trades',
  'Still level: the rank is shared',
]);

/** Compare two rows by the tie rules. Negative: a ranks above b. 0: level. */
export function compareRows(a, b) {
  if (a.returnPct !== b.returnPct) return b.returnPct - a.returnPct;
  if (a.historyDays >= MIN_DRAWDOWN_DAYS && b.historyDays >= MIN_DRAWDOWN_DAYS && a.maxDrawdown !== b.maxDrawdown) {
    return a.maxDrawdown - b.maxDrawdown;
  }
  if (a.trades !== b.trades) return a.trades - b.trades;
  return 0;
}

/**
 * @param {Array<{participantId, displayName, equity, startingCash, trades, maxDrawdown, historyDays}>} entries
 * @param {{minTradesToRank?: number}} rules
 * @param {Record<string, number>} [previousRanks] participantId -> rank in the last snapshot
 */
export function rankStandings(entries = [], rules = {}, previousRanks = {}) {
  const min = Number(rules.minTradesToRank ?? 0);
  const rows = entries.map((e) => ({
    participantId: e.participantId,
    displayName: e.displayName,
    equity: Number(e.equity),
    startingCash: Number(e.startingCash),
    returnPct: totalReturnPct(e.equity, e.startingCash),
    trades: Number(e.trades || 0),
    maxDrawdown: Number(e.maxDrawdown || 0),
    historyDays: Number(e.historyDays || 0),
    eligible: Number(e.trades || 0) >= min,
  }));
  /* Display order inside a shared rank is by name, so the list is stable. */
  const order = (a, b) => compareRows(a, b) || String(a.displayName).localeCompare(String(b.displayName));
  const ranked = rows.filter((r) => r.eligible).sort(order);
  const unranked = rows.filter((r) => !r.eligible).sort(order);

  let rank = 0;
  ranked.forEach((r, i) => {
    if (i === 0 || compareRows(ranked[i - 1], r) !== 0) rank = i + 1;
    r.rank = rank;
    r.tied = (i > 0 && compareRows(ranked[i - 1], r) === 0) || (i < ranked.length - 1 && compareRows(r, ranked[i + 1]) === 0);
    const before = previousRanks[r.participantId];
    r.movement = before ? before - rank : null;
  });
  unranked.forEach((r) => {
    r.rank = null;
    r.tied = false;
    r.movement = null;
  });
  return [...ranked, ...unranked];
}

/** Map of participantId -> rank from a stored snapshot's rows. */
export function ranksOf(snapshotRows = []) {
  const out = {};
  for (const r of snapshotRows || []) if (r.rank) out[r.participantId] = r.rank;
  return out;
}
