/**
 * Hosted competition trading engine: the rule checks and arithmetic for one
 * order, account valuation, and drawdown. Pure functions, no I/O.
 *
 * The server calls evaluateOrder() with the game's rules, the account as
 * stored, a server quote and the clock. When it says fill, the service hands
 * the quantity, price and commission to the database function
 * hosted_competition_execute(), which re-checks cash and holdings under a row
 * lock and writes the order, fill, ledger and holding in one transaction.
 * The client never supplies a price.
 *
 * Money is rounded to cents exactly as the database rounds it
 * (round(quantity * price, 2)), so a simulation here reconciles to the ledger.
 */
import { commissionFor, US_EQUITY_EXCHANGES } from './rules.js';
import { marketStatus, tradingDayKey } from './market-calendar.js';

export const STALE_QUOTE_MS = 20 * 60 * 1000;
export const SIDES = Object.freeze(['buy', 'sell', 'short', 'cover']);
export const ORDER_TYPES = Object.freeze(['market', 'limit', 'stop']);
const TICKER_RE = /^[A-Z][A-Z0-9.]{0,9}$/;
const QTY_DP = 1e8;

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const roundQty = (n) => Math.floor(Number(n) * QTY_DP + 1e-6) / QTY_DP;

/** Plain-language messages for every rejection code (engine and database). */
export const ORDER_ERRORS = Object.freeze({
  bad_symbol: 'Enter a valid US ticker.',
  bad_side: 'Choose buy, sell, short or cover.',
  bad_order_type: 'This game does not allow that order type.',
  bad_quantity: 'Enter a quantity or a dollar amount greater than zero.',
  whole_shares: 'This game trades whole shares only.',
  bad_limit: 'Enter a limit price greater than zero.',
  bad_stop: 'Enter a stop price greater than zero.',
  no_price: 'A live price is not available for this ticker right now.',
  stale_quote: 'The latest price for this ticker is out of date. Try again shortly.',
  not_allowed_market:
    'Only US stocks and ETFs listed on NYSE, Nasdaq, NYSE American, NYSE Arca or Cboe can be traded in this game.',
  mutual_fund: 'Mutual funds are not tradable in this game.',
  shorting_off: 'Short selling is off in this game.',
  below_min_price: 'This stock is below the minimum share price for this game.',
  below_min_short_price: 'This stock is below the minimum price for short selling in this game.',
  no_day_trading: 'Day trading is off in this game: hold a position overnight before closing it.',
  max_trades: 'You have reached the most trades allowed today in this game.',
  position_limit: 'This trade would put more of your portfolio in one stock than the game allows.',
  insufficient_funds: 'Not enough cash or buying power for this trade.',
  short_collateral:
    "Not enough equity to hold this short position under the game's collateral rule.",
  margin_call: 'Your account is below the margin-call level. Reduce positions before adding more.',
  not_enough_shares: 'You do not hold that many shares.',
  not_enough_short: 'You are not short that many shares.',
  cover_first: 'Cover your short position before buying this stock.',
  sell_first: 'Sell your long position before shorting this stock.',
  market_closed_calendar: 'The market calendar does not cover today; trading is paused.',
  no_account: 'Your game account is not open yet.',
  trading_closed: 'Trading is not open in this competition right now.',
  not_approved: 'You are not an active participant in this competition.',
  account_changed: 'Another order of yours was just filled. Check your portfolio and try again.',
  too_many_open: 'You have 50 open orders, the most allowed. Cancel one to place another.',
  no_resets_left: 'You have used all your resets.',
});

/** A five-letter Nasdaq symbol ending in X is a mutual fund by convention. */
export function looksLikeMutualFund(symbol) {
  return /^[A-Z]{4}X$/.test(String(symbol || ''));
}

/**
 * Value an account at the given prices. A holding with no price falls back to
 * its average cost (and is listed in `unpriced`).
 * Returns { cash, longValue, shortValue, equity, exposure, positions, unpriced }.
 */
