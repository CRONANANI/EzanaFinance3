/**
 * What a Form 8-K says, in its own sentences (Phase V, Dec 28 2026).
 *
 * The filing list types and dates an event. This reads the filing: the section under each item
 * and, for results and guidance, the press release attached as exhibit 99.1. A fact is a sentence
 * from the document with the figures and dates found in it. Nothing is worded by a model and
 * nothing is carried from one filing to another.
 *
 *   filing     the document exists and was filed on a date
 *   fact       what the document says took place, will take place or is expected
 *
 * Every read says what it did not cover: a long section is cut, an exhibit may be missing and a
 * sentence with no date has none given to it.
 *
 * Pure. Tested in scripts/check-sonar-corporate.mjs.
 */
import { ITEMS, itemSection } from './events.js';

export const FILING_FACTS_VERSION = 'filing-facts-v1';

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December';
const DATE = new RegExp(`\\b(${MONTHS})\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`, 'g');
const EFFECTIVE = new RegExp(
  `\\b(?:effective|closed|completed|consummated)(?:\\s+(?:as of|on|from))?\\s+((?:${MONTHS})\\s+\\d{1,2},?\\s+\\d{4})`,
  'i',
);
const iso = (t) => {
  const d = new Date(`${String(t).replace(/,/g, '')} UTC`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const MONEY = /(?:US)?\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:billion|million|thousand))?/gi;
const PERCENT = /\b\d+(?:\.\d+)?\s?(?:%|percent)/gi;
/* A forward statement about the company's own numbers. */
const GUIDANCE =
  /\b(?:outlook|guidance|expects?|anticipates?|forecasts?|projects?)\b[^.]{0,160}\b(?:revenue|sales|margin|earnings|EPS|income|capital expenditures?|cash flow|expenses?)\b|\b(?:revenue|sales|margin|earnings|EPS|income|capital expenditures?|cash flow)\b[^.]{0,80}\b(?:is|are) expected to\b/i;
const RESULT =
  /\b(?:revenue|net sales|net income|diluted (?:EPS|earnings per share)|operating income|free cash flow)\b[^.]{0,120}(?:\$|%|percent)/i;
const BOILER =
  /forward-looking|safe harbor|incorporated (?:herein )?by reference|shall not be deemed|furnished (?:as|pursuant|herewith)|does not purport|qualified in its entirety|Exchange Act of 1934|risks and uncertainties|webcast|conference call/i;

/* What a sentence must hold to be the point of its item. */
const POINT = {
  agreement: /\b(?:entered into|terminat\w+|amend\w+|agreement)\b/i,
  distress: /\b(?:chapter (?:7|11)|bankruptcy|receiver\w*|petition)\b/i,
  incident: /\b(?:unauthori[sz]ed|incident|cyber\w*|access)\b/i,
  acquisition: /\b(?:complet\w+|acqui\w+|merger|consummat\w+|sold|sale of|divest\w+)\b/i,
  earnings: RESULT,
  financing: /\b(?:notes?|credit|loan|borrow\w*|issu\w+|principal)\b/i,
  restructuring: /\b(?:restructur\w+|reduc\w+|workforce|charges?|exit)\b/i,
  impairment: /\b(?:impair\w+|charge|write-?down)\b/i,
  listing: /\b(?:nasdaq|nyse|listing|delist\w*|notice)\b/i,
  auditor: /\b(?:dismiss\w*|engag\w*|resign\w*|auditor|accounting firm)\b/i,
  restatement: /\b(?:no longer be relied|restat\w+|error)\b/i,
  control: /\b(?:control|acqui\w+|merger)\b/i,
  leadership: /\b(?:appoint\w*|resign\w*|retir\w*|elect\w*|step\w* down|depart\w*)\b/i,
  vote: /\b(?:approv\w+|elect\w+|voted?)\b/i,
  disclosure: /\b(?:announc\w+|expects?|repurchas\w+|dividend|issued)\b/i,
  other:
    /\b(?:announc\w+|repurchas\w+|dividend|settle\w*|investigation|approv\w+|expects?|declared|complaint|order)\b/i,
};
/* Subjects that cut across the item numbers. */
const TOPICS = [
  ['capital_allocation', /\b(?:repurchase|buyback|dividend|capital return)\b/i],
  [
    'regulatory',
    /\b(?:FDA|FTC|SEC|Department of Justice|DOJ|antitrust|investigation|consent decree|subpoena|regulator\w*)\b/,
  ],
  ['guidance', GUIDANCE],
];

