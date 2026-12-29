/**
 * Investors' own words for familiar questions (Dec 27 2026). The first seven were given in a
 * brief before the change that reads them, and three of those (or a near copy) come from
 * heldout-2.js. So this is a development and regression set: a pass here says the wording still
 * works, never how often Sonar understands a new one. heldout-3.js is the independent check.
 */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const DS = ['descriptive', 'scenario'];

export const INVESTOR_LANGUAGE = [
  c('paraphrase', 'What set off the rally in Oracle?', 'price_move', 'ORCL', 'diagnostic', {
    sources: ['price_performance', 'news', 'sec_filings'],
  }),
  c('paraphrase', 'Would a value investor touch Walmart today?', 'valuation', 'WMT', D, {
    also: ['fundamentals'],
    sources: ['market_snapshot', 'company_financials', 'peer_financials'],
  }),
  c('paraphrase', 'Is Tesla finding a floor?', 'technical', 'TSLA', D, {
    sources: ['price_performance'],
  }),
  c(
    'paraphrase',
    'What should keep an NVIDIA shareholder up at night?',
    'company_risk',
    'NVDA',
    D,
    {
      sources: [
        'disclosures',
        'sec_filings',
        'company_financials',
        'revenue_geo',
        'export_controls',
      ],
    },
  ),
  c('paraphrase', 'What does life after Buffett look like?', 'leadership', 'BRK.B', DS, {
    sources: ['sec_filings', 'news'],
  }),
  c(
    'paraphrase',
    "How much of Apple's business comes from overseas?",
    'geopolitical_exposure',
    'AAPL',
    D,
    { sources: ['revenue_geo'] },
  ),
  c(
    'paraphrase',
    'Am I paying up for Costco?',
    'valuation',
    'COST',
    ['descriptive', 'comparative'],
    { sources: ['market_snapshot', 'peer_financials'] },
  ),
  /* The same on a page that has a portfolio open: the company still wins. */
  c('page_aware', 'Am I paying up for Costco on this page?', 'valuation', 'COST', D, {
    page: MOCK,
  }),
  c(
    'page_aware',
    'How dependent is Lockheed Martin on government contracts, and which funds own the most of it?',
    'government_dependency',
    'LMT',
    D,
    { also: ['ownership'], page: MOCK },
  ),
  c(
    'page_aware',
    'Would adding Lockheed Martin spread my risk?',
    ['portfolio_change', 'portfolio_diversification'],
    'portfolio',
    [D, 'scenario', 'strategic'],
    { page: MOCK },
  ),
  /* A term asked about on its own, whatever came before. */
  c('paraphrase', 'What does free cash flow mean?', 'definition', null, D),
  c('page_aware', 'Explain beta to me', 'definition', null, D, { page: MOCK }),
  c('follow_up', 'What does free cash flow mean?', 'definition', null, D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'And what should worry me about it?', 'company_risk', 'NVDA', D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c(
    'compound',
    'What sparked the rally in Oracle, and is it too pricey now?',
    'price_move',
    'ORCL',
    'diagnostic',
    { also: ['valuation'] },
  ),
];
