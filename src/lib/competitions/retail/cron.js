/**
 * Hosted competitions scheduler, run every 3 hours by the cron dispatcher (the
 * platform's limit for scheduled jobs). Server only. Each step can be repeated.
 *
 * Nothing a participant sees waits for it: the start and end of trading are applied
 * by the first request that comes (service-games.js, freshGame), and resting orders
 * are also checked when someone opens their desk (tickGame, at most every 5 minutes).
 *
 *   1. Lifecycle, for competitions nobody opened.
 *   2. Resting orders, during market hours.
 *   3. After the close: interest and borrow fees, a valuation per account (with the
 *      positions and prices used), the day's standings and the integrity findings.
 *      When a held stock has no live price the day is held, not guessed, and tried
 *      again until the next open.
 *   4. Reconciliation: each account's cash must equal the sum of its ledger.
 *   5. Results (results.js). Never touches Elo.
 *   6. Reminders that are due, and whatever is left in the outbox.
 */
import { evaluateOrder, totalReturnPct, valueAccount } from './engine.js';
import {
  calendarCovers,
  lastTradingDay,
  marketStatus,
  nextTradingDay,
  tradingDayKey,
} from './market-calendar.js';
import { competitionPrices, liveOnly, priceMap } from './pricing.js';
import { computeStandings, standingInputs } from './service-trading.js';
import { isMissingSchema } from './access.js';
import { tradingOpen } from './phase.js';
import { audit } from './service-games.js';
import { finalDayOf, finalizeGame, rankPayload } from './results.js';
import { approvedUsers, drainMessages, enqueue } from './messages.js';
import { lockstepFlags } from './integrity.js';

const num = (v) => Number(v ?? 0);

async function lifecycle(db, now, report) {
  const nowIso = now.toISOString();
  const due = async (status, column) => {
    const { data } = await db
      .from('hosted_competitions')
      .select('id')
      .eq('status', status)
      .lte(column, nowIso);
    return data || [];
  };
  const ids = new Set(
    [
      ...(await due('published', 'trading_starts_at')),
      ...(await due('active', 'trading_ends_at')),
    ].map((g) => g.id),
  );
  for (const id of ids) {
    const { data, error } = await db.rpc('hosted_competition_advance', { p_competition: id });
    if (error) report.errors.push(`advance ${id}: ${error.message}`);
    if (data?.started) report.started += 1;
    if (data?.ended) report.ended += 1;
  }
}

