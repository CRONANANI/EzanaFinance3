/**
 * The companies a question names, without a database (Phase IV-B). Production resolves the
 * subject again with its alias table; this only tells a new subject from a follow-up.
 * Pure and client-safe.
 */
import { canonicalMatches } from '../canonical-entities.js';
import { mentionedCompanies } from '../company-mentions.js';
import { TICKER_BLOCKLIST } from '../understand/blocklist.js';
import { getTickerMeta } from '../../tickerSearchData.js';

/* Names that are also words: read as a company only with a capital, inside the sentence. */
const CASED = { Visa: 'V', Meta: 'META', Target: 'TGT', Gap: 'GAP', Block: 'XYZ' };

export function companiesNamed(question) {
  const q = String(question || '');
  const out = [];
  const add = (ticker, name, surface) => {
    if (ticker && !out.some((x) => x.ticker === ticker)) out.push({ ticker, name, surface });
  };
  for (const m of canonicalMatches(q)) if (m.type === 'company') add(m.id, m.label, m.surface);
  for (const m of mentionedCompanies(q)) add(m.ticker, m.name, m.surface);
  for (const m of q.matchAll(/(\$?)\b([A-Z]{1,5}(?:\.[A-Z])?)\b/g)) {
    const cued = m[1] === '$' || q.slice(m.index + m[0].length).startsWith(':');
    if (!cued && (m[2].length < 2 || TICKER_BLOCKLIST.has(m[2]))) continue;
    const meta = getTickerMeta(m[2]);
    if (meta) add(m[2], meta.name, m[2]);
  }
  for (const m of q.matchAll(/(?<=\S\s)(Visa|Meta|Target|Gap|Block)\b/g)) {
    const meta = getTickerMeta(CASED[m[1]]);
    if (meta) add(meta.ticker, meta.name, m[1]);
  }
  return out;
}
