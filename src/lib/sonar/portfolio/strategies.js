/**
 * Diversification strategies (Dec 27 2026): general rules that read a portfolio's own figures
 * and offer the two to four that fit. Each says why it applies, what it changes, what it may
 * reduce, what it adds, and what has not been tested. None is a recommendation, and none
 * states an expected return or a risk reduction that was not calculated.
 *
 * What a strategy would buy comes from the staged screen (impact.js) over the catalogue in
 * universe.js, ranked by its measured effect on THIS portfolio for the reader's own goal. A
 * strategy that conflicts with something the reader asked to keep or avoid is not offered.
 *
 * Pure and client-safe.
 */
const p0 = (x) => `${Math.round(x * 100)}%`;
const step5 = (x) => Math.round(x * 20) / 20;

import { FUNDS } from './universe.js';

export { FUND_UNIVERSE } from './universe.js';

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
            /* A holding without prices is in neither figure. */
            base: risk?.skipped?.length ? 'what could be measured' : 'the account',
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

/** Whether the reader asked to keep this. */
const keeps = (o, kind, value = null) =>
  o.keep.some((k) => k.kind === kind && (value == null || k.value === value));

/* shift: the illustrative share of every holding moved into something new, where no single
   limit describes the strategy. */
const RULES = [
  {
    id: 'sector_balanced',
    name: 'Sector-balanced equity',
    icon: 'bi-pie-chart',
    objective: 'Less reliance on one sector',
    goals: ['sector', 'drawdown'],
    conflicts: (d, o) => keeps(o, 'sector', d.topSector) || keeps(o, 'growth'),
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
    goals: ['position'],
    conflicts: (d, o) =>
      keeps(o, 'ticker', d.largest?.ticker) ||
      keeps(o, 'growth') ||
      keeps(o, 'sector', d.topSector),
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
    conflicts: (d, o) => keeps(o, 'growth') || keeps(o, 'sector', d.topSector),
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
    goals: ['volatility', 'drawdown', 'correlation', 'assets', 'beta', 'distinct', 'preservation'],
    conflicts: (d, o) =>
      keeps(o, 'equity') || (o.avoid.includes('bonds') && o.avoid.includes('commodities')),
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
    goals: ['geography', 'correlation', 'distinct'],
    conflicts: (d, o) => o.avoid.includes('international'),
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
    goals: ['volatility', 'position'],
    fit: (d) =>
      d.riskLead && d.riskLead.share - d.riskLead.weight >= 0.08
        ? 1.5 + (d.riskLead.share - d.riskLead.weight) * 4
        : 0,
    why: (d) =>
      `${d.riskLead.ticker} is ${p0(d.riskLead.weight)} of ${d.riskLead.base} but ${p0(d.riskLead.share)} of its measured variance.`,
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
    fit: (d, o) =>
      o.goals.includes('income') ? 2.5 : o.keep.some((k) => k.kind === 'income') ? 4 : 0,
    why: () => 'You asked about income.',
    changes: () => 'Adds companies chosen for their dividends.',
    reduces: 'Reliance on price gains alone.',
    adds: () =>
      'Dividends can be cut, are often taxed each year, and high yields can signal trouble.',
    preserves: 'Stays all equity.',
    needs: 'How much income you need, and when.',
    roles: ['income'],
    rules: (d, l) => ({ shift: 0.2, maxPosition: l.position }),
  },
  {
    id: 'within_sector',
    name: 'Same sector, more companies',
    icon: 'bi-diagram-3',
    objective: 'Keep the sector, rely less on one company in it',
    goals: ['position'],
    fit: (d, o) =>
      keeps(o, 'sector', d.topSector) && d.topSectorCount > 1 && d.largest?.weight >= 0.15
        ? 3.2
        : 0,
    why: (d) =>
      `You want to keep ${d.topSector}. ${d.largest.ticker} is ${p0(d.largest.weight)} of invested value, so the company risk can fall while the sector weight stays at ${p0(d.topSectorWeight)}.`,
    changes: (d) =>
      `${d.largest.ticker} down, your other ${d.topSector} holdings up by the same amount.`,
    reduces: 'Damage from one company’s bad result.',
    adds: (d) =>
      `None of the ${d.topSector} risk goes away: a fall across the sector hurts just as much.`,
    preserves: 'Keeps the sector exposure you asked to keep.',
    needs: 'Whether you want the sector, or only some companies in it.',
    roles: [],
    rules: (d, l) => ({ maxPosition: l.position, to: 'peers' }),
  },
  {
    id: 'growth_core',
    name: 'Growth fund core',
    icon: 'bi-graph-up-arrow',
    objective: 'Keep a growth tilt with less single-company risk',
    goals: ['position'],
    fit: (d, o) => (keeps(o, 'growth') && d.largest?.weight >= 0.1 ? 3 : 0),
    why: (d) =>
      `You want growth exposure. ${d.largest.ticker} is ${p0(d.largest.weight)} of invested value; a growth or quality fund holds the same style across many companies.`,
    changes: (d) => `Part of ${d.largest.ticker} becomes a broad growth, quality or momentum fund.`,
    reduces: 'Reliance on one company to deliver the growth.',
    adds: () =>
      'Growth funds lean on the same large technology companies, so overlap with what you own can be high.',
    preserves: 'Keeps the growth style and every current name.',
    needs: 'How much you already hold through the fund you pick.',
    roles: ['growth'],
    rules: (d, l) => ({ maxPosition: l.position ?? Math.max(0.05, step5(d.largest.weight / 2)) }),
  },
  {
    id: 'short_bonds',
    name: 'Short Treasury buffer',
    icon: 'bi-shield-check',
    objective: 'A steadier part of the account',
    goals: ['drawdown', 'preservation', 'volatility', 'beta'],
    conflicts: (d, o) =>
      o.avoid.includes('cash') || o.avoid.includes('bonds') || keeps(o, 'equity'),
    fit: (d, o) =>
      o.goals.some((g) => ['drawdown', 'preservation', 'volatility', 'beta'].includes(g)) &&
      d.cash < 0.4
        ? 1.7
        : 0,
    why: () =>
      'The goal you gave is about falling or swinging less, and very short Treasury bills have barely moved with shares.',
    changes: () => 'Moves part of every holding into Treasury bills.',
    reduces: 'The size of every swing, in proportion to what is moved.',
    adds: () =>
      'It works by owning less of everything else, so it gives up gains in the same proportion. Its yield falls when short rates fall.',
    preserves: 'Keeps your current names in the same proportions.',
    needs: 'When you will need the money, which Sonar does not know.',
    roles: ['cashlike'],
    rules: () => ({ shift: 0.2 }),
  },
  {
    id: 'real_assets',
    name: 'Something it does not hold',
    icon: 'bi-box-seam',
    objective: 'A small position with its own drivers',
    goals: ['distinct', 'assets', 'correlation'],
    /* Offered to a portfolio already built from broad funds only when the screen finds a
       measurable benefit (answer.js sets d.gap); a weakness is never invented. */
    fit: (d, o) =>
      d.gap || (o.goals.some((g) => ['distinct', 'assets'].includes(g)) && d.fundShare > 0.5)
        ? 1.6
        : 0,
    why: (d) =>
      d.gap
        ? `Of the funds screened, ${d.gap.ticker} did the most for this portfolio: at a tenth of the account it would have moved volatility from ${d.gap.from} to ${d.gap.to}.`
        : 'Commodities and property answer to different forces than broad share and bond funds.',
    changes: () => 'A tenth of the account moves into one new asset, sold from everything else.',
    reduces: 'Reliance on shares and bonds alone.',
    adds: () =>
      'One more thing to follow, for a benefit measured over a single window. Commodities pay no income.',
    preserves: 'Leaves the funds you hold in the same proportions.',
    needs: 'Whether the benefit is worth another holding to you.',
    roles: ['commodities', 'realestate'],
    rules: () => ({ shift: 0.1 }),
  },
];
export const STRATEGY_IDS = new Set(RULES.map((s) => s.id));

