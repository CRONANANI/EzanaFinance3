/**
 * Hosted competitions scheduler, run every 5 minutes by the cron dispatcher.
 * Server only. Each step is idempotent, so an overlapping or repeated run is
 * harmless (the cron lock also prevents overlap).
 *
 *   1. Lifecycle: published -> active at the trading start (practice
 *      accounts reset first, recorded in the ledger); active -> ended at the
 *      trading end (open orders expire).
 *   2. Open orders: during market hours, re-check each resting limit, stop or
 *      after-hours market order against a fresh quote and the game's rules;
 *      fill it in the database transaction when it triggers.
 *   3. After the close: one day of margin interest and borrow fees, then a
 *      valuation snapshot per account (with the positions and prices used,
 *      so it can be recomputed) and a provisional standings snapshot. When a
 *      held stock has no live price the day is held, not guessed: nothing is
 *      written, the game's audit log names the stocks, and the next run
 *      tries again.
 *   4. Reconciliation: each account's cash must equal the sum of its ledger;
 *      a mismatch is written to the game's audit log for review.
 *   5. Finalization: an ended game gets its final standings from the
 *      snapshot of its own last trading day, never from a later day's
 *      prices. Without that snapshot it stays 'ended'. Never touches Elo.
 */
import { evaluateOrder, round2, totalReturnPct, valueAccount } from './engine.js';
import { calendarCovers, lastTradingDay, marketStatus, tradingDayKey } from './market-calendar.js';
import { competitionPrices, liveOnly, priceMap } from './pricing.js';
import { computeStandings } from './service-trading.js';
import { isMissingSchema } from './access.js';
import { audit } from './service-games.js';

const num = (v) => Number(v ?? 0);

async function approvedAccounts(db, gameId) {
  const { data: parts } = await db
    .from('hosted_competition_participants')
    .select('id')
    .eq('competition_id', gameId)
    .eq('status', 'approved');
  const ids = (parts || []).map((p) => p.id);
  if (!ids.length) return { ids, accounts: [], holdings: [] };
  const [{ data: accounts }, { data: holdings }] = await Promise.all([
    db.from('hosted_competition_accounts').select('*').in('participant_id', ids),
    db.from('hosted_competition_holdings').select('*').in('participant_id', ids),
  ]);
  return { ids, accounts: accounts || [], holdings: holdings || [] };
}

async function lifecycle(db, now, report) {
  const nowIso = now.toISOString();
  const { data: starting } = await db
    .from('hosted_competitions')
    .select('id, rules')
    .eq('status', 'published')
    .lte('trading_starts_at', nowIso);
  for (const g of starting || []) {
    if (g.rules?.practicePeriod) {
      const { ids } = await approvedAccounts(db, g.id);
      for (const pid of ids) {
        const { error } = await db.rpc('hosted_competition_reset', { p_participant: pid, p_ref: 'practice-end' });
        if (error) report.errors.push(`practice reset ${pid}: ${error.message}`);
      }
      /* The practice reset is not one of the player's own resets. */
      if (ids.length) {
        const { data: accts } = await db
          .from('hosted_competition_accounts')
          .select('participant_id, resets_used')
          .in('participant_id', ids);
        for (const a of accts || []) {
          await db
            .from('hosted_competition_accounts')
            .update({ resets_used: Math.max(0, a.resets_used - 1) })
            .eq('participant_id', a.participant_id);
        }
      }
    }
    await db.from('hosted_competitions').update({ status: 'active', updated_at: nowIso }).eq('id', g.id).eq('status', 'published');
    await audit(db, g.id, null, 'trading_started', { practiceReset: Boolean(g.rules?.practicePeriod) });
    report.started += 1;
  }
  const { data: ending } = await db
    .from('hosted_competitions')
    .select('id')
    .eq('status', 'active')
    .lte('trading_ends_at', nowIso);
  for (const g of ending || []) {
    await db.from('hosted_competitions').update({ status: 'ended', ended_at: nowIso, updated_at: nowIso }).eq('id', g.id).eq('status', 'active');
    await db
      .from('hosted_competition_orders')
      .update({ status: 'expired', cancelled_at: nowIso, reject_reason: 'game_ended' })
      .eq('competition_id', g.id)
      .eq('status', 'open');
    await audit(db, g.id, null, 'trading_ended', {});
    report.ended += 1;
  }
}

