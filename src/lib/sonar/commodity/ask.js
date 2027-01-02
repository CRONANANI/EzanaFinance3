/**
 * Whether a question is about what events do to commodity prices, and what it needs (Jan 2 2027).
 *
 * "How does war affect oil prices?" used to be read as a check on one event in the news, and came back empty when
 * that check failed. Two kinds of question are told apart here:
 *
 *   history   how wars, sanctions, trade bans, lost supply or recessions have moved a market, or how markets
 *             move together. No event has to be named, and none has to be confirmed. Answered here
 *   event     what one recent announcement did, what a price did this week, what a stated percentage would do.
 *             Not answered here: null
 *
 * A question with a commodity and nothing that could have moved it is null too, and so is one about a company,
 * shares or what to buy. Words only, and no wording has an answer of its own. Pure.
 */
import { COMMODITY, commoditiesIn } from './universe.js';
import { EPISODES } from './episodes.js';
import { INDUSTRIES, groupIn } from '../universe/ask.js';

export const SHOCK_ASK_VERSION = 'shock-ask-v1';

/* What could move a market, by kind of episode. */
const KINDS = [
  [
    'war',
    /\b(?:wars?|wartime|conflicts?|invasions?|invad\w+|hostilit\w+|geopolitic\w*|military|armed|attacks?|unrest|crises|crisis)\b/i,
  ],
  ['sanctions', /\b(?:sanction\w*|embargo\w*)\b/i],
  [
    'trade',
    /\b(?:trade (?:disruptions?|bans?|restrictions?|shocks?|barriers)|export (?:bans?|curbs?|restrictions?|controls?)|shipping (?:disruptions?|attacks?|crisis)|blockades?)\b/i,
  ],
  ['recession', /\b(?:recessions?|downturns?|slumps?|economic crisis)\b/i],
  [
    'supply',
    /\b(?:supply|output|production) (?:shocks?|loss(?:es)?|disruptions?|outages?|cuts?|crunch|crisis|declines?|falls?|drops?|shrinks?)\b|\b(?:oil|energy|gas|commodity)(?: price)? (?:shocks?|crisis|crises|spikes?)\b|\b(?:expensive|high|higher|rising|dear) (?:\w+ )?(?:oil|energy|gas|fuel)\b/i,
  ],
];
/* Asked about a market and not about a deal or a place. */
const RELATES =
  /\b(?:affect\w*|impact\w*|effects?|influenc\w*|react\w*|respond\w*|response|behav\w*|perform\w*|happen\w*|do|does|did|done|compar\w*|mov\w+|correlat\w*|ris(?:e|es|en|ing)|rose|fall\w*|fell|drop\w*|jump\w*|spik\w*|increas\w*|decreas\w*|drive\w*|push\w*|raise\w*|transmi\w*|mean|hurt\w*|benefit\w*|relationship|link\w*|histor\w*|hedge|haven|sensitive|exposed|why|what|which)\b/i;
const TOGETHER =
  /\b(?:correlat\w*|co-?mov\w*|mov\w* (?:\w+ ){0,3}(?:with|together|alike)|track\w*|in step|tied to|closely linked)\b/i;
const HISTORY =
  /\b(?:histor\w*|past|previous\w*|usually|typically|generally|normally|in general|over time|tend\w* to|during|wars|conflicts|crises|recessions|sanctions|shocks|since (?:19|20)\d\d|ever)\b/i;
/* One thing that has just happened, or a price now. */
const RECENT =
  /\b(?:this (?:week|morning|month|quarter|announcement|news|event|headline)|(?:this|the|that) (?:recent|latest) \w+|today|tonight|right now|currently|yesterday|just (?:announced|happened|now)|latest|last (?:week|night|month)|so far this year|at the moment)\b/i;
/* "What if oil rises by 20%?" states its own assumption. */
const ASSUMED =
  /\b(?:if|suppos\w+|assum\w+|imagine)\b.{0,80}(?:\d+(?:\.\d+)? ?(?:%|percent)|\$ ?\d+)/i;
const MARKET_OTHER =
  /\b(?:stocks|shares|equit(?:y|ies)|etfs?|compan(?:y|ies)|portfolio|holdings?|invest\w*|should (?:i|we)|buy|sell|trade ideas?)\b/i;

/* What a central bank does about a shock is a question about the bank. */
const BANK =
  /\b(?:the fed|federal reserve|ecb|central banks?)\b.{0,20}\b(?:respond|react|do|decide|handle|raise|cut)\w*\b/i;

const REACH = [
  [
    'importers',
    /\b(?:import\w*|europe\w*|asia\w*|japan|india|emerging|countries|economies|global\w*|world)\b/i,
  ],
  ['exporters', /\bexport(?:ers?|ing)\b|\bopec\w*\b|\bproducers?\b/i],
  ['inflation', /\b(?:inflation\w*|cpi|cost of living|consumers?|households?|interest rates?)\b/i],
  ['transport', /\b(?:airlines?|aviation|shipping|freight|truck\w*|transport\w*|cruise)\b/i],
  ['industry', /\b(?:industr\w+|manufactur\w*|chemicals?|power|electricity|farm\w*)\b/i],
];

