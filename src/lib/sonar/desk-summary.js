// src/lib/sonar/desk-summary.js
// The Desk Summary card (Sonar research workspace, Nov 13 2026): pure view helpers shared by
// the ping, country and research boards, so all three cards read the same. No I/O; tested in
// scripts/check-sonar-workspace.mjs.

export const MODE_LABEL = {
  quick: 'Quick ping',
  standard: 'Standard research',
  deep: 'Deep research',
};

/** When the answer was produced, in the reader's locale, from the answer's own timestamp. */
export function answeredLabel(iso, locale = undefined) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(t));
}

/** A date-only label ("Nov 12, 2026") for "Data as of" and source rows. */
export function dayLabel(value, locale = undefined) {
  const s = String(value || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T12:00:00Z`);
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(t));
}

const DESCRIPTOR = {
  dataset: 'Ezana dataset',
  publisher: 'Data publisher',
  web: 'Web page',
  news: 'News',
};

/* Dec 1 2026 (Sonar card colour system): the source-type badge. E Ezana datasets (data Ezana
   holds or computes), S SEC and corporate filings (and other official filings), R supporting
   research (web, news, publications, outside research), I industry registry (classification).
   Read from what the source is, never from its name's first letter. */
export const SOURCE_BADGE = {
  ezana: 'E',
  filing: 'S',
  research: 'R',
  registry: 'I',
};
const REGISTRY_RE = /\b(registry|industry classification|industry codes?|SIC\b|NAICS)/i;
const FILING_RE =
  /\b(SEC|EDGAR|XBRL|13F|13D|13G|10-K|10-Q|8-K|20-F|40-F|Form \d|proxy|DEF 14A|annual report|filings?)\b/i;

/** -> 'ezana' | 'filing' | 'research' | 'registry'. A structured dataset or data publisher
 * row is served from Ezana's datasets (E) unless it is a filing or the registry; only web
 * pages, news and outside research are supporting research (R). */
export function sourceType(r) {
  const text = `${r?.label || ''} ${r?.sub || ''} ${r?.name || ''}`;
  if (REGISTRY_RE.test(text)) return 'registry';
  if (FILING_RE.test(text)) return 'filing';
  if (r?.kind === 'web' || r?.kind === 'news' || r?.kind === 'research') return 'research';
  return 'ezana';
}

/* Evidence categories (engine/domains EVIDENCE_CATEGORIES) to their badge type. */
export const CATEGORY_SOURCE_TYPE = {
  ezana_datasets: 'ezana',
  market_data: 'ezana',
  calculated: 'ezana',
  historical: 'ezana',
  corporate_filings: 'filing',
  government_records: 'filing',
  news: 'research',
  supporting_research: 'research',
};

/**
 * The Evidence and sources rows from a board's resources (pingResources / researchResources:
 * [{ key, kind, label, sub, href, external, date? }]). A web page or news story is named by its
 * site and described by its own title; a dataset or publisher by its own name and category.
 * -> [{ key, name, initial, type, descriptor, date, href, external }] (initial is the source
 * type's badge letter, type one of SOURCE_BADGE's keys)
 */
export function deskSourceRows(resources, max = 3) {
  return (Array.isArray(resources) ? resources : [])
    .filter((r) => r && r.label)
    .slice(0, max)
    .map((r) => {
      const page = r.kind === 'web' || r.kind === 'news';
      const name = String((page ? r.sub : r.label) || r.label).trim();
      const type = sourceType(r);
      return {
        key: r.key || `${r.kind}:${r.label}`,
        name,
        type,
        initial: SOURCE_BADGE[type],
        descriptor: page ? String(r.label) : String(r.sub || DESCRIPTOR[r.kind] || ''),
        date: r.date ? dayLabel(r.date) : null,
        href: r.href || null,
        external: Boolean(r.external),
      };
    });
}

/** Takeaways: the payload's own when it has two or more, else the board's fallback list. */
export function deskTakeaways(primary, fallback = []) {
  const clean = (list) =>
    (Array.isArray(list) ? list : []).map((t) => String(t || '').trim()).filter(Boolean);
  const a = clean(primary);
  if (a.length >= 2) return a.slice(0, 5);
  const b = clean(fallback);
  return b.length >= 2 ? b.slice(0, 5) : [];
}

/** Summary paragraphs from the payload's summary string ("\n\n" between paragraphs). */
export const summaryParas = (summary) =>
  String(summary || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3);

/* Dec 1 2026 (Sonar card colour system): a takeaway's marker states its status, never its
   card role. A company held for data review is an amber ring, one that missed a condition a
   slate dot, a verified finding emerald. Read from the takeaway's own words. */
const HELD_RE = /\b(held for (data )?review|pending (data )?review|not ranked|off the scale)\b/i;
const MISSED_RE =
  /\b(failed|missed|near miss(es)?|not (a )?match(es)?|but (failed|missed)|did not pass)\b/i;
export function takeawayStatus(text) {
  const t = String(text || '');
  if (HELD_RE.test(t)) return 'held';
  if (MISSED_RE.test(t)) return 'missed';
  return 'answer';
}
