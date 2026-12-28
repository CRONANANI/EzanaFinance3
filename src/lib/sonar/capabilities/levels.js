/**
 * Five levels of research question (Phase IV, Dec 27 2026): what kind of answer a question asks
 * for, and what evidence that kind of answer needs before it may be given.
 *
 * The level sets the shape and the honesty rule of the answer, not its data: which sources run is
 * the planner's decision (engine/methodologies.js, portfolio/scenarios.js).
 *
 * Pure and client-safe.
 */
export const LEVELS = {
  descriptive: {
    n: 1,
    label: 'Descriptive',
    asks: 'What is it?',
    requires: ['a dated record or a calculated figure'],
    calculation: 'optional',
    answer: 'State the figure, its date and what it covers.',
    without: 'Say that the record does not exist here.',
  },
  comparative: {
    n: 2,
    label: 'Comparative',
    asks: 'How does it differ?',
    requires: ['the same measure for both sides', 'one period or date for both'],
    calculation: 'required',
    answer: 'Give both sides on the same basis and period, then the difference.',
    without: 'Give the side that is known and say what is missing for the other.',
  },
  diagnostic: {
    n: 3,
    label: 'Diagnostic',
    asks: 'Why did it happen?',
    requires: [
      'the outcome, measured',
      'evidence of a mechanism: an attribution that adds up, or dated events beside the move',
    ],
    calculation: 'required',
    answer:
      'Separate what is measured from what is only consistent with it. Rank explanations by the evidence for each.',
    without:
      'Do not fill the gap with a likely story. Name plausible mechanisms as hypotheses, and the information that would test each.',
  },
  scenario: {
    n: 4,
    label: 'Scenario',
    asks: 'What if?',
    requires: ['a stated assumption', 'a measured sensitivity with its window'],
    calculation: 'required',
    answer:
      'State the assumption first, then the conditional result, then what the arithmetic leaves out. No probability unless one was calculated.',
    without: 'Say which sensitivity is missing. Do not guess a size.',
  },
  strategic: {
    n: 5,
    label: 'Strategic',
    asks: 'What could be done?',
    requires: [
      'the current position, measured',
      'at least two options measured the same way',
      'what each option costs',
    ],
    calculation: 'required',
    answer:
      'Compare options with the trade-off of each and say what depends on the reader’s goals. Do not tell the reader to trade.',
    without: 'Describe the options and say which effects were not measured.',
  },
};

const STRATEGIC =
  /\b(strateg\w+|(?:how|what) (?:could|can|should|might) (?:i|we)\b|ways? to|options? (?:for|to)|\b(?:ideas?|suggestions?) (?:to|for|on)|what would make\b|help me (?:diversify|reduce|improve|build)|optimi[sz]\w+|rebalanc\w+|should (?:i|we)|(?:reduce|lower|cut) my|diversify)\b/i;
const SCENARIO_Q =
  /\bwhat (?:happens|would happen|could happen|if)\b|\bif\b.{0,60}\b(?:falls?|fell|rises?|rose|drops?|declines?|cuts?|raises?|imposes?|crash\w*|doubles?|loses?|bans?)\b|\b(?:might|could|would)\b.{0,40}\b(?:respond|react|behave|perform)\b|\bif\b[^?.]{0,60}\bwere\b|\bhow would\b[^?.]{0,60}\bif\b|\bstress[- ]?test\w*|\b(?:in|during|through) an? (?:\w+ )?(?:crash|recession|bear market|crisis|slump)\b|\b(?:downturn|shock|sell-?off)\b|\bscenario\b/i;
const DIAGNOSTIC =
  /\bwhy\b|\bwhat makes\b|\bwhat (?:caused|drove|explains?|is driving|is behind|moved|contributed)\b|\breasons? (?:for|behind)\b|\bcatalysts?\b|\battribution\b|\bwhich\b.{0,40}\b(?:hurt|helped|dragged|cost|drove)\b/i;
const COMPARATIVE =
  /\bcompar\w+\b|\bversus\b|\bvs\.?(?=\s)|\brelative to\b|\b(?:more|less|higher|lower|larger|smaller|better|worse)\b.{0,40}\bthan\b|\bagainst\b|\b(?:more|less) (?:expensive|risky|volatile|exposed|profitable|diversified)\b|\b(?:cheaper|pricier|riskier|safer|bigger|smaller|faster|slower)\b|\bdiffer\w*\b|\b(?:over|under)(?:valued|perform\w*|weight\w*)\b|\bpeers?\b|\b(?:next to|beside) (?:other|its|the)\b|\b(?:below|above) (?:fair|intrinsic) value\b|\b(?:beaten|beat|kept up with|ahead of|behind) (?:the )?\w+|\boutpace\w*|\btrack(?:s|ing)? (?:the|an)\b/i;

