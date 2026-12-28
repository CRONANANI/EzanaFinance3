/**
 * What a public research link will show, and whether it is fit to be shown. Pure.
 *
 * Two separate questions decide a publication:
 *   where the research came from   data-scope.js isPublishable, asked again by the database
 *   what its words say             here
 * An answer made from public data can still carry something private in its words: usually the
 * question, which the reader wrote. So the words are screened, the reader is shown exactly what will
 * be public, and only that is published.
 *
 * Nothing is sent anywhere for this: no model reads the research. The screening knows the shapes of
 * common private details and the reader's own names, accounts and councils. It cannot recognise every
 * private detail, which is why the reader has to look and confirm.
 */
import crypto from 'crypto';
import { publicSnapshot } from './workspace.js';

/** Raised when the screening changes. The database accepts a link only from this rule on. */
export const PUBLICATION_RULE = 2;
export const PUBLIC_QUESTION_MAX = 300;
/** Parts the reader may leave out. The headline and the sources are what makes it research. */
export const MAY_OMIT = ['summary', 'takeaways'];

/** The page's content, from the stored run alone. Asked once: what is approved is kept as it is. */
export function publicContentOf(run, { publicQuestion = null, omit = [] } = {}) {
  const r = run?.report || {};
  const evidence = Array.isArray(r.evidence) ? r.evidence : [];
  return publicSnapshot({
    question: publicQuestion || run?.question,
    headline: r.headline,
    summary: omit.includes('summary') ? null : r.summary || r.executiveConclusion?.text || null,
    takeaways: omit.includes('takeaways') ? [] : r.takeaways,
    sources: evidence.slice(0, 40).map((e) => ({ name: e?.title, url: e?.url })),
    depth: run?.depth,
    answeredAt: run?.created_at,
  });
}

const luhn = (s) => {
  const d = s.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i += 1) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0;
};

