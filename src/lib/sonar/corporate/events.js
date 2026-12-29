/**
 * Company events from Form 8-K (Dec 28 2026).
 *
 * A company must file an 8-K within four business days of a material event and label it with item
 * numbers. The SEC publishes those numbers with the filing list, so an event can be typed and
 * dated without reading the document: 5.02 is an officer or director change, 2.02 is results,
 * 1.01 an agreement, 2.01 a completed acquisition or sale. The event date and the filing date are
 * both kept, since they differ.
 *
 * Pure: the reader is engine/sources-corporate.js.
 */
export const EVENTS_VERSION = 'corporate-events-v1';

/* [type, label, how much it can explain a price move (catalysts/analysis.js weight)] */
export const ITEMS = {
  1.01: ['agreement', 'Entered a material agreement', 2],
  1.02: ['agreement', 'Ended a material agreement', 2],
  1.03: ['distress', 'Bankruptcy or receivership', 3],
  1.05: ['incident', 'Material cybersecurity incident', 2],
  2.01: ['acquisition', 'Completed an acquisition or sale of assets', 2],
  2.02: ['earnings', 'Reported results', 3],
  2.03: ['financing', 'Took on a material financial obligation', 1],
  2.05: ['restructuring', 'Restructuring costs', 2],
  2.06: ['impairment', 'Material impairment', 2],
  3.01: ['listing', 'Listing standard notice', 2],
  4.01: ['auditor', 'Changed auditor', 1],
  4.02: ['restatement', 'Earlier financial statements can no longer be relied on', 3],
  5.01: ['control', 'Change in control', 3],
  5.02: ['leadership', 'Officer or director change', 2],
  5.07: ['vote', 'Shareholder vote results', 1],
  7.01: ['disclosure', 'Regulation FD disclosure', 1],
  8.01: ['other', 'Other event', 1],
};
const RANK = Object.keys(ITEMS);

/** The reportable items of one filing, most material first; 9.01 (exhibits) says nothing. */
export function itemsOf(raw) {
  return String(raw || '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => ITEMS[Number(x)])
    .map((x) => ({
      item: x,
      type: ITEMS[Number(x)][0],
      label: ITEMS[Number(x)][1],
      weight: ITEMS[Number(x)][2],
    }))
    .sort((a, b) => b.weight - a.weight || RANK.indexOf(a.item) - RANK.indexOf(b.item));
}

const day = (x) => (/^\d{4}-\d{2}-\d{2}/.test(String(x || '')) ? String(x).slice(0, 10) : null);

/**
 * 8-K filings from the SEC's filing list (`filings.recent`, arrays side by side).
 * @returns {Array<{ accession, filedAt, eventDate, items, type, label, primaryDocument, amended }>} newest first
 */
export function eventsFrom(submissions, { since = null, until = null } = {}) {
  const r = submissions?.filings?.recent;
  if (!Array.isArray(r?.form)) return [];
  const out = [];
  for (let i = 0; i < r.form.length; i += 1) {
    if (!/^8-K(\/A)?$/.test(r.form[i])) continue;
    const filedAt = day(r.filingDate?.[i]);
    if (!filedAt || (since && filedAt < since) || (until && filedAt > until)) continue;
    const items = itemsOf(r.items?.[i]);
    if (!items.length) continue;
    out.push({
      accession: r.accessionNumber?.[i] || null,
      acceptedAt: r.acceptanceDateTime?.[i] || null,
      filedAt,
      eventDate: day(r.reportDate?.[i]),
      items,
      type: items[0].type,
      label: items[0].label,
      primaryDocument: r.primaryDocument?.[i] || null,
      amended: r.form[i].endsWith('/A'),
    });
  }
  return out.sort((a, b) => b.filedAt.localeCompare(a.filedAt));
}

/* A person's name keeps its accents. */
const MARKS = {
  acute: '\u0301',
  grave: '\u0300',
  circ: '\u0302',
  uml: '\u0308',
  tilde: '\u0303',
  cedil: '\u0327',
  ring: '\u030a',
  caron: '\u030c',
};
const character = (n) =>
  n === 8211 || n === 8212
    ? '-'
    : n > 31 && n < 0x10ffff && ![160, 173, 8203].includes(n)
      ? String.fromCodePoint(n)
      : ' ';
/** The text of an HTML filing, one line per block. */
export function plainText(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|tr|h\d|li)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&(?:rsquo|lsquo|#8217|#8216|#39);/gi, "'")
    .replace(/&(?:rdquo|ldquo|#8220|#8221|quot);/gi, '"')
    .replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => character(parseInt(n, x ? 16 : 10)))
    .replace(/&([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron|slash);/gi, (_, l, mark) =>
      `${l}${MARKS[mark.toLowerCase()] || ''}`.normalize('NFC'),
    )
    .replace(/&(?:n|m)dash;/gi, '-')
    .replace(/&\w+;/g, ' ')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** The part of an 8-K under one item, up to the next item or the signature. */
export function itemSection(text, item) {
  const t = String(text || '');
  const at = t.search(new RegExp(`\\bitem\\s*${String(item).replace('.', '\\.')}\\b`, 'i'));
  if (at < 0) return '';
  const rest = t.slice(at + 8);
  const end = rest.search(/\bitem\s*\d\.\d{2}\b|\bsignatures?\b/i);
  return (end < 0 ? rest : rest.slice(0, end)).slice(0, 6000);
}