export function valueAccount({ cash, holdings = [], prices = {} }) {
  let longValue = 0;
  let shortValue = 0;
  const unpriced = [];
  const positions = holdings.map((h) => {
    const q = Number(h.quantity);
    const p = Number(prices[h.symbol]);
    const price = p > 0 ? p : Number(h.avgCost ?? h.avg_cost);
    if (!(p > 0)) unpriced.push(h.symbol);
    const value = round2(q * price);
    if (q > 0) longValue += value;
    else shortValue += -value;
    return { ...h, price, value };
  });
  longValue = round2(longValue);
  shortValue = round2(shortValue);
  const c = round2(cash);
  return {
    cash: c,
    longValue,
    shortValue,
    equity: round2(c + longValue - shortValue),
    exposure: round2(longValue + shortValue),
    positions,
    unpriced,
  };
}

/** Largest peak-to-trough fall of an equity series, as a fraction (0.12 = 12%). */
export function maxDrawdown(series = []) {
  let peak = -Infinity;
  let worst = 0;
  for (const raw of series) {
    const v = Number(raw);
    if (!(v > 0)) continue;
    if (v > peak) peak = v;
    const dd = (peak - v) / peak;
    if (dd > worst) worst = dd;
  }
  return Math.round(worst * 1e6) / 1e6;
}

/** Total return on starting cash, as a percent with 4 dp. Not a time-weighted return. */
export function totalReturnPct(equity, startingCash) {
  const s = Number(startingCash);
  if (!(s > 0)) return 0;
  return Math.round(((Number(equity) - s) / s) * 100 * 1e4) / 1e4;
}

function reject(code, extra = {}) {
  return { ok: false, code, message: ORDER_ERRORS[code] || code, ...extra };
}

/**
 * Parse an order request from the client. Any price field is ignored except
 * limit and stop prices, which are order instructions, not executable prices.
 */
export function parseOrderRequest(body = {}) {
  const symbol = String(body.symbol || body.ticker || '')
    .trim()
    .toUpperCase();
  const side = String(body.side || '').toLowerCase();
  const orderType = String(body.orderType || body.order_type || 'market').toLowerCase();
  const qty = body.quantity != null && body.quantity !== '' ? Number(body.quantity) : null;
  const amount = body.amount != null && body.amount !== '' ? Number(body.amount) : null;
  const limitPrice =
    body.limitPrice != null && body.limitPrice !== '' ? Number(body.limitPrice) : null;
  const stopPrice = body.stopPrice != null && body.stopPrice !== '' ? Number(body.stopPrice) : null;
  const rid = String(body.clientRequestId || body.client_request_id || '');
  return {
    symbol,
    side,
    orderType,
    quantity: Number.isFinite(qty) ? qty : null,
    amount: Number.isFinite(amount) ? amount : null,
    limitPrice: Number.isFinite(limitPrice) ? limitPrice : null,
    stopPrice: Number.isFinite(stopPrice) ? stopPrice : null,
    clientRequestId: /^[A-Za-z0-9_-]{8,64}$/.test(rid) ? rid : null,
    thesisNote:
      typeof body.thesisNote === 'string' ? body.thesisNote.trim().slice(0, 1000) || null : null,
  };
}

/** Would a resting limit or stop order trigger at `price`? */
export function triggers(order, price) {
  const p = Number(price);
  if (!(p > 0)) return false;
  if (order.orderType === 'market') return true;
  const adding = order.side === 'buy' || order.side === 'cover';
  if (order.orderType === 'limit') return adding ? p <= order.limitPrice : p >= order.limitPrice;
  /* Stop: a buy-side stop triggers at or above the stop, a sell-side stop at or below. */
  return adding ? p >= order.stopPrice : p <= order.stopPrice;
}

/**
 * Check one order against the rules and the account.
 *
 * @param {object} a
 * @param {object} a.rules        normalised rules
 * @param {object} a.account      { cash, startingCash }
 * @param {Array}  a.holdings     [{ symbol, quantity, avgCost, openedTradingDay }]
 * @param {object} a.prices       { SYMBOL: price } for valuing other holdings
 * @param {object} a.order        parseOrderRequest() output
 * @param {object} a.quote        { price, exchange, quoteAt (ms) } or null
 * @param {Array}  a.todayFills   [{ symbol, side }] filled today (New York day)
 * @param {Date}   a.now
 * @param {boolean} a.resting     true when the cron re-checks an open order
 * @returns {{ok:false, code, message} | {ok:true, fillNow, quantity, price, gross, commission, minCash, tradingDay}}
 */
