/**
 * "Which S&P 500 companies filed an 8-K announcing a CFO departure within the last six months?" (Dec 29 2026).
 *
 * The question asks for a list out of filings, so the answer is that list: read from Ezana's own copy of every Form 8-K
 * of the index, never from what a model remembers. Each row has its filing. What the list may miss is counted and said:
 * filings that name the post in words the reader could not follow, companies not read yet, and the day the list of
 * companies is from.
 *
 * Pure: the reader is event-screen-read.js.
 */
import { groupIn, INDUSTRIES } from '../universe/ask.js';
import { resolveWindow, windowSpec } from '../insider-windows.js';

export const EVENT_SCREEN_VERSION = 'event-screen-v1';

const POSTS = [
  [
    'chief_financial',
    'chief financial officer',
    'CFO',
    /\b(?:cfos?|(?:chief|principal) financial officers?|finance chiefs?)\b/i,
  ],
  [
    'chief_executive',
    'chief executive officer',
    'CEO',
    /\b(?:ceos?|chief executives?(?: officers?)?|principal executive officers?)\b/i,
  ],
  ['chief_operating', 'chief operating officer', 'COO', /\b(?:coos?|chief operating officers?)\b/i],
  ['chair', 'chair', 'chair', /\b(?:chair(?:man|men|woman|person)?s?)\b(?! of the \w+ committee)/i],
  [
    'president',
    'president',
    'president',
    /\b(?<!vice )presidents?\b(?! (?:trump|biden|obama|xi|putin|of the united))/i,
  ],
];
export const POST = Object.fromEntries(POSTS.map(([id, label, short]) => [id, { label, short }]));
const EXEC = String.raw`(?:executives?|c-suite|(?:top |senior )?(?:officers?|management)|leadership)`;
const MOVED = String.raw`(?:depart\w*|leav(?:e|es|ing)|left|resign\w*|retir\w*|exit\w*|los(?:e|t|ing)|replac\w*|oust\w*|appoint\w*|hir(?:e|ed|es|ing)|nam(?:ed|ing)|new|chang\w*|transition\w*|turnover|shake-?ups?)`;
/* The two words together: "management" beside "new" somewhere in a sentence is not a change of management. */
const ANY_POST = new RegExp(
  String.raw`\b${EXEC} (?:team )?(?:who |that )?(?:has |have |had )?${MOVED}\b|\b${MOVED} (?:of |in |an? |its |their |any )?(?:\w+ )?${EXEC}\b(?! (?:stocks|names))|\bitem 5\.02\b`,
  'i',
);

const LEAVES =
  /\b(?:depart\w*|leav(?:e|es|ing)|left|resign\w*|retir\w*|step\w* (?:down|aside)|exit\w*|los(?:e|t|ing)|quit\w*|fir(?:ed|ing)|oust\w*|terminat\w*|replac\w*|remov\w*)\b/i;
const JOINS =
  /\b(?:appoint\w*|hir(?:e|ed|es|ing)|nam(?:ed|ing)|new|promot\w*|bring\w* in|brought in|incoming)\b/i;
const EITHER = /\b(?:chang\w*|transition\w*|turnover|succession|swap\w*|shake-?ups?|5\.02)\b/i;

