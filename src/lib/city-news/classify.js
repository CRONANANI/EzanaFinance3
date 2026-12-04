/**
 * Deterministic, explainable article-to-city classifier (Dec 4 2026).
 *
 * classifyArticle(article, cityId) -> null | {
 *   cityId, relationship: 'city' | 'company' | 'regional', topic, topics, score (0-100),
 *   evidence: [{ kind, term, field, points }], reason, version }
 *
 * Relationship precedence (an article gets the strongest one it has evidence for):
 *   city      the city's name (at least in the headline) or an exchange / market body based
 *             in the city. A name only in the summary is not enough on its own.
 *   company   an organisation headquartered in the city is named, or the provider tagged one of
 *             its tickers. This is related-company coverage, not evidence of a local event.
 *   regional  national evidence only (central bank, currency, benchmark index, country name).
 *
 * Every article must also carry a financial topic (markets, central banks, economy, companies,
 * regulation) unless an exchange or market body is named, which implies one. Broad words never
 * place a story. The classification is machine-derived: the UI labels it as such and never as
 * verified location information.
 */
import { CITIES } from '@/config/cityNewsSources';
import { CITY_EVIDENCE, nationalTerms } from './evidence.js';

/* cn-1.1 (Dec 4 2026): listing notation stripped, 'Wall Street' national, analyst terms. Stored
   matches from an older version are reclassified by the ingest (store.js reclassifyStale). */
/* cn-1.2: the listing-notation regex that works in the production bundle.
   cn-1.3: city names inside company or national-institution names are not city evidence;
   multi-exchange listing clauses are stripped.
   cn-1.4: a benchmark index naming a local exchange (S&P/TSX) is national, not exchange evidence;
   BOVESPA listing notation. Older rows are reclassified by the ingest. */
export const CLASSIFIER_VERSION = 'cn-1.4';

export { TOPICS, TOPIC_LABELS, RELATIONSHIP_LABELS } from './labels.js';

const TOPIC_TERMS = {
  'central-banks': [
    'central bank',
    'interest rate',
    'interest rates',
    'rate cut',
    'rate cuts',
    'rate hike',
    'rate hikes',
    'policy rate',
    'monetary policy',
    'basis points',
    'rate decision',
    'quantitative easing',
    'quantitative tightening',
    'inflation target',
    'benchmark rate',
    'overnight rate',
    'bank rate',
    'repo rate',
  ],
  regulation: [
    'regulator',
    'regulators',
    'regulatory',
    'regulation',
    'regulations',
    'watchdog',
    'fined',
    'fine',
    'penalty',
    'sanction',
    'sanctions',
    'probe',
    'investigation',
    'lawsuit',
    'antitrust',
    'compliance',
    'licence',
    'license',
    'supervisory',
    'securities commission',
    'enforcement',
    'ruling',
    'ban',
  ],
  markets: [
    'stocks',
    'stock',
    'shares',
    'equities',
    'equity',
    'bonds',
    'bond',
    'yields',
    'yield',
    'index',
    'indices',
    'bourse',
    'stock exchange',
    'exchange',
    'trading',
    'traders',
    'investors',
    'ipo',
    'listing',
    'listed',
    'delisting',
    'rally',
    'rallies',
    'selloff',
    'sell-off',
    'market',
    'markets',
    'futures',
    'commodities',
    'commodity',
    'currency',
    'forex',
    'crude',
    'oil prices',
    'gold prices',
    'etf',
    'analyst',
    'analysts',
    'upgrade',
    'upgraded',
    'downgrade',
    'downgraded',
    'price target',
  ],
  economy: [
    'inflation',
    'gdp',
    'economy',
    'economic',
    'unemployment',
    'jobless',
    'payrolls',
    'recession',
    'growth',
    'exports',
    'imports',
    'trade deficit',
    'trade surplus',
    'budget',
    'fiscal',
    'consumer prices',
    'retail sales',
    'pmi',
    'manufacturing',
    'housing market',
    'wages',
    'tariff',
    'tariffs',
  ],
  companies: [
    'earnings',
    'profit',
    'profits',
    'revenue',
    'quarterly',
    'results',
    'acquisition',
    'acquire',
    'acquires',
    'merger',
    'takeover',
    'deal',
    'shareholders',
    'dividend',
    'chief executive',
    'ceo',
    'layoffs',
    'job cuts',
    'guidance',
    'buyback',
    'stake',
    'funding round',
    'raises',
    'valuation',
    'bank',
    'banks',
    'lender',
    'insurer',
  ],
};
const TOPIC_ORDER = ['central-banks', 'regulation', 'markets', 'economy', 'companies'];

