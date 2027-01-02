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
import {
  evaluateOrder,
  maxDrawdown,
  ORDER_ERRORS,
  parseOrderRequest,
  totalReturnPct,
  valueAccount,
} from './engine.js';
import { describeRules } from './rules.js';
import { gamePhase, PHASE_LABEL, tradingOpen } from './phase.js';
import { marketStatus, MARKET_STATUS_COPY, tradingDayKey } from './market-calendar.js';
import { rankStandings, ranksOf } from './leaderboard.js';
import { competitionPrices, competitionQuote, priceMap } from './pricing.js';
import { isGameHost, isMissingSchema, NOT_ENABLED } from './access.js';
import { ENTRY } from './entry-copy.js';
import { freshGame } from './service-games.js';
import { searchSecurities } from './security-search.js';
import { cacheGetOrSet } from '@/lib/cache';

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
  if (!/^[0-9a-f-]{36}$/i.test(String(id || '')))
    return { status: 404, body: { error: 'Game not found.' } };
  const { data: found, error } = await db
    .from('hosted_competitions')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`game: ${error.message}`);
  }
  if (!found || found.status === 'draft')
    return { status: 404, body: { error: 'Game not found.' } };
  const game = await freshGame(db, found);
  const { data: participant } = await db
    .from('hosted_competition_participants')
    .select('id, status, display_name, hide_holdings, created_at')
    .eq('competition_id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!participant)
    return { status: 403, body: { error: 'You have not joined this game.', code: 'not_joined' } };
  if (participant.status !== 'approved') {
    const why = ENTRY[participant.status] || ENTRY.pending;
    return { status: 403, body: { error: why.title, detail: why.text, code: participant.status } };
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
  const { data } = await db
    .from('hosted_competition_holdings')
    .select('*')
    .eq('participant_id', participantId);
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
  const { quotes, delayed } = await competitionPrices(
    db,
    holdings.map((h) => h.symbol),
  );
  const value = valueAccount({ cash: num(account.cash), holdings, prices: priceMap(quotes) });

  const [
    { data: orders },
    { data: fills },
    { data: valuations },
    { data: announcements },
    { data: ledger },
  ] = await Promise.all([
    db
      .from('hosted_competition_orders')
      .select(
        'id, symbol, side, order_type, quantity, limit_price, stop_price, status, reject_reason, created_at, filled_at, thesis_note',
      )
      .eq('participant_id', participant.id)
      .order('created_at', { ascending: false })
      .limit(100),
    db
      .from('hosted_competition_fills')
      .select(
        'id, order_id, symbol, side, quantity, price, gross, commission, cash_after, created_at, trading_day',
      )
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
  const standings = phase === 'practice' ? null : await liveStandings(db, game).catch(() => null);
  const mine = standings?.rows.find((r) => r.participantId === participant.id) || null;
  const since =
    phase !== 'practice' && game.trading_starts_at
      ? tradingDayKey(new Date(game.trading_starts_at))
      : '';
  return {
    status: 200,
    body: {
      standing: mine
        ? {
            rank: mine.rank,
            tied: mine.tied,
            of: standings.rows.filter((r) => r.rank).length,
            players: standings.rows.length,
            minTrades: rules.minTradesToRank,
            trades: mine.trades,
          }
        : null,
      game: {
        id: game.id,
        timeZone: game.time_zone,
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
        priceAt: quotes[p.symbol]?.quoteAt
          ? new Date(quotes[p.symbol].quoteAt).toISOString()
          : null,
        gain: Math.round((p.price - p.avgCost) * p.quantity * 100) / 100,
        openedTradingDay: p.openedTradingDay,
      })),
      orders: orders || [],
      fills: fills || [],
      ledger: ledger || [],
      equitySeries: (valuations || [])
        .filter((v) => v.as_of >= since)
        .map((v) => ({ date: v.as_of, equity: num(v.equity), returnPct: num(v.return_pct) })),
      announcements: announcements || [],
      tradesToday,
      canTrade: tradingOpen(game, now),
    },
  };
}

const DB_ERROR_CODES = [
  'trading_closed',
  'not_approved',
  'account_changed',
  'too_many_open',
  'no_resets_left',
  'insufficient_funds',
  'not_enough_shares',
  'not_enough_short',
  'cover_first',
  'sell_first',
  'no_account',
  'no_price',
  'bad_quantity',
];

function mapDbError(error) {
  const msg = String(error?.message || '');
  const code = DB_ERROR_CODES.find((c) => msg.includes(c));
  return code ? { status: 422, body: { error: ORDER_ERRORS[code], code } } : null;
}

/**
 * Place an order. The rules are checked against the account as it is now, and the
 * database fills it only if the account is still the same; when another order got
 * there first, everything is read and checked again.
 */
export async function placeOrder(db, user, id, body = {}, now = new Date()) {
  const order = parseOrderRequest(body);
  if (!order.clientRequestId)
    return { status: 400, body: { error: 'Missing request id. Reload and try again.' } };
  for (let attempt = 0; ; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const r = await tryOrder(db, user, id, order, now);
    if (r.body?.code !== 'account_changed' || attempt >= 3) return r;
  }
}

async function tryOrder(db, user, id, order, now) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const { game, participant, account } = got;
  if (!tradingOpen(game, now)) {
    return {
      status: 409,
      body: { error: 'Trading is not open in this competition right now.', code: 'trading_closed' },
    };
  }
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

  const { data, error } = await db.rpc('hosted_competition_place', {
    p_seen: account.updated_at,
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
            : 'Order placed. It fills after the market opens.',
    },
  };
}

