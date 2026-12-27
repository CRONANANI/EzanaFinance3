/* Runs the interpretation step with a real model on SYNTHETIC portfolios, for a person to read.
   It costs money and needs ANTHROPIC_API_KEY, so nothing runs it automatically.

     node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/sonar-portfolio/live.mjs

   Prints, per case, the calculated words, the words shown after the checks, how many sentences
   were removed and why, and how long the model took. */
import { planPortfolio } from '../../src/lib/sonar/portfolio/plan.js';
import { synthesize } from '../../src/lib/sonar/portfolio/synthesis.js';
import { runSynthetic } from '../../src/lib/sonar/dev/portfolio-run.js';
import { PORTFOLIOS, REFERENCE } from '../../src/lib/sonar/dev/portfolio-fixtures.js';

if (!process.env.ANTHROPIC_API_KEY) {
  console.error('ANTHROPIC_API_KEY is not set, so there is no model to run.');
  process.exit(1);
}
const { synthesizePrivate } = await import('../../src/lib/sonar/llm-providers.js');
const model = process.env.SONAR_PORTFOLIO_MODEL;
const complete = ({ system, user, maxTokens }) =>
  synthesizePrivate({ system, user, maxTokens, ...(model ? { model } : {}), think: 'off' });

const CASES = [
  ['reference', 'My portfolio mirrors the index. What strategies could diversify it?'],
  ['reference', 'I want less volatility in my portfolio without holding too much cash'],
  ['diversified_etf', 'How could I diversify my portfolio?'],
  ['with_bonds', 'Why did my portfolio trail the S&P 500?'],
  ['dividend', 'Can I diversify my portfolio and still keep the income it pays?'],
];
for (const [fixture, question] of CASES) {
  const acc = fixture === 'reference' ? REFERENCE() : PORTFOLIOS[fixture]();
  const { payload, intent } = runSynthetic(question, acc);
  const at = Date.now();
  const out = await synthesize(payload, planPortfolio(question, intent), { complete });
  console.log(`\n=== ${fixture}: ${question}`);
  console.log(`calculated: ${payload.headline}\n  ${payload.summary.join('\n  ')}`);
  console.log(`shown (${out.synthesis.by}, ${Date.now() - at}ms): ${out.headline}`);
  console.log(`  ${out.summary.join('\n  ')}`);
  console.log(`  ${JSON.stringify(out.synthesis)}`);
}