/* Events the SEC's item number names by itself. `reads`: how the item is put in a sentence. */
const TYPED = [
  [
    '4.02',
    'said that earlier financial statements can no longer be relied on',
    'Restatements',
    /\brestat\w+|\bnon-?reliance\b|\bno longer be relied\b/i,
  ],
  [
    '4.01',
    'changed their auditor',
    'Auditor changes',
    /\b(?:chang\w*|switch\w*|replac\w*|dismiss\w*|fir(?:ed|ing)|new|appoint\w*)\b.{0,30}\b(?:auditors?|accounting firms?|accountants?)\b|\bauditors? (?:changes?|dismissals?|resign\w*|switch\w*|turnover)\b/i,
  ],
  [
    '1.05',
    'reported a material cybersecurity incident',
    'Cybersecurity incidents',
    /\b(?:cyber ?-?(?:security)? ?(?:attacks?|incidents?|breach\w*)|data breach\w*|hacked|ransomware)\b/i,
  ],
  [
    '1.03',
    'reported bankruptcy or receivership',
    'Bankruptcies',
    /\b(?:bankruptc\w+|chapter 11|receivership)\b/i,
  ],
  [
    '2.05',
    'reported costs of a restructuring or exit plan',
    'Restructuring plans',
    /\brestructuring\w*|\bexit (?:costs?|plans?)\b/i,
  ],
  [
    '2.06',
    'reported a material impairment',
    'Impairments',
    /\bimpairments?\b|\bwrite-?(?:downs?|offs?)\b/i,
  ],
  ['5.01', 'reported a change in control', 'Changes in control', /\bchanges? (?:in|of) control\b/i],
  [
    '3.01',
    'reported a notice about their listing',
    'Listing notices',
    /\bdelist\w*|\blisting (?:notice|standard)s?\b/i,
  ],
  [
    '2.01',
    'reported that they completed an acquisition or a sale of assets',
    'Completed acquisitions and sales',
    /\bcomplet\w+ (?:an? |their |the )?(?:acquisitions?|mergers?|deals?|purchases?|divestitures?|sales? of)\b|\bclosed (?:an? |their )?(?:acquisitions?|mergers?|deals?)\b/i,
  ],
  [
    '1.01',
    'reported a material agreement',
    'Material agreements',
    /\bmaterial (?:definitive )?agreements?\b/i,
  ],
];
const ITEM = Object.fromEntries(TYPED.map(([item, says, title]) => [item, { says, title }]));

const LISTS =
  /\b(?:which|what|list|show|name|find|how many|any|every|all(?: of)?(?: the)?)\b.{0,60}\b(?:compan(?:y|ies)|firms|stocks|issuers|names|businesses|corporations|banks|makers|cfos|ceos|coos|executives|filings|8-?ks?)\b|\bs ?& ?p ?500\b|\bs and p 500\b|\bwho (?:has |have )?(?:recently )?(?:replaced|lost|changed|hired|named)\b/i;
/* What followed an event, or what one means, is another question. */
const ABOUT_IT =
  /\b(?:why|how (?:do|does|did|have|has) (?:the |their )?(?:stocks?|shares?|prices?|returns?)|perform(?:ed|ance|s)?|outperform\w*|returns? (?:after|following)|impact|affect\w*|mean(?:s|t)?\b|correlat\w*|predict\w*|should i|what happens|typically|on average)\b/i;
const FILING = /\b8-?ks?\b|\bitem \d\.\d{2}\b/i;
const NO_WINDOW =
  /\b(?:this|last|past|previous|prior|since|in|during|within|over|between|from|recent\w*|latest|today|yesterday|now|q[1-4]|ytd|\d{4})\b/i;
const SECTOR_FILTER = new Set(['industry', 'sector']);

/**
 * The list a question asks for, or null. A company it names comes first and is handled by the caller.
 * @returns {null | { kind: 'officer', post: string|null, change: 'leaves'|'joins'|'either', ... }
 *   | { kind: 'item', item, ... } | { kind: 'untyped' }}  with { window: spec, stated: boolean, group, sp500: boolean }
 */
export function eventScreenAsk(question, now = new Date()) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 700);
  if (!LISTS.test(q) || ABOUT_IT.test(q)) return null;
  const group = groupIn(q);
  /* A list only its reader has is never answered from here. */
  if (group && !SECTOR_FILTER.has(group.kind)) return null;
  const filing = FILING.test(q);
  const spec = windowSpec(q, now);
  /* "Which companies lost their CFO?" gives no period, and the reader of periods then says this week. */
  const stated = !(spec === 'week' && !/\bweek\b/i.test(q)) && NO_WINDOW.test(q);
  const base = {
    window: stated ? spec : 'rolling:180',
    stated,
    group,
    sp500: /\bs ?(?:&|and) ?p ?500\b/i.test(q),
  };
  const post = POSTS.find(([, , , re]) => re.test(q));
  const typed = TYPED.find(([item, , , re]) => q.includes(`tem ${item}`) || re.test(q));
  if (typed && !(post && LEAVES.test(q))) return { kind: 'item', item: typed[0], ...base };
  if (post || (ANY_POST.test(q) && (filing || base.sp500 || /\bcompan(?:y|ies)\b/i.test(q)))) {
    const out = LEAVES.test(q);
    const into = JOINS.test(q);
    const change =
      out && !/\bappoint\w*|\bhir(?:e|ed|es|ing)\b/i.test(q)
        ? 'leaves'
        : EITHER.test(q) || (out && into)
          ? 'either'
          : into
            ? 'joins'
            : null;
    if (change) return { kind: 'officer', post: post?.[0] || null, change, ...base };
  }
  return filing && /\b(?:which|what|list|show|how many)\b.{0,60}\b(?:compan|firms|stocks)/i.test(q)
    ? { kind: 'untyped', ...base }
    : null;
}

