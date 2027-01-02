/**
 * Hosted (retail) competitions: rules, calendar, engine, ledger replay,
 * standings, secrets, the demo game and the server-side guards.
 *
 *   npm run test:retail-competitions
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  commissionFor,
  LOCKED_AFTER_START,
  normalizeRules,
  PARITY,
  PRESETS,
  RULE_DEFAULTS,
  SETTINGS_CATALOG,
} from '../src/lib/competitions/retail/rules.js';
import {
  marketStatus,
  nextTradingDay,
  tradingDayKey,
} from '../src/lib/competitions/retail/market-calendar.js';
import {
  applyFill,
  evaluateOrder,
  maxDrawdown,
  parseOrderRequest,
  replayAccount,
  round2,
  totalReturnPct,
  valueAccount,
} from '../src/lib/competitions/retail/engine.js';
import { MIN_DRAWDOWN_DAYS, rankStandings } from '../src/lib/competitions/retail/leaderboard.js';
import { gamePhase, registrationOpen } from '../src/lib/competitions/retail/phase.js';
import {
  hashPassword,
  hashToken,
  newToken,
  verifyPassword,
  makeSlug,
} from '../src/lib/competitions/retail/secrets.js';
import { buildDemoGame, DEMO_GAME_LABEL } from '../src/lib/competitions/retail/demo.js';
import { lockstepFlags, csvCell } from '../src/lib/competitions/retail/service-host.js';

const read = (p) => readFileSync(p, 'utf8');
/* Tue 12 Jan 2027, 15:00 UTC = 10:00 New York: market open. */
const OPEN = new Date('2027-01-12T15:00:00Z');
const CLOSED = new Date('2027-01-12T22:00:00Z');
const rules = (o = {}) => normalizeRules({ ...RULE_DEFAULTS, ...o }).rules;
const quote = (price, extra = {}) => ({
  price,
  exchange: 'NASDAQ',
  quoteAt: OPEN.getTime() - 1000,
  ...extra,
});
const order = (o) =>
  parseOrderRequest({ clientRequestId: 'req-12345678', orderType: 'market', ...o });
const acct = (cash = 100000) => ({ cash, startingCash: 100000 });

test('rules: unsupported settings are forced off whatever the client sends', () => {
  const { rules: r } = normalizeRules({
    securities: { usEquities: true, usMutualFunds: true, usOtc: true, toronto: true },
    currency: 'CAD',
    sectorCapPct: 20,
    minHoldings: 5,
  });
  assert.deepEqual(r.securities, {
    usEquities: true,
    usMutualFunds: false,
    usOtc: false,
    toronto: false,
  });
  assert.equal(r.currency, 'USD');
  assert.equal(r.sectorCapPct, null);
  assert.equal(r.minHoldings, null);
});

test('rules: ranges, presets and commission', () => {
  assert.ok(normalizeRules({}, { startingCash: 500 }).errors.startingCash);
  assert.ok(normalizeRules({}, { startingCash: 20_000_000 }).errors.startingCash);
  assert.ok(normalizeRules({ positionLimitPct: 0 }).errors.positionLimitPct);
  for (const p of Object.values(PRESETS))
    assert.deepEqual(normalizeRules(p.rules).errors, {}, p.label);
  assert.equal(commissionFor(rules({ commissionValue: 9.99 }), 1234), 9.99);
  assert.equal(
    commissionFor(rules({ commissionType: 'percent', commissionValue: 0.5 }), 10000),
    50,
  );
  assert.equal(commissionFor(rules(), 10000), 0);
  for (const k of LOCKED_AFTER_START) assert.ok(k in RULE_DEFAULTS, k);
});