/* Shapes that are private wherever they appear. */
const ANYWHERE = [
  ['email', 'an email address', /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
  [
    'phone',
    'a phone number',
    /(?:\+\d{1,3}[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|\+\d{8,14}\b/,
  ],
  ['card', 'a card number', /\b(?:\d[ -]?){12,18}\d\b/, luhn],
  ['id_number', 'an identity number', /\b\d{3}-\d{2}-\d{4}\b|\b(?:SSN|SIN)\b[^\d]{0,12}\d{3}/i],
  [
    'account',
    'an account number',
    /\b(?:account|acct|routing|iban|swift)\b\.?\s*(?:no\.?|number|#|id)?\s*[:#]?\s*[A-Z]{0,4}[\dxX*•-]{4,}/i,
  ],
  ['iban', 'a bank account number', /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/],
  [
    'secret',
    'something that looks like a password or key',
    /\b(?:sk|pk|rk|ghp|whsec|eyJ)[_-]?[A-Za-z0-9_-]{16,}|\b(?:password|passcode|api key|secret)\s*(?:is|:|=)\s*\S+/i,
  ],
  [
    'address',
    'a street address',
    /\b\d{1,5}\s+(?:[A-Z][\w'-]+\s+){1,3}(?:St(?:reet)?|Ave(?:nue)?|R(?:oa)?d|Blvd|Boulevard|Dr(?:ive)?|Lane|Ln|Court|Ct|Crescent|Cres)\b\.?/,
  ],
];

/* What a person writes about themselves. Asked of the question only: the answer is Sonar's text. */
const OWN =
  /\b(?:my|our|mine)\b(?:\W+\w+){0,4}?\W+(?:portfolio|account|accounts|holdings?|positions?|shares|stocks?|salary|income|savings|net worth|401\W?k|ira|rrsp|tfsa|pension|retirement|mortgage|debt|loan|taxes|clients?|employer|boss|company|firm|fund|council|team|broker|brokerage|adviser|advisor|wife|husband|partner|parents?|children|kids)\b/i;
const FIRST =
  /\b(?:I|we)(?:'m|'ve|'re|\s+am|\s+are|\s+have)?\s+(?:own|hold|bought|sold|invested|holding|owning|long|short|earn|make|owe|work|manage|planning to (?:buy|sell)|going to (?:buy|sell)|about to (?:buy|sell))\b/i;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `known` are the reader's own names, accounts and councils: [{ kind, label, text }]. */
function knownIn(text, known) {
  const out = [];
  for (const k of known || []) {
    const t = String(k?.text || '').trim();
    if (t.length < 4) continue;
    if (new RegExp(`(?<![\\w])${escape(t)}(?![\\w])`, 'i').test(text)) out.push([k.kind, k.label]);
  }
  return out;
}

/** What looks private in one piece of text: [{ kind, label }]. */
export function screenText(text, { known = [], written = false } = {}) {
  const s = String(text || '');
  if (!s) return [];
  const found = ANYWHERE.filter(([, , re, also]) => {
    const m = re.exec(s);
    return m && (!also || also(m[0]));
  }).map(([kind, label]) => [kind, label]);
  if (written && (OWN.test(s) || FIRST.test(s)))
    found.push(['personal', 'something about you, your accounts or your work']);
  found.push(...knownIn(s, known));
  const seen = new Set();
  return found
    .filter(([k]) => !seen.has(k) && seen.add(k))
    .map(([kind, label]) => ({ kind, label }));
}

/** Everything private-looking in the content, by part. */
export function screenContent(content, known) {
  const parts = [
    ['question', content.question, true],
    ['headline', content.headline],
    ['summary', content.summary],
    ['takeaways', (content.takeaways || []).join('\n')],
    ['sources', (content.sources || []).map((s) => `${s.name} ${s.url || ''}`).join('\n')],
  ];
  return parts.flatMap(([part, text, written]) =>
    screenText(text, { known, written }).map((f) => ({ part, ...f })),
  );
}

/**
 * The page as it will be kept: the content with its run, its owner, where the research came from and
 * the screening it passed. The database keeps this text, checks it against its digest and the run, and
 * serves `content` from it and nothing else (docs/security/sql/7). A string, so that both sides hash
 * the same bytes.
 */
export const publicPageOf = (run, content) =>
  JSON.stringify({
    version: 1,
    run: run.id,
    owner: run.user_id,
    provenance: run.report?.dataScope || null,
    rule: PUBLICATION_RULE,
    content,
  });
/** Ties the confirmation to what was shown. */
export const pageDigest = (page) => crypto.createHash('sha256').update(page, 'utf8').digest('hex');

/** The reader's choices, cleaned. -> { ok, publicQuestion, omit } */
export function cleanChoices(input, run) {
  const q = typeof input?.publicQuestion === 'string' ? input.publicQuestion : '';
  // eslint-disable-next-line no-control-regex
  const text = q
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const asAsked = String(run?.question || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text !== asAsked && text.length > PUBLIC_QUESTION_MAX) return { ok: false };
  return {
    ok: true,
    publicQuestion: text && text !== asAsked ? text : null,
    omit: MAY_OMIT.filter((p) => Array.isArray(input?.omit) && input.omit.includes(p)),
  };
}

/**
 * What would be published, and what stands in the way.
 * @returns {{ content, page, digest, findings, publicQuestion, omit, ready: boolean }}
 */
export function preparePublication(run, input, known) {
  const c = cleanChoices(input, run);
  const { publicQuestion, omit } = c.ok ? c : { publicQuestion: null, omit: [] };
  const content = publicContentOf(run, { publicQuestion, omit });
  const page = publicPageOf(run, content);
  const findings = screenContent(content, known);
  if (!c.ok) findings.push({ part: 'question', kind: 'length', label: 'more than 300 characters' });
  return {
    content,
    page,
    digest: pageDigest(page),
    findings,
    publicQuestion,
    omit,
    ready: findings.length === 0 && Boolean(content.question && content.headline),
  };
}
