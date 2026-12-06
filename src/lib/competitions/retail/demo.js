/**
 * The demo hosted game: a fictional stock market game for authorized demo
 * accounts and the host onboarding walkthrough. Built per request, never
 * written to the database. Every name is invented; prices are fixed
 * illustrative values, never live quotes. Trades run through the same
 * engine functions as real games (applyFill, valueAccount, rankStandings),
 * so the numbers are internally consistent.
 */
import { applyFill, maxDrawdown, round2, valueAccount } from './engine.js';
import { describeRules, PRESETS } from './rules.js';
import { rankStandings, TIE_RULES } from './leaderboard.js';

export const DEMO_GAME_LABEL = 'Demo Competition · Fictional Data';

/* Illustrative closing prices over 15 trading days, per ticker (not market data). */
const PATHS = {
  AAPL: [190, 192, 191, 195, 197, 196, 199, 201, 200, 203, 205, 204, 207, 206, 209],
  MSFT: [410, 412, 415, 413, 418, 420, 419, 423, 425, 424, 428, 430, 429, 432, 435],
  NVDA: [118, 121, 119, 124, 127, 125, 129, 133, 131, 128, 132, 136, 134, 138, 141],
  JPM: [205, 204, 206, 207, 205, 208, 210, 209, 211, 213, 212, 214, 215, 214, 216],
  XOM: [112, 111, 113, 110, 109, 111, 108, 107, 109, 106, 105, 107, 104, 103, 105],
  COST: [880, 884, 882, 889, 893, 891, 897, 900, 898, 904, 909, 907, 912, 915, 918],
  TSLA: [245, 252, 240, 236, 248, 255, 243, 238, 250, 262, 249, 241, 256, 266, 259],
  SPY: [560, 562, 561, 565, 567, 566, 569, 571, 570, 573, 575, 574, 577, 578, 580],
  KO: [62, 62.4, 62.1, 62.8, 63, 62.7, 63.2, 63.5, 63.3, 63.8, 64, 63.9, 64.3, 64.2, 64.6],
  AMD: [148, 152, 149, 155, 158, 154, 160, 163, 159, 156, 161, 166, 163, 168, 171],
};
const DAYS = PATHS.AAPL.length;

const PLAYERS = [
  ['Avery Lin', [[0, 'NVDA', 'buy', 300], [1, 'AMD', 'buy', 200], [9, 'NVDA', 'sell', 100]]],
  ['Jordan Pike', [[0, 'SPY', 'buy', 80], [3, 'MSFT', 'buy', 30]]],
  ['Riley Okafor', [[0, 'TSLA', 'buy', 200], [4, 'TSLA', 'sell', 200], [5, 'NVDA', 'buy', 250]]],
  ['Samira Haddad', [[0, 'COST', 'buy', 40], [0, 'KO', 'buy', 600], [6, 'JPM', 'buy', 100]]],
  ['Theo Grant', [[1, 'XOM', 'buy', 400], [8, 'XOM', 'sell', 400], [8, 'AAPL', 'buy', 150]]],
  ['Mina Castillo', [[0, 'MSFT', 'buy', 100], [2, 'AAPL', 'buy', 120]]],
  ['Felix Moreau', [[0, 'AMD', 'buy', 300], [7, 'AMD', 'sell', 300], [7, 'COST', 'buy', 30]]],
  ['Priya Venkat', [[0, 'JPM', 'buy', 200], [5, 'KO', 'buy', 500]]],
  ['Lucas Brandt', [[2, 'TSLA', 'buy', 150], [11, 'TSLA', 'sell', 50]]],
  ['Hana Sato', [[0, 'SPY', 'buy', 80]]],
  ['Omar Rahimi', [[0, 'NVDA', 'buy', 400], [3, 'NVDA', 'sell', 400], [3, 'XOM', 'buy', 300]]],
  ['Chloe Dubois', [[1, 'AAPL', 'buy', 250], [6, 'MSFT', 'buy', 50]]],
  ['Diego Alvarez', [[4, 'COST', 'buy', 50], [10, 'AMD', 'buy', 120]]],
  ['Grace Nakamura', []],
];

const RULES = { ...PRESETS.classroom.rules, startingCash: 100000, commissionValue: 4.95, positionLimitPct: 50, minTradesToRank: 1 };

function dayLabel(i) {
  const d = new Date(Date.UTC(2027, 1, 1));
  let added = 0;
  while (added < i) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) added += 1;
  }
  return d.toISOString().slice(0, 10);
}

