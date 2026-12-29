/**
 * Independent wordings of the seven investor-language ideas (Dec 27 2026).
 *
 * Written after the routing was frozen (commit 2720331d), with every expectation set before the
 * first run. The first result, by question, is in
 * docs/sonar/evaluation/routing-investor-language-2026-12-27.json. It
 * scored 27 of 54 and was then used to widen the ideas, so it is a regression set now and
 * heldout-4.js is the check that followed.
 *
 * Its limit: the author of the routing also wrote these, so it measures new wording, not new
 * readers.
 */
import { MOCK, NVDA, c } from './case.js';

const D = 'descriptive';
const W = 'diagnostic';
const DC = ['descriptive', 'comparative'];
const DS = ['descriptive', 'scenario'];
const DW = ['descriptive', 'diagnostic'];

export const HELDOUT_3 = [
  /* what moved it */
  c(
    'paraphrase',
    'Who or what is responsible for the pop in Netflix this month?',
    'price_move',
    'NFLX',
    W,
  ),
  c(
    'paraphrase',
    "What's got people so excited about Micron all of a sudden?",
    'price_move',
    'MU',
    DW,
  ),
  c('informal', 'boeing took off like a rocket, how come', 'price_move', 'BA', W),
  c('paraphrase', 'Was it earnings that sent Adobe tumbling?', 'price_move', 'ADBE', DW),
  c(
    'paraphrase',
    'Can you trace what happened to PayPal shares last quarter?',
    'price_move',
    'PYPL',
    DW,
  ),
  c('false_premise', 'What triggered the collapse in Costco this year?', 'price_move', 'COST', W),
  /* price and style */
  c('paraphrase', 'Does Pfizer pass the value test?', 'valuation', 'PFE', D),
  c(
    'paraphrase',
    'Is there anything here for a Benjamin Graham disciple in Intel?',
    'valuation',
    'INTC',
    D,
  ),
  c(
    'paraphrase',
    'Would a dividend investor be happy with Verizon?',
    ['valuation', 'fundamentals'],
    'VZ',
    D,
  ),
  c('paraphrase', 'Am I getting ripped off at this price for Palantir?', 'valuation', 'PLTR', D),
  c(
    'paraphrase',
    'How much of a premium does Chipotle carry over its rivals?',
    'valuation',
    'CMG',
    DC,
  ),
  c('informal', 'is starbucks on sale rn', 'valuation', 'SBUX', D),
  c(
    'paraphrase',
    'Do I have to hold my nose at the price to own Eli Lilly?',
    'valuation',
    'LLY',
    D,
  ),
  /* the floor */
  c('paraphrase', 'Has Nike finally hit rock bottom?', 'technical', 'NKE', D),
  c('paraphrase', 'Is the slide in Boeing running out of sellers?', 'technical', 'BA', D),
  c('paraphrase', 'Where might buyers step in on Salesforce?', 'technical', 'CRM', D),
  c('informal', 'intel still a falling knife?', 'technical', 'INTC', D),
  c('paraphrase', 'Is Disney starting to level off after the drop?', 'technical', 'DIS', D),
  c('paraphrase', 'Does the chart say PayPal is turning a corner?', 'technical', 'PYPL', D),
  /* what could go wrong */
  c('paraphrase', 'What would make you nervous about holding Tesla?', 'company_risk', 'TSLA', D),
  c(
    'paraphrase',
    'Where is Microsoft most exposed if things turn sour?',
    'company_risk',
    'MSFT',
    DS,
  ),
  c('paraphrase', 'What are bulls ignoring about Palantir?', 'company_risk', 'PLTR', D),
  c('paraphrase', 'Give me the case against owning Netflix', 'company_risk', 'NFLX', D),
  c('paraphrase', 'What could blow up in the face of Uber investors?', 'company_risk', 'UBER', D),
  c('informal', 'whats the catch with broadcom', 'company_risk', 'AVGO', D),
  c(
    'paraphrase',
    'What are the biggest threats facing Eli Lilly over the next few years?',
    'company_risk',
    'LLY',
    D,
  ),
  /* after the leader */
  c(
    'paraphrase',
    'How would JPMorgan cope once Jamie Dimon is out of the picture?',
    'leadership',
    'JPM',
    DS,
  ),
  c('paraphrase', 'Is Tesla anything without Elon Musk?', 'leadership', 'TSLA', DS),
  c('paraphrase', 'Who carries the torch when Tim Cook goes?', 'leadership', 'AAPL', DS),
  c(
    'paraphrase',
    'Can Amazon keep its edge now that Bezos has moved on?',
    'leadership',
    'AMZN',
    DS,
  ),
  c('paraphrase', 'Who is steering Berkshire these days?', 'leadership', 'BRK.B', D),
  c(
    'paraphrase',
    'Does Oracle have a plan for the day Larry Ellison hangs it up?',
    'leadership',
    'ORCL',
    DS,
  ),
  /* where the money comes from */
  c('paraphrase', 'Is McDonald’s mostly an American business?', 'geopolitical_exposure', 'MCD', D, {
    sources: ['revenue_geo'],
  }),
  c('paraphrase', 'How global is Coca-Cola, really?', 'geopolitical_exposure', 'KO', D, {
    sources: ['revenue_geo'],
  }),
  c('paraphrase', 'What slice of Nike sales is made in Asia?', 'geopolitical_exposure', 'NKE', D, {
    sources: ['revenue_geo'],
  }),
  c(
    'paraphrase',
    'Does Procter & Gamble lean on emerging markets?',
    'geopolitical_exposure',
    'PG',
    D,
    { sources: ['revenue_geo'] },
  ),
  c(
    'paraphrase',
    'Break down Caterpillar revenue by part of the world',
    'geopolitical_exposure',
    'CAT',
    D,
    { sources: ['revenue_geo'] },
  ),
  c(
    'paraphrase',
    'If the dollar strengthens, how much of Microsoft is hit because it sells abroad?',
    'geopolitical_exposure',
    'MSFT',
    DS,
  ),
  /* first person, a company named, with and without a portfolio open */
  c('page_aware', 'Did I overpay for Oracle?', 'valuation', 'ORCL', D, { page: MOCK }),
  c('page_aware', 'Is Walmart too rich for my blood?', 'valuation', 'WMT', D, { page: MOCK }),
  c('page_aware', 'What should I be losing sleep over with AMD?', 'company_risk', 'AMD', D, {
    page: MOCK,
  }),
  c('page_aware', 'What in here should worry me most?', 'portfolio_risk', 'portfolio', D, {
    page: MOCK,
  }),
  /* two parts */
  c(
    'compound',
    'What lifted Oracle, and could it all come undone?',
    'price_move',
    'ORCL',
    ['diagnostic', 'scenario'],
    { also: ['company_risk'] },
  ),
  c(
    'compound',
    'Is Costco worth the premium, and how much of it is sold outside the US?',
    'valuation',
    'COST',
    DC,
    { also: ['geopolitical_exposure'] },
  ),
  c('compound', 'Has Nike bottomed, and who has been buying?', 'technical', 'NKE', D, {
    also: ['ownership'],
  }),
  /* a conversation */
  c('follow_up', 'What would worry you about it?', 'company_risk', 'NVDA', D, {
    after: NVDA('Is NVIDIA overvalued?'),
  }),
  c('follow_up', 'And how much of that is made overseas?', 'geopolitical_exposure', 'NVDA', D, {
    after: NVDA('How fast is NVIDIA revenue growing?'),
  }),
  c('follow_up', 'Is it finding its feet yet?', 'technical', 'NVDA', D, {
    after: NVDA('Why did NVIDIA fall?'),
  }),
  /* a term */
  c('paraphrase', 'What do people mean by margin of safety?', 'definition', null, D),
  c('paraphrase', 'In plain English, what is a drawdown?', 'definition', null, D),
  c('paraphrase', 'How is gross margin different from operating margin?', 'definition', null, DC),
  /* near misses that must stay where they were */
  c('paraphrase', 'What is Buffett buying these days?', 'ownership', null, D),
  c('paraphrase', 'Is Walmart opening more floor space?', ['general', 'fundamentals'], 'WMT', D),
  c('paraphrase', 'What is the free cash flow of Apple?', 'fundamentals', 'AAPL', D),
];
