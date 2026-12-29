/**
 * A second independent set for the same seven ideas (Dec 27 2026).
 *
 * Written after the routing was frozen again (commit cbf7bd9e), with every expectation set
 * before the run. Run once; the first result, by question, is in
 * docs/sonar/evaluation/routing-investor-language-2-2026-12-27.json. LOCKED: do not change the
 * routing to pass one of these. Write a new set instead. Same author as the routing, so it
 * measures new wording and not new readers.
 */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const W = 'diagnostic';
const DC = ['descriptive', 'comparative'];
const DS = ['descriptive', 'scenario'];
const DW = ['descriptive', 'diagnostic'];
const GEO = { sources: ['revenue_geo'] };

export const HELDOUT_4 = [
  c('paraphrase', 'What news got Moderna moving?', 'price_move', 'MRNA', DW),
  c(
    'paraphrase',
    'Which event did the most damage to Boeing stock this year?',
    'price_move',
    'BA',
    DW,
  ),
  c('paraphrase', 'Why is everyone suddenly selling Uber?', ['price_move', 'ownership'], 'UBER', W),
  c('informal', 'snowflake just doubled lol what happened', 'price_move', 'SNOW', DW),
  c('paraphrase', 'Is there a good explanation for the jump in Pfizer?', 'price_move', 'PFE', DW),
  c('false_premise', 'What was behind the crash in Walmart shares?', 'price_move', 'WMT', W),
  c('paraphrase', 'Would old-school value folks find Ford attractive?', 'valuation', 'F', D),
  c(
    'paraphrase',
    'Is Coca-Cola a sensible buy for someone who hates overpaying?',
    'valuation',
    'KO',
    D,
  ),
  c(
    'paraphrase',
    'What am I really paying for each dollar of Microsoft profit?',
    'valuation',
    'MSFT',
    D,
  ),
  c('paraphrase', 'Is the market being too generous with Tesla?', 'valuation', 'TSLA', D),
  c('paraphrase', 'Could I find the same business as Lowe’s for less?', 'valuation', 'LOW', DC),
  c('informal', 'amd price kinda insane no?', 'valuation', 'AMD', D),
  c('paraphrase', 'Is the bleeding in Intel over?', 'technical', 'INTC', D),
  c('paraphrase', 'At what price does Apple usually find buyers?', 'technical', 'AAPL', D),
  c('paraphrase', 'Is the downtrend in Starbucks losing its grip?', 'technical', 'SBUX', D),
  c('paraphrase', 'Has Disney made a low that will hold?', 'technical', 'DIS', D),
  c('informal', 'is nike done dumping', 'technical', 'NKE', D),
  c('paraphrase', 'Does Adobe look tired on the way down?', 'technical', 'ADBE', D),
  c('paraphrase', 'How could my investment in Netflix go badly?', 'company_risk', 'NFLX', D),
  c(
    'paraphrase',
    'What is the ugliest scenario for Coinbase?',
    ['company_risk', 'scenario_analysis'],
    'COIN',
    DS,
  ),
  c('paraphrase', 'Tell me why I should not own Palantir', 'company_risk', 'PLTR', DW),
  c('paraphrase', 'Which clouds are hanging over Eli Lilly?', 'company_risk', 'LLY', D),
  c(
    'paraphrase',
    'What is the one thing that could really hurt Costco?',
    'company_risk',
    'COST',
    DS,
  ),
  c('paraphrase', 'What do short sellers have right about Tesla?', 'company_risk', 'TSLA', D),
  c('informal', 'anything sketchy about super micro?', 'company_risk', 'SMCI', D),
  c(
    'paraphrase',
    'Will Meta be the same company when Zuckerberg is gone?',
    'leadership',
    'META',
    DS,
  ),
  c('paraphrase', 'Is there a deep bench behind Satya Nadella?', 'leadership', 'MSFT', D),
  c(
    'paraphrase',
    'How has Berkshire changed since Buffett handed over?',
    'leadership',
    'BRK.B',
    DC,
  ),
  c('paraphrase', 'Whose hands is Disney in now?', 'leadership', 'DIS', D),
  c('paraphrase', 'How much of Tesla is really Elon Musk?', 'leadership', 'TSLA', D),
  c('paraphrase', 'Would NVIDIA lose its magic if Jensen Huang walked?', 'leadership', 'NVDA', DS),
  c(
    'paraphrase',
    'What portion of Pfizer’s sales are international?',
    'geopolitical_exposure',
    'PFE',
    D,
    GEO,
  ),
  c(
    'paraphrase',
    'Does Netflix make more at home or in other countries?',
    'geopolitical_exposure',
    'NFLX',
    DC,
    GEO,
  ),
  c(
    'paraphrase',
    'Where in the world does Qualcomm sell its chips?',
    'geopolitical_exposure',
    'QCOM',
    D,
    GEO,
  ),
  c(
    'paraphrase',
    'Is Starbucks counting on China for growth?',
    'geopolitical_exposure',
    'SBUX',
    D,
    GEO,
  ),
  c('paraphrase', 'How American is Ford’s revenue?', 'geopolitical_exposure', 'F', D, GEO),
  c('page_aware', 'Have I missed the boat on Broadcom at these prices?', 'valuation', 'AVGO', D, {
    page: MOCK,
  }),
  c(
    'page_aware',
    'Should Oracle’s debt scare me?',
    ['company_risk', 'fundamentals'],
    'ORCL',
    [D, 'strategic'],
    { page: MOCK },
  ),
  c(
    'page_aware',
    'Which of these would hurt me the most in a bad week?',
    'portfolio_risk',
    'portfolio',
    D,
    { page: MOCK },
  ),
  c('compound', 'What pushed Micron up, and has it run too far?', 'price_move', 'MU', W, {
    also: ['technical'],
  }),
  c(
    'compound',
    'How global is McDonald’s, and what could trip it up?',
    'geopolitical_exposure',
    'MCD',
    DS,
    { also: ['company_risk'] },
  ),
  c(
    'compound',
    'Is Salesforce cheap enough for a value investor, and who runs it now?',
    'valuation',
    'CRM',
    D,
    { also: ['leadership'] },
  ),
  c('follow_up', 'So who takes the wheel after him?', 'leadership', 'NVDA', D, {
    after: NVDA('How dependent is NVIDIA on Jensen Huang?'),
  }),
  c('follow_up', 'Has it stopped sliding?', 'technical', 'NVDA', D, {
    after: NVDA('What is the bear case for NVIDIA?'),
  }),
  c(
    'follow_up',
    'What would a growth investor make of it?',
    ['valuation', 'fundamentals'],
    'NVDA',
    D,
    { after: NVDA('Who owns NVIDIA?') },
  ),
  c('paraphrase', 'What exactly is a moving average?', 'definition', null, D),
  c('paraphrase', 'I keep hearing about ROIC. What is it?', 'definition', null, D),
  c('paraphrase', 'How do you work out EV/EBITDA?', 'definition', null, D),
  c('paraphrase', 'What did Buffett sell last quarter?', 'ownership', null, D),
  c('paraphrase', 'What is Amazon’s operating margin?', 'fundamentals', 'AMZN', D),
];