/* Known financial publishers get a small source-quality bonus (never decides a relationship). */
const QUALITY_HOSTS = [
  'reuters.com',
  'bloomberg.com',
  'ft.com',
  'wsj.com',
  'cnbc.com',
  'economist.com',
  'apnews.com',
  'barrons.com',
  'marketwatch.com',
  'theglobeandmail.com',
  'financialpost.com',
  'nikkei.com',
  'asia.nikkei.com',
  'scmp.com',
  'livemint.com',
  'economictimes.indiatimes.com',
  'businessday.ng',
  'businesslive.co.za',
  'afr.com',
  'handelsblatt.com',
  'lesechos.fr',
  'irishtimes.com',
  'straitstimes.com',
  'businesstimes.com.sg',
  'valor.globo.com',
  'thenationalnews.com',
  'globes.co.il',
  'nzherald.co.nz',
  'koreaherald.com',
  'japantimes.co.jp',
];

const fold = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isAcronym = (t) =>
  /^[A-Z0-9&/.\- ]+$/.test(t) && /[A-Z]/.test(t) && t.length <= 12 && t === t.toUpperCase();

/** Compile a term into a matcher over { raw, folded } text. */
function compile(term) {
  if (isAcronym(term)) {
    const re = new RegExp(`(^|[^A-Za-z0-9])${esc(term)}(?![A-Za-z0-9])`);
    return { term, test: (t) => re.test(t.raw) };
  }
  const f = fold(term);
  const re = new RegExp(`(^|[^a-z0-9])${esc(f)}(?![a-z0-9])`);
  return { term, test: (t) => re.test(t.folded) };
}

/* Every company name and alias in the lexicon, plus well-known names that embed a city name. */
const ALL_COMPANY_NAMES = Object.values(CITY_EVIDENCE).flatMap((e) =>
  (e.companies || []).flatMap((c) => [c.name, ...(c.aliases || [])]),
);
const EXTRA_SHADOWS = [
  'bank of montreal',
  'toronto-dominion',
  'toronto dominion',
  'new york times',
  'new york life',
  'new york community bank',
  'singapore airlines',
  'singapore telecommunications',
  'hong kong monetary authority',
  'paris club',
  'london metal exchange',
];

const compiled = new Map();
function profileFor(cityId) {
  if (compiled.has(cityId)) return compiled.get(cityId);
  const city = CITIES[cityId];
  const ev = CITY_EVIDENCE[cityId];
  if (!city || !ev) return null;
  const companies = (ev.companies || []).map((c) => ({
    name: c.name,
    basis: c.basis || 'headquarters',
    tickers: (c.tickers || []).map((t) => t.toUpperCase()),
    matchers: [c.name, ...(c.aliases || [])].map(compile),
  }));
  /* Names that contain the city's own name but are not the city: companies anywhere in the
     lexicon ("Toronto-Dominion Bank", "Bank of Montreal") and national institutions ("Monetary
     Authority of Singapore"). They are blanked before the city-name check only (observed in
     production, Dec 4 2026). Local exchanges are evidence and are never shadows. */
  const aliasFolds = (ev.aliases || []).map(fold);
  const institutionFolds = new Set((ev.institutions || []).map(fold));
  const candidates = [...ALL_COMPANY_NAMES, ...nationalTerms(city.countryCode), ...EXTRA_SHADOWS];
  const shadows = [
    ...new Set(
      candidates
        .map(fold)
        .filter(
          (f) =>
            !institutionFolds.has(f) &&
            !aliasFolds.includes(f) &&
            aliasFolds.some((a) => f.includes(a)),
        ),
    ),
  ].sort((a, b) => b.length - a.length);
  /* National benchmark names that embed a local exchange's name or acronym ("S&P/TSX composite")
     describe the national market: blanked before the institution check (cn-1.4). */
  const instTerms = ev.institutions || [];
  const indexShadows = nationalTerms(city.countryCode).filter((n) =>
    instTerms.some((t) => n !== t && fold(n).includes(fold(t))),
  );
  const p = {
    city,
    shadows,
    indexShadows,
    ambiguous: !!ev.ambiguous,
    aliases: (ev.aliases || []).map(compile),
    exclude: (ev.exclude || []).map(compile),
    institutions: (ev.institutions || []).map(compile),
    national: nationalTerms(city.countryCode).map(compile),
    companies,
  };
  compiled.set(cityId, p);
  return p;
}

