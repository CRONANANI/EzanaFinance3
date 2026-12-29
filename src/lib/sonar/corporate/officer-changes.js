/**
 * Who leaves and who joins, from item 5.02 of a Form 8-K (Dec 29 2026).
 *
 * leadership.js reads one company's filings for one company's answer. This reads the same item for a whole index, so it
 * has to say, filing by filing, whether a post changed hands and whether it could tell. By rule, without a model: each
 * change keeps the sentence it rests on, and a filing that speaks of a post in words the rules do not follow is marked
 * unclear instead of being left out in silence.
 *
 * Pure. The reader is api/cron/ingest-8k-events.
 */
import { isoDate, rolesIn } from './leadership.js';

/* A new number makes the job read the stored sections again. No filing is fetched twice for that. */
export const OFFICER_PARSER = 1;
export const CHANGE_LABEL = { leaves: 'Leaves', joins: 'Joins' };

/** Item 5.02 up to the next item or the signature. An item named inside a sentence does not end it. */
export function officerSection(text) {
  const t = String(text || '');
  const head = [...t.matchAll(/(?:^|\n)[^\w\n]*item\s*5\.\s?02\b[.:]?/gi)];
  const at = head[0];
  if (!at) return '';
  const rest = t.slice(at.index + at[0].length);
  const end = rest.search(
    /\n[^\w\n]*item\s*\d{1,2}\.\s?\d{2}\b|\n[^\w\n]*signatures?[^\w\n]*(?:\n|$)|\n[^\w\n]*pursuant to the requirements of the securities exchange act/i,
  );
  return (end < 0 ? rest : rest.slice(0, end))
    .replace(
      /^[\s.:]*(?:departure of|election of|appointment of|compensatory)[^\n]{0,260}(?:\n|$)/i,
      '\n',
    )
    .trim()
    .slice(0, 9000);
}

const LEAVE =
  /\b(?:resign(?:s|ed|ing|ation)?|retir(?:e|es|ed|ing|ement)|step(?:s|ped|ping)? (?:down|aside)|depart(?:s|ed|ing|ure)?|cease[sd]?|ceasing|leav(?:e|es|ing)(?= (?:the company|the firm|his|her|to|as|effective|on|in|at the end|from|our))|left (?:the company|his|her)|terminat(?:ed|ion)|separat(?:ed?|ion|ing)|transition(?:s|ed|ing)? (?:from|out of|to an? (?:advis\w+|consult\w+|non-executive))|no longer (?:serve|be|serving)|removed as|replac(?:e|es|ed|ing)|succeed(?:s|ed|ing)?|successor to)\b/i;
/* These say that somebody else left. */
const TAKES_OVER = /\b(?:replac(?:e|es|ed|ing)|succeed(?:s|ed|ing)?|successor to)\b/i;
const JOIN =
  /\b(?:appoint(?:s|ed|ment|ing)?|elect(?:s|ed|ion)?|nam(?:ed|es|ing)|promot(?:es|ed|ion)|hire[sd]?|will (?:become|assume|serve as|join|succeed)|(?:has )?assumed? the (?:role|position|duties)|to serve as|succeed(?:s|ed|ing)?)\b/i;
