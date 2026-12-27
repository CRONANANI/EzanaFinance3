/**
 * Portfolio research scenarios (Dec 27 2026): what a portfolio question asks Sonar to do.
 *
 * Each scenario names the words that ask for it, the analyses it needs (run.js loads only
 * those), the components it leads with, and what Sonar cannot compute for it today. `support`
 * is honest: 'full', 'partial' (with the missing part named) or 'none' (Sonar says what is
 * missing and answers with the figures it does have, never an estimate).
 *
 * Pure and client-safe.
 */

/** Analyses a scenario may need. risk, candidates and compare read prices per holding. */
export const ANALYSES = [
  'benchmark',
  'risk',
  'candidates',
  'compare',
  'fits',
  'overlap',
  'attribution',
];

const S = (id, label, re, needs, components, support = 'full', missing = null) => ({
  id,
  label,
  re,
  needs,
  components,
  support,
  missing,
});

export const PORTFOLIO_SCENARIOS = [
  S(
    'etf_overlap',
    'ETF holdings overlap',
    /\b(etfs?|funds?)\b.{0,40}\b(overlap|duplicat\w+|same (stocks|holdings))|\boverlap\w*\b/i,
    ['overlap'],
    ['overlap', 'holdings'],
  ),
  S(
    'stress_test',
    'Stress test',
    /\bstress[- ]?test\w*|\b(sell-?off|crash|shock|downturn|recession)\b|\bwhat (happens|if).{0,40}\b(falls?|drops?|declines?|crash\w*)\b/i,
    ['risk'],
    ['stress', 'sectors'],
  ),
  S(
    'rebalancing',
    'Rebalancing scenario',
    /\b(rebalanc\w+|trim|(reduc\w+|cut|lower\w*|cap|limit|bring)\b.{0,40}\b(position|weight|exposure|holding|stake|to \d)|re-?weight\w*)/i,
    ['risk'],
    ['rebalance', 'holdings', 'sectors'],
  ),
  S(
    'strategy_history',
    'Historical comparison of scenarios',
    /\b(compare|test|back-?test)\w*\b.{0,60}\b(historic\w*|strateg\w+|scenarios?|allocations?)\b/i,
    ['risk', 'candidates', 'compare'],
    ['compare', 'strategies'],
  ),
  S(
    'benchmark_suitability',
    'Benchmark suitability',
    /\b(right|best|suitable|appropriate|better|which)\b.{0,30}\bbenchmark\b|\bbenchmark\b.{0,30}\b(right|suitable|appropriate|fit)\b/i,
    ['benchmark', 'fits'],
    ['fits', 'performance'],
  ),
  S(
    'attribution',
    'Performance attribution',
    /\b(why|what)\b.{0,60}\b(under-?perform\w*|out-?perform\w*|lag\w*|lost|losing|down|up|drove|driving|behind)\b|\battribution\b|\bcontribut(ed|ors?|ions?) to (my |the )?(return|performance|loss)/i,
    ['benchmark', 'attribution'],
    ['attribution', 'performance'],
  ),
  S(
    'risk_contribution',
    'Risk contribution',
    /\brisk contribut\w+|\b(which|what)\b.{0,40}\b(most|biggest|largest)\b.{0,20}\brisk\b|\brisk (budget|share)\w*/i,
    ['risk'],
    ['risk', 'holdings'],
  ),
  S(
    'correlation',
    'Correlation',
    /\bcorrelat\w+|\bmove together\b|\bco-?mov\w+/i,
    ['benchmark', 'risk'],
    ['matrix', 'performance'],
  ),
  S(
    'drawdown',
    'Drawdown',
    /\bdraw-?downs?\b|\bpeak[- ]to[- ]trough\b|\bworst (fall|loss|drop|day)\b/i,
    ['benchmark'],
    ['performance'],
  ),
  S(
    'factor',
    'Factor exposure',
    /\bfactors?\b|\b(growth|value|momentum|quality|size) (tilt|exposure|factor)\b|\bbeta\b/i,
    ['benchmark', 'risk'],
    ['performance', 'risk'],
    'partial',
    'Only market beta is measured. Value, size, momentum and quality loadings need factor return series that are not loaded.',
  ),
  S(
    'geography',
    'Geographic exposure',
    /\bgeograph\w+|\b(country|countries|international|foreign|emerging|overseas|region\w*)\b/i,
    [],
    ['holdings'],
    'none',
    'Country of domicile and revenue by country are not stored for holdings, so geographic exposure is not calculated.',
  ),
  S(
    'asset_class',
    'Asset-class allocation',
    /\basset[- ]class\w*|\b(bonds?|fixed income|commodit\w+|equit(y|ies) (share|allocation))\b|\ballocation\b/i,
    [],
    ['classes', 'holdings'],
    'partial',
    'Funds are shown as funds. What a fund holds is read only for funds with a public N-PORT filing.',
  ),
  S(
    'income',
    'Dividend and income',
    /\b(dividends?|income|yield\w*)\b/i,
    [],
    ['holdings'],
    'none',
    'Dividend history per holding is not loaded here, so portfolio yield and income are not calculated.',
  ),
  S(
    'liquidity',
    'Liquidity',
    /\bliquidity\b|\b(how (fast|quickly)|days to)\b.{0,30}\b(sell|liquidate|exit)\b/i,
    [],
    ['holdings'],
    'none',
    'Trading volume per holding is not loaded here, so days to exit are not calculated.',
  ),
  S(
    'macro',
    'Macroeconomic sensitivity',
    /\b(interest rates?|inflation|macro\w*|oil price|currency|dollar)\b/i,
    ['risk'],
    ['stress', 'sectors'],
    'none',
    'Sensitivity of each holding to interest rates, inflation or currencies has not been estimated. A market or sector shock can be run instead.',
  ),
  S(
    'thesis',
    'Investment thesis alignment',
    /\bthes[ie]s\b/i,
    [],
    ['holdings', 'sectors'],
    'none',
    'Your saved theses are not read here. Open Mock Trading to review them against each position.',
  ),
  S(
    'optimization',
    'Portfolio optimization',
    /\boptimi[sz]\w+|\bbest (allocation|weights|mix)\b|\befficient frontier\b/i,
    ['risk', 'candidates', 'compare'],
    ['strategies', 'compare'],
    'partial',
    'No optimizer is run: past returns are a poor guide to future ones and the weights they give are unstable. Rule-based scenarios are shown instead.',
  ),
  S(
    'position_concentration',
    'Position concentration',
    /\b(largest|biggest|single|top) (position|holding|stock|name)s?\b|\btoo much (in )?[A-Z]{1,5}\b|\b(this|that) position\b/i,
    ['risk'],
    ['holdings', 'risk'],
  ),
  S(
    'sector_concentration',
    'Sector concentration',
    /\bsectors?\b|\bindustr(y|ies)\b|\btoo much (tech\w*|health\w*|energy|financials?)\b/i,
    [],
    ['sectors', 'holdings'],
  ),
  S(
    'diversification',
    'Diversification',
    /\bdiversif\w+|\bspread (my )?risk\b|\bless concentrated\b|\b(lower|reduce)\b.{0,20}\b(risk|beta|volatility)\b|\blower-beta\b/i,
    ['benchmark', 'risk', 'candidates', 'overlap'],
    ['concentration', 'strategies', 'performance'],
  ),
  S(
    'construction',
    'Portfolio construction',
    /\b(build|construct|structure|improve|strateg\w+)\b/i,
    ['benchmark', 'risk', 'candidates'],
    ['strategies', 'concentration'],
  ),
  S(
    'benchmark',
    'Benchmark comparison',
    /\b(benchmark|index|s&p|sp ?500|spy|qqq|nasdaq|russell|dow)\b|\b(mirrors?|tracks?|versus|vs\.?|relative to)\b/i,
    ['benchmark'],
    ['performance'],
  ),
  S(
    'overview',
    'Portfolio overview',
    /\b(portfolio|holdings|positions|fund)\b/i,
    ['benchmark', 'risk'],
    ['concentration', 'performance'],
  ),
];

