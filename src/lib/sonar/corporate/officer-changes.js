/**
 * Who leaves and who joins, from item 5.02 of a Form 8-K (Dec 29 2026).
 *
 * leadership.js reads one company's filings for one company's answer. This reads the same item for a whole index, so it
 * has to say, filing by filing, whether a post changed hands and whether it could tell. By rule, without a model: each
 * change keeps the sentence it rests on, and a filing that announces a change the rules cannot follow is marked unclear
 * instead of being left out in silence.
 *
 * Second version, written against the text of real filings: lines broken in the middle of a sentence, "Mr." and
 * initials, a post that only describes a person who gets another one, and dates given once and named after.
 *
 * Pure. The reader is api/cron/ingest-8k-events.
 */
import { isoDate, rolesIn } from './leadership.js';

/* A new number makes the job read the stored sections again. */
export const OFFICER_PARSER = 2;

/** Item 5.02 up to the next item or the signature. An item named inside a sentence does not end it. */
export function officerSection(text) {
  const t = String(text || '');
  const at =
    t.match(/(?:^|\n)[^\w\n]*item\s*5\.\s?02\b[.:]?/i) ||
    /* The heading runs on from the line before it. */
    t.match(
      /\bitem\s*5\.\s?02\b[^\w]{0,12}(?=(?:departure|election|appointment|compensatory|\())/i,
    );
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

/* ── sentences ─────────────────────────────────────────────────────────── */

const HEADING =
  /^(?:\([a-e]\)\s*)?(?:(?:appointment|departure|resignation|retirement|transition|election|promotion|compensat\w+|succession)\b|(?:chief|principal|interim) [\w ]{3,60}(?:transition|departure|appointment|succession|retirement)$)[^.;]{0,140}$/i;
const TITLED = /(?:^|\s)(?:Mr|Ms|Mrs|Dr|No|St|vs)\.$/;
const SHORT = /(?:^|[\s.(])(?:[A-Z]|Inc|Corp|Co|Ltd|Jr|Sr|U\.S|N\.A|L\.P)\.$/;
const OPENS =
  /^(?:On|The|He|She|Mr|Ms|Mrs|Dr|In|As|At|For|Also|Effective|Following|Upon|There|This|These|Prior|Since|From|Before|Pursuant)\b/;

/** Lines as the filing breaks them, put back into sentences. */
export function sentencesOf(section) {
  const paragraphs = [];
  for (const raw of String(section || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const last = paragraphs.at(-1);
    const open =
      last !== undefined &&
      !HEADING.test(last) &&
      (!/[.:;!?]["”)]*$/.test(last) || TITLED.test(last) || /^[a-z]/.test(line));
    if (open) paragraphs[paragraphs.length - 1] = `${last} ${line}`;
    else paragraphs.push(line);
  }
  const out = [];
  for (const p of paragraphs) {
    let from = 0;
    for (const m of p.matchAll(/[.;]["”)]*\s+(?=[A-Z“"(])/g)) {
      const head = p.slice(from, m.index + 1);
      const next = p.slice(m.index + m[0].length);
      /* "Senior Executive Vice President; Chief Financial Officer of the Company" is one person's title. */
      if (
        /^;/.test(m[0]) &&
        /^(?:Chief|President|Executive|Senior|Vice|Treasurer|Chair)/.test(next)
      )
        continue;
      if (p[m.index] === '.' && (TITLED.test(head) || (SHORT.test(head) && !OPENS.test(next))))
        continue;
      out.push(p.slice(from, m.index + m[0].length).trim());
      from = m.index + m[0].length;
    }
    out.push(p.slice(from).trim());
  }
  /* "(i) A was appointed ..., (ii) B was appointed ..." are two statements. */
  return out.flatMap((s) =>
    s
      .split(/(?:,|;|:)?\s+(?:and\s+)?\((?:i{1,3}|iv|v|vi|\d)\)\s+/)
      .map((x) => x.trim())
      .filter((x) => x.length >= 20 && x.length <= 2400),
  );
}

/* ── people ────────────────────────────────────────────────────────────── */

const WORD = String.raw`(?!(?:Mr|Ms|Mrs|Dr)\.)[A-Z][\p{L}'’-]+`;
const NAME = String.raw`(?:(?:Mr|Ms|Mrs|Dr)\.\s+)?(?:(?:[A-Z]\.\s*){1,3})?(?:(?:de|van|von|der|den|del|la|di|du|le)\s+)*${WORD}(?:\s+(?:(?:(?:de|van|von|der|den|del|la|di|du|le)\s+)+${WORD}|${WORD}|[A-Z]\.?(?=[\s,]))){0,9}`;
const NAMES = new RegExp(NAME, 'gu');
const NOT_NAME =
  /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Board|Company|Corporation|Corporate|Officers?|Directors?|Committee|Chief|Executive|Financial|Operating|Accounting|Senior|Vice|President|Co-President|Chair\w*|Item|Inc|Corp|LLC|Ltd|Agreement|Plan|Act|Common|Stock|Exhibit|Form|Current|Report|Press|Release|Annual|Meeting|Securities|Exchange|Commission|Section|Interim|Acting|Principal|Treasurer|Secretary|Controller|Assistant|Deputy|Global|Group|Holdings|Bank|Business|Human|Resources|General|Counsel|Compensation|Effective|Regulation|There|This|That|The|These|Those|On|In|As|At|For|From|Following|Upon|Under|Pursuant|Prior|Previously|Mr|Ms|Letter|Award|Restricted|Performance|Units?|Employment|Separation|Transition|Termination|Resignation|Retirement|Departure|Appointment|Promotion|Election|Succession|Release|Advisor|Registrant|University|Nominating|Governance|Audit|He|She|His|Her|They|It|After|Also|Additionally|Until|During|While|When|New|York|United|States|CEO|CFO|COO|EVP|SVP|Date|Start|Office|Former|Finance|Division|Unit|Markets?|President's|Management|Managing|Director|Head|Lead|Independent|Original|Because|Since|Each|Our|Its|If|With|To|By|And|Of|An?|Customer|Satisfaction|Energy|Policy|Strategy|Operations|Commercial|Technology|Products|Services|Enterprise|Marketing|Planning|Development|Relations|Information|Biographical|Solutions|Systems|Supply|Chain|Digital|Data|Risk|Legal|Affairs|Investor|Retail|Banking|International|Compensatory|Arrangements?|Certain|Value|Creation|Table|Contents|Retention|Target|Pizza|Hut|Dollar|Tree|Foods?|Airlines|Motors?)$/;
const TITLE = /^(?:Mr|Ms|Mrs|Dr)\.\s+/;
const bareOf = (n) =>
  n
    .replace(TITLE, '')
    .replace(/[’'](?:s)?$/, '')
    .trim();
const surname = (n) =>
  bareOf(n)
    .replace(/\s+(?:II|III|IV)$/, '')
    .split(/\s+/)
    .at(-1)
    .toLowerCase();

/** "James K. (Jay) Doe" and 'William "Bill" Doe' as one name. */
const plainNames = (s) =>
  s.replace(/(?<=\p{L}\.?\s)(?:\([A-Z][a-z]+\)|["“][A-Z][a-z]+["”])\s(?=[A-Z])/gu, '');

function candidates(s, own) {
  const out = [];
  for (const m of String(s).matchAll(NAMES)) {
    let raw = m[0];
    let index = m.index;
    if (!TITLE.test(raw)) {
      let first = raw.split(/\s+/)[0].replace(/[’']s$/, '');
      while (
        /\s/.test(raw) &&
        (NOT_NAME.test(first) ||
          (/[’']s?$/.test(raw.split(/\s+/)[0]) && raw.split(/\s+/).length > 2))
      ) {
        const cut = raw.match(/^\S+\s+/)[0];
        raw = raw.slice(cut.length);
        index += cut.length;
        first = raw.split(/\s+/)[0].replace(/[’']s$/, '');
      }
    }
    const bare = bareOf(raw);
    if (
      !bare ||
      bare.split(/\s+/).length > 6 ||
      /\b[A-Z]{3,}\b/.test(bare) ||
      bare.split(/\s+/).some((w) => NOT_NAME.test(w.replace(/[’']s$/, '')))
    )
      continue;
    if (!TITLE.test(raw) && !/\s/.test(bare)) continue;
    const small = squash(bare);
    if (own.some((o) => o.length > 2 && (o.startsWith(small) || small.startsWith(o)))) continue;
    out.push({ raw, bare, titled: TITLE.test(raw), index, end: index + raw.length });
  }
  return out;
}

/** The people named, where each stands. "Mr. Doe" is the Doe named in full elsewhere in the item. */
export function peopleIn(sentence, all = sentence, own = []) {
  const full = candidates(all, own).filter((c) => /\s/.test(c.bare));
  return candidates(sentence, own).map((c) => {
    const known = full
      .filter((f) => surname(f.bare) === surname(c.bare))
      .sort((a, b) => b.bare.length - a.bare.length)[0];
    return {
      name: known && (c.titled || known.bare.length > c.bare.length) ? known.bare : c.bare,
      sure: Boolean(known) || !c.titled,
      index: c.index,
      end: c.end,
    };
  });
}

/* ── posts ─────────────────────────────────────────────────────────────── */

const MONTH_NAMES =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const POSTS =
  /\b(?:(?:co-)?chief (?:executive|financial|operating)(?: officer)?|principal (?:executive|financial) officer|ceo|cfo|coo|(?<!vice )(?<!vice-)(?<!co-)president|(?:executive )?chair(?:man|woman|person)?(?! of the \w+(?: \w+)? committee))\b/gi;
/* "Chief Financial Officer of Acme Corp." is somebody else's officer; "of our Retail Division" is not the company's. */
const ELSEWHERE =
  /^(?:,? (?:designate|elect|americas|emea|asia|europe|nuclear|international|north america|global operations|chicken)\b|[^.;,]{0,12}?\b(?:of|at|for|with) (?:the |our |its |[A-Z][\p{L}&.]*[’']s? )?(?:[\w&,-]+ ){0,6}(?:division|segment|business unit|unit|subsidiary|region)\b)/iu;
const OF =
  /^[^.;,]{0,12}?\b(?:of|at|for|with) (?!the (?:[Cc]ompany|[Rr]egistrant|[Cc]orporation|[Ff]irm|[Bb]ank|[Bb]oard|[Pp]artnership|[Tt]rust)\b|our\b|us\b|its\b|(?:Company|Registrant)\b|(?:January|February|March|April|May|June|July|August|September|October|November|December|Effective|Transition|Start|Separation|Retirement|Closing|Commencement)\b|the (?:Effective|Transition|Start|Separation|Retirement|Closing)\b)(?:[Tt]he )?([A-Z][\p{L}&.’'-]*)/u;
const squash = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\d&]/gu, '');

function postsIn(text, ctx) {
  return [...text.matchAll(POSTS)]
    .map((m) => {
      const before = text.slice(0, m.index);
      const after = text.slice(m.index + m[0].length);
      /* "president and chief executive officer of Acme": both posts are Acme's. */
      const past = after.replace(
        /^(?:[,\s&]|(?:and|chief|executive|financial|operating|accounting|officer|president|vice|senior|chair\w*|director|treasurer|principal)\b)+/i,
        ' ',
      );
      const other = squash((after.match(OF) || past.match(OF))?.[1]);
      const [role] = rolesIn(m[0], { sentence: true });
      /* "ComEd's Chief Financial Officer", where the company is another one. */
      const holder = squash(
        before.match(
          /(?<!(?:Mr|Ms|Mrs|Dr)\. )\b([A-Z][\p{L}\d&.-]*(?: [A-Z][\p{L}&.]*){0,2})[’'](?:s )?\s?(?:[\p{L}&-]+,? ){0,9}$/u,
        )?.[1],
      );
      const theirs =
        holder &&
        !/^(?:the)?(?:company|corporation|firm|registrant|bank|board|partnership|trust)$/.test(
          holder,
        ) &&
        !ctx.whole.some((w) => w.startsWith(holder) || holder.startsWith(w) || holder.endsWith(w));
      const mine =
        !theirs && (!other || ctx.whole.some((w) => w.startsWith(other) || other.startsWith(w)));
      const part =
        ELSEWHERE.test(after) ||
        /\b(?:deputy|assistant|divisional|regional|business unit|segment|former|advis[eo]r to(?: [\w’'&.]+){1,5}|to the|office of the)\s$/i.test(
          before,
        );
      /* "President, Missile Solutions" and "President of North America" run a part of the company. */
      const partHead =
        /^(?:president|ceo|chief executive)/i.test(m[0]) &&
        /^(?:,| of| [-–]) (?!the (?:company|corporation|board)|and\b|chief|effective|who|will|has|each|to\b|as\b|in\b|on\b)(?:[A-Z]\p{L}+)/u.test(
          after,
        ) &&
        !(other && mine) &&
        !/^,? (?:and |& )?(?:Chief|Chair|Director|CEO|CFO|COO|Principal)/.test(after);
      return role && mine && !part && !partHead
        ? {
            id: role.id,
            label: role.label,
            index: m.index,
            interim: /\b(?:interim|acting)\b[\s\w&,’'-]{0,40}$/i.test(
              before
                .split(/,| and /)
                .slice(-2)
                .join(' '),
            ),
          }
        : null;
    })
    .filter(Boolean);
}
const short = (s) => (s.length > 420 ? `${s.slice(0, 417).trim()}...` : s);
/* What somebody did in earlier years. */
const LIFE = new RegExp(
  String.raw`\b(?:served|serving|worked|roles?|positions?)\b[^.]{0,200}\bfrom (?:${MONTH_NAMES} )?\d{4} (?:to|until|through)\b|\b(?:joined|he|she) (?:\w+ ){0,12}(?:was|as) [^.]{0,120}\bin (?:${MONTH_NAMES} )?(?:19|20)\d{2}\b(?!,? (?:the|following))`,
  'i',
);
const ANY_OFFICE =
  /\b(?:officer|president|director|controller|chair\w*|member|board|counsel|treasurer|secretary|head|advisor|adviser|consultant|employee|ceo|cfo|coo)\b/i;

/* ── what is said of them ──────────────────────────────────────────────── */

const SUPPOSED =
  /\bgood reason\b|\bqualifying termination\b|\b(?:would|shall|will) be (?:entitled|eligible)\b|\bwithout (?:“|")?cause\b|\b(?:if|should|unless|in the event)\b[^.]{0,60}\b(?:resign|terminat|retire|depart|leave|cease|separat)|\bpursuant to which (?:he|she|\w+\. \w+) was (?:selected|appointed)\b/i;
const PAY =
  /\b(?:severance|vest(?:s|ed|ing)?|awards?|bonus\w*|salary|RSUs?|PSUs?|incentive|equity)\b/i;
const LEAVES =
  /\b(?:end(?:ed|ing)? (?:the Executive[’']s|his|her|(?:Mr|Ms|Mrs|Dr)\. [\p{L}’'-]+) employment|resign(?:s|ed|ing)?|retir(?:e|es|ed|ing)|step(?:s|ped|ping)? (?:down|aside)|depart(?:s|ed|ing)?|ceas(?:e|es|ed|ing)(?: to| serving| service| acting| being)?|no longer (?:also )?(?:serve|be|serving|act|perform)\w*|transition(?:s|ed|ing)?(?= (?:from|out of|to|into)\b)|leav(?:e|es|ing)(?= (?:the|his|her|our|as|effective|on|in|at|to)\b)|left (?:the company|his|her)|relinquish\w*|(?:employment|service)\b[^.;]{0,80}\b(?:was terminated|will (?:conclude|end|terminate|cease)))(?!\p{L})/giu;
const NOUNS =
  /\b(?:resignation|retirement|departure|separation|last day (?:of (?:service|employment) )?as)\b/gi;
const JOINS =
  /\b(?:appoint(?:s|ed|ing|ment of)|elect(?:s|ed|ion of)|nam(?:ed|es|ing)|promot(?:es|ed|ing|ion of)|hir(?:ed|es)|(?:will|would|to|has|have) (?:also )?(?:assume[d]?|become|serve(?= (?:as|in))|join(?:ed)?)\b|assumed\b|becomes\b)/gi;
const TAKES =
  /\b(?:succeed(?:s|ed|ing)?|replac(?:es|ed|ing|e)|successor to)\s+(?=(?:Mr|Ms|Mrs|Dr)\.|[A-Z]|our|the)/g;

const DAY = String.raw`${MONTH_NAMES}\s+\d{1,2},?\s+\d{4}`;
const AHEAD = new RegExp(
  String.raw`\b(?:effective|until|as of|through|by|than|beginning|be)\b[^.;]{0,40}?(${DAY})`,
  'i',
);
/* "retire on March 31, 2027", not "who on October 29, 2026 notified the Company". */
const SOON = new RegExp(
  String.raw`^(?:(?!notified|informed|announced|advised|filed)[^.;]){0,110}?\bon (${DAY})(?!,? (?:the|notified|informed|announced|advised)\b)`,
);
const BACK = new RegExp(
  String.raw`\b(?:effective|as of|until|through|after)\b[^.;]{0,40}?(${DAY})`,
  'gi',
);
const ON = new RegExp(String.raw`\bon (${DAY})`, 'i');

/* Whichever date the sentence comes to first. */
function first(x) {
  const [a, b] = [x.match(SOON), x.match(AHEAD)];
  const end = (m) => (m ? m.index + m[0].length : Infinity);
  return isoDate((end(a) <= end(b) ? a : b)?.[1]);
}
function dateFor(s, at, ctx, joins) {
  const ahead = joins ? s.slice(at).split(/\buntil\b/)[0] : s.slice(at).split(/\bto remain\b/)[0];
  const behind = s.slice(0, at);
  const term = (x) => {
    for (const [name, iso] of ctx.dates) if (x.includes(name)) return iso;
    return null;
  };
  const near = ahead.slice(0, 420);
  return (
    first(near) ||
    term(near) ||
    isoDate([...behind.matchAll(BACK)].at(-1)?.[1]) ||
    term(behind) ||
    (/\beffective (?:immediately|as of (?:such|that) date|the same day)\b/i.test(s)
      ? isoDate(s.match(ON)?.[1])
      : null)
  );
}

const STOP =
  /;|,? (?:effective|succeeding|to succeed|replacing|to replace|in each case|where|who|which|at which|while|until|through|upon|following|in connection|pursuant|as (?:a result|disclosed|part|described)|but|for (?:a|the) (?:period|purpose)|reporting to|and report)\b|,? and (?:(?:will|has|was|is|would|agreed|become)\b|(?:Mr|Ms|Mrs|Dr)\.|(?:\p{L}+[.'’-]?\s){1,4}(?:was|will|has|have)\b|\p{Lu}[\p{L}'’-]+ (?:\p{Lu}\.? )?\p{Lu}[\p{L}'’-]+,)/u;
const phrase = (x) => {
  const cut = x.slice(0, 280);
  const end = cut.search(STOP);
  return end < 0 ? cut : cut.slice(0, end);
};
/* The words that say what somebody is appointed to, after the name and what describes them. */
const TO_BE =
  /\b(?:to (?:initially )?(?:serve|act) as|to be|to become|to assume|to the (?:additional |newly created |combined )?(?:position|role|office)s? of|as|to(?= (?:the |our |its )?(?:[A-Z][\p{L}’'-]+ ){0,3}(?:Executive|Senior|Chief|Vice|President|Chair|Interim)))\b/u;
const LEFT_AS =
  /^(?:(?!\b(?:to (?:pursue|join|accept)|for (?:a|an))\b)[^.;]){0,90}?\b(?:as|from (?:(?:his|her|the|all|current|its|our|\w+[’']s) ){1,3}(?:current )?(?:positions?|roles?|offices?|duties)(?: with [^.;,]{0,40}?)? (?:as|of)|serving as|to serve as|being|from the (?:board|office)|responsibilities of|from)\b/i;
const SAME_ROLE =
  /\b(?:in|from) (?:that|this|such|his|her|the) (?:\w+ )?(?:role|position|capacity)s?\b(?! (?:as|of))/i;

/**
 * @param {string} section  officerSection()
 * @returns {{ changes: Array<{ person, role, roleLabel, change, interim, effective, quote }>, state: 'read'|'unclear', posts: string[] }}
 *   `posts`: the posts spoken of. `state` unclear: a change is announced and the rules could not say whose
 */
export function officerChanges(section, { company = '', filedAt = null } = {}) {
  const text = plainNames(
    String(section || '')
      .replace(
        /\bchief (?:financial (?:and|&) operating|operating (?:and|&) financial) officer\b/gi,
        'Chief Financial Officer and Chief Operating Officer',
      )
      .replace(/\b(Mr|Ms|Mrs|Dr)\.\s*\n\s*/g, '$1. '),
  );
  const sentences = sentencesOf(text);
  const joined = sentences.join('\n');
  /* Another company defined in the same item ("ComEd") is not this one. */
  const head = squash(String(company).split(/\s+/)[0]);
  const aliases = [...joined.matchAll(/\((?:[^()"“]{0,30})["“]\s*([^"”]{2,40}?)\s*["”]/g)]
    .filter((m) => head && squash(joined.slice(Math.max(0, m.index - 70), m.index)).includes(head))
    .map((m) => m[1])
    .filter((a) => !/\b(?:date|board|committee|agreement|plan|cfo|ceo)\b/i.test(a));
  const names = [company, ...aliases]
    .map((c) => String(c).toLowerCase().trim())
    .filter((c) => c.length > 2);
  const ctx = {
    own: [
      ...new Set(
        [
          ...names,
          ...names.map((n) => n.replace(/,? (?:inc|corp|corporation|company|co|plc|ltd)\.?$/, '')),
        ].map(squash),
      ),
    ],
    whole: [
      ...new Set(
        String(company)
          .toLowerCase()
          .split(/\s+/)
          .slice(0, 1)
          .map(squash)
          .concat(squash(company), aliases.map(squash))
          .filter((w) => w.length > 1 && w !== 'the' && w !== 'company'),
      ),
    ],
    dates: [
      ...joined.matchAll(
        new RegExp(
          String.raw`(?<!end(?:ing|ed) )(${DAY})[^.;()]{0,60}\([^)"“]{0,20}["“]\s*([^"”]*Date)\s*["”]`,
          'g',
        ),
      ),
    ].map((m) => [m[2], isoDate(m[1])]),
  };
  const out = [];
  const loose = new Set();
  const spoken = new Set();
  /* The posts a person is described with. Kept from sentence to sentence. */
  const holds = new Map();
  const moved = [];
  const old = (iso, days) => iso && filedAt && Date.parse(filedAt) - Date.parse(iso) > days * 864e5;

  const add = (change, who, post, s, at) => {
    if (!who?.sure || !post) return;
    const effective = dateFor(s, at, ctx, change === 'joins');
    /* Told again long after: the filing is about something else, such as an award. */
    if (old(effective, 75)) return;
    const same = out.find(
      (x) => x.role === post.id && x.change === change && surname(x.person) === surname(who.name),
    );
    if (same) {
      if (
        !PAY.test(s) &&
        /\b(?:effective|retir|resign|step|depart|ceas|no longer|transition|assume|appoint|elect|succe|continue to serve)/i.test(
          s,
        )
      )
        same.effective ||= effective;
      same.interim ||= post.interim;
      /* A sentence says more than the heading over it. */
      if (HEADING.test(same.quote)) same.quote = short(s);
      return;
    }
    out.push({
      person: who.name,
      role: post.id,
      roleLabel: post.label,
      change,
      interim: post.interim,
      effective,
      quote: short(s),
    });
  };
  const learn = (person, posts) => {
    if (!person || !posts.length) return;
    const k = surname(person.name);
    holds.set(
      k,
      [...(holds.get(k) || []), ...posts].filter(
        (p, i, a) => a.findIndex((x) => x.id === p.id) === i,
      ),
    );
  };

  let before = null;
  for (const s of sentences) {
    if (LIFE.test(s)) continue;
    const people = peopleIn(s, joined, ctx.own);
    const lead = people[0] || null;
    const posts = postsIn(s, ctx);
    for (const p of posts) spoken.add(p.id);

    /* "Jane Doe, Executive Vice President and Chief Financial Officer, ..." and "our Chief Financial Officer Jane Doe". */
    people.forEach((p, i) => {
      const next = people[i + 1]?.index ?? s.length;
      const tail = s.slice(p.end, Math.min(next, p.end + 240));
      const says = tail.match(
        /^,?\s*(?:Jr\.,?\s*)?(?:\(?(?:age )?\d{2}\)?,\s*)?(?:(?:who|which) (?:is|serves as|currently serves as|has served as) |(?:is|currently|the current|currently serves as|serves as|remains) |,\s*)?((?:the |our |its |current |currently |\p{Lu}[\p{L}&.\s-]{0,40}[’']s? )*(?:newly appointed |current |interim |acting )*(?:Executive|Senior|Chief|Vice|President|Chair|Interim|Principal|CFO|CEO|COO|EVP|SVP|Co-)[^.;]*)/u,
      );
      if (says && /^,|^ (?:is|who|currently|serves|remains)|^\s*\(/.test(tail)) {
        const own = phrase(says[1]).split(
          /,? (?:to (?:serve|be|the|become|assume)|as|was|were|will|has|have|had|informed|notified|announced|plans|intends|elected|resigned|retired|and [A-Z]\p{L}+ [A-Z])\b/u,
        )[0];
        learn(p, postsIn(own, ctx));
      }
      const head = s.slice(Math.max(0, p.index - 90), p.index);
      const right = head.match(/(?:the |our |its |[’']s? )((?:[A-Z][\p{L}-]+,? (?:and )?)+)$/u);
      if (right)
        learn(
          p,
          postsIn(right[1], ctx).filter(() =>
            /(?:Officer|President|CEO|CFO|COO|Chair\w*),? $/.test(right[1]),
          ),
        );
    });

    if (SUPPOSED.test(s)) {
      if (lead) before = lead;
      continue;
    }
    const subject = (at) => {
      const prior = people.filter((p) => p.end <= at);
      const last = prior.at(-1);
      /* Nobody named yet: "he will retire" is the one before, "directors may leave the Board" is nobody. */
      if (!last) return /\b(?:he|she|his|her)\b/i.test(s.slice(0, at)) ? before : null;
      const between = s.slice(last.end, at);
      /* "John Roe told Jane Doe, the Chief Executive Officer, that he will retire": the one who told. */
      return /\b(?:he|she|his|her)\b/i.test(between) &&
        prior.length > 1 &&
        /\b(?:informed|notified|advised|told)\b/i.test(s.slice(prior[0].end, last.index))
        ? prior[0]
        : last;
    };

    /* Who takes a post. */
    const taken = [];
    for (const m of s.matchAll(JOINS)) {
      const at = m.index;
      const end = at + m[0].length;
      const lead20 = s.slice(Math.max(0, at - 24), at);
      if (
        /\b(?:continue|continues|continued|not|intends?|agreed|expected|eligible|selected|order|required|ceased?|ceases) (?:to )?$/i.test(
          lead20,
        ) &&
        !/^(?:appoint|elect)/i.test(m[0])
      )
        continue;
      const acts = /^(?:appoint|elect|nam|promot|hir)/i.test(m[0]);
      const passive =
        acts &&
        /\b(?:was|were|been|be|being|is|are)\s+(?:\w+ly |also |unanimously )?$/i.test(lead20);
      let who;
      let object;
      if (acts && !passive) {
        who = people.find((p) => p.index >= end && p.index - end < 200);
        if (!who) continue;
        const rest = s.slice(who.end);
        const to = rest.match(TO_BE);
        if (!to || to.index > 260) continue;
        object = phrase(rest.slice(to.index + to[0].length));
      } else {
        who = subject(at);
        const rest = s.slice(end);
        const to = /^(?:will|would|to|has|have)\b.*\bjoin/i.test(m[0])
          ? rest.match(/\bas\b/)
          : null;
        if (/\bjoin/i.test(m[0]) && !to) continue;
        object = phrase(rest.slice(to ? to.index + 2 : 0));
      }
      if (!who) continue;
      const found = postsIn(object, ctx);
      const has = holds.get(surname(who.name)) || [];
      const gets = found.filter(
        (p) =>
          !has.some(
            (h) => h.id === p.id && (h.interim || !p.interim) && !(h.interim && !p.interim),
          ) || /\bnewly appointed\b/i.test(s),
      );
      for (const p of gets) {
        /* "appointed interim Chief Executive Officer, and will continue as Chief Financial Officer" */
        add('joins', who, p, s, at);
        taken.push({ who, post: p, at });
      }
      if (
        !found.some((p) => has.some((h) => h.id === p.id)) &&
        ANY_OFFICE.test(object) &&
        !/\b(?:also|additional|addition|interim|continu\w+)\b/i.test(
          `${lead20}${m[0]} ${s.slice(end)}`,
        )
      )
        moved.push({ who, s, at, has });
    }

    /* "Roe succeeds Doe" */
    for (const m of s.matchAll(TAKES)) {
      const end = m.index + m[0].length;
      const gone = people.find((p) => p.index >= end - 1 && p.index - end < 90);
      if (!gone) continue;
      const comes = people.filter((p) => p.end <= m.index).at(-1) || before;
      const rest = s.slice(gone.end);
      const said = rest.match(/^[^.;]{0,60}?\b(?:as|in the role of)\b(.*)$/)?.[1];
      const named = postsIn(phrase(said || ''), ctx);
      const his = /^(?:,|\s+(?:who|\())/.test(rest)
        ? postsIn(rest.slice(0, 200).split(/ and will | will report/)[0], ctx)
        : [];
      const from = taken
        .filter((t) => surname(t.who.name) !== surname(gone.name))
        .map((t) => t.post);
      const held = holds.get(surname(gone.name)) || [];
      const late = out
        .filter((c) => c.change === 'joins' && comes && surname(c.person) === surname(comes.name))
        .map((c) => ({ id: c.role, label: c.roleLabel, interim: false }));
      const other = said && !named.length && ANY_OFFICE.test(phrase(said));
      const which = other
        ? []
        : named.length
          ? named
          : from.length
            ? from
            : his.length
              ? his
              : held.length
                ? held
                : late;
      const wasInterim = (p) =>
        his.some((h) => h.id === p.id && h.interim) || held.some((h) => h.id === p.id && h.interim);
      for (const p of which) {
        add('leaves', gone, { ...p, interim: wasInterim(p) }, s, m.index);
        if (comes && surname(comes.name) !== surname(gone.name) && (named.length || !from.length))
          if (
            !out.some(
              (c) =>
                c.change === 'joins' &&
                c.role === p.id &&
                surname(c.person) === surname(comes.name),
            )
          )
            add('joins', comes, named.length ? p : { ...p, interim: false }, s, m.index);
      }
    }
    /* "will assume the Chief Financial Officer role from Jane Doe" */
    const handed = s.match(/\bassume the ([^.;]{5,90}?) (?:role|position|duties) from /i);
    if (handed) {
      const gone = people.find((p) => p.index >= handed.index + handed[0].length);
      for (const p of postsIn(handed[1], ctx)) {
        add('leaves', gone, p, s, handed.index);
        add('joins', subject(handed.index), p, s, handed.index);
      }
    }

    /* Who gives one up. */
    const goes = (at, end, who, noun) => {
      const rest = s.slice(end);
      const ask = rest.match(LEFT_AS);
      const object = ask ? phrase(rest.slice(ask[0].length)) : '';
      const he = who && (holds.get(surname(who.name)) || []);
      let which;
      if (SAME_ROLE.test(rest.slice(0, 60))) which = posts.filter((p) => p.index < at).slice(-1);
      else if (
        ask &&
        !/^(?:all|his|her|any)\b[^,]{0,20}\b(?:roles|positions)/.test(object) &&
        ANY_OFFICE.test(object.slice(0, 160))
      )
        which = postsIn(object, ctx);
      /* "Mr. Doe's retirement" says it of him; "the retirement provisions" does not. */
      else if (
        noun &&
        !/(?:[’']s?|\b(?:his|her)) (?:\w+ ){0,3}$/.test(s.slice(Math.max(0, at - 60), at)) &&
        !/ of $/.test(s.slice(0, end).slice(-4)) &&
        noun !== 'of'
      )
        which = [];
      else if (
        /\b(?:provisions?|eligible|prior to|before joining|previously (?:served|held|worked))\b/i.test(
          s,
        )
      )
        which = [];
      /* Somebody this filing gives the post to is not leaving it. */
      else
        which = (he || []).filter(
          (h) =>
            !out.some(
              (c) =>
                c.change === 'joins' && c.role === h.id && surname(c.person) === surname(who.name),
            ),
        );
      if (!which.length) return;
      if (!who) {
        if (!noun) for (const p of which) loose.add(p.id);
        return;
      }
      for (const p of which) {
        const known = he?.find((h) => h.id === p.id);
        add(
          'leaves',
          who,
          { ...p, interim: p.interim || Boolean(known?.interim && which !== posts) },
          s,
          at,
        );
      }
    };
    for (const m of s.matchAll(LEAVES)) {
      if (/^(?:employment|service)/i.test(m[0])) {
        /* "Jane Doe's service as Interim Chief Financial Officer will conclude" */
        const who = subject(m.index);
        for (const p of postsIn(m[0], ctx)) add('leaves', who, p, s, m.index);
        if (/terminated/.test(m[0]) && !PAY.test(s))
          goes(m.index, m.index + 10, people.find((p) => p.index > m.index) || who);
        continue;
      }
      if (
        /\b(?:if|until|after|before|or) (?:he |she |\w+\. \w+ )?$/i.test(
          s.slice(Math.max(0, m.index - 22), m.index),
        ) &&
        PAY.test(s)
      )
        continue;
      goes(m.index, m.index + m[0].length, subject(m.index));
    }
    for (const m of s.matchAll(NOUNS)) {
      const end = m.index + m[0].length;
      if (/^last day/i.test(m[0])) {
        const who = subject(m.index);
        for (const p of postsIn(phrase(s.slice(end)).split(/ will /)[0], ctx))
          add('leaves', who, p, s, m.index);
        continue;
      }
      if (
        PAY.test(s) ||
        /\b(?:until|before|after) (?:his|her)(?: \w+)? $/i.test(
          s.slice(Math.max(0, m.index - 24), m.index),
        )
      )
        continue;
      /* "the departure of its Chief Financial Officer", and no name. */
      const unnamed = s.slice(end).match(/^ of (?:its|our|the Company[’']s) ([^.;,]{5,80})/);
      if (unnamed) for (const p of postsIn(unnamed[1], ctx)) loose.add(p.id);
      const of = /^ of /.test(s.slice(end))
        ? people.find((p) => p.index >= end && p.index - end < 90)
        : null;
      goes(of ? of.end : m.index, of ? of.end : end, of || subject(m.index), of ? 'of' : 'noun');
    }
    /* "will continue to serve as Chief Financial Officer through November 3, 2026" */
    const stays = s.match(
      new RegExp(
        String.raw`\bcontinue (?:to serve )?(?:as|in (?:his|her) role as) ([^.]{5,220}?) (?:through|until) (${DAY})`,
        'i',
      ),
    );
    if (stays)
      for (const p of postsIn(stays[1], ctx))
        add('leaves', subject(stays.index), p, s, stays.index);

    if (lead) before = lead;
  }

  /* Somebody described as the officer takes another post while a third person takes theirs. */
  for (const m of moved)
    for (const h of m.has) {
      if (out.some((c) => c.role === h.id && c.change === 'leaves')) continue;
      const next = out.some(
        (c) => c.role === h.id && c.change === 'joins' && surname(c.person) !== surname(m.who.name),
      );
      const top = out.some(
        (c) => c.change === 'joins' && surname(c.person) === surname(m.who.name),
      );
      if (next) add('leaves', m.who, h, m.s, m.at);
      else if (top) loose.add(h.id);
    }
  /* Nobody joins a post in the filing that says they leave it, unless as the interim holder. */
  const clean = out.filter(
    (c) =>
      !(
        c.change === 'joins' &&
        !c.interim &&
        out.some(
          (x) =>
            x.change === 'leaves' &&
            !x.interim &&
            x.role === c.role &&
            surname(x.person) === surname(c.person),
        )
      ),
  );
  /* A heading that announces it, and nobody found. */
  for (const m of joined.matchAll(
    /(?:^|\n)(?:\([a-e]\)\s*)?(?:departure|resignation|retirement|transition|separation) of ([^\n.]{5,80})(?:\n|$)/gi,
  ))
    for (const p of postsIn(m[1], ctx))
      if (!clean.some((c) => c.role === p.id && c.change === 'leaves')) loose.add(p.id);
  for (const c of clean) if (c.change === 'leaves') loose.delete(c.role);
  return {
    changes: clean.slice(0, 16),
    state: loose.size || !text.trim() ? 'unclear' : 'read',
    posts: loose.size ? [...loose] : [...spoken],
  };
}
