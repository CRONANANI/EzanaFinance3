/**
 * What Sonar may research as an addition to a portfolio (Dec 27 2026).
 *
 * Two sources, both bounded:
 *   FUNDS   a reviewed catalogue of large US-listed funds, one line of fact each. The 16 of
 *           Phase I are marked `base` and are the fallback when nothing wider can be priced.
 *   stocks  large US companies read from the newest public holdings of a broad index fund and
 *           classified by the sector table (stockPool), only when a question asks for them.
 *
 * Leveraged, inverse and single-stock funds are never candidates. Pure and client-safe.
 */
const F = (ticker, name, role, asset, extra = {}) => ({ ticker, name, role, asset, ...extra });
const US = 'US equity';
const INTL = 'International equity';
const BOND = 'Fixed income';
const sector = (ticker, name, s, base = false) =>
  F(ticker, name, 'sector', US, { sector: s, ...(base ? { base } : {}) });

export const FUNDS = [
  F('VTI', 'Vanguard Total Stock Market ETF', 'core', US, { base: true }),
  F('RSP', 'Invesco S&P 500 Equal Weight ETF', 'core', US, { base: true }),
  F('IWM', 'iShares Russell 2000 ETF', 'core', US),
  F('VTV', 'Vanguard Value ETF', 'style', US, { base: true }),
  F('VUG', 'Vanguard Growth ETF', 'growth', US),
  F('QUAL', 'iShares MSCI USA Quality Factor ETF', 'growth', US),
  F('MTUM', 'iShares MSCI USA Momentum Factor ETF', 'growth', US),
  F('USMV', 'iShares MSCI USA Min Vol Factor ETF', 'style', US),
  sector('XLF', 'Financial Select Sector SPDR', 'Financials', true),
  sector('XLV', 'Health Care Select Sector SPDR', 'Health Care', true),
  sector('XLE', 'Energy Select Sector SPDR', 'Energy', true),
  sector('XLP', 'Consumer Staples Select Sector SPDR', 'Consumer Staples', true),
  sector('XLU', 'Utilities Select Sector SPDR', 'Utilities', true),
  sector('XLI', 'Industrial Select Sector SPDR', 'Industrials', true),
  sector('XLB', 'Materials Select Sector SPDR', 'Materials'),
  sector('XLC', 'Communication Services Select Sector SPDR', 'Communication Services'),
  sector('XLY', 'Consumer Discretionary Select Sector SPDR', 'Consumer Discretionary'),
  sector('XLK', 'Technology Select Sector SPDR', 'Information Technology'),
  F('VNQ', 'Vanguard Real Estate ETF', 'realestate', 'Real estate', { sector: 'Real Estate' }),
  F('VEA', 'Vanguard Developed Markets ETF', 'international', INTL, { base: true }),
  F('VWO', 'Vanguard Emerging Markets ETF', 'international', INTL, { base: true }),
  F('VXUS', 'Vanguard Total International Stock ETF', 'international', INTL),
  F('AGG', 'iShares Core US Aggregate Bond ETF', 'bonds', BOND, { base: true }),
  F('IEF', 'iShares 7-10 Year Treasury ETF', 'bonds', BOND, { base: true }),
  F('TLT', 'iShares 20+ Year Treasury ETF', 'bonds', BOND),
  F('SHY', 'iShares 1-3 Year Treasury ETF', 'bonds', BOND),
  F('TIP', 'iShares TIPS Bond ETF', 'bonds', BOND),
  F('LQD', 'iShares iBoxx Investment Grade Corporate Bond ETF', 'bonds', BOND),
  F('BNDX', 'Vanguard Total International Bond ETF', 'bonds', BOND),
  F('BIL', 'SPDR Bloomberg 1-3 Month T-Bill ETF', 'cashlike', 'Cash equivalent'),
  F('SGOV', 'iShares 0-3 Month Treasury Bond ETF', 'cashlike', 'Cash equivalent'),
  F('GLD', 'SPDR Gold Shares', 'commodities', 'Commodity', { base: true }),
  F('DBC', 'Invesco DB Commodity Index Tracking Fund', 'commodities', 'Commodity'),
  F('VYM', 'Vanguard High Dividend Yield ETF', 'income', US, { base: true }),
  F('SCHD', 'Schwab US Dividend Equity ETF', 'income', US, { base: true }),
  F('VIG', 'Vanguard Dividend Appreciation ETF', 'income', US),
];
export const FUND = new Map(FUNDS.map((f) => [f.ticker, f]));
/** Kept for callers and tests of Phase I. */
export const FUND_UNIVERSE = FUNDS.filter((f) => f.base);

