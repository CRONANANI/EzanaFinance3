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
  VUG: FUND(37, { beta: 1.15, group: 'tech', g: 0.35 }),
  QUAL: FUND(38, { beta: 1, group: 'tech', g: 0.12 }),
  MTUM: FUND(39, { beta: 1.1, group: 'tech', g: 0.3, noise: 0.003 }),
  USMV: FUND(40, { beta: 0.65, group: 'staples', g: 0.3 }),
  XLB: FUND(41, { beta: 1, group: 'mat', g: 0.8 }),
  XLC: FUND(42, { beta: 1.05, group: 'tech', g: 0.3, noise: 0.003 }),
  XLY: FUND(43, { beta: 1.15, group: 'cons', g: 0.7 }),
  XLK: FUND(44, { beta: 1.2, group: 'tech', g: 0.8 }),
  VNQ: FUND(45, { beta: 0.8, group: 'prop' }),
  VXUS: FUND(46, { beta: 0.72, group: 'intl', g: 0.9 }),
  TLT: FUND(47, { beta: -0.05, group: 'bond', g: 1.1 }),
  SHY: FUND(48, { beta: 0, group: 'bond', g: 0.08, noise: 0.0003 }),
  TIP: FUND(49, { beta: 0.03, group: 'bond', g: 0.4 }),
  LQD: FUND(50, { beta: 0.12, group: 'bond', g: 0.55 }),
  BNDX: FUND(51, { beta: 0.02, group: 'bond', g: 0.25 }),
  BIL: FUND(52, { beta: 0, noise: 0.00005, drift: 0.00016 }),
  SGOV: FUND(53, { beta: 0, noise: 0.00005, drift: 0.00016 }),
  DBC: FUND(54, { beta: 0.15, group: 'energy', g: 0.6, noise: 0.006 }),
  VIG: FUND(55, { beta: 0.8, group: 'value', g: 0.35 }),
};
/** Synthetic full-market volume for a set of bars: about `dollars` a day. */
export const withVolume = (bars, dollars) => {
  const r = rng(Math.round(dollars) % 9973);
  return bars.map((b) => ({ ...b, volume: Math.round((dollars / b.close) * (0.8 + 0.4 * r())) }));
};
/** Synthetic economic series on the same days: levels that change a little each day. */
export const MACRO = (() => {
  const walk = (seed, start, step) => {
    const r = rng(seed);
    let v = start;
    return DAYS.map((date) => ({ date, value: Number((v += step * normal(r)).toFixed(3)) }));
  };
  return {
    DGS10: walk(71, 4.2, 0.05),
    T10YIE: walk(72, 2.3, 0.02),
    DTWEXBGS: walk(73, 120, 0.4),
    DCOILWTICO: walk(74, 70, 1.4),
    DGS3MO: DAYS.map((date, i) => ({ date, value: Number((4 - i * 0.002).toFixed(3)) })),
  };
})();
/** A quarterly payer: `amount` a share, raised by `growth` each year. */
export const quarterly = (amount, { growth = 0, until = '2026-12-10', n = 12 } = {}) =>
  Array.from({ length: n }, (_, k) => {
    const d = new Date(`${until}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 91 * k);
    return {
      exDate: d.toISOString().slice(0, 10),
      amount: Number((amount / (1 + growth) ** Math.floor(k / 4)).toFixed(4)),
      special: false,
    };
  }).reverse();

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
/** A synthetic N-PORT filing: the rows given, all US shares unless a country is named. */
export const filing = (rows, asset = 'EC') => ({
  reportDate: '2026-09-30',
  rows: rows.map(([ticker, pct, country = 'US']) => ({
    ticker,
    name: ticker,
    pct,
    asset,
    country,
  })),
});
/** A made-up index fund filing with round sector weights, for sector-against-index answers. */
export const INDEX = {
  fund: filing([
    ['IXA', 30],
    ['IXB', 20],
    ['IXC', 25],
    ['IXD', 20],
    ['IXZ', 5],
  ]),
  sectorOf: {
    IXA: 'Information Technology',
    IXB: 'Health Care',
    IXC: 'Financials',
    IXD: 'Energy',
  },
};

export const PORTFOLIOS = {
  diversified_etf: () => ({
    ...account({
      h: [
        ['VTI', 0.4, 'Funds & ETFs', FUNDS.VTI, 'etf'],
        ['VEA', 0.2, 'Funds & ETFs', FUNDS.VEA, 'etf'],
        ['AGG', 0.3, 'Funds & ETFs', FUNDS.AGG, 'etf'],
        ['GLD', 0.1, 'Funds & ETFs', FUNDS.GLD, 'etf'],
      ],
    }),
    funds: {
      VTI: filing([
        ['TKA', 7],
        ['TKB', 6],
        ['FNA', 5],
        ['HLA', 4],
        ['CDA', 3],
        ['UTA', 60],
      ]),
      VEA: filing([
        ['EUA', 40, 'DE'],
        ['JPA', 35, 'JP'],
        ['UKA', 20, 'GB'],
      ]),
      AGG: filing([[null, 55]], 'DBT'),
    },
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
    funds: {
      VTI: filing([
        ['TKA', 6],
        ['TKB', 5],
        ['FNA', 4],
        ['HLA', 3],
        ['CDA', 2],
      ]),
      VTV: filing([
        ['FNA', 7],
        ['HLA', 5],
        ['HLB', 4],
      ]),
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
