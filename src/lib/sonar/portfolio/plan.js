/**
 * The research plan of a portfolio question (Dec 27 2026).
 *
 * The deterministic analytics are registered here as tools with a contract: what each answers,
 * what it reads and how it can fail. The plan picks the tools a question needs, says why, and
 * chooses a path:
 *   fast     the calculation is the answer ("What is my largest position?"). No model call.
 *   analyst  several findings have to be weighed against what the reader wants, so the
 *            calculated evidence goes to the synthesis step (synthesis.js).
 * Reviewed lessons from the learning engine are retrieved for the plan like for any other
 * Sonar research (domain `portfolio`), and reach the synthesis step as method, never as facts.
 * Pure.
 */
import { levelOf } from '../capabilities/levels.js';
import { contextFrom, learningEnabled, summarise } from '../learning/apply.js';
import { retrieveLessons } from '../learning/retrieve.js';
import { SNAPSHOT } from '../learning/snapshot.generated.js';
import { SCENARIO, analysesFor } from './scenarios.js';

const T = (id, answers, reads, module, withheld, plan = 'any') => ({
  id,
  answers,
  reads,
  module,
  withheld,
  plan,
});
export const PORTFOLIO_TOOLS = Object.fromEntries(
  [
    T(
      'benchmark',
      'How closely and how far the account moves with an index',
      ['account history', 'daily closes'],
      'analytics.benchmarkStudy',
      'under 20 shared days',
    ),
    T(
      'risk',
      'What each holding adds to risk, and how holdings move together',
      ['daily closes'],
      'analytics.riskStudy',
      'under 61 shared days',
      'advanced',
    ),
    T(
      'candidates',
      'Instruments each strategy would use',
      ['daily closes'],
      'strategies.attachCandidates',
      'no instrument passed the screen',
      'advanced',
    ),
    T(
      'screen',
      'What an addition would have changed',
      ['daily closes', 'trading volume', 'fund holdings'],
      'impact.screenCandidates',
      'under 120 shared days',
      'advanced',
    ),
    T(
      'compare',
      'Strategies side by side on the same days',
      ['daily closes'],
      'answer.compareStrategies',
      'no shared history',
      'advanced',
    ),
    T(
      'fits',
      'Which index explains the account best',
      ['daily closes'],
      'analytics.benchmarkFits',
      'fewer than two indexes',
    ),
    T(
      'attribution',
      'Where the return came from',
      ['trades', 'daily closes'],
      'analytics.attribution',
      'accounts with unseen cash flows',
    ),
    T(
      'lookthrough',
      'What the funds hold inside',
      ['N-PORT filings', 'sector table'],
      'lookthrough.lookThrough',
      'no public filing',
    ),
    T(
      'home',
      'Where the companies are based',
      ['SEC registration data', 'N-PORT filings'],
      'lookthrough.lookThrough',
      'no country on record',
    ),
    T(
      'income',
      'Trailing dividends at today’s share count',
      ['dividend history'],
      'income.incomeStudy',
      'no dividend history',
    ),
    T(
      'liquidity',
      'Days to sell at a share of volume',
      ['trading volume'],
      'liquidity.liquidityStudy',
      'no full-market volume',
    ),
    T(
      'riskfree',
      'Return for the risk taken',
      ['3-month Treasury yield'],
      'regress.riskAdjusted',
      'under 60 days or no rate',
    ),
    T(
      'factors',
      'Tilts beyond the market',
      ['factor fund closes'],
      'regress.factorExposure',
      'under 120 shared days',
      'advanced',
    ),
    T(
      'macro',
      'Co-movement with rates, inflation, the dollar and oil',
      ['FRED series'],
      'regress.macroSensitivity',
      'under 120 shared days',
      'advanced',
    ),
    T(
      'thesis',
      'Fit with the thesis the reader recorded',
      ['saved thesis or fund mandate'],
      'thesis.thesisStudy',
      'no thesis recorded',
    ),
    T(
      'optimize',
      'Optimized mixes of the current holdings, tested out of sample',
      ['daily closes'],
      'optimize.optimizeHoldings',
      'under 172 shared days',
      'advanced',
    ),
    T(
      'contracts',
      'Shared dependence on federal contracts',
      ['USAspending awards', 'reported revenue'],
      'shared.contractExposure',
      'no award on record',
    ),
    T(
      'exposures',
      'Customers, agencies and trade rules that several holdings share',
      ['USAspending awards', 'reported revenue', 'company filings'],
      'exposures.sharedExposures',
      'nothing on record',
    ),
    T(
      'congress',
      'Disclosed congressional trades in the holdings',
      ['congressional disclosures'],
      'shared.congressActivity',
      'nothing disclosed',
    ),
    T(
      'insiders',
      'Open-market trades by insiders of the companies held',
      ['SEC Form 4'],
      'shared.insiderActivity',
      'nothing reported',
    ),
    T(
      'indexsectors',
      'Sector weights of the index, from a fund that tracks it',
      ['N-PORT filings', 'sector table'],
      'lookthrough.sectorsBesideIndex',
      'no filing for a fund that tracks the index',
    ),
  ].map((t) => [t.id, t]),
);