const TOPIC_MATCHERS = Object.fromEntries(
  Object.entries(TOPIC_TERMS).map(([k, terms]) => [k, terms.map(compile)]),
);

const textOf = (s) => ({ raw: String(s || ''), folded: fold(s) });

/*
 * Listing notation is not exchange evidence. Provider summaries routinely carry "(NYSE: AXP)",
 * "TSX:RY" or "listed on the NYSE": that says where a share trades, not that anything happened
 * at the exchange or in its city. Such mentions are removed before matching (observed in live
 * Finnhub data, Dec 4 2026).
 */
/* A regex literal, not new RegExp(`...${codes}`): the production bundle mishandled the
   template-built version (observed Dec 4 2026: "(NYSE:BLK)" still matched in production). */
const TICKER_NOTATION =
  /\(?\b(?:NYSE|NASDAQ|Nasdaq|BOVESPA|BMFBOVESPA|NYSEARCA|NYSEAMERICAN|AMEX|OTC|OTCMKTS|TSX|TSXV|CVE|NEO|CSE|LSE|LON|AIM|ASX|NZX|NZE|HKEX|HKG|SEHK|SGX|BSE|NSE|JSE|NGX|NSENG|TYO|TSE|JPX|FRA|ETR|XETRA|EPA|AMS|EBR|ELI|BIT|SIX|SWX|STO|CPH|OSL|HEL|VIE|WSE|IST|B3|BVMF|BMV|TASE|DFM|ADX|TADAWUL|KRX|KOSDAQ|KOSPI|SHA|SHE|SSE|SZSE|MOEX|BVL|BCS|TWSE|TPE|IDX|SET|KLSE|PSE|EGX|NSEKE)(?:\s*(?:,|\/|and)\s*(?:NYSE|NASDAQ|Nasdaq|BOVESPA|BMFBOVESPA|BOVESPA|BMFBOVESPA|NYSEARCA|NYSEAMERICAN|AMEX|OTC|OTCMKTS|TSX|TSXV|CVE|NEO|CSE|LSE|LON|AIM|ASX|NZX|NZE|HKEX|HKG|SEHK|SGX|BSE|NSE|JSE|NGX|NSENG|TYO|TSE|JPX|FRA|ETR|XETRA|EPA|AMS|EBR|ELI|BIT|SIX|SWX|STO|CPH|OSL|HEL|VIE|WSE|IST|B3|BVMF|BMV|TASE|DFM|ADX|TADAWUL|KRX|KOSDAQ|KOSPI|SHA|SHE|SSE|SZSE|MOEX|BVL|BCS|TWSE|TPE|IDX|SET|KLSE|PSE|EGX|NSEKE))*\s*:\s*[A-Z][A-Z0-9.-]{0,9}\b\)?/g;
/* A listing clause runs to the end of its sentence part: "listed on the NYSE and the TSX under
   the symbol BN". */
const LISTING_PHRASE =
  /\b(?:(?:dual[- ])?listed|list(?:s|ing)?|trades?|traded|trading|quoted)\s+(?:on|in)\s+(?:the\s+)?[A-Z][^.;:\n]*/g;
const LISTED_ADJ = /\b[A-Z][A-Za-z&]{1,9}[- ]listed\b/g;
export function stripListingNotation(raw) {
  return String(raw || '')
    .replace(TICKER_NOTATION, ' ')
    .replace(LISTING_PHRASE, ' ')
    .replace(LISTED_ADJ, ' ');
}

