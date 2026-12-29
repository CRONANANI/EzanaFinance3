/**
 * The companies of the S&P 500, from the newest holdings filed by a fund that tracks it (Dec 29 2026).
 *
 * The index itself is licensed; the fund's holdings are a public filing. So the list is as of that filing, and a
 * company that joined or left since is missed. Every answer that uses it gives the date.
 *
 * Pure.
 */
import { issuerOf } from '../sonar/share-class.js';

export const SP500 = {
  id: 'sp500',
  label: 'S&P 500',
  fund: 'VOO',
  source: 'Holdings filed by an S&P 500 index fund (Form N-PORT)',
};
/* Fewer than this is a broken read, not an index, and the stored list stays. */
export const LEAST_MEMBERS = 480;

/* Companies registered abroad whose security number has no ticker in the shared map. Read by hand, Dec 29 2026. */
const BY_HAND = {
  G0176J109: 'ALLE',
  G0250X107: 'AMCR',
  G0450A105: 'ACGL',
  G2004J103: 'CCL',
  G25508105: 'CRH',
  G3223R108: 'EG',
  G3265R107: 'APTV',
  G491BT108: 'IVZ',
  G66721104: 'NCLH',
  G7S00T104: 'PNR',
  G8267P108: 'SW',
  G8473T100: 'STE',
  G96629103: 'WTW',
  H11356104: 'BG',
  N53745100: 'LYB',
};
/* "AES Corp/The" and "Prologis Inc/MD" are how the fund files a name, not how it is said. */
const tidy = (n) =>
  String(n || '')
    .replace(/\/[A-Za-z]{2,4}$/, '')
    .trim();
/* Gone from every list of tickers since the report. */
const CIK_BY_HAND = { KVUE: '1944048', PSKY: '2041610', WBD: '1437107' };
const plain = (t) =>
  String(t || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

const isShare = (l) => l.asset_category === 'EC' && Boolean(l.cusip);
const tickerOf = (l) => issuerOf(l.ticker || BY_HAND[l.cusip] || '');
/** One ticker for each company held. */
export const tickersOf = (lines) => [
  ...new Set((lines || []).filter(isShare).map(tickerOf).filter(Boolean)),
];

/**
 * @param {Array<{ name, cusip, ticker, asset_category }>} lines  one report of the fund
 * @param {object} tickerMap  the SEC's own list of tickers and company numbers
 * @param {Array<{ ticker, cik }>} [filed]  company numbers known from filings read before
 * @returns {{ members: Array<{ cik, ticker, company }>, unmatched: string[] }}
 *   `unmatched`: shares the fund holds that no company number was found for. Rights and cash are not shares.
 */
export function membersFrom(lines, tickerMap, filed = []) {
  const byTicker = new Map();
  for (const r of Object.values(tickerMap || {}))
    if (r?.ticker && r.cik_str != null && !byTicker.has(plain(r.ticker)))
      byTicker.set(plain(r.ticker), { cik: String(r.cik_str), title: r.title });
  for (const f of filed)
    if (f.cik && !byTicker.has(plain(f.ticker)))
      byTicker.set(plain(f.ticker), { cik: String(Number(f.cik)), title: null });
  for (const [t, cik] of Object.entries(CIK_BY_HAND))
    if (!byTicker.has(t)) byTicker.set(t, { cik, title: null });
  const members = new Map();
  const unmatched = [];
  for (const l of lines || []) {
    if (!isShare(l)) continue;
    const ticker = tickerOf(l);
    const hit = ticker ? byTicker.get(plain(ticker)) : null;
    if (!hit) unmatched.push(l.name || l.cusip);
    else if (!members.has(hit.cik))
      members.set(hit.cik, { cik: hit.cik, ticker, company: tidy(l.name) || hit.title });
  }
  return { members: [...members.values()], unmatched };
}
