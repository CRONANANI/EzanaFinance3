/**
 * Hosted competition prices: provider order, refusals, the stored last price,
 * and what the after-close job does when a price is missing. No network.
 *
 *   npm run test:competition-prices
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalSymbol,
  fetchLivePrices,
  resetRefusals,
  sourceOrder,
} from '../src/lib/competitions/retail/price-sources.js';
import {
  competitionPrices,
  competitionQuote,
  liveOnly,
} from '../src/lib/competitions/retail/pricing.js';
import { runHostedCompetitionsCron } from '../src/lib/competitions/retail/cron.js';
import { lastTradingDay } from '../src/lib/competitions/retail/market-calendar.js';
import { evaluateOrder, parseOrderRequest } from '../src/lib/competitions/retail/engine.js';
import { normalizeRules, RULE_DEFAULTS } from '../src/lib/competitions/retail/rules.js';

const FMP = { FMP_API_KEY: 'k' };
const BOTH = { ...FMP, TWELVE_DATA_API_KEY: 't', COMPETITION_PRICE_SOURCES: 'twelvedata,fmp' };
/* Fri 19 Mar 2027, 21:05 UTC = 17:05 New York, after the close. */
const AFTER = new Date('2027-03-19T21:05:00Z');
const CLOSE = Date.parse('2027-03-19T20:00:00Z') / 1000;

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
const fmpRow = (symbol, price, timestamp = CLOSE) => ({
  symbol,
  price,
  timestamp,
  exchange: 'NASDAQ',
  previousClose: price - 1,
});
/** A fake network: handler(url) -> [status, body]; records every url. */
function net(handler) {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    const [status, body] = handler(new URL(url));
    return reply(status, body);
  };
  return { fetchImpl, urls };
}
const one = (u) => u.pathname.endsWith('/quote') && u.host.includes('financialmodelingprep');
const batch = (u) => u.pathname.endsWith('/batch-quote');

/** The few supabase-js calls this code makes, over plain arrays. */
function fakeDb(tables = {}) {
  const db = {
    tables,
    from(name) {
      const rows = (tables[name] = tables[name] || []);
      let out = rows;
      let patch = null;
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        eq: (k, v) => ((out = out.filter((r) => r[k] === v)), q),
        or: () => q,
        not: (k, _op, v) => ((out = out.filter((r) => (r[k] ?? null) !== v)), q),
        is: (k, v) => ((out = out.filter((r) => (r[k] ?? null) === v)), q),
        lt: (k, v) => ((out = out.filter((r) => r[k] < v)), q),
        gt: (k, v) => ((out = out.filter((r) => r[k] > v)), q),
        gte: (k, v) => ((out = out.filter((r) => r[k] >= v)), q),
        range: (a, b) => ((out = out.slice(a, b + 1)), q),
        in: (k, vs) => ((out = out.filter((r) => vs.includes(r[k]))), q),
        lte: (k, v) => ((out = out.filter((r) => r[k] <= v)), q),
        contains: (k, v) => (
          (out = out.filter((r) => Object.entries(v).every(([a, b]) => r[k]?.[a] === b))),
          q
        ),
        update: (p) => ((patch = p), q),
        insert: async (r) => (rows.push(...[].concat(r)), { error: null }),
        upsert: async (list, { onConflict }) => {
          const keys = onConflict.split(',');
          for (const r of [].concat(list)) {
            const at = rows.findIndex((x) => keys.every((k) => x[k] === r[k]));
            if (at >= 0) rows[at] = { ...rows[at], ...r };
            else rows.push({ id: rows.length + 1, ...r });
          }
          return { error: null };
        },
        maybeSingle: async () => ({ data: out[0] || null, error: null }),
        then: (ok) => {
          if (patch) out.forEach((r) => Object.assign(r, patch));
          return Promise.resolve({ data: out, error: null }).then(ok);
        },
      };
      return q;
    },
    /* What the database functions do, as far as these tests look. The functions themselves run on a
       real Postgres in test:competition-launch-db. */
    async rpc(fn, args = {}) {
      const { p_rows: list, p_competition: id } = args;
      const t_ = (n) => (tables[n] = tables[n] || []);
      const g = t_('hosted_competitions').find((x) => x.id === id);
      const log = (action) =>
        t_('hosted_competition_audit_log').push({ competition_id: id, action });
      if (fn === 'hosted_competition_advance') {
        const at = db.now.getTime();
        const started = g.status === 'published' && at >= Date.parse(g.trading_starts_at);
        if (started) g.status = 'active';
        const ended = g.status === 'active' && at >= Date.parse(g.trading_ends_at);
        if (ended) Object.assign(g, { status: 'ended', ended_at: db.now.toISOString() });
        return { data: { started, ended }, error: null };
      }
      if (fn === 'hosted_competition_standing_inputs')
        return {
          data: t_('hosted_competition_participants')
            .filter((p) => p.competition_id === id)
            .map((p) => {
              const of = (n) => t_(n).filter((x) => x.participant_id === p.id);
              const a = of('hosted_competition_accounts')[0];
              return {
                participant_id: p.id,
                display_name: p.display_name,
                status: p.status,
                cash: a.cash,
                starting_cash: a.starting_cash,
                trades: of('hosted_competition_fills').length,
                holdings: of('hosted_competition_holdings'),
                equity: of('hosted_competition_valuations').map((v) => v.equity),
              };
            }),
          error: null,
        };
      if (fn === 'hosted_competition_finalize') {
        if (g.status !== 'ended') return { data: false, error: null };
        g.status = 'finalized';
        t_('hosted_competition_standings').push({
          competition_id: id,
          as_of: args.p_as_of,
          kind: 'final',
          rows: list,
        });
        log('finalized');
        return { data: true, error: null };
      }
      if (fn !== 'store_market_last_prices') return { data: null, error: null };
      const t = (tables.market_last_prices = tables.market_last_prices || []);
      for (const r of list) {
        const old = t.find((x) => x.symbol === r.symbol);
        if (!old) t.push({ ...r, fetched_at: new Date().toISOString() });
        else if (old.quote_at <= r.quote_at)
          Object.assign(old, r, { fetched_at: new Date().toISOString() });
      }
      return { error: null };
    },
  };
  return db;
}

