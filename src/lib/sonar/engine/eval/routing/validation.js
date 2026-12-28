/**
 * Validation questions: run a few times to see whether a change generalizes. Their failures are
 * read by category, not by wording, and no rule is written for one of them.
 */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const C = 'comparative';
const W = 'diagnostic';
const S = 'scenario';
const T = 'strategic';

export const VALIDATION_SET = [
  c(
    'paraphrase',
    'Does the price of Salesforce already bake in years of growth?',
    'valuation',
    'CRM',
    [D, C],
  ),
  c('paraphrase', 'Where does Chevron get its money from?', 'fundamentals', 'CVX', D),
  c(
    'paraphrase',
    'How much would Booz Allen lose if Washington stopped spending?',
    'government_dependency',
    'BAH',
    [S, D],
    { sources: ['contracts_history'] },
  ),
  c('paraphrase', 'Is Starbucks still able to grow profits?', 'fundamentals', 'SBUX', D, {
    sources: ['company_financials'],
  }),
  c(
    'paraphrase',
    'Do my holdings all rise and fall together?',
    ['portfolio_diversification', 'portfolio_risk'],
    'portfolio',
    D,
  ),
  c(
    'paraphrase',
    'What part of my gains came from luck in one stock?',
    'portfolio_performance',
    'portfolio',
    [D, W],
  ),
  c(
    'paraphrase',
    'What would make my portfolio less bumpy?',
    ['portfolio_diversification', 'portfolio_risk', 'portfolio_change'],
    'portfolio',
    T,
  ),
  c('paraphrase', 'Is the Federal Reserve likely to keep borrowing costs high?', 'macro', null, D),
  c(
    'paraphrase',
    'Could antitrust regulators break up Alphabet?',
    'political_regulatory',
    'GOOGL',
    [S, D],
  ),
  c('short', 'Pfizer cheap?', 'valuation', 'PFE', [D, C]),
  c('short', 'who owns Disney', 'ownership', 'DIS', D, { sources: ['institutional_13f'] }),
  c('short', 'Nike China risk', 'geopolitical_exposure', 'NKE', D, { sources: ['revenue_geo'] }),
  c('short', 'my beta', 'portfolio_factor', 'portfolio', D, { page: MOCK }),
  c('short', 'Merck earnings', 'fundamentals', 'MRK', D),
  c('informal', "what's up with Moderna lately", 'price_move', 'MRNA', [W, D]),
  c('informal', 'is Uncle Sam basically keeping RTX alive', 'government_dependency', 'RTX', D, {
    sources: ['contracts_history'],
  }),
  c('informal', 'did congress folks get in on Palantir early', 'political_regulatory', 'PLTR', D, {
    sources: ['congress_company'],
  }),
  c(
    'informal',
    'is my stuff all eggs in one basket',
    ['portfolio_diversification', 'portfolio_exposure'],
    'portfolio',
    D,
  ),
  c('informal', 'has Costco topped out', 'technical', 'COST', D),
  c(
    'advanced',
    'What discount rate reconciles the current price of Adobe with consensus cash flows?',
    'valuation',
    'ADBE',
    [D, S],
  ),
  c(
    'advanced',
    'What is the marginal contribution to variance of each of my positions?',
    'portfolio_risk',
    'portfolio',
    D,
  ),
  c('advanced', "Is Walmart's return on invested capital improving?", 'fundamentals', 'WMT', D),
  c('advanced', 'Is Amazon trading outside its Bollinger bands?', 'technical', 'AMZN', D),
  c(
    'advanced',
    'Run a Monte Carlo on my portfolio for the next year',
    ['quant_strategy', 'scenario_analysis'],
    'portfolio',
    [S, D],
  ),
  c('advanced', 'How inverted is the Treasury yield curve?', 'macro', null, D),
  c('compound', 'Is Nike cheap, and has management changed recently?', 'valuation', 'NKE', [D, C], {
    also: ['leadership'],
    sources: ['market_snapshot'],
  }),
  c(
    'compound',
    'Did tariffs hit Caterpillar margins, and is the stock breaking down?',
    'geopolitical_exposure',
    'CAT',
    [D, W],
    { also: ['technical'] },
  ),
  c(
    'compound',
    'How much of my portfolio is in tech and what if the sector drops 25%?',
    'portfolio_exposure',
    'portfolio',
    [S, D],
    { also: ['scenario_analysis'] },
  ),
  c(
    'compound',
    'Are members of Congress buying Exxon while hedge funds sell it?',
    ['political_regulatory', 'ownership'],
    'XOM',
    [D, C],
    {
      also: ['ownership', 'political_regulatory'],
      sources: ['congress_company', 'institutional_13f'],
    },
  ),
  c('follow_up', 'Is that priced in?', 'valuation', 'NVDA', D, {
    after: NVDA('How exposed is NVIDIA to China?'),
  }),
  c('follow_up', 'What about Broadcom?', 'geopolitical_exposure', 'AVGO', D, {
    after: NVDA('How exposed is NVIDIA to China?'),
  }),
  c(
    'follow_up',
    'How much of its revenue is at stake?',
    ['geopolitical_exposure', 'fundamentals'],
    'NVDA',
    D,
    { after: NVDA('How exposed is NVIDIA to China?'), sources: ['revenue_geo'] },
  ),
  c('method_change', 'Who are the largest shareholders?', 'ownership', 'NVDA', D, {
    after: NVDA('How exposed is NVIDIA to China?'),
  }),
  c(
    'method_change',
    'Now look at my own portfolio. Is it diversified?',
    'portfolio_diversification',
    'portfolio',
    D,
    { after: NVDA('Is NVIDIA overvalued?') },
  ),
  c('ambiguous_entity', 'How is Mercury doing?', 'general', null, D, { ask: true }),
  c('named_dataset', 'Look at the SEC filings of Ford for new risks', 'fundamentals', 'F', D, {
    sources: ['sec_filings'],
  }),
  c('named_dataset', 'What do prediction markets say about a rate cut?', 'macro', null, D),
  c('unsupported', 'Show me the options flow in Tesla', ['technical', 'ownership'], 'TSLA', D, {
    limit: 'options',
  }),
  c('unsupported', 'What does Reddit think of GameStop?', 'general', 'GME', D, {
    limit: 'social_sentiment',
  }),
  c('unsupported', "What is Apple's carbon footprint score?", 'fundamentals', 'AAPL', D, {
    limit: 'esg',
  }),
  c('false_premise', "Why has Walmart's revenue collapsed?", 'fundamentals', 'WMT', W),
  c('false_premise', 'Why did Tim Cook resign?', 'leadership', 'AAPL', W),
  c('page_aware', 'How would this hold up in a crash?', 'scenario_analysis', 'portfolio', S, {
    page: MOCK,
  }),
  c('page_aware', 'Is the trend still up?', 'technical', 'KO', D, { page: { ticker: 'KO' } }),
  c('page_aware', 'What should I trim?', 'portfolio_change', 'portfolio', T, { page: MOCK }),
];
