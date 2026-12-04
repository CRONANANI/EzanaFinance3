/**
 * Federal Register: normalization and market-relevance classification for
 * /datasets/agency-rulings (Regulatory Winds, Dec 4 2026). Pure functions, no
 * I/O, so scripts/check-federal-register.mjs runs them on real captured
 * responses. The fetching lives in ./source.js.
 *
 * Classification is deterministic and explainable:
 *   1. Agency (official metadata, primary). Each tracked agency maps to one or
 *      more sectors; the reason recorded is "Published by <agency>".
 *   2. Keywords (secondary). A small set of specific phrases in the title or
 *      the source abstract can add a sector; the reason names the phrase and
 *      where it was found.
 * A sector tag never implies an effect on a particular company, and no ticker
 * is assigned here.
 */

export const SOURCE = 'Federal Register';
export const API_BASE = 'https://www.federalregister.gov/api/v1';
/** Calendar days of publications loaded. */
export const WINDOW_DAYS = 60;

export const SECTORS = [
  { id: 'finance', label: 'Financial services' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'technology', label: 'Technology' },
  { id: 'energy', label: 'Energy' },
  { id: 'industrials', label: 'Industrials & transportation' },
];
const SECTOR_IDS = new Set(SECTORS.map((s) => s.id));

/**
 * Tracked agencies (Federal Register agency slugs). notices:false means only
 * rules and proposed rules are loaded for that agency: in the Dec 2026 sample
 * its notices were mostly routine filings that would bury everything else
 * (SEC exchange rule filings, FERC and DOE filings notices, FAA notices).
 */
export const AGENCIES = {
  'securities-and-exchange-commission': { sectors: ['finance'], notices: false },
  'commodity-futures-trading-commission': { sectors: ['finance'], notices: true },
  'federal-reserve-system': { sectors: ['finance'], notices: true },
  'comptroller-of-the-currency': { sectors: ['finance'], notices: true },
  'federal-deposit-insurance-corporation': { sectors: ['finance'], notices: true },
  'consumer-financial-protection-bureau': { sectors: ['finance'], notices: true },
  'financial-crimes-enforcement-network': { sectors: ['finance'], notices: true },
  'national-credit-union-administration': { sectors: ['finance'], notices: true },
  'federal-housing-finance-agency': { sectors: ['finance'], notices: true },
  'food-and-drug-administration': { sectors: ['healthcare'], notices: true },
  'centers-for-medicare-medicaid-services': { sectors: ['healthcare'], notices: true },
  'federal-communications-commission': { sectors: ['technology'], notices: true },
  'industry-and-security-bureau': { sectors: ['technology'], notices: true },
  'national-telecommunications-and-information-administration': {
    sectors: ['technology'],
    notices: true,
  },
  'national-institute-of-standards-and-technology': { sectors: ['technology'], notices: true },
  'federal-trade-commission': { sectors: ['technology'], notices: true },
  'environmental-protection-agency': { sectors: ['energy'], notices: true },
  'federal-energy-regulatory-commission': { sectors: ['energy'], notices: false },
  'energy-department': { sectors: ['energy'], notices: false },
  'nuclear-regulatory-commission': { sectors: ['energy'], notices: false },
  'ocean-energy-management-bureau': { sectors: ['energy'], notices: true },
  'pipeline-and-hazardous-materials-safety-administration': {
    sectors: ['energy', 'industrials'],
    notices: true,
  },
  'federal-aviation-administration': { sectors: ['industrials'], notices: false },
  'federal-motor-carrier-safety-administration': { sectors: ['industrials'], notices: false },
  'federal-railroad-administration': { sectors: ['industrials'], notices: false },
  'national-highway-traffic-safety-administration': { sectors: ['industrials'], notices: true },
  'surface-transportation-board': { sectors: ['industrials'], notices: true },
};

/** The two bounded queries: agencies with all three types, and rules-only agencies. */
export const QUERY_GROUPS = [
  {
    id: 'all-types',
    types: ['RULE', 'PRORULE', 'NOTICE'],
    agencies: Object.keys(AGENCIES).filter((s) => AGENCIES[s].notices),
  },
  {
    id: 'rules-only',
    types: ['RULE', 'PRORULE'],
    agencies: Object.keys(AGENCIES).filter((s) => !AGENCIES[s].notices),
  },
];