test('parity catalog covers every HTMW setting with a valid status', () => {
  const statuses = new Set(Object.values(PARITY));
  const names = SETTINGS_CATALOG.map((s) => s.setting);
  for (const required of [
    'Contest name and description',
    'Group type',
    'Expected number of users',
    'Currency',
    'Initial cash',
    'Registration dates',
    'Trading dates',
    'Public or private',
    'Minimum price to buy',
    'Minimum price to short',
    'Margin',
    'Short selling',
    'Day trading',
    'US stocks and ETFs',
    'US mutual funds',
    'US OTC',
    'Toronto stocks',
    'Commission',
    'Position limit',
    'Portfolio resets',
    'Assignments',
    'Edit after creating',
    'Sharing',
  ])
    assert.ok(names.includes(required), required);
  for (const s of SETTINGS_CATALOG) assert.ok(statuses.has(s.status), s.setting);
  const doc = 'docs/competitions/HOW_THE_MARKET_WORKS_PARITY_MATRIX.md';
  if (existsSync(doc)) {
    const text = read(doc).replace(/ +/g, ' '); /* Prettier pads table cells */
    for (const s of SETTINGS_CATALOG)
      assert.ok(text.includes(`| ${s.setting} |`), `matrix row ${s.setting}`);
  }
});

test('market calendar: hours, holidays, early close, DST', () => {
  assert.equal(marketStatus(OPEN).open, true);
  assert.equal(marketStatus(CLOSED).reason, 'after_close');
  assert.equal(marketStatus(new Date('2027-01-12T14:00:00Z')).reason, 'pre_market');
  assert.equal(marketStatus(new Date('2027-01-18T15:00:00Z')).reason, 'holiday');
  assert.equal(marketStatus(new Date('2027-01-16T15:00:00Z')).reason, 'weekend');
  /* Summer (EDT): 13:30 UTC = 9:30 New York. */
  assert.equal(marketStatus(new Date('2027-06-15T13:31:00Z')).open, true);
  assert.equal(marketStatus(new Date('2027-06-15T13:29:00Z')).open, false);
  /* Early close 26 Nov 2027 at 13:00 New York (18:00 UTC). */
  assert.equal(marketStatus(new Date('2027-11-26T17:59:00Z')).open, true);
  assert.equal(marketStatus(new Date('2027-11-26T18:01:00Z')).open, false);
  assert.equal(nextTradingDay('2027-01-15'), '2027-01-19');
  assert.equal(tradingDayKey(new Date('2027-01-13T03:00:00Z')), '2027-01-12');
  assert.equal(marketStatus(new Date('2028-03-01T15:00:00Z')).reason, 'unknown_calendar');
});

test('engine: rejects what the rules forbid', () => {
  const r = rules({ minBuyPrice: 5, positionLimitPct: 25, dayTrading: false, maxTradesPerDay: 2 });
  const base = { rules: r, account: acct(), now: OPEN };
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'PENY', side: 'buy', quantity: 10 }),
      quote: quote(2),
    }).code,
    'below_min_price',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'VTSAX', side: 'buy', quantity: 1 }),
      quote: quote(100),
    }).code,
    'mutual_fund',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'SHOP', side: 'buy', quantity: 1 }),
      quote: quote(100, { exchange: 'TSX' }),
    }).code,
    'not_allowed_market',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'AAPL', side: 'short', quantity: 1 }),
      quote: quote(100),
    }).code,
    'shorting_off',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 300 }),
      quote: quote(100),
    }).code,
    'position_limit',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 1.5 }),
      quote: quote(100),
    }).code,
    'whole_shares',
  );
  const held = [{ symbol: 'AAPL', quantity: 10, avgCost: 90, openedTradingDay: '2027-01-12' }];
  assert.equal(
    evaluateOrder({
      ...base,
      holdings: held,
      order: order({ symbol: 'AAPL', side: 'sell', quantity: 5 }),
      quote: quote(100),
    }).code,
    'no_day_trading',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      holdings: held,
      order: order({ symbol: 'AAPL', side: 'sell', quantity: 50 }),
      quote: quote(100),
    }).code,
    'not_enough_shares',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      todayFills: [
        { symbol: 'A', side: 'buy' },
        { symbol: 'B', side: 'buy' },
      ],
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 1 }),
      quote: quote(100),
    }).code,
    'max_trades',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 1 }),
      quote: quote(100, { quoteAt: OPEN.getTime() - 3600_000 }),
    }).code,
    'stale_quote',
  );
  assert.equal(
    evaluateOrder({
      ...base,
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 1 }),
      quote: null,
    }).code,
    'no_price',
  );
});