/** Remove excluded phrases so "London, Ontario" cannot count as London. */
function stripExcluded(text, exclude) {
  const cleaned = stripListingNotation(text.raw);
  let folded = fold(cleaned);
  let raw = cleaned;
  for (const m of exclude) {
    const f = fold(m.term);
    if (folded.includes(f)) {
      folded = folded.split(f).join(' ');
      raw = raw.replace(new RegExp(esc(m.term), 'gi'), ' ');
    }
  }
  return { raw, folded };
}

export function topicsOf(article) {
  const t = textOf(`${article.title || ''} ${article.description || ''}`);
  const hits = {};
  for (const k of TOPIC_ORDER) {
    const n = TOPIC_MATCHERS[k].filter((m) => m.test(t)).length;
    if (n) hits[k] = n;
  }
  return hits;
}

function primaryTopic(hits, { nationalCentralBank = false, official = false } = {}) {
  if (nationalCentralBank || official) return 'central-banks';
  let best = null;
  for (const k of TOPIC_ORDER) if (hits[k] && (best == null || hits[k] > hits[best])) best = k;
  return best;
}

function recencyPoints(article, now) {
  const at = article.publishedAt || article.seenAt;
  if (!at) return 0;
  const h = (now - new Date(at).getTime()) / 3600000;
  if (h <= 6) return 10;
  if (h <= 24) return 6;
  if (h <= 72) return 3;
  return 0;
}

function qualityPoints(article, officialHere) {
  if (officialHere) return 10;
  let host = '';
  try {
    host = new URL(article.canonicalUrl).hostname;
  } catch {
    /* ignore */
  }
  return QUALITY_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) ? 5 : 0;
}

const CENTRAL_BANK_RE =
  /central bank|reserve bank|federal reserve|bank of (canada|england|japan|korea|israel|russia)|riksbank|bundesbank|banque de france|banco central|monetary authority|national bank of ethiopia|central reserve bank|FOMC|ECB|PBOC|RBI|RBA|RBNZ|SARB|BOJ|BCRA|BCRP|HKMA|bank of japan|swiss national bank/i;

/**
 * Classify one normalized article against one city.
 * @param {object} article  normalized article (normalize.js)
 * @param {string} cityId   canonical city id
 * @param {{ now?: number }} [opts]
 */