export async function cancelOrder(db, user, id, orderId, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const { data, error } = await db
    .from('hosted_competition_orders')
    .update({
      status: 'cancelled',
      cancelled_at: now.toISOString(),
      reject_reason: 'cancelled_by_player',
    })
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
  if (!rules.resets)
    return { status: 403, body: { error: 'Portfolio resets are off in this game.' } };
  if (!tradingOpen(game, now))
    return { status: 409, body: { error: 'Resets are only allowed while the game runs.' } };
  if (account.resets_used >= rules.maxResets)
    return { status: 409, body: { error: 'You have used all your resets.' } };
  if (rules.resetCutoff && now.getTime() > Date.parse(rules.resetCutoff)) {
    return { status: 409, body: { error: 'The last day for resets has passed.' } };
  }
  const { data, error } = await db.rpc('hosted_competition_player_reset', {
    p_participant: participant.id,
    p_max: rules.maxResets,
  });
  if (error) {
    const mapped = mapDbError(error);
    if (mapped) return mapped;
    throw new Error(`reset: ${error.message}`);
  }
  return { status: 200, body: { result: data } };
}

/**
 * Live standings from the ledger-backed accounts, priced now. Visible to
 * players and hosts of the game, and to anyone for a public game. Shows
 * display names only. A player holding a stock with no live price gets a
 * `priceNote` ('delayed' or 'missing'), so a rank resting on one is marked.
 * Pass `quotes` to rank on prices already fetched (the after-close job).
 */
