/**
 * SYNTHETIC portfolios for the Sonar portfolio benchmark. Every ticker, price and quantity is
 * invented by the seeded generator below; none is a user's portfolio and none is a real price.
 */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export function tradingDays(to = '2026-12-24', n = 270) {
  const out = [];
  const d = new Date(`${to}T00:00:00Z`);
  while (out.length < n) {
    const w = d.getUTCDay();
    if (w && w !== 6) out.unshift(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return out;
}
const DAYS = tradingDays();
/* One shared market path and one path per group, so correlations have a known source. */
const market = (() => {
  const r = rng(7);
  return DAYS.map(() => 0.0002 + 0.0075 * normal(r));
})();
const groups = {};
const groupPath = (g) =>
  (groups[g] ||= (() => {
    const r = rng([...g].reduce((a, c) => a * 31 + c.charCodeAt(0), 11));
    return DAYS.map(() => 0.009 * normal(r));
  })());

/** Closes with a chosen market beta, group exposure, own noise and drift. */
export function closes(
  seed,
  {
    beta = 1,
    group = null,
    g = 1,
    noise = 0.008,
    drift = 0,
    start = 100,
    days = DAYS.length,
    to = null,
  } = {},
) {
  const r = rng(seed);
  let p = start;
  const out = DAYS.map((date, i) => {
    if (i)
      p *= 1 + drift + beta * market[i] + (group ? g * groupPath(group)[i] : 0) + noise * normal(r);
    return { date, close: Number(p.toFixed(4)) };
  });
  return out.filter((c) => !to || c.date <= to).slice(-days);
}

export const MARKET = {
  SPY: closes(1, { beta: 1, noise: 0.0004, start: 500 }),
  QQQ: closes(2, { beta: 1.15, group: 'tech', g: 0.45, noise: 0.001, start: 400 }),
  IWM: closes(3, { beta: 1.1, group: 'small', g: 0.7, noise: 0.001, start: 200 }),
  DIA: closes(4, { beta: 0.9, group: 'value', g: 0.4, noise: 0.001, start: 380 }),
};
const FUND = (seed, o) => closes(seed, { noise: 0.001, ...o });
export const FUNDS = {
  VTV: FUND(21, { beta: 0.85, group: 'value', g: 0.6 }),
  RSP: FUND(22, { beta: 1, group: 'value', g: 0.3 }),
  VTI: FUND(23, { beta: 1 }),
  XLF: FUND(24, { beta: 1, group: 'fin' }),
  XLV: FUND(25, { beta: 0.6, group: 'health' }),
  XLE: FUND(26, { beta: 0.5, group: 'energy' }),
  XLP: FUND(27, { beta: 0.45, group: 'staples', g: 0.6 }),
  XLU: FUND(28, { beta: 0.4, group: 'util', g: 0.8 }),
  XLI: FUND(29, { beta: 1, group: 'ind' }),
  VEA: FUND(30, { beta: 0.75, group: 'intl' }),
  VWO: FUND(31, { beta: 0.65, group: 'em' }),
  AGG: FUND(32, { beta: 0.02, group: 'bond', g: 0.3 }),
  IEF: FUND(33, { beta: -0.02, group: 'bond', g: 0.45 }),
  GLD: FUND(34, { beta: 0.05, group: 'gold' }),
  VYM: FUND(35, { beta: 0.8, group: 'value', g: 0.6 }),
  SCHD: FUND(36, { beta: 0.75, group: 'value', g: 0.7 }),
};

const T = 'Information Technology';
/**
 * A mock account: invested so that TODAY's weights are the ones given, bought on `boughtOn`.
 * h: [ticker, weight, sector, closes options, type]
 */
export function account({
  h,
  invested = 1_000_000,
  cash = 0,
  boughtOn = 100,
  source = 'mock',
  savedAt = '2026-10-30',
  extraTrades = [],
  history = true,
}) {
  const px = {};
  const positions = h.map(([ticker, weight, sector, opt, type = 'stock'], i) => {
    px[ticker] = Array.isArray(opt) ? opt : closes(100 + i * 13 + ticker.length, opt);
    const last = px[ticker].at(-1).close;
    const quantity = (invested * weight) / last;
    const saved = px[ticker].filter((c) => c.date <= savedAt).at(-1)?.close ?? last;
    const buy = px[ticker].find((c) => c.date >= DAYS[boughtOn])?.close ?? last;
    return {
      ticker,
      name: `${ticker} Test Co`,
      type,
      quantity,
      price: saved,
      value: quantity * saved,
      cost: quantity * buy,
      sector,
      asOf: `${savedAt}T15:00:00Z`,
      buy,
    };
  });
  const trades = [
    ...positions.map((p) => ({
      ticker: p.ticker,
      quantity: p.quantity,
      price: p.buy,
      trade_type: 'buy',
      total_amount: p.quantity * p.buy,
      created_at: `${DAYS[boughtOn]}T15:00:00Z`,
    })),
    ...extraTrades,
  ];
  const at = (t, day) =>
    px[t].filter((c) => c.date <= day).at(-1)?.close ?? positions.find((p) => p.ticker === t).buy;
  const points =
    history && source === 'mock'
      ? DAYS.slice(boughtOn).map((day) => ({
          day,
          value: cash + positions.reduce((s, p) => s + p.quantity * at(p.ticker, day), 0),
        }))
      : null;
  return {
    book: {
      source,
      positions: positions.map(({ buy, ...p }) => p),
      cash,
      points,
      trades: source === 'mock' ? trades : null,
      pointsNote: null,
    },
    closes: { ...MARKET, ...FUNDS, ...px },
  };
}

const tech = (beta, noise = 0.011, drift = 0) => ({ beta, group: 'tech', g: 1, noise, drift });
/** Nine holdings with the concentration and market sensitivity of the reference case. */
export const REFERENCE = () =>
  account({
    invested: 4_500_000,
    cash: 380_000,
    h: [
      ['TKA', 0.285, T, tech(1.6, 0.012, -0.0008)],
      ['TKB', 0.16, T, tech(1.4)],
      ['TKC', 0.14, T, tech(1.5)],
      ['HLA', 0.1, 'Health Care', { beta: 0.7, group: 'health', noise: 0.009 }],
      ['TKD', 0.074, T, tech(1.7)],
      ['TKE', 0.074, T, tech(1.5)],
      ['FNA', 0.065, 'Financials', { beta: 1.1, group: 'fin' }],
      ['CDA', 0.057, 'Consumer Discretionary', { beta: 1.3, group: 'cd' }],
      ['HLB', 0.045, 'Health Care', { beta: 0.8, group: 'health', noise: 0.01 }],
    ],
  });
export const PORTFOLIOS = {
  diversified_etf: () =>
    account({
      h: [
        ['VTI', 0.4, 'Funds & ETFs', FUNDS.VTI, 'etf'],
        ['VEA', 0.2, 'Funds & ETFs', FUNDS.VEA, 'etf'],
        ['AGG', 0.3, 'Funds & ETFs', FUNDS.AGG, 'etf'],
        ['GLD', 0.1, 'Funds & ETFs', FUNDS.GLD, 'etf'],
      ],
    }),
  tech_heavy: () =>
    account({
      h: [
        ['TKA', 0.2, T, tech(1.5)],
        ['TKB', 0.2, T, tech(1.4)],
        ['TKC', 0.2, T, tech(1.5)],
        ['TKD', 0.2, T, tech(1.6)],
        ['FNA', 0.2, 'Financials', { beta: 1, group: 'fin' }],
      ],
    }),
  dividend: () =>
    account({
      h: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((x, i) => [
        `DV${x}`,
        0.125,
        ['Utilities', 'Consumer Staples', 'Health Care', 'Energy'][i % 4],
        { beta: 0.55, group: ['util', 'staples', 'health', 'energy'][i % 4], noise: 0.006 },
      ]),
    }),
  single_stock: () =>
    account({ h: [['ONE', 1, 'Industrials', { beta: 1.2, group: 'ind', noise: 0.016 }]] }),
  international: () =>
    account({
      h: [
        ['VEA', 0.5, 'Funds & ETFs', FUNDS.VEA, 'etf'],
        ['VWO', 0.5, 'Funds & ETFs', FUNDS.VWO, 'etf'],
      ],
    }),
  with_bonds: () =>
    account({
      h: [
        ['AGG', 0.5, 'Funds & ETFs', FUNDS.AGG, 'etf'],
        ['TKA', 0.2, T, tech(1.3)],
        ['FNA', 0.15, 'Financials', { beta: 1, group: 'fin' }],
        ['HLA', 0.15, 'Health Care', { beta: 0.7, group: 'health' }],
      ],
    }),
  short_history: () =>
    account({
      boughtOn: 258,
      h: [
        ['NEW', 0.6, T, { ...tech(1.4), days: 12 }],
        ['FNA', 0.4, 'Financials', { beta: 1, days: 12 }],
      ],
    }),
  stale_prices: () => {
    const a = account({
      h: [
        ['TKA', 0.5, T, tech(1.4)],
        ['OLD', 0.5, 'Industrials', { beta: 1 }],
      ],
    });
    delete a.closes.OLD;
    return a;
  },
  delisted: () =>
    account({
      h: [
        ['TKA', 0.5, T, tech(1.4)],
        ['GONE', 0.5, 'Industrials', { beta: 1, to: '2026-11-02' }],
      ],
    }),
  cash_heavy: () =>
    account({
      cash: 3_000_000,
      h: [
        ['TKA', 0.5, T, tech(1.4)],
        ['FNA', 0.5, 'Financials', { beta: 1, group: 'fin' }],
      ],
    }),
  overlapping_etfs: () => ({
    ...account({
      h: [
        ['VTI', 0.4, 'Funds & ETFs', FUNDS.VTI, 'etf'],
        ['VTV', 0.4, 'Funds & ETFs', FUNDS.VTV, 'etf'],
        ['TKA', 0.2, T, tech(1.4)],
      ],
    }),
    fundHoldings: {
      VTI: {
        reportDate: '2026-09-30',
        rows: [
          { ticker: 'TKA', pct: 6 },
          { ticker: 'FNA', pct: 4 },
          { ticker: 'HLA', pct: 3 },
        ],
      },
      VTV: {
        reportDate: '2026-09-30',
        rows: [
          { ticker: 'FNA', pct: 7 },
          { ticker: 'HLA', pct: 5 },
        ],
      },
    },
  }),
  org_fund: () =>
    account({
      source: 'fund',
      h: [
        ['TKA', 0.4, T, tech(1.4)],
        ['FNA', 0.3, 'Financials', { beta: 1, group: 'fin' }],
        ['HLA', 0.3, 'Health Care', { beta: 0.7, group: 'health' }],
      ],
    }),
};
export { DAYS };
