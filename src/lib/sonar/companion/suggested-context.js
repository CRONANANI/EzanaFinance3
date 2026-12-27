/**
 * From a suggested question to its answer (Dec 27 2026).
 *
 * The question is sent in the exact words the reader clicked. Beside it goes which template it
 * is and which company or country the page had selected. The server never trusts that pair: it
 * checks that the words name the same subject (checkSuggested), and answers neither if they
 * disagree, instead of quietly researching a different company.
 *
 * Pure; the client uses suggestedContext and outcomeOf, the research route checkSuggested.
 */
import { FAMILIES } from './question-registry.js';
import { cleanEntityName } from './question-engine.js';

const TICKER = /^[A-Z]{1,5}(?:[.-][A-Z]{1,2})?$/;
const BY_ID = new Map(
  Object.values(FAMILIES).flatMap((f) =>
    [...f.questions, ...(f.fallback || [])].map((t) => [t.id, t]),
  ),
);
export const templateById = (id) => BY_ID.get(id) || null;

/** What travels with the question: { suggested, entity? }. */
export function suggestedContext(question, entity) {
  const t = templateById(question?.id);
  if (!t) return {};
  const about = t.needs.includes('company') || t.needs.includes('country');
  return {
    suggested: t.id,
    ...(about && entity ? { entity: { id: entity.symbol || entity.id, name: entity.name } } : {}),
  };
}

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The words a question filled into its template, or null when it is not that template's text. */
export function slotsOf(template, question) {
  const names = [];
  const re = new RegExp(
    `^${esc(template.text).replace(/\\\{(\w+)\\\}/g, (_, n) => {
      names.push(n);
      return '(.+?)';
    })}$`,
  );
  const m = re.exec(question);
  return m ? Object.fromEntries(names.map((n, i) => [n, m[i + 1]])) : null;
}

/**
 * @param {string} question             as received
 * @param {object|null} raw             the body's pageContext
 * @param {object} look  the server's own lookups: nameOf(ticker) => name|null, isoOf(country name)
 *   => ISO3 codes
 * @returns {{ query: string, template: object|null } | { conflict: string }}
 *   query is what the engine reads: the same question, with the ticker in front when the words
 *   only name the company
 */
export function checkSuggested(question, raw, { nameOf = () => null, isoOf = () => [] } = {}) {
  const plain = { query: question, template: null };
  const t = templateById(String(raw?.suggested || ''));
  const slots = t ? slotsOf(t, question) : null;
  if (!slots) return plain;
  const id = String(raw.entity?.id || '').toUpperCase();
  if (slots.company) {
    if (!TICKER.test(id)) return { ...plain, template: t };
    const known = cleanEntityName(nameOf(id));
    const said = slots.company.toLowerCase();
    const same = [id, known, cleanEntityName(raw.entity?.name)].filter(Boolean);
    if (known ? ![id, known].some((n) => alike(n, said)) : !same.some((n) => alike(n, said)))
      return {
        conflict: `This question names ${slots.company}, but the page had ${id} selected. Nothing was researched. Ask it again from the page you want.`,
      };
    return { query: said === id.toLowerCase() ? question : `${id}: ${question}`, template: t };
  }
  if (slots.country && raw.entity?.id) {
    const iso = isoOf(slots.country);
    if (iso.length && id.length === 3 && !iso.includes(id))
      return {
        conflict: `This question names ${slots.country}, but the page had another country selected. Nothing was researched. Ask it again from the page you want.`,
      };
  }
  return { ...plain, template: t };
}
/* "NVIDIA" and "NVIDIA Corporation", "Alphabet" and "Alphabet Inc. Class A" */
function alike(name, said) {
  const a = name.toLowerCase();
  return a === said || a.startsWith(`${said} `) || said.startsWith(`${a} `);
}

/**
 * How a suggested question ended, for the usefulness counts: 'answered', 'limited' (an answer
 * with nothing calculated or cited behind it), 'unsupported' (Sonar said it cannot answer) or
 * 'failed'. Read from the answer the reader sees.
 */
export function outcomeOf(view) {
  if (!view || view.status === 'error' || view.gated) return 'failed';
  const p = view.portfolio;
  /* No portfolio to read, or which one to read, says nothing about the question. */
  if (p && p.status !== 'ok') return 'failed';
  if (p) return p.answers === false ? 'unsupported' : 'answered';
  if (!view.summary && !view.findings.length) return 'unsupported';
  return view.citations.length || view.metrics.length || view.visuals.length
    ? 'answered'
    : 'limited';
}