/** Re-check resting orders against fresh prices, in every competition or in one. */
async function processOpenOrders(
  db,
  now,
  report,
  { gameId = null, limit = 500, deadline = Infinity } = {},
) {
  if (!marketStatus(now).open) return;
  let q = db.from('hosted_competition_orders').select('*').eq('status', 'open');
  if (gameId) q = q.eq('competition_id', gameId);
  const { data: orders } = await q.order('created_at').limit(limit);
  if (!orders?.length) return;
  const gameIds = [...new Set(orders.map((o) => o.competition_id))];
  const { data: games } = await db.from('hosted_competitions').select('*').in('id', gameIds);
  const gameById = Object.fromEntries((games || []).map((g) => [g.id, g]));
  /* Every symbol this pass needs, once: the orders' and their owners' holdings. */
  const owners = [...new Set(orders.map((o) => o.participant_id))];
  const held = [];
  for (let i = 0; i < owners.length; i += 100) {
    const { data } = await db
      .from('hosted_competition_holdings')
      .select('symbol')
      .in('participant_id', owners.slice(i, i + 100));
    held.push(...(data || []));
  }
  const { quotes, unpriced, refusals } = await competitionPrices(db, [
    ...new Set([...orders, ...held].map((x) => x.symbol)),
  ]);
  notePrices(report, unpriced, refusals);
  const day = tradingDayKey(now);

  for (const o of orders) {
    if (Date.now() > deadline) return;
    const game = gameById[o.competition_id];
    if (!game || !tradingOpen(game, now)) continue;
    const [{ data: account }, { data: hs }, { data: todays }] = await Promise.all([
      db
        .from('hosted_competition_accounts')
        .select('*')
        .eq('participant_id', o.participant_id)
        .maybeSingle(),
      db.from('hosted_competition_holdings').select('*').eq('participant_id', o.participant_id),
      db
        .from('hosted_competition_fills')
        .select('symbol, side')
        .eq('participant_id', o.participant_id)
        .eq('trading_day', day),
    ]);
    if (!account) continue;
    const holdings = (hs || []).map((h) => ({
      symbol: h.symbol,
      quantity: num(h.quantity),
      avgCost: num(h.avg_cost),
      openedTradingDay: h.opened_trading_day,
    }));
    const verdict = evaluateOrder({
      rules: game.rules,
      account: { cash: num(account.cash), startingCash: num(account.starting_cash) },
      holdings,
      prices: priceMap(quotes),
      order: {
        symbol: o.symbol,
        side: o.side,
        orderType: o.order_type,
        quantity: num(o.quantity),
        amount: null,
        limitPrice: o.limit_price != null ? num(o.limit_price) : null,
        stopPrice: o.stop_price != null ? num(o.stop_price) : null,
      },
      quote: liveOnly(quotes[o.symbol]),
      todayFills: todays || [],
      now,
      resting: true,
    });
    if (!verdict.ok) {
      /* A rule that now fails (cash, limits) rejects the order; a missing or stale quote waits. */
      if (['no_price', 'stale_quote'].includes(verdict.code)) continue;
      await db
        .from('hosted_competition_orders')
        .update({
          status: 'rejected',
          reject_reason: verdict.code,
          cancelled_at: now.toISOString(),
        })
        .eq('id', o.id)
        .eq('status', 'open');
      report.rejected += 1;
      continue;
    }
    if (!verdict.fillNow) continue;
    const { data, error } = await db.rpc('hosted_competition_fill_checked', {
      p_seen: account.updated_at,
      p_order: o.id,
      p_price: verdict.price,
      p_quote_at: verdict.quoteAt,
      p_commission: verdict.commission,
      p_min_cash: verdict.minCash,
      p_trading_day: verdict.tradingDay,
    });
    /* The account moved, or trading closed, between the check and the fill: the next pass decides. */
    if (error && /account_changed|trading_closed|not_approved/.test(error.message)) continue;
    if (error) report.errors.push(`fill ${o.id}: ${error.message}`);
    else if (data?.status === 'filled') report.filled += 1;
    else if (data?.status === 'rejected') report.rejected += 1;
  }
}

export const TICK_MS = 5 * 60 * 1000;
/**
 * Resting orders of one competition, when a participant opens the desk. One visitor
 * every five minutes does it for everyone. Never fails the page.
 */
export async function tickGame(db, gameId, now = new Date()) {
  if (!marketStatus(now).open) return null;
  try {
    const { data: any } = await db
      .from('hosted_competition_orders')
      .select('id')
      .eq('competition_id', gameId)
      .eq('status', 'open')
      .limit(1);
    if (!any?.length) return null;
    const before = new Date(now.getTime() - TICK_MS).toISOString();
    const { data: mine } = await db
      .from('hosted_competitions')
      .update({ last_tick_at: now.toISOString() })
      .eq('id', gameId)
      .or(`last_tick_at.is.null,last_tick_at.lt.${before}`)
      .select('id');
    if (!mine?.length) return null;
    const report = { filled: 0, rejected: 0, errors: [] };
    await processOpenOrders(db, now, report, { gameId, limit: 60, deadline: Date.now() + 8000 });
    return report;
  } catch (err) {
    console.error('[hosted-competitions] tick:', err?.message || err);
    return null;
  }
}

/** Put a provider refusal or a missing price in the run log (ingest_runs shows it as partial). */
function notePrices(report, unpriced, refusals) {
  for (const r of refusals) {
    const line = `prices: ${r.source} ${r.reason}`;
    if (!report.errors.includes(line)) report.errors.push(line);
  }
  if (unpriced.length) report.errors.push(`no price: ${unpriced.slice(0, 20).join(', ')}`);
}