const NO_OBJECTIVES = { goals: [], keep: [], avoid: [] };

/**
 * The strategies that fit this portfolio and what the reader said, best first.
 * @param {object} opts
 *   objectives: readObjectives(); held: tickers; frozen: tickers never cut; max
 */
export function pickStrategies(
  d,
  { objectives = NO_OBJECTIVES, held = [], frozen = [], max = 3 } = {},
) {
  const l = starterLimits(d);
  const o = objectives || NO_OBJECTIVES;
  const heldRoles = new Set(FUNDS.filter((f) => held.includes(f.ticker)).map((f) => f.role));
  const barred = (s) => Boolean(s.conflicts?.(d, o));
  return RULES.map((s) => ({ s, score: s.fit(d, o) }))
    .filter(
      (x) =>
        x.score > 0 && !barred(x.s) && !(x.s.skipIfHeld && x.s.roles.some((r) => heldRoles.has(r))),
    )
    .map((x) => ({ ...x, score: x.score + (x.s.goals.some((g) => o.goals.includes(g)) ? 2.5 : 0) }))
    .sort((a, b) => b.score - a.score || a.s.id.localeCompare(b.s.id))
    .slice(0, max)
    .map(({ s }) => {
      const roles = s.roles.filter(
        (r) =>
          !(r === 'bonds' && o.avoid.includes('bonds')) &&
          !(r === 'commodities' && o.avoid.includes('commodities')),
      );
      return {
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
        roles,
        rules: {
          ...s.rules(d, l),
          companiesOnly: true,
          ...(frozen.length ? { keep: frozen } : {}),
        },
      };
    });
}