const yearsIn = (q) => {
  const two = q.match(/\b((?:19|20)\d\d)\s*(?:to|and|[-–]|until|through)\s*((?:19|20)\d\d)\b/i);
  if (two) return { from: two[1], to: two[2] };
  const since = q.match(/\b(?:since|after|from) ((?:19|20)\d\d)\b/i);
  if (since) return { from: since[1], to: '9999' };
  const decade = q.match(/\b((?:19|20)\d)0s\b/);
  if (decade) return { from: `${decade[1]}0`, to: `${decade[1]}9` };
  const one = q.match(/\b(?:in|during|the|of) ((?:19|20)\d\d)\b/i) || q.match(/\b(20[0-2]\d)\b/);
  return one ? { from: one[1], to: one[1] } : null;
};

/* "Geopolitical sanctions" are sanctions. The general word counts only where no other names the kind. */
function kindsIn(q) {
  const got = KINDS.filter(([, r]) => r.test(q)).map(([k]) => k);
  return got.length > 1 &&
    !KINDS[0][1].test(q.replace(/\b(?:geopolitic\w*|crises|crisis)\b/gi, ' '))
    ? got.slice(1)
    : got;
}

function read(question) {
  const q = String(question || '')
    .replace(/[’]/g, "'")
    .slice(0, 700);
  const ids = commoditiesIn(q);
  return {
    q,
    ids,
    /* "Commodities" without a name means all of them, set against oil. */
    all: /\b(?:commodit(?:y|ies)|raw materials)\b/i.test(q),
    kinds: kindsIn(q),
    named: EPISODES.filter((e) => e.match.test(q)).map((e) => e.id),
    reach: REACH.filter(([, r]) => r.test(q)).map(([k]) => k),
    together: TOGETHER.test(q),
    years: yearsIn(q),
  };
}
const shape = (r) => {
  const lead = COMMODITY[r.ids[0]] ? r.ids[0] : 'brent';
  return {
    version: SHOCK_ASK_VERSION,
    objective: r.named.length > 1 ? 'comparison' : r.together ? 'relationship' : 'general',
    lead,
    compare: r.ids.slice(1),
    all: r.all,
    kinds: r.kinds.length ? r.kinds : ['war'],
    named: r.named,
    reach: r.reach,
    years: r.years,
    together: r.together,
    /* False for "which commodities move with oil?", which asks about no event. */
    events: r.kinds.length > 0 || r.named.length > 0,
  };
};

/* A second part that asks about companies, and an industry named for what it earns. */
const SECOND =
  /^(.{15,}?)[,;]? (?:and|then) ((?:which|what|who|whose|how|are|is|do|does|could|would|where)\b.+)$/i;
const EARNS = /\b(?:profits?|profitab\w+|margins?|earnings)\b/i;
/**
 * The group of companies a question about a market also asks about, or null.
 * @returns {{ market: string, group: object, asked: string }|null} `market` is the part about the market
 */
export function groupBeside(question) {
  const q = String(question || '').slice(0, 700);
  const two = SECOND.exec(q);
  const named =
    two && MARKET_OTHER.test(two[2]) && !MARKET_OTHER.test(two[1]) ? groupIn(two[2]) : null;
  if (named && ['industry', 'sector'].includes(named.kind))
    return { market: two[1], group: named, asked: two[2] };
  if (!EARNS.test(q) || MARKET_OTHER.test(q)) return null;
  /* "Airline profitability": the industry is named by what it earns. Oil and gas are the market itself here. */
  const own = INDUSTRIES.find((i) => i.id !== 'oil_gas' && i.re.test(q));
  return own ? { market: q, group: { kind: 'industry', id: own.id }, asked: q } : null;
}

/**
 * @param {string} question
 * @param {{ company?: unknown, companies?: number, previous?: string|null }} q  the company the question is about,
 *   and the question before it, for a follow-up as short as "And gold?"
 * @returns {object|null}
 */
export function shockAsk(question, { company = null, companies = 0, previous = null } = {}) {
  if (company || companies) return null;
  /* "..., and which energy companies are exposed?" adds a group to a question about a market. The market's history
     answers the first part and the group's own results the second (groupBeside). */
  const parts = groupBeside(question);
  const r = read(parts?.market || question);
  if (!r.q.trim()) return null;
  const market = r.ids.length > 0 || r.all;
  const moved = r.kinds.length > 0 || r.named.length > 0;
  const own =
    market &&
    !MARKET_OTHER.test(r.q) &&
    !BANK.test(r.q) &&
    !ASSUMED.test(r.q) &&
    !(RECENT.test(r.q) && !HISTORY.test(r.q)) &&
    ((moved && RELATES.test(r.q)) || (r.together && (r.all || r.ids.length > 1)));
  if (own) return shape(r);
  /* A short follow-up keeps what it does not change. It never turns a question about something else into this. */
  if (!previous || r.q.split(/\s+/).length > 12 || RECENT.test(r.q) || MARKET_OTHER.test(r.q))
    return null;
  if (!market && !moved && !r.together) return null;
  const before = shockAsk(previous);
  if (!before) return null;
  return {
    ...before,
    ...(market
      ? { lead: r.ids[0] || before.lead, compare: r.ids.slice(1), all: r.all || before.all }
      : {}),
    ...(moved
      ? { kinds: r.kinds.length ? r.kinds : before.kinds, named: r.named, events: true }
      : {}),
    ...(r.years ? { years: r.years } : {}),
    ...(r.together ? { together: true, objective: 'relationship' } : {}),
    followUp: true,
  };
}
