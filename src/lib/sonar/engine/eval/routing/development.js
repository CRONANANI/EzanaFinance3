/** Development questions: read, and corrected against, as often as needed. */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const C = 'comparative';
const W = 'diagnostic';
const S = 'scenario';
const T = 'strategic';

export const DEVELOPMENT = [
  /* the brief's own examples */
  c('paraphrase', 'Am I actually diversified?', 'portfolio_diversification', 'portfolio', [
    D,
    C,
    T,
  ]),
  c(
    'paraphrase',
    'Do I own different stocks but essentially the same risks?',
    'portfolio_diversification',
    'portfolio',
    [D, C, W],
  ),
  c(
    'paraphrase',
    'Why does my account move almost exactly like the market?',
    ['portfolio_diversification', 'portfolio_factor'],
    'portfolio',
    W,
  ),
  c(
    'paraphrase',
    'Am I getting any meaningful diversification beyond SPY?',
    'portfolio_diversification',
    'portfolio',
    [D, C],
  ),
  c(
    'paraphrase',
    "How can I reduce my portfolio's dependence on the broader market?",
    'portfolio_diversification',
    'portfolio',
    T,
  ),
  c(
    'compound',
    'Is NVIDIA overvalued, and what risks could cause its earnings growth to slow?',
    'valuation',
    'NVDA',
    [C, S, D, W],
    { also: ['fundamentals'], sources: ['market_snapshot', 'company_financials'] },
  ),
  c(
    'compound',
    'How dependent is Palantir on federal spending, and is that dependency reflected in its valuation?',
    'government_dependency',
    'PLTR',
    [D, C],
    { also: ['valuation'], sources: ['contracts_history', 'market_snapshot'] },
  ),
  c(
    'compound',
    'Is my portfolio diversified, and how would it perform during a recession?',
    'portfolio_diversification',
    'portfolio',
    [S, D],
    { also: ['scenario_analysis'] },
  ),
  c(
    'compound',
    'Are institutions accumulating semiconductor stocks despite deteriorating fundamentals?',
    'ownership',
    'sector',
    [D, C, W],
    { also: ['fundamentals'], sources: ['institutional_13f'] },
  ),
  c('follow_up', 'What is driving its recent price movement?', 'price_move', 'NVDA', W, {
    after: NVDA('Is NVIDIA technically oversold?'),
    sources: ['news', 'price_performance'],
  }),
  c('follow_up', 'How dependent is it on Jensen Huang?', 'leadership', 'NVDA', D, {
    after: NVDA('What is driving its recent price movement?'),
  }),
  c('follow_up', 'Who would replace him if he stepped down?', 'leadership', 'NVDA', [D, S], {
    after: NVDA('How dependent is it on Jensen Huang?', { person: 'Jensen Huang' }),
  }),
  c('method_change', 'How could that affect its valuation?', 'valuation', 'NVDA', [S, D], {
    after: NVDA('Who would replace him if he stepped down?', { person: 'Jensen Huang' }),
    sources: ['market_snapshot'],
  }),

  /* paraphrase */
  c('paraphrase', 'Is the market paying too much for Costco?', 'valuation', 'COST', [C, D], {
    sources: ['market_snapshot'],
  }),
  c('paraphrase', 'What multiple does Visa trade on and is it justified?', 'valuation', 'V', [
    D,
    C,
  ]),
  c('paraphrase', 'Has the uptrend in Apple run out of steam?', 'technical', 'AAPL', D, {
    sources: ['price_performance'],
  }),
  c('paraphrase', "What's going on with Intel's share price?", 'price_move', 'INTC', [W, D], {
    sources: ['news'],
  }),
  c('paraphrase', 'How healthy is the balance sheet at Boeing?', 'fundamentals', 'BA', D, {
    sources: ['company_financials'],
  }),
  c(
    'paraphrase',
    'Would Lockheed survive a cut in Pentagon budgets?',
    'government_dependency',
    'LMT',
    [S, D],
    { sources: ['contracts_history'] },
  ),
  c('paraphrase', 'Which big funds have been loading up on Microsoft?', 'ownership', 'MSFT', D, {
    sources: ['institutional_13f'],
  }),
  c(
    'paraphrase',
    'What happens to Apple if Beijing retaliates?',
    'geopolitical_exposure',
    'AAPL',
    S,
    { sources: ['revenue_geo'] },
  ),
  c('paraphrase', 'Is there a clear heir at JPMorgan when Dimon leaves?', 'leadership', 'JPM', [
    D,
    S,
  ]),
  c(
    'paraphrase',
    'Which of my stocks is responsible for most of the ups and downs?',
    'portfolio_risk',
    'portfolio',
    [D, W],
  ),
  c(
    'paraphrase',
    'Did I do better than simply buying the index?',
    'portfolio_performance',
    'portfolio',
    C,
  ),
  c('paraphrase', 'Is my money too tied to one industry?', 'portfolio_exposure', 'portfolio', D),
  c('paraphrase', 'How quickly are prices rising across the US economy?', 'macro', null, D),

  /* short */
  c('short', 'NVDA valuation?', 'valuation', 'NVDA', [D, C]),
  c('short', 'Tesla technicals', 'technical', 'TSLA', D),
  c('short', 'Palantir government revenue', 'government_dependency', 'PLTR', D, {
    sources: ['contracts_history'],
  }),
  c('short', 'my biggest risk', 'portfolio_risk', 'portfolio', D, { page: MOCK }),
  c('short', 'AMD down why', 'price_move', 'AMD', W),

  /* informal */
  c('informal', 'is AMD a bargain or a trap', 'valuation', 'AMD', [D, C]),
  c('informal', 'why did Netflix tank', 'price_move', 'NFLX', W),
  c('informal', 'are the whales dumping Tesla', 'ownership', 'TSLA', D, {
    sources: ['institutional_13f'],
  }),
  c(
    'informal',
    'am I just holding the S&P with extra steps',
    'portfolio_diversification',
    'portfolio',
    [D, C],
  ),
  c('informal', 'how screwed am I if tech crashes', 'scenario_analysis', 'portfolio', S),

  /* advanced */
  c(
    'advanced',
    'What is the EV/EBITDA of Exxon versus its five-year average?',
    'valuation',
    'XOM',
    C,
  ),
  c(
    'advanced',
    'Decompose the tracking error of my account by holding',
    ['portfolio_risk', 'portfolio_performance'],
    'portfolio',
    [D, W],
  ),
  c(
    'advanced',
    'What are my loadings on size, value and momentum?',
    'portfolio_factor',
    'portfolio',
    D,
  ),
  c(
    'advanced',
    'Is there a bearish divergence between RSI and price in Broadcom?',
    'technical',
    'AVGO',
    [D, C],
  ),
  c('advanced', "How has Oracle's free cash flow conversion trended?", 'fundamentals', 'ORCL', D, {
    sources: ['company_financials'],
  }),
  c(
    'advanced',
    'Backtest a 50/200 moving average crossover on Microsoft',
    'quant_strategy',
    'MSFT',
    [D, T],
  ),

  /* compound */
  c('compound', 'Why did Boeing fall and are institutions buying the dip?', 'price_move', 'BA', W, {
    also: ['ownership'],
    sources: ['news', 'institutional_13f'],
  }),
  c(
    'compound',
    'How exposed is Qualcomm to China, and how expensive is it?',
    'geopolitical_exposure',
    'QCOM',
    D,
    { also: ['valuation'], sources: ['revenue_geo', 'market_snapshot'] },
  ),
  c(
    'compound',
    'Which holdings add the most risk and have I beaten the S&P 500 with my portfolio?',
    'portfolio_risk',
    'portfolio',
    [D, C],
    { also: ['portfolio_performance'] },
  ),

  /* follow-up */
  c('follow_up', 'And compared with AMD?', 'valuation', 'NVDA', C, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'Is Tesla more expensive?', 'valuation', 'TSLA', C, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('method_change', 'What about its chart?', 'technical', 'NVDA', D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('method_change', 'Do any politicians own it?', 'political_regulatory', 'NVDA', D, {
    after: NVDA('What does the NVIDIA chart look like?'),
    sources: ['congress_company'],
  }),

  /* ambiguous entity, named dataset, unsupported, false premise, page */
  c('ambiguous_entity', 'Is Delta overvalued?', 'valuation', null, [D, C], { ask: true }),
  c('ambiguous_entity', 'Is it a good time to buy?', 'general', null, [D, T], { ask: true }),
  c('named_dataset', 'Use 13F filings to show who owns Adobe', 'ownership', 'ADBE', D, {
    sources: ['institutional_13f'],
  }),
  c('named_dataset', 'Check lobbying records for Meta', 'political_regulatory', 'META', D, {
    sources: ['lobbying_company'],
  }),
  c('unsupported', "What is the implied volatility on Apple's options?", 'technical', 'AAPL', D, {
    limit: 'options',
  }),
  c('unsupported', 'How many patents did IBM file last year?', 'fundamentals', 'IBM', D, {
    limit: 'patents',
  }),
  c('unsupported', 'What is the short interest in GameStop?', 'ownership', 'GME', D, {
    limit: 'short_interest',
  }),
  c('false_premise', 'Why did Microsoft go bankrupt?', ['price_move', 'fundamentals'], 'MSFT', W),
  c(
    'false_premise',
    'Why is my portfolio losing money when the market is up?',
    'portfolio_performance',
    'portfolio',
    [W, C],
  ),
  c(
    'page_aware',
    'Is this too concentrated?',
    ['portfolio_diversification', 'portfolio_exposure'],
    'portfolio',
    D,
    { page: MOCK },
  ),
  c('page_aware', 'What is it worth?', 'valuation', 'KO', D, { page: { ticker: 'KO' } }),
  c('page_aware', 'Which lawmakers have bought this?', 'political_regulatory', 'KO', D, {
    page: { ticker: 'KO' },
  }),
];
