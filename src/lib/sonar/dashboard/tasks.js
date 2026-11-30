/**
 * Sonar 6.7 analytical task classification (Nov 29 2026).
 *
 * Downstream of the research planner: it reads the question, the analytical intent Sonar
 * already computed (insight/intent.js: primary objective, objectives, query family) and the
 * research spec's domains, and returns the analytical tasks a dashboard must serve, each with
 * a weight (1 for what the question asks first, lower for what it implies). No model call:
 * deterministic cues only, so identical inputs always give identical dashboards.
 *
 * The dominant task is the dashboard's research theme (technical, valuation, lobbying, ...),
 * which decides what the composer treats as primary and what it omits as unrelated.
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-6-7.mjs.
 */

export const TASKS_VERSION = 'sonar-tasks-6.7';

/** Question cues per task, checked in this order (earlier wins a tie for the theme). */
const CUES = [
  [
    'technical',
    /\b(oversold|overbought|rsi|macd|moving averages?|support|resistance|technical(ly)?|momentum|breakout|chart pattern)\b|\b(?:the|its|price|stock|share price|\w+['’]s)\s+chart\s+(?:saying|say|says|show|shows|showing|tell|tells|telling|look|looks|looking|now)\b|\bchart (?:read|setup|pattern)s?\b/i,
  ],
  [
    'sensitivity',
    /\b(sensitiv\w*|what happens to .{0,40} if|if (?:margins|growth|rates|revenue)\b|assumptions?)\b/i,
  ],
  [
    'valuation',
    /\b(intrinsic|valuations?|dcf|fair value|undervalued|overvalued|worth|price target|discounted cash)\b/i,
  ],
  ['scenario', /\b(scenarios?|bull|bear|base case)\b/i],
  /* P1 (Nov 30 2026): a screen: a set of companies with a numeric condition. */
  [
    'screen',
    /\b(companies|stocks|firms|equities|names|chip ?makers)\b[^.?]{0,120}\b(above|below|over|under|greater than|less than|at least|at most|more than)\s+\$?\d/i,
  ],
  ['lobbying', /\b(lobby\w*)\b/i],
  [
    'ownership',
    /\b(institutional|13f|hedge funds?|ownership|holders?|stakes?|shareholders?|who owns|owners?)\b/i,
  ],
  [
    'government',
    /\b(government spending|federal spending|contracts?|contracting|agenc(?:y|ies)|obligations?|dependent on government)\b/i,
  ],
  [
    'leadership',
    /\b(ceo|succe(?:ssion|ssors?|ed)|replace|leadership|executives?|chief executive)\b/i,
  ],
  [
    'macro',
    /\b(interest rates?|(?<!staking |dividend )yields?|inflation|dollar|currenc(?:y|ies)|monetary|central bank|fed\b|gdp|rates)\b/i,
  ],
  ['comparison', /\b(compare|comparison|vs\.?|versus|relative to|against|peers?)\b/i],
  [
    'correlation',
    /\b(correlat\w*|mov(?:e|es|ed|ing) together|moved (?:most )?alike|co-?mov\w*|in lockstep|decoupl\w*|relationship between|affect(?:ing|s)?|impact of)\b/i,
  ],
  ['distribution', /\b(distribution|dispersion|spread of|volatility of returns)\b/i],
  ['composition', /\b(breakdown|composition|share of|mix|allocation|split by)\b/i],
  [
    'ranking',
    /\b(which|who|top|most|least|largest|biggest|highest|lowest|leading|rank\w*|hardest)\b/i,
  ],
  [
    'event',
    /\b(timeline|when did|events?|filings?|trades?|announc\w*|transfers?|transactions?|blocks?)\b/i,
  ],
  [
    'trend',
    /\b(chang(?:e|ed|ing)|trend\w*|over time|since \d{4}|histor\w*|grow\w*|declin\w*|rising|falling)\b/i,
  ],
  [
    'risk',
    /\b(risks?|exposure|exposed|depend\w*|vulnerab\w*|supply chains?|geopolit\w*|sanctions?|tariffs?|disruptions?)\b/i,
  ],
  ['geography', /\b(countr(?:y|ies)|regions?|geograph\w*|where)\b/i],
];

/** Intent objectives (insight/intent.js) -> tasks. */
const FROM_OBJECTIVE = {
  ranking: ['ranking'],
  trend: ['trend'],
  relative_performance: ['comparison'],
  risk_assessment: ['risk'],
  causal: ['correlation'],
  concentration: ['composition', 'ranking'],
  exposure: ['risk'],
  policy_impact: ['event'],
  financial_statement: ['trend', 'comparison'],
  event_driven: ['event'],
  macro_vulnerability: ['macro', 'risk'],
  cross_dataset: ['correlation'],
};

/** Query families (insight/intent.js QUERY_FAMILIES) -> the theme they imply. */
const FROM_FAMILY = {
  lobbying: 'lobbying',
  government_contracts: 'government',
  institutional_flows: 'ownership',
  valuation_vs_earnings: 'valuation',
  congressional_trading: 'event',
  currency_stress: 'macro',
  inflation_trend: 'macro',
  sovereign_debt: 'macro',
  commodity_production: 'ranking',
  industry_concentration: 'composition',
  multi_stage_screen: 'screen',
};

/** Themes, in precedence order: a specific research theme beats a generic shape. */
export const THEMES = [
  /* P1: a screen is its own dashboard (ScreenDashboard), ahead of the measures it names. */
  'screen',
  'technical',
  'valuation',
  'sensitivity',
  'lobbying',
  'ownership',
  'government',
  'leadership',
  'macro',
  'comparison',
  /* Nov 29 repair: a risk question (supply chain, geopolitical exposure) is its own theme
     rather than general research or a bare ranking. */
  'risk',
  /* Benchmark 02 (Nov 30 2026): co-movement leads with its own relationship cards. */
  'correlation',
  'ranking',
  'event',
  'trend',
];

/** Tasks a theme implies even when the question does not name them. */
const THEME_IMPLIES = {
  screen: ['ranking', 'comparison', 'correlation'],
  correlation: ['comparison', 'trend'],
  technical: ['trend'],
  valuation: ['scenario', 'sensitivity', 'trend'],
  sensitivity: ['valuation', 'scenario'],
  lobbying: ['ranking', 'trend', 'event'],
  ownership: ['ranking', 'trend'],
  government: ['trend', 'composition', 'risk'],
  leadership: ['event'],
  macro: ['trend', 'correlation'],
  comparison: ['trend'],
  /* Nov 29 repair: a risk question reads where the exposure concentrates and how it moved. */
  risk: ['composition', 'ranking', 'geography', 'trend'],
};

/**
 * -> { version, theme, tasks: [{ id, weight, from }], signals }
 *   tasks are sorted by weight then id; weight 1 = asked first, 0.6 = also asked or implied
 *   by the theme, 0.4 = implied by the intent only.
 */
export function classifyTasks({ question = '', intent = null, spec = null } = {}) {
  const text = String(question || intent?.question || spec?.question || '');
  const weights = new Map();
  const from = new Map();
  const add = (id, w, src) => {
    if (!id) return;
    if ((weights.get(id) || 0) < w) {
      weights.set(id, w);
      from.set(id, src);
    }
  };
  const matched = CUES.filter(([, re]) => re.test(text)).map(([id]) => id);
  for (const id of matched) add(id, 0.6, 'question');

  const familyTheme = FROM_FAMILY[intent?.family] || null;
  if (familyTheme) add(familyTheme, 0.6, 'intent_family');
  for (const o of intent?.objectives || [])
    for (const t of FROM_OBJECTIVE[o] || []) add(t, o === intent?.primary ? 0.6 : 0.4, 'intent');

  /* The theme: the highest-precedence theme the question names; else the family's. */
  const theme =
    THEMES.find((t) => matched.includes(t)) ||
    familyTheme ||
    THEMES.find((t) => weights.has(t)) ||
    'general';
  if (theme !== 'general') add(theme, 1, from.get(theme) || 'theme');
  weights.set(theme === 'general' ? 'general' : theme, 1);
  for (const t of THEME_IMPLIES[theme] || []) add(t, 0.6, 'theme');

  const tasks = [...weights.entries()]
    .filter(([id]) => id !== 'general')
    .map(([id, weight]) => ({ id, weight, from: from.get(id) || 'theme' }))
    .sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
  return {
    version: TASKS_VERSION,
    theme,
    tasks,
    signals: { matched, family: intent?.family || null, primary: intent?.primary || null },
  };
}

export const THEME_LABELS = {
  screen: 'Financial screen',
  correlation: 'Correlation',
  technical: 'Technical analysis',
  valuation: 'Valuation',
  sensitivity: 'Valuation sensitivity',
  lobbying: 'Lobbying and regulation',
  ownership: 'Institutional ownership',
  government: 'Government contracting',
  leadership: 'Leadership and succession',
  macro: 'Macroeconomics',
  comparison: 'Comparison',
  ranking: 'Ranking',
  event: 'Event timeline',
  trend: 'Trend',
  risk: 'Risk analysis',
  general: 'General research',
};
