/**
 * Public politician profiles (/politicians/[slug], Dec 2026): pure helpers.
 *
 * Everything here is deterministic and free of I/O so it can be tested
 * without a database (scripts/check-politician-profiles.mjs) and so the page
 * and the sitemap apply the same rules. No `@/` imports on purpose.
 *
 * Rules this file encodes:
 *   - A profile is resolved by the member's bioguide id through a canonical
 *     slug map. Display names are never the identity; two members with the
 *     same name get a state (then bioguide) suffix.
 *   - Disclosed values are ranges. A range is never shown as one number.
 *   - The filing date (when the report reached the House Clerk or Senate)
 *     is kept apart from the transaction date and the notification date.
 *   - Owner is shown only when the filing states it. A row with no owner
 *     code is "Not stated", never assumed to be the member.
 *   - Options are labelled from the filing's own asset code; a row without
 *     that code is "Not classified", never assumed to be common stock.
 */

const DAY = 86400000;

/* ── Slugs ─────────────────────────────────────────────────────────────── */

/** "Nancy Pelosi" → "nancy-pelosi"; accents dropped, punctuation to dashes. */
export function slugifyName(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const BIOGUIDE_RE = /^[a-z]\d{6}$/i;

/**
 * Canonical slug for every member. Collisions (two members with the same
 * name) take the state, then the bioguide id, so every slug is unique and
 * stable for as long as the name is.
 * @param {{bioguide_id:string, full_name:string, state?:string}[]} members
 * @returns {{ bySlug: Map<string,string>, byBioguide: Map<string,string> }}
 */
export function buildSlugMap(members) {
  const groups = new Map();
  for (const m of members || []) {
    if (!m?.bioguide_id || !m.full_name) continue;
    const base = slugifyName(m.full_name);
    if (!base) continue;
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push(m);
  }
  const bySlug = new Map();
  const byBioguide = new Map();
  for (const [base, list] of groups) {
    const sorted = [...list].sort((a, b) => a.bioguide_id.localeCompare(b.bioguide_id));
    if (sorted.length === 1) {
      bySlug.set(base, sorted[0].bioguide_id);
      byBioguide.set(sorted[0].bioguide_id, base);
      continue;
    }
    const byState = new Map();
    for (const m of sorted) {
      const s = `${base}-${String(m.state || 'us').toLowerCase()}`;
      byState.set(s, (byState.get(s) || 0) + 1);
    }
    for (const m of sorted) {
      let s = `${base}-${String(m.state || 'us').toLowerCase()}`;
      if (byState.get(s) > 1) s = `${s}-${m.bioguide_id.toLowerCase()}`;
      bySlug.set(s, m.bioguide_id);
      byBioguide.set(m.bioguide_id, s);
    }
  }
  return { bySlug, byBioguide };
}

/* ── Labels ────────────────────────────────────────────────────────────── */

export const PARTY_LABEL = { D: 'Democrat', R: 'Republican', I: 'Independent' };
const CHAMBER_TITLE = { house: 'U.S. Representative', senate: 'U.S. Senator' };

/** "U.S. Representative, California 11th District" from the member row. */
export function officeLine(m) {
  if (!m) return null;
  const title = CHAMBER_TITLE[m.chamber] || 'Member of Congress';
  const state = STATE_NAMES[m.state] || m.state || null;
  if (!state) return title;
  if (m.chamber === 'house' && m.district != null) {
    return Number(m.district) === 0
      ? `${title}, ${state} at-large`
      : `${title}, ${state} ${ordinal(Number(m.district))} District`;
  }
  return `${title}, ${state}`;
}

export function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
}

export const TYPE_LABEL = {
  purchase: 'Purchase',
  sale: 'Sale',
  sale_partial: 'Sale (partial)',
  exchange: 'Exchange',
};

/** Owner codes used on House and Senate periodic transaction reports. */
export const OWNER_LABEL = {
  SP: 'Spouse',
  JT: 'Joint',
  DC: 'Dependent child',
  SELF: 'Member',
};

export function ownerCode(raw) {
  const s = String(raw || '')
    .trim()
    .toUpperCase();
  if (!s) return null;
  if (s === 'SP' || s.startsWith('SPOUSE')) return 'SP';
  if (s === 'JT' || s.startsWith('JOINT')) return 'JT';
  if (s === 'DC' || s.startsWith('DEPENDENT') || s.startsWith('CHILD')) return 'DC';
  if (s === 'SELF' || s === 'FILER' || s === 'MEMBER') return 'SELF';
  return null;
}

/**
 * House asset type codes as printed in brackets on a PTR ("[ST]", "[OP]").
 * Only codes whose meaning is unambiguous are named; anything else shows
 * the code itself so nothing is guessed.
 */