/** "The last six months" back from today by the calendar, not 180 days. */
export function screenWindow(spec, now = new Date()) {
  const w = resolveWindow(spec, now);
  const n = Number(/^rolling:(\d+)$/.exec(spec)?.[1]);
  const months = n === 365 ? 12 : n >= 30 && n % 30 === 0 ? n / 30 : 0;
  if (!months) return w;
  const [y, m, d] = w.to.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - months, 0)).getUTCDate();
  return {
    ...w,
    from: new Date(Date.UTC(y, m - 1 - months, Math.min(d, last))).toISOString().slice(0, 10),
  };
}

const surname = (n) =>
  String(n || '')
    .trim()
    .split(/\s+/)
    .at(-1)
    ?.toLowerCase();
/* "Eli Doe" after "David Doe" is somebody else. */
const samePerson = (a, b) =>
  surname(a) === surname(b) && String(a).trim()[0] === String(b).trim()[0];
const list = (x) => (Array.isArray(x) ? x : []);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const day = (iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${MONTHS[m[2] - 1]} ${Number(m[3])}, ${m[1]}` : null;
};
const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

/**
 * Rows of one kind of officer change. The same person leaving the same post in several filings is one row, dated by
 * the first, which is the announcement. Later filings only add a date or a successor.
 * @param {object[]} changes    officer_changes of the companies, newest or oldest first
 * @param {Map<string, object>} filings  by accession number
 */
export function officerRows(ask, changes, { from, to, filings, companies }) {
  const wanted = (c) =>
    (!ask.post || c.role === ask.post) && (ask.change === 'either' || c.change === ask.change);
  const byDate = [...list(changes)].sort((a, b) => a.filed_at.localeCompare(b.filed_at));
  const rows = [];
  for (const c of byDate) {
    if (!wanted(c) || !companies.has(c.cik)) continue;
    const same = rows.find(
      (r) =>
        r.cik === c.cik &&
        r.role === c.role &&
        r.change === c.change &&
        surname(r.person) === surname(c.person) &&
        Date.parse(c.filed_at) - Date.parse(r.filedAt) < 400 * 864e5,
    );
    if (same) {
      same.effective ||= c.effective;
      continue;
    }
    rows.push({
      cik: c.cik,
      ticker: companies.get(c.cik).ticker,
      company: companies.get(c.cik).company,
      person: c.person,
      role: c.role,
      change: c.change,
      interim: Boolean(c.interim),
      filedAt: c.filed_at,
      effective: c.effective || null,
      quote: c.quote,
      url: filings.get(c.accession_no)?.url || null,
      accession: c.accession_no,
    });
  }
  /* Who takes the post: named in the same filing, or in a later one. An interim holder gives way to a permanent one. */
  for (const r of rows) {
    if (r.change !== 'leaves') continue;
    const next = byDate.filter(
      (c) =>
        c.change === 'joins' &&
        c.cik === r.cik &&
        c.role === r.role &&
        !samePerson(c.person, r.person) &&
        c.filed_at >= r.filedAt,
    );
    const s = next.find((c) => !c.interim) || next[0];
    /* Somebody may leave a post and be given it back. The list says so, or it would call them gone. */
    r.returned =
      byDate.find(
        (c) =>
          c.change === 'joins' &&
          !c.interim &&
          c.cik === r.cik &&
          c.role === r.role &&
          samePerson(c.person, r.person) &&
          c.filed_at > r.filedAt &&
          (!r.effective || (c.effective || c.filed_at) > r.effective),
      )?.filed_at || null;
    r.successor = s ? { person: s.person, interim: Boolean(s.interim), filedAt: s.filed_at } : null;
  }
  return rows
    .filter((r) => r.filedAt >= from && r.filedAt <= to)
    .sort((a, b) => b.filedAt.localeCompare(a.filedAt) || a.ticker.localeCompare(b.ticker));
}

export const groupLabel = (g) =>
  !g ? null : g.kind === 'industry' ? INDUSTRIES.find((i) => i.id === g.id)?.label || g.id : g.id;

/**
 * @param {object} read  event-screen-read.js: { status, asOf, companies, listed, readSoFar, rows, unclear, unread, coveredFrom }
 */
export function eventScreen(ask, read, now = new Date()) {
  const w = screenWindow(ask.window, now);
  const post = ask.post ? POST[ask.post] : null;
  const title =
    ask.kind === 'item'
      ? ITEM[ask.item].title
      : `${post ? post.short.replace(/^[a-z]/, (c) => c.toUpperCase()) : 'Executive'} ${{ leaves: 'departures', joins: 'appointments', either: 'changes' }[ask.change]}`;
  return {
    kind: 'company_events',
    version: EVENT_SCREEN_VERSION,
    name: title,
    title,
    ask: {
      kind: ask.kind,
      post: ask.post || null,
      change: ask.change || null,
      item: ask.item || null,
    },
    group: groupLabel(ask.group),
    window: {
      from: w.from,
      to: w.to,
      noun: w.noun,
      word: w.word,
      stated: ask.stated,
      future: Boolean(w.future),
    },
    ...read,
  };
}

const scopeOf = (d) => (d.group ? `S&P 500 companies in ${d.group}` : 'S&P 500 companies');
const oneOf = (d) => scopeOf(d).replace('companies', 'company');
const SAYS = {
  leaves: (p) => `saying that ${p ? `a ${p}` : 'a top executive'} is leaving or has left`,
  joins: (p) => `naming a new ${p || 'top executive'}`,
  either: (p) => `about a change of ${p || 'top executive'}`,
};

/** What limits the list, each in one sentence. Nothing here is a reason to look elsewhere. */
export function screenLimits(d) {
  const out = [];
  if (d.status !== 'ready') return out;
  if (d.listed && d.readSoFar < d.listed)
    out.push(
      `The filings of ${d.readSoFar.toLocaleString('en-US')} of the ${d.listed.toLocaleString('en-US')} companies have been read so far, so this list is not complete yet.`,
    );
  if (d.unread)
    out.push(
      `${many(d.unread, 'filing')} from this period about officers or directors ${d.unread === 1 ? 'has' : 'have'} not been read yet.`,
    );
  if (list(d.unclear).length)
    out.push(
      `${many(d.unclear.length, 'filing')} ${d.unclear.length === 1 ? 'mentions' : 'mention'} ${d.ask.post ? 'the post' : 'an executive post'} beside a departure in words that could not be read with certainty. ${d.unclear.length === 1 ? 'It is' : 'They are'} listed apart and not counted.`,
    );
  if (d.partFrom)
    out.push(
      `For ${many(d.partFrom.companies, 'company', 'companies')} the filings are only read back to ${day(d.partFrom.day)}.`,
    );
  if (d.asOf)
    out.push(
      `The companies are those an S&P 500 index fund held on ${day(d.asOf)}. A company that joined or left the index since may be missing.`,
    );
  if (d.ask.kind === 'item')
    out.push('Events are counted by the item number each company put on its Form 8-K.');
  return out;
}

/** The answer in words. Built from the rows, so it can say nothing the table does not. */
export function screenAnswer(d) {
  if (d.status !== 'ready') return null;
  const w = d.window;
  const span = `${day(w.from)} to ${day(w.to)}`;
  const post = d.ask.post ? POST[d.ask.post].label : null;
  const what =
    d.ask.kind === 'item' ? ITEM[d.ask.item].says : `filed a Form 8-K ${SAYS[d.ask.change](post)}`;
  const names = [...new Set(d.rows.map((r) => r.cik))].length;
  if (!d.rows.length)
    return {
      headline: `No ${d.title.charAt(0).toLowerCase() === 'c' || /^[A-Z]{2}/.test(d.title) ? d.title : d.title.toLowerCase()} found`,
      text: `No ${oneOf(d)} ${what} in ${w.noun} (${span}), in the filings read.`,
    };
  const shown = d.rows.slice(0, 5).map((r) => {
    if (d.ask.kind === 'item') return `${r.company} (${day(r.filedAt)})`;
    const next = r.returned
      ? `, back in the post by a filing of ${day(r.returned)}`
      : r.successor
        ? `, followed by ${r.successor.person}${r.successor.interim ? ' for the interim' : ''}`
        : '';
    return `${r.company} (${r.person}${r.interim ? ', interim' : ''}, filed ${day(r.filedAt)}${r.effective ? `, effective ${day(r.effective)}` : ''}${next})`;
  });
  return {
    headline: `${names.toLocaleString('en-US')} ${names === 1 ? oneOf(d) : scopeOf(d)}: ${/^[A-Z]{2}/.test(d.title) ? d.title : d.title.toLowerCase()}`,
    text: `${names.toLocaleString('en-US')} ${names === 1 ? oneOf(d) : scopeOf(d)} ${names === 1 ? what.replace('changed their', 'changed its').replace('that they completed', 'that it completed') : what} in ${w.noun} (${span}). ${d.rows.length > 5 ? 'The newest are' : names === 1 ? 'It is' : 'They are'} ${shown.length > 1 ? `${shown.slice(0, -1).join('; ')}; and ${shown.at(-1)}` : shown[0]}.${d.rows.length > 5 ? ' The table has every one, each with its filing.' : ''}`,
  };
}

/** When there is no list to give, said once and plainly. No figure is offered in its place. */
export function screenGap(d) {
  if (d.status === 'future')
    return `${String(d.window.noun).replace(/^./, (c) => c.toUpperCase())} has not started yet, so there are no filings to list.`;
  if (d.status === 'before')
    return `Ezana's Form 8-K records start on ${day(d.coveredFrom)}, so ${d.window.noun} is not covered.`;
  if (d.status === 'untyped')
    return `Ezana lists Form 8-K events of the S&P 500 by the item number each company files under: officer changes, auditor changes, restatements, cybersecurity incidents, restructurings, impairments, acquisitions completed, changes in control and bankruptcies. The event in this question has no item number of its own, so it cannot be listed.`;
  return 'The company filings this question needs could not be read just now. Nothing was used in their place.';
}