export function evaluateOrder({
  rules,
  account,
  holdings = [],
  prices = {},
  order,
  quote,
  todayFills = [],
  now = new Date(),
  resting = false,
}) {
  if (!order || !TICKER_RE.test(order.symbol)) return reject('bad_symbol');
  if (!SIDES.includes(order.side)) return reject('bad_side');
  if (!ORDER_TYPES.includes(order.orderType) || !rules.orderTypes?.[order.orderType]) {
    return reject('bad_order_type');
  }
  if (order.orderType === 'limit' && !(order.limitPrice > 0)) return reject('bad_limit');
  if (order.orderType === 'stop' && !(order.stopPrice > 0)) return reject('bad_stop');
  if (looksLikeMutualFund(order.symbol)) return reject('mutual_fund');
  if ((order.side === 'short' || order.side === 'cover') && !rules.shortSelling) {
    /* Covering is always allowed if a short somehow exists; opening one is not. */
    if (order.side === 'short') return reject('shorting_off');
  }

  const status = marketStatus(now);
  if (status.reason === 'unknown_calendar') return reject('market_closed_calendar');
  const day = tradingDayKey(now);

  if (!quote || !(Number(quote.price) > 0)) return reject('no_price');
  const price = Number(quote.price);
  if (quote.exchange && !US_EQUITY_EXCHANGES.includes(String(quote.exchange).toUpperCase())) {
    return reject('not_allowed_market');
  }
  if (!quote.exchange) return reject('not_allowed_market');

  const holding = holdings.find((h) => h.symbol === order.symbol) || null;
  const held = holding ? Number(holding.quantity) : 0;

  /* Size: shares, or dollars converted at the quote. */
  let quantity;
  if (order.quantity != null && order.quantity > 0) quantity = order.quantity;
  else if (order.amount != null && order.amount > 0) quantity = order.amount / price;
  else return reject('bad_quantity');
  quantity = rules.fractionalShares ? roundQty(quantity) : Math.floor(quantity + 1e-9);
  if (!rules.fractionalShares && order.quantity != null && !Number.isInteger(order.quantity)) {
    return reject('whole_shares');
  }
  if (!(quantity > 0)) return reject(rules.fractionalShares ? 'bad_quantity' : 'whole_shares');

  if (order.side === 'sell' && quantity > held + 1e-9) return reject('not_enough_shares');
  if (order.side === 'cover' && (held >= 0 || quantity > -held + 1e-9))
    return reject('not_enough_short');
  if (order.side === 'buy' && held < 0) return reject('cover_first');
  if (order.side === 'short' && held > 0) return reject('sell_first');

  if (order.side === 'buy' && price < rules.minBuyPrice) return reject('below_min_price');
  if (order.side === 'short' && price < rules.minShortPrice) return reject('below_min_short_price');

  if (!rules.dayTrading && (order.side === 'sell' || order.side === 'cover')) {
    const openedToday = holding && holding.openedTradingDay === day;
    const addedToday = todayFills.some(
      (f) => f.symbol === order.symbol && (f.side === 'buy' || f.side === 'short'),
    );
    if (openedToday || addedToday) return reject('no_day_trading');
  }
  if (rules.maxTradesPerDay && todayFills.length >= rules.maxTradesPerDay)
    return reject('max_trades');

  /* Fill now, or rest until it triggers / the market opens. */
  const fillNow = status.open && triggers(order, price);
  if (fillNow && quote.quoteAt && now.getTime() - Number(quote.quoteAt) > STALE_QUOTE_MS) {
    return reject('stale_quote');
  }

  const gross = round2(quantity * price);
  const commission = commissionFor(rules, gross);
  const minCash = rules.margin ? -round2((rules.marginBorrowPct / 100) * account.startingCash) : 0;

  const adding = order.side === 'buy' || order.side === 'short';
  if (adding) {
    const before = valueAccount({
      cash: account.cash,
      holdings,
      prices: { ...prices, [order.symbol]: price },
    });
    const cashAfter = round2(account.cash + (order.side === 'buy' ? -gross : gross) - commission);
    if (order.side === 'buy' && cashAfter < minCash) return reject('insufficient_funds');

    const newQty = order.side === 'buy' ? held + quantity : held - quantity;
    const positionValue = Math.abs(round2(newQty * price));
    const equityAfter = round2(before.equity - commission);
    if (
      rules.positionLimitPct < 100 &&
      positionValue > (rules.positionLimitPct / 100) * Math.max(equityAfter, 0) + 0.005
    ) {
      return reject('position_limit');
    }

    if (order.side === 'short') {
      const shortAfter = round2(before.shortValue + gross);
      const required = ((rules.shortCollateralPct - 100) / 100) * shortAfter;
      if (equityAfter < required - 0.005) return reject('short_collateral');
      if (cashAfter < minCash) return reject('insufficient_funds');
    }

    if (rules.margin) {
      const exposureAfter = round2(before.exposure + gross);
      if (exposureAfter > 0 && equityAfter < (rules.marginCallPct / 100) * exposureAfter - 0.005) {
        return reject('margin_call');
      }
    }
  }

  return {
    ok: true,
    fillNow,
    resting: !fillNow,
    restingReason: fillNow ? null : status.open ? 'not_triggered' : status.reason,
    quantity,
    price,
    gross,
    commission,
    minCash,
    tradingDay: day,
    quoteAt: quote.quoteAt ? new Date(Number(quote.quoteAt)).toISOString() : now.toISOString(),
    resting_check: resting,
  };
}

