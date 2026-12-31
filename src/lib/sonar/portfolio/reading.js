/**
 * From what a portfolio question means to the analyses that answer it (Phase IV-B, Dec 27 2026).
 *
 * scenarios.js still recognises an analysis by its own words. This covers a question that asks
 * for one in other words ("Do I own different stocks but the same risks?"), orders the parts of
 * a compound question as asked, and reports the reading in the terms the rest of Sonar uses.
 * Pure and client-safe.
 */

/* The objective each analysis serves (semantic/research-intent.js OBJECTIVES). */
export const OBJECTIVE_OF = {
  diversification: 'portfolio_diversification',
  correlation: 'portfolio_diversification',
  etf_overlap: 'portfolio_diversification',
  benchmark_why: 'portfolio_diversification',
  benchmark: 'portfolio_performance',
  attribution: 'portfolio_performance',
  risk_adjusted: 'portfolio_performance',
  benchmark_suitability: 'portfolio_performance',
  risk_contribution: 'portfolio_risk',
  drawdown: 'portfolio_risk',
  factor: 'portfolio_factor',
  macro: 'portfolio_factor',
  stress_test: 'scenario_analysis',
  sector_index: 'portfolio_exposure',
  sector_concentration: 'portfolio_exposure',
  position_concentration: 'portfolio_exposure',
  geography: 'portfolio_exposure',
  asset_class: 'portfolio_exposure',
  contracts: 'portfolio_exposure',
  shared_exposure: 'portfolio_exposure',
  congress: 'portfolio_exposure',
  insiders: 'portfolio_exposure',
  income: 'portfolio_income',
  liquidity: 'portfolio_income',
  rebalancing: 'portfolio_change',
  addition: 'portfolio_change',
  optimization: 'portfolio_change',
  construction: 'portfolio_change',
  strategy_history: 'portfolio_change',
  thesis: 'portfolio_change',
};

/** The analysis for an objective, from the ideas in the question. */
export function analysisFor(objective, reading, question) {
  const has = (i) => reading.ideas.includes(i);
  const t = String(question || '');
  switch (objective) {
    case 'portfolio_diversification':
      return has('cause') && has('alike') && has('market') ? 'benchmark_why' : 'diversification';
    case 'portfolio_performance':
      return has('cause') || /\b(?:luck|came from|one stock|contribut\w+|made|lost)\b/i.test(t)
        ? 'attribution'
        : 'benchmark';
    case 'portfolio_risk':
      return /\bdraw-?down|\bworst\b/i.test(t) ? 'drawdown' : 'risk_contribution';
    case 'portfolio_factor':
      return has('economy') ? 'macro' : 'factor';
    case 'scenario_analysis':
      return 'stress_test';
    case 'portfolio_exposure':
      if (has('state')) return 'contracts';
      if (has('abroad') || /\b(?:countr|geograph|region|overseas|abroad)/i.test(t))
        return 'geography';
      if (/\b(?:bonds?|cash|asset class)/i.test(t)) return 'asset_class';
      if (/\b(?:largest|biggest|top|single) (?:position|holding|stock|name)/i.test(t))
        return 'position_concentration';
      return 'sector_concentration';
    case 'portfolio_income':
      return /\b(?:liquid|sell|cash out)/i.test(t) ? 'liquidity' : 'income';
    case 'portfolio_change':
      if (
        /\boptimi|\bfrontier|\bparity|\b(?:best|ideal|optimal|right) (?:mix|weight|alloc)/i.test(t)
      )
        return 'optimization';
      if (/\b(?:add|adding|buy|buying)\b/i.test(t)) return 'addition';
      return /\b(?:trim|sell|cut|re-?balanc|re-?alloc|get rid|swap|replac)/i.test(t)
        ? 'rebalancing'
        : 'construction';
    default:
      return null;
  }
}

const VAGUE = new Set(['overview', 'construction']);

/**
 * Join what the words matched with what the question means.
 * @param {string[]} matched  scenarios.js matchScenarios
 * @returns {{ scenarios: string[], reading }}
 */
export function joinReading(matched, reading, question) {
  const meant = reading.objectives
    .map((o) => [o.id, analysisFor(o.id, reading, question)])
    .filter(([, a]) => a);
  const sharp = matched.filter((s) => !VAGUE.has(s));
  /* The name of an index alone ("holding the S&P with extra steps") is not a request for a
     return comparison when the question means something else. */
  const onlyIndex =
    sharp.length === 1 && sharp[0] === 'benchmark' && reading.ideas.includes('spread');
  let list;
  if (
    !sharp.length ||
    (onlyIndex && meant.length && !meant.some(([id]) => id === OBJECTIVE_OF.benchmark))
  )
    list = meant.length ? [...meant.map(([, a]) => a), ...sharp] : matched;
  else if (reading.compound && meant.length > 1) {
    /* In the order asked. A sharper analysis with the same objective stands for the meant one. */
    list = meant.map(([id, a]) =>
      sharp.includes(a) ? a : sharp.find((s) => OBJECTIVE_OF[s] === id) || a,
    );
    list.push(...sharp);
  } else list = sharp;
  const scenarios = [...new Set(list)];
  const asked = new Set(reading.objectives.map((o) => o.id));
  const families = [...new Set(scenarios.map((s) => OBJECTIVE_OF[s]).filter(Boolean))];
  const primary = families[0] || null;
  return {
    scenarios,
    reading: {
      ...reading,
      subject: 'portfolio',
      status: primary ? 'clear' : reading.status,
      primary,
      secondary: families.slice(1).filter((f) => asked.has(f)),
      ambiguity: null,
    },
  };
}