export const FIELDS = [
  'document_number',
  'title',
  'abstract',
  'agencies',
  'type',
  'action',
  'publication_date',
  'effective_on',
  'comments_close_on',
  'docket_ids',
  'html_url',
  'significant',
];

export const DOC_TYPES = {
  Rule: { id: 'RULE', label: 'Rule' },
  'Proposed Rule': { id: 'PRORULE', label: 'Proposed rule' },
  Notice: { id: 'NOTICE', label: 'Notice' },
};
export const TYPE_LABEL = Object.fromEntries(Object.values(DOC_TYPES).map((t) => [t.id, t.label]));

/**
 * Administrative notices left out: in the Dec 2026 sample these were 183 of
 * 385 notices from the tracked agencies (Paperwork Reduction Act collections,
 * meeting notices, Privacy Act systems of records, advisory committees).
 */
export const ADMIN_NOTICE_PATTERNS = [
  /information collection/i,
  /paperwork reduction/i,
  /proposed collection/i,
  /notice of intent to seek extension of approval/i,
  /\bmeetings?\b/i,
  /sunshine act/i,
  /privacy act of 1974/i,
  /system of records/i,
  /advisory committee/i,
  /request for nominations/i,
];

/** Secondary keyword tags: specific phrases only, matched in title or abstract. */
export const KEYWORD_RULES = [
  {
    sector: 'technology',
    re: /\b(artificial intelligence|semiconductors?|integrated circuits?|cybersecurity|broadband|spectrum auction|data privacy|encryption items)\b/i,
  },
  {
    sector: 'energy',
    re: /\b(natural gas|crude oil|oil and gas|liquefied natural gas|power plants?|electric utilit(?:y|ies)|electricity transmission|renewable energy|solar energy|wind energy|nuclear reactors?)\b/i,
  },
  {
    sector: 'finance',
    re: /\b(bank holding compan(?:y|ies)|broker-dealers?|investment advisers?|swap dealers?|money laundering|deposit insurance|capital requirements?|credit unions?)\b/i,
  },
  {
    sector: 'healthcare',
    re: /\b(medical devices?|biologics license|new drug application|pharmaceuticals?|clinical trials?|vaccines?|drug products?)\b/i,
  },
  {
    sector: 'industrials',
    re: /\b(aircraft|airplanes?|railroads?|freight|motor carriers?|motor vehicles?|shipbuilding|commercial trucks?)\b/i,
  },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DOC_NO_RE = /^[A-Z0-9-]{4,40}$/i;
const URL_RE =
  /^https:\/\/www\.federalregister\.gov\/documents\/\d{4}\/\d{2}\/\d{2}\/[\w.-]+\/[\w%.-]+$/;

/** A valid YYYY-MM-DD date string, else null. Never defaults to today. */
export function cleanDate(v) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00Z`);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString().slice(0, 10) === v ? v : null;
}

const cleanText = (v) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);

/** The official record URL, validated; falls back to the official /d/ short link. */
export function officialUrl(htmlUrl, docNumber) {
  if (typeof htmlUrl === 'string' && URL_RE.test(htmlUrl)) return htmlUrl;
  if (typeof docNumber === 'string' && DOC_NO_RE.test(docNumber)) {
    return `https://www.federalregister.gov/d/${docNumber}`;
  }
  return null;
}

export function isAdministrativeNotice(doc) {
  return doc?.type === 'Notice' && ADMIN_NOTICE_PATTERNS.some((re) => re.test(doc.title || ''));
}

/**
 * Sectors and the reasons for each, from agency metadata first, then keywords.
 * -> { sectors: ['finance', ...], reasons: [{ sector, basis, detail }] }
 */
export function classify(doc) {
  const reasons = [];
  const seen = new Set();
  const add = (sector, basis, detail) => {
    if (!SECTOR_IDS.has(sector)) return;
    reasons.push({ sector, basis, detail });
    seen.add(sector);
  };
  for (const a of Array.isArray(doc?.agencies) ? doc.agencies : []) {
    const cfg = a?.slug ? AGENCIES[a.slug] : null;
    if (!cfg) continue;
    for (const s of cfg.sectors) {
      if (!seen.has(s)) add(s, 'agency', `Published by ${a.name || a.slug}`);
    }
  }
  const fields = [
    ['title', doc?.title],
    ['abstract', doc?.abstract],
  ];
  for (const rule of KEYWORD_RULES) {
    if (seen.has(rule.sector)) continue;
    for (const [where, text] of fields) {
      const m = typeof text === 'string' ? text.match(rule.re) : null;
      if (m) {
        add(rule.sector, 'keyword', `Mentions "${m[0].toLowerCase()}" in the ${where}`);
        break;
      }
    }
  }
  return { sectors: SECTORS.map((s) => s.id).filter((id) => seen.has(id)), reasons };
}

