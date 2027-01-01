/**
 * The listed company a question names, when no list in the code has it (Jan 1 2027). SERVER ONLY for
 * `findIssuer`; the rest is pure.
 *
 * Companies were recognised from lists kept by hand, and after them by sending the whole question to a name
 * search, which finds nothing for "is anthropic overvalued?". A company that listed last month was therefore
 * unknown, and an answer about it had no figures at all. The name is now taken out of the question and looked
 * up in `company_industry`, the daily copy of the SEC's register of listed companies.
 *
 * Nothing is guessed: a name has to equal a registered name without its legal form, or be the start of exactly
 * one. An everyday word that is also a company (Target, Gap, Visa) needs a capital inside the sentence or a
 * word such as "stock" after it. A name with no listing is returned as that, never with a ticker.
 */
import { LOWERCASE_WORDS, TICKER_BLOCKLIST } from '../understand/blocklist.js';
import { readResearchIntent, OBJECTIVES } from '../semantic/research-intent.js';

/* Words of a question that are no part of a name. */
const ASKED = new Set(
  (
    'overvalued undervalued overpriced underpriced valued valuation valuations value values price prices priced ' +
    'pricing pricey expensive cheap cheaply worth fair fairly intrinsic market cap caps capitalization multiple multiples ' +
    'pe ps ev ebitda dcf build model run show tell explain give describe analyze analyse analysis compare compared comparison ' +
    'versus vs against between company companies business firm firms investor investors invest investing investment ' +
    'paying pay paid justify justified justifies justification touch current currently today latest recent recently ' +
    'revenue revenues sales earnings profit profits margin margins growth growing grow cash flow debt balance sheet ' +
    'need needs required support supports level levels defend moved moving move fall fell falling drop dropped rise rose ' +
    'rising up down higher lower year years quarter month months week weeks day days long short term high low target ' +
    'targets risk risks think believe really actually right wrong sense still because against using based per much ' +
    'expected expectations forecast forecasts estimate estimates analyst analysts sentiment outlook future next last past ' +
    'ipo listing listed public private funding round rounds raise raised history historical chart technical technicals ' +
    'dividend dividends buyback buybacks insider insiders institutional ownership owner owners holder holders ceo cfo ' +
    'happened happening happen caused cause causes reason reasons catalyst catalysts news event events please now bubble ' +
    'stretched rich richly strong weak healthy safe risky quality great good bad better worse best worst premium discount ' +
    'discounted fundamentals financials health moat competitors competition peers peer sector industry economy rates rate ' +
    'inflation interest treasury dollar oil gold bitcoin crypto ethereum housing bonds bond index etf nasdaq sp500 dow s&p'
  ).split(' '),
);
/* Registered names that are also everyday words. */
const EVERYDAY = new Set(
  (
    'target gap visa block square snap match unity carnival strategy shell ball box chase discover ally key dream ' +
    'progress global general national american first united international energy power gold silver copper growth value ' +
    'price fair best open life health team prime summit pioneer frontier liberty delta southern western northern ' +
    'eastern central pacific atlantic capital trust alpha beta core direct express simply smart stem upstart affirm ' +
    'root lemonade opendoor compass doma toast coupang grab sea nova vertex spire range apple oracle amazon meta ' +
    'universal standard republic waters garrett middle impact perfect select ready sweet five cloud data space'
  ).split(' '),
);
const LEGAL =
  /\b(?:incorporated|inc|corporation|corp|company|co|limited|ltd|plc|pbc|llc|lp|l p|nv|n v|sa|s a|se|ag|ab|asa|oyj|holdings?|holdco|group|trust|the|new|de|class [a-c]|common stock|ordinary shares|ads|adr)\b/g;

