/**
 * The realized returns job (Nov 21 2026). SERVER ONLY. Run by
 * /api/cron/politician-realized-returns, hourly.
 *
 *   1. Read every listed purchase and sale (congress_trades) and match each purchase to the
 *      member's next sale of the same asset (realizedPairs).
 *   2. Price the realized trades not priced yet, newest purchases first, ticker by ticker,
 *      until the time budget runs out: one close series per ticker covers all its trades.
 *      Each is stored once in politician_realized_trades ('no_price' when no feed had the
 *      ticker; retried after a week).
 *   3. Rebuild politician_realized_returns for every Tracker period, and politician_annual_performance for every
 *      year of sale (annual-realized.js), from the stored trades.
 *
 * Incremental by design: the first runs work through the backlog (about 3,700 tickers since
 * 2014); after that a run only prices the new realized trades.
 */
import { getAdminClient } from '@/lib/supabase';
import { getDailyOhlcv } from '@/lib/prices/daily-bars';
import { annualRealized } from './annual-realized';
import { PERIODS } from './tracker-model';
import { realizedPairs, closeOnOrAfter, memberRealized, windowStartDays } from './realized-returns';

/* One definition for every trade: adjusted for splits, without dividends. A series that does not say how it
   is adjusted is not used, because an unseen split would look like a loss. */
const closesOf = async (ticker, from) => {
  const { bars, source, adjustment, refused } = await getDailyOhlcv(ticker, from, undefined, {
    priceReturn: true,
  });
  return adjustment === 'splits'
    ? { candles: bars, source }
    : { candles: [], source: null, refused: Boolean(refused) };
};
const PAGE = 1000;
const CONCURRENCY = 4;
/* The price source allows a few hundred requests a minute, shared by every job. Asked faster than that it refuses,
   and a refusal is not an answer about the ticker. */
const GAP_MS = 300;
const PAUSE_MS = 20_000;
const MOST_REFUSED = 4;
const RETRY_NO_PRICE_DAYS = 7;
/* Before this, a refusal was stored as "no price". Those are asked again once. */
const REFUSALS_TOLD_APART = '2026-12-29T07:00:00Z';
const wait = (ms) =>
  new Promise((r) => {
    setTimeout(r, ms);
  });

