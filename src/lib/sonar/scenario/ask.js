/**
 * Whether a question about a company looks forward, how, and which method answers it (Phase VI,
 * Dec 28 2026).
 *
 * "What growth does this price need?" and "Why did it fall last year?" were read by the same rules, and a
 * forward question could come back as a history. Eight kinds are told apart, and a question can be several:
 *
 *   historical_explanation     why something happened
 *   current_assessment         how things stand
 *   forward_scenario           what follows if something changes
 *   forecast_request           what will happen. No method here answers it; it gets scenarios and says so
 *   valuation_assumption       what a price or a value rests on
 *   stress_test                a shock to holdings (portfolio/, with the same arithmetic in stress.js)
 *   statistical_relationship   how one series has moved with another
 *   thesis_evaluation          what would show a view to be wrong
 *
 * Rules only, and no company's name in them. What runs is decided here; the figures are not. Pure.
 */
import { readAssumptions } from './assumptions.js';
import { readConditions } from './thesis.js';
import { usesAsked } from './allocation.js';

export const ASK_VERSION = 'forward-ask-v1';
export const MODES = {
  historical_explanation: 'Explaining the past',
  current_assessment: 'How things stand',
  forward_scenario: 'What follows if',
  forecast_request: 'A forecast was asked for',
  valuation_assumption: 'What the value rests on',
  stress_test: 'Stress test',
  statistical_relationship: 'How it has moved with something else',
  thesis_evaluation: 'What would prove a view wrong',
  cross_dataset: 'How records from different places relate',
  group_research: 'About a group of companies',
  market_history: 'What markets did around past events',
};

/* A figure that would change. */
const THING = String.raw`(?:revenues?|sales|growth|(?:gross |operating |net |profit )?margins?|earnings|eps|profits?|(?:free )?cash flow|capex|capital spending|multiple|p\/?e|demand|costs?)`;
const MOVE = String.raw`(?:fall\w*|fell|drop\w*|declin\w*|shrink\w*|slow\w*|halv\w*|doubl\w*|ris\w*|rose|grow\w*|grew|expand\w*|compress\w*|contract\w*|increas\w*|decreas\w*|accelerat\w*|decelerat\w*|stay\w*|slid\w*|miss\w*|disappoint\w*|normali[sz]\w*|chang\w*|go(?:es)? (?:up|down|to)|get(?:s)? (?:worse|better)|come(?:s)? (?:down|in))`;
const IF = String.raw`\b(?:if|suppos\w+|assum\w+|imagine|should|what (?:would|will|happens?|if)|were to)\b`;
const VALUE = String.raw`(?:prices?|valuation|market cap(?:itali[sz]ation)?|value|stock|shares?|multiple)`;
const MACRO = String.raw`(?:interest rates?|(?<!discount |tax |growth |run )rates?|(?:treasury |bond )?yields?|the (?:us )?dollar|dollar|oil|crude|inflation|the fed)`;