/* What a contract says would happen is not something that happened. */
const SUPPOSED =
  /\bgood reason\b|\b(?:if|should|unless|in the event|upon (?:a|an|any|his|her|such)|in connection with (?:a|any)) (?:[\w.’']+ ){0,6}(?:resign|terminat|retire|depart|leave|cease|separat)|\b(?:would|shall) be (?:entitled|eligible)\b|\bqualifying termination\b|\bterminat\w+ (?:without|for|other than for) (?:“|")?cause\b.{0,60}\b(?:or|would|will receive|entitled)\b/i;
/* What somebody did before, usually somewhere else. */
const BEFORE =
  /\b(?:prior to (?:joining|his|her|that|this)|previously served|from (?:\d{4}|\w+ \d{4}) (?:to|until|through)|he has served|she has served|began (?:his|her) career|most recently served|served (?:as|in)|has (?:over|more than) \w+ years)\b/i;

const NAME = String.raw`(?:(?:Mr|Ms|Mrs|Dr)\.\s+)?[A-Z][\p{L}'’-]+(?:\s+(?:[A-Z][\p{L}'’-]+|(?:de|van|von|del|la|di)(?=\s+[A-Z])|[A-Z]\.?(?=[\s,]))){0,4}`;
const NAMES = new RegExp(NAME, 'gu');
const NOT_NAME =
  /\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Board|Company|Corporation|Officers?|Directors?|Committee|Chief|Executive|Financial|Operating|Accounting|Senior|Vice|President|Chair\w*|Item|Inc|Corp|LLC|Ltd|Agreement|Plan|Act|Common|Stock|Exhibit|Form|Current|Report|Press|Release|Annual|Meeting|Securities|Exchange|Commission|Section|Interim|Principal|Treasurer|Secretary|Global|Group|Holdings|Bank|Business|Human|Resources|General|Counsel|Compensation|Effective|Regulation|There|This|That|The|These|On|In|As|At|For|Following|Upon|Under|Pursuant|No|Letter|Award|Restricted|Performance|Units?|Employment|Separation|Transition|Release|Advisor|Registrant|University|Nominating|Governance|Audit|He|She|His|Her|They|It|After|Also|Until|During|While|New|York|United|States)\b/;
const surname = (n) =>
  n
    .replace(/^(?:Mr|Ms|Mrs|Dr)\.\s+/, '')
    .replace(/[’']s$/, '')
    .split(/\s+/)
    .at(-1);

/** The people named, where each stands. "Mr. Doe" is the Doe named in full elsewhere in the item. */
export function peopleIn(sentence, all = sentence) {
  const full = [...String(all).matchAll(NAMES)]
    .map((m) => m[0].replace(/^(?:Mr|Ms|Mrs|Dr)\.\s+/, '').replace(/[’']s$/, ''))
    .filter((n) => /\s/.test(n) && !NOT_NAME.test(n));
  const out = [];
  for (const m of String(sentence).matchAll(NAMES)) {
    let raw = m[0];
    let index = m.index;
    /* "On Friday Jane Doe" and "Company Jane Doe": the words before the name are not part of it. */
    while (
      /\s/.test(raw) &&
      NOT_NAME.test(raw.split(/\s+/)[0]) &&
      !/^(?:Mr|Ms|Mrs|Dr)\./.test(raw)
    ) {
      const cut = raw.match(/^\S+\s+/)[0];
      raw = raw.slice(cut.length);
      index += cut.length;
    }
    const titled = /^(?:Mr|Ms|Mrs|Dr)\.\s+/.test(raw);
    const bare = raw.replace(/^(?:Mr|Ms|Mrs|Dr)\.\s+/, '').replace(/[’']s$/, '');
    if (NOT_NAME.test(bare)) continue;
    if (!titled && !/\s/.test(bare)) continue;
    const known = full.find((n) => surname(n) === surname(bare) && n.length >= bare.length);
    out.push({
      name: known || (titled && !/\s/.test(bare) ? raw : bare),
      index,
      end: index + raw.length,
    });
  }
  return out;
}

const POSTS =
  /\b(?:(?:co-)?chief (?:executive|financial|operating)(?: officer)?|principal (?:executive|financial) officer|ceo|cfo|coo|(?<!vice )(?<!vice-)president|(?:executive )?chair(?:man|woman|person)?(?! of the \w+ committee))\b/gi;
/* "Chief Financial Officer of Acme Corp." is somebody else's officer. */
const ELSEWHERE =
  /^[^.;]{0,30}?\b(?:of|at|for|with) (?!the (?:[Cc]ompany|[Rr]egistrant|[Cc]orporation|[Ff]irm|[Bb]ank|[Bb]oard|[Pp]artnership|[Tt]rust)\b|our\b|us\b|its\b|(?:Company|Registrant)\b|(?:January|February|March|April|May|June|July|August|September|October|November|December)\b)(?:[Tt]he )?([A-Z][\p{L}&.’'-]*)/u;
const wordsOf = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\d& ]+/gu, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 1 &&
        !/^(?:inc|corp|corporation|company|co|the|plc|ltd|group|holdings?)$/.test(w),
    );

function postsIn(sentence, company) {
  const own = wordsOf(company);
  /* "U.S. Bancorp", "J.B. Hunt": letters with dots are one word. */
  const whole = String(company || '')
    .toLowerCase()
    .replace(/[^\p{L}\d&]/gu, '');
  return [...sentence.matchAll(POSTS)]
    .map((m) => {
      const after = sentence.slice(m.index + m[0].length);
      const other = after.match(ELSEWHERE)?.[1];
      const [role] = rolesIn(m[0], { sentence: true });
      const word = String(other || '')
        .toLowerCase()
        .replace(/[^\p{L}\d&]/gu, '');
      return {
        role,
        index: m.index,
        end: m.index + m[0].length,
        other:
          Boolean(other) &&
          !own.includes(word) &&
          !own.some((w) => word.startsWith(w)) &&
          !whole.startsWith(word),
        interim: /\b(?:interim|acting)\b[\s\w-]{0,30}$/i.test(sentence.slice(0, m.index)),
      };
    })
    .filter((p) => p.role && !p.other);
}

const MONTH =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const WHEN = new RegExp(
  String.raw`\b(?:effective|until|as of|through|on or about|following|no later than)\b[^.;]{0,60}?(${MONTH}\s+\d{1,2},?\s+\d{4})`,
  'i',
);
const nearest = (list, at) =>
  list.slice().sort((a, b) => Math.abs(a.index - at) - Math.abs(b.index - at))[0] || null;
/** The person a verb is about: the last one named before it, otherwise the first one after. */
const about = (people, at) =>
  people.filter((p) => p.end <= at).at(-1) || people.find((p) => p.index >= at) || null;

const sentencesOf = (section) =>
  section
    .split(/\n|(?<=[a-z0-9)"”%]\.)\s+(?=[A-Z“"(])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && s.length <= 1600);

/**
 * @param {string} section  officerSection()
 * @returns {{ changes: Array<{ person, role, roleLabel, change, interim, effective, quote }>, state: 'read'|'unclear', posts: string[] }}
 *   `state` unclear: a post is spoken of beside a leaving, and no rule could say who
 */
export function officerChanges(section, { company = '' } = {}) {
  const text = String(section || '');
  const out = [];
  const loose = new Set();
  const spoken = new Set();
  const add = (c) => {
    const same = out.find(
      (x) =>
        x.role === c.role &&
        x.change === c.change &&
        (!x.person || !c.person || surname(x.person) === surname(c.person)),
    );
    if (!same) out.push(c);
    else {
      same.person ||= c.person;
      same.effective ||= c.effective;
      if (c.interim) same.interim = true;
    }
  };
  for (const s of sentencesOf(text)) {
    if (SUPPOSED.test(s)) continue;
    const posts = postsIn(s, company);
    for (const p of posts) spoken.add(p.role.id);
    if (!posts.length) continue;
    const leave = [...s.matchAll(new RegExp(LEAVE.source, 'gi'))];
    const join = [...s.matchAll(new RegExp(JOIN.source, 'gi'))];
    if (!leave.length && !join.length) continue;
    if (BEFORE.test(s) && !/\b(?:notified|informed|announced|appointed|resign\w*|will)\b/i.test(s))
      continue;
    const people = peopleIn(s, text);
    const effective = isoDate(s.match(WHEN)?.[1]) || null;
    const quote = s.length > 420 ? `${s.slice(0, 417).trim()}...` : s;
    const row = (post, person, change) => ({
      person: person?.name || null,
      role: post.role.id,
      roleLabel: post.role.label,
      change,
      interim: post.interim,
      effective,
      quote,
    });
    const joiners = new Set();
    for (const j of join) {
      const post =
        nearest(
          posts.filter((p) => p.index > j.index),
          j.index,
        ) || nearest(posts, j.index);
      const passive =
        /\b(?:was|were|been|be|is|will)\s+(?:\w+\s+)?$/i.test(
          s.slice(Math.max(0, j.index - 20), j.index),
        ) || /^will /i.test(j[0]);
      const after = people.find((p) => p.index >= j.index && p.index < post.index + 60);
      const who = passive || !after ? about(people, j.index) : after;
      if (!who) continue;
      joiners.add(surname(who.name));
      add(row(post, who, 'joins'));
    }
    for (const l of leave) {
      const over = TAKES_OVER.test(l[0]);
      const post = over
        ? nearest(posts, l.index)
        : nearest(
            posts.filter(
              (p) =>
                !join.some(
                  (j) =>
                    (j.index > l.index && p.index > j.index) ||
                    (j.index < l.index &&
                      p.index < l.index &&
                      p.index > j.index &&
                      people.some((x) => x.index > p.index && x.index < l.index)),
                ),
            ),
            l.index,
          );
      if (!post) continue;
      /* A director who leaves the board, or a board role that ends, is not an officer leaving the post. */
      const tail = s.slice(l.index, l.index + 120);
      if (
        !over &&
        /^[^,;.]{0,40}\b(?:as|from) (?:a |an |the |his |her |its )?(?:\w+ )?(?:director|member|board)\b/i.test(
          tail,
        ) &&
        !/\b(?:chief|officer|president)\b/i.test(tail)
      )
        continue;
      const rest = people.filter((p) => !joiners.has(surname(p.name)));
      const who = over
        ? people.find((p) => p.index > l.index && !joiners.has(surname(p.name)))
        : about(rest, l.index);
      if (!who) {
        loose.add(post.role.id);
        continue;
      }
      add(row(post, who, 'leaves'));
    }
  }
  /* A name both leaving and joining one post in one filing stays: an interim officer often does. */
  for (const c of out) if (c.change === 'leaves') loose.delete(c.role);
  /* The post and a leaving stand in the item, in sentences that do not meet. */
  const leaves = LEAVE.test(text.replace(new RegExp(TAKES_OVER.source, 'gi'), ''));
  const cfoOpen =
    spoken.has('chief_financial') &&
    leaves &&
    !out.some((c) => c.role === 'chief_financial') &&
    !SUPPOSED.test(text);
  return {
    changes: out.slice(0, 12),
    state: loose.size || cfoOpen || !text ? 'unclear' : 'read',
    posts: [...spoken],
  };
}
