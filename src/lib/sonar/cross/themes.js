/**
 * The relationships between datasets that Sonar investigates (Phase VII, Dec 29 2026).
 *
 * One entry is one financial mechanism, not one question. It says what could connect the records, what would
 * show it, what would speak against it, and what else could explain the same figures. The calculations are the
 * ones in reasoning/relationships.js; nothing is worked out twice.
 *
 *   for           capabilities (capabilities/research-capabilities.js) that mean this side of the link
 *   mechanism     the steps from the outside event to the company's figures, in order
 *   calculations  ids in reasoning/relationships.js
 *   datasets      ids in readiness/contracts.js, which also hold the plan each needs
 *   temporal      which date orders the records
 *   matching      how a record is tied to the company, and what is left unmatched
 *
 * Pure.
 */
export const THEMES_VERSION = 'cross-themes-v1';
const T = (id, x) => ({ id, ...x });
export const THEMES = [
  T('cross_procurement', {
    label: 'Government spending and company results',
    objective: 'government_dependency',
    for: ['government_dependency', 'federal_procurement'],
    entities: ['company', 'agency', 'segment'],
    mechanism: [
      'An agency commits money',
      'Work is done over the contract',
      'The company books revenue',
      'Profit follows its margin on that work',
    ],
    primary: ['disclosures', 'contracts_profile', 'company_financials'],
    supporting: ['company_guidance', 'filing_facts', 'price_performance'],
    contradictory:
      'Revenue that moves against commitments, or a small stated share of revenue from the government.',
    calculations: ['government_revenue_reported', 'obligations_vs_revenue', 'agency_concentration'],
    datasets: ['contracts', 'fundamentals', 'guidance', 'report_facts'],
    temporal:
      'Federal years end on September 30. A commitment can become revenue over several later years.',
    matching:
      'Awards are tied to the company through known subsidiaries. A subsidiary bought later is not dated for most.',
    materiality: 'The share of revenue the company states, then commitments beside revenue.',
    alternatives: ['Commercial customers', 'Acquisitions', 'Work as a subcontractor'],
    confounders: [
      'Awards that cover many years',
      'Money taken back',
      'Fiscal years that do not line up',
    ],
    limits: [
      'A commitment is not revenue, and a ceiling is not a commitment.',
      'The day an award became public is not stored for older ones, so this describes the past and tests no prediction.',
    ],
  }),
  T('cross_regulation', {
    label: 'Rules, lobbying and company exposure',
    objective: 'political_regulatory',
    for: ['regulatory_exposure', 'lobbying'],
    entities: ['company', 'agency', 'industry'],
    mechanism: [
      'An agency proposes or finishes a rule',
      'It applies to some companies from a date',
      'Costs or sales change',
      'Results change',
    ],
    primary: ['federal_rules', 'disclosures'],
    supporting: ['lobbying_profile', 'export_controls', 'company_financials'],
    contradictory: 'A rule that does not reach the company, or a proposal that was never finished.',
    calculations: ['export_rules_vs_region'],
    datasets: ['agency_rules', 'federal_rules', 'lobbying'],
    temporal: 'A rule is public on its publication date and binds from its effective date.',
    matching:
      'Lobbying is tied by the client’s registered name. A rule is tied to an industry, and to a company only where its filing says so.',
    materiality: 'What the company itself says is at risk.',
    alternatives: ['Demand', 'Competition', 'Rules in other countries'],
    confounders: [
      'Trade associations lobby for all their members',
      'Many issues in one lobbying report',
    ],
    limits: [
      'Lobbying on an issue does not show influence over a rule.',
      'A rule for an industry does not apply to every company in it.',
    ],
  }),
  T('cross_congress', {
    label: 'Disclosed trades by members of Congress and company events',
    objective: 'political_regulatory',
    for: ['congressional_trading'],
    entities: ['company', 'member of Congress'],
    mechanism: [
      'A member trades',
      'The trade is disclosed up to 45 days later',
      'Company events fall around both dates',
      'The share price moves for many reasons',
    ],
    primary: ['congress_company', 'corporate_events'],
    supporting: ['company_guidance', 'price_performance'],
    contradictory: 'Returns after disclosure that are no different from the market’s.',
    calculations: [],
    datasets: ['congress', 'filings', 'prices', 'guidance'],
    temporal:
      'Returns are measured from the first session after a trade was disclosed. The trade date is shown and not used.',
    matching: 'By ticker as disclosed. A ticker that changed is not joined to the old one.',
    materiality: 'Amounts are ranges, so size is not compared.',
    alternatives: [
      'The market as a whole',
      'Results that everyone could read',
      'Trades placed by an adviser',
    ],
    confounders: ['Several members trading at once', 'Late disclosures'],
    limits: [
      'Timing does not show knowledge, intent or wrongdoing.',
      'These are not the returns any member earned.',
    ],
  }),
  T('cross_positioning', {
    label: 'Institutional positions and company results',
    objective: 'ownership',
    for: ['institutional_ownership'],
    entities: ['company', 'institutional investor'],
    mechanism: [
      'Results or outlook change',
      'Managers change their positions',
      'They report them up to 45 days after the quarter',
    ],
    primary: ['holder_positioning', 'company_financials'],
    supporting: ['estimates', 'company_guidance', 'price_performance'],
    contradictory: 'Managers in both quarters moving against the change in results.',
    calculations: ['ownership_matched', 'ownership_vs_price', 'holder_concentration'],
    datasets: ['13f', 'fundamentals', 'prices', 'guidance'],
    temporal: 'A quarter-end picture, public up to 45 days later. It is not a trade on a day.',
    matching: 'The same managers in both quarters. One that did not file again is not a seller.',
    materiality: 'A change in shares of at least 1% among the same managers.',
    alternatives: [
      'Index funds following the index',
      'The share price itself',
      'Managers entering or leaving the data',
    ],
    confounders: ['Shorts and options are not in the totals', 'Splits and share classes'],
    limits: [
      'Two quarters show a change, not a pattern.',
      'Why a manager bought or sold is not reported.',
    ],
  }),
  T('cross_geography', {
    label: 'Countries, trade rules and company exposure',
    objective: 'geopolitical_exposure',
    for: ['geographic_revenue'],
    entities: ['company', 'region', 'segment'],
    mechanism: [
      'A country is restricted or becomes unstable',
      'Sales, supply or assets there are affected',
      'Revenue or costs change',
    ],
    primary: ['revenue_geo', 'filing_facts', 'disclosures'],
    supporting: ['export_controls', 'sanctions', 'macro_series'],
    contradictory:
      'A region that is a small part of revenue, or rules that do not cover what is sold there.',
    calculations: ['export_rules_vs_region'],
    datasets: ['agency_rules', 'report_facts', 'sanctions'],
    temporal: 'Revenue by region is for a fiscal year. A rule binds from its effective date.',
    matching: 'Regions as the company names them. The Americas are not the United States.',
    materiality: 'The region’s share of revenue.',
    alternatives: ['Currency', 'Local competition', 'Demand'],
    confounders: [
      'Revenue is booked where the customer is billed',
      'Factories and suppliers are not in revenue by region',
    ],
    limits: [
      'Selling in a country is not being sanctioned there.',
      'Exposure of suppliers and factories is not known from revenue.',
    ],
  }),
  T('cross_consumer', {
    label: 'Public attention, consumers and company sales',
    objective: 'fundamentals',
    for: ['consumer_attention'],
    entities: ['company', 'brand'],
    mechanism: ['People look something up', 'Some of them buy', 'The company books sales'],
    primary: ['public_attention', 'company_financials'],
    supporting: ['company_guidance', 'macro_series', 'filing_facts'],
    contradictory: 'Attention and sales moving in opposite directions.',
    calculations: ['revenue_vs_margin'],
    datasets: ['search_interest', 'fundamentals', 'macro', 'guidance'],
    temporal:
      'Views are daily, sales quarterly. Only whole quarters are compared, with the same quarter a year before.',
    matching: 'An article is tied to a company or a brand by a reviewed list.',
    materiality: 'Several quarters in a row, not one.',
    alternatives: ['News about the company', 'Season', 'Prices rather than volumes'],
    confounders: [
      'The article list was chosen from companies known today',
      'A brand is not the whole company',
    ],
    limits: [
      'Reading about a product is not buying it.',
      'Views are of one English encyclopedia, and not by country.',
    ],
  }),
  T('cross_events', {
    label: 'Company events and prediction markets',
    objective: 'leadership',
    for: ['leadership', 'event_expectations'],
    entities: ['company', 'corporate event'],
    mechanism: [
      'An event is announced or expected',
      'It is confirmed in a filing or it is not',
      'Investors change what they expect of the company',
    ],
    primary: ['corporate_events', 'prediction_markets'],
    supporting: ['leadership_records', 'company_financials'],
    contradictory: 'A filing that settles it differently from the market.',
    calculations: [],
    datasets: ['filings', 'markets'],
    temporal:
      'A filing confirms on its date. A market price is an opinion at the time it was read.',
    matching: 'A market is tied to the company by its title. Its terms decide what it pays on.',
    materiality: 'Events the company had to report.',
    alternatives: [
      'Few people trading in the market',
      'Terms that differ from the event asked about',
    ],
    confounders: ['Prices move on rumours'],
    limits: [
      'A market price is not an established probability.',
      'A market that moved confirms nothing.',
    ],
  }),
];
export const THEME = Object.fromEntries(THEMES.map((t) => [t.id, t]));