export const ASSET_CODE_LABEL = {
  ST: 'Stock',
  OP: 'Options',
  EF: 'Exchange-traded fund',
  MF: 'Mutual fund',
  CS: 'Corporate bond',
  GS: 'Government security',
  CT: 'Cryptocurrency',
  PS: 'Private stock',
  RE: 'Real estate investment trust',
  HN: 'Private fund',
  HE: 'Private fund',
  OI: 'Ownership interest',
  OL: 'Ownership interest',
};

export function assetTypeLabel(code) {
  if (!code) return 'Not classified';
  const c = String(code).toUpperCase();
  return ASSET_CODE_LABEL[c] || `Filing code ${c}`;
}

/* ── Asset names ───────────────────────────────────────────────────────── */

/* Text the PDF parser sometimes lifts from the report's column header. */
const HEADER_NOISE =
  /\bID Owner Asset Transaction Date Notification Amount Cap\.?\s*Type Date Gains\s*>?\s*\??/gi;

/**
 * Cleans a parsed asset name and recovers an owner code the parser left in
 * front of it ("2000090456 SP Apple Inc." → Apple Inc., owner SP).
 * @returns {{ name: string|null, owner: string|null }}
 */
export function cleanAssetName(raw) {
  let s = String(raw || '')
    .replace(HEADER_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let owner = null;
  s = s.replace(/^\d{6,}\s+/, '');
  const m = s.match(/^(SP|JT|DC)\s+(?=\S)/i);
  if (m) {
    owner = m[1].toUpperCase();
    s = s.slice(m[0].length);
  }
  s = s.replace(/\s+\?$/, '').trim();
  if (s && /^[a-z]/.test(s)) s = s[0].toUpperCase() + s.slice(1);
  return { name: s || null, owner };
}

/* ── Values ────────────────────────────────────────────────────────────── */

const usd = (n) => `$${Math.round(Number(n)).toLocaleString('en-US')}`;

/** The disclosed range in words: "$1,001 to $15,000", "Over $50,000,000". */
export function rangeLabel(min, max) {
  const lo = min == null ? null : Number(min);
  const hi = max == null ? null : Number(max);
  if (lo == null && hi == null) return 'Not disclosed';
  if (hi == null) return `Over ${usd(lo)}`;
  if (lo == null) return `Up to ${usd(hi)}`;
  /* The smallest reportable band starts at $1,001. A smaller figure is an
     amount written on the filing (an exchange, an option line) or a value
     the parser could not read as a band, so it is flagged, not presented
     as a range. */
  if (hi < 1001) return `${usd(hi)} (check filing)`;
  if (lo === hi) return usd(hi);
  return `${usd(lo)} to ${usd(hi)}`;
}

/** Whole days between two ISO dates (b minus a); null when either is missing. */
export function daysBetween(a, b) {
  if (!a || !b) return null;
  const d = Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
  return Number.isFinite(d) ? d : null;
}

export function median(nums) {
  const v = nums.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
}

/* ── Disclosure rows ───────────────────────────────────────────────────── */

const TYPE_LETTER = { purchase: 'P', sale: 'S', sale_partial: 'S', exchange: 'E' };

/** Key used to find a trade's line in the parsed House report. */
export function houseLineKey({ docId, date, amountLow, ticker, type }) {
  return [
    docId || '',
    date || '',
    amountLow == null ? '' : Math.round(Number(amountLow)),
    String(ticker || '').toUpperCase(),
    TYPE_LETTER[type] ||
      String(type || '')
        .charAt(0)
        .toUpperCase(),
  ].join('|');
}

export function docIdFromUrl(url) {
  const m = String(url || '').match(/\/(\d{6,})\.pdf$/i);
  return m ? m[1] : null;
}

/**
 * congress_trades rows (plus the filing date and asset code found for each)
 * → display rows, duplicates merged.
 *
 * Duplicates: the same transaction re-reported in a later filing (an
 * amendment or a re-filed report) lands as a second row because the parser
 * kept the owner inside the asset name. After cleaning, rows with the same
 * date, security, type, range and owner are one transaction; the earliest
 * filing is kept and the later ones are listed as re-reported.
 *
 * @param {object[]} rows congress_trades + { filing_date, asset_code }
 * @returns {object[]} newest filing first, then newest transaction
 */
export function toDisclosures(rows) {
  const out = new Map();
  for (const r of rows || []) {
    const cleaned = cleanAssetName(r.asset_name);
    const owner = ownerCode(r.owner) || cleaned.owner;
    const ticker = r.ticker ? String(r.ticker).toUpperCase() : null;
    const security = ticker || (cleaned.name || '').toLowerCase();
    const key = [
      r.transaction_date,
      security,
      r.type,
      r.amount_min ?? '',
      r.amount_max ?? '',
      owner || '',
    ].join('|');
    const filed = r.filing_date || null;
    const row = {
      id: r.id,
      transactionDate: r.transaction_date || null,
      notificationDate: r.disclosure_date || null,
      filedDate: filed,
      ticker,
      assetName: cleaned.name,
      assetCode: r.asset_code || null,
      assetType: assetTypeLabel(r.asset_code),
      isOption: String(r.asset_code || '').toUpperCase() === 'OP',
      type: r.type,
      typeLabel: TYPE_LABEL[r.type] || 'Other',
      side:
        r.type === 'purchase'
          ? 'buy'
          : r.type === 'sale' || r.type === 'sale_partial'
            ? 'sell'
            : 'other',
      owner,
      ownerLabel: owner ? OWNER_LABEL[owner] : 'Not stated',
      amountMin: r.amount_min == null ? null : Number(r.amount_min),
      amountMax: r.amount_max == null ? null : Number(r.amount_max),
      range: rangeLabel(r.amount_min, r.amount_max),
      lagDays: filed ? daysBetween(r.transaction_date, filed) : null,
      sourceUrl: r.source_url || null,
      sourceKind: r.source === 'house_clerk' || r.source === 'senate_efd' ? 'primary' : 'feed',
      chamberSource: r.source || null,
      reReportedIn: [],
    };
    const prev = out.get(key);
    /* Two identical lines inside one report are two transactions. */
    if (prev && prev.sourceUrl && prev.sourceUrl === row.sourceUrl) {
      let n = 2;
      while (out.has(`${key}#${n}`)) n += 1;
      out.set(`${key}#${n}`, row);
      continue;
    }
    if (!prev) {
      out.set(key, row);
      continue;
    }
    /* Keep the earliest filing; remember where else it was reported. */
    const keepPrev =
      (prev.filedDate || '9999') <= (row.filedDate || '9999') &&
      !(prev.sourceKind === 'feed' && row.sourceKind === 'primary');
    const keep = keepPrev ? prev : row;
    const drop = keepPrev ? row : prev;
    if (!keep.assetCode && drop.assetCode) {
      keep.assetCode = drop.assetCode;
      keep.assetType = drop.assetType;
      keep.isOption = drop.isOption;
    }
    if (drop.sourceUrl && drop.sourceUrl !== keep.sourceUrl) {
      keep.reReportedIn = [...new Set([...keep.reReportedIn, drop.sourceUrl])];
    }
    out.set(key, keep);
  }
  return sortDisclosures([...out.values()]);
}

export function sortDisclosures(list, sort = 'filed', dir = 'desc') {
  const field =
    {
      filed: (r) => r.filedDate || r.transactionDate || '',
      traded: (r) => r.transactionDate || '',
      ticker: (r) => r.ticker || r.assetName || '',
      amount: (r) => r.amountMax ?? r.amountMin ?? -1,
      lag: (r) => (r.lagDays == null ? -1 : r.lagDays),
    }[sort] || ((r) => r.filedDate || '');
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = field(a);
    const y = field(b);
    if (x < y) return -1 * sign;
    if (x > y) return 1 * sign;
    /* Ties: newest transaction first, then id for stability. */
    const t = (b.transactionDate || '').localeCompare(a.transactionDate || '');
    return t || String(a.id).localeCompare(String(b.id));
  });
}