export function classifyArticle(article, cityId, { now = Date.now() } = {}) {
  const p = profileFor(cityId);
  if (!p || !article?.title) return null;

  /* An official release counts only for the countries its feed covers. */
  const officialHere =
    !!article.official && (article.officialCountries || []).includes(p.city.countryCode);
  const title = stripExcluded(textOf(article.title), p.exclude);
  const desc = stripExcluded(textOf(article.description), p.exclude);
  const evidence = [];
  const add = (kind, term, field, points) => evidence.push({ kind, term, field, points });

  /* National evidence first: it also disambiguates ambiguous city names. */
  let nationalPts = 0;
  let nationalCentralBank = false;
  for (const m of p.national) {
    if (m.test(title)) {
      add('national', m.term, 'title', 25);
      nationalPts += 25;
    } else if (m.test(desc)) {
      add('national', m.term, 'description', 12);
      nationalPts += 12;
    } else continue;
    if (CENTRAL_BANK_RE.test(m.term)) nationalCentralBank = true;
  }
  if (officialHere) nationalPts = Math.max(nationalPts, 25);

  let cityPts = 0;
  const halve = p.ambiguous && nationalPts === 0;
  const unshadow = (t) => {
    let f = t.folded;
    for (const sh of p.shadows) if (f.includes(sh)) f = f.split(sh).join(' ');
    return { raw: t.raw, folded: f };
  };
  const titleN = unshadow(title);
  const descN = unshadow(desc);
  for (const m of p.aliases) {
    if (m.test(titleN)) {
      const pts = halve ? 20 : 40;
      add('city', m.term, 'title', pts);
      cityPts += pts;
      break;
    }
  }
  if (!evidence.some((e) => e.kind === 'city')) {
    for (const m of p.aliases) {
      if (m.test(descN)) {
        const pts = halve ? 10 : 20;
        add('city', m.term, 'description', pts);
        cityPts += pts;
        break;
      }
    }
  }
  let institutionHit = false;
  const unindex = (t) => {
    let { raw, folded } = t;
    for (const n of p.indexShadows) {
      raw = raw.replace(new RegExp(esc(n), 'gi'), ' ');
      folded = folded.split(fold(n)).join(' ');
    }
    return { raw, folded };
  };
  const titleI = unindex(title);
  const descI = unindex(desc);
  for (const m of p.institutions) {
    if (m.test(titleI)) {
      add('institution', m.term, 'title', 50);
      cityPts += 50;
      institutionHit = true;
    } else if (m.test(descI)) {
      add('institution', m.term, 'description', 30);
      cityPts += 30;
      institutionHit = true;
    }
  }

  let companyPts = 0;
  const tickers = new Set((article.tickers || []).map((t) => String(t).toUpperCase()));
  for (const c of p.companies) {
    const inTitle = c.matchers.some((m) => m.test(title));
    const inDesc = !inTitle && c.matchers.some((m) => m.test(desc));
    if (inTitle) {
      add('company', c.name, 'title', 35);
      companyPts += 35;
    } else if (inDesc) {
      add('company', c.name, 'description', 20);
      companyPts += 20;
    } else if (c.tickers.some((t) => tickers.has(t))) {
      add('company', c.name, 'ticker', 15);
      companyPts += 15;
    }
  }

  const topicHits = topicsOf(article);
  const hasTopic = Object.keys(topicHits).length > 0;
  if (!hasTopic && !institutionHit && !officialHere) return null;

  let relationship = null;
  if (cityPts >= 40) relationship = 'city';
  else if (companyPts >= 15) relationship = 'company';
  else if (nationalPts >= 12) relationship = 'regional';
  if (!relationship) return null;

  const topic =
    primaryTopic(topicHits, {
      nationalCentralBank: relationship === 'regional' && nationalCentralBank,
      official: relationship === 'regional' && officialHere,
    }) || (institutionHit ? 'markets' : relationship === 'company' ? 'companies' : 'economy');
  const topics = [...new Set([topic, ...Object.keys(topicHits)])];

  const base =
    relationship === 'city' ? cityPts : relationship === 'company' ? companyPts : nationalPts;
  const score = Math.min(
    100,
    Math.round(
      Math.min(base, 70) +
        (hasTopic ? 10 : 0) +
        recencyPoints(article, now) +
        qualityPoints(article, officialHere),
    ),
  );

  return {
    cityId,
    relationship,
    topic,
    topics,
    score,
    evidence,
    reason: reasonFor(relationship, evidence, article, officialHere),
    version: CLASSIFIER_VERSION,
  };
}

function reasonFor(relationship, evidence, article, officialHere) {
  /* Kinds in priority order; a headline hit beats a summary hit of the same kind. */
  const pick = (kinds) => {
    for (const k of kinds) {
      const hit =
        evidence.find((e) => e.kind === k && e.field === 'title') ||
        evidence.find((e) => e.kind === k);
      if (hit) return hit;
    }
    return null;
  };
  const where = (e) =>
    e.field === 'title' ? 'headline' : e.field === 'ticker' ? 'provider ticker tag' : 'summary';
  if (relationship === 'city') {
    const e = pick(['institution', 'city']);
    return e ? `Names ${e.term} in the ${where(e)}` : 'City evidence';
  }
  if (relationship === 'company') {
    const e = pick(['company']);
    return e ? `${e.term} (headquartered here) in the ${where(e)}` : 'Related company';
  }
  if (officialHere) return `Official release from ${article.publisher}`;
  const e = pick(['national']);
  return e ? `National coverage: ${e.term} in the ${where(e)}` : 'National coverage';
}

/** Classify one article against every registered city. */
export function classifyForAllCities(article, opts) {
  const out = [];
  for (const id of Object.keys(CITY_EVIDENCE)) {
    const r = classifyArticle(article, id, opts);
    if (r) out.push(r);
  }
  return out;
}

/** Restrict classification to the cities of the given country codes (bounded work). */
export function classifyForCountries(article, countryCodes, opts) {
  const set = new Set(countryCodes.map((c) => c.toUpperCase()));
  const out = [];
  for (const id of Object.keys(CITY_EVIDENCE)) {
    if (!set.has(CITIES[id]?.countryCode)) continue;
    const r = classifyArticle(article, id, opts);
    if (r) out.push(r);
  }
  return out;
}

export const RELATIONSHIP_RANK = { city: 0, company: 1, regional: 2 };
