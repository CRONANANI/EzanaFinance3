/**
 * What a figure is, attached to the figure (Dec 28 2026).
 *
 * A share needs its denominator, a region its definition and an obligation the word obligation.
 * Those rules lived in the writer's instructions, which a writer can ignore. Here each figure the
 * dashboards draw carries its contract (definition, numerator, denominator, unit, method, source,
 * limitation), and three checks run on the written answer after the model, in code:
 *
 *   regions       "Americas" is not the United States: a complement of it is "outside the
 *                 Americas", never "overseas" or "international"
 *   obligations   federal obligations over revenue are not a share of revenue
 *   market odds   a prediction market price is never written as a decision
 *
 * A check changes only a sentence whose figure matches the figure on record, and says it did.
 * Pure. Tested in scripts/check-sonar-capabilities.mjs.
 */
export const FIGURE_CONTRACT_VERSION = 'figure-contract-v1';

const F = (definition, x = {}) => ({
  definition,
  numerator: null,
  denominator: null,
  unit: 'USD',
  method: 'reported',
  source: 'Company filings (SEC)',
  limitation: null,
  ...x,
});
const SHARE = { unit: 'share' };

/* Scenario figures. Each study also carries its own assumptions, equation and limits. */
const HYPOTHETICAL = {
  method: 'hypothetical',
  source: 'Company filings and market data, with the assumptions shown',
};

const STORED_PRICES = { source: 'World Bank commodity price data, monthly averages' };