export async function computeStandings(db, game, { quotes: given = null, inputs = null } = {}) {
  const all = inputs || (await standingInputs(db, game.id));
  const inGame = all.filter((p) => p.status === 'approved');
  const outside = all
    .filter((p) => p.status !== 'approved')
    .map((p) => ({
      participantId: p.participant_id,
      displayName: p.display_name,
      status: p.status,
    }));
  const empty = {
    rows: [],
    outside,
    pricedAt: new Date().toISOString(),
    unpriced: [],
    delayed: [],
  };
  if (!inGame.length) return empty;
  const symbols = [...new Set(inGame.flatMap((p) => p.holdings.map((h) => h.symbol)))];
  const { quotes, delayed } = given
    ? { quotes: given, delayed: [] }
    : await competitionPrices(db, symbols);
  const late = new Set(delayed.map((d) => d.symbol));
  const prices = priceMap(quotes);
  const unpriced = new Set();
  const notes = {};
  const entries = inGame.map((p) => {
    const hs = p.holdings.map(mapHolding);
    const v = valueAccount({ cash: num(p.cash), holdings: hs, prices });
    v.unpriced.forEach((s) => unpriced.add(s));
    if (v.unpriced.length) notes[p.participant_id] = 'missing';
    else if (hs.some((h) => late.has(h.symbol))) notes[p.participant_id] = 'delayed';
    const series = p.equity.map(num);
    return {
      participantId: p.participant_id,
      displayName: p.display_name,
      equity: v.equity,
      startingCash: num(p.starting_cash),
      trades: num(p.trades),
      maxDrawdown: maxDrawdown([...series, v.equity]),
      historyDays: series.length,
    };
  });
  const { data: lastSnap } = await db
    .from('hosted_competition_standings')
    .select('rows')
    .eq('competition_id', game.id)
    .eq('kind', 'provisional')
    .order('as_of', { ascending: false })
    .limit(1)
    .maybeSingle();
  return {
    ...empty,
    rows: rankStandings(entries, game.rules, ranksOf(lastSnap?.rows)).map((r) => ({
      ...r,
      ...(notes[r.participantId] ? { priceNote: notes[r.participantId] } : {}),
    })),
    unpriced: [...unpriced],
    delayed,
  };
}

/** Everything a ranking needs, one row per participant (the database counts, so no row limit applies). */
export async function standingInputs(db, gameId) {
  const { data, error } = await db.rpc('hosted_competition_standing_inputs', {
    p_competition: gameId,
  });
  if (error) throw new Error(`standings: ${error.message}`);
  return data || [];
}

/** Live standings, worked out once for everyone who looks within half a minute. */
export function liveStandings(db, game) {
  return cacheGetOrSet(
    `hosted-competitions:standings:${game.id}`,
    30,
    () => computeStandings(db, game),
    { memTtlSeconds: 15 },
  );
}

export async function getLeaderboard(db, user, id, now = new Date()) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || '')))
    return { status: 404, body: { error: 'Game not found.' } };
  const { data: found, error } = await db
    .from('hosted_competitions')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return NOT_ENABLED;
    throw new Error(`leaderboard game: ${error.message}`);
  }
  const game = found && (await freshGame(db, found));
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
  if (!allowed)
    return { status: 403, body: { error: 'Standings are visible to players of this game.' } };

  const phase = gamePhase(game, now);
  const mark = (rows) => rows.map((r) => ({ ...r, me: r.participantId === me }));
  const measure = 'Total return on starting cash';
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
        body: {
          kind: 'final',
          asOf: final.as_of,
          pricedAt: final.created_at,
          rows: mark(final.rows.filter((r) => !r.status)),
          outside: final.rows.filter((r) => r.status),
          measure,
        },
      };
    }
  }
  /* Before trading starts there is nothing to rank: practice does not count. */
  const started = ['trading', 'ended'].includes(phase);
  const live = await liveStandings(db, game);
  return {
    status: 200,
    body: {
      kind: started ? 'provisional' : 'before',
      phase,
      pricedAt: live.pricedAt,
      unpriced: started ? live.unpriced : [],
      delayed: started ? live.delayed : [],
      rows: mark(
        started
          ? live.rows
          : live.rows
              .map((r) => ({
                participantId: r.participantId,
                displayName: r.displayName,
                rank: null,
                eligible: true,
              }))
              .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      ),
      outside: live.outside,
      measure,
    },
  };
}

/** Find a stock or ETF by name or ticker, for the ticket. Players of the competition only. */
export async function searchForPlayer(db, user, id, query) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  return { status: 200, body: { results: await searchSecurities(query) } };
}

/**
 * A quote for the trade ticket, for a player in the game (the desk's own
 * stock lookup, so competition-only accounts never need the research pages).
 */
export async function quoteForPlayer(db, user, id, symbol, now = new Date()) {
  const got = await loadPlayer(db, user, id);
  if (!got.game) return got;
  const sym = String(symbol || '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z][A-Z0-9.]{0,9}$/.test(sym))
    return { status: 400, body: { error: ORDER_ERRORS.bad_symbol } };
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
