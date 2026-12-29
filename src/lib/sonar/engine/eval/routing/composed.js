/**
 * Questions that need several capabilities at once (Dec 28 2026), with the capabilities each
 * must bring together. From the brief that asked for composition, and used in development, so
 * they show that the parts are combined and measure nothing else.
 */
import { c } from './case.js';

const D = ['descriptive', 'comparative', 'diagnostic', 'scenario', 'predictive'];
const k = (q, primary, entity, needs) => ({ ...c('compound', q, primary, entity, D), needs });

export const COMPOSED = [
  k(
    'Is the market underestimating the risks of Microsoft’s AI spending?',
    ['company_risk', 'fundamentals'],
    'MSFT',
    ['corporate_risk', 'capital_investment'],
  ),
  k('Is Amazon spending too much to stay ahead?', 'fundamentals', 'AMZN', [
    'capital_investment',
    'competitive_position',
  ]),
  k('How much of Broadcom’s success is already priced in?', 'valuation', 'AVGO', [
    'growth_expectations',
    'valuation_multiples',
  ]),
  k(
    'Which companies would struggle if Washington stopped spending so freely?',
    'government_dependency',
    null,
    ['federal_procurement'],
  ),
  k('Why has Oracle’s rally weakened?', ['price_move', 'technical'], 'ORCL', ['price_catalysts']),
  k('Who took over from Warren Buffett at Berkshire Hathaway?', 'leadership', 'BRK.B', [
    'leadership',
  ]),
];