/* The other side of a link: what a company earns, is worth or is expected to earn. */
const OUTCOME = new Set([
  'financial_statements',
  'revenue_growth',
  'profitability',
  'capital_investment',
  'balance_sheet',
  'valuation_multiples',
  'growth_expectations',
  'valuation_history',
  'price_technicals',
  'price_catalysts',
  'corporate_risk',
  'management_guidance',
  'segment_scenarios',
  'earnings_scenario',
]);
const LINKING =
  /\b(?:relat\w*|connect\w*|link\w*|between|affect\w*|impact\w*|influenc\w*|translat\w*|drive[ns]?|driving|depend\w*|expos\w*|correlat\w*|follow\w*|lead(?:s|ing)? to|reflect\w*|explain\w*|alongside|beside|against|versus|vs\.?|compar\w*|consisten\w*|match\w*|around|before|after|show(?:s|ing)? up|mean for|matter\w*|hurt\w*|help\w*|risk\w*)\b/i;
/* Capabilities recognised by what the question means by them (research-capabilities.js `byRule`), whatever dataset
   or website it names. */
const NAMED = [
  [
    'consumer_attention',
    /\b(?:search (?:interest|attention|trends?|volume)|public (?:attention|interest)|page ?views|wikipedia|consumer (?:demand|interest|attention|spending|credit)|(?:brand|product) (?:interest|popularity|buzz|awareness)|(?:people|consumers|shoppers|customers) (?:are )?(?:look\w* up|searching for|reading about|talking about|interested in|losing interest|curious)|(?:interest|popularity) (?:in|of) (?:its|the|their) (?:brands?|products?|shows?|apps?))\b/i,
  ],
  [
    'event_expectations',
    /\b(?:prediction markets?|betting markets?|polymarket|kalshi|bettors?|(?:the |market )?odds (?:of|that|on|for)|market[- ]implied (?:odds|probabilit\w+|chances?)|(?:markets?|traders) (?:are )?(?:pricing|giving|putting) .{0,30}\b(?:chance|odds|probability))\b/i,
  ],
];

/**
 * The links a question is about. It needs one side from outside the company's accounts, by the capabilities the
 * question was read to need, and either the other side or words that ask how things relate.
 * @returns {string[]} theme ids, at most two, the first leading
 */
export function crossAsks(question, { capabilities = [], ticker = null } = {}) {
  if (!ticker) return [];
  const q = String(question || '').slice(0, 700);
  const caps = new Set([...capabilities, ...NAMED.filter(([, re]) => re.test(q)).map(([c]) => c)]);
  const outcome = [...caps].some((c) => OUTCOME.has(c));
  const sides = THEMES.filter((t) => t.for.some((c) => caps.has(c)));
  if (!sides.length || !LINKING.test(q)) return [];
  /* One dataset and no other side is that dataset's own answer. */
  if (
    !outcome &&
    sides.length < 2 &&
    !/\b(?:results?|revenue|sales|earnings|business|share price|stock|company|financ\w+|events?|profit\w*|margins?)\b/i.test(
      q,
    )
  )
    return [];
  return sides.slice(0, 2).map((t) => t.id);
}