/** Filters from the page URL. Unknown values are ignored. */
export function filterDisclosures(
  list,
  { side = null, owner = null, ticker = null, options = false } = {},
) {
  return list.filter(
    (r) =>
      (!side || r.side === side) &&
      (!owner || (owner === 'none' ? !r.owner : r.owner === owner)) &&
      (!ticker || r.ticker === ticker) &&
      (!options || r.isOption),
  );
}

/* ── Summary ───────────────────────────────────────────────────────────── */

/**
 * Figures for the overview strip and the charts, from the merged rows only.
 */
export function summarize(list) {
  const rows = list || [];
  const tx = rows
    .map((r) => r.transactionDate)
    .filter(Boolean)
    .sort();
  const filed = rows
    .map((r) => r.filedDate)
    .filter(Boolean)
    .sort();
  const securities = new Set(
    rows.map((r) => r.ticker || (r.assetName || '').toLowerCase()).filter(Boolean),
  );
  const filings = new Set(rows.map((r) => r.sourceUrl).filter(Boolean));
  const lags = rows.map((r) => r.lagDays).filter((d) => d != null && d >= 0);
  const owners = {};
  for (const r of rows) owners[r.ownerLabel] = (owners[r.ownerLabel] || 0) + 1;

  const byTicker = new Map();
  for (const r of rows) {
    if (!r.ticker) continue;
    const t = byTicker.get(r.ticker) || {
      ticker: r.ticker,
      name: r.assetName,
      count: 0,
      buys: 0,
      sells: 0,
      options: 0,
      first: r.transactionDate,
      last: r.transactionDate,
    };
    t.count += 1;
    if (r.side === 'buy') t.buys += 1;
    if (r.side === 'sell') t.sells += 1;
    if (r.isOption) t.options += 1;
    if (r.transactionDate && (!t.first || r.transactionDate < t.first)) t.first = r.transactionDate;
    if (r.transactionDate && (!t.last || r.transactionDate > t.last)) {
      t.last = r.transactionDate;
      t.name = r.assetName || t.name;
    }
    byTicker.set(r.ticker, t);
  }
  const topTickers = [...byTicker.values()].sort(
    (a, b) => b.count - a.count || (b.last || '').localeCompare(a.last || ''),
  );

  const byYear = new Map();
  for (const r of rows) {
    const y = (r.transactionDate || '').slice(0, 4);
    if (!y) continue;
    const e = byYear.get(y) || { year: y, buys: 0, sells: 0, other: 0 };
    if (r.side === 'buy') e.buys += 1;
    else if (r.side === 'sell') e.sells += 1;
    else e.other += 1;
    byYear.set(y, e);
  }
  const years = [...byYear.values()].sort((a, b) => a.year.localeCompare(b.year));

  const byRange = new Map();
  for (const r of rows) {
    const odd = r.amountMax == null || r.amountMax < 1001;
    const label = odd ? 'Other amounts' : r.range;
    const e = byRange.get(label) || {
      range: label,
      min: odd ? Number.MAX_SAFE_INTEGER : (r.amountMin ?? -1),
      count: 0,
    };
    e.count += 1;
    byRange.set(label, e);
  }
  const ranges = [...byRange.values()].sort((a, b) => a.min - b.min);

  const latestByFiling = [...rows].sort((a, b) =>
    (b.filedDate || '').localeCompare(a.filedDate || ''),
  )[0];

  return {
    count: rows.length,
    buys: rows.filter((r) => r.side === 'buy').length,
    sells: rows.filter((r) => r.side === 'sell').length,
    partialSells: rows.filter((r) => r.type === 'sale_partial').length,
    exchanges: rows.filter((r) => r.type === 'exchange').length,
    options: rows.filter((r) => r.isOption).length,
    unclassified: rows.filter((r) => !r.assetCode).length,
    noTicker: rows.filter((r) => !r.ticker).length,
    securities: securities.size,
    filings: filings.size,
    firstTransaction: tx[0] || null,
    lastTransaction: tx[tx.length - 1] || null,
    firstFiled: filed[0] || null,
    lastFiled: filed[filed.length - 1] || null,
    latestFiling: latestByFiling
      ? { date: latestByFiling.filedDate, url: latestByFiling.sourceUrl }
      : null,
    medianLagDays: median(lags),
    lagSample: lags.length,
    owners,
    topTickers,
    years,
    ranges,
  };
}