export function buildDemoGame() {
  const players = PLAYERS.map(([name, trades], idx) => {
    let state = { account: { cash: RULES.startingCash }, holdings: [] };
    const fills = [];
    const series = [];
    for (let day = 0; day < DAYS; day += 1) {
      for (const [d, symbol, side, qty] of trades) {
        if (d !== day) continue;
        const price = PATHS[symbol][day];
        const gross = round2(qty * price);
        const commission = RULES.commissionValue;
        const next = applyFill(state, { symbol, side, quantity: qty, price, commission, tradingDay: dayLabel(day) });
        state = { account: next.account, holdings: next.holdings };
        fills.push({ day: dayLabel(day), symbol, side, quantity: qty, price, gross, commission, cashAfter: next.account.cash });
      }
      const prices = Object.fromEntries(Object.entries(PATHS).map(([s, p]) => [s, p[day]]));
      series.push(valueAccount({ cash: state.account.cash, holdings: state.holdings, prices }).equity);
    }
    const lastPrices = Object.fromEntries(Object.entries(PATHS).map(([s, p]) => [s, p[DAYS - 1]]));
    const value = valueAccount({ cash: state.account.cash, holdings: state.holdings, prices: lastPrices });
    return {
      id: `demo-player-${String(idx + 1).padStart(2, '0')}`,
      displayName: name,
      fills,
      series,
      value,
      holdings: value.positions,
    };
  });

  const standings = rankStandings(
    players.map((p) => ({
      participantId: p.id,
      displayName: p.displayName,
      equity: p.value.equity,
      startingCash: RULES.startingCash,
      trades: p.fills.length,
      maxDrawdown: maxDrawdown(p.series),
      historyDays: p.series.length,
    })),
    RULES,
  );

  const trades = players
    .flatMap((p) => p.fills.map((f) => ({ ...f, player: p.displayName })))
    .sort((a, b) => (a.day < b.day ? 1 : -1));

  return {
    label: DEMO_GAME_LABEL,
    game: {
      id: 'demo-game',
      slug: 'demo-spring-stock-challenge',
      name: 'Spring Stock Challenge',
      description: 'A fictional three-week game used to show how hosting works on Ezana.',
      host: { name: 'Morgan Ellis', bio: 'Fictional host for the demonstration.' },
      phase: 'trading',
      phaseLabel: 'Trading',
      joinMode: 'request',
      visibility: 'public',
      capacity: 50,
      tradingStartsAt: `${dayLabel(0)}T14:30:00.000Z`,
      tradingEndsAt: `${dayLabel(DAYS + 4)}T21:00:00.000Z`,
      rules: RULES,
      ruleLines: describeRules(RULES),
      tieRules: TIE_RULES,
      inviteUrlPreview: 'https://ezana.world/c/demo-spring-stock-challenge?invite=example',
    },
    counts: { approved: players.length, pending: 3, rejected: 1, trades: trades.length },
    pending: [
      { displayName: 'Noel Fischer', joinedAt: `${dayLabel(DAYS - 1)}T15:02:00.000Z` },
      { displayName: 'Ines Carvalho', joinedAt: `${dayLabel(DAYS - 1)}T16:40:00.000Z` },
      { displayName: 'Kai Mensah', joinedAt: `${dayLabel(DAYS - 1)}T18:11:00.000Z` },
    ],
    players: players.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      equity: p.value.equity,
      cash: p.value.cash,
      holdings: p.holdings.map((h) => ({ symbol: h.symbol, quantity: h.quantity, price: h.price, value: h.value })),
    })),
    standings,
    trades: trades.slice(0, 40),
    announcements: [
      { id: 'demo-a1', kind: 'announcement', body: 'Welcome to the Spring Stock Challenge. Trading runs for three weeks; good luck.', created_at: `${dayLabel(0)}T13:00:00.000Z` },
      { id: 'demo-a2', kind: 'reminder', body: 'Halfway point: post your thesis for your largest holding by Friday.', created_at: `${dayLabel(7)}T13:00:00.000Z` },
    ],
    assignments: [
      { title: 'Place your first trade', done: players.filter((p) => p.fills.length >= 1).length, of: players.length },
      { title: 'Make at least three trades', done: players.filter((p) => p.fills.length >= 3).length, of: players.length },
    ],
    pricesNote: 'Prices in this demo are fixed illustrative values, not market data.',
  };
}