/* ── what kind of fund a holding is ────────────────────────────────────── */

const LEVERAGED =
  /^(TQQQ|SQQQ|UPRO|SPXU|SPXL|SPXS|SOXL|SOXS|TNA|TZA|SSO|SDS|QLD|QID|UVXY|SVXY|LABU|LABD|YINN|YANG|FAS|FAZ|FNGU|FNGD|TECL|TECS|TMF|TMV|UCO|SCO|BOIL|KOLD|NUGT|DUST|JNUG)$/;
const SINGLE =
  /^(NVDL|NVDX|NVDD|TSLL|TSLQ|TSLT|AAPU|AAPD|AMZU|MSFU|METU|GGLL|CONL|MSTU|MSTX|MSTZ|PLTU|AMDL)$/;
const BONDS =
  /^(AGG|BND|IEF|TLT|SHY|LQD|HYG|JNK|MUB|VTEB|VCIT|VCSH|BNDX|TIP|GOVT|IEI|SPTL|SCHZ|BSV|BIV|BLV|VGIT|VGLT|VGSH|EMB)$/;
const CASHLIKE = /^(BIL|SGOV|SHV|USFR|TFLO|JPST|ICSH|MINT)$/;
const COMMODITY = /^(GLD|IAU|SLV|GLDM|DBC|PDBC|USO|UNG|DBA|CPER|SGOL|SIVR)$/;
const SECTOR_FUND = {
  XLK: 'Information Technology',
  VGT: 'Information Technology',
  SMH: 'Information Technology',
  SOXX: 'Information Technology',
  IGV: 'Information Technology',
  FTEC: 'Information Technology',
  XLF: 'Financials',
  VFH: 'Financials',
  KRE: 'Financials',
  KBE: 'Financials',
  XLV: 'Health Care',
  VHT: 'Health Care',
  IBB: 'Health Care',
  XBI: 'Health Care',
  XLE: 'Energy',
  VDE: 'Energy',
  XOP: 'Energy',
  OIH: 'Energy',
  XLP: 'Consumer Staples',
  VDC: 'Consumer Staples',
  XLU: 'Utilities',
  VPU: 'Utilities',
  XLI: 'Industrials',
  VIS: 'Industrials',
  ITA: 'Industrials',
  XAR: 'Industrials',
  XLB: 'Materials',
  VAW: 'Materials',
  XLRE: 'Real Estate',
  VNQ: 'Real Estate',
  XLC: 'Communication Services',
  VOX: 'Communication Services',
  XLY: 'Consumer Discretionary',
  VCR: 'Consumer Discretionary',
};
const THEMATIC =
  /^(ARKK|ARKG|ARKW|ARKF|ARKQ|BOTZ|CIBR|HACK|ICLN|TAN|LIT|URA|JETS|MSOS|BLOK|ESPO|SKYY|FINX|ROBO|AIQ|CHAT)$/;

const KIND_LABEL = {
  leveraged: 'Leveraged or inverse fund',
  single: 'Single-stock fund',
  sector: 'Sector fund',
  thematic: 'Thematic fund',
  bond: 'Bond fund',
  cash: 'Cash-equivalent fund',
  commodity: 'Commodity fund',
  broad: 'Broad fund',
  unknown: 'Fund, type not known',
};

/**
 * The kind of fund, or null for something that is not a fund. `broad` is only ever a fund the
 * catalogue or its name says is broad; an unrecognized fund is `unknown`, never assumed broad.
 */