test('engine: cash, margin, short collateral and margin call', () => {
  const cashOnly = rules();
  assert.equal(
    evaluateOrder({
      rules: cashOnly,
      account: acct(1000),
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 11 }),
      quote: quote(100),
      now: OPEN,
    }).code,
    'insufficient_funds',
  );
  const margin = rules({ margin: true, marginBorrowPct: 50, marginCallPct: 30 });
  const v = evaluateOrder({
    rules: margin,
    account: acct(100000),
    order: order({ symbol: 'AAPL', side: 'buy', quantity: 1400 }),
    quote: quote(100),
    now: OPEN,
  });
  assert.equal(v.ok, true);
  assert.equal(v.minCash, -50000);
  assert.equal(
    evaluateOrder({
      rules: margin,
      account: acct(100000),
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 1600 }),
      quote: quote(100),
      now: OPEN,
    }).code,
    'insufficient_funds',
  );
  const shorts = rules({ shortSelling: true, shortCollateralPct: 150 });
  assert.equal(
    evaluateOrder({
      rules: shorts,
      account: acct(100000),
      order: order({ symbol: 'AAPL', side: 'short', quantity: 1900 }),
      quote: quote(100),
      now: OPEN,
    }).ok,
    true,
  );
  assert.equal(
    evaluateOrder({
      rules: shorts,
      account: acct(100000),
      order: order({ symbol: 'AAPL', side: 'short', quantity: 2100 }),
      quote: quote(100),
      now: OPEN,
    }).code,
    'short_collateral',
  );
  /* Below the margin-call level, new exposure is refused. */
  const deep = [{ symbol: 'MSFT', quantity: 1000, avgCost: 150 }];
  assert.equal(
    evaluateOrder({
      rules: margin,
      account: acct(-45000),
      holdings: deep,
      prices: { MSFT: 60 },
      order: order({ symbol: 'AAPL', side: 'buy', quantity: 10 }),
      quote: quote(100),
      now: OPEN,
    }).code,
    'margin_call',
  );
});

test('engine: resting orders, triggers and dollar sizing', () => {
  const r = rules({ fractionalShares: true });
  const closed = evaluateOrder({
    rules: r,
    account: acct(),
    order: order({ symbol: 'AAPL', side: 'buy', amount: 1000 }),
    quote: quote(200),
    now: CLOSED,
  });
  assert.equal(closed.ok, true);
  assert.equal(closed.fillNow, false);
  assert.equal(closed.quantity, 5);
  const limit = evaluateOrder({
    rules: r,
    account: acct(),
    order: order({ symbol: 'AAPL', side: 'buy', orderType: 'limit', limitPrice: 190, quantity: 2 }),
    quote: quote(200),
    now: OPEN,
  });
  assert.equal(limit.fillNow, false);
  const hit = evaluateOrder({
    rules: r,
    account: acct(),
    order: order({ symbol: 'AAPL', side: 'buy', orderType: 'limit', limitPrice: 210, quantity: 2 }),
    quote: quote(200),
    now: OPEN,
  });
  assert.equal(hit.fillNow, true);
  const held = [{ symbol: 'AAPL', quantity: 5, avgCost: 150, openedTradingDay: '2027-01-04' }];
  const stop = evaluateOrder({
    rules: r,
    account: acct(),
    holdings: held,
    order: order({ symbol: 'AAPL', side: 'sell', orderType: 'stop', stopPrice: 180, quantity: 5 }),
    quote: quote(175),
    now: OPEN,
  });
  assert.equal(stop.fillNow, true);
});

