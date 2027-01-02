/**
 * Research capabilities that can be combined (Dec 28 2026).
 *
 * A method (engine/methodologies.js) answers one kind of question. An unfamiliar question often
 * needs parts of several: "Is the market underestimating the risks of Microsoft's AI spending?"
 * is capital spending, margins, cash flow, expectations and risk together. Each entry here is one
 * such part, small enough to combine. The planner picks the parts a question needs
 * (engine/compose-plan.js) and reads each source once, whichever parts asked for it.
 *
 *   describes   what the capability establishes, in financial terms. These sentences are what an
 *               unfamiliar question is compared with (semantic/capability-match.js). They define
 *               the concept; they are not example questions and hold no figures of speech.
 *   objective   the research objective it serves (semantic/research-intent.js)
 *   required    sources without which it says nothing
 *   context     sources that help to interpret it
 *   leading     sources that can move first and prove nothing alone
 *   calculates  figures worked out from the records, by code
 *   builds      other capabilities whose result it needs to be interpreted
 *   views       panel views that can draw it (presentation/panel-components.js)
 *   forward     its result rests on assumptions (scenario/). It is chosen by rules (scenario/ask.js) and
 *               not by meaning, so it has no description to match
 *   byRule      it is recognised by words for its meaning, not by a description. `establishes` says what it shows
 *   gap         a limit of the capability itself; `available: false` when nothing here does it
 *
 * Maturity, plan restrictions and data dependencies are derived from the registries that run the
 * research (contractOf), never stated twice, so an unproven capability cannot be listed as proven.
 *
 * Pure. Tested in scripts/check-sonar-capabilities.mjs.
 */
import { maturityOf } from './maturity.js';

export const RESEARCH_CAPABILITIES_VERSION = 'research-capabilities-v1';

const C = (id, label, objective, describes, x = {}) => ({
  id,
  label,
  objective,
  describes,
  entities: ['company'],
  required: [],
  context: [],
  leading: [],
  calculates: [],
  builds: [],
  views: [],
  gap: null,
  available: true,
  forward: false,
  ...x,
});
/* One forward-looking method. `run`: its id in scenario/ask.js. */
const FWD = (id, label, objective, run, required, x = {}) =>
  C(id, label, objective, [], { required, forward: true, run, ...x });