/** Up to two screened instruments per strategy, in the order of their measured effect. */
export function attachCandidates(strategies, screen) {
  const rows = screen?.status === 'ok' ? screen.rows : [];
  return strategies.map((s) => ({
    ...s,
    candidates: rows
      .filter((m) => s.roles.includes(m.role) || (m.role === 'stock' && s.roles.includes('sector')))
      .slice(0, s.id === 'real_assets' ? 1 : 2)
      .map(({ after, ...m }) => m),
  }));
}

/* What a strategy claims to do. If the replay says it did the opposite for this portfolio, it
   is not offered. */
const CLAIMS = {
  risk_budget: 'volatility',
  lower_beta: 'beta',
  multi_asset: 'volatility',
  short_bonds: 'volatility',
  real_assets: 'volatility',
};
export const didTheOpposite = (s) => {
  const e = s.effect?.[CLAIMS[s.id]];
  return Boolean(e && e.change >= 0);
};

const TICKER = /^[A-Z0-9.^=-]{1,12}$/;
const share = (x) => (typeof x === 'number' && x >= 0 && x <= 1 ? x : null);
/**
 * Strategies stored with an earlier answer, exactly as they were shown: same limits, same
 * instruments. Read from the caller's own run; anything malformed is dropped, not repaired.
 */
export function restoreStrategies(list) {
  return (Array.isArray(list) ? list : [])
    .filter((s) => STRATEGY_IDS.has(s?.id) && s.rules && typeof s.rules === 'object')
    .slice(0, 4)
    .map((s) => ({
      ...s,
      rules: {
        ...(share(s.rules.shift) ? { shift: s.rules.shift } : {}),
        ...(share(s.rules.maxPosition) ? { maxPosition: s.rules.maxPosition } : {}),
        ...(s.rules.targets
          ? {
              targets: Object.fromEntries(
                Object.entries(s.rules.targets).filter(
                  ([t, w]) => TICKER.test(t) && share(w) != null,
                ),
              ),
            }
          : {}),
        ...(s.rules.sectorCaps
          ? {
              sectorCaps: Object.fromEntries(
                Object.entries(s.rules.sectorCaps).filter(([, w]) => share(w) != null),
              ),
            }
          : {}),
        ...(Array.isArray(s.rules.keep)
          ? { keep: s.rules.keep.filter((t) => TICKER.test(t)) }
          : {}),
        ...(s.rules.companiesOnly ? { companiesOnly: true } : {}),
        ...(s.rules.to === 'peers' ? { to: 'peers' } : {}),
      },
      candidates: (s.candidates || []).filter((c) => TICKER.test(c?.ticker || '')).slice(0, 2),
    }));
}

/** Where a strategy's money goes: its screened instruments in equal parts, a rule, or cash. */
export function destinationOf(s) {
  if (s.rules.to) return s.rules.to;
  if (s.candidates?.length)
    return s.candidates.map((c) => ({
      ticker: c.ticker,
      label: c.name,
      sector: c.sector || 'Funds',
      share: 1,
    }));
  return 'holdings';
}
