/**
 * Who runs a company, from dated evidence only (Dec 28 2026).
 *
 * One record per statement a source makes: a person, a post, the dates the source gives and what
 * kind of source it is. Records are never merged into a claim no source makes:
 *
 *   insider_filing  the officer's own title on a Form 3, 4 or 5. Shows who signed with that title on
 *                   that date. It is never enough, alone, to say who holds the post now
 *   form_8k         an officer change the company filed (item 5.02), in the filing's words
 *   news_report     a dated headline. Reported, not confirmed by the company here
 *   market_odds     a prediction market price. An opinion with money behind it, never a decision
 *
 * An appointment that has been announced and has not taken effect is `announced`, whatever the
 * headline says. When sources disagree the answer says so; the latest does not silently win.
 *
 * Pure. Tested in scripts/check-sonar-corporate.mjs.
 */
import { itemSection } from './events.js';

export const LEADERSHIP_VERSION = 'leadership-v1';

const ROLES = [
  [
    'chief_executive',
    'Chief executive',
    /\b(?:co-?)?(?:ceo|chief executive(?: officer)?|principal executive officer)\b/i,
  ],
  ['chair', 'Chair', /\b(?:executive )?chair(?:man|woman|person)?\b(?! of the \w+ committee)/i],
  [
    'chief_financial',
    'Chief financial officer',
    /\b(?:cfo|chief financial officer|principal financial officer)\b/i,
  ],
  ['chief_operating', 'Chief operating officer', /\b(?:coo|chief operating officer)\b/i],
  ['president', 'President', /(?<!vice )(?<!vice-)\bpresident\b/i],
  ['founder', 'Founder', /\b(?:co-?)?founder\b/i],
];
/* "EVP, Pres. & CEO, BDS" runs a division of Boeing, not Boeing. */
const DIVISION =
  /\b(?:EVP|SVP|VP|vice president)\b|\b(?:ceo|chief executive officer|president|pres\.?)\s*(?:,|-|–|of)\s*(?!(?:president|pres|chair|director|founder|co-?founder|and|chief|ceo|cfo|coo|secretary|treasurer|the company)\b)[A-Za-z]/i;