test('engine arithmetic matches the database function exactly', () => {
  /* Same sequence as the PGlite run of hosted_competition_execute (docs/competitions/sql). */
  let s = { account: { cash: 100000 }, holdings: [] };
  const step = (side, qty, price) => {
    s = applyFill(s, {
      symbol: 'AAPL',
      side,
      quantity: qty,
      price,
      commission: 9.99,
      tradingDay: '2027-01-12',
    });
    return s.account.cash;
  };
  assert.equal(step('buy', 10, 150), 98490.01);
  assert.equal(step('sell', 4, 160), 99120.02);
  assert.throws(() => step('short', 1, 160), /sell_first/);
  assert.equal(step('sell', 6, 170), 100130.03);
  assert.equal(step('short', 5, 100), 100620.04);
  assert.equal(step('cover', 2, 90), 100430.05);
  assert.throws(() => step('buy', 1, 100), /cover_first/);
  assert.deepEqual(
    s.holdings.map((h) => [h.symbol, h.quantity]),
    [['AAPL', -3]],
  );
});

test('multi-player simulation: independent accounts that reconcile to their ledgers', () => {
  const r = rules({
    shortSelling: true,
    commissionValue: 4.95,
    positionLimitPct: 40,
    fractionalShares: false,
  });
  const symbols = ['AAPL', 'MSFT', 'NVDA', 'JPM', 'XOM'];
  let seed = 7;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const players = Array.from({ length: 25 }, (_, i) => ({
    id: `p${i}`,
    state: { account: { cash: 100000, startingCash: 100000 }, holdings: [] },
    ledger: [{ id: 0, kind: 'deposit', amount: 100000, created_at: '2027-01-04T14:00:00Z' }],
    fills: [],
  }));
  let filled = 0;
  let rejected = 0;
  for (let day = 0; day < 15; day += 1) {
    const prices = Object.fromEntries(
      symbols.map((s, k) => [s, round2(100 + k * 20 + Math.sin(day + k) * 8)]),
    );
    for (const p of players) {
      const sym = symbols[Math.floor(rand() * symbols.length)];
      const held = p.state.holdings.find((h) => h.symbol === sym);
      const side = held
        ? held.quantity > 0
          ? rand() < 0.5
            ? 'sell'
            : 'buy'
          : 'cover'
        : rand() < 0.2
          ? 'short'
          : 'buy';
      const qty =
        side === 'sell' || side === 'cover'
          ? Math.max(1, Math.floor(Math.abs(held.quantity) / 2))
          : 1 + Math.floor(rand() * 120);
      const now = new Date(Date.UTC(2027, 0, 4 + day + Math.floor(day / 5) * 2, 15, 0));
      const v = evaluateOrder({
        rules: r,
        account: p.state.account,
        holdings: p.state.holdings,
        prices,
        order: order({ symbol: sym, side, quantity: qty }),
        quote: { price: prices[sym], exchange: 'NYSE', quoteAt: now.getTime() },
        now,
      });
      if (!v.ok || !v.fillNow) {
        rejected += 1;
        continue;
      }
      const next = applyFill(p.state, {
        symbol: sym,
        side,
        quantity: v.quantity,
        price: v.price,
        commission: v.commission,
        tradingDay: v.tradingDay,
      });
      const delta = side === 'buy' || side === 'cover' ? -v.gross : v.gross;
      const ts = new Date(now.getTime() + p.fills.length).toISOString();
      p.ledger.push({ id: p.ledger.length, kind: 'trade', amount: delta, created_at: ts });
      if (v.commission)
        p.ledger.push({
          id: p.ledger.length,
          kind: 'commission',
          amount: -v.commission,
          created_at: ts,
        });
      p.fills.push({ symbol: sym, side, quantity: v.quantity, created_at: ts });
      p.state = { account: { ...next.account, startingCash: 100000 }, holdings: next.holdings };
      filled += 1;
      assert.ok(p.state.account.cash >= -0.001, `${p.id} cash never negative without margin`);
    }
  }
  assert.ok(filled > 200 && rejected > 0, `filled ${filled}, rejected ${rejected}`);
  for (const p of players) {
    const replay = replayAccount({ ledger: p.ledger, fills: p.fills });
    assert.equal(replay.cash, p.state.account.cash, `${p.id} cash reconciles`);
    const live = p.state.holdings
      .map((h) => ({ symbol: h.symbol, quantity: h.quantity }))
      .sort((a, b) => a.symbol.localeCompare(b.symbol));
    assert.deepEqual(replay.holdings, live, `${p.id} holdings reconcile`);
  }
});

