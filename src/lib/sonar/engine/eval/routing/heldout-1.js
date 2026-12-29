/**
 * The first held-out routing set (Phase IV-B, Dec 27 2026). Its first run is recorded, question
 * by question, in docs/sonar/evaluation/routing-2026-12-27.json: 49 of 65 (75.4%).
 *
 * Its misses were then read by kind and the vocabulary widened, so it is a regression set now and
 * its later results must not be quoted as held-out ones. heldout-2.js replaced it.
 */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const W = 'diagnostic';
const C = 'comparative';
const S = 'scenario';
const T = 'strategic';
const DW = [D, W];
const DC = [D, C];
const DS = [D, S];

export const HELDOUT_1 = [
  /* company, in other words */
  c('paraphrase', 'Are investors overpaying for Eli Lilly at this point?', 'valuation', 'LLY', DC),
  c(
    'paraphrase',
    'Does the current price of Salesforce make sense given what it earns?',
    'valuation',
    'CRM',
    DC,
  ),
  c(
    'paraphrase',
    'Is there any upside left in Chevron or is the good news already in the price?',
    'valuation',
    'CVX',
    DC,
  ),
  c('paraphrase', 'Could Intel run out of cash?', 'fundamentals', 'INTC', DS, {
    sources: ['company_financials'],
  }),
  c('paraphrase', 'Which part of Amazon actually brings in the profit?', 'fundamentals', 'AMZN', D),
  c(
    'paraphrase',
    'How would Northrop Grumman cope if defense budgets were slashed?',
    'government_dependency',
    'NOC',
    S,
    { sources: ['contracts_history'] },
  ),
  c(
    'paraphrase',
    'How heavily does Palantir lean on public-sector clients?',
    'government_dependency',
    'PLTR',
    D,
    { sources: ['contracts_history'] },
  ),
  c('paraphrase', 'Has the big money been getting out of Pfizer?', 'ownership', 'PFE', D, {
    sources: ['institutional_13f'],
  }),
  c('paraphrase', 'Is Tesla too tied to one man?', 'leadership', 'TSLA', D),
  c('paraphrase', 'Who is being groomed to run JPMorgan next?', 'leadership', 'JPM', D),
  c(
    'paraphrase',
    'How badly would a Taiwan blockade hurt AMD?',
    'geopolitical_exposure',
    'AMD',
    DS,
  ),
  c(
    'paraphrase',
    'Is Washington likely to come after Alphabet?',
    ['political_regulatory', 'government_dependency'],
    'GOOGL',
    D,
  ),
  c(
    'paraphrase',
    'Has Netflix stock run too far too fast?',
    ['technical', 'valuation', 'price_move'],
    'NFLX',
    D,
  ),
  c('paraphrase', 'What knocked Boeing shares lower this week?', 'price_move', 'BA', W, {
    sources: ['news'],
  }),
  /* short */
  c('short', 'Costco P/E vs history', 'valuation', 'COST', C),
  c('short', 'AMD RSI', 'technical', 'AMD', D),
  c('short', 'Palantir contracts', 'government_dependency', 'PLTR', D),
  c('short', 'Disney CEO', 'leadership', 'DIS', D),
  c('short', 'Exxon free cash flow', 'fundamentals', 'XOM', D),
  /* informal */
  c('informal', 'did congress folks load up on microsoft', 'political_regulatory', 'MSFT', D),
  c('informal', 'whats dragging nike down', ['price_move', 'fundamentals'], 'NKE', W),
  c('informal', 'coinbase looking kinda pricey no?', 'valuation', 'COIN', D),
  c('informal', 'is uber even making money', 'fundamentals', 'UBER', D),
  c(
    'informal',
    'am i basically just long tech',
    ['portfolio_diversification', 'portfolio_exposure'],
    'portfolio',
    D,
  ),
  /* advanced */
  c(
    'advanced',
    "How has Oracle's return on invested capital evolved relative to its cost of capital?",
    'fundamentals',
    'ORCL',
    DC,
  ),
  c(
    'advanced',
    "What growth rate is implied by Broadcom's current enterprise value?",
    'valuation',
    'AVGO',
    D,
  ),
  c(
    'advanced',
    'Decompose the variance of my portfolio by holding',
    'portfolio_risk',
    'portfolio',
    D,
  ),
  c('advanced', 'What are my loadings on size and value?', 'portfolio_factor', 'portfolio', D),
  c('advanced', "Is Micron's price diverging from its on-balance momentum?", 'technical', 'MU', D),
  c(
    'advanced',
    'How sensitive are my holdings to a 100 basis point move in real yields?',
    ['portfolio_factor', 'scenario_analysis'],
    'portfolio',
    DS,
  ),
  /* compound */
  c('compound', 'Is Visa expensive, and is its revenue still growing?', 'valuation', 'V', DC, {
    also: ['fundamentals'],
    sources: ['company_financials'],
  }),
  c(
    'compound',
    'How much of Lockheed Martin comes from the Pentagon and which funds own the most of it?',
    'government_dependency',
    'LMT',
    D,
    { also: ['ownership'], sources: ['contracts_history', 'institutional_13f'] },
  ),
  c('compound', 'Why did Meta drop and is it oversold now?', 'price_move', 'META', W, {
    also: ['technical'],
  }),
  c(
    'compound',
    'Am I beating the S&P 500, and which holding adds the most risk?',
    'portfolio_performance',
    'portfolio',
    DC,
    { also: ['portfolio_risk'] },
  ),
  c(
    'compound',
    'Who would take over at Apple and how would tariffs hit it?',
    'leadership',
    'AAPL',
    DS,
    { also: ['geopolitical_exposure'] },
  ),
  c(
    'compound',
    'What sectors am I in, and what happens if the market falls 20%?',
    'portfolio_exposure',
    'portfolio',
    DS,
    { also: ['scenario_analysis'] },
  ),
  /* follow-ups */
  c('follow_up', 'Is that expensive relative to rivals?', 'valuation', 'NVDA', C, {
    after: NVDA('How fast is NVIDIA growing?'),
  }),
  c('follow_up', 'Who owns the most of it?', 'ownership', 'NVDA', D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'What if he left tomorrow?', 'leadership', 'NVDA', S, {
    after: NVDA('How dependent is NVIDIA on Jensen Huang?', { person: 'Jensen Huang' }),
  }),
  c('follow_up', 'And Broadcom?', 'valuation', 'AVGO', DC, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'What about China?', 'geopolitical_exposure', 'NVDA', D, {
    after: NVDA('How is NVIDIA doing?'),
  }),
  c('follow_up', 'How healthy is the US economy?', 'macro', null, D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  /* names that could be several things */
  c('ambiguous_entity', 'Is Delta profitable?', 'fundamentals', null, D, { ask: true }),
  c('ambiguous_entity', 'What is happening with Apollo?', ['price_move', 'general'], null, DW, {
    ask: true,
  }),
  /* asked by dataset */
  c(
    'named_dataset',
    "Read Merck's latest 10-K for changes in its risk factors",
    /* company_risk did not exist when this was written; it is the closer method. */
    ['fundamentals', 'company_risk'],
    'MRK',
    D,
    { sources: ['sec_filings'] },
  ),
  c(
    'named_dataset',
    'Show the government contract awards for Leidos',
    'government_dependency',
    'LDOS',
    D,
    { sources: ['contracts_history'] },
  ),
  c('named_dataset', 'Use 13F data to see who added UnitedHealth', 'ownership', 'UNH', D, {
    sources: ['institutional_13f'],
  }),
  c(
    'named_dataset',
    'What do analyst ratings say about Snowflake?',
    ['valuation', 'general'],
    'SNOW',
    D,
    { sources: ['analysts'] },
  ),
  /* not covered */
  c('unsupported', 'What is the put/call ratio on NVIDIA?', ['technical', 'ownership'], 'NVDA', D, {
    limit: 'options',
  }),
  c('unsupported', 'How heavily shorted is Carvana?', 'ownership', 'CVNA', D, {
    limit: 'short_interest',
  }),
  c(
    'unsupported',
    'Is Meta hiring more engineers according to job postings?',
    'fundamentals',
    'META',
    D,
    { limit: 'hiring' },
  ),
  c('unsupported', 'Backtest buying Tesla whenever it drops 5%', 'quant_strategy', 'TSLA', DS),
  /* premises that may be false */
  c('false_premise', "Why did Microsoft's margins fall apart?", 'fundamentals', 'MSFT', W),
  c(
    'false_premise',
    'Why is my portfolio so badly behind the market?',
    'portfolio_performance',
    'portfolio',
    W,
  ),
  c(
    'false_premise',
    'Since Goldman Sachs lost all its government contracts, is it in trouble?',
    ['government_dependency', 'fundamentals'],
    'GS',
    DW,
  ),
  /* on a page */
  c('page_aware', 'Where is most of the danger coming from?', 'portfolio_risk', 'portfolio', D, {
    page: MOCK,
  }),
  c('page_aware', 'Do these pay me anything?', 'portfolio_income', 'portfolio', D, { page: MOCK }),
  c('page_aware', 'Are lawmakers buying it?', 'political_regulatory', 'CAT', D, {
    page: { ticker: 'CAT' },
  }),
  c('page_aware', 'Would you call it a bargain?', 'valuation', 'KO', D, { page: { ticker: 'KO' } }),
  /* the method changes, the subject does not, or the reverse */
  c('method_change', 'Forget the chart, is the business any good?', 'fundamentals', 'NVDA', D, {
    after: NVDA('Is NVIDIA overbought?'),
  }),
  c(
    'method_change',
    'Now stress test my own holdings against a recession',
    'scenario_analysis',
    'portfolio',
    S,
    { after: NVDA('Is NVIDIA overvalued?') },
  ),
  /* the economy, sectors, portfolio changes */
  c('paraphrase', 'Is the labor market cooling?', 'macro', null, D),
  c('paraphrase', 'Which semiconductor stocks look cheapest?', 'valuation', 'sector', DC),
  c(
    'paraphrase',
    'What could I sell to make my account less jumpy?',
    ['portfolio_change', 'portfolio_risk'],
    'portfolio',
    T,
  ),
  c(
    'paraphrase',
    'Do my stocks all go up and down at the same time?',
    'portfolio_diversification',
    'portfolio',
    D,
  ),
];
