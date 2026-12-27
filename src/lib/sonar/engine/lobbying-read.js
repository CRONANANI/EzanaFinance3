/**
 * Company lobbying from the indexed filing summary (Dec 27 2026).
 *
 * The database functions behind these two sources rebuilt a cleaned client name for every
 * filing on each call. In production the company source timed out in 19 of 22 runs and gave no
 * record in the other three. lobbying_page_fact already stores that name with an index.
 *
 * Counting rules, per client and quarter:
 *   - reports only; a registration carries no spend
 *   - an amended report replaces the one before it (newest posting per registrant and quarter)
 *   - a client's own report already includes what it paid outside firms, so in a quarter where it
 *     filed one, only its own counts; in other quarters its outside firms' reports count
 */
import { issueBucket } from '../../lobbying/entities.js';

/* LDA issue areas by code (lda.gov). */
export const LDA_ISSUES = {
  ACC: 'Accounting',
  ADV: 'Advertising',
  AER: 'Aerospace',
  AGR: 'Agriculture',
  ALC: 'Alcohol and Drug Abuse',
  ANI: 'Animals',
  APP: 'Apparel, Clothing and Textiles',
  ART: 'Arts and Entertainment',
  AUT: 'Automotive Industry',
  AVI: 'Aviation, Airlines and Airports',
  BAN: 'Banking',
  BEV: 'Beverage Industry',
  BNK: 'Bankruptcy',
  BUD: 'Budget and Appropriations',
  CAW: 'Clean Air and Water',
  CDT: 'Commodities (big ticket)',
  CHM: 'Chemicals',
  CIV: 'Civil Rights',
  COM: 'Communications and Broadcasting',
  CON: 'Constitution',
  CPI: 'Computer Industry',
  CPT: 'Copyright, Patent and Trademark',
  CSP: 'Consumer Issues and Safety',
  DEF: 'Defense',
  DIS: 'Disaster Planning',
  DOC: 'District of Columbia',
  ECN: 'Economics and Economic Development',
  EDU: 'Education',
  ENG: 'Energy and Nuclear',
  ENV: 'Environment and Superfund',
  FAM: 'Family Issues',
  FIN: 'Financial Institutions and Securities',
  FIR: 'Firearms',
  FOO: 'Food Industry',
  FOR: 'Foreign Relations',
  FUE: 'Fuel, Gas and Oil',
  GAM: 'Gaming',
  GOV: 'Government Issues',
  HCR: 'Health Issues',
  HOM: 'Homeland Security',
  HOU: 'Housing',
  IMM: 'Immigration',
  IND: 'Native American Affairs',
  INS: 'Insurance',
  INT: 'Intelligence',
  LAW: 'Law Enforcement',
  LBR: 'Labor and Antitrust',
  MAN: 'Manufacturing',
  MAR: 'Marine and Fisheries',
  MED: 'Medical and Disease Research',
  MIA: 'Media',
  MMM: 'Medicare and Medicaid',
  MON: 'Minting and Money',
  NAT: 'Natural Resources',
  PHA: 'Pharmacy',
  POS: 'Postal',
  REL: 'Religion',
  RES: 'Real Estate and Land Use',
  RET: 'Retirement',
  ROD: 'Roads and Highways',
  RRR: 'Railroads',
  SCI: 'Science and Technology',
  SMB: 'Small Business',
  SPO: 'Sports',
  TAR: 'Tariffs',
  TAX: 'Taxation',
  TEC: 'Telecommunications',
  TOB: 'Tobacco',
  TOR: 'Torts',
  TOU: 'Travel and Tourism',
  TRA: 'Transportation',
  TRD: 'Trade',
  TRU: 'Trucking and Shipping',
  UNM: 'Unemployment',
  URB: 'Urban Development',
  UTI: 'Utilities',
  VET: 'Veterans',
  WAS: 'Waste',
  WEL: 'Welfare',
};
/* The names the ingest classified, where they differ from the labels above. */
const RAW = {
  WAS: 'Waste (hazardous/solid/interstate/nuclear)',
  FIR: 'Firearms/Guns/Ammunition',
  FOO: 'Food Industry (safety, labeling, etc.)',
};
const BUCKETS = {};
for (const [code, label] of Object.entries(LDA_ISSUES))
  (BUCKETS[issueBucket(RAW[code] || label)] ||= []).push(code);

/** The issue codes of the broad areas a question maps to (planner.js issueBucketsFor). */
export const codesForBuckets = (buckets) => (buckets || []).flatMap((b) => BUCKETS[b] || []);

