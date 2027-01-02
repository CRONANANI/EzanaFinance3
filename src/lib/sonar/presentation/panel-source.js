/** Which source fills each panel, so a stored or shared figure can be matched to a plan. */
/* Which source fills each panel. A panel missing here cannot be matched to a plan, so anything
   resting on it is withheld from a reader whose plan does not include every dataset. */
export const PANEL_SOURCE = {
  financials: 'company_financials',
  balanceSheet: 'balance_sheet',
  segments: 'product_segments',
  capex: 'capex_monetization',
  hyperscalers: 'hyperscaler_capex',
  customerCapex: 'customer_capex',
  peers: 'peer_financials',
  expectations: 'estimates',
  disclosures: 'disclosures',
  revenueGeo: 'revenue_geo',
  performance: 'price_performance',
  technical: 'price_performance',
  correlation: 'price_performance',
  contracts: 'contracts_history',
  contractsProfile: 'contracts_profile',
  contractorExposure: 'contractor_exposure',
  lobbyingProfile: 'lobbying_profile',
  associations: 'lobbying_associations',
  congress: 'congress_company',
  congressActivity: 'congress_activity',
  politician: 'politician_dossier',
  positioning: 'holder_positioning',
  holders: 'institutional_13f',
  corporateEvents: 'corporate_events',
  eventScreen: 'corporate_events',
  leadership: 'leadership_records',
  /* Drawn on the full page only, or kept in a saved copy. */
  exportControls: 'export_controls',
  sanctions: 'sanctions',
  macro: 'macro_series',
  macroContext: 'macro_series',
  commodity: 'commodity_series',
  industry: 'industry_registry',
  country: 'macro_country',
  valueChain: 'value_chain',
  competitors: 'competitive_products',
  valuation: 'estimates',
  /* Daily prices beside public economic series, which no plan limits. */
  factorSensitivity: 'price_performance',
  /* Phase VI-B: the company's own releases and reports (engine/filing-panels.js). */
  guidance: 'company_guidance',
  filingFacts: 'filing_facts',
  /* Phase VII (engine/cross-panels.js, and two sources that had no panel). */
  congressEvents: 'congress_company',
  /* Dec 31 2026: more links between datasets. `bothBought` holds congressional trades too, so it needs their plan. */
  bothBought: 'congress_company',
  insider: 'insider_trades',
  insiderTrades: 'insider_trades',
  pay: 'executive_pay',
  stakes: 'activist_stakes',
  funds: 'fund_holdings',
  retail: 'consumer_spending',
  /* Names and registrants over time, from the SEC register (the filing list). */
  entity: 'corporate_events',
  attention: 'public_attention',
  federalRules: 'federal_rules',
  predictionMarkets: 'prediction_markets',
  /* Phase VII-B: the same datasets, read for a group of companies at once (universe/read.js). */
  universe: 'company_financials',
  universeContracts: 'contracts_history',
  universePositions: 'holder_positioning',
  universeCongress: 'congress_company',
  universeQuarters: 'company_financials',
  universePrices: 'price_performance',
  /* Jan 2 2027: stored monthly commodity prices and oil output, public series that no plan limits. */
  marketHistory: 'macro_series',
};
/* Worked out from other panels: each entry inside names its own sources (reasoning/assess.js,
   scenario/run.js). */
export const DERIVED_PANELS = new Set(['reasoning', 'forward']);
/* A status, with no figure from any dataset. */
export const STATUS_PANELS = new Set(['valuationStatus', 'readiness']);