export const FIGURES = {
  shock_lines: F('Price in each month over the average of the month before the event', {
    ...STORED_PRICES,
    unit: 'index',
    method: 'calculated',
    limitation: 'What the price did after the event, and not what the event did to the price.',
  }),
  shock_price: F('Average price in each month, with the events marked', {
    ...STORED_PRICES,
    method: 'reported',
    limitation: 'In dollars of the day. An event beside a rise is not its cause.',
  }),
  shock_drivers: F('Correlation of monthly changes with the dollar and with interest rates', {
    unit: 'correlation',
    method: 'calculated',
    source: 'World Bank prices, Bank for International Settlements and IMF statistics',
    limitation: 'Moving together is not cause, and it changes with the period.',
  }),
  shock_history: F('Change from the average of the month before the event', {
    ...STORED_PRICES,
    ...SHARE,
    method: 'calculated',
    limitation: 'In dollars of the day.',
  }),
  shock_commodities: F('Change in each market over the same two months', {
    ...STORED_PRICES,
    ...SHARE,
    method: 'calculated',
    limitation: 'One event.',
  }),
  shock_correlation: F('Correlation of monthly changes in price, from -1 to +1', {
    ...STORED_PRICES,
    unit: 'correlation',
    method: 'calculated',
    limitation: 'Moving together is not cause, and it changes with the period.',
  }),
  shock_supply: F('Change in daily crude output over four months', {
    unit: 'barrels a day',
    method: 'calculated',
    source: 'US Energy Information Administration, crude output by country',
    limitation: 'Output is not exports.',
  }),
  earnings_scenarios: F('Results a set of assumptions would give', {
    ...HYPOTHETICAL,
    limitation: 'Not a forecast. No set has a likelihood.',
  }),
  reverse_dcf: F('The value of one assumption at which the model equals the price', {
    ...HYPOTHETICAL,
    ...SHARE,
    limitation: 'A requirement of the model, not what investors expect.',
  }),
  price_growth: F('Growth in earnings a share that would earn the return asked for', {
    ...HYPOTHETICAL,
    ...SHARE,
    limitation: 'Without dividends.',
  }),
  sensitivity_matrix: F('Value for each pair of two assumptions', {
    ...HYPOTHETICAL,
    limitation: 'No cell is more likely than another.',
  }),
  break_even: F('How far a figure can move before a condition is reached', {
    ...HYPOTHETICAL,
    limitation: 'Not a prediction that it will be reached.',
  }),
  capital_allocation: F('The accounts after each use of the same amount', {
    ...HYPOTHETICAL,
    limitation: 'Accounting effects, not value created.',
  }),
  thesis_conditions: F('The latest reported figure against a stated threshold', {
    method: 'calculated',
    unit: 'condition',
  }),
  factor_sensitivity: F('Change in the share price on a day with a given change in a series', {
    ...SHARE,
    method: 'estimated by regression on daily changes',
    source: 'Daily prices and public economic series',
    limitation: 'One past window. Not a cause.',
  }),
  sensitivity_windows: F('The same daily link over windows that end on one day', {
    ...SHARE,
    method: 'estimated by regression on daily changes',
    source: 'Daily prices and public economic series',
    limitation: 'Overlapping past windows. Not a cause.',
  }),
  conditional_return: F('Price then, its value today, and the return between, kept apart', {
    ...HYPOTHETICAL,
    limitation: 'Conditional on the assumptions. Not a price target.',
  }),
  company_comparison: F('One set of assumptions applied to each company', {
    ...HYPOTHETICAL,
    limitation: 'Shows how they differ, and does not rank them.',
  }),
  guidance_history: F('Figures the company gave for a period ahead', {
    method: 'reported by the company as its outlook',
    source: 'Results releases filed with the SEC',
    limitation: 'An outlook, not a result. Not analysts’ estimates.',
  }),
  debt_maturity: F('Principal the company has to repay in each period', {
    limitation: 'As tagged in the filing. An untagged year is not zero.',
  }),
  refinancing: F('Change in yearly interest as maturing debt is borrowed again', {
    ...HYPOTHETICAL,
    limitation: 'The new rate is an assumption, not a quote.',
  }),
  segment_results: F('Results of each part the company reports', {
    limitation: 'Names and definitions are the company’s own, from one report.',
  }),
  segment_scenario: F('Company results if one segment changes', {
    ...HYPOTHETICAL,
    limitation: 'The other segments and corporate costs are held.',
  }),
  cross_procurement: F('What each record says about government spending and results', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'A commitment is not revenue.',
  }),
  cross_regulation: F('What each record says about rules and the company', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'A rule for an industry may not apply to this company.',
  }),
  cross_congress: F('What each record says about disclosed trades and events', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Timing shows neither knowledge nor intent.',
  }),
  cross_positioning: F('What each record says about positions and results', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Quarter-end positions, public up to 45 days later.',
  }),
  cross_geography: F('What each record says about countries and exposure', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Revenue by region is not factories or suppliers.',
  }),
  cross_consumer: F('What each record says about attention and sales', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Attention is not purchases.',
  }),
  cross_events: F('What is confirmed, announced or only priced by a market', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'A market price confirms nothing.',
  }),
  cross_insider: F('What each record says about insiders’ trades and the company', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'A trade shows neither knowledge nor intent.',
  }),
  cross_pay: F('What each record says about pay and results', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Total pay is an accounting value.',
  }),
  cross_activist: F('What each record says about large holders and the company', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'What came after a filing did not necessarily come from it.',
  }),
  cross_funds: F('What each fund reports of the company', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Only the funds tracked.',
  }),
  pay_and_results: F('Chief executive pay by year beside profit and return', {
    limitation: 'Total pay is an accounting value, not money received.',
  }),
  fund_exposure: F('Change in each fund if the shares fell', {
    ...HYPOTHETICAL,
    ...SHARE,
    limitation: 'At the reported weight, with other holdings unchanged.',
  }),
  retail_and_sales: F('Company sales and all US stores of its kind against a year before', {
    ...SHARE,
    method: 'calculated',
    source: 'US Census Bureau and company filings',
    limitation: 'Company revenue includes other countries and lines of business.',
  }),
  commitments_and_revenue: F('Federal commitments by year beside later company growth', {
    limitation: 'Company revenue is from all customers.',
  }),
  procurement_scenario: F('Company revenue if the government spent less with it', {
    ...HYPOTHETICAL,
    ...SHARE,
    limitation: 'On the share the company states.',
  }),
  after_disclosure: F('Return against the market after a trade was disclosed', {
    ...SHARE,
    method: 'calculated from daily prices',
    source: 'Public disclosures and daily prices',
    limitation: 'One company. Not a member’s own return.',
  }),
  region_scenario: F('Company revenue if one region fell', {
    ...HYPOTHETICAL,
    ...SHARE,
    limitation: 'An illustration for every region.',
  }),
  attention_and_sales: F('Page views and sales against a year before', {
    ...SHARE,
    method: 'calculated',
    source: 'Page view records and company filings',
    limitation: 'Attention is not demand.',
  }),
  rolling_link: F('Correlation over a moving window', {
    unit: 'ratio',
    method: 'calculated from daily changes',
    source: 'Daily prices and public economic series',
    limitation: 'Windows overlap, so the path is not a test.',
  }),
  universe_comparison: F('The same figures for each company, last fiscal year', {
    ...SHARE,
    method: 'calculated',
    limitation: 'Fiscal years do not end together.',
  }),
  universe_statistics: F('One figure over a group of companies', {
    ...SHARE,
    method: 'calculated',
    limitation: 'The companies read, not every company in the industry.',
  }),
  universe_quarters: F('The newest quarter of each company against the same one a year before', {
    ...SHARE,
    method: 'calculated',
    limitation: 'One quarter is not a trend, and quarters do not end together.',
  }),
  universe_valuation: F('Market value over the last twelve months’ result', {
    numerator: 'the newest stored price times shares on the newest report',
    denominator: 'revenue or net income of the last twelve months',
    unit: 'multiple',
    method: 'calculated',
    limitation: 'A low multiple is not a bargain and a high one is not an error.',
  }),
  universe_relationship: F('Order of companies on two figures, compared', {
    unit: 'ratio',
    method: 'estimated by rank correlation',
    limitation: 'One year, and not a cause.',
  }),
  universe_order: F('A group in order of one figure', {
    ...SHARE,
    method: 'calculated',
    limitation: 'One figure, not a judgement of the companies.',
  }),
  financial_divergence: F('Two figures of one company that moved apart', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'What moved, not why.',
  }),
  shared_dependencies: F('Something several companies depend on, with a record for each', {
    unit: 'finding',
    method: 'calculated',
    source: 'Company filings and federal award records',
    limitation: 'The groups overlap and are not added up.',
  }),
  research_discovery: F('A comparison that crossed a line set beforehand', {
    unit: 'finding',
    method: 'calculated',
    limitation: 'Something to look into, not a reason to trade.',
  }),
  universe_coverage: F('Which companies were read, and by which rule', {
    unit: 'company',
    limitation: 'Membership is today’s.',
  }),
  revenueYears: F('Revenue recognized in each fiscal year'),
  results: F('Latest reported results', {
    limitation:
      'Margins are of revenue in the same quarter. Free cash flow is for the fiscal year.',
  }),
  cashAndCapex: F('Cash from operations, and spending on property and equipment', {
    limitation: 'Assets acquired under leases are not in capital spending.',
  }),
  multiples: F('Share price or company value over a result', {
    numerator: 'market value or enterprise value',
    denominator: 'the last twelve months’ result',
    unit: 'multiple',
    method: 'calculated by the data provider',
    source: 'Market data',
  }),
  peerMargins: F('Operating income over revenue', {
    ...SHARE,
    numerator: 'operating income',
    denominator: 'revenue in the same quarter',
    method: 'calculated',
  }),
  peerGrowth: F('Change in annual revenue', {
    ...SHARE,
    numerator: 'change in revenue',
    denominator: 'revenue a year before',
    method: 'calculated',
  }),
  segments: F('Revenue of each reported segment', {
    ...SHARE,
    numerator: 'segment revenue',
    denominator: 'total of the reported segments',
    method: 'calculated',
    limitation: 'Segments are the company’s own.',
  }),
  regions: F('Revenue of each reported region', {
    ...SHARE,
    numerator: 'revenue reported for the region',
    denominator: 'total reported revenue',
    method: 'calculated',
    limitation: 'Regions are the company’s own and are often wider than a country.',
  }),
  regionShare: F('Revenue reported for China, Taiwan and Hong Kong', {
    ...SHARE,
    numerator: 'revenue reported there',
    denominator: 'total reported revenue',
    method: 'calculated',
  }),
  contractYears: F('Federal contract obligations signed in each federal fiscal year', {
    source: 'USAspending.gov',
    limitation: 'Commitments to pay. Not recognized revenue, and without subcontracts.',
  }),
  contractFacts: F('Federal contract obligations, beside company revenue', {
    source: 'USAspending.gov and company filings',
    limitation: 'Obligations and revenue cover different years and are not parts of one whole.',
  }),
  agencies: F('Obligations by awarding agency', {
    ...SHARE,
    numerator: 'the agency’s obligations',
    denominator: 'the company’s federal obligations in the period',
    method: 'calculated',
    source: 'USAspending.gov',
  }),
  contractors: F('Federal contract obligations', { source: 'USAspending.gov' }),
  contractorExposure: F('Federal obligations beside revenue', {
    ...SHARE,
    numerator: 'federal obligations in the federal fiscal year',
    denominator: 'company revenue for the nearest fiscal year',
    method: 'calculated',
    source: 'USAspending.gov and company filings',
    limitation: 'A guide to size. Not the share of revenue that comes from the government.',
  }),
  holders: F('Reported value of shares held', {
    source: '13F filings',
    limitation: 'Long positions at the quarter’s end, filed up to 45 days later.',
  }),
  holderFacts: F('Managers reporting a position', { unit: 'managers', source: '13F filings' }),
  holderTrend: F('Managers reporting a position', { unit: 'managers', source: '13F filings' }),
  congressMonths: F('Trades disclosed by members of Congress', {
    unit: 'trades',
    source: 'STOCK Act disclosures',
    limitation: 'Disclosed up to 45 days late and as ranges.',
  }),
  congressFacts: F('Trades disclosed by members of Congress', {
    unit: 'trades',
    source: 'STOCK Act disclosures',
  }),
  lobbyingYears: F('Spending reported by the company and its lobbyists', {
    source: 'Senate lobbying disclosures',
    limitation: 'Spending does not show influence.',
  }),
  estimates: F('Reported revenue, then the average analyst estimate for the years ahead', {
    source: 'Company filings and analyst estimates',
    limitation: 'An estimate is a forecast by analysts and is revised often.',
  }),
  insiderMonths: F('Open-market purchases and sales by insiders', {
    source: 'SEC Form 4',
    limitation:
      'Many sales follow plans set months ahead. Awards and option exercises are left out.',
  }),
  insiderTrades: F('Open-market purchases and sales by insiders', {
    unit: 'trades',
    source: 'SEC Form 4',
    limitation: 'Many sales follow plans set months ahead.',
  }),
  stakesOnRecord: F('Share of the class a holder reported', {
    unit: '% of the class',
    source: 'Schedule 13D and 13G filings',
    limitation: 'Holders of 5% or less do not file.',
  }),
  fundsHolding: F('Weight of the company in each fund', {
    unit: '% of the fund',
    source: 'Fund holdings reports',
    limitation: 'Reports are dated and weights change daily.',
  }),
  payYears: F('Total pay in the summary compensation table', {
    source: 'Proxy statements',
    limitation: 'Share awards count in full in the year they are made, not when they are paid.',
  }),
  memberTrades: F('Trades the member disclosed', {
    unit: 'trades',
    source: 'STOCK Act disclosures',
    limitation: 'Disclosed up to 45 days late and as ranges.',
  }),
  memberHoldings: F('Estimated share of the holdings the member disclosed', {
    unit: '% of the estimated total',
    source: 'Financial disclosures',
    limitation: 'Estimated from disclosed ranges. Not verified wealth.',
  }),
  rulesOnRecord: F('Federal rules on record', {
    unit: 'rules',
    source: 'Federal Register',
    limitation: 'A rule listed is not a statement that it applies to one company.',
  }),
  marketsOnRecord: F('Questions traded on prediction markets', {
    unit: 'markets',
    source: 'Prediction markets',
    limitation: 'A price is the view of the market’s traders and not a probability by Ezana.',
  }),
  supplyChain: F('Layers of the supply chain the company sells into', {
    unit: 'layers',
    source: 'Ezana’s supply chain framework',
    limitation: 'Not a complete list of suppliers.',
  }),
  rivalProducts: F('Competing products announced by other companies', {
    unit: 'products',
    source: 'Company announcements',
  }),
  returns: F('Change in share price between two closes', {
    ...SHARE,
    numerator: 'change in close',
    denominator: 'the earlier close',
    method: 'calculated',
    source: 'Daily prices',
    limitation: 'Without dividends.',
  }),
  performance: F('Change in share price between two closes', {
    ...SHARE,
    denominator: 'the last close of the year before',
    method: 'calculated',
    source: 'Daily prices',
    limitation: 'Without dividends.',
  }),
  customerSpend: F('Capital spending in the latest fiscal year'),
  correlations: F('Correlation of daily returns', {
    unit: 'correlation',
    method: 'calculated',
    source: 'Daily prices',
    limitation: 'Moving together is not a cause.',
  }),
  balance: F('Balance sheet totals at one date', {
    limitation:
      'Debt is the borrowing the filing tags. Leases and marketable securities are not in it.',
  }),
  corporateEvents: F('Form 8-K filings, by the SEC’s item numbers', {
    unit: 'events',
    source: 'SEC EDGAR',
  }),
  eventScreen: F('Form 8-K filings of one kind across the S&P 500', {
    unit: 'filings',
    source: 'SEC EDGAR',
    limitation: 'The companies are those an index fund held on its newest filing date.',
  }),
  leadershipRecords: F('Dated records about who holds a post', {
    unit: 'records',
    source: 'Insider filings, Form 8-K, news',
    limitation: 'Each record shows its own date and source. A market price is an opinion.',
  }),
  explanations: F('Possible explanations, each tested against the figures and events read', {
    unit: 'explanations',
    limitation: 'Consistent with the evidence is not proof of cause. No likelihood is given.',
  }),
  comparisons: F('Two reported figures set side by side over periods that can be compared', {
    unit: 'comparisons',
    limitation: 'Moving together does not show that one caused the other.',
  }),
  timeline: F('Dated events from filings, prices and reports', {
    unit: 'events',
    limitation: 'Events close in time are not linked by that alone.',
  }),
  coverage: F('How far each part of the question was answered', { unit: 'parts' }),
  filingPassages: F('Passages from the company’s own filings', { unit: 'text' }),
};
/** The contract of one drawn component, with what this answer adds to it. */
export const figureContract = (id, more = {}) =>
  FIGURES[id]
    ? {
        version: FIGURE_CONTRACT_VERSION,
        id,
        ...FIGURES[id],
        currency: FIGURES[id].unit === 'USD' ? 'USD' : null,
        entity: null,
        period: null,
        asOf: null,
        ...more,
      }
    : null;

