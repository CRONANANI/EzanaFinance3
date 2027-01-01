/** Signs that a result deserves a second look. Pure. */

/**
 * Pairs of players whose fills match symbol, side and day at least five times
 * and make up most of their trading: a sign of one person running two
 * accounts. A flag for the host to look at, never an automatic action.
 */
export function lockstepFlags(fills = [], names = {}) {
  const byPlayer = {};
  for (const f of fills) {
    (byPlayer[f.participant_id] = byPlayer[f.participant_id] || new Set()).add(
      `${f.trading_day}|${f.symbol}|${f.side}`,
    );
  }
  const ids = Object.keys(byPlayer)
    .filter((id) => byPlayer[id].size >= 5)
    .sort();
  const flags = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = byPlayer[ids[i]];
      const b = byPlayer[ids[j]];
      let shared = 0;
      for (const k of a) if (b.has(k)) shared += 1;
      const ratio = shared / Math.min(a.size, b.size);
      if (shared >= 5 && ratio >= 0.8) {
        flags.push({
          ids: [ids[i], ids[j]],
          players: [names[ids[i]] || ids[i], names[ids[j]] || ids[j]],
          shared,
          note: `${shared} identical trades (same stock, side and day).`,
        });
      }
    }
  }
  return flags;
}
