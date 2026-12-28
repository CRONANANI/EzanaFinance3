/**
 * The second stage of routing: only for a question the rules could not read (Phase IV-B).
 *
 * It compares the question with a few example questions per objective through the embedder the
 * engine already uses (gte-small, cached, no charge per call), so no generative model is called.
 * It can only return one of the objectives below; it cannot name a source or a tool.
 *
 *   SONAR_SEMANTIC_ROUTING=shadow   (default) recorded on the run, changes nothing
 *                          on       used when the rules found no objective
 *                          off      not run
 *
 * It stays in shadow until its choices on real unread questions have been compared with a
 * person's: the similarity floor below is a starting point, not a calibrated one, and the score
 * is recorded as a similarity, never as a probability.
 */
import { nearestExemplars } from '../insight/semantic.js';
import { OBJECTIVES } from './research-intent.js';

export const FLOOR = 0.86;
export const MARGIN = 0.02;

const X = (id, ...texts) => texts.map((text) => ({ id, text }));
export const OBJECTIVE_EXEMPLARS = [
  ...X('fundamentals', 'How healthy is this business?', 'Is the company making more money?'),
  ...X(
    'valuation',
    'Is the stock priced too high?',
    'What is this company worth?',
    'Would a value investor buy this?',
  ),
  ...X(
    'technical',
    'What does the price chart suggest?',
    'Has the stock lost momentum?',
    'Is the share price finding a floor?',
  ),
  ...X(
    'price_move',
    'What caused the stock to move?',
    'Why is the share price down?',
    'What set off the rally?',
  ),
  ...X('government_dependency', 'How much does the company rely on the government as a customer?'),
  ...X('ownership', 'Which large investors own this stock?', 'Are funds buying or selling it?'),
  ...X('political_regulatory', 'Could new laws hurt this company?', 'Are politicians trading it?'),
  ...X(
    'geopolitical_exposure',
    'What would a trade conflict do to this company?',
    'How much is sold overseas?',
  ),
  ...X(
    'leadership',
    'What happens if the person running the company leaves?',
    'What does life after the founder look like?',
  ),
  ...X(
    'company_risk',
    'What could go wrong for this company?',
    'What are the main threats?',
    'What should keep a shareholder up at night?',
  ),
  ...X('macro', 'Where is the economy heading?', 'What will interest rates do?'),
];

export const semanticMode = (env = process.env) =>
  ['off', 'on'].includes(env.SONAR_SEMANTIC_ROUTING) ? env.SONAR_SEMANTIC_ROUTING : 'shadow';

/** @returns {Promise<{ id, similarity, runnerUp, ms }|null>} an objective id, or null */
export async function nearestObjective(question, { embed, timeoutMs = 500 } = {}) {
  const t0 = Date.now();
  const near = await nearestExemplars(question, OBJECTIVE_EXEMPLARS, { embed, timeoutMs, k: 6 });
  const [best] = near || [];
  if (!best || !OBJECTIVES[best.id] || best.score < FLOOR) return null;
  const other = near.find((x) => x.id !== best.id);
  if (other && best.score - other.score < MARGIN) return null;
  return {
    id: best.id,
    similarity: best.score,
    runnerUp: other ? { id: other.id, similarity: other.score } : null,
    ms: Date.now() - t0,
  };
}