const RULES = [
  [
    'compare_companies',
    'forward_scenario',
    /* Several companies and a method that looks forward. Without one, a comparison is the peers' own answer. */
    [
      (q, x) =>
        x.companies > 1 &&
        /\b(?:compare\w*|vs\.?|versus|which|between|both|each|or|than|and)\b/i.test(q) &&
        (new RegExp(IF, 'i').test(q) ||
          /\b(?:implied|pric(?:ed|ing) in|bak(?:ed|ing) in|reverse|scenarios?|sensitiv\w*|break[- ]?even|resilien\w*|survive|withstand|refinanc\w*|capital allocation|operating leverage|same assumptions|(?:need|have) to grow|justif\w+|bear|bull|downturn|recession)\b/i.test(
            q,
          )),
    ],
  ],
  [
    'guidance_history',
    'current_assessment',
    [
      /\b(?:guidance|guided|guides?)\b(?! (?:to|on|for|me|through) (?:invest|trad|us\b|me\b))/i,
      /\b(?:company|management|its|their|own)['’]?s? (?:own )?(?:outlook|forecast|targets?)\b/i,
      /\b(?:rais|low|cut|reaffirm|withdr)\w* (?:its |the |their )?(?:full[- ]year |annual |quarterly )?(?:outlook|forecast)\b/i,
    ],
  ],
  [
    'debt_schedule',
    'forward_scenario',
    [
      /\b(?:refinanc\w*|maturit(?:y|ies) (?:wall|schedule|profile)|debt maturit\w*|matur\w+ debt)\b/i,
      /\b(?:debt|bonds?|notes|loans?|borrowings?)\b.{0,40}\b(?:matur\w*|(?:come|fall)s? due|due (?:in|over|next)|repay\w*|roll(?:ed|ing|s)? over)\b/i,
      /\bwhen\b.{0,30}\bdebt\b.{0,20}\bdue\b/i,
      /\b(?:fixed|floating|variable)[- ]rate debt\b|\baverage (?:interest )?rate on (?:its|the) debt\b/i,
    ],
  ],
  [
    'segments',
    'forward_scenario',
    [
      new RegExp(
        String.raw`\b(?:segments?|divisions?|business units?)\b.{0,60}\b(?:${MOVE}|scenario|if)\b`,
        'i',
      ),
      new RegExp(String.raw`${IF}.{0,60}\b(?:segments?|divisions?|business units?)\b`, 'i'),
      /\b(?:by segment|segment (?:results|margins?|profit\w*|breakdown|growth|revenue)|each (?:segment|division))\b/i,
      /\b(?:which|what) (?:segments?|divisions?|business(?:es)?)\b.{0,50}\b(?:grow\w*|profit\w*|margin\w*|mak\w+|driv\w+|largest)\b/i,
    ],
  ],
  [
    'thesis_conditions',
    'thesis_evaluation',
    [
      /\bthes(?:is|es)\b|\bfalsif\w*|\binvalidat\w*|\bdisconfirm\w*/i,
      /\b(?:prove|show) (?:me|us|it|that|this|the (?:bull|bear) case|my \w+) (?:to be )?wrong\b|\bwhat would (?:change (?:my|your) mind|(?:have to|need to) go wrong|break)\b/i,
      /\bwhat (?:has|would have|needs) to (?:go right|go wrong|stay true|remain true|be true|happen) for\b/i,
      /\b(?:my|our) (?:view|case|argument|conviction|reason\w*)\b/i,
      /\bI (?:own|bought|hold|am holding|am buying|like|want to (?:buy|own)) .{2,60}\b(?:because|as long as|provided|on the basis)\b/i,
    ],
  ],
  [
    'reverse_dcf',
    'valuation_assumption',
    [
      /\breverse[- ](?:engineer\w*|dcf|discounted)|\bimplied (?:revenue |earnings |sales )?(?:growth|margins?|discount rate|expectations?)/i,
      new RegExp(
        String.raw`\b(?:what|how much|how fast|which|how high)\b.{0,60}\b(?:need|have|has|required?|must|imply|implies|implied|assum\w+|justif\w+|support\w*|price[sd]? in|bak\w+ in|built in\w*)\b.{0,60}\b${VALUE}`,
        'i',
      ),
      new RegExp(
        String.raw`\b${VALUE}\b.{0,40}\b(?:need|requires?|impl(?:y|ies)|assumes?|bak\w+ in|pric\w+ in|count\w* on|depends? on|rests? on)\b`,
        'i',
      ),
      /\bhow (?:much|fast) (?:does|must|would|will) .{2,40}\b(?:need|have) to grow\b/i,
      /\b(?:pric(?:ed|ing)|bak(?:ed|ing)|built) in(?:to)?\b|\balready in the price\b/i,
      /\b(?:growth|margins?) (?:is|are|would be) (?:needed|required|necessary)\b/i,
      /\b(?:to )?justif(?:y|ies|ied) (?:the |its |this |that |today's |such an? )?(?:current |present )?(?:price|valuation|multiple|market)/i,
    ],
  ],
  [
    'sensitivity_matrix',
    'valuation_assumption',
    [
      /\bsensitivity (?:table|matrix|analysis|grid)|\bmatrix\b|\btwo[- ]way table/i,
      new RegExp(
        String.raw`\bhow (?:sensitive|much) .{0,50}\b(?:${VALUE}|worth)\b.{0,60}\b(?:to|if|with|when|change)\b.{0,50}\b(?:growth|margins?|multiple|discount rate|wacc|terminal)`,
        'i',
      ),
      /\bworth\b.{0,40}\d.{0,12}\b(?:discount rate|wacc|cost of capital|growth|times)\b/i,
      /\b(?:different|various|a range of|range of) (?:growth|discount|terminal|margin|multiple)/i,
    ],
  ],
  [
    'capital_allocation',
    'forward_scenario',
    [
      /\bcapital allocation\b|\b(?:best|better|smartest) use of (?:its |the )?cash\b|\b(?:use|spend|deploy|do with) (?:its|the|their) (?:\w+ )?cash\b/i,
      (q) =>
        usesAsked(q).length > 1 &&
        /\b(?:or|vs\.?|versus|instead|rather|better|compare\w*|than)\b/i.test(q),
      (q) =>
        usesAsked(q).some((u) => u !== 'keep') &&
        new RegExp(IF, 'i').test(q) &&
        /\b(?:eps|earnings|per share|effect|impact|affect|happens?|change|do to|mean)\b/i.test(q),
    ],
  ],
  [
    'break_even',
    'forward_scenario',
    [
      /\bbreak[- ]?evens?\b|\bmargin of safety\b/i,
      /\bhow (?:far|much|low|long)\b.{0,60}\b(?:can|could|would|must|before)\b.{0,60}\b(?:fall|drop|declin\w*|shrink|compress|before|cover|afford|survive)/i,
      /\b(?:dividend|payout|debt|interest)\b.{0,40}\b(?:safe|at risk|sustain\w*|covered|cover|afford\w*|secure)\b|\b(?:safe|sustain\w*|afford|cover) .{0,30}\b(?:dividend|debt|interest)/i,
      /\b(?:offset|make up for|compensate for)\b.{0,40}\b(?:multiple|valuation|compression|de-?rating)/i,
    ],
  ],
  [
    'conditional_return',
    'valuation_assumption',
    [
      /\b(?:present value|today's (?:money|dollars)|discounted (?:back|to today)|total return|price return|annuali[sz]ed return|return a year|yearly return)\b/i,
      new RegExp(
        String.raw`\b(?:what|how much)\b.{0,30}\breturns?\b.{0,60}\b(?:if|assum\w+|at|over|with)\b.{0,60}\d`,
        'i',
      ),
      new RegExp(String.raw`${IF}.{0,90}\b(?:my|the|what|a) (?:return|returns)\b`, 'i'),
    ],
  ],
  [
    'earnings_scenarios',
    'forward_scenario',
    [
      /\b(?:bear|bull|base|best|worst|upside|downside)(?:[ -](?:and|or|\/) ?\w+)?[- ]case\b|\bbull\b.{0,12}\bbear\b|\bbear\b.{0,20}\bbull\b/i,
      /\bscenarios?\b/i,
      new RegExp(String.raw`${IF}.{0,70}\b${THING}\b.{0,25}\b${MOVE}\b`, 'i'),
      new RegExp(
        String.raw`\b${THING}\b.{0,25}\b${MOVE}\b.{0,30}\d.{0,60}\b(?:what|how|would|then)\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:project|model|estimate|forecast|predict)\w*\b.{0,50}\b${THING}`,
        'i',
      ),
      new RegExp(
        String.raw`\b(?:where|what|how (?:much|big|high))\b.{0,40}\b(?:will|could|might|would)\b.{0,50}\b(?:in|by|over|within)\b.{0,15}\b(?:20[2-4]\d|\w+ years?|next year|the future)`,
        'i',
      ),
    ],
  ],
  [
    'factor_sensitivity',
    'statistical_relationship',
    [
      new RegExp(
        String.raw`\b(?:sensitiv\w+|react\w*|respond\w*|mov(?:e|es|ed)|hurt\w*|benefit\w*|correlat\w*|suffer\w*|do|does|perform\w*|happens?)\b.{0,50}\b${MACRO}\b`,
        'i',
      ),
      new RegExp(
        String.raw`\b${MACRO}\b.{0,40}\b(?:${MOVE}|hurts?|helps?|affects?|weighs?)\b`,
        'i',
      ),
      new RegExp(String.raw`\b${MOVE}\b.{0,12}\b${MACRO}\b`, 'i'),
    ],
  ],
];
/* What was guided, and how a price has moved, are about the past in the first place. */
const STANDS_IN_THE_PAST = new Set(['thesis_conditions', 'factor_sensitivity', 'guidance_history']);
const FORECAST =
  /\b(?:predict\w*|forecast\w*|price target|target price|where will|will (?:it|the (?:stock|shares?|price)|[\w.&' ]{2,30}) (?:go|rise|fall|be worth|double|crash|outperform|beat|hit|reach|recover|bounce)|going to (?:go|rise|fall|crash|double|outperform|hit|reach))\b/i;
const PAST =
  /\b(?:why (?:did|has|have|was|were)|what (?:caused|drove|explains?|happened)|reasons? (?:for|behind))\b/i;
const NOW = /\b(?:is|are|does|do|has|how (?:strong|healthy|expensive|risky|good))\b/i;
const HYPOTHETICAL = new RegExp(IF, 'i');

/* The capability behind each method (capabilities/research-capabilities.js). */
export const CAPABILITY_OF = {
  reverse_dcf: 'reverse_valuation',
  sensitivity_matrix: 'valuation_sensitivity',
  valuation_case: 'valuation_assessment',
  earnings_scenarios: 'earnings_scenario',
  break_even: 'break_even',
  capital_allocation: 'capital_allocation',
  thesis_conditions: 'thesis_conditions',
  factor_sensitivity: 'factor_sensitivity',
  guidance_history: 'management_guidance',
  debt_schedule: 'debt_maturity',
  segments: 'segment_scenarios',
  compare_companies: 'company_comparison',
  conditional_return: 'conditional_return',
  cross_procurement: 'link_procurement',
  cross_regulation: 'link_regulation',
  cross_congress: 'link_congress',
  cross_positioning: 'link_positioning',
  cross_geography: 'link_geography',
  cross_consumer: 'link_consumer',
  cross_events: 'link_events',
  cross_insider: 'link_insider',
  cross_pay: 'link_pay',
  cross_activist: 'link_activist',
  cross_funds: 'link_funds',
  universe_comparison: 'universe_comparison',
  universe_statistics: 'industry_statistics',
  universe_quarters: 'group_quarters',
  universe_valuation: 'group_valuation',
  universe_relationship: 'group_relationship',
  financial_divergence: 'financial_divergence',
  shared_dependencies: 'shared_dependencies',
  research_discovery: 'research_discovery',
  commodity_shocks: 'commodity_shocks',
};
/* Read from the company's own documents (engine/filing-panels.js). */
export const FILED = {
  guidance_history: ['guidance'],
  /* The company's own outlook comes before analysts' where a method carries growth forward. */
  earnings_scenarios: ['guidance'],
  conditional_return: ['guidance'],
  debt_schedule: ['facts'],
  segments: ['facts'],
  cross_procurement: ['guidance'],
  cross_congress: ['guidance'],
  cross_positioning: ['guidance'],
  cross_consumer: ['guidance'],
  cross_insider: ['guidance'],
  cross_geography: ['facts'],
};
const MACRO_KEYS = [
  ['rates', /\b(?:rates?|yields?|fed|treasur\w+)\b/i],
  ['dollar', /\bdollar\b/i],
  ['oil', /\b(?:oil|crude)\b/i],
  ['inflation', /\binflation\b/i],
];
const REVERSE = [
  ['operating_margin', /\bmargins?\b/i],
  ['fcf_growth', /\b(?:free )?cash flow\b|\bfcf\b/i],
  ['discount_rate', /\b(?:discount rate|wacc|return)\b/i],
  ['terminal_growth', /\b(?:terminal|perpetual)\b/i],
  ['revenue_growth', /\b(?:revenue|sales|growth|grow)\b/i],
];

/**
 * @param {string} question
 * @param {{ company?: string|null, companies?: number }} q  the listed company the run resolved, and how
 *   many the question names
 * @returns {null | { version, modes, asks, said, conditions, factors, reverse, forecast }}
 *   null: the question does not look forward, or is about no company
 */
export function forwardAsk(question, { company = null, companies = 1 } = {}) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 700);
  if (!company || !q.trim()) return null;
  const forecast = FORECAST.test(q);
  const past = PAST.test(q);
  const asks = [];
  const modes = [];
  for (const [id, mode, tests] of RULES) {
    if (!tests.some((t) => (typeof t === 'function' ? t(q, { companies }) : t.test(q)))) continue;
    /* "Why did it fall when rates rose?" is about what happened. */
    if (past && !HYPOTHETICAL.test(q) && !STANDS_IN_THE_PAST.has(id)) continue;
    asks.push(id);
    if (!modes.includes(mode)) modes.push(mode);
  }
  const said = readAssumptions(q);
  /* A rate, a currency or an oil price that moves is not one of the company's own figures. */
  if (
    asks.includes('factor_sensitivity') &&
    asks.includes('earnings_scenarios') &&
    !Object.keys(said).length
  )
    if (
      !new RegExp(String.raw`\b(?:earnings|eps|margins?|profits?|scenarios?|case)\b`, 'i').test(q)
    )
      asks.splice(asks.indexOf('earnings_scenarios'), 1);
  /* The levels a view rests on are its conditions, not a case to calculate. */
  const conditions = asks.includes('thesis_conditions') ? readConditions(q) : [];
  if (
    conditions.length &&
    asks.includes('earnings_scenarios') &&
    !/\b(?:scenarios?|cases?|eps)\b/i.test(q)
  )
    asks.splice(asks.indexOf('earnings_scenarios'), 1);
  /* The narrower method answers it, so the general one is not run beside it. */
  const drop = (id) => asks.includes(id) && asks.splice(asks.indexOf(id), 1);
  if (asks.includes('compare_companies'))
    for (const id of [
      'reverse_dcf',
      'sensitivity_matrix',
      'earnings_scenarios',
      'break_even',
      'capital_allocation',
      'debt_schedule',
    ])
      drop(id);
  if (asks.includes('debt_schedule')) drop('break_even');
  if (
    asks.includes('segments') ||
    asks.includes('guidance_history') ||
    asks.includes('conditional_return')
  )
    if (!/\b(?:scenarios?|cases?|eps|earnings)\b/i.test(q)) drop('earnings_scenarios');
  if (asks.includes('conditional_return')) drop('sensitivity_matrix');
  if (forecast) {
    modes.unshift('forecast_request');
    if (!asks.length) asks.push('earnings_scenarios');
  }
  if (!asks.length) return null;
  if (past) modes.push('historical_explanation');
  else if (NOW.test(q) && !HYPOTHETICAL.test(q)) modes.push('current_assessment');
  const kept = new Set(RULES.filter(([id]) => asks.includes(id)).map(([, m]) => m));
  const all = new Set(RULES.map(([, m]) => m));
  return {
    version: ASK_VERSION,
    modes: [...new Set(modes)].filter((m) => !all.has(m) || kept.has(m)),
    asks: asks.slice(0, 3),
    left: asks.slice(3),
    capabilities: asks.slice(0, 3).map((a) => CAPABILITY_OF[a]),
    said,
    conditions,
    factors: MACRO_KEYS.filter(([, r]) => r.test(q)).map(([k]) => k),
    reverse: REVERSE.filter(([, r]) => r.test(q)).map(([k]) => k),
    forecast,
  };
}

/**
 * Adds the links between datasets that a question was read to be about (cross/themes.js crossAsks). They come
 * after the reading, because they rest on what the question means and not on its words alone. The first link
 * leads; the methods found by rule stay beside it.
 */
export function withLinks(ask, links) {
  return leadWith(ask, links, 'cross_dataset');
}
/**
 * A question read to be about a valuation gets the whole set of methods (valuation-case.js). A method it names
 * itself stays in front.
 */
export function withValuation(ask, on) {
  if (!on) return ask;
  const own = ask?.asks || [];
  if (!own.length) return leadWith(ask, ['valuation_case'], 'valuation_assumption');
  const asks = own.length > 2 ? [...own.slice(0, 2), 'valuation_case'] : [...own, 'valuation_case'];
  return {
    ...ask,
    asks,
    left: [...ask.left, ...own.slice(2)],
    modes: [...new Set([...ask.modes, 'valuation_assumption'])],
    capabilities: asks.map((a) => CAPABILITY_OF[a]),
  };
}
/** A question about what events do to commodity prices (commodity/ask.js). It is about no company. */
export const withShocks = (ask, on) =>
  leadWith(ask, on ? ['commodity_shocks'] : null, 'market_history');
/** The same for a question about a group of companies (universe/ask.js). */
export const withUniverse = (ask, group) => leadWith(ask, group?.asks, 'group_research');

function leadWith(ask, links, mode) {
  if (!links?.length) return ask;
  const base = ask || {
    version: ASK_VERSION,
    modes: [],
    asks: [],
    left: [],
    said: {},
    conditions: [],
    factors: [],
    reverse: [],
    forecast: false,
  };
  const all = [...new Set([...links, ...base.asks])];
  const asks = all.slice(0, 3);
  return {
    ...base,
    modes: [...new Set([...base.modes, mode])],
    asks,
    left: [...base.left, ...all.slice(3)],
    capabilities: asks.map((a) => CAPABILITY_OF[a]),
  };
}