test('ledger replay honours resets without erasing history', () => {
  const ledger = [
    { id: 1, kind: 'deposit', amount: 100000, created_at: '2027-01-04T14:00:00Z' },
    { id: 2, kind: 'trade', amount: -5000, created_at: '2027-01-04T15:00:00Z' },
    {
      id: 3,
      kind: 'reset',
      amount: 5000,
      created_at: '2027-01-05T15:00:00Z',
      detail: { positions: [{ symbol: 'AAPL', quantity: 50 }] },
    },
    { id: 4, kind: 'trade', amount: -1000, created_at: '2027-01-06T15:00:00Z' },
  ];
  const fills = [
    { symbol: 'AAPL', side: 'buy', quantity: 50, created_at: '2027-01-04T15:00:00Z' },
    { symbol: 'MSFT', side: 'buy', quantity: 2, created_at: '2027-01-06T15:00:00Z' },
  ];
  assert.deepEqual(replayAccount({ ledger, fills }), {
    cash: 99000,
    holdings: [{ symbol: 'MSFT', quantity: 2 }],
  });
  const sql = read('supabase/migrations/20261207100000_hosted_competitions.sql');
  assert.match(sql, /hc_fills_append_only before update or delete/);
  assert.match(sql, /hc_ledger_append_only before update or delete/);
  assert.match(sql, /'cash_before', v_acct\.cash/);
});

test('standings: return first, drawdown only with history, then trades, then a shared rank', () => {
  const e = (name, equity, extra = {}) => ({
    participantId: name,
    displayName: name,
    equity,
    startingCash: 100000,
    trades: 3,
    maxDrawdown: 0.1,
    historyDays: 10,
    ...extra,
  });
  const rows = rankStandings(
    [
      e('A', 110000),
      e('B', 110000, { maxDrawdown: 0.05 }),
      e('C', 105000, { historyDays: 2, maxDrawdown: 0.01 }),
      e('D', 105000, { historyDays: 2, maxDrawdown: 0.3, trades: 1 }),
      e('E', 100000, { trades: 4 }),
      e('F', 100000, { trades: 4 }),
      e('G', 120000, { trades: 0 }),
    ],
    { minTradesToRank: 1 },
  );
  assert.deepEqual(
    rows.map((r) => [r.displayName, r.rank]),
    [
      ['B', 1],
      ['A', 2],
      ['D', 3],
      ['C', 4],
      ['E', 5],
      ['F', 5],
      ['G', null],
    ],
  );
  assert.equal(rows.find((r) => r.displayName === 'E').tied, true);
  assert.equal(MIN_DRAWDOWN_DAYS, 5);
  assert.equal(totalReturnPct(110000, 100000), 10);
  assert.equal(maxDrawdown([100, 120, 90, 130]), 0.25);
});

test('phases and registration windows', () => {
  const g = {
    status: 'published',
    registration_starts_at: '2027-02-01T00:00:00Z',
    registration_ends_at: '2027-02-20T00:00:00Z',
    trading_starts_at: '2027-02-15T14:30:00Z',
    trading_ends_at: '2027-03-15T20:00:00Z',
    rules: { practicePeriod: true },
  };
  assert.equal(gamePhase(g, new Date('2027-01-20')), 'upcoming');
  assert.equal(gamePhase(g, new Date('2027-02-05')), 'practice');
  assert.equal(gamePhase(g, new Date('2027-02-16')), 'trading');
  assert.equal(registrationOpen(g, new Date('2027-02-25')), false);
  assert.equal(gamePhase({ ...g, status: 'draft' }), 'draft');
});