export function fundKind({ ticker = '', name = '', type = '', sector: s = '' }) {
  const t = String(ticker || '').toUpperCase();
  const text = `${name} ${type}`;
  const known = FUND.get(t);
  const isFund =
    known ||
    SECTOR_FUND[t] ||
    LEVERAGED.test(t) ||
    SINGLE.test(t) ||
    THEMATIC.test(t) ||
    BONDS.test(t) ||
    CASHLIKE.test(t) ||
    COMMODITY.test(t) ||
    /\b(etf|etn|fund|trust shares)\b/i.test(`${text} ${s}`) ||
    /\bbond\b/i.test(type);
  if (!isFund) return null;
  const kind = SINGLE.test(t)
    ? 'single'
    : LEVERAGED.test(t) ||
        /\b(2x|3x|-1x|ultra(pro|short)?|inverse|leveraged|daily (bull|bear))\b/i.test(text)
      ? 'leveraged'
      : CASHLIKE.test(t)
        ? 'cash'
        : BONDS.test(t) || /\b(bond|treasur\w+|fixed income|aggregate)\b/i.test(text)
          ? 'bond'
          : COMMODITY.test(t) || /\b(gold|silver|commodity|oil fund)\b/i.test(text)
            ? 'commodity'
            : SECTOR_FUND[t] || /\bselect sector\b/i.test(text)
              ? 'sector'
              : THEMATIC.test(t)
                ? 'thematic'
                : known ||
                    /\b(s&p 500|total (stock|market|world|international)|russell|broad market|msci|emerging markets|developed markets|dividend|nasdaq-?100|index fund)\b/i.test(
                      text,
                    ) ||
                    /^(SPY|IVV|VOO|SPLG|QQQ|QQQM|DIA|ITOT|SCHB|SCHX|IWB|IWV|VT|ACWI|VEU|IXUS|IEFA|EFA|IEMG|EEM|IJH|IJR|VB|VO|MDY|SCHF|SCHG|SCHV|IWF|IWD|DGRO|HDV|DVY|SDY|JEPI|MOAT|SPLV)$/.test(
                      t,
                    )
                  ? 'broad'
                  : 'unknown';
  return { kind, label: KIND_LABEL[kind], sector: SECTOR_FUND[t] || known?.sector || null };
}

/* ── the pool a question may screen ────────────────────────────────────── */

/** Fund roles that serve each goal; used to keep the priced pool small. */
const ROLES_FOR = {
  correlation: ['bonds', 'commodities', 'international', 'sector', 'cashlike'],
  volatility: ['bonds', 'cashlike', 'style', 'sector', 'income'],
  beta: ['bonds', 'cashlike', 'style', 'sector'],
  drawdown: ['bonds', 'cashlike', 'commodities', 'style', 'sector'],
  preservation: ['cashlike', 'bonds'],
  geography: ['international'],
  assets: ['bonds', 'commodities', 'realestate', 'cashlike'],
  income: ['income', 'bonds', 'realestate'],
  distinct: ['bonds', 'commodities', 'international', 'sector', 'realestate'],
  position: ['core', 'sector'],
  sector: ['sector', 'core'],
};
export const MAX_POOL = 24;

/**
 * Funds worth pricing for these goals and strategy roles, most relevant first, bounded.
 * A fund is left out when it is held, excluded by the reader, or is in the sector the
 * portfolio already leans on.
 */
export function fundPool({ roles = [], goals = [], avoid = [], held = [], topSector = null }) {
  const want = [...new Set([...roles, ...goals.flatMap((g) => ROLES_FOR[g] || [])])];
  const has = new Set(held);
  const out = new Set([
    ...(avoid.includes('bonds') ? ['bonds', 'cashlike'] : []),
    ...(avoid.includes('cash') ? ['cashlike'] : []),
    ...(avoid.includes('commodities') ? ['commodities'] : []),
    ...(avoid.includes('international') ? ['international'] : []),
  ]);
  if (avoid.includes('funds')) return [];
  return FUNDS.filter(
    (f) =>
      want.includes(f.role) &&
      !out.has(f.role) &&
      !(avoid.includes('international') && f.ticker === 'BNDX') &&
      !has.has(f.ticker) &&
      !(f.sector && f.sector === topSector),
  )
    .sort(
      (a, b) => want.indexOf(a.role) - want.indexOf(b.role) || (b.base ? 1 : 0) - (a.base ? 1 : 0),
    )
    .slice(0, MAX_POOL);
}

/**
 * Large companies in sectors the portfolio holds little of, from a broad fund's public
 * holdings (largest first) and the sector table.
 */
export function stockPool({ constituents = [], sectorOf = {}, held = [], sectors = [], max = 12 }) {
  const has = new Set(held);
  const weight = Object.fromEntries(sectors.map((s) => [s.sector, s.weight]));
  const per = new Map();
  const out = [];
  for (const c of constituents) {
    const s = sectorOf[c.ticker];
    if (!s || has.has(c.ticker) || (weight[s] || 0) >= 0.1 || (per.get(s) || 0) >= 2) continue;
    per.set(s, (per.get(s) || 0) + 1);
    out.push({
      ticker: c.ticker,
      name: c.name || c.ticker,
      role: 'stock',
      asset: 'US company',
      sector: s,
    });
    if (out.length >= max) break;
  }
  return out;
}