beforeEach(resetRefusals);

test('one spelling per share class, whatever the ticket or provider uses', async () => {
  for (const s of ['BRK-B', 'brk.b', 'BRK/B']) assert.equal(canonicalSymbol(s), 'BRK.B');
  const { fetchImpl, urls } = net(() => [200, [fmpRow('BRK-B', 500), fmpRow('AAPL', 200)]]);
  const r = await fetchLivePrices(['BRK.B', 'AAPL'], { env: FMP, fetchImpl });
  assert.equal(r.quotes['BRK.B'].price, 500);
  assert.match(decodeURIComponent(urls[0]), /BRK-B/);
  assert.deepEqual(r.missing, []);
});

test('a plan without batch quotes falls back to one quote per symbol, and remembers', async () => {
  const { fetchImpl, urls } = net((u) =>
    batch(u) ? [402, null] : [200, [fmpRow(u.searchParams.get('symbol'), 10)]],
  );
  const r = await fetchLivePrices(['AAPL', 'MSFT', 'NVDA'], { env: FMP, fetchImpl });
  assert.equal(Object.keys(r.quotes).length, 3);
  assert.deepEqual(r.refusals, []);
  await fetchLivePrices(['AAPL', 'MSFT'], { env: FMP, fetchImpl });
  assert.equal(urls.filter((u) => u.includes('batch-quote')).length, 1, 'batch asked once');
});

test('a usage limit stops at once and is reported, not hidden', async () => {
  const { fetchImpl, urls } = net(() => [429, null]);
  const r = await fetchLivePrices(['AAPL', 'MSFT', 'NVDA'], { env: FMP, fetchImpl });
  assert.equal(urls.length, 1, 'no more calls once refused');
  assert.deepEqual(r.refusals, [{ source: 'fmp', reason: 'limit' }]);
  assert.deepEqual(r.missing, ['AAPL', 'MSFT', 'NVDA']);
});

test('the second provider is asked only for what the first could not price', async () => {
  const td = (price, extra = {}) => ({
    close: String(price),
    last_quote_at: CLOSE,
    mic_code: 'XNYS',
    currency: 'USD',
    ...extra,
  });
  const { fetchImpl, urls } = net((u) =>
    u.host.includes('twelvedata')
      ? [
          200,
          {
            AAPL: td(200),
            SHOP: td(150, { currency: 'CAD' }),
            ZZZ: { status: 'error', code: 404 },
          },
        ]
      : [200, [fmpRow('SHOP', 110), fmpRow('ZZZ', 5)]],
  );
  assert.deepEqual(sourceOrder(BOTH), ['twelvedata', 'fmp']);
  const r = await fetchLivePrices(['AAPL', 'SHOP', 'ZZZ'], { env: BOTH, fetchImpl });
  assert.equal(r.quotes.AAPL.source, 'twelvedata');
  assert.equal(r.quotes.AAPL.exchange, 'NYSE');
  assert.equal(r.quotes.SHOP.price, 110, 'a Canadian-dollar namesake never prices a US holding');
  assert.ok(!decodeURIComponent(urls[1]).includes('AAPL'));
  assert.ok(
    !urls.some((u) => u.includes('apikey=t')),
    'the Twelve Data key stays out of the address',
  );
});

