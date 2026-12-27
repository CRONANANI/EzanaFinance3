/**
 * Diversification strategies (Dec 27 2026): general rules that read a portfolio's own figures
 * and offer the two to four that fit. Each says why it applies, what it changes, what it may
 * reduce, what it adds, and what has not been tested. None is a recommendation, and none
 * states an expected return or a risk reduction that was not calculated.
 *
 * Fund candidates are a fixed research universe of broad funds, one entry per role. Which of
 * them appear depends on the roles a strategy asks for and on measured correlation with THIS
 * portfolio; a fund whose sector the portfolio is already heavy in is never offered.
 *
 * Pure and client-safe.
 */
const p0 = (x) => `${Math.round(x * 100)}%`;
const step5 = (x) => Math.round(x * 20) / 20;

export const FUND_UNIVERSE = [
  { ticker: 'VTV', name: 'Vanguard Value ETF', role: 'style', asset: 'US equity' },
  { ticker: 'RSP', name: 'Invesco S&P 500 Equal Weight ETF', role: 'core', asset: 'US equity' },
  { ticker: 'VTI', name: 'Vanguard Total Stock Market ETF', role: 'core', asset: 'US equity' },
  {
    ticker: 'XLF',
    name: 'Financial Select Sector SPDR',
    role: 'sector',
    sector: 'Financials',
    asset: 'US equity',
  },
  {
    ticker: 'XLV',
    name: 'Health Care Select Sector SPDR',
    role: 'sector',
    sector: 'Health Care',
    asset: 'US equity',
  },
  {
    ticker: 'XLE',
    name: 'Energy Select Sector SPDR',
    role: 'sector',
    sector: 'Energy',
    asset: 'US equity',
  },
  {
    ticker: 'XLP',
    name: 'Consumer Staples Select Sector SPDR',
    role: 'sector',
    sector: 'Consumer Staples',
    asset: 'US equity',
  },
  {
    ticker: 'XLU',
    name: 'Utilities Select Sector SPDR',
    role: 'sector',
    sector: 'Utilities',
    asset: 'US equity',
  },
  {
    ticker: 'XLI',
    name: 'Industrial Select Sector SPDR',
    role: 'sector',
    sector: 'Industrials',
    asset: 'US equity',
  },
  {
    ticker: 'VEA',
    name: 'Vanguard Developed Markets ETF',
    role: 'international',
    asset: 'International equity',
  },
  {
    ticker: 'VWO',
    name: 'Vanguard Emerging Markets ETF',
    role: 'international',
    asset: 'International equity',
  },
  {
    ticker: 'AGG',
    name: 'iShares Core US Aggregate Bond ETF',
    role: 'bonds',
    asset: 'Fixed income',
  },
  { ticker: 'IEF', name: 'iShares 7-10 Year Treasury ETF', role: 'bonds', asset: 'Fixed income' },
  { ticker: 'GLD', name: 'SPDR Gold Shares', role: 'commodities', asset: 'Commodity' },
  { ticker: 'VYM', name: 'Vanguard High Dividend Yield ETF', role: 'income', asset: 'US equity' },
  { ticker: 'SCHD', name: 'Schwab US Dividend Equity ETF', role: 'income', asset: 'US equity' },
];
const FUND = new Map(FUND_UNIVERSE.map((f) => [f.ticker, f]));

/**
 * The figures the rules read. Everything may be null; a rule that needs a missing figure does
 * not apply. `bondShare` and `fundShare` come from recorded security types and fund facts.
 */
export function diagnose({ snap, sectors, risk, study, classes, companies = [], funds = [] }) {
  const top = sectors.find(
    (s) => s.sector && s.sector !== 'Unclassified' && !/fund/i.test(s.sector),
  );
  const total = snap.total || 1;
  const share = (k) => (classes?.find((c) => c.id === k)?.value || 0) / total;
  /* A broad fund is not one company, so it is never the single-name or risk concentration. */
  const isFund = new Set(funds);
  const lead =
    risk?.status === 'ok'
      ? [...risk.holdings]
          .filter((h) => !isFund.has(h.ticker))
          .sort((a, b) => (b.riskShare ?? 0) - (a.riskShare ?? 0))[0]
      : null;
  return {
    count: snap.count,
    largest: companies[0] || null,
    largestHolding: snap.largest,
    fundShare: snap.invested > 0 ? share('fund') + share('bond') : 0,
    companies: companies.length,
    top5: snap.top5,
    effective: snap.effectiveHoldings,
    topSector: top?.sector || null,
    topSectorWeight: top?.weight ?? null,
    topSectorCount: top?.count ?? 0,
    cash: snap.cash / total,
    funds: share('fund'),
    bonds: share('bond'),
    stocks: share('stock'),
    /* The benchmark study reads the account itself; the holdings replay is the fallback. */
    beta: study?.beta ?? risk?.beta ?? null,
    correlation: study?.correlation ?? risk?.correlation ?? null,
    volatility: study?.volatility ?? risk?.volatility ?? null,
    benchmarkVolatility: study?.benchmarkVolatility ?? null,
    riskLead:
      lead && lead.riskShare != null
        ? {
            ticker: lead.ticker,
            share: lead.riskShare,
            weight: lead.weight,
            invested: companies.find((c) => c.ticker === lead.ticker)?.weight ?? lead.weight,
          }
        : null,
  };
}