/* Questions whose answer is one calculation. */
const DIRECT = new Set([
  'position_concentration',
  'sector_concentration',
  'sector_index',
  'benchmark_why',
  'asset_class',
  'overview',
  'drawdown',
  'correlation',
  'risk_contribution',
  'benchmark',
  'benchmark_suitability',
  'stress_test',
  'liquidity',
  'income',
  'geography',
  'congress',
  'insiders',
  'thesis',
  'risk_adjusted',
  'factor',
  'macro',
  'contracts',
  'shared_exposure',
  'etf_overlap',
  'attribution',
]);

/**
 * @param {string} question
 * @param {object} intent  portfolioIntent()
 * @param {{ snapshot?, now?, env? }} opts
 */
export function planPortfolio(question, intent, opts = {}) {
  const o = intent.objectives || { goals: [], keep: [], avoid: [] };
  const tools = analysesFor(intent.scenarios).map((id) => ({
    id,
    why: SCENARIO[intent.scenarios.find((s) => SCENARIO[s].needs.includes(id))].label,
  }));
  const goals = o.goals.length + o.keep.length + o.avoid.length;
  const reasons = [];
  if (!DIRECT.has(intent.primary))
    reasons.push(`${SCENARIO[intent.primary].label} weighs several findings`);
  if (goals > 1) reasons.push('several goals or constraints');
  else if (
    goals &&
    intent.primary !== 'income' &&
    intent.primary !== 'geography' &&
    !DIRECT.has(intent.primary)
  )
    reasons.push('a stated goal or constraint');
  if (
    /\bwhy\b|\bshould\b|\bexplain\b|\bwhat does (this|that|it) mean\b/i.test(question) &&
    intent.primary !== 'overview'
  )
    reasons.push('asks for an explanation');
  /* An exact instruction ("reduce X to 15%") is arithmetic. */
  const exact = intent.primary === 'rebalancing' && /\d\s?%/.test(question) && !o.keep.length;
  const path = reasons.length && !exact ? 'analyst' : 'fast';
  let learning = null;
  if (learningEnabled(opts.env)) {
    const hits = retrieveLessons(
      { scenario: null, supporting: [], domains: ['portfolio'], industry: null, text: question },
      { snapshot: opts.snapshot, now: opts.now },
    );
    if (hits.length) {
      const summary = summarise(hits, opts.snapshot || SNAPSHOT);
      learning = { ...summary, context: contextFrom(summary) };
    }
  }
  return {
    path,
    level: levelOf(question),
    reasons: exact ? ['an exact instruction'] : reasons,
    tools,
    scenarios: intent.scenarios,
    learning,
  };
}