export const RESEARCH_CAPABILITIES = [
  C(
    'financial_statements',
    'Financial statement analysis',
    'fundamentals',
    [
      'the overall financial condition and quality of a business from its reported accounts',
      'whether a company is a strong, well-run business that makes money',
    ],
    {
      required: ['company_financials'],
      context: ['sec_filings', 'peer_financials'],
      calculates: ['growth by period', 'margins'],
      views: ['results', 'revenueYears'],
    },
  ),
  C(
    'revenue_growth',
    'Revenue growth',
    'fundamentals',
    [
      'how fast a company is growing its sales and whether demand is accelerating or slowing',
      'which products or business segments drive revenue growth',
    ],
    {
      required: ['company_financials', 'product_segments'],
      context: ['estimates', 'peer_financials'],
      calculates: ['revenue change by year and quarter', 'segment share and growth'],
      views: ['revenueYears', 'segments'],
    },
  ),
  C(
    'profitability',
    'Profitability and margins',
    'fundamentals',
    [
      'how much profit a company keeps from its sales, and whether margins are rising or falling',
      'cost control, pricing power and operating efficiency',
    ],
    {
      required: ['company_financials'],
      context: ['peer_financials', 'product_segments'],
      calculates: ['gross margin', 'operating margin'],
      views: ['results', 'peerMargins'],
    },
  ),
  C(
    'capital_investment',
    'Capital investment and cash flow',
    'fundamentals',
    [
      'how much a company spends on capital investment and infrastructure, and whether the spending pays off',
      'free cash flow after capital expenditure, and whether investment exceeds the cash a business generates',
    ],
    {
      required: ['capex_monetization', 'company_financials'],
      context: ['disclosures', 'peer_financials', 'product_segments', 'hyperscaler_capex'],
      calculates: ['free cash flow', 'capital spending over revenue and operating cash flow'],
      builds: ['profitability'],
      views: ['cashAndCapex', 'results'],
    },
  ),
  C(
    'balance_sheet',
    'Balance sheet strength',
    'fundamentals',
    [
      'a company’s debt, cash, liabilities and ability to pay what it owes',
      'solvency, leverage and the risk that a company runs short of money',
    ],
    {
      required: ['balance_sheet'],
      context: ['company_financials', 'sec_filings'],
      calculates: ['cash less reported debt', 'liabilities over assets'],
      views: ['balance'],
      gap: 'Debt is the borrowing the filing tags. Leases and maturities by year are not read.',
    },
  ),
  C(
    'valuation_multiples',
    'Comparative valuation',
    'valuation',
    [
      'whether a share price is high or low relative to earnings, sales and cash flow',
      'how a company’s valuation compares with similar companies and whether an investor would be overpaying',
      'whether a stock is attractive to investors who look for a low price relative to worth',
    ],
    {
      required: ['estimates', 'market_snapshot', 'peer_financials'],
      context: ['company_financials', 'analysts'],
      calculates: ['price to earnings, sales and EBITDA'],
      builds: ['growth_expectations'],
      views: ['multiples', 'peerGrowth'],
    },
  ),
  C(
    'growth_expectations',
    'What the price already expects',
    'valuation',
    [
      'how much future growth investors have already built into the current share price',
      'whether good results are fully reflected in the stock and expectations are too optimistic or too pessimistic',
    ],
    {
      required: ['estimates', 'market_snapshot'],
      context: ['analysts', 'company_financials', 'peer_financials'],
      calculates: ['price over expected earnings'],
      views: ['multiples', 'peerGrowth'],
    },
  ),
  C(
    'valuation_history',
    'Historical valuation',
    'valuation',
    ['how a company’s valuation multiple today compares with its own past range'],
    {
      required: ['estimates', 'price_performance'],
      depth: 'deep',
      gap: 'Past multiples are built only in a deep run (the valuation model). A standard run has today’s multiples.',
    },
  ),
  C(
    'price_technicals',
    'Technical analysis',
    'technical',
    [
      'the trend, momentum and turning points of a stock price read from its chart',
      'whether a falling share price has stabilized, stopped declining or is likely to find buyers at a level',
      'whether a stock has risen too fast or lost momentum',
    ],
    {
      required: ['price_performance'],
      context: ['market_snapshot'],
      calculates: ['moving averages', 'RSI', 'MACD', 'realized volatility'],
      views: ['returns'],
    },
  ),
  C(
    'price_catalysts',
    'Price catalysts',
    'price_move',
    [
      'the event, news or announcement that caused a stock price to rise or fall',
      'the reason a share price moved sharply on particular days',
    ],
    {
      required: ['price_performance', 'news'],
      context: ['corporate_events', 'market_snapshot', 'estimates', 'sec_filings'],
      calculates: ['the recent move and its dates', 'reaction beside the market on event days'],
      views: ['returns'],
      gap: 'Daily closes only: a move inside one session is not seen.',
    },
  ),
  C(
    'corporate_risk',
    'Company risk',
    'company_risk',
    [
      'the threats, weaknesses and problems that could damage a company or its shareholders',
      'the negative case against owning a stock and what could go wrong with the business',
    ],
    {
      required: ['disclosures', 'company_financials'],
      context: ['revenue_geo', 'estimates', 'export_controls', 'corporate_events', 'news'],
      calculates: ['largest segment and region as a share of revenue'],
      builds: ['growth_expectations'],
      views: ['segments', 'regions', 'filingPassages'],
    },
  ),
  C(
    'leadership',
    'Leadership and succession',
    'leadership',
    [
      'who runs a company, its chief executive and senior management',
      'what happens to a company when its founder or chief executive leaves, and who takes over',
      'how much a company depends on one person',
    ],
    {
      required: ['leadership_records'],
      context: ['corporate_events', 'news', 'sec_filings'],
      leading: ['prediction_markets'],
      views: ['leadershipRecords'],
      gap: 'Officer titles come from insider filings, so an officer who has not traded since October 2026 may be missing.',
    },
  ),
  C(
    'competitive_position',
    'Competitive position',
    'fundamentals',
    [
      'how a company compares with its rivals and whether it is gaining or losing market position',
      'whether a company must keep spending to stay ahead of competitors',
    ],
    {
      required: ['peer_financials'],
      context: ['competitive_products', 'product_segments', 'news'],
      calculates: ['growth and margin beside peers'],
      views: ['peerGrowth', 'peerMargins'],
      gap: 'Peers are compared on reported results. Market share is not in the data.',
    },
  ),
  C(
    'geographic_revenue',
    'Geographic revenue exposure',
    'geopolitical_exposure',
    [
      'which countries and regions a company earns its revenue from',
      'how much of a company’s business is domestic and how much is international',
      'a company’s exposure to foreign markets, tariffs, trade restrictions and conflict',
    ],
    {
      required: ['revenue_geo'],
      context: ['disclosures', 'export_controls', 'sanctions', 'news'],
      calculates: ['share of revenue by reported region'],
      views: ['regions', 'regionShare'],
      gap: 'Regions are the company’s own and are often wider than a country.',
    },
  ),
  C(
    'government_dependency',
    'Government revenue dependency',
    'government_dependency',
    [
      'how much a company relies on government customers and public spending',
      'what cuts to federal budgets would do to a company that sells to the government',
    ],
    {
      required: ['contracts_profile', 'company_financials'],
      context: ['disclosures', 'news'],
      calculates: ['obligations by fiscal year', 'share of the largest agency'],
      views: ['contractYears', 'contractFacts', 'agencies'],
      gap: 'Obligations are not recognized revenue, and subcontracts are not included.',
    },
  ),
  C(
    'federal_procurement',
    'Federal procurement by company',
    'government_dependency',
    [
      'which listed companies receive the most federal contract money and lean on government spending the most',
    ],
    {
      entities: ['market', 'industry'],
      required: ['contractor_exposure'],
      context: ['news'],
      calculates: ['obligations beside revenue for the same year'],
      views: ['contractorExposure'],
      gap: 'Listed companies matched to a ticker only. Obligations beside revenue is a guide to size, not a revenue share.',
    },
  ),
  C(
    'lobbying',
    'Lobbying activity',
    'political_regulatory',
    ['how much a company spends to lobby the federal government and on which issues'],
    {
      required: ['lobbying_company'],
      context: ['federal_rules', 'news'],
      calculates: ['spend by year'],
      views: ['lobbyingYears'],
      gap: 'Spending does not show influence.',
    },
  ),
  C(
    'institutional_ownership',
    'Institutional ownership',
    'ownership',
    ['which large funds and institutions own a stock and whether they are adding or reducing'],
    {
      required: ['institutional_13f'],
      context: ['sec_filings', 'news'],
      calculates: ['change in reported shares by quarter'],
      views: ['holders', 'holderFacts', 'holderTrend'],
      gap: 'Quarter-end long positions, filed up to 45 days later.',
    },
  ),
  C(
    'congressional_trading',
    'Congressional trading',
    'political_regulatory',
    ['stock trades that members of Congress disclosed'],
    {
      required: ['congress_company'],
      calculates: ['purchases and sales by month'],
      views: ['congressMonths', 'congressFacts'],
      gap: 'Disclosed up to 45 days late and as ranges.',
    },
  ),
  C(
    'regulatory_exposure',
    'Regulatory exposure',
    'political_regulatory',
    [
      'new laws, regulation, antitrust cases and government investigations that could affect a company',
    ],
    {
      required: ['news', 'sec_filings'],
      context: ['federal_rules', 'lobbying_company', 'disclosures', 'corporate_events'],
      views: ['filingPassages'],
      gap: 'Rules are tagged by sector. Court cases are read only from filings and news.',
    },
  ),
  C(
    'macro',
    'Macroeconomic analysis',
    'macro',
    [
      'the state of the economy: inflation, interest rates, employment, growth and recession',
      'what a central bank is likely to do with interest rates',
    ],
    {
      entities: ['economy', 'country'],
      required: ['macro_series'],
      context: ['macro_country', 'news'],
    },
  ),
  C(
    'strategy_test',
    'Testing a trading rule',
    'quant_strategy',
    ['testing a rule for buying and selling on historical prices'],
    {
      entities: ['any'],
      available: false,
      gap: 'Sonar can test following a member of Congress’s disclosed purchases. It does not test price rules.',
    },
  ),
  C(
    'portfolio_concentration',
    'Portfolio concentration',
    'portfolio_diversification',
    [
      'whether an investor’s own holdings are spread out or depend on a few positions or one sector',
    ],
    { entities: ['portfolio'], portfolio: 'sector_concentration' },
  ),
  C(
    'portfolio_risk',
    'Portfolio risk attribution',
    'portfolio_risk',
    ['which of an investor’s own holdings account for the risk and volatility of the portfolio'],
    { entities: ['portfolio'], portfolio: 'risk_contribution' },
  ),
  C(
    'portfolio_benchmark',
    'Portfolio benchmarking',
    'portfolio_performance',
    ['how an investor’s own portfolio has performed compared with the market'],
    { entities: ['portfolio'], portfolio: 'benchmark' },
  ),
  C(
    'scenario',
    'Scenario analysis',
    'scenario_analysis',
    ['what an investor’s own portfolio might lose in a market fall or an economic shock'],
    { entities: ['portfolio'], portfolio: 'stress_test' },
  ),
  FWD(
    'reverse_valuation',
    'What the price needs',
    'valuation',
    'reverse_dcf',
    ['company_financials', 'estimates'],
    {
      calculates: ['growth, margin or discount rate at which a model equals the price'],
      builds: ['growth_expectations'],
      gap: 'The full cash flow model runs in deep research. A standard run works from earnings a share.',
    },
  ),
  /* Recognised by rule, so what every question is compared with stays as it was calibrated. */
  C('valuation_assessment', 'What it may be worth', 'valuation', [], {
    byRule: true,
    forward: true,
    run: 'valuation_case',
    establishes:
      'Whether the market value is above or below what cash flow cases, peers and today’s profit give',
    required: ['estimates', 'market_snapshot'],
    context: ['company_financials', 'peer_financials', 'sec_filings'],
    calculates: [
      'multiples, three cash flow cases, a sensitivity table and what today’s price would need',
    ],
    builds: ['growth_expectations'],
    gap: 'Parts of a company are not valued one by one, and a property trust has multiples only.',
  }),
  C('commodity_shocks', 'What events did to commodity prices', 'macro', [], {
    byRule: true,
    forward: true,
    run: 'commodity_shocks',
    entities: ['economy'],
    establishes:
      'How commodity prices moved around dated wars, sanctions, trade bans and recessions, and how closely markets move together',
    required: ['macro_series'],
    context: ['commodity_series', 'news'],
    calculates: [
      'changes from the month before each event, the same months in other markets, and correlations of monthly changes',
    ],
    gap: 'It describes what prices did. It does not separate the event from everything else that month.',
  }),
  FWD(
    'valuation_sensitivity',
    'Value across two assumptions',
    'valuation',
    'sensitivity_matrix',
    ['company_financials', 'estimates'],
    { calculates: ['value for each pair of two assumptions'] },
  ),
  FWD(
    'earnings_scenario',
    'Earnings scenarios',
    'fundamentals',
    'earnings_scenarios',
    ['company_financials', 'estimates', 'capex_monetization'],
    {
      calculates: ['revenue, earnings a share and free cash flow under stated assumptions'],
      gap: 'Tax, interest and other lines below operating income keep last year’s share.',
    },
  ),
  FWD(
    'break_even',
    'Break-even points',
    'fundamentals',
    'break_even',
    ['company_financials', 'capex_monetization', 'balance_sheet'],
    { calculates: ['how far one figure can move before a stated condition is reached'] },
  ),
  FWD(
    'capital_allocation',
    'Uses of cash compared',
    'fundamentals',
    'capital_allocation',
    ['company_financials', 'capex_monetization', 'balance_sheet', 'estimates'],
    {
      calculates: ['earnings a share, cash and debt after each use of the same amount'],
      gap: 'Accounting effects only. What an acquisition or an investment would earn is not assumed.',
    },
  ),
  FWD(
    'thesis_conditions',
    'Conditions behind a view',
    'company_risk',
    'thesis_conditions',
    ['company_financials', 'capex_monetization', 'estimates'],
    {
      context: ['balance_sheet'],
      calculates: ['each condition against the latest reported figure'],
    },
  ),
  FWD(
    'factor_sensitivity',
    'Sensitivity to rates, the dollar and oil',
    'technical',
    'factor_sensitivity',
    ['price_performance'],
    {
      calculates: ['change in the share price beside each series, with its error'],
      gap: 'Past windows of six months to five years. They do not show a cause.',
    },
  ),
  FWD(
    'management_guidance',
    'Management guidance and results',
    'fundamentals',
    'guidance_history',
    ['company_financials', 'capex_monetization'],
    {
      context: ['corporate_events'],
      calculates: ['the company’s own outlook, how it changed, and the result beside it'],
      gap: 'Numbers in results releases only. Guidance given on a call is not read.',
    },
  ),
  FWD(
    'debt_maturity',
    'Debt, repayments and refinancing',
    'fundamentals',
    'debt_schedule',
    ['company_financials', 'balance_sheet'],
    {
      calculates: ['added interest as each year’s repayments are borrowed again'],
      gap: 'Only what the company tags in its report. Rates on single bonds are not read.',
    },
  ),
  FWD(
    'segment_scenarios',
    'Results by segment',
    'fundamentals',
    'segments',
    ['company_financials', 'product_segments'],
    {
      calculates: ['segment growth and margin, and company results if one segment changes'],
      gap: 'One report at a time, because segment definitions change.',
    },
  ),
  FWD(
    'company_comparison',
    'The same scenario for several companies',
    'fundamentals',
    'compare_companies',
    ['company_financials', 'balance_sheet', 'estimates', 'capex_monetization'],
    {
      calculates: ['each company under one shared set of assumptions'],
      gap: 'Up to three companies in a standard run and five in a deep one.',
    },
  ),
  FWD(
    'conditional_return',
    'Price then, value today and return',
    'valuation',
    'conditional_return',
    ['company_financials', 'estimates', 'capex_monetization'],
    { calculates: ['a conditional price, its present value, price return and total return'] },
  ),
  /* Two datasets with a meaning of their own. They are recognised by rule (cross/themes.js NAMED): a description
     here would change what every question is compared with, and that needs a new calibration first. */
  C('consumer_attention', 'Public attention', 'fundamentals', [], {
    byRule: true,
    establishes:
      'How much the public looks up or reads about a company, its brands or its products over time',
    required: ['public_attention'],
    context: ['company_financials'],
    calculates: ['views against a year before'],
    gap: 'Attention is not purchases, and only reviewed articles are counted.',
  }),
  C('event_expectations', 'What prediction markets price', 'leadership', [], {
    byRule: true,
    establishes: 'The odds that traders in a prediction market give to a future event',
    entities: ['company', 'market'],
    required: ['prediction_markets'],
    context: ['corporate_events'],
    gap: 'A price on thin trading is not a probability anyone has checked.',
  }),
  /* Dec 31 2026: recognised by rule for the same reason. */
  C('insider_trading', 'Trades by company insiders', 'ownership', [], {
    byRule: true,
    establishes: 'What officers and directors bought and sold on the market',
    entities: ['company', 'officer or director'],
    required: ['insider_trades'],
    context: ['corporate_events'],
    gap: 'Whether a sale was on a trading plan is not stored.',
  }),
  C('executive_compensation', 'Executive pay', 'leadership', [], {
    byRule: true,
    establishes: 'What the chief executive was paid, and the return to shareholders beside it',
    required: ['executive_pay'],
    context: ['company_financials'],
    gap: 'The targets behind the pay are not stored.',
  }),
  C('large_stakes', 'Holders of more than 5%', 'ownership', [], {
    byRule: true,
    establishes: 'Who filed as a holder of more than 5%, and the purpose they stated',
    entities: ['company', 'investor'],
    required: ['activist_stakes'],
    context: ['corporate_events'],
    gap: 'The first day above 5% can be days before the filing.',
  }),
  C('fund_exposure', 'Funds that hold a company', 'ownership', [], {
    byRule: true,
    establishes: 'Which tracked funds hold a company, and at what weight',
    entities: ['company', 'fund'],
    required: ['fund_holdings'],
    context: ['holder_positioning'],
    gap: 'Only the funds tracked, from reports up to two months old.',
  }),
  /* Phase VII: links between datasets (cross/themes.js). Each is found from the capabilities a question was read
     to need, so these have no description of their own to match. */
  FWD(
    'link_procurement',
    'Government spending and company results',
    'government_dependency',
    'cross_procurement',
    ['contracts_profile', 'company_financials', 'disclosures', 'capex_monetization'],
    {
      calculates: ['federal commitments by year beside later company growth'],
      gap: 'The day an award became public is not stored for older ones.',
    },
  ),
  FWD(
    'link_regulation',
    'Rules, lobbying and company exposure',
    'political_regulatory',
    'cross_regulation',
    ['federal_rules', 'lobbying_profile', 'disclosures', 'company_financials'],
    {
      context: ['export_controls', 'revenue_geo'],
      gap: 'Whether a rule applies to a company is known only where its own filing says so.',
    },
  ),
  FWD(
    'link_congress',
    'Disclosed trades and company events',
    'political_regulatory',
    'cross_congress',
    ['congress_company', 'corporate_events', 'company_financials'],
    {
      calculates: ['returns against the market from the first session after a disclosure'],
      gap: 'One company at a time, which describes and tests nothing.',
    },
  ),
  FWD(
    'link_positioning',
    'Institutional positions and company results',
    'ownership',
    'cross_positioning',
    ['holder_positioning', 'company_financials'],
    {
      context: ['estimates'],
      gap: 'Two quarters of the same managers. A pattern needs eight or more.',
    },
  ),
  FWD(
    'link_geography',
    'Countries, trade rules and company exposure',
    'geopolitical_exposure',
    'cross_geography',
    ['revenue_geo', 'export_controls', 'disclosures', 'company_financials'],
    {
      context: ['sanctions', 'macro_series'],
      calculates: ['company revenue if one region fell'],
      gap: 'Factories and suppliers by country are not known.',
    },
  ),
  FWD(
    'link_consumer',
    'Public attention, consumers and company sales',
    'fundamentals',
    'cross_consumer',
    ['public_attention', 'company_financials'],
    {
      context: ['macro_series', 'consumer_spending'],
      calculates: [
        'page views and sales, each against a year before',
        'company sales beside all US stores of its kind',
      ],
      gap: 'Page views need a reviewed article, and store sales an industry code for a kind of store.',
    },
  ),
  FWD(
    'link_events',
    'Company events and prediction markets',
    'leadership',
    'cross_events',
    ['corporate_events', 'prediction_markets'],
    {
      context: ['leadership_records'],
      gap: 'A market price is an opinion on that market’s terms.',
    },
  ),
  FWD(
    'link_insider',
    'Trades by company insiders, events and results',
    'ownership',
    'cross_insider',
    ['insider_trades', 'corporate_events', 'company_financials'],
    {
      calculates: ['returns against the market from the first session after a filing'],
      gap: 'Forms are stored from September 2026 only, so few companies have enough for a test.',
    },
  ),
  FWD(
    'link_pay',
    'Executive pay, profit and shareholder return',
    'leadership',
    'cross_pay',
    ['executive_pay', 'company_financials'],
    {
      context: ['corporate_events'],
      calculates: ['pay by year beside net income and shareholder return'],
      gap: 'Five years at most, and not the targets behind the pay.',
    },
  ),
  FWD(
    'link_activist',
    'Large holders and what the company did next',
    'ownership',
    'cross_activist',
    ['activist_stakes', 'corporate_events', 'company_financials'],
    {
      calculates: ['return against the market since the first Schedule 13D on file'],
      gap: 'What a holder asked for in private is not known.',
    },
  ),
  FWD('link_funds', 'Funds that hold the company', 'ownership', 'cross_funds', ['fund_holdings'], {
    context: ['holder_positioning'],
    calculates: ['the effect of a move in the shares on each fund'],
    gap: 'Only the funds tracked, from reports up to two months old.',
  }),
  /* Phase VII-B: research on a group of companies (universe/). Read in batches, so they plan no source of their own. */
  FWD(
    'universe_comparison',
    'Companies side by side',
    'fundamentals',
    'universe_comparison',
    ['company_financials'],
    {
      entities: ['company', 'market'],
      calculates: ['the same reported figures for each company'],
      gap: 'Last fiscal year only. Years do not end together.',
    },
  ),
  FWD(
    'industry_statistics',
    'An industry or sector as a whole',
    'fundamentals',
    'universe_statistics',
    ['company_financials'],
    {
      entities: ['company', 'market'],
      calculates: ['the middle company, all added together, and the middle half'],
      gap: 'No market values are stored for a group, so nothing is weighted by them.',
    },
  ),
  FWD(
    'group_quarters',
    'Newest quarter of several companies',
    'fundamentals',
    'universe_quarters',
    ['company_financials'],
    {
      entities: ['company', 'market'],
      calculates: [
        'growth on the same quarter a year before',
        'the change in that growth',
        'twelve months to the newest quarter',
      ],
      gap: 'Many companies do not file a fourth quarter on its own.',
    },
  ),
  FWD(
    'group_valuation',
    'Price against results of several companies',
    'valuation',
    'universe_valuation',
    ['company_financials', 'price_performance'],
    {
      entities: ['company', 'market'],
      calculates: ['price to sales and to earnings over the last twelve months'],
      gap: 'Only companies with a stored price and one share count. No forecasts.',
    },
  ),
  FWD(
    'group_relationship',
    'Whether two figures go together across companies',
    'fundamentals',
    'universe_relationship',
    ['company_financials'],
    {
      entities: ['company', 'market'],
      calculates: ['a rank correlation over the companies read, with its range'],
      gap: 'One year of companies listed today. It predicts nothing.',
    },
  ),
  FWD(
    'financial_divergence',
    'Figures that moved apart',
    'fundamentals',
    'financial_divergence',
    ['company_financials'],
    {
      entities: ['company', 'market'],
      calculates: ['pairs of related figures over the same two years'],
      gap: 'It shows that they moved apart, not why.',
    },
  ),
  FWD(
    'shared_dependencies',
    'What several companies depend on',
    'company_risk',
    'shared_dependencies',
    ['disclosures', 'company_financials'],
    {
      entities: ['company', 'market'],
      calculates: ['companies tied to one agency, customer or rule, by a record for each'],
      gap: 'Suppliers and customers that filings do not name are unknown.',
    },
  ),
  FWD(
    'research_discovery',
    'What to look into next',
    'company_risk',
    'research_discovery',
    ['company_financials'],
    {
      entities: ['company', 'market'],
      calculates: ['comparisons that crossed a line set beforehand'],
      gap: 'It finds what the stored data can show, and nothing outside it.',
    },
  ),
];
export const RESEARCH_CAPABILITY = Object.fromEntries(RESEARCH_CAPABILITIES.map((c) => [c.id, c]));

