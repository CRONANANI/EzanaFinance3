/**
 * Hosted competitions: the player's trading desk, orders, resets and the
 * leaderboard. Server only. Handlers return { status, body }.
 *
 * Orders: the client sends symbol, side, size, order type (and a limit or
 * stop price for those orders). The server quotes the price, checks the
 * game's rules (engine.evaluateOrder) and executes in one database
 * transaction (hosted_competition_execute), which re-checks cash and holdings
 * under a row lock. A repeated clientRequestId returns the first result.
 */
import { evaluateOrder, maxDrawdown, ORDER_ERRORS, parseOrderRequest, totalReturnPct, valueAccount } from './engine.js';
import { describeRules } from './rules.js';
import { gamePhase, PHASE_LABEL, tradingOpen } from './phase.js';
import { marketStatus, MARKET_STATUS_COPY, tradingDayKey } from './market-calendar.js';
import { rankStandings, ranksOf } from './leaderboard.js';
import { competitionPrices, competitionQuote, priceMap } from './pricing.js';
import { isGameHost, isMissingSchema, NOT_ENABLED } from './access.js';

const num = (v) => Number(v ?? 0);

function mapHolding(h) {
  return {
    symbol: h.symbol,
    quantity: num(h.quantity),
    avgCost: num(h.avg_cost),
    openedTradingDay: h.opened_trading_day,
  };
}

/** The caller's approved entry and account in a game, with the game. */
async function loadPlayer(db, user, id) {
  if (!user?.id) return { status: 401, body: { error: 'Sign in first.' } };
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return { status: 404, body: { error: 'Game not found.' } };
  const { data: game, error } = await db.from('hosted_competitions').select('*').eq('id', id).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`game: ${error.message}`);
  }
  if (!game || game.status === 'draft') return { status: 404, body: { error: 'Game not found.' } };
  const { data: participant } = await db
    .from('hosted_competition_participants')
    .select('id, status, display_name, hide_holdings, created_at')
    .eq('competition_id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!participant) return { status: 403, body: { error: 'You have not joined this game.', code: 'not_joined' } };
  if (participant.status !== 'approved') {
    return { status: 403, body: { error: 'Your entry is waiting for the host to approve it.', code: participant.status } };
  }
  const { data: account } = await db
    .from('hosted_competition_accounts')
    .select('*')
    .eq('participant_id', participant.id)
    .maybeSingle();
  if (!account) return { status: 409, body: { error: ORDER_ERRORS.no_account } };
  return { game, participant, account };
}

async function holdingsOf(db, participantId) {
  const { data } = await db.from('hosted_competition_holdings').select('*').eq('participant_id', participantId);
  return (data || []).map(mapHolding);
}

async function todayFillsOf(db, participantId, day) {
  const { data } = await db
    .from('hosted_competition_fills')
    .select('symbol, side')
    .eq('participant_id', participantId)
    .eq('trading_day', day);
  return data || [];
}