async function processOpenOrders(db, now, report) {
  if (!marketStatus(now).open) return;
  const { data: orders } = await db
    .from('hosted_competition_orders')
    .select('*')
    .eq('status', 'open')
    .order('created_at')
    .limit(500);
  if (!orders?.length) return;
  const gameIds = [...new Set(orders.map((o) => o.competition_id))];
  const { data: games } = await db.from('hosted_competitions').select('id, rules, status').in('id', gameIds);
  const gameById = Object.fromEntries((games || []).map((g) => [g.id, g]));
  /* Every symbol this pass needs, once: the orders' and their owners' holdings. */
  const owners = [...new Set(orders.map((o) => o.participant_id))];
  const { data: held } = await db.from('hosted_competition_holdings').select('symbol').in('participant_id', owners);
  const { quotes, unpriced, refusals } = await competitionPrices(db, [
    ...new Set([...orders, ...(held || [])].map((x) => x.symbol)),
  ]);
  notePrices(report, unpriced, refusals);
  const day = tradingDayKey(now);

  for (const o of orders) {
    const game = gameById[o.competition_id];
    if (!game || !['published', 'active'].includes(game.status)) continue;
    const [{ data: account }, { data: hs }, { data: todays }] = await Promise.all([
      db.from('hosted_competition_accounts').select('*').eq('participant_id', o.participant_id).maybeSingle(),
      db.from('hosted_competition_holdings').select('*').eq('participant_id', o.participant_id),
      db.from('hosted_competition_fills').select('symbol, side').eq('participant_id', o.participant_id).eq('trading_day', day),
    ]);
    if (!account) continue;
    const holdings = (hs || []).map((h) => ({ symbol: h.symbol, quantity: num(h.quantity), avgCost: num(h.avg_cost), openedTradingDay: h.opened_trading_day }));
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
        .update({ status: 'rejected', reject_reason: verdict.code, cancelled_at: now.toISOString() })
        .eq('id', o.id)
        .eq('status', 'open');
      report.rejected += 1;
      continue;
    }
    if (!verdict.fillNow) continue;
    const { data, error } = await db.rpc('hosted_competition_fill_open', {
      p_order: o.id,
      p_price: verdict.price,
      p_quote_at: verdict.quoteAt,
      p_commission: verdict.commission,
      p_min_cash: verdict.minCash,
      p_trading_day: verdict.tradingDay,
    });
    if (error) report.errors.push(`fill ${o.id}: ${error.message}`);
    else if (data?.status === 'filled') report.filled += 1;
    else if (data?.status === 'rejected') report.rejected += 1;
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

/** After the close: interest, valuations, standings, reconciliation. Once per game per day. */
async function endOfDay(db, now, report) {
  const status = marketStatus(now);
  const day = tradingDayKey(now);
  if (status.reason !== 'after_close' || !calendarCovers(day)) return;
  const { data: games } = await db
    .from('hosted_competitions')
    .select('*')
    .in('status', ['published', 'active', 'ended']);
  for (const game of games || []) {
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
    if ((rules.margin && rules.marginRatePct > 0) || (rules.shortSelling && rules.borrowFeePct > 0)) {
      const { error } = await db.rpc('hosted_competition_accrue_daily', {
        p_competition: game.id,
        p_day: day,
        p_margin_rate_annual: rules.margin ? rules.marginRatePct / 100 : 0,
        p_borrow_fee_annual: rules.shortSelling ? rules.borrowFeePct / 100 : 0,
      });
      if (error) report.errors.push(`accrue ${game.id}: ${error.message}`);
    }
    const { accounts, holdings } = await approvedAccounts(db, game.id);
    const { quotes, delayed, unpriced, refusals } = await competitionPrices(db, [...new Set(holdings.map((h) => h.symbol))]);
    notePrices(report, unpriced, refusals);
    /* No held stock priced today means the provider is repeating an old day.
       One stock without a trade today is normal and keeps its last price. */
    const list = Object.values(quotes);
    const oldDay = list.length > 0 && !list.some((q) => tradingDayKey(new Date(q.quoteAt)) === day);
    if (oldDay) report.errors.push('prices: none from today');
    if (delayed.length || unpriced.length || oldDay) {
      await holdDay(db, game.id, day, { delayed, unpriced });
      report.held += 1;
      continue;
    }
    const prices = priceMap(quotes);
    const pricedAt = new Date().toISOString();
    for (const a of accounts) {
      const hs = holdings
        .filter((h) => h.participant_id === a.participant_id)
        .map((h) => ({ symbol: h.symbol, quantity: num(h.quantity), avgCost: num(h.avg_cost) }));
      const v = valueAccount({ cash: num(a.cash), holdings: hs, prices });
      await db.from('hosted_competition_valuations').upsert(
        {
          participant_id: a.participant_id,
          competition_id: game.id,
          as_of: day,
          cash: v.cash,
          long_value: v.longValue,
          short_value: v.shortValue,
          equity: v.equity,
          return_pct: totalReturnPct(v.equity, a.starting_cash),
          priced_at: pricedAt,
          positions: v.positions.map((p) => ({ symbol: p.symbol, quantity: p.quantity, price: p.price, priced: !v.unpriced.includes(p.symbol) })),
        },
        { onConflict: 'participant_id,as_of' },
      );
      /* Reconciliation: stored cash must equal the ledger. */
      const { data: ledger } = await db
        .from('hosted_competition_cash_ledger')
        .select('amount')
        .eq('participant_id', a.participant_id);
      const sum = round2((ledger || []).reduce((s, e) => s + num(e.amount), 0));
      if (Math.abs(sum - num(a.cash)) > 0.005) {
        await audit(db, game.id, null, 'reconciliation_mismatch', { participantId: a.participant_id, cash: num(a.cash), ledger: sum });
        report.mismatches += 1;
      }
      report.valued += 1;
    }
    const standings = await computeStandings(db, game, { quotes });
    await db
      .from('hosted_competition_standings')
      .upsert({ competition_id: game.id, as_of: day, kind: 'provisional', rows: standings.rows }, { onConflict: 'competition_id,as_of,kind' });
  }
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
  await audit(db, gameId, null, 'prices_missing', { day, symbols: [...unpriced, ...delayed.map((d) => d.symbol)].slice(0, 100) });
}

/** The last trading day of a game: a host can end one early, so the earlier moment counts. */
function finalDayOf(game) {
  const ends = [game.trading_ends_at, game.ended_at].filter(Boolean).map((v) => Date.parse(v));
  return ends.length ? lastTradingDay(tradingDayKey(new Date(Math.min(...ends)))) : null;
}

/** Ended games: the snapshot of the last trading day becomes the final result. */
async function finalizeEnded(db, report) {
  const { data: games } = await db.from('hosted_competitions').select('id, trading_ends_at, ended_at').eq('status', 'ended');
  for (const game of games || []) {
    const day = finalDayOf(game);
    if (!day) continue;
    const { data: snap } = await db
      .from('hosted_competition_standings')
      .select('rows')
      .eq('competition_id', game.id)
      .eq('as_of', day)
      .eq('kind', 'provisional')
      .maybeSingle();
    if (!snap) continue;
    await db
      .from('hosted_competition_standings')
      .upsert({ competition_id: game.id, as_of: day, kind: 'final', rows: snap.rows }, { onConflict: 'competition_id,as_of,kind' });
    await db
      .from('hosted_competitions')
      .update({ status: 'finalized', finalized_at: new Date().toISOString() })
      .eq('id', game.id)
      .eq('status', 'ended');
    await audit(db, game.id, null, 'finalized', { players: (snap.rows || []).length, asOf: day });
    report.finalized += 1;
  }
}

export async function runHostedCompetitionsCron(db, now = new Date()) {
  const report = { started: 0, ended: 0, filled: 0, rejected: 0, valued: 0, held: 0, finalized: 0, mismatches: 0, errors: [] };
  const { error } = await db.from('hosted_competitions').select('id').limit(1);
  if (error) {
    if (isMissingSchema(error)) return { ...report, skipped: 'not_enabled' };
    throw new Error(error.message);
  }
  await lifecycle(db, now, report);
  await processOpenOrders(db, now, report);
  await endOfDay(db, now, report);
  await finalizeEnded(db, report);
  report.errors = report.errors.slice(0, 10);
  return report;
}
