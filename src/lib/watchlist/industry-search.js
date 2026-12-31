/**
 * Companies by the words of an industry or a name, for the New watchlist dialog (Dec 31 2026).
 * Pure: the rows come from company_industry, each company's industry as it is registered with
 * the SEC. The route is /api/watchlists/suggest.
 */

/* Words of a list's name that say nothing about a company. */
const FILLER = new Set(
  'the and for with from that this into stock stocks share shares company companies corp inc list watchlist watch my our top best good great new big small large cap leaders leader leading plays play picks pick ideas idea names name favorite favourites favorites long short term buy sell hold growth value sector industry industries makers maker producers producer services service products product related other general misc group holdings holding global international american america usa united states'.split(
    ' ',
  ),
);

/** The words worth looking up, at most four. */
export function searchWords(text) {
  return [
    ...new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N} ]+/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !FILLER.has(w))
        .map((w) => (w.length > 4 ? w.replace(/ies$/, '').replace(/([^s])s$/, '$1') : w)),
    ),
  ].slice(0, 4);
}

/* Warrants, units, preferred shares and foreign lines carry a fifth letter or a suffix. */
const COMMON = /^[A-Z]{1,4}([.-][AB])?$/;
const SMALL = new Set(['and', 'of', 'the', 'for', 'in', 'to', 'no', 'or']);

/** "Retail-Grocery Stores" and "Services-Prepackaged Software, NEC" as a reader would write them. */
export function industryLabel(text) {
  return String(text || '')
    .replace(/^(Services|Wholesale)-/i, '')
    .replace(/^Retail-(?=Retail)/i, '')
    .replace(/^Retail-/i, 'Retail: ')
    .replace(/\s*\((?:no|except)[^)]*\)/gi, '')
    .replace(/,? NEC$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "NUCOR CORP" as "Nucor Corp". A name already in mixed case is left alone. */
export function companyName(text) {
  const t = String(text || '')
    .replace(/\s*[/\\]+[A-Z]{2,3}[/\\]*\s*$/, '')
    .trim();
  if (/[a-z]/.test(t)) return t;
  return t
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) =>
      i && SMALL.has(w)
        ? w
        : w.length <= 3 && !/[aeiou]/.test(w)
          ? w.toUpperCase()
          : w[0].toUpperCase() + w.slice(1),
    )
    .join(' ');
}

/**
 * The rows that fit, best first: every word in the industry, then a name that begins with the
 * words, then some of the words. Equal rows go by size.
 * @param {Array<{ ticker, cik, entity_name, sic_description }>} rows
 * @param {Map<string, number>} size  total assets in US dollars by ticker
 */
export function rankCompanies(rows, words, size = new Map(), max = 12) {
  const has = (text, w) => new RegExp(`(^|[^a-z])${w}`, 'i').test(text || '');
  const seen = new Set();
  return (rows || [])
    .filter((r) => COMMON.test(r.ticker || ''))
    .map((r) => {
      const industry = words.filter((w) => has(r.sic_description, w)).length;
      const name = words.filter((w) => has(r.entity_name, w)).length;
      const whole = industry === words.length || name === words.length;
      return { r, n: Math.max(industry, name) + (whole ? 10 : 0), size: size.get(r.ticker) || 0 };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || b.size - a.size || a.r.ticker.localeCompare(b.r.ticker))
    .filter((x) => {
      /* Two share classes are one company. */
      const key = x.r.cik || x.r.ticker;
      return seen.has(key) ? false : seen.add(key);
    })
    .slice(0, max)
    .map(({ r }) => ({
      symbol: r.ticker,
      name: companyName(r.entity_name) || r.ticker,
      sector: industryLabel(r.sic_description),
    }));
}