/* ── what may stand in for what ────────────────────────────────────────── */

/**
 * For each thing asked: the evidence that establishes it, what may be offered instead and under
 * what name, and what must never be put in its place. Read by the writer's instructions and by
 * the checks below.
 */
export const EVIDENCE_RULES = {
  macro: {
    wants: 'the figure as it was public on the day asked about',
    accepts: 'the first published figure, or today’s with its revision named',
    refuses: 'today’s revised figure presented as what was known then',
  },
  government_dependency: {
    wants: 'revenue recognized from government customers',
    accepts: 'federal obligations beside revenue, called a guide to size',
    refuses: 'obligations or awards called revenue',
  },
  political_regulatory: {
    wants: 'an outcome in a rule or law',
    accepts: 'lobbying spend, disclosed trades and rules, each as activity',
    refuses: 'lobbying spend or trades presented as influence',
  },
  geopolitical_exposure: {
    wants: 'revenue by country',
    accepts: 'the regions the company reports, under its own names',
    refuses: 'a country’s share estimated from a wider region',
  },
  ownership: {
    wants: 'holdings today',
    accepts: 'positions at the last quarter’s end, with the filing date',
    refuses: '13F holdings presented as trading now, or as short interest',
  },
  leadership: {
    wants: 'a dated company record of the appointment or departure',
    accepts: 'news, named as reported and unconfirmed',
    refuses: 'a prediction market price presented as a decision',
  },
  price_move: {
    wants: 'a dated event on the days of the move',
    accepts: 'a plausible explanation, called one',
    refuses: 'timing presented as proof of cause',
  },
};

