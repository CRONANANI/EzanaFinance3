/**
 * Sector names as a suggested question writes them (Dec 27 2026). Only names the portfolio
 * reader resolves back to the same sector are listed (portfolio/vocabulary.js; checked in
 * scripts/check-sonar-questions.mjs), so a sector question can never be about another one.
 */
export const SONAR_SECTORS = {
  'Information Technology': 'technology',
  Technology: 'technology',
  'Health Care': 'healthcare',
  Healthcare: 'healthcare',
  Financials: 'financials',
  'Financial Services': 'financials',
  Energy: 'energy',
  Industrials: 'industrials',
  Utilities: 'utilities',
  'Consumer Staples': 'consumer staples',
  'Consumer Discretionary': 'consumer discretionary',
  Materials: 'materials',
  'Real Estate': 'real estate',
  'Communication Services': 'communications',
};