const sentences = (t) =>
  String(t || '')
    .replace(/\n+/g, ' ')
    .split(/(?<=[a-z0-9)"”%]\.)\s+(?=[A-Z“"])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 40 && s.length <= 900);

function fact(s, kind, source, filedAt) {
  const dates = [...s.matchAll(DATE)].map((m) => iso(m[0])).filter(Boolean);
  const eff = s.match(EFFECTIVE);
  return {
    kind,
    topics: TOPICS.filter(([, re]) => re.test(s)).map(([id]) => id),
    text: s.length > 340 ? `${s.slice(0, 337).trim()}...` : s,
    amounts: [...new Set([...(s.match(MONEY) || []), ...(s.match(PERCENT) || [])])].slice(0, 6),
    dates: [...new Set(dates)].slice(0, 4),
    effective: eff ? iso(eff[1]) : null,
    /* A sentence about what will happen is not something that has. */
    forward:
      /\b(?:will|expects?|anticipates?|intends?|plans? to|outlook|guidance|subject to)\b/i.test(
        s,
      ) || Boolean(eff && filedAt && iso(eff[1]) > filedAt),
    source,
  };
}

/** The address of exhibit 99.1 as the filing's own exhibit list links it, or null. */
export function pressReleaseUrl(html, baseUrl) {
  const links = [...String(html || '').matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
  const hit =
    links.find(([, href]) => /(?:ex|exhibit)[-_.]?0?99[-_.]?0?1?\w*\.html?$/i.test(href)) ||
    links.find(([, , text]) => /press release|99\.1/i.test(text.replace(/<[^>]+>/g, ' ')));
  if (!hit) return null;
  try {
    const u = new URL(hit[1], baseUrl);
    const dir = String(baseUrl).replace(/[^/]*$/, '');
    /* Only a file of the same filing on sec.gov is ever opened. */
    return u.protocol === 'https:' && u.href.startsWith(dir) && u.hostname === 'www.sec.gov'
      ? u.href
      : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ text: string, exhibit?: string|null }} doc  plain text (events.js plainText)
 * @param {{ items: Array<{ item, type }>, filedAt: string }} event
 * @returns {{ facts: Array, limits: string[], read: 'filing'|'filing_and_release'|'none' }}
 */
export function factsFrom({ text, exhibit = null } = {}, event) {
  const facts = [];
  const limits = [];
  const add = (f) => {
    if (!facts.some((x) => x.text.slice(0, 80) === f.text.slice(0, 80))) facts.push(f);
  };
  if (!text) return { facts, limits: ['The filing could not be read.'], read: 'none' };
  for (const { item, type } of event.items || []) {
    const section = itemSection(text, item);
    if (!section) {
      limits.push(`The section for item ${item} was not found.`);
      continue;
    }
    if (section.length >= 6000) limits.push(`Only the first part of item ${item} was read.`);
    sentences(section)
      .filter((s) => POINT[type]?.test(s) && !BOILER.test(s))
      .slice(0, 2)
      .forEach((s) => add(fact(s, type, `item ${item}`, event.filedAt)));
  }
  const wantsRelease = (event.items || []).some((i) =>
    ['earnings', 'disclosure', 'other', 'acquisition', 'restructuring'].includes(i.type),
  );
  if (wantsRelease && exhibit) {
    const s = sentences(exhibit.slice(0, 40_000)).filter((x) => !BOILER.test(x));
    s.filter((x) => RESULT.test(x) && !GUIDANCE.test(x))
      .slice(0, 2)
      .forEach((x) => add(fact(x, 'results', 'press release (exhibit 99.1)', event.filedAt)));
    s.filter((x) => GUIDANCE.test(x))
      .slice(0, 2)
      .forEach((x) => add(fact(x, 'guidance', 'press release (exhibit 99.1)', event.filedAt)));
  } else if (wantsRelease) limits.push('The attached press release was not read.');
  if (!facts.length) limits.push('No sentence could be taken as a clear statement of the event.');
  return {
    facts: facts.slice(0, 5),
    limits,
    read: exhibit && wantsRelease ? 'filing_and_release' : 'filing',
  };
}
export const itemLabel = (item) => ITEMS[Number(item)]?.[1] || null;
