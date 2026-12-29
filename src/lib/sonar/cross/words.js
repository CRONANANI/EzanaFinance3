/** Number words for the cross-dataset part, the same as the scenario ones. */
export { money, ok, pct, share, signed } from '../scenario/figures.js';
/** A title from outside, short and on one line. */
export const oneLine = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