/** Minutes after the close before a price is taken as the closing price: the closing auction, and a feed that runs late. */
const SETTLE_AFTER = 20;

/** The trading day whose close can be settled now: today after the close, or the last one until the next open. */
export function settlingDay(now) {
  const { open, day, reason, sinceClose } = marketStatus(now);
  if (reason === 'after_close' && sinceClose < SETTLE_AFTER) return null;
  if (open || reason === 'unknown_calendar') return null;
  if (reason === 'after_close') return day;
  const before = new Date(now.getTime() - (reason === 'pre_market' ? 86400000 : 0));
  return lastTradingDay(tradingDayKey(before));
}

/** After the close: interest, valuations, standings, findings, reconciliation. Once per game per day. */
async function endOfDay(db, now, report, deadline) {
  const day = settlingDay(now);
  if (!day || !calendarCovers(day)) return;
  const today = marketStatus(now).reason === 'after_close';
  const { data: games } = await db
    .from('hosted_competitions')
    .select('*')
    .in('status', ['active', 'ended']);
  for (const game of games || []) {
    if (Date.now() > deadline) return;
    if (day < tradingDayKey(new Date(game.trading_starts_at))) continue;
    /* An ended game settles once, on its own last trading day. */
    if (game.status === 'ended' && finalDayOf(game) !== day) continue;
    const { data: done } = await db
      .from('hosted_competition_standings')
      .select('id')
      .eq('competition_id', game.id)
      .eq('as_of', day)
      .eq('kind', 'provisional')
      .maybeSingle();
    if (done) continue;
    const rules = game.rules || {};
    if (
      (rules.margin && rules.marginRatePct > 0) ||
      (rules.shortSelling && rules.borrowFeePct > 0)
    ) {
      const { error } = await db.rpc('hosted_competition_accrue_daily', {
        p_competition: game.id,
        p_day: day,
        p_margin_rate_annual: rules.margin ? rules.marginRatePct / 100 : 0,
        p_borrow_fee_annual: rules.shortSelling ? rules.borrowFeePct / 100 : 0,
      });
      if (error) report.errors.push(`accrue ${game.id}: ${error.message}`);
    }
    const inputs = await standingInputs(db, game.id);
    const people = inputs.filter((p) => p.status === 'approved');
    const symbols = [...new Set(people.flatMap((p) => p.holdings.map((h) => h.symbol)))];
    const { quotes, delayed, unpriced, refusals } = await competitionPrices(db, symbols);
    notePrices(report, unpriced, refusals);
    /* No held stock priced today means the provider is repeating an old day.
       One stock without a trade today is normal and keeps its last price.
       The next morning, a price from before the open would belong to the next day. */
    const days = Object.values(quotes).map((q) => tradingDayKey(new Date(q.quoteAt)));
    const wrongDay =
      days.length > 0 && (!days.some((d) => d === day) || (!today && days.some((d) => d > day)));
    if (wrongDay) report.errors.push('prices: none from today');
    if (delayed.length || unpriced.length || wrongDay) {
      await holdDay(db, game.id, day, { delayed, unpriced });
      report.held += 1;
      continue;
    }
    const prices = priceMap(quotes);
    const pricedAt = new Date().toISOString();
    const rows = people.map((p) => {
      const hs = p.holdings.map((h) => ({
        symbol: h.symbol,
        quantity: num(h.quantity),
        avgCost: num(h.avg_cost),
      }));
      const v = valueAccount({ cash: num(p.cash), holdings: hs, prices });
      return {
        participant_id: p.participant_id,
        competition_id: game.id,
        as_of: day,
        cash: v.cash,
        long_value: v.longValue,
        short_value: v.shortValue,
        equity: v.equity,
        return_pct: totalReturnPct(v.equity, p.starting_cash),
        priced_at: pricedAt,
        positions: v.positions.map((x) => ({
          symbol: x.symbol,
          quantity: x.quantity,
          price: x.price,
          priced: !v.unpriced.includes(x.symbol),
        })),
      };
    });
    const standings = await computeStandings(db, game, { quotes, inputs });
    let failed = null;
    for (let i = 0; i < rows.length && !failed; i += 500) {
      const { error } = await db
        .from('hosted_competition_valuations')
        .upsert(rows.slice(i, i + 500), { onConflict: 'participant_id,as_of' });
      failed = error;
    }
    /* No standings without their valuations: the next run does the day again. */
    if (failed) {
      report.errors.push(`valuations ${game.id}: ${failed.message}`);
      continue;
    }
    report.valued += rows.length;
    const { data: bad } = await db.rpc('hosted_competition_mismatches', { p_competition: game.id });
    for (const m of bad || []) {
      await audit(db, game.id, null, 'reconciliation_mismatch', {
        participantId: m.participant_id,
        cash: num(m.cash),
        ledger: num(m.ledger),
      });
      report.mismatches += 1;
    }
    await findings(db, game, day, quotes, people);
    const { error: sErr } = await db
      .from('hosted_competition_standings')
      .upsert(
        { competition_id: game.id, as_of: day, kind: 'provisional', rows: standings.rows },
        { onConflict: 'competition_id,as_of,kind' },
      );
    if (sErr) {
      report.errors.push(`standings ${game.id}: ${sErr.message}`);
      continue;
    }
    if (game.weekly_summary && game.status === 'active' && lastDayOfWeek(day)) {
      const byId = Object.fromEntries(standings.rows.map((r) => [r.participantId, r]));
      const users = await approvedUsers(db, game.id);
      await enqueue(
        db,
        game.id,
        users.map((u) => ({
          userId: u.user_id,
          kind: 'weekly',
          ref: day,
          payload: rankPayload(byId[u.id], standings.rows),
        })),
      );
    }
  }
}