/** A registered or typed name without its legal form: "Anthropic, PBC" and "anthropic" are the same. */
export const coreName = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/\/[a-z]+\/?/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[.'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(LEGAL, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** "WALMART INC" as a reader writes it. */
export function displayName(s) {
  const t = String(s || '')
    .replace(/\s*\/[A-Z]+\/?$/i, '')
    .replace(
      /,?\s+(?:inc|corp|corporation|company|co|ltd|limited|plc|pbc|llc|lp|n\.?v|s\.?a|se|ag)\.?$/i,
      '',
    )
    .trim();
  return t === t.toUpperCase() && t.length > 4
    ? t.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase())
    : t;
}

/**
 * The names and tickers a question might hold, the longest first.
 * @returns {{ tickers: string[], names: { text: string, core: string, sure: boolean }[] }}
 */
export function issuerCandidates(question) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 400);
  const shouting = q === q.toUpperCase();
  const tickers = [
    ...[...q.matchAll(/\(\s*\$?([a-z]{1,5}(?:[.-][a-z])?)\s*\)/gi)].map((m) => m[1]),
    ...[...q.matchAll(/\$([a-z]{1,5}(?:[.-][a-z])?)\b/gi)].map((m) => m[1]),
    ...(shouting ? [] : q.match(/\b[A-Z]{2,5}\b/g) || []),
  ]
    .map((t) => t.toUpperCase().replace('.', '-'))
    .filter((t) => !TICKER_BLOCKLIST.has(t) && !ASKED.has(t.toLowerCase()));
  const names = [];
  const words = [...q.replace(/\([^)]*\)/g, ' , ').matchAll(/[\p{L}\p{N}&.'-]+|[,;:?!]/gu)].map(
    (m) => ({
      raw: m[0].replace(/'s?$/i, '').replace(/[.'-]+$/, ''),
      first: m.index === 0,
    }),
  );
  const out = (w) =>
    !w.raw ||
    /^[,;:?!]$/.test(w.raw) ||
    /^[\d.%-]+$/.test(w.raw) ||
    LOWERCASE_WORDS.has(w.raw.toLowerCase()) ||
    (ASKED.has(w.raw.toLowerCase()) &&
      !(EVERYDAY.has(w.raw.toLowerCase()) && /^\p{Lu}/u.test(w.raw) && !w.first && !shouting));
  for (let n = 4; n >= 1; n -= 1)
    for (let i = 0; i + n <= words.length; i += 1) {
      const part = words.slice(i, i + n);
      if (out(part[0]) || out(part.at(-1)) || part.some((w) => /^[,;:?!]$/.test(w.raw))) continue;
      const text = part.map((w) => w.raw).join(' ');
      const core = coreName(text);
      if (core.length < 3 || names.some((x) => x.core === core)) continue;
      const after = words[i + n]?.raw.toLowerCase();
      const capital = part.some((w) => /^\p{Lu}/u.test(w.raw) && !w.first) && !shouting;
      names.push({
        text,
        core,
        capital,
        many: /^(?:stocks|companies|sector|industry|market|markets|names|players|makers)$/.test(
          after || '',
        ),
        sure: capital || /^(?:stock|stocks|shares?|inc|corp)$/.test(after || ''),
      });
    }
  return { tickers: [...new Set(tickers)].slice(0, 4), names: names.slice(0, 10) };
}

/** The company among the rows that were found, or null. Pure. */
export function chooseIssuer({ tickers, names }, rows) {
  const list = (rows || []).filter((r) => r?.ticker && r.entity_name);
  const made = (r, via) => ({
    ticker: String(r.ticker).toUpperCase(),
    name: displayName(r.entity_name),
    cik: r.cik || null,
    via,
  });
  const primary = (same) => {
    const typed = same.find((r) => tickers.includes(String(r.ticker).toUpperCase()));
    /* Warrants, units and preferred shares are listed under the same name with a longer ticker. */
    return typed || [...same].sort((a, b) => a.ticker.length - b.ticker.length)[0];
  };
  for (const n of names) {
    if (EVERYDAY.has(n.core) && !n.sure) continue;
    const exact = list.filter((r) => coreName(r.entity_name) === n.core);
    const ciks = new Set(exact.map((r) => r.cik));
    if (ciks.size === 1) return made(primary(exact), 'name');
    if (ciks.size > 1) continue;
    if (n.core.length < 5 || EVERYDAY.has(n.core)) continue;
    const starts = list.filter((r) => coreName(r.entity_name).startsWith(`${n.core} `));
    if (
      new Set(starts.map((r) => r.cik)).size === 1 &&
      (n.sure || n.core.includes(' ') || n.core.length > 6)
    )
      return made(primary(starts), 'name_start');
  }
  for (const t of tickers) {
    const r = list.find((x) => String(x.ticker).toUpperCase() === t);
    if (r) return made(r, 'ticker');
  }
  return null;
}

