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
export const OFFICER_PARSER = 3;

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
/* A line that ends in somebody's middle initial goes on. */
const INITIAL = /\p{Lu}\p{Ll}+ \p{Lu}\.$/u;
const SHORT = /(?:^|[\s.(])(?:[A-Z]|Inc|Corp|Co|Ltd|Jr|Sr|U\.S|N\.A|L\.P|[ap]\.m)\.$/;
const OPENS =
  /^(?:On|The|He|She|Mr|Ms|Mrs|Dr|In|As|At|For|Also|Effective|Following|Upon|There|This|These|Prior|Since|From|Before|Pursuant)\b/;

/* "appointed Jane Doe, 58, Chief Executive Officer": what follows her age is the post she is given. Its place, or 0. */
const agedPost = (rest) => {
  const m = /^, (?:age )?\d{2}, (?=(?:Interim |Executive |Senior |Chief |President\b|Vice ))/.exec(
    rest,
  );
  return m && !/\b(?:as(?! of)|to (?:serve|be|become|the))\b/.test(rest.slice(0, 200))
    ? m[0].length
    : 0;
};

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
      (!/[.:;!?]["”)]*$/.test(last) ||
        TITLED.test(last) ||
        INITIAL.test(last) ||
        /^[a-z]/.test(line));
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
  /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Board|Company|Corporation|Corporate|Officers?|Directors?|Committee|Chief|Executive|Financial|Operating|Accounting|Senior|Vice|President|Co-President|Chair\w*|Item|Inc|Corp|LLC|Ltd|Agreement|Plan|Act|Common|Stock|Exhibit|Form|Current|Report|Press|Release|Annual|Meeting|Securities|Exchange|Commission|Section|Interim|Acting|Principal|Treasurer|Secretary|Controller|Assistant|Deputy|Global|Group|Holdings|Bank|Business|Human|Resources|General|Counsel|Compensation|Effective|Regulation|There|This|That|The|These|Those|On|In|As|At|For|From|Following|Upon|Under|Pursuant|Prior|Previously|Mr|Ms|Letter|Award|Restricted|Performance|Units?|Employment|Separation|Transition|Termination|Resignation|Retirement|Departure|Appointment|Promotion|Election|Succession|Release|Advisor|Registrant|University|Nominating|Governance|Audit|He|She|His|Her|They|It|After|Also|Additionally|Until|During|While|When|New|York|United|States|CEO|CFO|COO|EVP|SVP|Date|Start|Office|Former|Finance|Division|Unit|Markets?|President's|Management|Managing|Director|Head|Lead|Independent|Original|Because|Since|Each|Our|Its|If|With|To|By|And|Of|An?|Customer|Satisfaction|Energy|Policy|Strategy|Operations|Commercial|Technology|Products|Services|Enterprise|Marketing|Planning|Development|Relations|Information|Biographical|Solutions|Systems|Supply|Chain|Digital|Data|Risk|Legal|Affairs|Investor|Retail|Banking|International|Compensatory|Arrangements?|Certain|Value|Creation|Table|Contents|Retention|Target|Pizza|Hut|Companies|Segment|Portfolio|Platform|Related|Party|Transactions|Family|Relationships|Offer|Biography|Background|Material|Dollar|Tree|North|America|Americas|Southern|California|Edison|Health|Behavioral|Spatial|Biology|Foods?|Airlines|Motors?)$/;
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
  s.replace(/(?<=\p{L}\.?\s)(?:\([A-Z][a-z]+\)|["“][A-Z]{1,3}[a-z]*["”])\s(?=[A-Z])/gu, '');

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
    /* "elected Jane Doe Chief Executive Officer": the title is not part of the name. */
    const words = raw.split(/(?<=\s)/);
    const title = words.findIndex(
      (w, i) => i >= 2 && NOT_NAME.test(w.trim().replace(/[’']s$/, '')),
    );
    if (title > 0) raw = words.slice(0, title).join('').trim();
    const bare = bareOf(raw);
    if (
      !bare ||
      bare.split(/\s+/).length > 6 ||
      /\b(?!III\b)[A-Z]{3,}\b/.test(bare) ||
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
    /* "Mr. Eli Doe" is not David Doe. */
    const known = full
      .filter(
        (f) =>
          surname(f.bare) === surname(c.bare) &&
          (!/\s/.test(c.bare) || /^\S\.?(?:\s|$)/.test(c.bare) || f.bare[0] === c.bare[0]),
      )
      .sort((a, b) => b.bare.length - a.bare.length)[0];
    return {
      name: known && (c.titled || known.bare.length > c.bare.length) ? known.bare : c.bare,
      /* "Mr. Doe", where the filing names two of them, is nobody in particular. */
      sure:
        (Boolean(known) || !c.titled) &&
        (/\s/.test(c.bare) ||
          new Set(full.filter((f) => surname(f.bare) === surname(c.bare)).map((f) => f.bare[0]))
            .size < 2),
      index: c.index,
      end: c.end,
    };
  });
}

/* ── posts ─────────────────────────────────────────────────────────────── */

const MONTH_NAMES =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const POSTS =
  /\b(?:(?:co-)?chief (?:executive|financial|operating)(?: officers?)?|principal (?:executive|financial) officer|ceo|cfo|coo|(?<!vice )(?<!vice-)(?<!co-)president|(?:executive )?chair(?:man|woman|person)?(?! of the \w+(?: \w+)? committee))\b/gi;
/* "Chief Financial Officer of Acme Corp." is somebody else's officer; "of our Retail Division" is not the company's. */
const ELSEWHERE =
  /^(?:,? (?:designate|elect|americas|emea|asia|europe|nuclear|international|north america|global operations|chicken)\b|[^.;,]{0,12}?\b(?:of|at|for|with) (?:the |our |its |[A-Z][\p{L}&.]*[’']s? )?(?:[\w&,-]+ ){0,6}(?:division|segment|business unit|unit|subsidiary|region|business|operations)\b|(?: role| position)? (?:at|of|with) (?:a|an|another|one of)\b|[^.;,]{0,12}?\bof (?:the )?(?:company|corporation|bank|firm)[’']s\b)/iu;
const OF =
  /^[^.;,]{0,12}?\b(?:of|at|for|with) (?!the (?:[Cc]ompany|[Rr]egistrant|[Cc]orporation|[Ff]irm|[Bb]ank|[Bb]oard|[Pp]artnership|[Tt]rust)\b|our\b|us\b|its\b|(?:Company|Registrant)\b|(?:January|February|March|April|May|June|July|August|September|October|November|December|Effective|Transition|Start|Separation|Retirement|Closing|Commencement)\b|the (?:Effective|Transition|Start|Separation|Retirement|Closing)\b)(?:[Tt]he )?([A-Z][\p{L}&.’'-]*)/u;
const squash = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^\p{L}\d&]/gu, '');

/* The company a post is "of": its first word, and what follows unless that only opens the next thing said. */
const ENTITY =
  /^[^.;,]{0,12}?\b(?:of|at|for|with) (?:[Tt]he )?([A-Z][\p{L}&.’'-]*)((?: (?:and |& |of )?(?!(?:Effective|Appointment|Transition|On|In|The|Mr|Ms|Mrs|Dr|As|At|Inc|Corp|Corporation|Company|Companies|Co|Group|Holdings|PLC|Plc|Ltd|Board|International|Worldwide|Global|Upon|Following|Departure|Retirement)\b)[A-Z][\p{L}&’'-]+)*)/u;
const FRONT =
  /^(?:And|Executive|Senior|Vice|President|Chair\w*|Interim|Acting|Officer|New|Former|Director|Principal|Global|Group|Deputy|Company|Corporation|Corporate|Current|The|Our|Its|As|Of|To|New|Next|Board|Chief|Co|Appointment|Departure|Retirement|Resignation|Transition|Prior|Permanent|Successor|Founder|Treasurer|Secretary|Management|Bank|Sole|Lead|Independent|Member|Longtime|Our|His|Her)$/;
/* "Chief Executive Officer, Jane Doe, will retire": a name follows, not a part of the company. */
const startsWithPerson = (after, ctx) => {
  const c = candidates(after.slice(0, 70), ctx.own)[0];
  return (
    Boolean(c) &&
    c.index <= 2 &&
    /^(?:,? (?:will|has|have|is|was|who|to|and|informed|notified|as|age|\d)|,|\.|$)/.test(
      after.slice(c.end),
    ) &&
    ctx.people.has(surname(c.bare))
  );
};
function postsIn(text, ctx) {
  return [...text.matchAll(POSTS)]
    .map((m) => {
      const before = text.slice(0, m.index);
      const after = text.slice(m.index + m[0].length);
      /* "president and chief executive officer of Acme": both posts are Acme's. */
      const past = after.replace(
        /^(?:[,\s&]|(?:and|chief|executive|financial|operating|accounting|officer|president|vice|senior|chair\w*|director|treasurer|principal|as|a)\b)+/i,
        ' ',
      );
      const of = after.match(OF) ? after : past;
      const other = squash(of.match(OF)?.[1]);
      /* "Acme Asset Management, Inc." is a company of Acme's, and has its own chief executive. */
      const named = of.match(ENTITY);
      const branch =
        named &&
        squash(named[1]) === ctx.first &&
        named[2] &&
        !ctx.whole.some(
          (w) =>
            w.length > ctx.first.length &&
            (w.startsWith(squash(named[1] + named[2])) ||
              squash(named[1] + named[2]).startsWith(w)),
        );
      /* "as Harbor Foods CEO" */
      const front = before.match(/(?:^|\s)([A-Z][a-z]+) $/)?.[1];
      const its =
        front &&
        !FRONT.test(front) &&
        !ctx.whole.some((w) => w.startsWith(squash(front)) || w.endsWith(squash(front)));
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
        !theirs &&
        !branch &&
        !its &&
        (!other || ctx.whole.some((w) => w.startsWith(other) || other.startsWith(w)));
      const part =
        ELSEWHERE.test(after) ||
        /\b(?:deputy|assistant|divisional|regional|business unit|segment|former|advis[eo]r to(?: [\w’'&.,]+){1,6}|to the|office of the)\s$/i.test(
          before,
        );
      /* "President, Missile Solutions" and "President of North America" run a part of the company. */
      const partHead =
        /^(?:president|ceo|chief executive)/i.test(m[0]) &&
        /^(?:,| of| [-–]) (?!the (?:company|corporation|board)|and\b|chief|effective|who|will|has|each|to\b|as\b|in\b|on\b)(?:[A-Z]\p{L}+)/u.test(
          after,
        ) &&
        !/^ of/.test(other && mine ? after : '') &&
        !/^,? (?:and |& )?(?:Chief|Chair|Director|CEO|CFO|COO|Principal|President|Treasurer|Executive|Senior|Vice|Interim|Member|Secretary|Founder|Mr|Ms|Mrs|Dr|Jr|Sr|Inc)/.test(
          after,
        ) &&
        !startsWithPerson(after, ctx);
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
  /\bgood reason\b|\bqualifying termination\b|\b(?:would|shall|will) be (?:entitled|eligible)\b|\bwithout (?:“|")?cause\b|\b(?:if|should|unless|in the event)\b[^.]{0,60}\b(?:resign|terminat|retire|depart|leave|cease|separat)|\bif,? during\b|\bpursuant to which (?:he|she|\w+\. \w+) was (?:selected|appointed)\b/i;
const PAY =
  /\b(?:severance|vest(?:s|ed|ing)?|awards?|bonus\w*|salary|RSUs?|PSUs?|incentive|equity)\b/i;
const LEAVES =
  /\b(?:end(?:ed|ing)? (?:the Executive[’']s|his|her|(?:Mr|Ms|Mrs|Dr)\. [\p{L}’'-]+) employment|resign(?:s|ed|ing)?|retir(?:e|es|ed|ing)|step(?:s|ped|ping)? (?:down|aside)|depart(?:s|ed|ing)?|ceas(?:e|es|ed|ing)(?: to| serving| service| acting| being)?|no longer (?:also )?(?:serve|be|serving|act|perform)\w*|transition(?:s|ed|ing)?(?= (?:from|out of|to|into)\b)|leav(?:e|es|ing)(?= (?:the|his|her|our|as|effective|on|in|at|to)\b)|left (?:the company|his|her)|relinquish\w*|(?:employment|service)\b[^.;]{0,80}\b(?:was terminated|will (?:conclude|end|terminate|cease)))(?!\p{L})/giu;
const NOUNS =
  /\b(?:(?:passing|death)(?= of (?:(?:Mr|Ms|Mrs|Dr)\.|[A-Z]))|resignation|retirement|departure|separation|last day (?:of (?:service|employment) )?as)\b/gi;
const JOINS =
  /\b(?:appoint(?:s|ed|ing|ment of)?\b|elect(?:s|ed|ion of)|nam(?:ed|es|ing)|promot(?:es|ed|ing|ion of)|hir(?:ed|es|ing of)|reinstat(?:ed|es|ing)|(?:will|would|to|has|have) (?:also )?(?:assume[d]?|become|serve(?= (?:as|in))|join(?:ed)?)\b|assumed\b(?! by)|becomes\b)/gi;
const TAKES =
  /\b(?:succeed(?:s|ed|ing)?|replac(?:es|ed|ing|e)|successor to)\s+(?=(?:Mr|Ms|Mrs|Dr)\.|[A-Z]|our|the)/g;

const DAY = String.raw`${MONTH_NAMES}\s+\d{1,2},?\s+\d{4}`;
const AHEAD = new RegExp(
  String.raw`\b(?:effective|until|as of|through|by|than|beginning|be)\b[^.;]{0,40}?(${DAY})`,
  'i',
);
/* "retire on March 31, 2027", not "who on October 29, 2026 notified the Company". */
const SOON = new RegExp(
  String.raw`^(?:\w+ |(?:(?!notified|informed|announced|advised|filed)[^.;]){0,110}?\bon )(${DAY})(?!,? (?:the|notified|informed|announced|advised)\b)`,
);
const BACK = new RegExp(
  String.raw`\b(?:effective|as of|until|through|after)\b[^.;]{0,40}?(${DAY})`,
  'gi',
);
const ON = new RegExp(String.raw`\bon (${DAY})`, 'i');

/* Whichever date the sentence comes to first. */
function first(x, terms = []) {
  const found = [x.match(SOON), x.match(AHEAD)]
    .filter(Boolean)
    .map((m) => ({ end: m.index + m[0].length, iso: isoDate(m[1]) }));
  for (const [name, iso] of terms)
    if (x.includes(name)) found.push({ end: x.indexOf(name) + name.length, iso });
  return found.sort((a, b) => a.end - b.end)[0]?.iso;
}
function dateFor(s, at, ctx, joins) {
  const ahead = joins ? s.slice(at).split(/\buntil\b/)[0] : s.slice(at).split(/\bto remain\b/)[0];
  const behind = s.slice(0, at);
  const term = (x) => {
    for (const [name, iso] of ctx.dates) if (x.includes(name)) return iso;
    return null;
  };
  const near = ahead.slice(0, 420);
  /* "was appointed on April 19 as ..., effective November 1": the day it takes effect. */
  const starts =
    joins && new RegExp(String.raw`^\w+ on ${DAY}`).test(near)
      ? isoDate(near.match(new RegExp(String.raw`\beffective (?:as of |on |from )?(${DAY})`))?.[1])
      : null;
  return (
    starts ||
    first(near, ctx.dates) ||
    isoDate([...behind.matchAll(BACK)].at(-1)?.[1]) ||
    term(behind) ||
    (/\beffective (?:immediately|as of (?:such|that) date|the same day)\b/i.test(s)
      ? isoDate(s.match(ON)?.[1])
      : null)
  );
}

const STOP =
  /;|,? (?:effective|succeeding|to succeed|replacing|to replace|in each case|where|who|which|at which|while|until|through|upon|following|in connection|pursuant|as (?:a result|disclosed|part|described)|but|for (?:a|the) (?:period|purpose)|reporting to|and report|report(?:s|ing)? (?:directly )?to|the (?:Board|Company) (?:has |also )?(?:appointed|elected|named|approved|announced|determined))\b|,? and (?:(?:will|has|was|is|would|agreed|become)\b|(?:Mr|Ms|Mrs|Dr)\.|(?:\p{L}+[.'’-]?\s){1,4}(?:was|will|has|have)\b|\p{Lu}[\p{L}'’-]+ (?:\p{Lu}\.? )?\p{Lu}[\p{L}'’-]+,)/u;
const phrase = (x) => {
  const cut = x.slice(0, 280);
  const end = cut.search(STOP);
  return end < 0 ? cut : cut.slice(0, end);
};
/* The words that say what somebody is appointed to, after the name and what describes them. */
const TO_BE =
  /\b(?:to (?:initially )?(?:serve|act) as|to be|to become|to assume|to the (?:additional |newly created |combined )?(?:position|role|office)s? of|as|to(?= (?:the |our |its )?(?:[A-Z][\p{L}’'-]+ ){0,3}(?:Executive|Senior|Chief|Vice|President|Chair|Interim)))\b/u;
const LEFT_AS =
  /^(?:(?!\b(?:to (?:pursue|join|accept)|for (?:a|an))\b)[^.;]){0,90}?\b(?:as|from (?:(?:his|her|the|all|current|its|our|\w+[’']s) ){1,3}(?:current )?(?:positions?|roles?|offices?|duties)(?: with [^.;,]{0,40}?)? (?:as|of)|serving as|to serve as|being|from the (?:board|office)|responsibilities of|in the (?:offices?|positions?|roles?|capacity) of|from)\b/i;
const SAME_ROLE =
  /\b(?:in|from) (?:that|this|such|his|her|the) (?:\w+ )?(?:role|position|capacity)s?\b(?! (?:as|of))/i;

/* Only the company's name stands between its first word and the bracket: "Acme Freight Corporation (". */
const ownName = (x, head) => {
  const words = x.trim().split(/\s+/);
  const at = words.findLastIndex((w) => squash(w) === head || squash(w).startsWith(head));
  return (
    at >= 0 &&
    /* "Northern Harbor Foods" is not Harbor Foods. */
    !/^(?!The$)[A-Z][^.,;]*$/.test(words[at - 1] || '') &&
    words.length - at <= 8 &&
    words
      .slice(at)
      .every((w) => /^[A-Z&(]/.test(w) || /^(?:and|of|the|de|a)$/.test(w) || /^\W+$/.test(w)) &&
    !/\b(?:President|Officer|Director|Chair\w*)\b/.test(words.slice(at).join(' '))
  );
};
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
    .filter(
      (m) =>
        head &&
        squash(joined.slice(Math.max(0, m.index - 70), m.index)).includes(head) &&
        ownName(joined.slice(Math.max(0, m.index - 90), m.index), head),
    )
    .map((m) => m[1])
    .filter((a) => !/\b(?:date|board|committee|agreement|plan|cfo|ceo)\b/i.test(a));
  const names = [company, ...aliases]
    .map((c) => String(c).toLowerCase().trim())
    .filter((c) => c.length > 2);
  const ctx = {
    first: head,
    people: new Set(),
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
  /* "Acme Global Industries, Inc. (the "Company")": the name as this filing gives it. */
  for (const m of joined.matchAll(
    /((?:[A-Z][\p{L}&.’'-]*,? (?:and |of |& )?){1,8})\((?:the |[^()]{0,40}?)["“]\s*(?:Company|Corporation|Registrant)\s*["”]/gu,
  ))
    ctx.whole.push(squash(m[1].replace(/^.*?(?=\b[A-Z][\p{L}&.’'-]*,? )/u, '')));
  for (const c of candidates(joined, ctx.own))
    if (c.titled || /\s/.test(c.bare)) ctx.people.add(surname(c.bare));
  /* Two of one family in the same filing are told apart by their first names. */
  const kin = new Map();
  for (const c of candidates(joined, ctx.own))
    if (/\s/.test(c.bare))
      kin.set(surname(c.bare), (kin.get(surname(c.bare)) || new Set()).add(c.bare[0]));
  const sameAs = (name) =>
    kin.get(surname(name))?.size > 1 ? `${name[0]} ${surname(name)}` : surname(name);
  const out = [];
  const loose = new Set();
  const spoken = new Set();
  /* The posts a person is described with. Kept from sentence to sentence. */
  const holds = new Map();
  const moved = [];
  const old = (iso, days) => iso && filedAt && Date.parse(filedAt) - Date.parse(iso) > days * 864e5;

  const add = (change, who, post, s, at) => {
    if (!who?.sure || !post) return;
    /* From chairman to executive chairman is still in the chair. */
    if (
      change === 'leaves' &&
      post.id === 'chair' &&
      /\b(?:to|as|become|becoming|remain)\b[^.;]{0,40}\b(?:Executive|executive) (?:C|c)hair/.test(
        s.slice(at),
      )
    )
      return;
    const effective = dateFor(s, at, ctx, change === 'joins');
    /* Told again long after: the filing is about something else, such as an award. */
    if (old(effective, 75)) return;
    const same = out.find(
      (x) => x.role === post.id && x.change === change && sameAs(x.person) === sameAs(who.name),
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
    const k = sameAs(person.name);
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
        /^,?\s*(?:Jr\.,?\s*)?(?:\(?(?:age )?\d{2}\)?,\s*)?(?:(?:who|which) (?:is|serves as|currently serves as|is currently serving as|has served as|served as|most recently served as) |(?:is|currently|the current|currently serves as|serves as|remains) |,\s*)?((?:the |our |its |current |currently |\p{Lu}[\p{L}&.\s-]{0,40}[’']s? )*(?:newly appointed |current |interim |acting )*(?:Executive|Senior|Chief|Vice|President|Chair|Interim|Principal|CFO|CEO|COO|EVP|SVP|Co-)[^.;]*)/u,
      );
      const given =
        agedPost(s.slice(p.end)) &&
        /\b(?:appointed|elected|named|hired|promoted) $/.test(s.slice(0, p.index));
      if (says && !given && /^,|^ (?:is|who|currently|serves|remains)|^\s*\(/.test(tail)) {
        const own = phrase(says[1]).split(
          /,? (?:to (?:serve|be|the|become|assume)|as|was|were|will|has|have|had|informed|notified|announced|plans|intends|elected|resigned|retired|and [A-Z]\p{L}+ [A-Z])\b/u,
        )[0];
        /* "Chief Executive Officer, and as a director, of Acme Power": whose post it is may come after the cut. */
        const whole = postsIn(says[1], ctx);
        learn(
          p,
          postsIn(own, ctx).filter((x) => whole.some((w) => w.index === x.index)),
        );
      }
      const head = s.slice(Math.max(0, p.index - 90), p.index);
      const right = head.match(
        /(?:^|, |the |our |its |[’']s? )(?:current )?((?:[A-Z][\p{L}-]+,? (?:and )?)+)$/u,
      );
      if (right)
        learn(
          p,
          postsIn(right[1], ctx).filter(() =>
            /(?:Officer|President|CEO|CFO|COO|Chair\w*),? $/.test(right[1]),
          ),
        );
    });

    /* "A and B, the Chief Executive Officer and Chief Financial Officer, respectively" cannot be told apart. */
    if (/\brespectively\b/.test(s) && people.length > 1)
      people.forEach((p) => holds.delete(sameAs(p.name)));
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
      const acts = /^(?:appoint|elect|nam|promot|hir|reinstat)/i.test(m[0]);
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
        /* "elected Jane Doe Chief Executive Officer of the Company" */
        const aged = agedPost(rest);
        const plain =
          aged ||
          /^(?:, (?:Jr|Sr)\.?,?)? (?:Interim |Executive |Senior |Chief |President\b|Vice )/.test(
            rest,
          );
        if (!plain && (!to || to.index > 260)) continue;
        object = phrase(plain ? rest.slice(aged) : rest.slice(to.index + to[0].length));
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
      /* "In August he assumed the role of Chief Executive Officer while Acme looks for one": a life told, not an event. */
      if (
        /^(?:has |have )?assumed/i.test(m[0]) &&
        !/\b(?:the Company|the Board|the Corporation|effective)\b/i.test(s)
      )
        continue;
      const found = postsIn(object, ctx);
      const has = holds.get(sameAs(who.name)) || [];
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
      /* From chairman and chief executive to executive chair: the second post is given up. */
      const upstairs =
        /\bExecutive Chair/i.test(object) && !found.some((p) => p.id === 'chief_executive')
          ? has.filter((h) => h.id === 'chief_executive')
          : null;
      if (
        upstairs?.length &&
        !/\bcontinu\w+ (?:to serve )?as (?:the )?(?:Company[’']s )?Chief Exec/i.test(s)
      )
        moved.push({ who, s, at, has: upstairs });
      else if (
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
        ? postsIn(
            rest.slice(0, 200).split(/ and will |,? and (?:he|she) | report(?:s|ing)? to /)[0],
            ctx,
          )
        : [];
      const from = taken.filter((t) => sameAs(t.who.name) !== sameAs(gone.name)).map((t) => t.post);
      const held = holds.get(sameAs(gone.name)) || [];
      const late = out
        .filter((c) => c.change === 'joins' && comes && sameAs(c.person) === sameAs(comes.name))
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
        if (comes && sameAs(comes.name) !== sameAs(gone.name) && (named.length || !from.length))
          if (
            !out.some(
              (c) =>
                c.change === 'joins' && c.role === p.id && sameAs(c.person) === sameAs(comes.name),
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
      const he = who && (holds.get(sameAs(who.name)) || []);
      let which;
      const company =
        /^ (?:(?:from|employment with|from (?:his|her) employment with) )?(?:the )?([A-Z][\p{L}&.’'-]*)/u.exec(
          rest,
        )?.[1];
      const quits =
        !noun &&
        company &&
        (/^(?:Company|Corporation|Firm|Bank)$/.test(company) || squash(company) === ctx.first) &&
        !/^\S* ?[’']s\b/.test(rest.slice(rest.indexOf(company) + company.length));
      if (quits) which = he || [];
      else if (SAME_ROLE.test(rest.slice(0, 60)))
        which = posts.filter((p) => p.index < at).slice(-1);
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
                c.change === 'joins' && c.role === h.id && sameAs(c.person) === sameAs(who.name),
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
      /* "following his retirement as Chief Executive Officer, Mr. Doe will ...": the one named next. */
      const ahead =
        !of &&
        /\b(?:following|upon|after|with) (?:his|her)(?: \w+)? $/i.test(
          s.slice(Math.max(0, m.index - 30), m.index),
        )
          ? people.find((p) => p.index >= end && p.index - end < 140)
          : null;
      goes(
        of ? of.end : m.index,
        of ? of.end : end,
        of || ahead || subject(m.index),
        of ? 'of' : 'noun',
      );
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
        (c) => c.role === h.id && c.change === 'joins' && sameAs(c.person) !== sameAs(m.who.name),
      );
      const top = out.some(
        (c) =>
          c.change === 'joins' && c.role !== 'chair' && sameAs(c.person) === sameAs(m.who.name),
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
            sameAs(x.person) === sameAs(c.person),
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