const lastDayOfWeek = (day) => {
  const next = nextTradingDay(day);
  return (
    !next || new Date(`${next}T12:00:00Z`).getUTCDay() <= new Date(`${day}T12:00:00Z`).getUTCDay()
  );
};

/** Things a person should look at. Each is written once and never acts by itself. */
async function findings(db, game, day, quotes, people) {
  const rows = [];
  /* A price that halves or doubles overnight is more often a stock split than a result. */
  for (const q of Object.values(quotes)) {
    const ratio = q.previousClose > 0 ? q.price / q.previousClose : 1;
    if (ratio < 0.55 || ratio > 1.8)
      rows.push({
        kind: 'stale_price_fill',
        severity: 'high',
        details: {
          key: `jump:${q.symbol}:${day}`,
          symbol: q.symbol,
          note: `${q.symbol} moved from $${q.previousClose} to $${q.price} in one day. Check whether the stock was split: splits are not applied to holdings.`,
        },
      });
  }
  const names = Object.fromEntries(people.map((p) => [p.participant_id, p.display_name]));
  const fills = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await db
      .from('hosted_competition_fills')
      .select('participant_id, symbol, side, trading_day')
      .eq('competition_id', game.id)
      .gte('created_at', game.trading_starts_at)
      .order('id')
      .range(from, from + 999);
    fills.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  for (const f of lockstepFlags(
    fills.filter((x) => names[x.participant_id]),
    names,
  ))
    rows.push({
      kind: 'mirrored_trades',
      severity: 'medium',
      details: {
        key: `pair:${f.ids.join(':')}`,
        players: f.players,
        participantIds: f.ids,
        shared: f.shared,
        note: f.note,
      },
    });
  if (!rows.length) return;
  const { data: known } = await db
    .from('hosted_competition_integrity_flags')
    .select('details')
    .eq('competition_id', game.id);
  const seen = new Set((known || []).map((k) => k.details?.key));
  const fresh = rows
    .filter((r) => !seen.has(r.details.key))
    .map((r) => ({ ...r, competition_id: game.id }));
  if (fresh.length) await db.from('hosted_competition_integrity_flags').insert(fresh);
}