/** The most specific agency: a sub-agency (has a parent) that we track, else the first tracked one. */
function primaryAgency(agencies) {
  const tracked = agencies.filter((a) => AGENCIES[a.slug]);
  const pick = tracked.find((a) => a.parentId != null) || tracked[0] || agencies[0];
  return pick ? pick.name : null;
}

/**
 * One Federal Register document -> the normalized contract, or null when it
 * cannot be placed (no document number, unknown type, invalid publication date).
 * Only fields the API supplied are filled; missing values stay null or [].
 * The effective date is kept for rules only: the API returns effective_on for
 * some proposed rules (equal to the publication date), which would misstate a
 * proposal as in force.
 */
export function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.document_number === 'string' ? raw.document_number.trim() : '';
  if (!DOC_NO_RE.test(id)) return null;
  const type = DOC_TYPES[raw.type];
  if (!type) return null;
  const publicationDate = cleanDate(raw.publication_date);
  if (!publicationDate) return null;
  const title = cleanText(raw.title);
  if (!title) return null;

  const agencies = (Array.isArray(raw.agencies) ? raw.agencies : [])
    .map((a) => ({
      name: cleanText(a?.name) || cleanText(a?.raw_name),
      slug: typeof a?.slug === 'string' ? a.slug : null,
      parentId: Number.isFinite(a?.parent_id) ? a.parent_id : null,
    }))
    .filter((a) => a.name);
  const { sectors, reasons } = classify({ ...raw, agencies });

  return {
    id,
    title,
    abstract: cleanText(raw.abstract),
    action: cleanText(raw.action),
    agencyNames: [...new Set(agencies.map((a) => a.name))],
    agencySlugs: [...new Set(agencies.map((a) => a.slug).filter(Boolean))],
    primaryAgency: primaryAgency(agencies),
    documentType: type.id,
    publicationDate,
    effectiveDate: type.id === 'RULE' ? cleanDate(raw.effective_on) : null,
    commentsCloseOn: type.id === 'NOTICE' ? null : cleanDate(raw.comments_close_on),
    docketIds: (Array.isArray(raw.docket_ids) ? raw.docket_ids : []).map(cleanText).filter(Boolean),
    significant: raw.significant === true ? true : raw.significant === false ? false : null,
    sectors,
    relevanceReason: reasons,
    officialUrl: officialUrl(raw.html_url, id),
    source: SOURCE,
  };
}

/**
 * Raw results from every query group -> the dataset. Deduplicated by document
 * number; administrative notices and documents with no sector are left out
 * and counted, never silently dropped.
 */
export function buildDataset(rawResults, { since, until, fetchedAt, groups = [] } = {}) {
  const byId = new Map();
  let administrative = 0;
  let invalid = 0;
  let unclassified = 0;
  let duplicates = 0;
  for (const raw of rawResults) {
    if (isAdministrativeNotice(raw)) {
      administrative += 1;
      continue;
    }
    const doc = normalizeDocument(raw);
    if (!doc) {
      invalid += 1;
      continue;
    }
    if (!doc.sectors.length) {
      unclassified += 1;
      continue;
    }
    if (byId.has(doc.id)) {
      duplicates += 1;
      continue;
    }
    byId.set(doc.id, doc);
  }
  const documents = [...byId.values()].sort(
    (a, b) => b.publicationDate.localeCompare(a.publicationDate) || b.id.localeCompare(a.id),
  );
  const dates = documents.map((d) => d.publicationDate);
  return {
    source: SOURCE,
    since: since || null,
    until: until || null,
    firstPublished: dates.length ? dates[dates.length - 1] : null,
    lastPublished: dates.length ? dates[0] : null,
    fetchedAt: fetchedAt || null,
    complete: groups.every((g) => g.complete),
    groups,
    excluded: { administrative, invalid, unclassified, duplicates },
    documents,
  };
}

/** The page payload: every field except the abstract (loaded per document on demand). */
export function toListRow(doc) {
  const { abstract, ...rest } = doc;
  return { ...rest, hasAbstract: !!abstract };
}
