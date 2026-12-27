/**
 * Which trades belong to a mock account's current run (Dec 27 2026). Pure; tested.
 *
 * Resetting a mock portfolio starts a new account with new starting cash but keeps the old
 * trades in mock_trades. Replaying the whole log then draws the history of accounts that no
 * longer exist, from the wrong starting balance. The saved portfolio is the check: the current
 * run is the tail of the log that, starting from the recorded starting cash, ends in exactly
 * the holdings and cash the account has now.
 */
import { STARTING_CASH } from './mock-portfolio.js';

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const amount = (t) => num(t.total_amount ?? num(t.quantity) * num(t.price));

/**
 * @param {{ trades: object[], portfolio: object|null }} input trades oldest first
 * @returns {{ trades: object[], startingCash: number, reconciled: boolean, earlier: number }}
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
  let best = null;
  const check = (i) => {
    if (!cashOk(spent)) return;
    for (const [t, q] of qty) if (!close(q, held.get(t) || 0)) return;
    for (const [t, q] of held) if (!close(qty.get(t) || 0, q)) return;
    best = i;
  };
  check(trades.length);
  for (let i = trades.length - 1; i >= 0; i -= 1) {
    const t = trades[i];
    const s = t.trade_type === 'buy' ? 1 : -1;
    const k = String(t.ticker || '').toUpperCase();
    qty.set(k, (qty.get(k) || 0) + s * num(t.quantity));
    spent += s * amount(t);
    check(i);
  }
  return best == null
    ? { trades, startingCash, reconciled: false, earlier: 0 }
    : { trades: trades.slice(best), startingCash, reconciled: true, earlier: best };
}
