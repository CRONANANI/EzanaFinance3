/**
 * The ideas in a text: its words without the common ones, each read as the one word for its meaning. What a
 * question names is compared with what a component is for (select.js) and with a figure's label (emphasis.js).
 * Fixed lists, no model. Pure.
 */
const COMMON = new Set(
  'the and for with from that this what which when does did has have had was were are how why who into over past last week month year years quarter company portfolio my your their its our been being much many more most than about would could should'.split(
    ' ',
  ),
);
/* One idea, several words. Each group reads as its first word. */
const SAME = [
  ['revenue', 'sales', 'turnover', 'topline'],
  ['margin', 'margins', 'profitability', 'profitable'],
  ['cash', 'fcf', 'cashflow'],
  ['earnings', 'profit', 'income', 'eps'],
  ['capex', 'capital', 'investment', 'spending'],
  ['contract', 'contracts', 'obligations', 'awards', 'government', 'federal'],
  ['holder', 'holders', 'institutions', 'institutional', 'funds', 'ownership', 'owns'],
  ['segment', 'segments', 'business', 'divisions'],
  ['region', 'regions', 'geographic', 'geography', 'countries', 'china'],
  ['valuation', 'multiple', 'multiples', 'expensive', 'cheap', 'overvalued', 'undervalued', 'price to earnings'],
  ['debt', 'leverage', 'borrowing', 'refinancing', 'maturity', 'maturities'],
  ['trades', 'congress', 'congressional', 'senators'],
  ['peer', 'peers', 'competitors', 'rivals'],
  ['rsi', 'overbought', 'oversold', 'momentum'],
  ['volatility', 'volatile', 'swings'],
  ['return', 'returned', 'performance', 'performed'],
  ['growth', 'grow', 'growing', 'grew', 'grown'],
  ['insider', 'insiders'],
  ['buying', 'buy', 'buys', 'bought', 'purchase', 'purchased', 'purchases', 'purchasing', 'accumulating'],
  ['selling', 'sell', 'sells', 'sold'],
  ['diversification', 'diversified', 'diversify', 'concentrated', 'concentration'],
  ['forecast', 'forecasts', 'estimate', 'estimates', 'expected', 'consensus', 'projected'],
  ['odds', 'probability', 'chance', 'likelihood', 'polymarket', 'kalshi'],
  ['supply', 'supplier', 'suppliers', 'chain'],
  ['rule', 'rules', 'regulation', 'regulations', 'regulatory', 'regulators', 'tariff', 'tariffs'],
  ['stake', 'stakes', 'activist', 'activists'],
  ['correlation', 'correlated', 'correlate', 'correlates', 'correlations'],
  ['pay', 'paid', 'compensation', 'salary'],
]; // prettier-ignore
const BASE = new Map(SAME.flatMap(([base, ...rest]) => [base, ...rest].map((w) => [w, base])));

/** The ideas in a text, common words left out. */
export function ideasOf(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !COMMON.has(w));
  return new Set(words.map((w) => BASE.get(w) || BASE.get(w.replace(/s$/, '')) || w));
}