async function readAll(admin, table, columns, build = (q) => q) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(admin.from(table).select(columns))
      .order(table === 'congress_trades' ? 'id' : 'purchase_id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function runRealizedReturnsJob({ budgetMs = 230_000, now = new Date() } = {}) {
  const started = Date.now();
  const admin = getAdminClient();
  if (!admin) throw new Error('no admin client');

  const trades = await readAll(
    admin,
    'congress_trades',
    'id, bioguide_id, type, transaction_date, disclosure_date, amount_min, amount_mid, ticker, asset_name',
    (q) => q.in('type', ['purchase', 'sale', 'sale_partial']).not('ticker', 'is', null),
  );
  const pairs = realizedPairs(trades).filter((p) => p.id != null && p.bioguide);

  const stored = await readAll(
    admin,
    'politician_realized_trades',
    'purchase_id, sell_date, status, priced_at',
  );
  /* A trade's id is a UUID (docs/security/sql/14_POLITICIAN_RETURNS.md). Read as a number, it was NaN for
     every trade, and no write was accepted. */
  const have = new Map(stored.map((r) => [String(r.purchase_id), r]));
  const retryBefore = new Date(now.getTime() - RETRY_NO_PRICE_DAYS * 86400000).toISOString();
  const pending = pairs.filter((p) => {
    const r = have.get(String(p.id));
    if (!r) return true;
    if (String(r.sell_date).slice(0, 10) !== p.sellDate) return true;
    return (
      r.status === 'no_price' &&
      (Date.parse(r.priced_at) < Date.parse(retryBefore) ||
        Date.parse(r.priced_at) < Date.parse(REFUSALS_TOLD_APART))
    );
  });

  /* Ticker by ticker, the ticker with the newest pending purchase first. */
  const byTicker = new Map();
  for (const p of pending) {
    if (!byTicker.has(p.ticker)) byTicker.set(p.ticker, []);
    byTicker.get(p.ticker).push(p);
  }
  const queue = [...byTicker.entries()].sort((a, b) => {
    const na = a[1].reduce((m, p) => (p.buyDate > m ? p.buyDate : m), '');
    const nb = b[1].reduce((m, p) => (p.buyDate > m ? p.buyDate : m), '');
    return na < nb ? 1 : na > nb ? -1 : 0;
  });

  /* The market over the same days. Without it a trade has no comparison, and still has its return. */
  let market = [];
  if (pending.length) {
    const first = pending.reduce((m, p) => (p.buyDate < m ? p.buyDate : m), pending[0].buyDate);
    market = (await closesOf('SPY', first).catch(() => null))?.candles || [];
  }

  /* One request at a time leaves, whatever the number of workers. */
  let slot = Promise.resolve();
  const turn = () => {
    slot = slot.then(() => wait(GAP_MS));
    return slot;
  };
  let refusedInARow = 0;
  let refusedTickers = 0;
  let pricedTickers = 0;
  let storedRows = 0;
  let rowsOut = [];
  /* Stored as they come, so a run that is cut off keeps its work and the next one goes on from there. */
  let saving = Promise.resolve();
  const save = (all = false) => {
    if (!rowsOut.length || (!all && rowsOut.length < 200)) return saving;
    const batch = rowsOut;
    rowsOut = [];
    saving = saving.then(async () => {
      const { error } = await admin
        .from('politician_realized_trades')
        .upsert(batch, { onConflict: 'purchase_id' });
      if (error) throw new Error(`upsert trades: ${error.message}`);
      storedRows += batch.length;
    });
    return saving;
  };
  const worker = async () => {
    while (queue.length && Date.now() - started < budgetMs && refusedInARow < MOST_REFUSED) {
      await turn();
      /* Another worker may have taken the last one while this one waited its turn. */
      const next = queue.shift();
      if (!next) break;
      const [ticker, list] = next;
      const first = list.reduce((m, p) => (p.buyDate < m ? p.buyDate : m), list[0].buyDate);
      let candles = [];
      let source = null;
      try {
        const bars = await closesOf(ticker, first);
        candles = bars.candles || [];
        source = bars.source || null;
        if (!candles.length && bars.refused) {
          /* Not known, so nothing is stored and the next run asks again. */
          refusedInARow += 1;
          refusedTickers += 1;
          slot = slot.then(() => wait(PAUSE_MS));
          continue;
        }
      } catch {
        candles = [];
      }
      refusedInARow = 0;
      pricedTickers += 1;
      for (const p of list) {
        const b = candles.length ? closeOnOrAfter(candles, p.buyDate) : null;
        const s = candles.length ? closeOnOrAfter(candles, p.sellDate) : null;
        const ok = b && s && b.close > 0 && s.close > 0;
        const mb = ok && market.length ? closeOnOrAfter(market, b.date) : null;
        const ms = ok && market.length ? closeOnOrAfter(market, s.date) : null;
        rowsOut.push({
          purchase_id: p.id,
          bioguide_id: p.bioguide,
          ticker,
          buy_date: p.buyDate,
          sell_date: p.sellDate,
          weight: p.weight,
          buy_close: ok ? b.close : null,
          sell_close: ok ? s.close : null,
          pct: ok ? (s.close / b.close - 1) * 100 : null,
          status: ok ? 'ok' : 'no_price',
          buy_disclosed: p.buyDisclosed,
          sell_disclosed: p.sellDisclosed,
          benchmark_pct: mb && ms ? (ms.close / mb.close - 1) * 100 : null,
          price_source: ok ? source : null,
          priced_at: new Date().toISOString(),
        });
      }
      await save();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  await save(true);

  /* Rebuild the per-period figures from every priced realized trade. */
  const priced = await readAll(
    admin,
    'politician_realized_trades',
    'purchase_id, bioguide_id, ticker, buy_date, sell_date, weight, pct, status, benchmark_pct',
  );
  /* Only what is still a match: an amended filing can remove a trade or move its sale. */
  const current = new Map(pairs.map((p) => [String(p.id), p.sellDate]));
  const live = priced.filter(
    (r) => current.get(String(r.purchase_id)) === String(r.sell_date).slice(0, 10),
  );
  const unpriced = live.filter((r) => r.status !== 'ok');
  const rows = live
    .filter((r) => r.status === 'ok')
    .map((r) => ({
      bioguide: r.bioguide_id,
      ticker: r.ticker,
      buyDate: String(r.buy_date).slice(0, 10),
      sellDate: String(r.sell_date).slice(0, 10),
      weight: Number(r.weight) || 1001,
      pct: Number(r.pct),
      benchmark: r.benchmark_pct == null ? null : Number(r.benchmark_pct),
    }));
  const { data: members, error: noMembers } = await admin
    .from('congress_members')
    .select('bioguide_id, full_name, first_name, last_name, chamber, party')
    .in('bioguide_id', [...new Set(live.map((r) => r.bioguide_id))]);
  if (noMembers) throw new Error(`congress_members: ${noMembers.message}`);
  const annual = annualRealized(live, members, { now });
  for (let i = 0; i < annual.length; i += 500) {
    const { error } = await admin
      .from('politician_annual_performance')
      .upsert(annual.slice(i, i + 500), { onConflict: 'politician_id,year' });
    if (error) throw new Error(`upsert annual: ${error.message}`);
  }
  if (annual.length) {
    const old = await admin
      .from('politician_annual_performance')
      .delete()
      .lt('computed_at', now.toISOString());
    if (old.error) throw new Error(`clear annual: ${old.error.message}`);
  }
  const computedAt = new Date().toISOString();
  const summary = {};
  for (const period of PERIODS) {
    const from = windowStartDays(period.days, now);
    const inWindow = from ? rows.filter((r) => r.buyDate >= from) : rows;
    const byMember = memberRealized(inWindow);
    const missing = {};
    for (const r of unpriced)
      if (!from || String(r.buy_date).slice(0, 10) >= from)
        missing[r.bioguide_id] = (missing[r.bioguide_id] || 0) + 1;
    const upserts = Object.entries(byMember).map(([id, v]) => ({
      bioguide_id: id,
      period: period.value,
      pct: v.pct == null ? null : Math.round(v.pct * 100) / 100,
      trades: v.trades,
      wins: v.wins,
      amount: Math.round(v.amount),
      benchmark_pct: v.benchmark == null ? null : Math.round(v.benchmark * 100) / 100,
      benchmark_trades: v.benchmarkTrades,
      unpriced: missing[id] || 0,
      computed_at: computedAt,
    }));
    for (let i = 0; i < upserts.length; i += 500) {
      const { error } = await admin
        .from('politician_realized_returns')
        .upsert(upserts.slice(i, i + 500), { onConflict: 'bioguide_id,period' });
      if (error) throw new Error(`upsert ${period.value}: ${error.message}`);
    }
    /* New figures first, then what is no longer one, so a reader never finds the period empty. */
    const del = await admin
      .from('politician_realized_returns')
      .delete()
      .eq('period', period.value)
      .lt('computed_at', computedAt);
    if (del.error) throw new Error(`clear ${period.value}: ${del.error.message}`);
    summary[period.value] = upserts.length;
  }

  return {
    pairs: pairs.length,
    pending: pending.length,
    pricedTickers,
    tickersLeft: queue.length,
    refusedTickers,
    annual: annual.length,
    stored: storedRows,
    unpriced: unpriced.length,
    members: summary,
    ms: Date.now() - started,
  };
}