/* What each objective starts from when only the objective is known. The first leads. */
export const DEFAULTS = {
  fundamentals: ['financial_statements', 'profitability'],
  valuation: ['valuation_multiples', 'growth_expectations'],
  technical: ['price_technicals'],
  price_move: ['price_catalysts'],
  government_dependency: ['government_dependency'],
  ownership: ['institutional_ownership'],
  political_regulatory: ['lobbying', 'congressional_trading', 'regulatory_exposure'],
  geopolitical_exposure: ['geographic_revenue'],
  leadership: ['leadership'],
  company_risk: ['corporate_risk'],
  macro: ['macro'],
  quant_strategy: ['strategy_test'],
};

/* Several datasets read together for one question. Not a source of its own: the pairs that may be
   compared, and what each can never show, are in pairs.js. */
export const CROSS_DATASET = {
  id: 'cross_dataset',
  label: 'Cross-dataset evidence',
  rule: 'Two datasets naming one company is not a relationship. Only a listed pair is compared, and moving together is not a cause.',
};

/** Plan restriction and proof of a capability, read from the registries that own them. */
export function contractOf(id, { sourceDataset = {}, sources = {} } = {}) {
  const c = RESEARCH_CAPABILITY[id];
  if (!c) return null;
  const all = [...new Set([...c.required, ...c.context, ...c.leading])];
  const proofs = c.portfolio
    ? [maturityOf({ id: `portfolio:${c.portfolio}`, kind: 'portfolio' })]
    : c.required.map((s) => maturityOf({ id: s, kind: 'source' }));
  const level = c.available && proofs.length ? Math.min(...proofs.map((m) => m.level)) : 0;
  return {
    id: c.id,
    label: c.label,
    objective: c.objective,
    inputs: c.portfolio
      ? ['holdings']
      : [...new Set(c.required.flatMap((s) => sources[s]?.needs || []))],
    entities: c.entities,
    evidence: { required: c.required, context: c.context, leading: c.leading },
    calculations: c.calculates,
    dependencies: all,
    restrictions: [...new Set(c.required.map((s) => sourceDataset[s]).filter(Boolean))],
    output: ['findings', 'figures', 'evidence', 'limitations'],
    views: c.views,
    limitation: c.gap,
    state: !c.available ? 'unavailable' : level >= 2 && !c.gap ? 'available' : 'partial',
    maturity: level,
  };
}
