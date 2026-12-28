/**
 * An independent set for routing by meaning (Dec 28 2026).
 *
 * Written, with every expectation, before the production embedder had scored a single capability
 * description, so neither the descriptions nor the acceptance values could be fitted to it.
 * Scored once after both were frozen; the first result is in
 * docs/sonar/evaluation/routing-meaning-2026-12-28.json. LOCKED: do not change the routing to
 * pass one of these. Write a new set instead. Same author as the routing, so it measures new
 * wording and not new readers.
 */
import { c } from './case.js';

const D = ['descriptive', 'comparative', 'diagnostic', 'scenario', 'predictive'];

export const HELDOUT_5 = [
  c(
    'indirect',
    'Does Palantir have to be perfect from here for buyers to do well?',
    'valuation',
    'PLTR',
    D,
  ),
  c(
    'indirect',
    'Am I arriving late to the party with Nvidia?',
    ['valuation', 'technical'],
    'NVDA',
    D,
  ),
  c(
    'indirect',
    'What would Adobe need to deliver to deserve its market cap?',
    'valuation',
    'ADBE',
    D,
  ),
  c(
    'indirect',
    'Is anyone left to purchase Costco at these levels?',
    ['valuation', 'ownership', 'technical'],
    'COST',
    D,
  ),
  c('indirect', 'Can Intel afford its factories?', 'fundamentals', 'INTC', D),
  c('indirect', 'Will Meta ever see a payback on its data centers?', 'fundamentals', 'META', D),
  c(
    'indirect',
    'Is Ford carrying more than it can handle?',
    ['fundamentals', 'company_risk'],
    'F',
    D,
  ),
  c('indirect', 'How deep are the pockets at Alphabet?', 'fundamentals', 'GOOGL', D),
  c(
    'indirect',
    'Does Starbucks still have the magic with its customers?',
    'fundamentals',
    'SBUX',
    D,
  ),
  c('indirect', 'Is AMD eating Intel’s lunch?', 'fundamentals', 'AMD', D),
  c('indirect', 'What shook PayPal shareholders this month?', 'price_move', 'PYPL', D),
  c('indirect', 'Something hit Nike. What was it?', 'price_move', 'NKE', D),
  c('indirect', 'Has the storm passed for Boeing shares?', ['technical', 'price_move'], 'BA', D),
  c('indirect', 'Is Tesla cooling off after its run?', 'technical', 'TSLA', D),
  c(
    'indirect',
    'Would Lockheed be in pain if Congress tightened its belt?',
    'government_dependency',
    'LMT',
    D,
  ),
  c(
    'indirect',
    'Who signs the checks at Booz Allen, the taxpayer or private clients?',
    'government_dependency',
    'BAH',
    D,
  ),
  c(
    'indirect',
    'Is Apple a citizen of the world or mostly an American seller?',
    'geopolitical_exposure',
    'AAPL',
    D,
  ),
  c(
    'indirect',
    'How badly would a fight over Taiwan land on Qualcomm?',
    'geopolitical_exposure',
    'QCOM',
    D,
  ),
  c(
    'indirect',
    'Is there a plan for the day Jamie Dimon is no longer around at JPMorgan?',
    'leadership',
    'JPM',
    D,
  ),
  c('indirect', 'Would Nvidia be the same company under somebody else?', 'leadership', 'NVDA', D),
  c('indirect', 'Are the pros sneaking out of Snowflake?', 'ownership', 'SNOW', D),
  c('indirect', 'Whose hands is Coca-Cola stock in?', 'ownership', 'KO', D),
  c(
    'indirect',
    'Does Amazon have friends in high places in Washington?',
    'political_regulatory',
    'AMZN',
    D,
  ),
  c('indirect', 'Could the courts carve up Google?', 'political_regulatory', 'GOOGL', D),
  c('indirect', 'Where is the soft ice under Netflix?', 'company_risk', 'NFLX', D),
  c('indirect', 'Tell me the ugly version of the Tesla story.', 'company_risk', 'TSLA', D),
  c('indirect', 'What is everyone too polite to say about Disney?', 'company_risk', 'DIS', D),
  c(
    'compound',
    'Is Oracle borrowing too much for AI, and does its price already assume it works?',
    'fundamentals',
    'ORCL',
    D,
    { also: ['valuation'] },
  ),
  c(
    'compound',
    'Does Micron make good money, and who has been building a position?',
    'fundamentals',
    'MU',
    D,
    { also: ['ownership'] },
  ),
  c('compound', 'Why did Eli Lilly slide, and is it a fair price now?', 'price_move', 'LLY', D, {
    also: ['valuation'],
  }),
];