/** Record once per game and day that valuations are waiting on prices. */
async function holdDay(db, gameId, day, { delayed, unpriced }) {
  const { data: noted } = await db
    .from('hosted_competition_audit_log')
    .select('id')
    .eq('competition_id', gameId)
    .eq('action', 'prices_missing')
    .contains('detail', { day })
    .limit(1);
  if (noted?.length) return;
  await audit(db, gameId, null, 'prices_missing', {
    day,
    symbols: [...unpriced, ...delayed.map((d) => d.symbol)].slice(0, 100),
  });
}

async function finalizeEnded(db, now, report) {
  const { data: games } = await db.from('hosted_competitions').select('*').eq('status', 'ended');
  for (const game of games || []) {
    const r = await finalizeGame(db, game, { now });
    if (r.done) report.finalized += 1;
  }
}

const HOUR = 3600000;
/** Reminders whose time has come. The dedupe key holds the date, so a moved date is announced again. */
async function notifyDue(db, now) {
  const within = (iso, hours) => {
    const left = iso ? Date.parse(iso) - now.getTime() : -1;
    return left > 0 && left <= hours * HOUR;
  };
  const { data: games } = await db
    .from('hosted_competitions')
    .select('*')
    .in('status', ['published', 'active']);
  for (const g of games || []) {
    const long = Date.parse(g.trading_ends_at) - Date.parse(g.trading_starts_at) > 72 * HOUR;
    const kind =
      g.status === 'published' && within(g.trading_starts_at, 24)
        ? ['starting', g.trading_starts_at]
        : g.status === 'active' && long && within(g.trading_ends_at, 24)
          ? ['ending', g.trading_ends_at]
          : null;
    if (kind) {
      const users = await approvedUsers(db, g.id);
      await enqueue(
        db,
        g.id,
        users.map((u) => ({ userId: u.user_id, kind: kind[0], ref: kind[1] })),
      );
    }
    if (within(g.registration_ends_at, 48)) {
      const { data: waiting } = await db
        .from('hosted_competition_invites')
        .select('id')
        .eq('competition_id', g.id)
        .eq('kind', 'email')
        .eq('uses', 0)
        .is('revoked_at', null)
        .lt('created_at', new Date(now.getTime() - 48 * HOUR).toISOString())
        .limit(1000);
      await enqueue(
        db,
        g.id,
        (waiting || []).map((i) => ({ inviteId: i.id, kind: 'registration_reminder' })),
      );
    }
  }
}

export async function runHostedCompetitionsCron(db, now = new Date()) {
  const report = {
    started: 0,
    ended: 0,
    filled: 0,
    rejected: 0,
    valued: 0,
    held: 0,
    finalized: 0,
    mismatches: 0,
    emails: 0,
    errors: [],
  };
  const { error } = await db.from('hosted_competitions').select('id').limit(1);
  if (error) {
    if (isMissingSchema(error)) return { ...report, skipped: 'not_enabled' };
    throw new Error(error.message);
  }
  /* Money first, messages last, and a step that fails does not stop the next. */
  const began = Date.now();
  const step = async (name, fn) => {
    try {
      await fn();
    } catch (err) {
      report.errors.push(`${name}: ${err?.message || err}`);
    }
  };
  await step('lifecycle', () => lifecycle(db, now, report));
  await step('orders', () => processOpenOrders(db, now, report, { deadline: began + 90000 }));
  await step('close', () => endOfDay(db, now, report, began + 180000));
  await step('results', () => finalizeEnded(db, now, report));
  await step('reminders', () => notifyDue(db, now));
  await step('outbox', async () => {
    for (let i = 0; i < 20 && Date.now() < began + 240000; i += 1) {
      const r = await drainMessages(db, { deadline: began + 250000 });
      report.emails += r.sent;
      if (!r.sent && !r.failed && !r.suppressed) break;
    }
  });
  report.errors = report.errors.slice(0, 10);
  return report;
}
