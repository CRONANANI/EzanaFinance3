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

import { ANY_SECTOR } from './vocabulary.js';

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
  'insiders',
  'exposures',
  'indexsectors',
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
    'shared_exposure',
    'What the holdings depend on together',
    /\b(?:shared?|common|underlying|overlapping|joint)\b.{0,30}\b(?:exposures?|dependenc\w+|customers?|suppliers?|agenc\w+|drivers?)\b|\b(?:depend\w*|rel(?:y|ies)) on (?:the )?same\b|\bsame (?:customers?|suppliers?|agenc\w+|regulat\w+|government)\b|\bexport (?:controls?|rules?|restrictions?)\b|\b(?:customers?|suppliers?|agenc\w+)\b.{0,20}\bin common\b/i,
    ['contracts', 'exposures'],
    ['exposures', 'contracts'],
    'partial',
    'Counts federal money matched to a ticker and what companies say in their own filings. Suppliers, subcontracts and unnamed customers are not known.',
  ),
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
    /\bstress[- ]?test\w*|\b(sell-?off|crash|shock|downturn|recession)\b|\b(?:what (happens|if)|if)\b.{0,40}\b(falls?|fell|drops?|dropped|declines?|declined|slides?|crash\w*)\b/i,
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
    'benchmark_why',
    'Why it moves like the index',
    /^(?=.*\b(?:why|what explains|what makes)\b)(?=.*\b(?:similar\w*|like|mirror\w*|track\w*|follow\w*|same way|close(?:ly)?)\b)(?=.*\b(?:s&p|sp ?500|spy|index|benchmark|market|nasdaq|qqq)\b)/i,
    ['benchmark', 'risk', 'lookthrough', 'indexsectors'],
    ['performance', 'sector_index', 'risk'],
    'full',
    'These are features that go with moving like an index. They are consistent with the similarity; they do not prove what caused it.',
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
    /\b(why|what)\b.{0,60}\b(under-?perform\w*|out-?perform\w*|lag\w*|lost|losing|down|up|drove|driving|behind)\b|\battribution\b|\b(hurt|helped|dragged|cost)\b.{0,30}\b(returns?|performance)\b|\bcontribut(ed|ors?|ions?) to (my |the )?(return|performance|loss)/i,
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
    /\b(dividends?|income|(?<!(?:real|bond|treasury|higher|lower|rising|falling) )yield\w*)\b/i,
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
    'insiders',
    'Trades by insiders of your companies',
    /\binsiders?\b(?!\s+(?:trading laws?|information|tips?))|\b(?:executives?|officers?|directors|management|ceos?)\b[^?.]{0,50}\b(?:buy(?:s|ing)?(?!\s*-?back)|bought(?! back)|sell\w*|sold|purchas\w*)\b/i,
    ['insiders'],
    ['insiders'],
    'full',
    'Forms are stored from September 2026 only. Whether a sale was on a trading plan is not stored.',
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
    'sector_index',
    'Sector weights beside the index',
    new RegExp(
      String.raw`^(?=.*\b(?:sectors?|${ANY_SECTOR})\b)(?=.*\b(?:compar\w+|versus|vs|against|relative to|than|beside|(?:over|under)-?weight\w*)\b)(?=.*\b(?:s&p|sp ?500|spy|index|benchmark|nasdaq|qqq|russell|dow)\b)`,
      'i',
    ),
    ['lookthrough', 'indexsectors'],
    ['sector_index', 'holdings'],
    'full',
    'Index sector weights come from the newest public filing of a fund that tracks it, so they are weeks to months old. They are compared by weight, not by risk.',
  ),
  S(
    'sector_concentration',
    'Sector concentration',
    new RegExp(
      String.raw`\bsectors?\b|\bindustr(y|ies)\b|\btoo much (tech\w*|health\w*|energy|financials?)\b|\b(invested|exposure|exposed|allocated|share|weight)\b.{0,12}\b${ANY_SECTOR}\b|\b(?:percent\w*|share|much|many) of my (?:portfolio|holdings|money|positions|account)\b.{0,16}\b${ANY_SECTOR}\b|\b${ANY_SECTOR} (exposure|weight|share|holdings)\b`,
      'i',
    ),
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
    /\b(benchmark|index|s&p|sp ?500|spy|qqq|nasdaq|russell|dow)\b|\b(mirrors?|tracks?|versus|vs\.?|relative to)\b|\bthan the market\b|\btracking error\b/i,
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
  'shared_exposure',
  'strategy_history',
  'optimization',
  'risk_adjusted',
  'etf_overlap',
  'stress_test',
  'rebalancing',
  'benchmark_why',
  'benchmark_suitability',
  'addition',
  'thesis',
  'contracts',
  'congress',
  'insiders',
  'diversification',
  'attribution',
  'risk_contribution',
  'correlation',
  'drawdown',
  'sector_index',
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
  /* "What diversification strategies could reduce X" asks for strategies, not for one addition. */
  if (/\bdiversif\w+ (strateg\w+|ideas?|options?)\b/i.test(t)) hit.delete('addition');
  /* "How can I lower the volatility of my holdings?" names a goal; a rebalance names a position,
     a size or the word. */
  if (
    hit.has('rebalancing') &&
    /\b(lower|reduc\w+|cut)\b.{0,20}\b(volatil\w+|beta|risk|swings?|draw-?downs?)\b/i.test(t) &&
    !/\brebalanc\w+|\btrim\b|\d\s?%|\bto \d/i.test(t)
  ) {
    hit.delete('rebalancing');
    hit.add('diversification');
  }
  const list = LEAD_ORDER.filter((id) => hit.has(id));
  /* A sector against an index is answered by weights, not by a return chart. */
  if (['sector_index', 'benchmark_why'].includes(list[0]))
    return list.filter((id) => !['benchmark', 'sector_concentration', 'overview'].includes(id));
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