/** The same answer as a research report (engine.js). `items` become its sources. */
export function screenReport(d, question = '') {
  const said = screenAnswer(d);
  const limits = said ? screenLimits(d) : [];
  const text = said?.text || screenGap(d);
  const markers = said ? d.rows.slice(0, 5).map((_, i) => `S${i + 1}`) : [];
  return {
    question,
    headline: said?.headline || 'No list for this question',
    summary: text,
    executiveConclusion: { text, markers, evidenceIds: [] },
    keyFindings: [],
    analysis: [],
    takeaways: [],
    related: [],
    limitations: limits,
    followOnResearch: [],
    confidence: null,
    supportingFacts: [],
  };
}
export const screenItems = (d, most = 25) =>
  d?.status === 'ready'
    ? d.rows.slice(0, most).map((r) => ({
        kind: 'record',
        title: `${r.company} Form 8-K, filed ${day(r.filedAt)}`,
        text: r.quote
          ? `${r.company} (${r.ticker}): "${r.quote}"`
          : `${r.company} (${r.ticker}) ${ITEM[d.ask.item].says.replace('their', 'its').replace('they', 'it')} in a Form 8-K filed on ${day(r.filedAt)}.`,
        url: r.url,
        date: r.filedAt,
        entities: [r.ticker, r.company],
      }))
    : [];