/* ── Indexing ──────────────────────────────────────────────────────────── */

/**
 * The indexability threshold, applied to the per-member figures the
 * politician_rankings RPC returns over every disclosure on file. The sitemap
 * and the page read the same set, so a page in the sitemap is never
 * noindex. Twelve disclosures and three distinct securities keep out the
 * members with one or two filings, whose page would repeat boilerplate.
 */
export const INDEX_MIN_TRADES = 12;
export const INDEX_MIN_TICKERS = 3;

export function passesIndexGate({ trades, topTickers } = {}) {
  return (
    Number(trades) >= INDEX_MIN_TRADES &&
    Array.isArray(topTickers) &&
    topTickers.filter(Boolean).length >= INDEX_MIN_TICKERS
  );
}

/** Rows shown per page of the disclosure table. */
export const PAGE_SIZE = 200;

export function pageCount(n) {
  return Math.max(1, Math.ceil(n / PAGE_SIZE));
}

/* ── Formatting ────────────────────────────────────────────────────────── */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2026-11-09" → "Nov 9, 2026"; null → "N/A". */
export function fmtDate(iso, long = false) {
  if (!iso) return 'N/A';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return 'N/A';
  return `${(long ? LONG_MONTHS : MONTHS)[m - 1]} ${d}, ${y}`;
}

export const STATE_NAMES = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  DC: 'District of Columbia',
  PR: 'Puerto Rico',
  GU: 'Guam',
  VI: 'U.S. Virgin Islands',
  AS: 'American Samoa',
  MP: 'Northern Mariana Islands',
};
