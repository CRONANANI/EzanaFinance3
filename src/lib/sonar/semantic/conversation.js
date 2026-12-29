/**
 * What a follow-up is about (Phase IV-B, Dec 27 2026).
 *
 * The research engine was given a follow-up's words alone: "Who would replace him?" named no
 * company, so no company source ran. This decides, before planning, which company a question is
 * about and which reading of the last turn it continues.
 *
 *   names a company        that company; the earlier one stays only for a comparison
 *   names the reader's own account   the account, never the earlier company
 *   points back, or is a fragment    the earlier company
 *   anything else          a new subject: nothing is carried
 *
 * Only the subject and the kind of question are carried. What the last answer SAID is never
 * carried here: it is not evidence, and the next run reads its own.
 *
 * Pure and client-safe.
 */
import { personFromText, resolveReferences } from '../adaptive/thread-context.js';
import { mentionedCompanies } from '../company-mentions.js';
import { definitionAsked } from '../finance/terms.js';
import { readResearchIntent } from './research-intent.js';

const POINTS =
  /\b(?:it|its|it's|they|them|their|theirs|he|him|his|she|her|that|this|these|those|the (?:company|stock|shares?|firm|business|name))\b/i;
const OWN =
  /\b(?:my|our|mine)\b(?:\s+[\w'-]+){0,3}?\s+(?:portfolio|holdings?|positions?|account|allocation|investments|stocks|money)\b/i;
/* "Am I diversified?" is about the account; "Am I paying up for Costco?" is about Costco. */
const SELF = /\bam i\b|\bdo i (?:own|hold)\b/i;
/* Capitalised words that name something, in the middle of a sentence: a company this module does
   not know is still a new subject, never the earlier one. */
const KNOWN =
  /^(?:I|I'm|I've|S&P|SPY|QQQ|ETF|CEO|CFO|COO|EPS|PE|P\/E|PEG|DCF|FCF|EBITDA|ROIC|RSI|MACD|AI|US|U\.S\.|UK|EU|UAE|GDP|CPI|Fed|SEC|FTC|DOJ|IPO|YTD|Q[1-4]|FY\d*|Congress|Senate|House|Pentagon|Washington|Nasdaq|Russell|Dow|January|February|March|April|May|June|July|August|September|October|November|December|China|Chinese|Taiwan|Europe|European|Asia|America|American|India|Japan|Russia|Ukraine|Mexico|Canada|Germany|France|Korea|Israel|Iran)$/;
const clean = (x) => x.replace(/^[("“]+|[)"”?.,;:!]+$/g, '').replace(/['’]s$/, '');
const OPENER =
  /^(?:How|What|Why|When|Where|Which|Who|Whose|Is|Are|Was|Were|Do|Does|Did|Can|Could|Would|Should|Will|Has|Have|Had|And|But|Or|So|Also|Then|Now|If|In|On|At|The|A|An|Tell|Show|Compare|Explain|Give|Look|Run|Any|It|Its|That|This|They|Their|Ok|Okay|Yes|No|Please)$/;
/** The capitalised words of a question that could be a name, for one lookup in the alias table. */
export const properWords = (question) =>
  String(question || '')
    .split(/\s+/)
    .map(clean)
    .filter((x, i) => /^[A-Z][\w&.-]*$/.test(x) && !KNOWN.test(x) && !(i === 0 && OPENER.test(x)))
    .join(' ');
export function namesSomethingElse(question, person = null) {
  const own = new Set(String(person || '').split(/\s+/));
  return String(question || '')
    .split(/\s+/)
    .slice(1)
    .map(clean)
    .some((x) => /^[A-Z][\w&.-]*$/.test(x) && !KNOWN.test(x) && !own.has(x));
}
/* Words that start a new subject outright. */
const FRESH =
  /\b(?:econom(?:y|ic)|inflation|the fed|federal reserve|gdp|unemployment|recession)\b/i;

/* "How dependent is NVIDIA on Jensen Huang?" names the person "him" means next. */
export function personNamed(question) {
  const q = String(question || '');
  const m = personFromText(q);
  if (m) return m;
  const x = q.match(
    /\b(?:on|without|by|to|for|of|if|about|replaces?)\s+([A-Z][a-z]+ [A-Z][a-z]+)\b/,
  );
  return x && !mentionedCompanies(x[1]).length ? x[1] : null;
}

/**
 * @param {string} question
 * @param {{ companies?: Array<{ ticker, name }>, previous?: { question, ticker, subject, person }|null,
 *   page?: { ticker, name }|null, portfolioPage?: boolean }} ctx
 * @returns {{ question, company, companies, carry, from: 'question'|'previous'|'page'|null }}
 */
export function inConversation(
  question,
  { companies = [], previous = null, page = null, portfolioPage = false } = {},
) {
  const q = String(question || '').trim();
  const words = q.split(/\s+/).length;
  const own = OWN.test(q) || (!companies.length && SELF.test(q));
  const before = previous?.ticker
    ? { ticker: previous.ticker, name: previous.subject || previous.ticker }
    : null;
  const earlier = previous?.question
    ? readResearchIntent(previous.question, { company: before, companies: before ? [before] : [] })
    : null;
  const carry = earlier?.primary ? { primary: earlier.primary } : null;
  if (own) return { question: q, company: null, companies, carry: null, from: null };
  if (companies.length) {
    /* "What about Broadcom?" asks the last question of another company. "And compared with
       AMD?" keeps the first company and adds one. */
    const joins =
      before &&
      !companies.some((c) => c.ticker === before.ticker) &&
      /^(?:and\s+)?(?:how (?:does (?:it|that)|about)\s+)?(?:compared?|versus|vs|against|relative)\b/i.test(
        q,
      );
    return joins
      ? {
          question: `${before.ticker}: ${q}`,
          company: before,
          companies: [before, ...companies],
          carry,
          from: 'previous',
        }
      : { question: q, company: companies[0], companies, carry, from: 'question' };
  }
  /* "What does free cash flow mean?" after an answer about NVIDIA is about the term. */
  if (definitionAsked(q)) return { question: q, company: null, companies, carry: null, from: null };
  const points = POINTS.test(q);
  const person = previous?.person || personNamed(previous?.question);
  const fragment = words <= 8 && !FRESH.test(q) && !namesSomethingElse(q, person);
  if (before && !portfolioPage && (points || fragment)) {
    const refs = resolveReferences(q, { ...previous, person });
    const full = refs.usedThread ? refs.resolvedQuestion : q;
    const says = [before.ticker, before.name].some((n) =>
      full.toLowerCase().includes(String(n).toLowerCase()),
    );
    return {
      /* The engine finds its subject in the words it is given. */
      question: says ? full : `${before.ticker}: ${full}`,
      company: before,
      companies: [before],
      carry,
      from: 'previous',
    };
  }
  if (page?.ticker && !portfolioPage && (points || fragment))
    return { question: q, company: page, companies: [page], carry: null, from: 'page' };
  return { question: q, company: null, companies, carry: null, from: null };
}