export async function getDesk(db, user, id, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const { game, participant, account } = got;
  const holdings = await holdingsOf(db, participant.id);
  const { quotes, delayed } = await competitionPrices(db, holdings.map((h) => h.symbol));
  const value = valueAccount({ cash: num(account.cash), holdings, prices: priceMap(quotes) });

  const [{ data: orders }, { data: fills }, { data: valuations }, { data: announcements }, { data: ledger }] =
    await Promise.all([
      db
        .from('hosted_competition_orders')
        .select('id, symbol, side, order_type, quantity, limit_price, stop_price, status, reject_reason, created_at, filled_at, thesis_note')
        .eq('participant_id', participant.id)
        .order('created_at', { ascending: false })
        .limit(100),
      db
        .from('hosted_competition_fills')
        .select('id, order_id, symbol, side, quantity, price, gross, commission, cash_after, created_at, trading_day')
        .eq('participant_id', participant.id)
        .order('created_at', { ascending: false })
        .limit(100),
      db
        .from('hosted_competition_valuations')
        .select('as_of, equity, return_pct')
        .eq('participant_id', participant.id)
        .order('as_of', { ascending: true })
        .limit(400),
      db
        .from('hosted_competition_announcements')
        .select('id, kind, body, created_at')
        .eq('competition_id', id)
        .order('created_at', { ascending: false })
        .limit(20),
      db
        .from('hosted_competition_cash_ledger')
        .select('id, kind, amount, balance_after, created_at')
        .eq('participant_id', participant.id)
        .order('id', { ascending: false })
        .limit(100),
    ]);

  const day = tradingDayKey(now);
  const tradesToday = (fills || []).filter((f) => f.trading_day === day).length;
  const market = marketStatus(now);
  const phase = gamePhase(game, now);
  const rules = game.rules;
  return {
    status: 200,
    body: {
      game: {
        id: game.id,
        slug: game.slug,
        name: game.name,
        phase,
        phaseLabel: PHASE_LABEL[phase],
        tradingStartsAt: game.trading_starts_at,
        tradingEndsAt: game.trading_ends_at,
        rules,
        ruleLines: describeRules(rules),
      },
      market: { ...market, label: MARKET_STATUS_COPY[market.reason] },
      participant: { id: participant.id, displayName: participant.display_name },
      account: {
        startingCash: num(account.starting_cash),
        cash: value.cash,
        longValue: value.longValue,
        shortValue: value.shortValue,
        equity: value.equity,
        returnPct: totalReturnPct(value.equity, account.starting_cash),
        resetsUsed: account.resets_used,
        buyingPower: rules.margin
          ? Math.max(0, value.cash + (rules.marginBorrowPct / 100) * num(account.starting_cash))
          : Math.max(0, value.cash),
        unpriced: value.unpriced,
        delayed,
      },
      holdings: value.positions.map((p) => ({
        symbol: p.symbol,
        quantity: p.quantity,
        avgCost: p.avgCost,
        price: p.price,
        value: p.value,
        name: quotes[p.symbol]?.name || null,
        priceState: quotes[p.symbol]?.state || 'missing',
        priceAt: quotes[p.symbol]?.quoteAt ? new Date(quotes[p.symbol].quoteAt).toISOString() : null,
        gain: Math.round((p.price - p.avgCost) * p.quantity * 100) / 100,
        openedTradingDay: p.openedTradingDay,
      })),
      orders: orders || [],
      fills: fills || [],
      ledger: ledger || [],
      equitySeries: (valuations || []).map((v) => ({ date: v.as_of, equity: num(v.equity), returnPct: num(v.return_pct) })),
      announcements: announcements || [],
      tradesToday,
      canTrade: tradingOpen(game, now),
    },
  };
}

const DB_ERROR_CODES = ['insufficient_funds', 'not_enough_shares', 'not_enough_short', 'cover_first', 'sell_first', 'no_account', 'no_price', 'bad_quantity'];

function mapDbError(error) {
  const msg = String(error?.message || '');
  const code = DB_ERROR_CODES.find((c) => msg.includes(c));
  return code ? { status: 422, body: { error: ORDER_ERRORS[code], code } } : null;
}

export async function placeOrder(db, user, id, body = {}, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const { game, participant, account } = got;
  if (!tradingOpen(game, now)) {
    return { status: 409, body: { error: 'Trading is not open in this game right now.' } };
  }
  const order = parseOrderRequest(body);
  if (!order.clientRequestId) return { status: 400, body: { error: 'Missing request id. Reload and try again.' } };

  const holdings = await holdingsOf(db, participant.id);
  const others = holdings.map((h) => h.symbol).filter((s) => s !== order.symbol);
  const [quote, { quotes: otherQuotes }, todayFills] = await Promise.all([
    competitionQuote(order.symbol),
    competitionPrices(db, others),
    todayFillsOf(db, participant.id, tradingDayKey(now)),
  ]);

  const verdict = evaluateOrder({
    rules: game.rules,
    account: { cash: num(account.cash), startingCash: num(account.starting_cash) },
    holdings,
    prices: priceMap(otherQuotes),
    order,
    quote,
    todayFills,
    now,
  });
  if (!verdict.ok) return { status: 422, body: { error: verdict.message, code: verdict.code } };

  const { data, error } = await db.rpc('hosted_competition_execute', {
    p_participant: participant.id,
    p_client_request_id: order.clientRequestId,
    p_symbol: order.symbol,
    p_side: order.side,
    p_order_type: order.orderType,
    p_quantity: verdict.quantity,
    p_price: verdict.fillNow ? verdict.price : null,
    p_quote_at: verdict.quoteAt,
    p_commission: verdict.fillNow ? verdict.commission : 0,
    p_rule_version: game.rules_version,
    p_min_cash: verdict.minCash,
    p_trading_day: verdict.tradingDay,
    p_fill: verdict.fillNow,
    p_limit_price: order.limitPrice,
    p_stop_price: order.stopPrice,
    p_thesis_note: order.thesisNote,
  });
  if (error) {
    const mapped = mapDbError(error);
    if (mapped) return mapped;
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`execute: ${error.message}`);
  }
  return {
    status: data?.replayed ? 200 : 201,
    body: {
      result: data,
      filled: data?.status === 'filled',
      message:
        data?.status === 'filled'
          ? `${order.side === 'buy' || order.side === 'cover' ? 'Bought' : 'Sold'} ${verdict.quantity} ${order.symbol} at $${verdict.price.toFixed(2)}.`
          : verdict.restingReason === 'not_triggered'
            ? `Order placed. It fills when ${order.symbol} reaches your ${order.orderType} price.`
            : 'Order placed. It fills at the next market open.',
    },
  };
}