test('provider order: a listed provider without a key is skipped; none at all is reported', async () => {
  assert.deepEqual(sourceOrder({ ...FMP, COMPETITION_PRICE_SOURCES: 'twelvedata,fmp' }), ['fmp']);
  const r = await fetchLivePrices(['AAPL'], { env: {} });
  assert.deepEqual(r.refusals, [{ source: 'none', reason: 'not_configured' }]);
});

test('when providers refuse, the stored price is used and marked; with none, the stock is unpriced', async () => {
  const now = AFTER.getTime();
  const db = fakeDb({
    market_last_prices: [
      {
        symbol: 'AAPL',
        price: 201,
        quote_at: '2027-03-19T19:00:00Z',
        fetched_at: '2027-03-19T19:00:05Z',
        source: 'fmp',
      },
      {
        symbol: 'OLD',
        price: 9,
        quote_at: '2027-02-01T19:00:00Z',
        fetched_at: '2027-02-01T19:00:05Z',
        source: 'fmp',
      },
    ],
  });
  const { fetchImpl } = net(() => [429, null]);
  const r = await competitionPrices(db, ['AAPL', 'OLD', 'NEW'], { env: FMP, fetchImpl, now });
  assert.equal(r.quotes.AAPL.price, 201);
  assert.equal(r.quotes.AAPL.state, 'last_known');
  assert.deepEqual(r.delayed, [{ symbol: 'AAPL', asOf: '2027-03-19T19:00:00.000Z' }]);
  assert.deepEqual(r.unpriced, ['OLD', 'NEW'], 'a stored price older than a week is not shown');
  assert.equal(liveOnly(r.quotes.AAPL), null, 'a stored price can never fill an order');
});

test('one provider call serves every player for a minute', async () => {
  const db = fakeDb();
  const { fetchImpl, urls } = net((u) =>
    one(u) ? [200, [fmpRow('AAPL', 200, Math.floor(Date.now() / 1000))]] : [402, null],
  );
  for (let i = 0; i < 5; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const r = await competitionPrices(db, ['AAPL'], { env: FMP, fetchImpl });
    assert.equal(r.quotes.AAPL.state, 'live');
  }
  assert.equal(urls.length, 1);
});

test('no live price: the order is refused with a plain message', async () => {
  const { fetchImpl } = net(() => [429, null]);
  const quote = await competitionQuote('AAPL', { env: FMP, fetchImpl });
  assert.equal(quote, null);
  const v = evaluateOrder({
    rules: normalizeRules({ ...RULE_DEFAULTS }).rules,
    account: { cash: 1e5, startingCash: 1e5 },
    order: parseOrderRequest({
      symbol: 'AAPL',
      side: 'buy',
      quantity: 1,
      clientRequestId: 'req-12345678',
    }),
    quote,
    now: new Date('2027-03-19T15:00:00Z'),
  });
  assert.equal(v.code, 'no_price');
});

test('last trading day skips weekends and holidays', () => {
  assert.equal(lastTradingDay('2027-03-21'), '2027-03-19');
  assert.equal(lastTradingDay('2027-03-26'), '2027-03-25', 'Good Friday');
  assert.equal(lastTradingDay('2027-03-19'), '2027-03-19');
});

/* ── The after-close job ─────────────────────────────────────── */
const game = (o = {}) => ({
  id: 'g1',
  status: 'active',
  rules: normalizeRules({ ...RULE_DEFAULTS }).rules,
  trading_starts_at: '2027-03-15T13:30:00Z',
  trading_ends_at: '2027-04-30T20:00:00Z',
  ...o,
});
const seed = (g) =>
  fakeDb({
    hosted_competitions: [g],
    hosted_competition_participants: [
      { id: 'p1', competition_id: 'g1', status: 'approved', display_name: 'P' },
    ],
    hosted_competition_accounts: [
      { participant_id: 'p1', competition_id: 'g1', cash: 90000, starting_cash: 100000 },
    ],
    hosted_competition_holdings: [
      { participant_id: 'p1', competition_id: 'g1', symbol: 'AAPL', quantity: 100, avg_cost: 100 },
    ],
    hosted_competition_cash_ledger: [{ participant_id: 'p1', amount: 90000 }],
    hosted_competition_fills: [{ participant_id: 'p1' }],
  });

