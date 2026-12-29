/**
 * The locked routing set (Phase IV-B, Dec 27 2026).
 *
 * Written after the changes that followed heldout-1.js were frozen, with every expectation set
 * before the first run. Run once; the first result is recorded, by question, in
 * docs/sonar/evaluation/routing-2026-12-27.json. LOCKED: do not change the routing to pass one of
 * these. Write a new set instead.
 *
 * Its limit: the author of the routing also wrote these, so it measures new wording, not new
 * readers. Real questions are the better test.
 *
 * RETIRED as a blind test on Dec 27 2026: a later brief quoted some of these questions and the
 * routing was then changed with its misses in view. The recorded first run stands; a pass today is
 * a regression check. investor-language.js holds the quoted ones and heldout-3.js replaces this.
 */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const W = 'diagnostic';
const C = 'comparative';
const S = 'scenario';
const T = 'strategic';
const DC = [D, C];
const DW = [D, W];
const DS = [D, S];

export const HELDOUT_2 = [
  c('paraphrase', 'Would a value investor touch Walmart today?', 'valuation', 'WMT', D),
  c('paraphrase', 'Is Adobe a bubble waiting to pop?', 'valuation', 'ADBE', D),
  c(
    'paraphrase',
    'Do the numbers at Target back up the turnaround story?',
    'fundamentals',
    'TGT',
    D,
    { sources: ['company_financials'] },
  ),
  c('paraphrase', 'Can Coca-Cola afford its debt load?', 'fundamentals', 'KO', D, {
    sources: ['company_financials'],
  }),
  c('paraphrase', 'Is Qualcomm losing ground to competitors?', 'fundamentals', 'QCOM', DC),
  c(
    'paraphrase',
    'What slice of RTX sales is paid for by taxpayers?',
    'government_dependency',
    'RTX',
    D,
    { sources: ['contracts_history'] },
  ),
  c(
    'paraphrase',
    'Does General Dynamics have customers other than Uncle Sam?',
    'government_dependency',
    'GD',
    D,
    { sources: ['contracts_history'] },
  ),
  c(
    'paraphrase',
    'Which famous investors have a position in American Express?',
    'ownership',
    'AXP',
    D,
    { sources: ['institutional_13f'] },
  ),
  c('paraphrase', 'Is Berkshire prepared for life after Buffett?', 'leadership', 'BRK.B', DS),
  c(
    'paraphrase',
    'Has Starbucks had too much turnover in the corner office?',
    'leadership',
    'SBUX',
    D,
  ),
  c(
    'paraphrase',
    'Could Beijing make life difficult for Apple?',
    ['geopolitical_exposure', 'political_regulatory'],
    'AAPL',
    DS,
  ),
  c(
    'paraphrase',
    'How much of Caterpillar is sold outside America?',
    'geopolitical_exposure',
    'CAT',
    D,
    { sources: ['revenue_geo'] },
  ),
  c(
    'paraphrase',
    'Is there an antitrust cloud hanging over Amazon?',
    'political_regulatory',
    'AMZN',
    D,
  ),
  c('paraphrase', 'Does Salesforce look like it is finding a floor?', 'technical', 'CRM', D),
  c('paraphrase', 'What set off the rally in Oracle?', 'price_move', 'ORCL', W, {
    sources: ['news'],
  }),
  c('paraphrase', 'Will the Fed cut again in the spring?', 'macro', null, D),
  c('paraphrase', 'Are consumers running out of steam?', 'macro', null, D),
  c(
    'paraphrase',
    'Would I have been better off in an index fund?',
    'portfolio_performance',
    'portfolio',
    DC,
  ),
  c(
    'paraphrase',
    'Which of my stocks keeps me up at night, statistically speaking?',
    'portfolio_risk',
    'portfolio',
    D,
  ),
  c(
    'paraphrase',
    'Is everything I own really one bet on AI?',
    ['portfolio_diversification', 'portfolio_exposure'],
    'portfolio',
    D,
  ),
  c('short', 'Pfizer debt', 'fundamentals', 'PFE', D),
  c('short', 'Boeing Pentagon revenue', 'government_dependency', 'BA', D),
  c('short', 'Tesla valuation', 'valuation', 'TSLA', D),
  c('short', 'my biggest risk', 'portfolio_risk', 'portfolio', D),
  c('informal', 'is crowdstrike a buy or nah', ['valuation', 'general', 'fundamentals'], 'CRWD', D),
  c('informal', 'who even owns gamestop anymore', 'ownership', 'GME', D),
  c('informal', 'why tf is intel mooning', 'price_move', 'INTC', W),
  c('informal', 'how screwed am i if tech tanks', 'scenario_analysis', 'portfolio', S),
  c('advanced', "Is Abbott's free cash flow conversion deteriorating?", 'fundamentals', 'ABT', D),
  c(
    'advanced',
    'What terminal growth does the market assume for Microsoft?',
    'valuation',
    'MSFT',
    D,
  ),
  c(
    'advanced',
    'Estimate my market beta and tracking error against the Russell 2000',
    ['portfolio_performance', 'portfolio_factor', 'portfolio_risk'],
    'portfolio',
    DC,
  ),
  c(
    'advanced',
    'Is there a bearish divergence between price and MACD in Eli Lilly?',
    'technical',
    'LLY',
    D,
  ),
  c('compound', 'Is Disney cheap and who might replace Bob Iger?', 'valuation', 'DIS', D, {
    also: ['leadership'],
  }),
  c(
    'compound',
    'How exposed is Micron to China, and have insiders or funds been selling?',
    'geopolitical_exposure',
    'MU',
    D,
    { also: ['ownership'] },
  ),
  c(
    'compound',
    'What drove my returns this year and where is my risk now?',
    'portfolio_performance',
    'portfolio',
    DW,
    { also: ['portfolio_risk'] },
  ),
  c(
    'compound',
    'Are margins improving at Chipotle and does the valuation reflect it?',
    'fundamentals',
    'CMG',
    D,
    { also: ['valuation'] },
  ),
  c('follow_up', 'Which funds sold?', 'ownership', 'NVDA', D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'So what happens when he retires?', 'leadership', 'NVDA', S, {
    after: NVDA('How dependent is NVIDIA on Jensen Huang?', { person: 'Jensen Huang' }),
  }),
  c('follow_up', 'Same question for Intel', 'valuation', 'INTC', D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'Is unemployment rising?', 'macro', null, D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('ambiguous_entity', 'Should I worry about Atlas?', 'general', null, D, { ask: true }),
  c(
    'named_dataset',
    'Pull congressional trades in Lockheed Martin',
    'political_regulatory',
    'LMT',
    D,
    { sources: ['congress_company'] },
  ),
  c('named_dataset', "What do Ford's annual reports say about debt?", 'fundamentals', 'F', D, {
    sources: ['sec_filings'],
  }),
  c(
    'unsupported',
    'Any unusual options activity in Coinbase?',
    ['technical', 'ownership'],
    'COIN',
    D,
    { limit: 'options' },
  ),
  c('unsupported', 'How many downloads did the Uber app get?', 'fundamentals', 'UBER', D, {
    limit: 'consumer_panel',
  }),
  c('false_premise', 'Why did Costco cut its dividend?', 'fundamentals', 'COST', W),
  c(
    'page_aware',
    'Which one is dragging everything down?',
    ['portfolio_performance', 'portfolio_risk'],
    'portfolio',
    DW,
    { page: MOCK },
  ),
  c('page_aware', 'What would make this safer?', 'portfolio_change', 'portfolio', T, {
    page: MOCK,
  }),
  c('page_aware', 'Who runs this company?', 'leadership', 'PEP', D, { page: { ticker: 'PEP' } }),
  c('method_change', 'Okay, but is it a good company?', 'fundamentals', 'NVDA', D, {
    after: NVDA('Is NVIDIA overbought?'),
  }),
];
