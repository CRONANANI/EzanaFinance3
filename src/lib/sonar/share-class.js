/**
 * Share classes carry a dot here (BRK.B) and a dash at the market data provider (BRK-B). A lookup
 * that stopped at the dot searched for "BRK" and found nothing, so a question about Berkshire
 * Hathaway reached no source (Dec 27 2026). Pure and client-safe.
 */
export const CLASS_TICKER = /\$([A-Za-z]{1,5}(?:[.-][A-Za-z])?)(?![A-Za-z])/;

/** The ticker a "$" names, spelled with a dot, or null. */
export function dollarTicker(text) {
  const m = String(text || '').match(CLASS_TICKER);
  return m ? m[1].toUpperCase().replace('-', '.') : null;
}

/** The provider's spelling of a ticker, for a request's `symbol` or `symbols`. */
export const providerSymbol = (t) =>
  String(t || '').replace(/^([A-Za-z]{1,5})\.([A-Za-z])$/, '$1-$2');
export const providerParams = (params) =>
  params?.symbol ? { ...params, symbol: providerSymbol(params.symbol) } : params;

/* Listed classes of one company, the usual one first. Two of them are one business and one exposure. */
const CLASSES = [
  ['GOOGL', 'GOOG'],
  ['BRK.B', 'BRK.A'],
  ['FOXA', 'FOX'],
  ['NWSA', 'NWS'],
  ['UAA', 'UA'],
  ['LEN', 'LEN.B'],
  ['HEI', 'HEI.A'],
  ['BF.B', 'BF.A'],
  ['LBRDK', 'LBRDA'],
  ['LBTYA', 'LBTYK'],
  ['Z', 'ZG'],
];
const ISSUER = new Map(CLASSES.flatMap((c) => c.map((t) => [t, c[0]])));
const dotted = (t) =>
  String(t || '')
    .toUpperCase()
    .replace(/^([A-Z]{1,5})[-/]([A-Z])$/, '$1.$2');
/** The one ticker a company's listed classes are counted under. Any other ticker is itself. */
export const issuerOf = (t) => ISSUER.get(dotted(t)) || dotted(t);
