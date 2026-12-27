/**
 * Portfolio research scenarios (Dec 27 2026): what a portfolio question asks Sonar to do.
 *
 * Each scenario names the words that ask for it, the analyses it needs (run.js loads only
 * those), the components it leads with, and what Sonar cannot compute for it today. `support`
 * is honest: 'full', or 'partial' with the missing part named. `missing` is stated with the
 * answer. When the data for a scenario does not arrive, the answer says exactly that and offers
 * the closest research that can be run; it never fills the space with unrelated analysis.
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
  'screen',
  'lookthrough',
  'home',
  'income',
  'liquidity',
  'riskfree',
  'factors',
  'macro',
  'thesis',
  'optimize',
  'contracts',
  'congress',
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
    'What the funds hold',
    /\b(etfs?|funds?) in my\b.{0,30}\b(hold|own)\b|\b(etfs?|funds?)\b.{0,40}\b(overlap|duplicat\w+|same (stocks|holdings)|hold\w* inside|really own)|\boverlap\w*\b|\blook[- ]?through\b|\bhidden (exposure|concentration)\b/i,
    ['lookthrough'],
    ['lookthrough', 'fund_matrix'],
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
    ['risk', 'candidates', 'screen', 'compare'],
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
    /\bfactors?\b|\bsensitiv\w+\b.{0,30}\b(overall |stock )?market\b|\b(growth|value|momentum|quality|size) (tilt|exposure|factor)\b|\bbeta\b/i,
    ['benchmark', 'risk', 'factors'],
    ['factors', 'performance'],
    'full',
    'Factor returns are measured with liquid funds (for example small companies less large ones), not the academic Fama-French series.',
  ),
  S(
    'geography',
    'Geographic exposure',
    /\bgeograph\w+|\b(country|countries|international|foreign|emerging|overseas|region\w*|currency (risk|exposure))\b/i,
    ['lookthrough', 'home'],
    ['geography', 'lookthrough'],
    'partial',
    'This is where companies are based, not where they earn revenue. Revenue by country is not stored, and every holding trades in US dollars.',
  ),
  S(
    'asset_class',
    'Asset-class allocation',
    /\basset[- ]class\w*|\b(bonds?|fixed income|commodit\w+|equit(y|ies) (share|allocation))\b|\ballocation\b|\b(in|much) cash\b/i,
    ['lookthrough'],
    ['classes', 'lookthrough'],
  ),
  S(
    'income',
    'Dividend and income',
    /\b(dividends?|income|yield\w*)\b/i,
    ['income'],
    ['income'],
    'full',
    'Income is estimated from the last twelve months of dividends at today’s share count. Dividends can be cut, and a mock account does not receive them.',
  ),
  S(
    'liquidity',
    'Liquidity',
    /\bliquidity\b|\b(how (fast|quickly|long)|days to)\b.{0,40}\b(sell|liquidate|exit)\b/i,
    ['liquidity'],
    ['liquidity'],
    'full',
    'Assumes selling 10% of each day’s average volume. It says nothing about the price you would get.',
  ),
  S(
    'macro',
    'Macroeconomic sensitivity',
    /\b(interest rates?|inflation|macro\w*|oil prices?|currenc(y|ies)|dollar|economic growth|gdp)\b/i,
    ['risk', 'macro'],
    ['macro'],
    'full',
    'These are past day-to-day relationships beside the market, not causes. Economic growth is published quarterly, too rarely to measure this way.',
  ),
  S(
    'thesis',
    'Investment thesis alignment',
    /\bthes[ie]s\b|\bmandate\b/i,
    ['risk', 'thesis', 'benchmark'],
    ['thesis'],
  ),
  S(
    'contracts',
    'Government spending exposure',
    /\b(government|federal|defen[cs]e|public sector)\b.{0,30}\b(spending|contracts?|budget|revenue|exposure|money)\b/i,
    ['contracts'],
    ['contracts'],
    'partial',
    'Counts federal contracts matched to each ticker. State, foreign and subcontracted work is not included.',
  ),
  S(
    'congress',
    'Congressional trading in your holdings',
    /\b(congress\w*|senators?|politicians?|lawmakers?|representatives)\b/i,
    ['congress'],
    ['congress'],
    'full',
    'Trades are disclosed up to 45 days late and as dollar ranges, so only counts are shown.',
  ),
  S(
    'risk_adjusted',
    'Risk-adjusted performance',
    /\bsharpe\b|\brisk[- ]adjusted\b|\bjensen\w*\b|\balpha\b|\bexcess returns?\b|\bfor the risk\b/i,
    ['benchmark', 'riskfree'],
    ['adjusted', 'performance'],
  ),
  S(
    'addition',
    'Effect of adding something',
    /\b(would|will|does|do|could|should)\b.{0,60}\b(improve|help|lower|reduce|add(ing)?|introduc\w+|benefit)\b|\b(which|what) (investments?|funds?|etfs?|stocks?|assets?)\b|\b(effect|impact) of adding\b|\bwhat (should|could|can) i (add|research|buy)\b/i,
    ['benchmark', 'risk', 'screen', 'lookthrough'],
    ['impact', 'screen'],
  ),
  S(
    'optimization',
    'Portfolio optimization',
    /\boptimi[sz]\w+|\bbest (allocation|weights|mix)\b|\befficient frontier\b|\b(minimum|lowest|min)[- ]variance\b|\brisk parity\b|\bmaximum diversification\b/i,
    ['risk', 'optimize'],
    ['optimize'],
    'full',
    'Optimized weights fit the past and shift when the window does. They are a comparison, not the right answer.',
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
    /\bdiversif\w+|\bspread (my )?risk\b|\bless concentrated\b|\b(lower|reduce|less|cut)\b.{0,20}\b(risk|beta|volatil\w+|downside|draw-?downs?|swings?)\b|\blower-beta\b|\bdefensive\b|\bprotect\b.{0,20}\b(capital|money|savings)\b/i,
    ['benchmark', 'risk', 'candidates', 'screen', 'lookthrough'],
    ['concentration', 'strategies', 'performance'],
  ),
  S(
    'construction',
    'Portfolio construction',
    /\b(build|construct|structure|improve|strateg\w+)\b/i,
    ['benchmark', 'risk', 'candidates', 'screen', 'lookthrough'],
    ['strategies', 'concentration'],
  ),
  S(
    'benchmark',
    'Benchmark comparison',
    /\b(benchmark|index|s&p|sp ?500|spy|qqq|nasdaq|russell|dow)\b|\b(mirrors?|tracks?|versus|vs\.?|relative to)\b|\btracking error\b/i,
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

/** Scenarios whose answer is a holding-level risk calculation. It follows the Quant Lab's plan
 *  (portfolio/run-server.js); without it the answer says so instead. */
