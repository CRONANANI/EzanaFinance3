/**
 * The contract for questions written by someone else (Phase VIII-B, Dec 29 2026).
 *
 * Every set so far has one author, who also wrote the reading, so none of them shows how Sonar does with a stranger's
 * questions. An independent set has to come from another person, stay unread while the reading is being changed, and be
 * frozen before it runs. This checks what can be checked in code. That the author is another person is a statement
 * somebody signs; code cannot see it.
 *
 *   1. the author writes the file and keeps it out of the repository
 *   2. `node scripts/sonar-external-eval.mjs file.json --freeze` checks it and prints its fingerprint, and only the
 *      fingerprint is committed
 *   3. `... file.json --run <fingerprint>` runs it once, on a commit named in the result
 *   4. once a miss has been read by whoever changes the reading, the set is regression material (sets.js)
 *
 * The aim is 90% of main objectives on such a set. It has not been measured. Pure.
 */
import { createHash } from 'node:crypto';
import { RESEARCH_CAPABILITY } from '../../../capabilities/research-capabilities.js';
import { LIMITS, OBJECTIVES } from '../../../semantic/research-intent.js';
import { SETS, nearDuplicates } from './sets.js';

export const EXTERNAL_VERSION = 'external-routing-v1';
export const TARGET = 0.9;
export const LEAST = 100;
const KINDS = [
  'clear',
  'compound',
  'contextual',
  'ambiguous',
  'unsupported',
  'paraphrase',
  'group',
];
/* What a set needs of each kind to say anything about it. */
const NEEDS = { compound: 10, contextual: 10, ambiguous: 8, unsupported: 10 };

/**
 * @param {{ id, author, authorWroteRouting: boolean, written, cases: object[] }} set
 *   a case: { q, kind, expect: string[], also?, require?, prohibit?, accept?, limit?, entity?, ask?, after?, page? }
 *     expect    objectives that are right as the main one; accept  others a reasonable person could choose
 *     require   methods a right answer needs; prohibit  methods that must not be chosen
 * @returns {{ ok: boolean, errors: string[], left_out: Array, fingerprint: string }}
 */
export function checkExternal(set, known = SETS) {
  const errors = [];
  const list = Array.isArray(set?.cases) ? set.cases : [];
  if (!/^[a-z0-9-]{3,40}$/.test(String(set?.id || ''))) errors.push('id is missing');
  if (!String(set?.author || '').trim()) errors.push('author is missing');
  if (set?.authorWroteRouting !== false)
    errors.push('authorWroteRouting has to be false, stated by the author');
  if (list.length < LEAST) errors.push(`${list.length} questions, and ${LEAST} are the least`);
  const objective = (id) =>
    id === 'general' || id === 'definition' || Object.hasOwn(OBJECTIVES, id);
  list.forEach((k, i) => {
    const at = (m) => errors.push(`question ${i + 1}: ${m}`);
    if (typeof k.q !== 'string' || k.q.trim().length < 4) at('no text');
    if (!KINDS.includes(k.kind)) at(`kind ${k.kind}`);
    if (!Array.isArray(k.expect) || !k.expect.length) at('no expected objective');
    for (const x of [...(k.expect || []), ...(k.also || []), ...(k.accept || [])])
      if (!objective(x)) at(`objective ${x}`);
    for (const x of [...(k.require || []), ...(k.prohibit || [])])
      if (!RESEARCH_CAPABILITY[x]) at(`method ${x}`);
    if ((k.require || []).some((x) => (k.prohibit || []).includes(x)))
      at('requires and prohibits one method');
    if (k.kind === 'unsupported' && !LIMITS[k.limit]) at('names no missing data');
    if (k.kind === 'ambiguous' && k.ask !== true) at('an ambiguous question has ask: true');
    if (k.kind === 'compound' && !k.also?.length) at('a compound question names its other parts');
    if (k.kind === 'contextual' && !k.after && !k.page)
      at('a contextual question has a turn before or a page');
  });
  for (const [kind, least] of Object.entries(NEEDS)) {
    const n = list.filter((k) => k.kind === kind).length;
    if (n < least) errors.push(`${n} ${kind} questions, and ${least} are the least`);
  }
  /* A question that is close to one the reading has seen measures memory. It is named and not counted. */
  const mine = {
    id: set?.id || 'external',
    use: 'locked',
    cases: list.filter((k) => typeof k.q === 'string'),
  };
  const left_out = nearDuplicates(0.75, [...known, mine])
    .filter((d) => d.b === mine.id)
    .map(({ q, like, a }) => ({ q, like, set: a }));
  return { ok: !errors.length, errors, left_out, fingerprint: fingerprint(set) };
}
export const fingerprint = (set) =>
  createHash('sha256')
    .update(JSON.stringify(set?.cases || []))
    .digest('hex');

/** As the routing runner reads a case. */
export const asCase = (k) => ({
  q: k.q,
  cat: k.kind,
  kind: k.kind,
  primary: [...new Set([...k.expect, ...(k.accept || [])])],
  also: k.also || [],
  entity: k.entity ?? null,
  level: k.level || ['descriptive', 'comparative', 'diagnostic', 'scenario', 'predictive'],
  sources: [],
  limit: k.limit || null,
  ask: k.ask === true,
  after: k.after || null,
  page: k.page || null,
});

/** Methods required and prohibited, on a finished reading. */
export function gradeMethods(k, capabilities = []) {
  const has = (x) => capabilities.includes(x);
  return {
    required: k.require?.length ? k.require.every(has) : null,
    prohibited: k.prohibit?.length ? !k.prohibit.some(has) : null,
  };
}