const KINDS =
  /^(?:tech\w*|ai|artificial|semi\w*|chip\w*|software|hardware|bank\w*|insur\w*|retail\w*|biotech\w*|pharma\w*|defen[cs]e|airline\w*|auto\w*|car\w*|utilit\w*|reits?|real|small|mid|large|mega|emerging|us|u s|american|chinese|european|portfolio|holdings?)\b/;
/** A name in a question about a company that no listing was found for. */
export function unlistedName({ names }) {
  const one = names.filter((x) => !x.many && !KINDS.test(x.core));
  const n = one.find((x) => x.capital) || one.find((x) => !EVERYDAY.has(x.core));
  return n ? n.text : null;
}

/**
 * "Is Claude Pro overpriced?" and "Is the Costco membership worth it?" are about what a product costs its
 * buyer. They are not about what the company is worth.
 */
export const asksProductPrice = (question) =>
  /\b(?:subscriptions?|memberships?|plans?|tiers?|tickets?|passes|phones?|iphones?|laptops?|consoles?|headsets?|cars?|apps?|burgers?|coffee|products?|services?|pro|plus|premium|ultra|max)\b(?:\s+\w+){0,2}?\s+(?:is\s+|are\s+)?(?:over-?priced|too expensive|expensive|cheap|good value|worth (?:it|the (?:money|cost|price)|\$?\d|paying|buying|getting))/i.test(
    String(question || ''),
  ) &&
  !/\b(?:stocks?|shares?|valuation|market cap|multiple|p\/?e|investors?)\b/i.test(
    String(question || ''),
  );

/** Whether the question is about a company, so a name in it is worth looking up. */
export const asksAboutCompany = (question) => {
  const name = issuerCandidates(question);
  const first = name.names[0]?.text || name.tickers[0];
  /* Read as if the name were a company, which is what the lookup then settles. */
  const company = first ? { ticker: 'X', name: first } : null;
  const r = readResearchIntent(question, { company, companies: company ? [company] : [] });
  return OBJECTIVES[r.primary]?.subject === 'company' && !asksProductPrice(question);
};

const safe = (s) => s.replace(/[^a-z0-9 &.-]/gi, '').trim();

/**
 * @returns {Promise<{ issuer: { ticker, name, cik, via }|null, unlisted: string|null }>}
 *   `unlisted`: only when the register was read and the name is not in it
 */
export async function findIssuer(admin, question) {
  const c = issuerCandidates(question);
  if (!admin || (!c.tickers.length && !c.names.length)) return { issuer: null, unlisted: null };
  const like = c.names.map((n) => safe(n.text)).filter((s) => s.length >= 3);
  const or = [
    ...like.map((s) => `entity_name.ilike."${s}%"`),
    ...c.tickers.map((t) => `ticker.eq.${t}`),
  ].join(',');
  if (!or) return { issuer: null, unlisted: null };
  const { data, error } = await admin
    .from('company_industry')
    .select('ticker, entity_name, cik')
    .or(or)
    .limit(200);
  if (error) return { issuer: null, unlisted: null };
  const issuer = chooseIssuer(c, data);
  return { issuer, unlisted: issuer ? null : unlistedName(c) };
}