/** Limits derived from the portfolio, never fixed: about half the largest position and a bit
 *  over half the top sector, to the nearest 5%. They are starting points to change. */
export const starterLimits = (d) => ({
  position: d.largest?.weight >= 0.15 ? Math.max(0.05, step5(d.largest.weight / 2)) : null,
  sector: d.topSectorWeight ? Math.max(0.2, step5(d.topSectorWeight * 0.55)) : null,
});

/* shift: the illustrative share of every holding moved into something new, where no single
   limit describes the strategy. */
const RULES = [
  {
    id: 'sector_balanced',
    name: 'Sector-balanced equity',
    icon: 'bi-pie-chart',
    objective: 'Less reliance on one sector',
    goals: ['correlation', 'drawdown'],
    fit: (d) => (d.topSectorWeight >= 0.35 ? 2 + d.topSectorWeight * 2 : 0),
    why: (d) =>
      `${d.topSector} is ${p0(d.topSectorWeight)} of invested value, so one set of business conditions drives most of the result.`,
    changes: (d) => `${d.topSector} weight down, sectors you hold little of up.`,
    reduces: 'Losses that come from one industry’s news, spending or regulation.',
    adds: (d) =>
      `You give up part of any further ${d.topSector} gains. Sectors still fall together in broad sell-offs.`,
    preserves: 'Stays all equity.',
    needs: 'Your view on which sectors you understand well enough to own.',
    roles: ['sector'],
    rules: (d, l) => ({ sectorCaps: { [d.topSector]: l.sector }, maxPosition: l.position }),
  },
  {
    id: 'position_limit',
    name: 'Core and satellite',
    icon: 'bi-bullseye',
    objective: 'Keep conviction, limit single-company risk',
    goals: ['drawdown'],
    fit: (d) => (d.largest?.weight >= 0.15 && d.stocks > 0.3 ? 1.6 + d.largest.weight * 3 : 0),
    why: (d) =>
      `${d.largest.ticker} alone is ${p0(d.largest.weight)} and the top five are ${p0(d.top5)} of invested value.`,
    changes: () =>
      'A broad fund becomes the core; your high-conviction names become smaller satellites.',
    reduces: 'Damage from one company’s bad result.',
    adds: () =>
      'A market-wide core raises correlation with the index, the opposite of mirroring it less.',
    preserves: 'Keeps every current name.',
    needs: 'Which positions you would keep at full size.',
    roles: ['core'],
    rules: (d, l) => ({ maxPosition: l.position }),
  },
  {
    id: 'lower_beta',
    name: 'Lower-beta equity',
    icon: 'bi-activity',
    objective: 'Smaller swings with the market',
    goals: ['volatility', 'beta', 'drawdown'],
    fit: (d) => (d.beta >= 1.15 ? 1.4 + (d.beta - 1) * 2.5 : 0),
    why: (d) =>
      `Measured beta is ${d.beta.toFixed(2)}: on average the portfolio moved more than the benchmark, up and down.`,
    changes: () =>
      'Shifts weight from the holdings with the highest beta to groups that have moved less.',
    reduces: 'Average sensitivity to market moves.',
    adds: () =>
      'Likely to lag in strong rallies. Low-beta sectors can be sensitive to interest rates.',
    preserves: 'Stays all equity.',
    needs: 'Whether past betas held in other market conditions.',
    roles: ['sector', 'style'],
    lowBeta: true,
    rules: (d, l) => (l.position ? { maxPosition: l.position } : { shift: 0.2 }),
  },
  {
    id: 'multi_asset',
    name: 'Multi-asset',
    icon: 'bi-layers',
    objective: 'Return sources other than equities',
    goals: ['volatility', 'drawdown', 'correlation'],
    fit: (d) => (d.bonds < 0.1 ? 1.5 + (d.beta > 1 ? 0.4 : 0) : 0),
    why: (d) =>
      d.bonds > 0
        ? `Bonds are ${p0(d.bonds)} of the account.`
        : 'No bond holding is recorded, so almost everything rides on equities.',
    changes: () => 'Moves part of equities into bonds or commodities.',
    reduces: 'Dependence on equity markets as a whole.',
    adds: () =>
      'Interest rate risk, and probably slower growth in strong equity years. Bonds and stocks have fallen together at times.',
    preserves: 'Changes the all-equity approach.',
    needs: 'When you will need the money, which Sonar does not know.',
    roles: ['bonds', 'commodities'],
    rules: (d, l) => ({ shift: 0.2, maxPosition: l.position }),
  },
  {
    id: 'international',
    name: 'International equity',
    icon: 'bi-globe2',
    objective: 'Economies outside the US',
    goals: ['geography', 'correlation'],
    fit: (d) => (d.stocks > 0.5 ? 1.1 : 0.4),
    why: () => 'No international fund is recorded in the portfolio.',
    changes: () => 'Adds companies listed and mostly earning outside the US.',
    reduces: 'Reliance on one economy, currency and policy setting.',
    adds: () =>
      'Currency risk and, in emerging markets, political risk. Large US companies already earn abroad, so the change can be smaller than it looks.',
    preserves: 'Stays all equity.',
    needs: 'Revenue by country for what you own, which is not stored.',
    roles: ['international'],
    skipIfHeld: true,
    rules: (d, l) => ({ shift: 0.2, maxPosition: l.position }),
  },
  {
    id: 'risk_budget',
    name: 'Risk-budgeted weights',
    icon: 'bi-sliders',
    objective: 'Size positions by risk, not by dollars',
    goals: ['volatility'],
    fit: (d) =>
      d.riskLead && d.riskLead.share - d.riskLead.weight >= 0.08
        ? 1.5 + (d.riskLead.share - d.riskLead.weight) * 4
        : 0,
    why: (d) =>
      `${d.riskLead.ticker} is ${p0(d.riskLead.weight)} of the account but ${p0(d.riskLead.share)} of its measured variance.`,
    changes: (d) =>
      `${d.riskLead.ticker} down until its share of risk is closer to its share of money.`,
    reduces: 'One holding dominating day-to-day swings.',
    adds: () =>
      'Relies on past volatility and correlation, which shift. Raises turnover if followed closely.',
    preserves: 'Keeps your current names.',
    needs: 'A longer history to see how stable the risk shares are.',
    roles: [],
    rules: (d) => ({
      targets: {
        [d.riskLead.ticker]: Math.max(
          0.05,
          step5((d.riskLead.invested * d.riskLead.weight) / d.riskLead.share),
        ),
      },
    }),
  },
  {
    id: 'income',
    name: 'Income-oriented equity',
    icon: 'bi-cash-coin',
    objective: 'Dividends as part of the return',
    goals: ['income'],
    fit: () => 0.2,
    why: () => 'You asked about income.',
    changes: () => 'Adds companies chosen for their dividends.',
    reduces: 'Reliance on price gains alone.',
    adds: () =>
      'Dividends can be cut, are often taxed each year, and high yields can signal trouble.',
    preserves: 'Stays all equity.',
    needs: 'Dividend history for your current holdings, which is not loaded.',
    roles: ['income'],
    onlyFor: 'income',
    rules: (d, l) => ({ shift: 0.2, maxPosition: l.position }),
  },
];

