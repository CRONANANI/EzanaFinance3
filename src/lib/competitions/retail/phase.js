/**
 * Where a hosted game is in its life, from its status and dates. Pure.
 *
 *   draft         not published; only hosts see it
 *   upcoming      published, registration not open yet
 *   registration  joining open, trading not started (no practice)
 *   practice      joining open and practice trading on; reset at the start
 *   trading       the game is running
 *   ended         trading over, final standings pending
 *   finalized     final standings recorded
 *   cancelled
 */
export function gamePhase(game, now = new Date()) {
  if (!game) return 'missing';
  if (game.status === 'draft') return 'draft';
  if (game.status === 'cancelled') return 'cancelled';
  if (game.status === 'finalized') return 'finalized';
  const t = now.getTime();
  const ts = (v) => (v ? Date.parse(v) : null);
  const regStart = ts(game.registration_starts_at);
  const tradeStart = ts(game.trading_starts_at);
  const tradeEnd = ts(game.trading_ends_at);
  if (game.status === 'ended' || (tradeEnd && t >= tradeEnd)) return 'ended';
  if (tradeStart && t >= tradeStart) return 'trading';
  if (regStart && t < regStart) return 'upcoming';
  const practiceOn = Boolean(game.rules?.practicePeriod);
  return practiceOn ? 'practice' : 'registration';
}

/** Can a new player join right now? */
export function registrationOpen(game, now = new Date()) {
  const phase = gamePhase(game, now);
  if (!['registration', 'practice', 'trading'].includes(phase)) return false;
  const regEnd = game.registration_ends_at ? Date.parse(game.registration_ends_at) : null;
  return !regEnd || now.getTime() <= regEnd;
}

/** Can an approved player place orders right now (game side; market hours apply separately)? */
export function tradingOpen(game, now = new Date()) {
  const phase = gamePhase(game, now);
  return phase === 'trading' || phase === 'practice';
}

export const PHASE_LABEL = Object.freeze({
  draft: 'Draft',
  upcoming: 'Registration opens soon',
  registration: 'Registration open',
  practice: 'Practice trading',
  trading: 'Trading',
  ended: 'Ended, final standings pending',
  finalized: 'Final results',
  cancelled: 'Cancelled',
  missing: 'Not found',
});