test('secrets: hashed tokens and scrypt passwords', () => {
  const { token, hash } = newToken();
  assert.equal(hashToken(token), hash);
  assert.notEqual(token, hash);
  const stored = hashPassword('maple-leaf-42');
  assert.ok(stored.startsWith('scrypt$'));
  assert.equal(verifyPassword('maple-leaf-42', stored), true);
  assert.equal(verifyPassword('maple-leaf-43', stored), false);
  assert.match(makeSlug('Spring Stock Challenge!'), /^spring-stock-challenge-[0-9a-f]{6}$/);
});

test('host tools: lockstep flags and spreadsheet-safe CSV', () => {
  const fills = [];
  for (let d = 1; d <= 6; d += 1) {
    for (const p of ['x', 'y'])
      fills.push({ participant_id: p, trading_day: `2027-01-0${d}`, symbol: 'AAPL', side: 'buy' });
  }
  fills.push({ participant_id: 'z', trading_day: '2027-01-01', symbol: 'AAPL', side: 'buy' });
  const flags = lockstepFlags(fills, { x: 'X', y: 'Y', z: 'Z' });
  assert.equal(flags.length, 1);
  assert.deepEqual(flags[0].players, ['X', 'Y']);
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
});

test('demo game: fictional, consistent, within its own rules', () => {
  const d = buildDemoGame();
  assert.equal(d.label, DEMO_GAME_LABEL);
  assert.equal(d.label, 'Demo Competition · Fictional Data');
  assert.ok(d.players.length >= 12);
  assert.equal(d.standings.length, d.players.length);
  for (const p of d.players) assert.ok(p.cash >= 0, p.displayName);
  const r = d.game.rules;
  for (const p of d.players) {
    for (const h of p.holdings)
      assert.ok(
        Math.abs(h.value) <= (r.positionLimitPct / 100) * 120000,
        `${p.displayName} ${h.symbol}`,
      );
  }
  assert.ok(
    d.standings.some((s) => s.rank === null),
    'a player with no trades is unranked',
  );
  assert.match(d.pricesNote, /not market data/);
  const text = JSON.stringify(d);
  for (const real of ['Anwar', 'Husain', 'raymondleigh', 'McMaster'])
    assert.ok(!text.includes(real), real);
});

const SQL = 'supabase/migrations/20261207100000_hosted_competitions.sql';

test('schema: every new table has RLS and no policies; functions are service-role only', () => {
  const sql = read(SQL);
  const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  assert.ok(tables.length >= 15);
  for (const t of tables)
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t);
  assert.doesNotMatch(sql, /create policy/i);
  for (const fn of [
    'hosted_competition_execute',
    'hosted_competition_fill_open',
    'hosted_competition_reset',
    'hosted_competition_accrue_daily',
    'hosted_competition_open_account',
    'claim_partner_invite',
    'release_partner_invite',
  ]) {
    assert.match(
      sql,
      new RegExp(
        `revoke all on function public\\.${fn}\\([^)]*\\) from public, anon, authenticated`,
      ),
      fn,
    );
  }
  assert.match(sql, /rated boolean not null default false check \(rated = false\)/);
  assert.match(sql, /partners_guard_hosting/);
  assert.match(sql, /numeric\(18,2\)/);
});