/* ── checks on written text ────────────────────────────────────────────── */

const percents = (s) =>
  [...s.matchAll(/(\d+(?:\.\d+)?)\s?(?:%|percent\b)/g)].map((m) => Number(m[1]));
const near = (xs, v, tol = 1) => v != null && xs.some((x) => Math.abs(x - v) <= tol);
const sentences = (t) => String(t).split(/(?<=[.!?])\s+(?=[A-Z“"$])/);

/** The figures a written answer is checked against, from the run's own panels. */
export function guardFacts(layout = {}, ticker = null) {
  const geo = (layout.revenueGeo || []).find((r) => !ticker || r.ticker === ticker);
  const regions = geo?.regions || [];
  const americas = regions.find((r) => /^americas\b/i.test(r.region));
  const us = regions.some((r) => /^(?:u\.?s\.?a?\b|united states)/i.test(r.region));
  const k = layout.contractsProfile;
  const last = k?.years?.find((y) => y.fy === k.lastComplete);
  const revenue = layout.financials?.years?.[0]?.revenue ?? layout.capex?.years?.[0]?.revenue;
  const row = layout.contractorExposure?.rows || [];
  return {
    outsideAmericas: americas?.share > 0 && !us ? (1 - americas.share) * 100 : null,
    obligationShares: [
      last?.amount && revenue ? (last.amount / revenue) * 100 : null,
      ...row.map((r) => (r.beside != null ? r.beside * 100 : null)),
    ].filter((x) => x != null),
  };
}

function guardSentence(s, facts) {
  const ps = percents(s);
  if (!ps.length) return s;
  if (
    near(ps, facts.outsideAmericas) &&
    /\b(?:overseas|international\w*|foreign|abroad|outside (?:of )?(?:the )?(?:U\.?S\.?A?\b\.?|United States|America\b))/i.test(
      s,
    )
  )
    return s
      .replace(
        /\b(?:overseas|international|foreign) (revenue|sales|markets?|business|customers|operations)\b/gi,
        '$1 outside the Americas',
      )
      .replace(
        /\b(?:from )?(?:overseas|internationally|abroad|outside (?:of )?(?:the )?(?:United States|America\b|U\.S\.A?\.?(?=\s)|U\.S(?=\.$)|USA?\b))/gi,
        (m) => `${/^from /i.test(m) ? 'from ' : ''}outside the Americas`,
      );
  if (
    facts.obligationShares.some((x) => near(ps, x, 0.6)) &&
    /\b(?:government|federal|pentagon|agenc\w+)\b/i.test(s) &&
    /\brevenue\b/i.test(s) &&
    !/\bobligat\w+|\bguide to size\b|\bnot (?:a|the) (?:share|percentage)/i.test(s)
  ) {
    const p = ps.find((x) => facts.obligationShares.some((y) => Math.abs(x - y) <= 0.6));
    const cites = s.match(/(?:\s*\[[SM]:?[\w.-]+\])+/g)?.at(-1) || '';
    return `Federal contract obligations equal ${p}% of revenue${cites}, which is a guide to size and not the share of revenue earned from the government.`;
  }
  return s;
}

/** @returns {{ text, changed: boolean }} */
export function guardText(text, facts) {
  if (!text || typeof text !== 'string') return { text, changed: false };
  const out = sentences(text)
    .map((s) => {
      const t = guardSentence(s, facts);
      return t === s ? s : t.charAt(0).toUpperCase() + t.slice(1);
    })
    .join(' ');
  /* Joined again only when a sentence changed, so untouched text keeps its own spacing. */
  const same = sentences(text).join(' ') === out;
  return { text: same ? text : out, changed: !same };
}

const HEDGED =
  /\b(?:prediction|markets?|odds|probabilit\w+|traders?|priced?|imply|implies|reported|unconfirmed)\b/i;
/* Holdings filings say nothing about shorts, so a sentence on shorts that rests only on them is not one. */
const SHORTS =
  /\bshort[- ](?:interest|sellers?|positions?|selling)\b|\bshorting\b|\bbets? against\b/i;
const DECIDED =
  /\b(?:will|has been|have been|is|was|to be) (?:be |been )?(?:appointed|named|replaced|chosen|succeeded|the next)\b|\bwill (?:succeed|replace|become|take over|step down|leave)\b/i;

/** Applies the checks to a finished report in place, and lists what was corrected. */
export function guardReport(report, { layout = {}, ticker = null, evidence = [] } = {}) {
  if (!report) return [];
  const facts = guardFacts(layout, ticker);
  const done = [];
  const fix = (obj, key) => {
    const r = guardText(obj?.[key], facts);
    if (r.changed) {
      /* A share of the wrong whole, or a region under the wrong name. */
      const rule = r.text.includes('Federal contract obligations equal')
        ? 'wrong_denominator'
        : 'region_name';
      done.push({ field: key, id: obj.id || null, rule });
      obj[key] = r.text;
    }
  };
  const opinion = new Set(
    evidence
      .filter(
        (e) =>
          e.source === 'prediction_markets' ||
          /A market price is not a company decision/.test(e.text || ''),
      )
      .map((e) => e.marker),
  );
  const holdings = new Set(
    evidence
      .filter((e) => ['institutional_13f', 'holder_positioning'].includes(e.source))
      .map((e) => e.marker),
  );
  const all = [
    report.executiveConclusion,
    ...(report.keyFindings || []),
    ...(report.analysis || []),
    ...(report.takeaways || []).filter((t) => typeof t === 'object'),
  ].filter(Boolean);
  for (const x of all) {
    for (const k of ['text', 'explanation', 'implication', 'title', 'body']) fix(x, k);
    const only = x.markers?.length && x.markers.every((m) => opinion.has(m));
    const k = x.explanation ? 'explanation' : 'text';
    if (only && x[k] && DECIDED.test(x[k]) && !HEDGED.test(x[k])) {
      x[k] = `A prediction market price suggests this and does not confirm it: ${x[k]}`;
      done.push({ field: k, id: x.id || null, rule: 'market_odds' });
    }
    if (
      x.markers?.length &&
      x.markers.every((m) => holdings.has(m)) &&
      SHORTS.test(x[k] || '') &&
      !/\blong positions only\b|\bnot (?:show|include|report|list)/i.test(x[k])
    ) {
      x[k] = `${x[k]} Holdings filings list long positions only, so they do not show who is short.`;
      done.push({ field: k, id: x.id || null, rule: 'holdings_as_shorts' });
    }
  }
  for (const k of ['summary', 'headline']) fix(report, k);
  if (Array.isArray(report.takeaways))
    report.takeaways = report.takeaways.map((t) =>
      typeof t === 'string' ? guardText(t, facts).text : t,
    );
  return done;
}