/** The two to four strategies that fit, best first. Fewer when fewer fit. */
export function pickStrategies(d, { objective = null, held = [], max = 3, only = [] } = {}) {
  /* A follow-up about "these strategies" keeps the ones the reader was shown. */
  if (only.length) {
    const same = pickStrategies(d, { objective, held, max: RULES.length }).filter((s) =>
      only.includes(s.id),
    );
    if (same.length) return same.sort((a, b) => only.indexOf(a.id) - only.indexOf(b.id));
  }
  const l = starterLimits(d);
  const has = new Set(held);
  const heldRoles = new Set(FUND_UNIVERSE.filter((f) => has.has(f.ticker)).map((f) => f.role));
  return RULES.filter((s) => !s.onlyFor || s.onlyFor === objective)
    .map((s) => ({ s, score: s.fit(d) }))
    .filter((x) => x.score > 0 && !(x.s.skipIfHeld && x.s.roles.some((r) => heldRoles.has(r))))
    .map((x) => ({ ...x, score: x.score + (objective && x.s.goals.includes(objective) ? 2.5 : 0) }))
    .sort((a, b) => b.score - a.score || a.s.id.localeCompare(b.s.id))
    .slice(0, objective ? Math.max(max, 3) : max)
    .map(({ s }) => ({
      id: s.id,
      name: s.name,
      icon: s.icon,
      objective: s.objective,
      why: s.why(d),
      changes: s.changes(d),
      reduces: s.reduces,
      adds: s.adds(d),
      preserves: s.preserves,
      needs: s.needs,
      roles: s.roles,
      lowBeta: Boolean(s.lowBeta),
      rules: s.rules(d, l),
    }));
}

/** Funds worth measuring for these strategies, before any price is read. */
export function candidatePool(strategies, d, held = []) {
  const roles = new Set(strategies.flatMap((s) => s.roles));
  const has = new Set(held);
  return FUND_UNIVERSE.filter(
    (f) => roles.has(f.role) && !has.has(f.ticker) && !(f.sector && f.sector === d.topSector),
  ).map((f) => f.ticker);
}

/** Up to two measured funds per strategy: lowest correlation with the portfolio first, or
 *  lowest beta where that is the point. A fund with no measurement is not offered. */
export function attachCandidates(strategies, measured) {
  return strategies.map((s) => {
    const list = measured
      .map((m) => ({ ...FUND.get(m.ticker), ...m }))
      .filter((m) => s.roles.includes(m.role) && m.correlation != null)
      .sort((a, b) => (s.lowBeta ? a.beta - b.beta : a.correlation - b.correlation))
      .slice(0, 2);
    return { ...s, candidates: list };
  });
}
