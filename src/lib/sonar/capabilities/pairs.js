/**
 * Comparisons of two datasets a suggested question may ask for (Dec 27 2026).
 *
 * Two datasets naming the same company is not a reason to compare them. A pair says how the two
 * are matched, whether their dates can be read side by side, what each figure is, and what the
 * comparison can never show. A question that compares two datasets must name its pair, both
 * sources must be in the research plan, and both must be in the reader's plan
 * (scripts/check-sonar-questions.mjs).
 *
 *   sources  research sources that must both be planned (or portfolio analyses)
 *   key      what the two are matched on
 *   window   how their dates line up, with the lag of each
 *   never    what the comparison does not show
 */
export const PAIRS = {
  'awards-revenue': {
    label: 'Federal awards and reported revenue',
    sources: ['contracts_history', 'company_financials'],
    key: 'ticker, through the approximate recipient-to-ticker mapping',
    window:
      'Federal fiscal years (from October) beside the company’s own fiscal years: aligned to within a year, never to the quarter.',
    never:
      'Awards are money obligated, not ceilings, not payments and not revenue recognised in the same year.',
  },
  'institutions-congress': {
    label: 'Institutional holdings and congressional trades',
    sources: ['holder_positioning', 'congress_company'],
    key: 'ticker',
    window:
      'Quarter-end positions filed up to 45 days later, beside trades disclosed up to 45 days after they happen.',
    never:
      'One is positions of large managers, the other is trades by members reported as dollar ranges. Neither explains the other, and neither is current.',
  },
  'institutions-fundamentals': {
    label: 'Institutional holdings and reported results',
    sources: ['holder_positioning', 'company_financials'],
    key: 'ticker',
    window: 'Quarter-end positions beside reported quarters; both arrive weeks after the quarter.',
    never: 'Why a manager holds a stock. Short positions are not filed.',
  },
  'congress-contracts': {
    label: 'Congressional trades and federal contractors',
    sources: ['congress_sector', 'contracts_history'],
    key: 'ticker, for defense contractors in the industry registry',
    window: 'Trades by trade date, awards by fiscal year. Dates near each other are not a link.',
    never: 'Knowledge of an award, motive or influence.',
  },
  'lobbying-contracts': {
    label: 'Lobbying and federal contracts',
    sources: ['lobbying_company', 'contracts_history'],
    key: 'ticker, through two approximate name mappings',
    window: 'Lobbying by quarter, awards by fiscal year, over the same years.',
    never: 'That lobbying won a contract.',
  },
  'rules-lobbying': {
    label: 'Federal rules and lobbying in the same sector',
    sources: ['federal_rules', 'lobbying_leaders'],
    key: 'sector: the rule’s tag beside the issue areas lobbyists report',
    window: 'Rules from the last 60 days beside lobbying filings that close each quarter.',
    never: 'That a filing concerns a particular rule, or that lobbying changed one.',
  },
  'attention-revenue': {
    label: 'Article views and reported revenue',
    sources: ['public_attention', 'company_financials'],
    key: 'ticker of the tracked company (not a product’s article)',
    window:
      'Daily views since August 2026 beside quarterly revenue: at most one or two quarters overlap.',
    never: 'Demand, purchases or a lead on sales.',
  },
  'campaign-lobbying': {
    label: 'Campaign money and lobbying spending',
    sources: ['campaign_finance', 'lobbying_leaders'],
    key: 'totals only: givers and lobbying clients are not matched',
    window: 'A two-year election cycle beside calendar years; the years are stated.',
    never: 'Influence, or that the same organisations are behind both.',
  },
  'insiders-results': {
    label: 'Trades by insiders and reported results',
    sources: ['insider_trades', 'company_financials'],
    key: 'ticker of the issuer',
    window:
      'Trades filed within two business days, beside results that arrive weeks after a quarter.',
    never: 'What an insider knew, or whether a sale was planned long before.',
  },
  'pay-results': {
    label: 'Executive pay and reported results',
    sources: ['executive_pay', 'company_financials'],
    key: 'ticker, by fiscal year',
    window: 'Both by the company’s fiscal year. Pay is public a few months later.',
    never: 'Why the board set the amount. Total pay is an accounting value.',
  },
  'crowd-markets': {
    label: 'Crowd forecasts and prediction markets',
    sources: ['crowd_forecasts', 'prediction_markets'],
    key: 'the same event, by the words of both questions and their closing dates',
    window: 'Each as it stood when last read, on dates that are stated.',
    never: 'Which of the two is right. Terms can differ, and one has no money at stake.',
  },
  'commodity-portfolio': {
    label: 'Oil prices and the reader’s holdings',
    sources: ['portfolio:macro'],
    key: 'trading day',
    window: 'Daily returns of today’s holdings beside daily oil prices, same days.',
    never: 'A cause, or where the companies earn their revenue.',
  },
};
