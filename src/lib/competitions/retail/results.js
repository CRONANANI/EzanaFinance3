/**
 * From the last close to the final result. Server only.
 *
 * The result is the standings of the competition's own last trading day, never a
 * later day's prices. It becomes final by itself. When a finding is open (two
 * accounts trading in step, a price that jumped like a stock split) the host gets
 * REVIEW_DAYS to look first, and can publish at any time.
 */
import { lastTradingDay, tradingDayKey } from './market-calendar.js';
import { rankStandings } from './leaderboard.js';
import { approvedUsers, notify } from './messages.js';

export const REVIEW_DAYS = 3;

/** The last trading day of a competition: a host can end one early, so the earlier moment counts. */
export function finalDayOf(game) {
  const ends = [game.trading_ends_at, game.ended_at].filter(Boolean).map((v) => Date.parse(v));
  return ends.length ? lastTradingDay(tradingDayKey(new Date(Math.min(...ends)))) : null;
}

/** Final rows: whoever is still in, ranked again, then who left or was disqualified, unranked. */
export function finalRows(snapshot, people, rules) {
  const status = Object.fromEntries(people.map((p) => [p.participant_id, p.status]));
  const rows = rankStandings(
    snapshot.filter((r) => (status[r.participantId] ?? 'approved') === 'approved'),
    rules,
  ).map((r) => ({ ...r, movement: null }));
  const outside = people
    .filter((p) => p.status !== 'approved')
    .map((p) => ({
      participantId: p.participant_id,
      displayName: p.display_name,
      status: p.status,
      rank: null,
    }));
  return [...rows, ...outside];
}

export async function finalSnapshot(db, game) {
  const day = finalDayOf(game);
  if (!day) return null;
  const { data } = await db
    .from('hosted_competition_standings')
    .select('rows')
    .eq('competition_id', game.id)
    .eq('as_of', day)
    .eq('kind', 'provisional')
    .maybeSingle();
  return data ? { day, rows: data.rows } : null;
}

/** Findings that should be looked at before a result is final. */
export async function openFindings(db, gameId) {
  const { data } = await db
    .from('hosted_competition_integrity_flags')
    .select('id, kind, severity, details, status, created_at')
    .eq('competition_id', gameId)
    .eq('status', 'open');
  return data || [];
}

export const reviewUntil = (game) =>
  new Date(Date.parse(game.ended_at || game.trading_ends_at) + REVIEW_DAYS * 86400000);

/** -> { done } or { waiting: 'prices' | 'review' } */
export async function finalizeGame(db, game, { actor = null, now = new Date() } = {}) {
  const snap = await finalSnapshot(db, game);
  if (!snap) return { waiting: 'prices' };
  if (!actor && now < reviewUntil(game) && (await openFindings(db, game.id)).length)
    return { waiting: 'review' };
  const { data: people } = await db.rpc('hosted_competition_standing_inputs', {
    p_competition: game.id,
  });
  const rows = finalRows(snap.rows, people || [], game.rules || {});
  /* Read before the result is final: this runs once, so nothing after it may fail on a read. */
  const users = await approvedUsers(db, game.id);
  const { data: done, error } = await db.rpc('hosted_competition_finalize', {
    p_competition: game.id,
    p_as_of: snap.day,
    p_rows: rows,
    p_actor: actor,
  });
  if (error) throw new Error(`finalize: ${error.message}`);
  if (!done) return { waiting: 'changed' };
  const ranked = rows.filter((r) => !r.status);
  const byId = Object.fromEntries(ranked.map((r) => [r.participantId, r]));
  await notify(
    db,
    game.id,
    users.map((u) => ({
      userId: u.user_id,
      kind: 'results',
      payload: rankPayload(byId[u.id], ranked),
    })),
  );
  return { done: true, day: snap.day, players: ranked.length };
}

export const rankPayload = (row, rows) => ({
  rank: row?.rank ?? null,
  players: rows.filter((r) => r.rank != null).length,
  returnPct: row ? Number(row.returnPct).toFixed(2) : null,
});
