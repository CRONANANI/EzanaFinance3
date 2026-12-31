/**
 * Sonar research engine: research domains, evidence sources and the default
 * retrieval configuration (Nov 2026, engine v3).
 *
 * A DOMAIN is a kind of question (lobbying, congressional trading,
 * institutional ownership, geopolitical exposure...). A SOURCE is one evidence
 * producer (a Supabase dataset read, a market data call, a retriever). The
 * retrieval CONFIG is a versioned matrix of domain x source weights: how
 * useful a source is for a domain. The planner multiplies a query's domain
 * scores by these weights to decide which sources run, how much capacity
 * each gets, and which are excluded.
 *
 * The config here is v1, the code default. Recalibration (recalibrate.js)
 * proposes new versions from telemetry and evaluation; an approved version
 * is stored in sonar_engine_configs and loaded by config-store.js. A version
 * is never promoted without passing the benchmark gate.
 *
 * Pure data and pure functions. Client-safe.
 */

/** Research domains, with the cues that activate them. Cues are a prior, not
    the decision: the planner combines them with the understood intent and
    entities. */
export const DOMAINS = {
  company: { label: 'Company intelligence', cues: [] },
  politician: { label: 'Politician intelligence', cues: [] },
  country: {
    label: 'Country intelligence',
    cues: [/\b(econom(y|ies)|gdp|growth|recession|inflation|outlook)\b/i],
  },
  industry: {
    label: 'Industry intelligence',
    cues: [/\b(industry|industries|sector|value chain|supply chain|manufacturers?|makers?)\b/i],
  },
  sector: { label: 'Sector screen', cues: [] },
  lobbying: {
    label: 'Lobbying and influence',
    cues: [/\b(lobby\w*|lobbyists?|influence|lda|registrants?|trade associations?)\b/i],
  },
  congress_trading: {
    label: 'Congressional trading',
    cues: [
      /\b(congress(?:ional|man|woman|men|women)?|lawmakers?|politicians?|senators?|representatives|members of (?:the )?(?:house|senate|congress)|stock act)\b/i,
    ],
  },
  contracts: {
    label: 'Government contracts',
    cues: [
      /\b(contracts?|contractors?|awards?|awarded|pentagon|dod|procurement|federal spending|government spending)\b/i,
      /* Nov 28 2026: "How dependent is Palantir on government revenue?" never planned the
         contract sources: no cue matched, and at standard depth the task cap cut them. */
      /\b(?:government|federal|public[- ]sector)\s+(?:revenue|business|customers?|clients?|sales|dependen\w*|exposure|work|agencies)\b|\bdependen\w* on (?:the )?(?:u\.?s\.? )?(?:government|pentagon|federal)\b/i,
    ],
  },
  institutional: {
    label: 'Institutional ownership',
    cues: [
      /\b(institutional|institutions|13f|hedge funds?|asset managers?|holders?|holdings|ownership|accumulat\w*|positions in)\b/i,
      /* Nov 28 2026: "stocks Pelosi owns that are most owned by investment firms" planned the
         politician's dossier only, never the 13F holdings the ranking needs. */
      /\b(investment (?:firms?|managers?|companies)|fund managers?|money managers?|(?:most |widely )?owned by (?:funds|firms|institutions|investors|managers))\b/i,
    ],
  },
  geopolitics: {
    label: 'Geopolitical and sanctions exposure',
    cues: [
      /\b(sanction\w*|ofac|export controls?|embargo\w*|tensions?|conflict|war|invasion|blockade|tariffs?|geopolitic\w*|escalat\w*|disruption)\b/i,
    ],
  },
  company_financials: {
    label: 'Company financials and exposure',
    cues: [
      /\b(revenue|sales|earnings|margins?|financially|exposed|exposure|dependence|dependent|guidance|capex|spending)\b/i,
      /* Nov 28 2026: "Give me a fundamental analysis of Apple" and "Run a DCF on Microsoft"
         planned only news and editorial: none of their words cued the financial sources. */
      /\b(fundamentals?|fundamental analysis|financial (?:health|position|strength|statements?|condition)|balance sheet|cash flows?|free cash flow|profitab\w*|valuation|dcf|discounted cash flow|intrinsic value|fair value|p\/e|price[- ]to[- ]earnings)\b/i,
    ],
  },
  market_performance: {
    label: 'Market performance',
    cues: [
      /\b(performance|performing|returns?|rall\w*|sell-?off|price action|outperform\w*|best|worst|gainers|losers)\b/i,
    ],
  },
  analyst_views: {
    label: 'Analyst expectations',
    cues: [
      /\b(analysts?|price targets?|ratings?|upgrades?|downgrades?|consensus|expectations?)\b/i,
      /* A valuation reads consensus estimates (the DCF's forecast inputs). */
      /\b(valuation|dcf|discounted cash flow|intrinsic value|fair value|undervalued|overvalued)\b/i,
    ],
  },
  commodity: {
    label: 'Commodity markets',
    cues: [
      /\b(copper|oil|crude|brent|gold|silver|natural gas|lithium|uranium|wheat|corn|soybeans|coffee|cocoa|sugar|aluminum|platinum|palladium|commodit\w*)\b/i,
      /* Macro catalogue cues (energy, food, metals): src/lib/sonar/macro/catalog.js. */
      /\b(lng|iron ore|nickel|zinc|coal|fertili[sz]ers?|urea|potash|rice|maize|palm oil|food prices?|energy prices?|metals?|barrels?|opec|refiner\w*)\b/i,
    ],
  },
  macro: {
    label: 'Macroeconomic context',
    cues: [
      /\b(interest rates?|fed|federal reserve|inflation|gdp|recession|dollar|china demand|global growth)\b/i,
      /* Macro catalogue cues (rates, currency, credit, trade, energy, food). */
      /\b(policy rates?|central banks?|monetary policy|exchange rates?|currenc\w*|devaluat\w*|depreciat\w*|credit gap|household debt|debt service|house prices|housing market|current account|balance of payments|trade balance|exports|imports|remittances?|external debt|reserves|unemployment|cpi|energy (security|supply|imports)|gas (supply|imports|cut ?off)|food (prices|security)|geopolitical risk|uncertainty)\b/i,
    ],
  },
  prediction: {
    label: 'Prediction markets',
    cues: [/\b(odds|probability|chance|likely|will .+ (?:happen|pass|win))\b/i],
  },
  ipo: {
    label: 'IPO intelligence',
    cues: [/\b(ipo|initial public offering|listing|went public|go public)\b/i],
  },
  competition: {
    label: 'Competitive landscape',
    cues: [/\b(competit\w*|rivals?|market share|peers?|custom silicon|substitut\w*)\b/i],
  },
  /* Dec 27 2026: datasets that had a page but no source (native-datasets.js). */
  regulation: {
    label: 'Federal rulemaking',
    cues: [
      /\b(federal register|rule-?making|(?:federal|proposed|final|epa|fda|sec|fcc|ftc|agency) (?:\w+ )?(?:rules?|regulations?|rulings?)|federal regulators?)\b/i,
    ],
  },
  attention: {
    label: 'Public attention',
    cues: [/\b(wikipedia|search interest|page ?views|(?:public|online|consumer) attention)\b/i],
  },
  campaign_finance: {
    label: 'Campaign finance',
    cues: [
      /\b(campaign (?:finance|money|funds?|cash|contributions?|donations?|spending)|(?:political|campaign) (?:fundraising|donors?)|super pacs?|pac money|political action committees?|outside (?:spending|money)|raised the most (?:campaign )?money)\b/i,
    ],
  },
  /* Dec 31 2026: live datasets a research answer could not reach (live-datasets.js). Each cue
     names what the dataset records, so a question about its topic in general is left alone. */
  shipping: {
    label: 'Ship traffic and freight',
    cues: [
      /\b(ship(?:ping)? (?:traffic|transits?|volumes?|activity)|port (?:calls?|congestion|activity|traffic|volumes?)|busiest ports?|ports? (?:is|are) (?:the )?busiest|chokepoints?|choke points?|maritime traffic|vessels?|freight (?:index|volumes?|shipments|rates)|container (?:traffic|ships?)|tanker (?:traffic|transits?))\b/i,
      /\b(?:strait of \w+|suez|panama canal|bab[- ]el[- ]mandeb|bosporus|hormuz|malacca)\b/i,
      /\bships? (?:are |is )?(?:passing|crossing|going|moving|transit\w*)\b/i,
    ],
  },
  conflict: {
    label: 'Armed conflict records',
    cues: [
      /\b(armed conflicts?|(?:conflict|war|battle|combat) (?:deaths?|casualties|fatalities)|deadliest (?:wars?|conflicts?)|(?:active|ongoing|current) (?:wars?|conflicts?)|organi[sz]ed violence|killed in (?:the )?(?:war|conflict|fighting)\w*|countries (?:are )?at war|most violent countries)\b/i,
    ],
  },
  crowd: {
    label: 'Crowd forecasts',
    cues: [
      /\b(crowd[- ]?forecasts?|crowd[- ]?sourced (?:forecasts?|predictions?)|forecasters?|manifold|play[- ]money|wisdom of (?:the )?crowds?)\b/i,
    ],
  },
  fund_holdings: {
    label: 'Fund holdings',
    cues: [
      /\b(?:etfs?|index funds?|exchange[- ]traded funds?)\b(?=[^?]*\b(?:hold\w*|own\w*|weight\w*|contain\w*|exposure|inside|largest|biggest|positions?)\b)|\b(?:hold\w*|own\w*|weight\w*|contain\w*|exposure|inside|largest|biggest|which|positions?)\b(?=[^?]*\b(?:etfs?|index funds?|exchange[- ]traded funds?)\b)/i,
      /\b(?:top|largest|biggest) (?:\w+ )?holdings (?:of|in) (?:the )?[A-Z]{3,4}\b/,
    ],
  },
  executive_pay: {
    label: 'Executive pay',
    cues: [
      /\b(?:executive|ceo|chief executive)(?:['’]?s)? (?:pay|compensation|salary|salaries|remuneration)\b|\b(?:highest|best|lowest|most)[- ]paid (?:ceos?|executives?|chief executives?)\b|\bceos? (?:paid|earns?|makes?)\b|\bpay (?:versus|vs\.?) performance\b/i,
      /\bhow much (?:is|does|did|was)\b[^?]*\bceo\b[^?]*\b(?:paid|earn|make)\b/i,
    ],
  },
  activism: {
    label: 'Activist and large stakes',
    cues: [
      /\b(activist (?:investors?|stakes?|funds?|campaigns?|positions?|shareholders?)|13-?[dg]s?\b|schedule 13[dg]|stakes? (?:above|over|of more than) (?:5|five))/i,
    ],
  },
  insider: {
    label: 'Insider trades',
    cues: [
      /\b(insider (?:buy\w*|sell\w*|purchases?|sales?|trades?|transactions?|activity)|insiders (?:are |have been |have |recently )*(?:buy\w*|sell\w*|bought|sold|purchas\w*|trad\w*)|form 4s?)\b/i,
      /* The same thing without the word: officers and directors dealing in their own shares. */
      /\b(?:executives?|officers?|directors|management|ceos?|cfos?|board members?)\b[^?]{0,40}\b(?:buy(?:s|ing)?(?!\s*-?back)|sell\w*|bought(?! back)|sold|purchas\w*|dump\w*)\b[^?]{0,25}\b(?:shares?|stock)\b/i,
      /\b(?:buy\w*|sell\w*|bought|sold)\b[^?]{0,40}\bby insiders?\b/i,
    ],
  },
  rankings: {
    label: 'Country rankings',
    cues: [
      /\b(empire rankings?|global (?:power|empire) rankings?|(?:most|more) powerful (?:countries|nations|country|nation)|countr(?:y|ies) rank\w* (?:\w+ )?(?:by|on|for|in) (?:power|innovation|education|military|competitiveness|reserve|governance|infrastructure)|rank\w* (?:of )?(?:countries|nations) (?:by|on) (?:power|innovation|education|military|competitiveness|governance|infrastructure))\b/i,
    ],
  },
  property: {
    label: 'Commercial property',
    cues: [
      /\b(commercial (?:real estate|propert(?:y|ies)|mortgages?)|office (?:construction|vacanc\w*|buildings?|propert\w*)|cre (?:loans?|prices?|market|delinquenc\w*)|nonresidential construction|factory construction)\b/i,
    ],
  },
  consumer: {
    label: 'Consumer spending',
    cues: [
      /\b(consumer (?:spending|demand|credit|debt)|retail (?:sales|spending)|household (?:spending|savings?|debt payments?)|shoppers?|credit card (?:debt|delinquenc\w*|balances?|loans?)|personal saving rate|disposable income|restaurant (?:sales|spending))\b/i,
      /\b(?:consumers?|households?|americans|people)\b[^?]{0,30}\b(?:spending|spend|spent|cutting back|pulling back|buying (?:more|less|fewer)|saving)\b/i,
    ],
  },
  legislation: {
    label: 'Bills and hearings',
    cues: [
      /\b(legislation|(?:pending|new|recent|proposed|house|senate|bipartisan) bills?|bills? (?:in|before|moving|working|going|about|on|that|passed|pending)\b|(?:congressional|committee|house|senate) (?:hearings?|markups?|mark-ups?)|hearings? (?:on|about|scheduled|this))/i,
    ],
  },
  editorial: { label: 'Ezana editorial', cues: [] },
  news: {
    label: 'Recent developments',
    cues: [/\b(latest|recent|news|developments?|today|this week)\b/i],
  },
};

/**
 * Evidence sources. `category` drives the evidence explorer grouping;
 * `reliability` is a 0..1 prior used in evidence scoring (official filings
 * and government records above market vendors above news above editorial
 * analysis). `needs` lists the params a source requires; the planner skips a
 * source whose needs cannot be met and records why.
 */
export const SOURCES = {
  lobbying_leaders: { category: 'government_records', reliability: 0.95, needs: [] },
  lobbying_company: { category: 'government_records', reliability: 0.95, needs: ['tickers'] },
  congress_sector: { category: 'government_records', reliability: 0.95, needs: ['tickers'] },
  congress_company: { category: 'government_records', reliability: 0.95, needs: ['tickers'] },
  politician_dossier: { category: 'government_records', reliability: 0.95, needs: ['politician'] },
  congress_activity: { category: 'government_records', reliability: 0.95, needs: [] },
  contracts_history: { category: 'government_records', reliability: 0.95, needs: ['tickers'] },
  institutional_13f: { category: 'corporate_filings', reliability: 0.9, needs: ['tickers'] },
  sec_filings: { category: 'corporate_filings', reliability: 0.9, needs: ['tickers'] },
  market_snapshot: { category: 'market_data', reliability: 0.85, needs: ['ticker'] },
  analysts: { category: 'market_data', reliability: 0.75, needs: ['ticker'] },
  revenue_geo: { category: 'corporate_filings', reliability: 0.85, needs: ['tickers'] },
  price_performance: { category: 'market_data', reliability: 0.85, needs: ['tickers'] },
  commodity_series: { category: 'market_data', reliability: 0.85, needs: ['commodity'] },
  sanctions: { category: 'government_records', reliability: 0.95, needs: [] },
  macro_country: { category: 'historical', reliability: 0.85, needs: ['country'] },
  /* The macro catalogue (IMF, World Bank, BIS, central banks, JODI, EIA, Pink Sheet, risk
     indices): countries (max 4), themes, a commodity or a ranking, from the spec. */
  macro_series: {
    category: 'historical',
    reliability: 0.9,
    needs: ['countries|themes|commodity|ranking'],
  },
  federal_rules: { category: 'government_records', reliability: 0.95, needs: [] },
  public_attention: { category: 'ezana_datasets', reliability: 0.8, needs: [] },
  campaign_finance: { category: 'government_records', reliability: 0.95, needs: [] },
  shipping_activity: { category: 'ezana_datasets', reliability: 0.85, needs: [] },
  armed_conflict: { category: 'historical', reliability: 0.9, needs: [] },
  /* Opinion with nothing at stake: below prediction markets. */
  crowd_forecasts: { category: 'ezana_datasets', reliability: 0.45, needs: [] },
  fund_holdings: { category: 'corporate_filings', reliability: 0.95, needs: [] },
  executive_pay: { category: 'corporate_filings', reliability: 0.95, needs: [] },
  activist_stakes: { category: 'corporate_filings', reliability: 0.9, needs: [] },
  insider_trades: { category: 'corporate_filings', reliability: 0.95, needs: [] },
  country_rankings: { category: 'ezana_datasets', reliability: 0.8, needs: [] },
  property_market: { category: 'historical', reliability: 0.9, needs: [] },
  consumer_spending: { category: 'historical', reliability: 0.9, needs: [] },
  legislation: { category: 'government_records', reliability: 0.95, needs: [] },
  industry_registry: { category: 'ezana_datasets', reliability: 0.8, needs: ['industry'] },
  prediction_markets: { category: 'ezana_datasets', reliability: 0.6, needs: [] },
  echo: { category: 'supporting_research', reliability: 0.6, needs: [] },
  news: { category: 'news', reliability: 0.6, needs: [] },
  ipo_filings: { category: 'corporate_filings', reliability: 0.9, needs: ['ticker'] },
  company_financials: { category: 'corporate_filings', reliability: 0.95, needs: ['ticker'] },
  product_segments: { category: 'corporate_filings', reliability: 0.85, needs: ['ticker'] },
  holder_positioning: { category: 'corporate_filings', reliability: 0.9, needs: ['ticker'] },
  peer_financials: { category: 'corporate_filings', reliability: 0.9, needs: ['ticker'] },
  customer_capex: { category: 'corporate_filings', reliability: 0.9, needs: ['ticker'] },
  estimates: { category: 'market_data', reliability: 0.75, needs: ['ticker'] },
  disclosures: { category: 'corporate_filings', reliability: 0.95, needs: ['ticker'] },
  export_controls: { category: 'government_records', reliability: 0.95, needs: [] },
  lobbying_associations: { category: 'government_records', reliability: 0.9, needs: ['ticker'] },
  competitive_products: { category: 'news', reliability: 0.8, needs: ['ticker'] },
  capex_monetization: { category: 'corporate_filings', reliability: 0.95, needs: ['ticker'] },
  hyperscaler_capex: { category: 'corporate_filings', reliability: 0.9, needs: ['ticker'] },
  contracts_profile: { category: 'government_records', reliability: 0.9, needs: ['ticker'] },
  lobbying_profile: { category: 'government_records', reliability: 0.9, needs: ['ticker'] },
  value_chain: { category: 'ezana_datasets', reliability: 0.7, needs: ['ticker'] },
  /* Dec 28 2026 (sources-corporate.js). No domain weight: they run when a method or a capability
     asks for them (compose-plan.js). */
  corporate_events: { category: 'corporate_filings', reliability: 0.95, needs: ['ticker'] },
  leadership_records: { category: 'corporate_filings', reliability: 0.9, needs: ['ticker'] },
  balance_sheet: { category: 'corporate_filings', reliability: 0.95, needs: ['ticker'] },
  contractor_exposure: { category: 'government_records', reliability: 0.9, needs: [] },
  /* Sonar for organizations: the fund's IPS and mandate, checked (fund fit runs only). */
  fund_mandate: { category: 'ezana_datasets', reliability: 1, needs: ['ticker'] },
};

/** Evidence explorer groups, in display order. */
export const EVIDENCE_CATEGORIES = [
  ['ezana_datasets', 'Ezana proprietary datasets'],
  ['government_records', 'Government records'],
  ['corporate_filings', 'Corporate filings'],
  ['market_data', 'Financial and market data'],
  ['news', 'News and publications'],
  ['historical', 'Historical information'],
  ['calculated', 'Calculated metrics'],
  ['supporting_research', 'Supporting research'],
];

/**
 * Retrieval configuration v1: domain -> source -> weight (0..1). A missing
 * pair is 0, so a domain never pulls in a source it has no use for (the OECD
 * figures never ride along on an AI lobbying question).
 */
export const DEFAULT_CONFIG = {
  version: 'v1',
  threshold: 0.3,
  weights: {
    company: {
      market_snapshot: 0.9,
      analysts: 0.7,
      sec_filings: 0.5,
      news: 0.6,
      echo: 0.3,
      institutional_13f: 0.5,
      contracts_history: 0.4,
      congress_company: 0.4,
      lobbying_company: 0.4,
    },
    politician: { politician_dossier: 1, news: 0.6, echo: 0.3 },
    country: {
      macro_country: 1,
      macro_series: 0.95,
      news: 0.6,
      prediction_markets: 0.4,
      echo: 0.4,
      sanctions: 0.3,
    },
    industry: { industry_registry: 0.9, price_performance: 0.5, news: 0.5, echo: 0.4 },
    sector: { congress_sector: 0.8, price_performance: 0.8, contracts_history: 0.7, news: 0.4 },
    lobbying: {
      lobbying_leaders: 1,
      lobbying_company: 0.9,
      lobbying_associations: 0.7,
      news: 0.5,
      echo: 0.3,
    },
    congress_trading: {
      congress_activity: 1,
      congress_sector: 1,
      congress_company: 1,
      politician_dossier: 0.9,
      news: 0.3,
    },
    contracts: { contracts_history: 1, news: 0.3 },
    institutional: {
      holder_positioning: 1,
      institutional_13f: 0.8,
      sec_filings: 0.5,
      /* Credit and rates context. */
      macro_series: 0.3,
    },
    geopolitics: {
      export_controls: 0.9,
      sanctions: 0.8,
      macro_series: 0.8,
      /* Nov 7: a country's dossier now carries UCDP organized violence (conflict evidence). */
      macro_country: 0.6,
      revenue_geo: 0.9,
      news: 0.8,
      prediction_markets: 0.5,
      echo: 0.5,
    },
    company_financials: {
      company_financials: 1,
      product_segments: 0.8,
      revenue_geo: 0.9,
      market_snapshot: 0.7,
      analysts: 0.6,
      sec_filings: 0.5,
    },
    competition: {
      peer_financials: 1,
      competitive_products: 0.9,
      industry_registry: 0.5,
      news: 0.6,
    },
    market_performance: { price_performance: 1, market_snapshot: 0.7 },
    analyst_views: { analysts: 1, estimates: 0.9 },
    commodity: {
      commodity_series: 1,
      macro_series: 0.9,
      news: 0.8,
      prediction_markets: 0.4,
      echo: 0.4,
    },
    macro: { macro_series: 1, macro_country: 0.7, news: 0.6, prediction_markets: 0.4 },
    prediction: { prediction_markets: 1, news: 0.4 },
    ipo: { ipo_filings: 1, market_snapshot: 0.8, news: 0.6 },
    regulation: { federal_rules: 1, news: 0.5 },
    attention: { public_attention: 1, news: 0.4 },
    campaign_finance: { campaign_finance: 1, news: 0.3 },
    shipping: { shipping_activity: 1, news: 0.5 },
    conflict: { armed_conflict: 1, news: 0.5 },
    crowd: { crowd_forecasts: 1, prediction_markets: 0.6 },
    fund_holdings: { fund_holdings: 1 },
    executive_pay: { executive_pay: 1, news: 0.3 },
    activism: { activist_stakes: 1, news: 0.4 },
    insider: { insider_trades: 1, news: 0.3 },
    rankings: { country_rankings: 1 },
    property: { property_market: 1, news: 0.5 },
    consumer: { consumer_spending: 1, news: 0.4 },
    legislation: { legislation: 1, news: 0.5 },
    editorial: { echo: 1 },
    news: { news: 1 },
  },
};

/** The weight of a source for a domain under a config. A source the config has never seen
    (added after the config was approved, e.g. macro_series) takes the code default until a
    recalibrated version weighs it, instead of being silently switched off. */
export function weightOf(config, domain, source) {
  const weights = config?.weights || {};
  const known = Object.values(weights).some((row) => row && source in row);
  if (!known && config !== DEFAULT_CONFIG)
    return Number(DEFAULT_CONFIG.weights?.[domain]?.[source]) || 0;
  return Number(weights?.[domain]?.[source]) || 0;
}