export async function cancelOrder(db, user, id, orderId, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const { data, error } = await db
    .from('hosted_competition_orders')
    .update({ status: 'cancelled', cancelled_at: now.toISOString(), reject_reason: 'cancelled_by_player' })
    .eq('id', orderId)
    .eq('participant_id', got.participant.id)
    .eq('status', 'open')
    .select('id')
    .maybeSingle();
  if (error) throw new Error(`cancel: ${error.message}`);
  if (!data) return { status: 404, body: { error: 'No open order to cancel.' } };
  return { status: 200, body: { cancelled: data.id } };
}

export async function resetPortfolio(db, user, id, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const { game, participant, account } = got;
  const rules = game.rules;
  if (!rules.resets) return { status: 403, body: { error: 'Portfolio resets are off in this game.' } };
  if (!tradingOpen(game, now)) return { status: 409, body: { error: 'Resets are only allowed while the game runs.' } };
  if (account.resets_used >= rules.maxResets) return { status: 409, body: { error: 'You have used all your resets.' } };
  if (rules.resetCutoff && now.getTime() > Date.parse(rules.resetCutoff)) {
    return { status: 409, body: { error: 'The last day for resets has passed.' } };
  }
  const { data, error } = await db.rpc('hosted_competition_reset', {
    p_participant: participant.id,
    p_ref: `player-${account.resets_used + 1}`,
  });
  if (error) throw new Error(`reset: ${error.message}`);
  return { status: 200, body: { result: data } };
}

/**
 * Live standings from the ledger-backed accounts, priced now. Visible to
 * players and hosts of the game, and to anyone for a public game. Shows
 * display names only. A player holding a stock with no live price gets a
 * `priceNote` ('delayed' or 'missing'), so a rank resting on one is marked.
 * Pass `quotes` to rank on prices already fetched (the after-close job).
 */
