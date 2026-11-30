/**
 * Sonar benchmark routing trace (Nov 30 2026): runs each benchmark question through the
 * production routing code, deterministically and without network or model calls, and prints
 * what every decision point chooses. Used by docs/SONAR_BENCHMARK_TO_PRODUCTION_VALIDATION_MATRIX.md.
 *
 *   node --no-warnings --import ./scripts/register-sonar-loader.mjs scripts/sonar-benchmark-trace.mjs
 *
 * Decision points traced (all production modules):
 *   canonicalIntent         semantic/canonical-intent.js (landing-query computed hand-off)
 *   classifyResearchMode    research-mode.js (Quick / standard / deep offer)
 *   questionContract        answer-contract.js (families, computed, macro admission)
 *   inferComposition        composer/intents.js (research route auto-attach)
 *   planModelling           finmodel/plan.js (valuation model wait)
 *   wantsTechnical          engine/technical-panel.js (technical panel)
 *   classifyTasks           dashboard/tasks.js (dashboard theme)
 */
import { llmRequests } from './lib/no-llm-guard.mjs';

const { canonicalIntent } = await import('../src/lib/sonar/semantic/canonical-intent.js');
const { classifyResearchMode } = await import('../src/lib/sonar/research-mode.js');
const { questionContract } = await import('../src/lib/sonar/answer-contract.js');
const { inferComposition } = await import('../src/lib/sonar/composer/intents.js');
const { planModelling } = await import('../src/lib/sonar/finmodel/plan.js');
const { wantsTechnical } = await import('../src/lib/sonar/engine/technical-panel.js');
const { classifyTasks } = await import('../src/lib/sonar/dashboard/tasks.js');

export const BENCHMARKS = [
  {
    id: '01',
    family: 'Financial screening',
    query:
      'Which semiconductor companies have operating margins above 25% and increasing institutional ownership breadth?',
  },
  {
    id: '02',
    family: 'Correlation',
    query: 'How closely did the big chip stocks move together in 2026?',
  },
  {
    id: '02b',
    family: 'Correlation (benchmark capture wording)',
    query:
      'How closely did the big semiconductor stocks move together in 2026, and which pairs moved most alike?',
  },
  {
    id: '03',
    family: 'Valuation',
    query:
      'Build a discounted cash flow valuation of Microsoft. Show the free cash flow assumptions, capex intensity, discount rate, terminal value and sensitivity to capex.',
  },
  {
    id: '03b',
    family: 'Valuation (capture)',
    query: 'What is Microsoft worth on a DCF, given its capex surge?',
  },
  {
    id: '04',
    family: 'Technical',
    query: 'Is NVIDIA technically overbought or oversold right now?',
  },
  { id: '04b', family: 'Technical (capture)', query: "What is NVIDIA's chart saying right now?" },
  {
    id: '05',
    family: 'Government contracts',
    query:
      'How dependent is Palantir on US government spending, and what can federal contract data actually tell us about that dependence?',
  },
  {
    id: '05b',
    family: 'Government contracts (capture)',
    query: "How has Palantir's federal contract business changed?",
  },
];

const safe = (fn) => {
  try {
    return fn();
  } catch (e) {
    return { error: String(e?.message || e).slice(0, 120) };
  }
};

const COMPUTED = new Set([
  'multi_stage_screen',
  'company_comparison',
  'government_contract_dependency',
]);

export function trace(q) {
  const canon = safe(() => canonicalIntent(q));
  const mode = safe(() => classifyResearchMode(q, { now: new Date('2026-11-30T12:00:00Z') }));
  const contract = safe(() => questionContract(q));
  const comp = safe(() => inferComposition(q));
  const model = safe(() => planModelling(q));
  const tasks = safe(() => classifyTasks({ question: q }));
  return {
    canonicalFamily: canon?.family ?? null,
    landingHandoff: COMPUTED.has(canon?.family) ? 'standard (computed)' : 'pipeline / classifier',
    researchMode: mode?.mode ?? mode?.kind ?? mode?.error ?? null,
    families: contract?.families ?? [],
    computed: Boolean(contract?.computed),
    macroAdmissible: Boolean(contract?.macroAdmissible),
    composerAttach: (comp?.attachments || []).map((a) => `${a.capability}:${a.status}`),
    modelling: model?.ops?.length
      ? model.ops.map((o) => o.op || o.kind || o).join(',')
      : model?.wanted
        ? 'yes'
        : 'no',
    technicalPanel: Boolean(safe(() => wantsTechnical(q))),
    dashboardTheme: tasks?.theme ?? tasks?.primary ?? null,
    dashboardTasks: tasks?.tasks ?? null,
  };
}

if (process.argv[1]?.endsWith('sonar-benchmark-trace.mjs')) {
  const rows = BENCHMARKS.map((b) => ({ ...b, ...trace(b.query) }));
  console.log(JSON.stringify(rows, null, 1));
  if (llmRequests.length) {
    console.error('a model call was attempted');
    process.exitCode = 1;
  }
}