/** Every company-wide post a title names, the most senior first. */
export function rolesIn(title, { sentence = false } = {}) {
  const t = String(title || '');
  if (!t || /^see remarks$/i.test(t.trim())) return [];
  const division = sentence
    ? /\b(?:officer|ceo|president),? of (?:its|the|our) [\w ]{2,40}(?:unit|division|segment|business|subsidiary)\b/i.test(
        t,
      )
    : DIVISION.test(t);
  return ROLES.filter(
    ([id, , re]) => re.test(t) && !(division && ['chief_executive', 'president'].includes(id)),
  ).map(([id, label]) => ({ id, label }));
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
/** "BUFFETT WARREN E" and "Newstead Jennifer" (surname first, as filed) as people write them. */
export function personName(raw) {
  const w = String(raw || '')
    .replace(/[.,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (w.length < 2) return String(raw || '').trim();
  const suffix = /^(?:jr|sr|ii|iii|iv)$/i.test(w.at(-1)) ? w.pop() : null;
  const [last, first, ...mid] = w;
  const say = (x) => (/^[A-Z]{2,}$/.test(x) ? x.split('-').map(cap).join('-') : x);
  const middle = mid.map((m) => (m.length === 1 ? `${m.toUpperCase()}.` : say(m)));
  return [say(first), ...middle, say(last), suffix ? cap(suffix) : null].filter(Boolean).join(' ');
}

const rec = (x) => ({
  person: null,
  role: null,
  roleLabel: null,
  appointed: null,
  effective: null,
  departed: null,
  announced: null,
  asOf: null,
  status: 'unconfirmed',
  source: null,
  url: null,
  evidenceType: null,
  quote: null,
  ...x,
});

/** The latest title each officer signed for, one record per person and post. */
export function fromInsiderFilings(rows, company) {
  const seen = new Set();
  const out = [];
  for (const r of [...(rows || [])].sort((a, b) =>
    String(b.filed_at).localeCompare(String(a.filed_at)),
  )) {
    if (!r.is_officer) continue;
    for (const role of rolesIn(r.reporter_title).slice(0, 2)) {
      const key = `${r.reporter_cik || r.reporter_name}|${role.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(
        rec({
          company,
          person: personName(r.reporter_name),
          role: role.id,
          roleLabel: role.label,
          title: r.reporter_title,
          asOf: String(r.filed_at).slice(0, 10),
          status: 'signed_as',
          source: `Insider filing (Form ${r.form_type || '4'})`,
          evidenceType: 'insider_filing',
        }),
      );
    }
  }
  return out;
}

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December';
const DATE = new RegExp(`\\b(${MONTHS})\\s+(\\d{1,2}),?\\s+(\\d{4})\\b`);
export function isoDate(text) {
  const m = String(text || '').match(DATE);
  if (!m) return null;
  const d = new Date(`${m[1]} ${m[2]}, ${m[3]} UTC`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
const effectiveIn = (s) => {
  const m = s.match(
    new RegExp(
      `effective(?:\\s+(?:as of|on|from|upon|immediately on))?\\s+((?:${MONTHS})\\s+\\d{1,2},?\\s+\\d{4})`,
      'i',
    ),
  );
  return m ? isoDate(m[1]) : null;
};
const NAME = String.raw`(?:(?:Mr|Ms|Mrs|Dr)\.\s+)?[A-Z][\w'’-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][\w'’-]+){0,3}`;
const JOINS = new RegExp(
  String.raw`\b(?:appointed|elected|named|promoted)\s+(${NAME})(?:,[^,]{0,80},)?\s+(?:as|to)\b`,
);
const JOINED = new RegExp(
  String.raw`(${NAME})(?:,[^,]{0,80},)?\s+(?:was|has been|will be(?:come)?|had been)\s+(?:appointed|elected|named|promoted)?`,
);
const LEAVES =
  /\b(?:resign\w*|retir\w+|step(?:s|ped|ping)?\s+down|depart\w*|will\s+(?:cease|leave)|ceased)\b/i;
const NOT_A_NAME =
  /^(?:The|On|In|As|Company|Board|Item|Effective|Mr|Ms|Dr|Pursuant|Upon|There|Chief|Executive|President|Officer|Directors?|Committee|Inc|Corporation)\b/;
const TWO_WORDS = new RegExp(
  String.raw`(?:(?:Mr|Ms|Mrs|Dr)\.\s+[A-Z][\w'’-]+|[A-Z][\w'’-]+(?:\s+[A-Z]\.)?(?:\s+[A-Z][\w'’-]+){1,3})`,
  'g',
);
const NOT_IN_A_NAME = new RegExp(
  `\\b(?:${MONTHS}|Board|Company|Officers?|Directors?|Committee|Chief|Executive|President|Item|Corporation|Inc|Agreement|Plan|Act|Common|Stock)\\b`,
);
/* The person who leaves is the last one named before the verb: "Mr. Doe notified the Board that he
   will retire". */
const leaverIn = (s) => {
  const at = s.search(LEAVES);
  const before = at > 0 ? s.slice(0, at) : '';
  return (
    [...before.matchAll(TWO_WORDS)]
      .map((m) => m[0].replace(/^(?:On|In|As|The|Effective)\s+/, ''))
      .filter((n) => !NOT_IN_A_NAME.test(n) && /\s/.test(n))
      .at(-1) || null
  );
};
const nameIn = (m) => {
  const n = m?.[1]?.trim();
  return n && !NOT_A_NAME.test(n.replace(/^(?:Mr|Ms|Mrs|Dr)\.\s+/, '')) ? n : null;
};

/** Officer changes in the text of one 8-K, each with the sentence it rests on. */
export function fromForm8k(text, { company, filedAt, url = null, now = new Date() } = {}) {
  const today = new Date(now).toISOString().slice(0, 10);
  const out = [];
  const sentences = itemSection(text, '5.02').split(/\n|(?<=[a-z0-9)"”]\.)\s+(?=[A-Z])/);
  for (const s of sentences) {
    if (s.length < 40 || s.length > 900) continue;
    const joins = /\b(?:appoint|elect|nam|promot)ed\b|\bwill (?:become|succeed)\b/i.test(s);
    const leaves =
      /\bresign\w*|\bretir\w+|\bstep(?:s|ped|ping)? down\b|\bdepart\w*|\bcease\w*/i.test(s);
    const [role] = rolesIn(s, { sentence: true });
    if (!role || (!joins && !leaves)) continue;
    const effective = effectiveIn(s);
    const person = joins ? nameIn(s.match(JOINS)) || nameIn(s.match(JOINED)) : leaverIn(s);
    const done = effective && effective <= today;
    out.push(
      rec({
        company,
        person,
        role: role.id,
        roleLabel: role.label,
        announced: filedAt,
        effective,
        appointed: joins && done ? effective : null,
        departed: leaves && !joins && done ? effective : null,
        status: done ? (joins ? 'took_effect' : 'departed') : 'announced',
        source: 'Form 8-K, item 5.02',
        url,
        evidenceType: 'form_8k',
        quote: s.length > 320 ? `${s.slice(0, 317).trim()}...` : s,
      }),
    );
    if (out.length >= 4) break;
  }
  return out;
}

const HEADLINE =
  /\b(?:CEO|chief executive|CFO|chief financial officer|chair(?:man|woman|person)?|successor|succession)\b/i;
const CHANGE =
  /\b(?:names?|named|appoints?|appointed|promotes?|succeeds?|successor|succession|steps? down|stepping down|retires?|retiring|resigns?|resigned|ousted|replaces?|to become|becomes|takes over|interim|departs?|departure|hires)\b/i;
export function fromNews(rows, company) {
  return (rows || [])
    .filter((r) => HEADLINE.test(r.title) && CHANGE.test(r.title))
    .slice(0, 5)
    .map((r) => {
      const [role] = rolesIn(r.title, { sentence: true });
      return rec({
        company,
        role: role?.id || null,
        roleLabel: role?.label || 'Leadership',
        announced: String(r.published_utc || r.date).slice(0, 10),
        status: 'reported',
        source: r.publisher_name || 'News report',
        url: r.article_url || null,
        evidenceType: 'news_report',
        quote: r.title,
      });
    });
}

/** Market prices on who comes next. Kept apart from every record above. */
export function fromMarkets(rows, company) {
  return (rows || [])
    .filter((r) => /\b(?:CEO|chief executive)\b/i.test(r.question) && r.probability != null)
    .sort((a, b) => Number(b.probability) - Number(a.probability))
    .slice(0, 4)
    .map((r) =>
      rec({
        company,
        role: 'chief_executive',
        roleLabel: 'Chief executive',
        asOf: String(r.indexed_at || '').slice(0, 10) || null,
        status: 'market_opinion',
        source: `Prediction market${r.platform ? ` (${r.platform})` : ''}`,
        url: r.link || null,
        evidenceType: 'market_odds',
        quote: r.question,
        probability: Number(r.probability),
      }),
    );
}

/**
 * What the records settle. Who holds a post now rests on a dated company disclosure; an insider
 * filing's title says who signed that way on one day and nothing after it.
 *
 *   established        a Form 8-K appointment that has taken effect, with nothing later
 *   last_seen          only a title on an insider filing: named with its date, not as current
 *   change_on_record   a later record concerns the post
 *   not_established    no dated filing names anyone
 *
 * @returns {{ records, leader: object|null, state, note }}
 */
export function leadershipOf(records, { company }) {
  const all = records.filter(Boolean);
  const posts = all.filter((r) => r.role === 'chief_executive');
  const seat = posts
    .filter((r) => r.evidenceType === 'insider_filing')
    .sort((a, b) => b.asOf.localeCompare(a.asOf));
  const filed = posts.filter((r) => r.evidenceType === 'form_8k');
  const reported = posts.filter((r) => r.evidenceType === 'news_report');
  const joined = filed
    .filter((r) => r.status === 'took_effect' && r.person)
    .sort((a, b) => String(b.effective).localeCompare(String(a.effective)))[0];
  const same = (a, b) =>
    a && b && a.split(/\s+/).at(-1).toLowerCase() === b.split(/\s+/).at(-1).toLowerCase();
  /* A title signed after an appointment took effect, by someone else, puts the two at odds. */
  const signedLater =
    joined && seat[0] && seat[0].asOf >= joined.effective && !same(seat[0].person, joined.person)
      ? seat[0]
      : null;
  const leader = joined || seat[0] || null;
  const since = leader?.effective || leader?.asOf || null;
  const later = [...filed, ...reported].filter(
    (r) => since && r !== leader && (r.effective || r.announced) > since,
  );
  if (signedLater) later.unshift(signedLater);
  if (!leader)
    return {
      records: all,
      leader: null,
      state: 'not_established',
      note: `No dated filing read here names ${company}’s chief executive.`,
    };
  const only = leader.evidenceType === 'insider_filing';
  return {
    records: all,
    leader,
    state: later.length ? 'change_on_record' : only ? 'last_seen' : 'established',
    note: later.length
      ? `A later record concerns the post (${later[0].source}, ${later[0].effective || later[0].announced || later[0].asOf}). Read it before relying on the name.`
      : only
        ? `This is the title on an insider filing dated ${leader.asOf}. It does not show who holds the post today, and no company disclosure read here confirms it.`
        : null,
  };
}

const say = {
  signed_as: (r) => `${r.person} signed as ${r.title || r.roleLabel} on ${r.asOf}`,
  took_effect: (r) =>
    `${r.person || 'The appointment'} as ${r.roleLabel.toLowerCase()} took effect ${r.effective} (announced ${r.announced})`,
  departed: (r) =>
    `${r.person || 'The officer'} left the post of ${r.roleLabel.toLowerCase()} effective ${r.effective} (announced ${r.announced})`,
  announced: (r) =>
    `Announced ${r.announced}${r.effective ? `, effective ${r.effective}, which has not passed` : ', with no effective date read'}`,
  reported: (r) => `Reported ${r.announced} by ${r.source}, not confirmed by a filing read here`,
  market_opinion: (r) =>
    `Market price ${(r.probability * 100).toFixed(0)}%. An opinion, not a decision`,
};
/** One record as a sentence that claims no more than its source. */
export const recordText = (r) => (say[r.status] ? say[r.status](r) : r.quote || r.source);
