/**
 * People whose name investors use for a company (Dec 27 2026): "What does life after Buffett look
 * like?" is a question about Berkshire Hathaway, though no company is named.
 *
 * The link is only who a question means. It says nothing about who holds a post today: a listed
 * person may have retired or moved, and the leadership method has to establish that from a dated
 * record (engine/methodologies.js). A name counts only when the question is about running or
 * leaving the company, so "What is Buffett buying?" stays a question about an investor.
 *
 * Pure data and one matcher, client-safe.
 */
const PEOPLE = [
  [['warren buffett', 'buffett', 'greg abel'], 'BRK.B', 'Berkshire Hathaway'],
  [['jensen huang', 'jensen'], 'NVDA', 'NVIDIA'],
  [['elon musk', 'musk', 'elon'], 'TSLA', 'Tesla'],
  [['tim cook'], 'AAPL', 'Apple'],
  [['satya nadella', 'nadella'], 'MSFT', 'Microsoft'],
  [['mark zuckerberg', 'zuckerberg'], 'META', 'Meta Platforms'],
  [['jeff bezos', 'bezos', 'andy jassy', 'jassy'], 'AMZN', 'Amazon'],
  [['sundar pichai', 'pichai'], 'GOOGL', 'Alphabet'],
  [['jamie dimon', 'dimon'], 'JPM', 'JPMorgan Chase'],
  [['lisa su'], 'AMD', 'Advanced Micro Devices'],
  [['larry ellison', 'ellison', 'safra catz'], 'ORCL', 'Oracle'],
  [['alex karp', 'karp'], 'PLTR', 'Palantir'],
  [['hock tan'], 'AVGO', 'Broadcom'],
  [['marc benioff', 'benioff'], 'CRM', 'Salesforce'],
  [['bob iger', 'iger'], 'DIS', 'Disney'],
  [['larry fink'], 'BLK', 'BlackRock'],
  [['david solomon'], 'GS', 'Goldman Sachs'],
  [['brian chesky'], 'ABNB', 'Airbnb'],
  [['dara khosrowshahi', 'khosrowshahi'], 'UBER', 'Uber'],
  [['howard schultz'], 'SBUX', 'Starbucks'],
];

const ENTRIES = PEOPLE.flatMap(([names, ticker, name]) =>
  names.map((n) => ({ n, ticker, name })),
).sort((a, b) => b.n.length - a.n.length);
const BY_NAME = new Map(ENTRIES.map((e) => [e.n, e]));
const RE = new RegExp(`(?<![\\w])(${ENTRIES.map((e) => e.n).join('|')})(?![\\w-])`, 'i');

/* Running it, leaving it, or what is left behind. */
const ROLE =
  /\b(?:after|without|post|succe(?:ed\w*|ss\w+)|heirs?|replac\w+|step(?:s|ped|ping)? (?:down|aside|back)|resign\w*|retir\w+|leav(?:e|es|ing)|left|quits?|depart\w*|tak(?:e|es|ing) over|hand(?:s|ed|ing)? over|gone|ceo|chief executive|chair\w*|founder|(?:run|runs|running|lead|leads|leading) (?:the|his|her)|key[- ](?:man|person)|his (?:company|firm|business|stock)|her (?:company|firm|business|stock)|(?:fill\w*|step\w* into) .{0,20}shoes|outlast\w*|era|legacy|goes|moved on|moves on|out of the picture|torch|baton|hangs? (?:it )?up|bows? out|exits?|dies|once|when)\b/i;

/* What the person buys, says or thinks is not about running the company. */
const INVESTS =
  /\b(?:buy\w*|bought|sell\w*|sold|own\w*|hold\w*|held|portfolio|stakes?|positions?|invest\w*|pick\w*|bet\w*|say\w*|said|think\w*|thinks|net worth)\b/i;

/** Whether a text names the person known for this company. */
export const knownFor = (text, ticker) =>
  Boolean(ticker) &&
  ENTRIES.some(
    (e) =>
      e.ticker === ticker &&
      e.n.length > 4 &&
      new RegExp(`(?<![\\w])${e.n}(?![\\w-])`, 'i').test(text),
  ) &&
  !INVESTS.test(text);

/** The company a question means by naming the person known for it, or null. */
export function companyByPerson(text) {
  const t = String(text || '');
  const m = t.match(RE);
  if (!m || !ROLE.test(t) || INVESTS.test(t)) return null;
  const hit = BY_NAME.get(m[1].toLowerCase());
  return { ticker: hit.ticker, name: hit.name, surface: m[1], person: m[1] };
}