/**
 * Apply a fill to an in-memory account, exactly as hosted_competition_execute()
 * does in the database. Used by the simulation tests and the demo game.
 * Returns { account, holdings } (new objects) or throws on a rejected fill.
 */
export function applyFill(
  { account, holdings },
  { symbol, side, quantity, price, commission, tradingDay },
) {
  const list = holdings.map((h) => ({ ...h }));
  const idx = list.findIndex((h) => h.symbol === symbol);
  const old = idx >= 0 ? Number(list[idx].quantity) : 0;
  const gross = round2(quantity * price);
  let newQty;
  let delta;
  if (side === 'buy') {
    if (old < 0) throw new Error('cover_first');
    newQty = old + quantity;
    delta = -gross;
  } else if (side === 'sell') {
    if (old < quantity - 1e-9) throw new Error('not_enough_shares');
    newQty = old - quantity;
    delta = gross;
  } else if (side === 'short') {
    if (old > 0) throw new Error('sell_first');
    newQty = old - quantity;
    delta = gross;
  } else {
    if (old >= 0 || quantity > -old + 1e-9) throw new Error('not_enough_short');
    newQty = old + quantity;
    delta = -gross;
  }
  const cash = round2(account.cash + delta - round2(commission || 0));
  newQty = Math.round(newQty * QTY_DP) / QTY_DP;
  if (newQty === 0) {
    if (idx >= 0) list.splice(idx, 1);
  } else if (idx < 0) {
    list.push({ symbol, quantity: newQty, avgCost: price, openedTradingDay: tradingDay });
  } else {
    const prev = list[idx];
    const avg =
      side === 'buy' || side === 'short'
        ? Math.round(((Math.abs(old) * prev.avgCost + quantity * price) / Math.abs(newQty)) * 1e6) /
          1e6
        : prev.avgCost;
    list[idx] = { ...prev, quantity: newQty, avgCost: avg };
  }
  return { account: { ...account, cash }, holdings: list, gross };
}

/**
 * Rebuild an account from its immutable records: the cash ledger and the
 * fills. Returns { cash, holdings } computed independently of the stored
 * account and holdings rows, so a result can be checked by anyone holding
 * the export. A reset zeroes every position held at that moment (the reset
 * entry's `detail` records what was given up); fills after it rebuild.
 */
export function replayAccount({ ledger = [], fills = [] }) {
  const sorted = [...ledger].sort((a, b) => Number(a.id) - Number(b.id));
  let cash = 0;
  for (const e of sorted) cash = round2(cash + Number(e.amount));
  const resets = sorted.filter((e) => e.kind === 'reset').map((e) => Date.parse(e.created_at));
  const lastReset = resets.length ? Math.max(...resets) : -Infinity;
  const pos = {};
  for (const f of fills) {
    if (Date.parse(f.created_at) <= lastReset) continue;
    const sign = f.side === 'buy' || f.side === 'cover' ? 1 : -1;
    pos[f.symbol] =
      Math.round(((pos[f.symbol] || 0) + sign * Number(f.quantity)) * QTY_DP) / QTY_DP;
  }
  const holdings = Object.entries(pos)
    .filter(([, q]) => q !== 0)
    .map(([symbol, quantity]) => ({ symbol, quantity }))
    .sort((a, b) => a.symbol.localeCompare(b.symbol));
  return { cash, holdings };
}