/** One client's reports to one figure per quarter, by the rules above. Pure. */
export function countReports(rows) {
  const latest = new Map();
  for (const r of rows || []) {
    if (!(Number(r.amount) > 0)) continue;
    const k = `${r.year}|${r.quarter}|${r.firm_key}`;
    const cur = latest.get(k);
    if (!cur || String(r.posted) > String(cur.posted)) latest.set(k, r);
  }
  const quarters = new Map();
  for (const r of latest.values()) {
    const k = `${r.year}|${r.quarter}`;
    if (!quarters.has(k)) quarters.set(k, []);
    quarters.get(k).push(r);
  }
  const byYear = {};
  const issues = {};
  let total = 0;
  let filings = 0;
  for (const list of quarters.values()) {
    const own = list.filter((r) => r.firm_key === r.client_key);
    for (const r of own.length ? own : list) {
      total += Number(r.amount);
      filings += 1;
      byYear[r.year] = (byYear[r.year] || 0) + Number(r.amount);
      for (const c of r.issue_codes || []) issues[c] = (issues[c] || 0) + 1;
    }
  }
  return {
    total,
    filings,
    byYear,
    topIssues: Object.entries(issues)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([c]) => LDA_ISSUES[c] || c),
  };
}

const PAGE = 1000;
const MAX_PAGES = 6;

/**
 * Reported lobbying of listed companies, largest first.
 * @returns {Promise<{ rows: Array, truncated: boolean }>} throws when the store cannot be read,
 *   so a failed read is never reported as "no lobbying"
 */
export async function companyLobbying(admin, { tickers, years }) {
  const must = ({ data, error }) => {
    if (error) throw new Error(`lobbying summary: ${error.message}`);
    return data || [];
  };
  const links = must(
    await admin
      .from('lobbying_client_tickers')
      .select('client_name, ticker')
      .in('ticker', tickers)
      .eq('verified', true),
  );
  if (!links.length) return { rows: [], truncated: false };
  const tickerOf = new Map(links.map((l) => [l.client_name, String(l.ticker).toUpperCase()]));
  /* A client's name is written several ways; the cleaned key joins them. */
  const named = must(
    await admin
      .from('lobbying_page_fact')
      .select('client_name, client_key')
      .in('client_name', [...tickerOf.keys()])
      .limit(PAGE),
  );
  const keyTicker = new Map();
  for (const n of named)
    if (n.client_key && !keyTicker.has(n.client_key))
      keyTicker.set(n.client_key, tickerOf.get(n.client_name));
  if (!keyTicker.size) return { rows: [], truncated: false };
  const facts = [];
  let truncated = named.length === PAGE;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const got = must(
      // eslint-disable-next-line no-await-in-loop -- the next page exists only if this one is full
      await admin
        .from('lobbying_page_fact')
        .select('uuid, client_key, firm_key, year, quarter, amount, posted, issue_codes')
        .in('client_key', [...keyTicker.keys()])
        .gte('year', years.from)
        .lte('year', years.to)
        .eq('paid', true)
        .order('uuid')
        .range(page * PAGE, page * PAGE + PAGE - 1),
    );
    facts.push(...got);
    if (got.length < PAGE) break;
    if (page === MAX_PAGES - 1) truncated = true;
  }
  /* Counted per client name first: one of two related clients may file its own reports. */
  const byKey = Map.groupBy ? Map.groupBy(facts, (f) => f.client_key) : new Map();
  if (!Map.groupBy)
    for (const f of facts) byKey.set(f.client_key, [...(byKey.get(f.client_key) || []), f]);
  const out = new Map();
  for (const [key, list] of byKey) {
    const c = countReports(list);
    const ticker = keyTicker.get(key);
    const cur = out.get(ticker);
    if (!cur) out.set(ticker, { ticker, ...c });
    else {
      cur.total += c.total;
      cur.filings += c.filings;
      for (const [y, v] of Object.entries(c.byYear)) cur.byYear[y] = (cur.byYear[y] || 0) + v;
      cur.topIssues = [...new Set([...cur.topIssues, ...c.topIssues])].slice(0, 6);
    }
  }
  return {
    rows: [...out.values()]
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total)
      .map((r) => ({
        ticker: r.ticker,
        total_amount: r.total,
        filings: r.filings,
        by_year: r.byYear,
        top_issues: r.topIssues,
      })),
    truncated,
  };
}
