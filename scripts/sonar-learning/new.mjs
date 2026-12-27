/**
 * SCLE capture: create a new learning artifact in the `captured` state.
 *
 *   npm run learning:new -- <kebab-id> [correction|regression|benchmark_failure|evaluation_finding]
 *   ... -- <kebab-id> [kind] portfolio     a correction to a portfolio answer: also adds a train
 *       case to the portfolio benchmark. Fill in its expectation from what the answer SHOULD have
 *       done, before running the engine on it, and use a synthetic portfolio, never the reader's.
 *
 * The artifact starts with no lessons. A person writes the generalised lessons (or reviews
 * model-proposed ones, which enter as `extracted` and are untrusted until approved), adds the
 * benchmark cases, and moves it through the lifecycle; `npm run learning:compile` validates
 * it and runs the gate. Nothing in the captured state reaches a research run.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [id, kind = 'correction', engine = null] = process.argv.slice(2);
if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(id || '')) {
  console.error('usage: npm run learning:new -- <kebab-id> [kind]');
  process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);
const file = path.join(process.cwd(), 'sonar-learning/artifacts', `${today}-${id}.json`);
if (existsSync(file)) {
  console.error(`${file} exists`);
  process.exit(1);
}
const sourceType = {
  correction: 'reviewer_correction',
  regression: 'regression',
  benchmark_failure: 'benchmark_failure',
  evaluation_finding: 'evaluation_finding',
}[kind];
if (!sourceType) {
  console.error(`unknown kind ${kind}`);
  process.exit(1);
}
const art = {
  schema: 'scle-artifact-v1',
  id: `${today}-${id}`,
  kind,
  createdAt: today,
  source: { type: sourceType, visibility: 'public', containsPrivateData: false, note: '' },
  trigger: {
    question: 'TODO: the question, with any private detail removed',
    observedFailure: 'TODO: what Sonar did',
    expected: 'TODO: what it should have done',
    specificTerms: [],
  },
  event: {
    state: 'captured',
    history: [{ state: 'captured', at: today, by: process.env.USER || 'developer' }],
  },
  regression: { benchmark: engine === 'portfolio' ? 'portfolio-intelligence' : '' },
  lessons: [],
};
writeFileSync(file, `${JSON.stringify(art, null, 2)}\n`);
console.log(`created ${path.relative(process.cwd(), file)}`);
if (engine === 'portfolio') {
  const bench = path.join(process.cwd(), 'sonar-learning/benchmarks/portfolio-intelligence.json');
  const b = JSON.parse(readFileSync(bench, 'utf8'));
  b.cases.push({
    id: `train-${id}`,
    split: 'train',
    fixture: 'reference',
    question: 'How could I diversify my portfolio?',
    expect: {},
  });
  writeFileSync(bench, `${JSON.stringify(b, null, 2)}\n`);
  console.log(
    `added case train-${id} to ${path.relative(process.cwd(), bench)}: edit its question and expectation`,
  );
}