export async function computeStandings(db, game, { quotes: given = null } = {}) {
  const { data: parts } = await db
    .from('hosted_competition_participants')
    .select('id, display_name')
    .eq('competition_id', game.id)
    .eq('status', 'approved');
  const ids = (parts || []).map((p) => p.id);
  if (!ids.length) return { rows: [], pricedAt: new Date().toISOString(), unpriced: [], delayed: [] };
  const [{ data: accounts }, { data: holdings }, { data: fills }, { data: vals }, { data: lastSnap }] = await Promise.all([
    db.from('hosted_competition_accounts').select('participant_id, cash, starting_cash').in('participant_id', ids),
    db.from('hosted_competition_holdings').select('participant_id, symbol, quantity, avg_cost').in('participant_id', ids),
    db.from('hosted_competition_fills').select('participant_id').in('participant_id', ids),
    db.from('hosted_competition_valuations').select('participant_id, as_of, equity').in('participant_id', ids).order('as_of'),
    db
      .from('hosted_competition_standings')
      .select('rows')
      .eq('competition_id', game.id)
      .eq('kind', 'provisional')
      .order('as_of', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const symbols = [...new Set((holdings || []).map((h) => h.symbol))];
  const { quotes, delayed } = given ? { quotes: given, delayed: [] } : await competitionPrices(db, symbols);
  const late = new Set(delayed.map((d) => d.symbol));
  const prices = priceMap(quotes);
  const trades = {};
  for (const f of fills || []) trades[f.participant_id] = (trades[f.participant_id] || 0) + 1;
  const series = {};
  for (const v of vals || []) (series[v.participant_id] = series[v.participant_id] || []).push(num(v.equity));
  const unpriced = new Set();
  const notes = {};
  const entries = (parts || []).map((p) => {
    const acct = (accounts || []).find((a) => a.participant_id === p.id);
    const hs = (holdings || []).filter((h) => h.participant_id === p.id).map(mapHolding);
    const v = valueAccount({ cash: num(acct?.cash), holdings: hs, prices });
    v.unpriced.forEach((s) => unpriced.add(s));
    if (v.unpriced.length) notes[p.id] = 'missing';
    else if (hs.some((h) => late.has(h.symbol))) notes[p.id] = 'delayed';
    return {
      participantId: p.id,
      displayName: p.display_name,
      equity: v.equity,
      startingCash: num(acct?.starting_cash),
      trades: trades[p.id] || 0,
      maxDrawdown: maxDrawdown([...(series[p.id] || []), v.equity]),
      historyDays: (series[p.id] || []).length,
    };
  });
  return {
    rows: rankStandings(entries, game.rules, ranksOf(lastSnap?.rows)).map((r) => ({
      ...r,
      ...(notes[r.participantId] ? { priceNote: notes[r.participantId] } : {}),
    })),
    pricedAt: new Date().toISOString(),
    unpriced: [...unpriced],
    delayed,
  };
}

export async function getLeaderboard(db, user, id, now = new Date()) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return { status: 404, body: { error: 'Game not found.' } };
  const { data: game, error } = await db.from('hosted_competitions').select('*').eq('id', id).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`leaderboard game: ${error.message}`);
  }
  if (!game || game.status === 'draft') return { status: 404, body: { error: 'Game not found.' } };
  let allowed = game.visibility === 'public';
  let me = null;
  if (user?.id) {
    if (await isGameHost(db, game, user.id)) allowed = true;
    const { data: p } = await db
      .from('hosted_competition_participants')
      .select('id, status')
      .eq('competition_id', id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (p?.status === 'approved') {
      allowed = true;
      me = p.id;
    }
  }
  if (!allowed) return { status: 403, body: { error: 'Standings are visible to players of this game.' } };

  const phase = gamePhase(game, now);
  if (phase === 'finalized') {
    const { data: final } = await db
      .from('hosted_competition_standings')
      .select('as_of, rows, created_at')
      .eq('competition_id', id)
      .eq('kind', 'final')
      .order('as_of', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (final) {
      return {
        status: 200,
        body: { kind: 'final', asOf: final.as_of, rows: final.rows.map((r) => ({ ...r, me: r.participantId === me })), measure: 'Total return on starting cash' },
      };
    }
  }
  const live = await computeStandings(db, game);
  return {
    status: 200,
    body: {
      kind: 'provisional',
      pricedAt: live.pricedAt,
      unpriced: live.unpriced,
      delayed: live.delayed,
      rows: live.rows.map((r) => ({ ...r, me: r.participantId === me })),
      measure: 'Total return on starting cash',
    },
  };
}

/**
 * A quote for the trade ticket, for a player in the game (the desk's own
 * stock lookup, so competition-only accounts never need the research pages).
 */
export async function quoteForPlayer(db, user, id, symbol, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const sym = String(symbol || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.]{0,9}$/.test(sym)) return { status: 400, body: { error: ORDER_ERRORS.bad_symbol } };
  const q = await competitionQuote(sym);
  if (!q) return { status: 404, body: { error: ORDER_ERRORS.no_price } };
  const market = marketStatus(now);
  return {
    status: 200,
    body: {
      symbol: q.symbol,
      name: q.name,
      price: q.price,
      previousClose: q.previousClose,
      exchange: q.exchange,
      quoteAt: q.quoteAt ? new Date(q.quoteAt).toISOString() : null,
      market: { ...market, label: MARKET_STATUS_COPY[market.reason] },
    },
  };
}