/** Run the job with a fake network behind global fetch and one FMP key. */
async function runJob(db, handler, at) {
  const saved = {
    fetch: globalThis.fetch,
    key: process.env.FMP_API_KEY,
    order: process.env.COMPETITION_PRICE_SOURCES,
  };
  db.now = at;
  process.env.FMP_API_KEY = 'k';
  delete process.env.COMPETITION_PRICE_SOURCES;
  globalThis.fetch = net(handler).fetchImpl;
  try {
    return await runHostedCompetitionsCron(db, at);
  } finally {
    globalThis.fetch = saved.fetch;
    if (saved.key === undefined) delete process.env.FMP_API_KEY;
    else process.env.FMP_API_KEY = saved.key;
    if (saved.order !== undefined) process.env.COMPETITION_PRICE_SOURCES = saved.order;
  }
}

test('a refused close holds the day, says so once, and a later run settles it', async () => {
  const db = seed(game());
  let r = await runJob(db, () => [429, null], AFTER);
  assert.equal(r.held, 1);
  assert.equal(r.valued, 0);
  assert.ok(r.errors.includes('prices: fmp limit'), 'the run log says why');
  assert.equal(
    (db.tables.hosted_competition_valuations || []).length,
    0,
    'nothing written at cost',
  );
  await runJob(db, () => [429, null], new Date('2027-03-20T00:00:00Z'));
  assert.equal(
    db.tables.hosted_competition_audit_log.filter((a) => a.action === 'prices_missing').length,
    1,
  );

  r = await runJob(db, () => [200, [fmpRow('AAPL', 120)]], new Date('2027-03-20T03:00:00Z'));
  assert.equal(r.valued, 1);
  assert.equal(db.tables.hosted_competition_valuations[0].equity, 102000);
  assert.equal(db.tables.hosted_competition_valuations[0].as_of, '2027-03-19');
});

test('the minutes right after the close are too early for a closing price', async () => {
  const db = seed(game());
  let r = await runJob(db, () => [200, [fmpRow('AAPL', 120)]], new Date('2027-03-19T20:05:00Z'));
  assert.equal(r.valued + r.held, 0);
  r = await runJob(db, () => [200, [fmpRow('AAPL', 120)]], new Date('2027-03-19T20:20:00Z'));
  assert.equal(r.valued, 1);
});

test('a provider repeating an old day does not settle today', async () => {
  const db = seed(game());
  const r = await runJob(db, () => [200, [fmpRow('AAPL', 120, CLOSE - 86400)]], AFTER);
  assert.equal(r.held, 1);
});

test('a game is finalized only on its own last trading day', async () => {
  const db = seed(game({ trading_ends_at: '2027-03-19T20:00:00Z' }));
  let r = await runJob(db, () => [429, null], AFTER);
  assert.equal(r.ended, 1);
  assert.equal(r.finalized, 0);
  /* Monday's prices must not decide a game that ended on Friday. */
  const monday = new Date('2027-03-22T21:05:00Z');
  r = await runJob(db, () => [200, [fmpRow('AAPL', 300, CLOSE + 3 * 86400)]], monday);
  assert.equal(r.finalized, 0);
  assert.equal(db.tables.hosted_competitions[0].status, 'ended');

  const ok = seed(game({ trading_ends_at: '2027-03-21T03:59:00Z' }));
  await runJob(ok, () => [200, [fmpRow('AAPL', 120)]], AFTER);
  assert.equal(ok.tables.hosted_competitions[0].status, 'active', 'still running on Friday night');
  r = await runJob(ok, () => [429, null], new Date('2027-03-21T06:00:00Z'));
  assert.equal(r.finalized, 1, 'ends at the weekend: Friday decides it');
  const final = ok.tables.hosted_competition_standings.find((s) => s.kind === 'final');
  assert.equal(final.as_of, '2027-03-19');
  assert.equal(final.rows[0].equity, 102000);
});
