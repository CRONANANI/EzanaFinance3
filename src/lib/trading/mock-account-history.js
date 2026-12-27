/**
 * Which trades belong to a mock account's current run (Dec 27 2026). Pure; tested.
 *
 * Resetting a mock portfolio starts a new account with new starting cash but keeps the old
 * trades in mock_trades. Two ways to tell them apart, in order:
 *   recorded  the saved portfolio carries `startedAt` (written by every reset since Dec 27
 *             2026): the current run is every trade since then.
 *   inferred  an older account has no date. The saved portfolio is then the check: the current
 *             run is a tail of the log that, from the recorded starting cash, ends in exactly
 *             the holdings and cash the account has now. This is evidence, not proof, so when
 *             more than one tail fits, `ambiguous` is true, the SHORTEST is used and callers
 *             say the start is inferred.
 * Either way the run must reproduce the account, or its replay is not presented as history.
 */
import { STARTING_CASH } from './mock-portfolio.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const amount = (t) => num(t.total_amount ?? num(t.quantity) * num(t.price));

/**
 * @param {{ trades: object[], portfolio: object|null }} input trades oldest first
 * @returns {{ trades: object[], startingCash: number, reconciled: boolean, earlier: number,
 *   boundary: 'recorded'|'inferred'|null, ambiguous: boolean }}
 *   reconciled false: no tail explains the account, so `trades` is the whole log and its
 *   replay must not be presented as this account's history.
 */
export function currentRun({ trades = [], portfolio = null }) {
  const startingCash = num(portfolio?.startingCash) || STARTING_CASH;
  const held = new Map();
  for (const [sym, p] of Object.entries(portfolio?.positions || {})) {
    const q = num(p?.qty);
    const t = String(p?.symbol || sym).toUpperCase();
    if (q > 0) held.set(t, (held.get(t) || 0) + q);
  }
  const cash = num(portfolio?.cash);
  const close = (a, b) => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 0.005);
  const cashOk = (spent) =>
    Math.abs(startingCash - spent - cash) <= Math.max(1, startingCash * 1e-4);
  const qty = new Map();
  let spent = 0;
  const fits = [];
  const check = (i) => {
    if (!cashOk(spent)) return;
    for (const [t, q] of qty) if (!close(q, held.get(t) || 0)) return;
    for (const [t, q] of held) if (!close(qty.get(t) || 0, q)) return;
    fits.push(i);
  };
  const started = Date.parse(portfolio?.startedAt);
  const first = Number.isFinite(started)
    ? trades.findIndex((t) => Date.parse(t.created_at) >= started)
    : 0;
  /* Trades before a recorded start can never belong to this account. */
  const stop = first < 0 ? trades.length : first;
  check(trades.length);
  for (let i = trades.length - 1; i >= stop; i -= 1) {
    const t = trades[i];
    const s = t.trade_type === 'buy' ? 1 : -1;
    const k = String(t.ticker || '').toUpperCase();
    qty.set(k, (qty.get(k) || 0) + s * num(t.quantity));
    spent += s * amount(t);
    check(i);
  }
  const none = { trades, startingCash, reconciled: false, earlier: 0, boundary: null };
  if (Number.isFinite(started))
    return fits.includes(stop)
      ? {
          trades: trades.slice(stop),
          startingCash,
          reconciled: true,
          earlier: stop,
          boundary: 'recorded',
          ambiguous: false,
        }
      : { ...none, ambiguous: false };
  /* An account with holdings needs at least one trade to explain them. */
  if (!fits.length) return { ...none, ambiguous: false };
  /* fits runs from the shortest tail to the longest. Nothing before the first trade of the
     whole log means there was no earlier account to confuse it with. */
  const best = fits.includes(0) ? 0 : fits[0];
  return {
    trades: trades.slice(best),
    startingCash,
    reconciled: true,
    earlier: best,
    boundary: 'inferred',
    ambiguous: fits.length > 1 && best !== 0,
  };
}