export const PLAN_RISK_SCENARIOS = new Set([
  'stress_test',
  'risk_contribution',
  'correlation',
  'rebalancing',
  'factor',
  'macro',
  'optimization',
  'addition',
]);

export const SCENARIO = Object.fromEntries(PORTFOLIO_SCENARIOS.map((s) => [s.id, s]));

/* When a question matches several, the one whose answer the reader came for leads. */
const LEAD_ORDER = [
  'strategy_history',
  'optimization',
  'risk_adjusted',
  'etf_overlap',
  'stress_test',
  'rebalancing',
  'benchmark_suitability',
  'addition',
  'thesis',
  'contracts',
  'congress',
  'diversification',
  'attribution',
  'risk_contribution',
  'correlation',
  'drawdown',
  'factor',
  'geography',
  'income',
  'liquidity',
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
  /* "Would adding bonds help me diversify?" is about the addition; "diversify" alone is not.
     A dividend or country named as something to keep does not make it the question. */
  if (
    hit.has('addition') &&
    (!/\b(add|adding|introduc\w+|improve|which|what)\b/i.test(t) || /\b(i|we)\s+improve\b/i.test(t))
  )
    hit.delete('addition');
  const list = LEAD_ORDER.filter((id) => hit.has(id));
  /* "overview" and "construction" are what is left when nothing sharper matched. */
  const sharp = list.filter((id) => id !== 'overview' && id !== 'construction');
  return sharp.length ? sharp : list;
}

/** Questions about changing the portfolio. Only these can state a goal: "what is my dividend
 *  yield?" asks for a figure, it does not ask for more income. */
const CHANGE = new Set([
  'diversification',
  'construction',
  'strategy_history',
  'optimization',
  'rebalancing',
  'addition',
]);
export const asksForChange = (primary) => CHANGE.has(primary);

/** The union of analyses the scenarios need. */
export const analysesFor = (ids) =>
  ANALYSES.filter((a) => ids.some((id) => SCENARIO[id]?.needs.includes(a)));