export const SCENARIO = Object.fromEntries(PORTFOLIO_SCENARIOS.map((s) => [s.id, s]));

/* When a question matches several, the one whose answer the reader came for leads. */
const LEAD_ORDER = [
  'strategy_history',
  'optimization',
  'etf_overlap',
  'stress_test',
  'rebalancing',
  'benchmark_suitability',
  'diversification',
  'attribution',
  'risk_contribution',
  'correlation',
  'drawdown',
  'factor',
  'geography',
  'income',
  'liquidity',
  'thesis',
  'macro',
  'asset_class',
  'position_concentration',
  'sector_concentration',
  'construction',
  'benchmark',
  'overview',
];

/** Every scenario a question asks for, lead first. */
export function matchScenarios(text) {
  const t = String(text || '');
  const hit = new Set(PORTFOLIO_SCENARIOS.filter((s) => s.re.test(t)).map((s) => s.id));
  const list = LEAD_ORDER.filter((id) => hit.has(id));
  /* "overview" and "construction" are what is left when nothing sharper matched. */
  const sharp = list.filter((id) => id !== 'overview' && id !== 'construction');
  return sharp.length ? sharp : list;
}

/** The union of analyses the scenarios need. */
export const analysesFor = (ids) =>
  ANALYSES.filter((a) => ids.some((id) => SCENARIO[id]?.needs.includes(a)));
