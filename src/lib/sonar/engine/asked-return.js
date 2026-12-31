/**
 * Share price change over the period a question names (Dec 31 2026). "How have chip stocks done
 * this week?" was answered with the year to date. The price source gives fixed lengths; one it does
 * not give is said to be missing and never replaced by a longer one without a word.
 *
 * Pure. Tested in scripts/check-sonar-portfolio-period.mjs.
 */
import { overPeriod, periodWords, readPeriod } from '../portfolio/period.js';

/* The reader's period to the source's column. A trading week is five sessions. */
const COLUMN = {
  '1D': '1D', '1W': '5D', '1M': '1M', '3M': '3M', '6M': '6M', YTD: 'ytd', '1Y': '1Y', '3Y': '3Y', '5Y': '5Y',
}; // prettier-ignore

/* The source measures back from its last close. For a week, month or quarter of the calendar it has only the
   same length up to now, and the words say that is what is shown. */
const NEAREST = { PW: '1W', PM: '1M', PQ: '3M', QTD: '3M', '5S': '1W', '1S': '1D' };

/** @returns {null | { code, column: string|null, words, over }} null when the question names none */
export function askedReturn(question, now = Date.now()) {
  const p = readPeriod(question, now);
  if (!p) return null;
  const code = NEAREST[p.code] || p.code;
  return code
    ? { code, column: COLUMN[code] || null, words: periodWords(code), over: overPeriod(code) }
    : { code: null, column: null, words: p.words, over: null };
}

/** Rows with the asked figure, best first; rows without it are left out, never filled. */
export const rankAsked = (rows) =>
  rows
    .filter((r) => r.asked != null)
    .sort((a, b) => b.asked - a.asked)
    .map((r) => ({ ...r, basis: 'asked' }));