/** The level a question asks for. When several fit, the one with the most demanding evidence. */
export function levelOf(question) {
  const q = String(question || '');
  /* "Why should I diversify" is a why; "why did it fall and what could I do" asks for options. */
  if (/^\s*why\b/i.test(q) && !/\bwhat (?:could|can|should) i\b/i.test(q)) return 'diagnostic';
  if (SCENARIO_Q.test(q) && !/\bstrateg\w+|\bdiversif\w+/i.test(q)) return 'scenario';
  if (STRATEGIC.test(q)) return 'strategic';
  if (DIAGNOSTIC.test(q)) return 'diagnostic';
  if (COMPARATIVE.test(q)) return 'comparative';
  return 'descriptive';
}

/* What a portfolio analysis can support beyond stating a figure. */
const PORTFOLIO = {
  comparative: [
    'benchmark',
    'benchmark_suitability',
    'benchmark_why',
    'sector_index',
    'strategy_history',
    'correlation',
    'risk_adjusted',
    'drawdown',
    'etf_overlap',
  ],
  diagnostic: ['attribution', 'risk_contribution', 'factor', 'macro', 'benchmark_why'],
  scenario: ['stress_test', 'addition', 'rebalancing', 'macro'],
  strategic: ['diversification', 'construction', 'optimization', 'strategy_history', 'rebalancing'],
};
const COMPOSER = {
  comparative:
    /compar|rank|valuation|dependence|peer|versus|relationship|concentration|exposure|trend/i,
};
/* Records that can date an event beside a price move, which a "why" about a stock needs. */
const DATED = new Set([
  'news',
  'corporate_events',
  'sec_filings',
  'price_performance',
  'estimates',
  'market_snapshot',
  'company_financials',
]);
/* Sources that return the same measure for several subjects. */
const SEVERAL = new Set([
  'contractor_exposure',
  'price_performance',
  'peer_financials',
  'contracts_history',
  'lobbying_leaders',
  'lobbying_company',
  'congress_sector',
  'congress_company',
  'institutional_13f',
  'revenue_geo',
  'macro_series',
  'public_attention',
  'campaign_finance',
  'industry_registry',
  'commodity_series',
  'company_financials',
]);

/**
 * The levels one capability can support, and why not for the rest.
 * @param {{ id, kind }} contract  contracts.js contract
 * @returns {{ [level]: { ok: boolean, why: string|null } }}
 */
export function levelsFor({ id, kind }) {
  const key = String(id).split(':').at(-1);
  const yes = { ok: true, why: null };
  const no = (why) => ({ ok: false, why });
  if (kind === 'portfolio')
    return Object.fromEntries(
      Object.keys(LEVELS).map((l) => [
        l,
        l === 'descriptive' || PORTFOLIO[l]?.includes(key)
          ? yes
          : no(`${LEVELS[l].label} questions go to another portfolio analysis`),
      ]),
    );
  if (kind === 'source')
    return {
      descriptive: yes,
      comparative: SEVERAL.has(key) ? yes : no('returns one subject at a time'),
      diagnostic: DATED.has(key)
        ? { ok: true, why: 'supports a dated explanation only beside other dated evidence' }
        : no('records an outcome, not a mechanism'),
      scenario: no('no sensitivity is calculated from it'),
      strategic: no('research on public records gives no portfolio options'),
    };
  if (kind === 'composer')
    return {
      descriptive: yes,
      comparative: COMPOSER.comparative.test(key) ? yes : no('returns one measure'),
      diagnostic: no('calculates a relationship, not its cause'),
      scenario: /scenario|stress|sensitiv/i.test(key) ? yes : no('no sensitivity is calculated'),
      strategic: no('gives no options'),
    };
  return {
    descriptive: yes,
    comparative: yes,
    diagnostic: no('council records show activity, not reasons'),
    scenario: no('no sensitivity is calculated'),
    strategic: no('gives no options'),
  };
}

/** What a writer is told about the level of a question. */
export const levelGuide = (level) => {
  const l = LEVELS[level];
  return l
    ? `This is a ${l.label.toLowerCase()} question ("${l.asks}"). It needs ${l.requires.join(' and ')}. ${l.answer} If that evidence is missing: ${l.without}`
    : '';
};