test('server guards: routes authenticate, host routes check hosting, sample demo is gated', () => {
  const routes = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'route.js') routes.push(p);
    }
  };
  walk('src/app/api/retail-competitions');
  assert.ok(routes.length >= 10, `${routes.length} routes`);
  for (const r of routes) {
    const src = read(r);
    /* Account creation is the one public write: it is IP rate-limited instead. */
    if (r.endsWith(join('signup', 'route.js'))) assert.match(src, /checkRateLimit\(/, r);
    /* Opting out of invitations needs no account either: the signed link names the address. */
    else if (r.endsWith(join('opt-out', 'route.js'))) {
      assert.match(src, /checkRateLimit\(/, r);
      assert.match(src, /emailFromOptOutToken\(/, r);
      assert.doesNotMatch(
        src.split('export async function POST')[0],
        /getAdminClient\(\)/,
        'opening it changes nothing',
      );
    } else assert.match(src, /withApiGuard|getAuthUser|isCommunityDemoViewer/, r);
    assert.doesNotMatch(src, /ADMIN_LOCK_SECRET/, r);
  }
  const host = read('src/lib/competitions/retail/service-host.js');
  const count = (host.match(/requireHostedGame\(db, user, id\)/g) || []).length;
  assert.ok(count >= 6, `host handlers check hosting (${count})`);
  assert.match(read('src/app/api/retail-competitions/demo/route.js'), /isCommunityDemoViewer\(/);
  assert.match(read('src/app/api/admin/partner-invites/route.js'), /withAdmin\('partners\.invite'/);
});

test('pages exist and follow the flat canvas', () => {
  const pages = [
    'src/app/c/page.js',
    'src/app/c/[slug]/GameClient.jsx',
    'src/app/c/full-access/page.js',
    'src/app/partner/join/PartnerJoinClient.jsx',
    'src/app/(dashboard)/partner-dashboard/competitions/page.js',
    'src/app/(dashboard)/partner-dashboard/competitions/new/page.js',
    'src/app/(dashboard)/partner-dashboard/competitions/[id]/page.js',
    'src/app/(dashboard)/partner-dashboard/welcome/page.js',
    'src/app/admin/partner-invites/page.js',
  ];
  for (const p of pages) assert.ok(existsSync(p), p);
  const css = read('src/styles/hosted-competitions.css');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'no raw hex');
  assert.doesNotMatch(css, /box-shadow/, 'flat: no shadows');
  for (const p of ['src/app/c/layout.js', 'src/components/competitions/retail/PartnerCanvas.jsx']) {
    const src = read(p);
    assert.ok(
      src.indexOf('home-canvas.css') > src.indexOf('hosted-competitions.css'),
      `${p}: home-canvas.css imported last`,
    );
  }
  /* The ticket never sends a price for a market order. */
  const desk = read('src/components/competitions/retail/Desk.jsx');
  assert.doesNotMatch(desk, /\bprice:\s*quote/);
  /* Every hc button wears the affectUI skin (affect-buttons.css). Only the plain red danger
     buttons opt out with data-native-button; solid buttons name the primary variant. */
  for (const p of [
    ...pages,
    'src/components/competitions/retail/HostConsole.jsx',
    'src/components/competitions/retail/Desk.jsx',
    'src/components/competitions/retail/Studio.jsx',
    'src/components/competitions/retail/HostedCompetitionsList.jsx',
    'src/components/competitions/retail/PartnerWelcome.jsx',
  ]) {
    /* Attributes may be on one line or several, so read the whole opening tag. */
    for (const tag of read(p).split(/(?=<[A-Za-z])/)) {
      const line = tag.replace(/\s+/g, ' ');
      if (!/className=["{`]+hc-btn/.test(line)) continue;
      if (/hc-btn--danger/.test(line))
        assert.match(line, /data-native-button/, `${p}: ${line.trim()}`);
      else
        assert.doesNotMatch(line, /data-native-button/, `${p}: affectUI opt-out on ${line.trim()}`);
      assert.match(
        line,
        /hc-btn--(primary|text|danger)/,
        `${p}: button variant missing on ${line.trim()}`,
      );
    }
  }
  assert.match(
    css,
    /\.hc-standalone \{[^}]*--navbar-height/,
    'standalone pages clear the fixed navbar',
  );
  /* Invite success lands on the onboarding walkthrough. */
  assert.match(read('src/app/partner/join/PartnerJoinClient.jsx'), /\/partner-dashboard\/welcome/);
});

test('competition-only accounts are scoped in middleware for pages and APIs', () => {
  const mw = read('src/middleware.js');
  assert.match(mw, /access_scope === 'competition'/);
  const scope = read('src/lib/auth/competition-scope.js');
  assert.match(scope, /COMPETITION_SCOPE_PAGES/);
  assert.match(scope, /COMPETITION_SCOPE_APIS/);
});
