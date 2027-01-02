/**
 * Sonar research engine v3: the executor (Sections 2, 4, 6, 7).
 *
 *   QUERY -> understanding -> resolution -> research spec -> plan
 *         -> evidence tasks (parallel, bounded) -> scoring and packing
 *         -> analysis (metrics, charts) -> relationships
 *         -> structured synthesis -> claim validation -> report
 *
 * Every stage emits a real event through `emit(type, data)`, which the
 * streaming route forwards as Server-Sent Events: the client never shows a
 * progress state that did not happen. Phase 1 (understanding, resolution,
 * spec, plan) is emitted as soon as it exists, typically well under 1.5 s.
 *
 * Every task and the synthesis are bounded by the run deadline; a failed or
 * slow task costs that task. If synthesis fails, or validation removes every
 * claim, the deterministic report quotes the records directly. A partial,
 * true answer beats a complete-looking unsupported one.
 *
 * SERVER ONLY. Domain logic lives in the modules it calls; this file only
 * orchestrates.
 */
import { valuationMetrics } from '@/lib/sonar/valuation/metrics';
import {
  ROLE_BUDGETS,
  ROLE_THINKING,
  writerRole,
  classifyOutcome,
  outcomeSummary,
} from './output-contracts.js';
import { understandQuery } from '@/lib/sonar/understand';
import { synthesizeWithFallback, HAIKU_MODEL, withUsageLabel } from '@/lib/sonar/llm-providers';
import { withModelPurpose } from '@/lib/sonar/model-ledger';
import { routingForRun, isCrossDomain, deepDirectorFor } from '@/lib/sonar/model-routing';
import { enforceGrounding } from '@/lib/sonar/groundingGuard';
import { getAdminClient } from '@/lib/supabase';
import { scoreDomains, buildResearchSpec } from './research-spec';
import { resolveResearch } from './resolution';
import { universeFromComposition } from '@/lib/sonar/composer/stages';
import {
  planResearch,
  memoContextCountries,
  macroSeriesParams,
  paramsFor,
  withPlanParts,
  SOURCE_DATASET,
  onPlan,
  DEPTHS,
} from './planner';
import { resolveReport } from '@/lib/sonar/references';
import { routeMacro } from '@/lib/sonar/macro/route';
import { classifyCore } from '@/lib/sonar/research-mode-core';
import { ANALYSTS } from '@/lib/sonar/analysts/registry';
import {
  planTeam,
  markFreshness,
  capabilityOf,
  runSpecialists,
  directorSystemAddendum,
  directorBlock,
  methodologyBlock,
  redTeamSystem,
  parseRedTeam,
  resolutionSystem,
  applyResolutions,
  evidenceLines,
  teamView,
  teamMetrics,
} from '@/lib/sonar/analysts/orchestrator';
import * as quant from '@/lib/sonar/analysts/quant';
import {
  auditReport,
  applyAuditFixes,
  discloseMixedPeriods,
  finalizeAudit,
  auditSystem,
  parseModelAudit,
  mergeModelAudit,
} from '@/lib/sonar/analysts/audit';
import { loadOrgMethodology } from '@/lib/org-sonar/research-methodology';
import { MACRO_LENS, frameworkPrompt } from '@/lib/sonar/macro/playbook';
import { RUNNERS, MEMO_MACRO_FAMILIES, MEMO_MACRO_LABEL } from './sources';
import { toEvidence, scoreEvidence, packEvidence, withMarkers } from './evidence';
import { analyze } from './analysis';
import { SOURCES, DEFAULT_CONFIG, weightOf, DOMAINS } from './domains';
import { discoverRelationships, paths } from './relationships';
import {
  SYNTHESIS_SYSTEM,
  SYNTHESIS_PROMPT_VERSION,
  synthesisInput,
  parseResearchJson,
  validateResearch,
  validateClaim,
  ensureRankingAnswer,
  deterministicResearch,
  WRITER_FAILURE,
  renderBrief,
} from './findings';
import {
  MEMO_PROMPT_VERSION,
  POSITIONING_PROMPT_VERSION,
  FUND_FIT_PROMPT_VERSION,
  memoSystem,
  memoInput,
  validateMemo,
  deterministicMemo,
  renderMemoBrief,
} from './investment-memo';
import { loadActiveConfig } from './config-store';
import { currentSnapshot, refreshReleases } from '@/lib/sonar/learning/releases';
import { learningForSpec, boostDomains, learningBoostsEnabled } from '@/lib/sonar/learning/apply';
import { INDUSTRIES as SUPPLY_INDUSTRIES } from '@/lib/sonar/adaptive/industry-supply';
import { challengeAddendum, validateChallenge, CHALLENGE_PROMPT_SUFFIX } from './challenge';
import { recallEvidence } from './memory';
import { setCacheClient } from './cache';
import { analyticalIntent, intentBlock } from '@/lib/sonar/insight/intent';
import { readResearchIntent } from '@/lib/sonar/semantic/research-intent';
import { resolveIntent } from '@/lib/sonar/semantic/resolve-intent';
import { unsupportedReport } from '@/lib/sonar/semantic/unsupported';
import {
  eventScreenAsk,
  screenGap,
  screenItems,
  screenReport,
} from '@/lib/sonar/corporate/event-screen';
import { readEventScreen } from '@/lib/sonar/corporate/event-screen-read';
import { guardReferrals, NOT_ANSWERED } from '@/lib/sonar/answer-guard';
import { clarifyReport } from '@/lib/sonar/semantic/uncertainty';
import { assumptionNote, interpretationOf } from '@/lib/sonar/semantic/interpretation';
import { evidenceNotes, evidenceStates, pastDayAsked } from '@/lib/sonar/reasoning/evidence-state';
import {
  REASONING_SOURCE,
  assess,
  reasoningItems,
  reasoningLines,
  settle,
} from '@/lib/sonar/reasoning/assess';
import { RESEARCH_CAPABILITY } from '@/lib/sonar/capabilities/research-capabilities';
import { forwardAsk } from '@/lib/sonar/scenario/ask';
import {
  FORWARD_SOURCE,
  forwardItems,
  forwardLines,
  forwardOutcome,
  runForward,
} from '@/lib/sonar/scenario/run';
import { buildSensitivityPanel } from './sensitivity-panel';
import { buildFilingPanels } from './filing-panels';
import { buildComparePanels, companiesIn } from './compare-panels';
import {
  FILED,
  withLinks,
  withShocks,
  withUniverse,
  withValuation,
} from '@/lib/sonar/scenario/ask';
import { COMMODITY } from '@/lib/sonar/commodity/universe';
import { groupBeside, shockAsk } from '@/lib/sonar/commodity/ask';
import { readShocks } from '@/lib/sonar/commodity/read';
import { getCommoditySeries } from '@/lib/sonar/commodity-series';
import { besideMarket, groupIn, universeAsk } from '@/lib/sonar/universe/ask';
import { researchRecord } from '@/lib/sonar/learning/outcome-record';
import { groupPanels } from './universe-panels';
import { crossAsks } from '@/lib/sonar/cross/themes';
import { attentionBesideSales } from '@/lib/sonar/cross/attention';
import { crossPanels, readCrossPanels } from './cross-panels';
import { readFacts } from '@/lib/sonar/readiness/server';
import {
  datasetsOf,
  readinessFor,
  readinessLines,
  readinessOutcome,
} from '@/lib/sonar/readiness/state';
import { getMacroCached } from '@/lib/sonar/portfolio/macro-cache';
import { nextSources, roundBudget } from '@/lib/sonar/reasoning/gaps';
import { guardReport } from '@/lib/sonar/finance/figure-contract';
import { CORPORATE_RUNNERS, cikOf, companyEvents } from './sources-corporate';
import { PRICE_SOURCE, catalystItems, noMoveItem, technicalItems } from './panel-evidence';
import { checkPlan } from './plan-check';
import { methodBlock, methodBlockEnabled } from './methodologies';
import { definitionAsked, definitionReport } from '@/lib/sonar/finance/terms';
import { semanticFamilyScores } from '@/lib/sonar/insight/semantic';
import { gateEvidence } from '@/lib/sonar/insight/relevance';
import { objectiveOf, typedGate } from './typed-relevance.js';
import { canonicalIntent } from '@/lib/sonar/semantic/canonical-intent';
import { applyInsightStep } from '@/lib/sonar/insight/pipeline';
import { readValuation, storedClose } from '@/lib/sonar/valuation/fetch';
import { asksProductPrice } from '@/lib/sonar/entities/issuer';
import { buildTechnicalPanel, wantsTechnical } from '@/lib/sonar/engine/technical-panel';
import { buildCorrelationPanel, wantsCorrelation } from '@/lib/sonar/engine/correlation-panel';
import { buildCatalystPanel, wantsCatalysts } from '@/lib/sonar/engine/catalyst-panel';
import { fetchEarningsHistory } from '@/lib/earnings/fmp-client';
import { planModelling } from '@/lib/sonar/finmodel/plan';
import { getDailyOhlcv } from '@/lib/prices/daily-bars';
import { isEquityAnswer } from '@/lib/sonar/answer-sections';
import {
  COMPOSER_SOURCE,
  compositionEvidence,
  fulfillmentContract,
  fulfillmentBlock,
  deterministicAnswer,
  answerCovers,
} from '@/lib/sonar/composer/fulfillment';
import { auditConfidence } from './confidence.js';
import {
  evidenceContract,
  evidenceContractBlock,
  contractSummary,
} from '@/lib/sonar/composer/evidence-contract';

/**
 * Sonar 5.0: the report computed from a composition's results alone (no model), in the
 * deterministic report's shape. Citations point at the composition's evidence items.
 */
function composedDeterministic({ spec, marked, composition, fulfillment, writerFailure = null }) {
  const byTitle = (re) => marked.find((e) => e.source === COMPOSER_SOURCE && re.test(e.title));
  const ev = {
    set: marked.find((e) => e.source === COMPOSER_SOURCE && e.data?.stats) || null,
    coverage: byTitle(/coverage$/i) || null,
    byTitle,
    company: (ticker) =>
      marked.find((e) => e.source === COMPOSER_SOURCE && e.data?.ticker === ticker) || null,
  };
  const base = deterministicAnswer(composition, fulfillment, ev);
  return {
    executiveConclusion: base.executiveConclusion,
    keyFindings: base.keyFindings,
    analysis: [],
    limitations: [
      `${WRITER_FAILURE[writerFailure] || 'The written analysis did not complete, so this report shows the calculated results directly.'} Run the research again for the written assessment.`,
    ],
    followOnResearch: [],
    confidence: fulfillment?.state === 'complete' ? 'medium' : 'low',
    validation: {
      log: [],
      stats: {
        claims: 0,
        kept: 0,
        removed: 0,
        downgraded: 0,
        claimSupportRate: 1,
        citationCoverage: 1,
      },
    },
    deterministic: true,
    composedFallback: true,
    question: spec.question,
  };
}

/* v3.1 (Nov 2026): analytical intent, evidence relevance, insight selection and the
   visualization plan (lib/sonar/insight). */

/* Nov 29 2026: does the question itself ask for the valuation model? (the 6.6 plan's ops) */
const MODEL_ASK_OPS = new Set([
  'build_dcf',
  'recalculate_dcf',
  'sensitivity',
  'scenarios',
  'compare_scenarios',
  'drivers',
]);
function modelAskedBy(question) {
  try {
    return (planModelling(String(question || '')).ops || []).some((o) => MODEL_ASK_OPS.has(o));
  } catch {
    return false;
  }
}

export const ENGINE_VERSION = 'engine-v3.1';

/* The cached query embedder, loaded only when a standard or deep run asks for it. */
const embedQuery = (text) =>
  import('@/lib/rag/embed-cached').then((m) => m.embedViaSupabaseCached(text)).catch(() => null);

/* Output the research writer's Desk Summary fields add (headline, summary, takeaways,
   related), so a full report never truncates its JSON. */
/* Second readings of a finished draft, counted apart from writing it (model-ledger.js). */
const REVIEW_LEGS = new Set(['red-team', 'director-final', 'audit-review']);
const DESK_JSON_TOKENS = 500;

/* Research depth: model, output tokens, run budget, synthesis reserve. */
export const DEPTH_PROFILES = {
  quick: {
    model: process.env.SONAR_FAST_MODEL || HAIKU_MODEL,
    tokens: 1000,
    budgetMs: 9_000,
    synthMs: 4_500,
    maxItems: 10,
    maxChars: 5000,
  },
  standard: {
    model: process.env.SONAR_FAST_MODEL || HAIKU_MODEL,
    /* Nov 28 2026: 2,400 (was 1,600). Production logs showed every failed standard run
       stopping at exactly 2,100 output tokens (1,600 + the desk fields): the JSON was cut,
       could not be parsed, and the reader got the deterministic report labelled "did not
       complete in time". With the length budget in the prompt the reply fits; a reply that
       still runs long is repaired (repairTruncatedJson) instead of discarded. */
    tokens: 2400,
    /* 55 s (was 40) and 32 s reserved for the writer (was 9): Haiku writes about 100
       tokens a second, so a full reply needs 25 to 30 s, and specialists may only use
       the time before that reserve. */
    budgetMs: 55_000,
    synthMs: 32_000,
    maxHopMs: 34_000,
    maxItems: 16,
    maxChars: 9000,
  },
  /* Deep research (Nov 2026): the evidence tasks get about 20 seconds, the
     written assessment up to about three minutes. The route's function cap
     is 300 seconds. */
  deep: {
    model: process.env.SONAR_DEEP_MODEL || process.env.SONAR_LANDING_MODEL || 'claude-sonnet-4-5',
    tokens: 2600,
    memoTokens: Number(process.env.SONAR_DEEP_TOKENS) || 6000,
    budgetMs: 280_000,
    synthMs: 200_000,
    maxItems: 36,
    maxChars: 30000,
  },
};

function todayLine(now) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Toronto',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(now);
}

/**
 * Run one research assignment.
 * @param {string} query
 * @param {{ admin?: object, runId: string, depth?: 'quick'|'standard'|'deep', deadlineAt?: number,
 *   entitledDatasets?: string[]|null, emit?: Function, signal?: AbortSignal, scope?: { userId?: string|null, orgId?: string|null },
 *   noCorrect?: boolean, force?: object|null, now?: Date }} opts
 */
/* Nov 6: how Sonar reasons about economies and markets, in every report and memo prompt.
   A company question keeps its structure; the lens shapes how macro context is read. A
   country, currency, macro, commodity or geopolitics question also reads its frameworks
   (max 3), and a currency question adds the structural, historical and scenario sections. */
export const CURRENCY_REPORT_ADDENDUM = `
This question concerns a country's currency or external position. In addition to the format above:
- Structural vulnerabilities: external debt, the credit gap, debt service and dollarisation, only where the evidence holds them.
- Historical stress episodes: the episodes the evidence finds in Ezana's own series, with what inflation and the policy rate did then.
- Policy scenarios over 6 to 12 months: conditional ("if X, then Y"), no probabilities, no forecasts of dates or levels.
- Separate sustained depreciation from an acute crisis; call a crisis only with evidence of disorderly moves, capital flight, reserves running low against obligations, or lost market access.
- Label the ex-post real rate as ex-post. Projections stay labelled as projections. Nothing is asserted without evidence.`;

export function macroAddendum(spec, resolution = null) {
  const params = spec?.memoKind ? null : macroSeriesParams(spec, resolution);
  const frameworks = params?.frameworks || [];
  if (!frameworks.length) return `\n\n${MACRO_LENS}`;
  return `\n\n${frameworkPrompt(frameworks)}${frameworks.includes('currency') ? CURRENCY_REPORT_ADDENDUM : ''}`;
}

export async function runResearch(query, opts = {}) {
  const {
    admin = getAdminClient(),
    runId,
    depth = 'standard',
    entitledDatasets = null,
    emit = () => {},
    signal = null,
    scope = {},
    noCorrect = false,
    /* Nov 28 2026: the model for each role (lib/sonar/model-routing). Benchmarks pass
       one; otherwise the feature-flagged routing for this user applies, and its default
       profile ("current") is exactly the earlier behaviour. */
    modelRouting = null,
    /* Benchmark only (model-bench): multiplies every model output cap and lets
       specialists use a longer hop. 1 (the default) is production behaviour. */
    outputScale = 1,
    force = null,
    now = new Date(),
    /* Sonar for organizations (Nov 2026), set by the research route only:
       the fund context of a fund fit run, and the conclusion a challenge
       run tests ({ claim, reportId }). */
    fund = null,
    challenge = null,
    /* Offline evaluation only (scripts/sonar-analyst-quality.mjs): frozen sources, resolution
       and memory replace live retrieval. Null in production. */
    evidenceOverride = null,
    /* Nov 13 (research workspace), set by the research route only. allowedSources: the
       source keys Research Controls narrowed the run to (a subset of what the plan allows;
       null for no narrowing). directive: the controls' fixed reader settings. preamble: a
       follow-up's earlier answer and an attached file, as background material for the writer,
       never as instructions. runMeta: what the run was asked with, for the answer's meta line. */
    allowedSources = null,
    directive = '',
    preamble = '',
    runMeta = null,
    /* Sonar 6.6 QA (Nov 29): a follow-up that only changes model assumptions ("change WACC
       to 10%"), set by the research route: the parent run's ticker and its frozen model
       snapshot, so the model reruns from the facts the reader was looking at. */
    modellingFollowUp = null,
    /* Sonar 5.0 (Nov 24 2026): a Research Composer composition the research route ran
       first (lib/sonar/composer/execute runResearchComposition). Its results become
       evidence, its fulfillment contract the writer's required outputs, and the answer is
       checked against it (lib/sonar/composer/fulfillment). Null for an ordinary run. */
    composition = null,
    /* Phase IV-B (Dec 27 2026): what a follow-up is about, from semantic/conversation.js. Its
       companies and the kind of question before; never the text of an earlier answer. */
    conversation = null,
    /* Sonar 6.4 hardening: the typed evidence contract for the writer. On in production;
       the model benchmark turns it on per cell. */
    evidenceContract: useContract = true,
  } = opts;
  const allowed = Array.isArray(allowedSources) ? new Set(allowedSources) : null;
  const runnerFor = (src) => evidenceOverride?.runners?.[src] ?? RUNNERS[src];
  setCacheClient(() => admin);
  const D0 = DEPTH_PROFILES[depth] || DEPTH_PROFILES.standard;
  const models = modelRouting || routingForRun({ userId: scope?.userId || null, env: process.env });
  /* The synthesis model for this depth; deep re-checks for cross-domain once the team is
     routed (see directorModel below). */
  const D = {
    ...D0,
    model:
      depth === 'deep' ? models.deep_director : depth === 'quick' ? models.quick : models.standard,
  };
  const startedAt = Date.now();
  const deadline = Number(opts.deadlineAt) || startedAt + D.budgetMs;
  const left = () => deadline - Date.now();
  const aborted = () => Boolean(signal?.aborted);
  const trace = [];
  /* Nov 28 2026: every model role call's outcome (ok, truncated, invalid_output, timeout,
     skipped_deadline, provider_error), requested and served model, and any fallback. */
  const roleOutcomes = [];
  const noteRole = (
    role,
    { requested, out = null, error = null, parsedOk = null, repaired = false, startedAt },
  ) =>
    roleOutcomes.push({
      role,
      requested: requested || null,
      served: out?.usage?.model || null,
      outcome: classifyOutcome({ out, error, parsedOk, repaired }),
      outputTokens: out?.usage?.outputTokens ?? null,
      ms: startedAt ? Date.now() - startedAt : null,
      fellBackFrom: out?.fellBackFrom || null,
    });
  const leg = async (name, fn, note) => {
    const t0 = Date.now();
    try {
      const v = await withUsageLabel(name, () =>
        REVIEW_LEGS.has(name) ? withModelPurpose('review', fn) : fn(),
      );
      trace.push({ leg: name, ok: true, ms: Date.now() - t0, note: note ? note(v) : undefined });
      return v;
    } catch (e) {
      trace.push({ leg: name, ok: false, ms: Date.now() - t0, note: e?.name || 'threw' });
      throw e;
    }
  };
  const bounded = (p, ms) =>
    Promise.race([
      p,
      new Promise((_, rej) =>
        setTimeout(
          () => rej(Object.assign(new Error('timeout'), { name: 'TimeoutError' })),
          Math.max(0, ms),
        ),
      ),
    ]);

  /* ── Phase 1: understand, resolve, specify, plan ─────────────────── */
  emit('stage', { stage: 'understanding' });
  const understood = await leg(
    'understand',
    () => understandQuery(query, { noCorrect, force }),
    (v) => v.intent,
  );
  const prelim = scoreDomains(query, understood);
  const resolved = evidenceOverride?.resolution
    ? evidenceOverride.resolution
    : await leg(
        'resolve',
        () =>
          bounded(resolveResearch(understood, { query, admin, ms: 1100, domains: prelim }), 1600),
        (v) => v.subject?.kind || 'none',
      ).catch(() => ({
        subject: null,
        countries: [],
        universe: null,
        notes: ['resolution_failed'],
      }));
  /* Nov 28 2026: a composed screen's verified survivors become the planner's universe when
     the question names no company, so contracts, 13F and per-company congressional sources
     run on the companies the screen verified (stages.js) instead of being unmet. */
  const composedUniverse =
    !resolved.universe && !resolved.company ? universeFromComposition(composition) : null;
  const resolution = composedUniverse
    ? {
        ...resolved,
        universe: composedUniverse,
        notes: [...(resolved.notes || []), 'universe:from-screen'],
      }
    : resolved;
  const spec = buildResearchSpec(understood, { query, resolution, depth, now, fund });
  if (challenge?.claim) spec.challenge = { claim: String(challenge.claim).slice(0, 900) };
  /* Nov 2026: what the question is trying to establish (lib/sonar/insight/intent.js). The
     lexical intent is immediate; standard and deep runs refine it with semantic family
     matching, computed in parallel with retrieval so it adds no wait. */
  let intent = analyticalIntent(query, { spec, understood });
  const semanticP =
    depth !== 'quick' && !evidenceOverride
      ? semanticFamilyScores(spec.rawQuery || query, { embed: embedQuery, timeoutMs: 700 }).catch(
          () => null,
        )
      : Promise.resolve(null);
  /* Nov 2026: an answer about one listed company has a Valuation section. On a deep run its
     model (historical multiples, peers, DCF, scenarios, sensitivity) is built alongside
     retrieval from cached market data; quick and standard runs list the section, locked. */
  const equityTicker = isEquityAnswer({ ticker: resolution?.company?.ticker || null })
    ? resolution.company.ticker
    : modellingFollowUp?.ticker && isEquityAnswer({ ticker: modellingFollowUp.ticker })
      ? modellingFollowUp.ticker
      : null;
  /* Nov 28 2026: a frozen-evidence replay carries the valuation model captured with its
     evidence (before this a replayed deep run never had one, so a DCF question could not be
     answered in an evaluation). */
  const readWorth = (x = {}) =>
    readValuation(equityTicker, {
      ms: 6000,
      now,
      /* Sonar 6.6: the question chooses the modelling operations and carries follow-up
         assumption changes ("recalculate with a 10% WACC"). Deterministic, no model call. */
      question: spec.rawQuery || query,
      previousModel: modellingFollowUp?.previousModel || null,
      /* Nov 28 2026: the stored close when there is no live quote (never estimated). */
      priceLookup: (t) => storedClose(admin, t, now),
      ...x,
    }).catch(() => null);
  const deepWorthP =
    !evidenceOverride && equityTicker && depth === 'deep' ? readWorth() : Promise.resolve(null);
  const valuationP = evidenceOverride
    ? Promise.resolve(depth === 'deep' && equityTicker ? evidenceOverride.valuation || null : null)
    : deepWorthP.then((r) => r?.model || null);
  /* Nov 29 2026 (6.7 production hardening): a technical-analysis question about one listed
     company loads its daily bars beside retrieval and builds the same ohlcv_technical
     section the adaptive route does (technical-panel.js): one bounded provider request, the
     existing indicator code, no model call. Standard and deep runs only; never a replay. */
  /* Phase IV-B: what the question means (semantic/research-intent.js), with the company this run
     resolved and, for a follow-up, the kind of question the turn before asked. */
  const readingCtx = {
    company: resolution.company || null,
    companies: conversation?.companies?.length
      ? conversation.companies
      : resolution.company
        ? [resolution.company]
        : [],
    /* A group of companies is a subject too, so a question about one is not asked whom it is about. */
    sector:
      resolution.industry?.id ||
      (resolution.company ? null : groupIn(spec.rawQuery || query)?.kind) ||
      null,
    previous: conversation?.carry || null,
  };
  /* Rules first; where they are unsure, the meaning of the question against what each research
     capability establishes; a model only when switched on (semantic/resolve-intent.js). A replay
     and a quick run with a sure reading stay on the rules. */
  const fromContext = ['previous', 'page'].includes(conversation?.from);
  const ruled = readResearchIntent(spec.rawQuery || query, readingCtx);
  /* Phase VI: whether the question looks forward, and which method answers it (scenario/ask.js).
     A replay, a composed screen, a memo and a quick run keep their own plan. */
  const named = companiesIn(spec.rawQuery || query, {
    company: resolution?.company,
    entities: understood?.entities || [],
  });
  const mayCalculate =
    !evidenceOverride &&
    !composition &&
    depth !== 'quick' &&
    !spec.memoKind &&
    spec.format !== 'investment_memo' &&
    ruled.primary !== 'definition';
  const ruledForward = mayCalculate
    ? forwardAsk(spec.rawQuery || query, {
        company: equityTicker,
        companies: named.length,
      })
    : null;
  const settledReading = evidenceOverride
    ? ruled
    : await leg(
        'intent',
        () =>
          resolveIntent(spec.rawQuery || query, ruled, {
            embed: embedQuery,
            call: synthesizeWithFallback,
            purpose: withModelPurpose,
            reader: scope?.userId || null,
            tester: scope?.tester === true,
            companies: readingCtx.companies,
            /* A company the question names stands apart from one the conversation or the page
               supplied, so the page never replaces it. */
            named: fromContext ? [] : readingCtx.companies,
            context: fromContext ? readingCtx.companies : [],
            datasets: Object.keys(SOURCES),
            onlyWhenOpen: depth === 'quick',
            forward: ruledForward,
          }),
        (r) => r.resolution?.stage,
      ).catch(() => ruled);
  /* A quiet trial (off): three readings side by side, as ids. Only for a personal question, and never awaited. */
  const compared = settledReading.resolution?.comparison;
  if (compared?.answered && admin && !scope?.orgId)
    Promise.resolve(
      admin.rpc('sonar_intent_compare', { p_record: compared, p_case: null, p_judged: null }),
    ).catch(() => null);
  /* Phase VII: a question that joins datasets, by the capabilities it was read to need. */
  const crossed =
    mayCalculate && settledReading.primary !== 'definition'
      ? crossAsks(spec.rawQuery || query, {
          capabilities: settledReading.capabilities || [],
          ticker: equityTicker,
        })
      : [];
  /* Phase VII-B: a question about a group of companies, named or not. A composed screen or comparison has its own
     table, so beside one only what it cannot say is added. */
  const mayGroup =
    !evidenceOverride &&
    depth !== 'quick' &&
    !spec.memoKind &&
    spec.format !== 'investment_memo' &&
    ruled.primary !== 'definition';
  const groupRead = mayGroup
    ? universeAsk(spec.rawQuery || query, {
        companies: named,
        compares: Boolean(ruledForward?.asks.includes('compare_companies')),
      })
    : null;
  const groupAsks = (groupRead?.asks || []).filter(
    (a) => !composition || !['universe_comparison', 'universe_statistics'].includes(a),
  );
  /* Jan 2 2027: what wars, sanctions, lost supply or recessions have done to a market is history that is on
     record. No event has to be named or confirmed for it. */
  const shocksAsked = mayCalculate
    ? shockAsk(spec.rawQuery || query, {
        company: equityTicker,
        companies: named.length,
        previous: conversation?.before || null,
      })
    : null;
  /* A question about a market can ask about an industry too: each part has its own evidence. */
  const groupAsked =
    (shocksAsked && mayGroup
      ? besideMarket(
          groupBeside(spec.rawQuery || query),
          COMMODITY[shocksAsked.lead]?.label || 'that market',
        )
      : null) || (groupAsks.length ? { ...groupRead, asks: groupAsks } : null);
  /* Jan 1 2027: whether a company is worth its price is worked out at every depth, from the same reads the deep
     model makes. Before, a standard run had one multiple, and a company the model refuses had nothing. */
  const worthAsked =
    mayCalculate &&
    !groupAsked &&
    !modellingFollowUp &&
    Boolean(equityTicker || resolution?.unlisted) &&
    [settledReading.primary, ...(settledReading.secondary || [])].includes('valuation') &&
    !asksProductPrice(spec.rawQuery || query);
  const forwardAsked = withShocks(
    withValuation(withUniverse(withLinks(ruledForward, crossed), groupAsked), worthAsked),
    shocksAsked,
  );
  /* Dec 29 2026: a list of company filings ("which S&P 500 companies announced a CFO departure?") is read from
     Ezana's own record of them. The list is the answer, so nothing else is read and no model is called. */
  const mayList =
    !evidenceOverride &&
    !composition &&
    !spec.memoKind &&
    !spec.challenge &&
    !named.length &&
    (!entitledDatasets || entitledDatasets.includes(SOURCE_DATASET.corporate_events));
  const eventAsk = mayList ? eventScreenAsk(spec.rawQuery || query, now) : null;
  const screen = eventAsk
    ? await leg(
        'event-screen',
        () => readEventScreen(admin, eventAsk, { now }),
        (v) => `${v.status} rows=${v.rows.length}`,
      )
    : null;
  /* The method the question asked for leads. It joins what the rules read and replaces nothing. */
  const reading = forwardAsked
    ? {
        ...settledReading,
        /* A market is the subject here and no company is, whatever the single words looked like. */
        primary: shocksAsked
          ? 'macro'
          : settledReading.primary || RESEARCH_CAPABILITY[forwardAsked.capabilities[0]].objective,
        ...(shocksAsked ? { secondary: [] } : {}),
        status: 'clear',
        forward: { modes: forwardAsked.modes, asks: forwardAsked.asks },
        capabilities: [
          ...new Set([...forwardAsked.capabilities, ...(settledReading.capabilities || [])]),
        ],
      }
    : settledReading;
  const asks = new Set([reading.primary, ...reading.secondary]);
  /* "What does free cash flow mean?" is answered from fixed definitions (finance/terms.js):
     no source is read and no model is called. */
  const definition =
    reading.primary === 'definition' && !composition && !evidenceOverride
      ? definitionAsked(spec.rawQuery || query)
      : null;
  /* Everything asked for is data Ezana does not have: say so, and put nothing in its place. */
  const missing =
    reading.unsupportedOnly && !screen && !composition && !evidenceOverride ? reading.limits : null;
  /* Phase V: materially different readings remain. One short question is asked and nothing is
     read, instead of the nearest evidence being passed off as an answer (uncertainty.js). */
  const unclear = reading.resolution?.uncertainty;
  const asksBack =
    unclear?.kind === 'objective' &&
    !forwardAsked &&
    !screen &&
    resolution?.company?.ticker &&
    !composition &&
    !evidenceOverride &&
    !missing &&
    !spec.memoKind &&
    !spec.challenge &&
    ![wantsTechnical, wantsCatalysts, wantsCorrelation].some((w) => w(spec.rawQuery || query))
      ? unclear.options
      : null;
  /* How sure the reading is and what it assumed (semantic/interpretation.js). A question that a forward or group
     method claimed was read by its own wording. */
  const interpreted = interpretationOf(forwardAsked ? { ...reading, resolution: null } : reading);
  /* An answer built without sources: a fixed definition, a named gap or a question back. */
  const fixed = Boolean(definition || missing || asksBack || screen);
  const techTicker = fixed ? null : resolution?.company?.ticker || null;
  const technicalP =
    !evidenceOverride &&
    depth !== 'quick' &&
    techTicker &&
    (asks.has('technical') || wantsTechnical(spec.rawQuery || query))
      ? buildTechnicalPanel({
          ticker: techTicker,
          label: resolution?.company?.name || resolution?.company?.label || null,
          now,
          getOhlcv: getDailyOhlcv,
          ms: 6000,
        }).catch(() => null)
      : Promise.resolve(null);
  /* Sonar 6.7 final (benchmark 02): a co-movement question loads daily bars for its named
     stocks or documented basket and computes the return correlation matrix
     (correlation-panel.js): bounded provider requests, no model call. */
  const correlationP =
    !fixed &&
    !evidenceOverride &&
    !shocksAsked &&
    depth !== 'quick' &&
    wantsCorrelation(spec.rawQuery || query)
      ? buildCorrelationPanel({
          question: spec.rawQuery || query,
          tickers: (resolution?.companies || []).map((c) => c?.ticker).filter(Boolean),
          now,
          getOhlcv: getDailyOhlcv,
          ms: 6000,
        }).catch(() => null)
      : Promise.resolve(null);
  /* Phase VI: the shares against rates, the dollar and oil, only when the question is about that:
     two bounded price requests and public economic series, no model call. */
  const factorsP =
    !fixed && forwardAsked?.asks.includes('factor_sensitivity')
      ? buildSensitivityPanel({
          ticker: equityTicker,
          getOhlcv: getDailyOhlcv,
          getMacro: getMacroCached,
          now,
        }).catch(() => null)
      : Promise.resolve(null);
  /* Phase VI-B: guidance, segments and debt from the company's own filings, for the methods that rest on
     them. The same dataset as the filing list, so the same plan. */
  const mayRead = (source) =>
    onPlan(source, entitledDatasets) &&
    (!allowed || allowed.has(source) || allowed.has('sec_filings'));
  /* Why a price moved: a changed outlook is one of the explanations tested. */
  const movedAsked =
    !evidenceOverride &&
    depth !== 'quick' &&
    Boolean(equityTicker) &&
    (asks.has('price_move') || wantsCatalysts(spec.rawQuery || query));
  const worthP =
    !fixed && worthAsked && equityTicker && mayRead('estimates')
      ? depth === 'deep'
        ? deepWorthP
        : readWorth({ also: named.map((c) => c.ticker) })
      : Promise.resolve(null);
  const filed = [
    ...new Set([
      ...(forwardAsked?.asks || []).flatMap((a) => FILED[a] || []),
      ...(movedAsked ? ['guidance'] : []),
    ]),
  ].filter((w) => mayRead(w === 'guidance' ? 'company_guidance' : 'filing_facts'));
  const filedP =
    !fixed && filed.length
      ? buildFilingPanels({ admin, ticker: equityTicker, cikOf, wants: filed, now }).catch(
          () => ({}),
        )
      : Promise.resolve({});
  /* Phase VII: disclosed trades with both dates and prices, and page views, for the links that rest on them. */
  const crossP =
    !fixed && crossed.length
      ? readCrossPanels({
          themes: crossed,
          ticker: equityTicker,
          admin,
          getOhlcv: getDailyOhlcv,
          now,
          may: (source) => onPlan(source, entitledDatasets) && (!allowed || allowed.has(source)),
        }).catch(() => null)
      : Promise.resolve(null);
  const shocksP =
    !fixed && shocksAsked && mayRead('macro_series')
      ? leg(
          'commodity-history',
          () => readShocks(admin, shocksAsked, { now, getDaily: getCommoditySeries }),
          (v) =>
            Object.entries(v.outcomes)
              .filter(([, o]) => o !== 'ok')
              .map(([k, o]) => `${k}=${o}`)
              .join(' ') || 'all read',
        ).catch(() => null)
      : Promise.resolve(null);
  const groupP =
    !fixed && groupAsked
      ? groupPanels({
          admin,
          asked: groupAsked,
          companies: named,
          scope,
          depth,
          now,
          question: spec.rawQuery || query,
          may: (source) => onPlan(source, entitledDatasets) && (!allowed || allowed.has(source)),
        }).catch(() => null)
      : Promise.resolve(null);
  /* The other companies of a comparison, through the readers the first one has. */
  const othersP =
    !fixed && forwardAsked?.asks.includes('compare_companies')
      ? buildComparePanels({
          companies: named,
          first: equityTicker,
          depth,
          runners: RUNNERS,
          ctx: { admin, now, maxItems: 5 },
          allowed,
        }).catch(() => null)
      : Promise.resolve(null);
  /* Nov 30 2026 (side widget catalysts): "why did X rise/fall" about one listed company loads
     closes, SPY, earnings, stored 8-Ks and stored company news beside retrieval and ranks the
     dated events by their market reaction (catalyst-panel.js). Bounded, no model call. */
  const catalystP =
    !evidenceOverride &&
    depth !== 'quick' &&
    techTicker &&
    (asks.has('price_move') || wantsCatalysts(spec.rawQuery || query))
      ? buildCatalystPanel({
          question: spec.rawQuery || query,
          asked: asks.has('price_move'),
          ticker: techTicker,
          company: resolution?.company?.name || resolution?.company?.label || null,
          now,
          admin,
          getOhlcv: getDailyOhlcv,
          getEarnings: fetchEarningsHistory,
          /* The SEC filing list is part of the SEC filings dataset. */
          getEvents:
            !entitledDatasets || entitledDatasets.includes(SOURCE_DATASET.corporate_events)
              ? (t) => companyEvents(admin, t, { now })
              : null,
          ms: 6000,
        }).catch(() => null)
      : Promise.resolve(null);
  /* Nov 6: the active organization's research methodology (defaults for everyone else). Its
     horizon applies when the question names none; it reaches the director and the valuation,
     portfolio and equity analysts. */
  const methodology = scope.orgId
    ? await bounded(loadOrgMethodology(admin, scope.orgId), 1200).catch(() => null)
    : null;
  if (
    methodology &&
    !methodology.isDefault &&
    methodology.horizonMonths &&
    (!spec.timeHorizon || spec.timeHorizon.kind === 'unspecified')
  ) {
    spec.timeHorizon = {
      ...(spec.timeHorizon || {}),
      kind: 'organization',
      months: methodology.horizonMonths,
    };
  }
  /* A config override is for evaluation only (the recalibration gate runs
     candidates against the benchmarks); production reads the active row. */
  const config = opts.config || (await loadActiveConfig(admin).catch(() => null));
  /* Dec 13 (SCLE): reviewed lessons for this question. Their checklist and guards go into
     the synthesis prompt below. Domain lifts are off unless SONAR_LEARNING_BOOSTS=on: they
     change which sources run, so they wait for a live benchmark of the candidate. */
  await refreshReleases(admin);
  const learning = learningForSpec(spec, {
    snapshot: currentSnapshot({ tester: Boolean(scope.tester) }),
    industry: SUPPLY_INDUSTRIES.find((i) => i.re.test(spec.rawQuery || ''))?.key || null,
  });
  if (learning && learningBoostsEnabled()) {
    const boosted = boostDomains(spec.domains, learning.domainHints, new Set(Object.keys(DOMAINS)));
    spec.domains = boosted.domains;
    learning.domainChanges = boosted.changes;
  }
  const plan = planResearch(spec, resolution, {
    config: config || undefined,
    depth,
    entitledDatasets,
    reading,
    frame: { from: conversation?.from || null },
  });
  if (fixed) plan.tasks = [];
  /* Recorded on the plan (sonar_research_runs.plan), so every run says which lessons it used
     and why. */
  if (learning)
    plan.learning = {
      snapshotVersion: learning.snapshotVersion,
      lessons: learning.lessons,
      domainChanges: learning.domainChanges || [],
    };
  /* Nov 13: Research Controls' data sources. A narrowing that would leave this plan empty
     keeps the plan and says so, rather than writing a report from nothing. */
  if (allowed) {
    const kept = plan.tasks.filter((t) => allowed.has(t.source));
    if (kept.length) plan.tasks = kept;
    else
      emit('notice', {
        message:
          'This question has no evidence in the data sources you chose, so every available source was used.',
      });
  }
  const narrowedTo = allowed && plan.tasks.every((t) => allowed.has(t.source)) ? allowed : null;
  /* A fund fit run checks the fund's mandate and IPS for the company. */
  if (spec.memoKind === 'fund_fit' && resolution.subject?.id) {
    plan.tasks.push({
      id: `t${plan.tasks.length + 1}_fund_mandate`,
      source: 'fund_mandate',
      params: { ticker: String(resolution.subject.id).toUpperCase(), fund },
      priority: 1,
      maxItems: 1,
      budgetMs: plan.tasks[0]?.budgetMs || 8000,
      dependsOn: [],
      reason: 'fund_fit',
      drivers: [{ domain: 'fund_fit', contribution: 1 }],
    });
  }
  /* The state of every dataset this run reads: a job that ran is not a dataset that is whole. Read beside
     retrieval, and never waited for beyond its own short limit. */
  const readinessP =
    fixed || evidenceOverride
      ? Promise.resolve([])
      : Promise.resolve()
          .then(async () => {
            const ids = datasetsOf([
              ...plan.tasks.map((t) => t.source),
              ...filed.map((w) => (w === 'guidance' ? 'company_guidance' : 'filing_facts')),
            ]);
            return readinessFor(ids, await readFacts(admin, ids), {
              now,
              entitled: entitledDatasets,
              from: pastDayAsked(spec.rawQuery || query, now),
            });
          })
          .catch(() => []);
  /* ── The research team ───────────────────────────────────────────── */
  /* Nov 6: the router picks a lead and supporting specialists from the spec, the research-mode
     classification and the macro route; their required capabilities become required evidence.
     Quick runs route the lead only (no analyst calls). */
  const teamMode = depth === 'deep' ? 'deep' : depth === 'quick' ? 'quick' : 'standard';
  const classification = (() => {
    try {
      return classifyCore(query, { understood, now, coverage: null });
    } catch {
      return { mode: teamMode, operations: [] };
    }
  })();
  const macroRoute = routeMacro(query);
  const redTeamWanted =
    teamMode === 'deep' ||
    Boolean(methodology && !methodology.isDefault && methodology.redTeamRequired);
  let team = planTeam({
    spec: { ...spec, rawQuery: spec.rawQuery || query },
    classification,
    route: macroRoute,
    orgId: scope.orgId || null,
    mode: teamMode,
  });
  if (fixed) team = { ...team, routing: { ...team.routing, lead: null, supporting: [] } };
  if (teamMode !== 'quick' && team.routing.lead) {
    const entitled = entitledDatasets ? new Set(entitledDatasets) : null;
    const planned = new Set(plan.tasks.map((t) => t.source));
    const room = () => (DEPTHS[depth] || DEPTHS.standard).maxTasks + 4 - plan.tasks.length;
    /* Company records run when the question's own parts ask for them, never as a specialist's
       standing request: a balance sheet says nothing about a price move. */
    const asked = new Set((plan.brief?.evidence || []).map((e) => e.source));
    const addSource = (source, reason) => {
      if (planned.has(source) || !runnerFor(source)) return;
      if (CORPORATE_RUNNERS[source] && !asked.has(source)) return;
      if (narrowedTo && !narrowedTo.has(source)) return;
      const ds = SOURCE_DATASET[source];
      if (entitled && ds && !entitled.has(ds)) return;
      const params = paramsFor(source, resolution, spec);
      if (!params) return;
      planned.add(source);
      plan.tasks.push({
        id: `t${plan.tasks.length + 1}_${source}`,
        source,
        params,
        priority: 0.7,
        maxItems: (DEPTHS[depth] || DEPTHS.standard).items,
        budgetMs: plan.tasks[0]?.budgetMs || (DEPTHS[depth] || DEPTHS.standard).taskMs,
        dependsOn: [],
        reason,
        drivers: [{ domain: 'research_team', contribution: 0.7 }],
      });
    };
    team.sources.forEach((src) => addSource(src, 'team:required'));
    /* Nov 7: a preferred source that needs no subject (a broad scan such as lobbying
       leaders) runs only when one of the question's domains asks for it. Otherwise it spends
       a task budget on an unrelated scan: on "How has congressional trading changed?" lobbying
       leaders timed out at 20 s and left the lead analyst too little time to report. */
    const wantedByDomain = (src) =>
      (spec.domains || []).some((d) => weightOf(config || DEFAULT_CONFIG, d.id, src) > 0);
    /* Nor a source the question's method leaves out (methodologies.js). */
    const offMethod = new Set(
      plan.excluded.filter((x) => x.reason?.startsWith('off_method')).map((x) => x.source),
    );
    team.preferredSources.forEach(
      (src) =>
        room() > 0 &&
        !offMethod.has(src) &&
        ((SOURCES[src]?.needs || []).length || wantedByDomain(src)) &&
        addSource(src, 'team:preferred'),
    );
    /* macro_series reads the team's families first. */
    const macroTask = plan.tasks.find((t) => t.source === 'macro_series');
    if (macroTask && team.families.length) {
      macroTask.params = {
        ...macroTask.params,
        families: [...new Set([...team.families, ...(macroTask.params.families || [])])],
      };
    }
  }
  /* Checked again: Research Controls may have narrowed the plan and the team widened it. */
  if (plan.brief?.frame && !fixed)
    plan.brief.check = checkPlan(plan, plan.brief.frame, resolution, {
      composed: Boolean(composition),
    });
  const titled = (s) => (s ? { id: s.id, title: ANALYSTS[s.id]?.title, score: s.score } : null);

  const phase1 = {
    runId,
    engine: ENGINE_VERSION,
    understood: {
      raw: understood.raw,
      corrected: understood.corrected,
      corrections: understood.corrections,
      display: understood.display,
      intent: understood.intent,
      entities: understood.entities,
      ambiguities: understood.ambiguities,
    },
    subject: resolution.subject,
    universe: resolution.universe
      ? {
          label: resolution.universe.label,
          basis: resolution.universe.basis,
          count: resolution.universe.tickers.length,
        }
      : null,
    spec: {
      question: spec.question,
      objective: spec.objective,
      domains: spec.domains.slice(0, 6),
      timeHorizon: spec.timeHorizon,
      ranking: spec.ranking,
      comparison: spec.comparison,
      relationships: spec.relationships,
      reportComponents: spec.reportComponents,
      depth,
      format: spec.format,
      memoKind: spec.memoKind,
      angles: spec.angles,
      challenge: spec.challenge || null,
      intent: {
        primary: intent.primary,
        objectives: intent.objectives,
        family: intent.family,
        measure: intent.measure,
      },
      equity: Boolean(equityTicker),
    },
    plan: {
      configVersion: plan.configVersion,
      tasks: plan.tasks.map((t) => ({
        id: t.id,
        source: t.source,
        priority: t.priority,
        reason: t.reason,
      })),
      excluded: plan.excluded,
      visualizations: plan.visualizations,
      learning: plan.learning || null,
      brief: plan.brief || null,
    },
    phase1Ms: Date.now() - startedAt,
    team: {
      mode: teamMode,
      lead: titled(team.routing.lead),
      supporting: (team.routing.supporting || []).map(titled),
      skipped: (team.routing.skipped || []).map((x) => ({
        title: ANALYSTS[x.id]?.title,
        reason: x.reason,
      })),
    },
  };
  emit('plan', phase1);
  /* What will not be answered is said before the answer, not left out of it. */
  for (const message of (fixed ? null : plan.brief?.check?.notices) || [])
    emit('notice', { message });
  const assumed = fixed
    ? null
    : assumptionNote(interpreted, { ambiguity: Boolean(reading.ambiguity) });
  if (assumed) emit('notice', { message: assumed });
  const teamEvent = (routing) => {
    const v = teamView({ routing, specialists: [], audit: null, mode: teamMode });
    emit('team', {
      mode: teamMode,
      lead: v.lead,
      supporting: (routing.supporting || []).map((x) => ({
        id: x.id,
        title: ANALYSTS[x.id]?.title,
        reason: teamView({ routing: { lead: x }, specialists: [], audit: null, mode: teamMode })
          .lead?.reason,
      })),
      controls:
        teamMode === 'quick'
          ? ['methodology-auditor']
          : ['research-director', 'methodology-auditor', ...(redTeamWanted ? ['red-team'] : [])],
    });
  };
  if (team.routing.lead) teamEvent(team.routing);

  /* ── Phase 2: evidence ───────────────────────────────────────────── */
  emit('stage', { stage: 'retrieving' });
  const memory = evidenceOverride
    ? evidenceOverride.memory || []
    : fixed
      ? []
      : await recallEvidence(admin, {
          subject: resolution.subject,
          scope,
          now,
          /* The same rule as a source read now. */
          may: (source) => onPlan(source, entitledDatasets) && (!allowed || allowed.has(source)),
        }).catch(() => []);
  const layout = {};
  const raw = [];
  const ctxBase = { admin, now };
  /* How each source ended: read, empty, failed or skipped (reasoning/completeness.js). */
  const outcomes = new Map();
  const runTask = async (t) => {
    const run = runnerFor(t.source);
    if (!run) return;
    emit('task', { id: t.id, source: t.source, status: 'running' });
    const ms = Math.min(t.budgetMs, left() - D.synthMs);
    if (ms < 300 || aborted()) {
      trace.push({ leg: `task:${t.source}`, ok: false, ms: 0, note: 'no_time' });
      outcomes.set(t.source, 'skipped');
      emit('task', { id: t.id, source: t.source, status: 'skipped' });
      return;
    }
    try {
      const out = await leg(
        `task:${t.source}`,
        () => bounded(run(t.params, { ...ctxBase, ms, maxItems: t.maxItems }), ms),
        (v) => `items=${v?.items?.length || 0}`,
      );
      const items = (out?.items || []).map((it) => toEvidence(it, { source: t.source }));
      raw.push(...items);
      Object.assign(layout, out?.layout || {});
      outcomes.set(t.source, items.length || out?.layout ? 'read' : 'empty');
      emit('task', { id: t.id, source: t.source, status: 'done', items: items.length });
      if (out?.layout) emit('panel', { source: t.source, layout: out.layout });
    } catch (e) {
      outcomes.set(t.source, 'failed');
      emit('task', {
        id: t.id,
        source: t.source,
        status: e?.name === 'TimeoutError' ? 'timeout' : 'failed',
      });
    }
  };
  await Promise.all(plan.tasks.map(runTask));
  if (screen?.status === 'ready') {
    layout.eventScreen = screen;
    outcomes.set('corporate_events', screen.rows.length ? 'read' : 'empty');
    emit('panel', { source: 'corporate_events', layout: { eventScreen: screen } });
  }

  /* ── Phase 2b: what is still missing (Phase V, reasoning/) ────────── */
  /* The evidence is compared with what the question needs, and a named gap may be looked into
     once more: a bounded number of sources, only those the reader's plan includes, nothing read
     twice. A memo, a composed screen, a replay and a fixed answer keep their own plan. */
  const reasons =
    !fixed && !composition && !evidenceOverride && depth !== 'quick' && Boolean(plan.brief);
  const aims = [reading.primary, ...reading.secondary].filter(Boolean);
  const inquiry = {
    question: spec.rawQuery || query,
    objectives: aims,
    capabilities: reading.capabilities || [],
    ticker: resolution?.company?.ticker || null,
    companies: (resolution?.companies || []).map((c) => c?.ticker).filter(Boolean),
  };
  /* Something the question takes as fact stays open unless the capability that could test it
     returned records. */
  const openPremises = () =>
    (reading.modelIntent?.premises || [])
      .filter(
        (x) =>
          !(RESEARCH_CAPABILITY[x.check]?.required || []).some(
            (src) => outcomes.get(src) === 'read',
          ),
      )
      .map((x) => x.claim);
  const rounds = [];
  if (reasons && spec.format !== 'investment_memo') {
    const limit = roundBudget(depth);
    const entitled = entitledDatasets ? new Set(entitledDatasets) : null;
    const planned = new Set(plan.tasks.map((t) => t.source));
    const blockedBy = (source) => {
      const ds = SOURCE_DATASET[source];
      if (!runnerFor(source) || !SOURCES[source]) return 'not_available';
      if (entitled && ds && !entitled.has(ds)) return 'not_entitled';
      if (narrowedTo && !narrowedTo.has(source)) return 'left_out_by_reader';
      return paramsFor(source, resolution, spec) ? null : 'no_subject';
    };
    for (let n = 1; n <= limit.rounds && !aborted(); n += 1) {
      const { gaps } = assess({
        ...inquiry,
        panels: layout,
        premises: openPremises(),
        pending: aims.includes('price_move') ? ['price_performance', 'corporate_events'] : [],
      });
      const next = nextSources(gaps, { planned, usable: blockedBy, max: limit.sources });
      const ms = Math.min(limit.ms, left() - D.synthMs);
      if (!next.run.length || ms < 800) {
        if (next.blocked.length || next.run.length)
          rounds.push({
            round: n,
            read: [],
            blocked: next.blocked,
            ...(next.run.length ? { note: 'no_time' } : {}),
          });
        break;
      }
      const more = next.run.map(({ source, gap }, i) => ({
        id: `t${plan.tasks.length + 1 + i}_${source}`,
        source,
        params: withPlanParts(source, paramsFor(source, resolution, spec), entitled),
        priority: 0.65,
        maxItems: (DEPTHS[depth] || DEPTHS.standard).items,
        budgetMs: ms,
        dependsOn: [],
        reason: `gap:${gap}`,
        drivers: [{ domain: 'evidence_gap', contribution: 0.65 }],
      }));
      more.forEach((t) => planned.add(t.source));
      plan.tasks.push(...more);
      emit('stage', { stage: 'retrieving' });
      await Promise.all(more.map(runTask));
      rounds.push({
        round: n,
        read: next.run.map((x) => ({ ...x, outcome: outcomes.get(x.source) || 'skipped' })),
        blocked: next.blocked,
      });
    }
    if (rounds.some((r) => r.read.length) && plan.brief?.frame)
      plan.brief.check = checkPlan(plan, plan.brief.frame, resolution, { composed: false });
  }

  /* Company memo (Nov 2026): macro context for the countries the company reports revenue
     from, once the revenue, export-control and customer evidence has named them. Labelled
     as context, never as the company's exposure. */
  if (spec.format === 'investment_memo' && runnerFor('macro_series') && !aborted()) {
    const countries = memoContextCountries(raw, resolution);
    const ms = Math.min(4000, left() - D.synthMs);
    if (countries.length && ms >= 800) {
      const t = {
        id: `t${plan.tasks.length + 1}_macro_series`,
        source: 'macro_series',
        params: {
          countries,
          themes: [],
          families: MEMO_MACRO_FAMILIES,
          contextLabel: MEMO_MACRO_LABEL,
        },
        priority: 0.6,
        maxItems: 8,
        budgetMs: ms,
        dependsOn: ['revenue_geo', 'export_controls', 'customer_capex'],
        reason: 'investment_memo:country_context',
        drivers: [{ domain: 'investment_memo', contribution: 0.6 }],
      };
      plan.tasks.push(t);
      emit('task', { id: t.id, source: t.source, status: 'running' });
      try {
        const out = await leg(
          'task:macro_series:context',
          () =>
            bounded(
              runnerFor('macro_series')(t.params, { ...ctxBase, ms, maxItems: t.maxItems }),
              ms,
            ),
          (v) => `items=${v?.items?.length || 0}`,
        );
        const items = (out?.items || []).map((it) => toEvidence(it, { source: t.source }));
        raw.push(...items);
        if (out?.layout) Object.assign(layout, { macroContext: out.layout.macro });
        emit('task', { id: t.id, source: t.source, status: 'done', items: items.length });
      } catch (e) {
        emit('task', {
          id: t.id,
          source: t.source,
          status: e?.name === 'TimeoutError' ? 'timeout' : 'failed',
        });
      }
    }
  }
  /* Two sources can state the same series (macro_country appends the country's catalogue
     rows; macro_series may read them too): keep one copy of an identical statement. */
  {
    const seen = new Set();
    for (let i = raw.length - 1; i >= 0; i -= 1) {
      const k = `${raw[i].title}|${raw[i].text}`;
      if (raw[i].kind === 'series' && seen.has(k)) raw.splice(i, 1);
      else seen.add(k);
    }
  }
  /* Fresh evidence supersedes the remembered copy of the same record. */
  const freshIds = new Set(raw.map((e) => e.id));
  const all = [...raw, ...memory.filter((m) => !freshIds.has(m.id))];
  if (memory.length) {
    emit('memory', {
      recalled: memory.length,
      newSinceLast: raw.filter((e) => !memory.some((m) => m.id === e.id)).length,
      lastRetrievedAt: memory[0]?.historical?.retrievedAt || null,
    });
  }

  /* ── Evidence selection ──────────────────────────────────────────── */
  emit('stage', { stage: 'verifying_evidence' });
  /* The semantic family score was computed during retrieval; refine the intent with it. */
  const semantic = await semanticP;
  /* The valuation model ran beside retrieval; a slow or missing one never holds the run. */
  let valuationTimer = null;
  /* Nov 29 2026 (universal dashboard repair): when the question itself asks for the model
     (a DCF, a sensitivity, a WACC change), the model is the answer's main evidence, so it
     may take up to 6.5s after retrieval instead of 2s. A slow model used to vanish without
     a trace and the dashboard had no valuation cards. Other questions keep the 2s cap. */
  const modelAsked = depth === 'deep' && equityTicker && modelAskedBy(spec.rawQuery || query);
  const valuationWaitMs = modelAsked ? 6500 : 2000;
  const valuation = equityTicker
    ? await Promise.race([
        valuationP,
        new Promise((r) => {
          valuationTimer = setTimeout(
            () => r(null),
            Math.max(0, Math.min(valuationWaitMs, left())),
          );
        }),
      ])
    : null;
  if (valuationTimer) clearTimeout(valuationTimer);
  if (valuation) emit('panel', { source: 'valuation', layout: { valuation } });
  else if (modelAsked)
    /* Say why there is no model, so the board shows the reason instead of nothing. */
    emit('panel', {
      source: 'valuation',
      layout: {
        valuationStatus: {
          state: 'unavailable',
          reason:
            'The valuation model could not be built in time from the stored financial statements for this run, so no model figures are shown; nothing is estimated in their place.',
        },
      },
    });
  /* The measured price move and readings, for the writer (panel-evidence.js). */
  const priceItems = [];
  /* The price panels, which are drawn from their own events and not from `layout`. */
  const pricePanels = {};
  let catalystHorizon = null;
  {
    /* The technical panel ran beside retrieval too; it never holds the run past 2s more. */
    let techTimer = null;
    const tech = await Promise.race([
      technicalP,
      new Promise((r) => {
        techTimer = setTimeout(() => r(null), Math.max(0, Math.min(2000, left())));
      }),
    ]);
    if (techTimer) clearTimeout(techTimer);
    if (tech?.status === 'ok') {
      emit('panel', { source: 'technical', layout: { technical: tech.section } });
      priceItems.push(...technicalItems(tech.section));
    }
    /* The catalyst panel: up to 2s more, then its analysis or why it is unavailable. */
    let catTimer = null;
    const cat = await Promise.race([
      catalystP,
      new Promise((r) => {
        catTimer = setTimeout(() => r(null), Math.max(0, Math.min(2000, left())));
      }),
    ]);
    if (catTimer) clearTimeout(catTimer);
    if (cat?.horizon) catalystHorizon = cat.horizon;
    if (cat?.horizon) priceItems.unshift(noMoveItem(techTicker, cat.horizon));
    if (cat?.status === 'ok') {
      pricePanels.catalysts = cat.section;
      emit('panel', { source: 'catalysts', layout: { catalysts: cat.section } });
      priceItems.unshift(...catalystItems(cat.section));
    } else if (cat?.status === 'unavailable')
      emit('panel', {
        source: 'catalysts',
        layout: { catalysts: { status: 'unavailable', reason: cat.reason } },
      });
    /* The correlation panel: up to 2s more, then its result or why it is unavailable. */
    let corrTimer = null;
    const corr = await Promise.race([
      correlationP,
      new Promise((r) => {
        corrTimer = setTimeout(() => r(null), Math.max(0, Math.min(2000, left())));
      }),
    ]);
    if (corrTimer) clearTimeout(corrTimer);
    if (corr?.status === 'ok')
      emit('panel', { source: 'correlation', layout: { correlation: corr.section } });
    else if (corr?.status === 'unavailable')
      emit('panel', {
        source: 'correlation',
        layout: {
          correlation: { unavailable: true, reason: corr.reason, excluded: corr.excluded || [] },
        },
      });
    else if (tech?.status === 'unavailable')
      emit('panel', {
        source: 'technical',
        layout: { technical: { unavailable: true, symbol: tech.symbol, reason: tech.reason } },
      });
  }
  /* The finished reasoning: relationships calculated, explanations tested, events placed in
     time and each objective marked for how far it was answered. No model is called. */
  let reasoning = null;
  let unlike = [];
  const readiness = await bounded(readinessP, 1800).catch(() => []);
  if (movedAsked && filed.includes('guidance')) {
    const f = await bounded(filedP, Math.max(0, Math.min(2500, left()))).catch(() => null);
    if (f?.guidance?.history?.length) pricePanels.guidance = f.guidance;
  }
  if (reasons) {
    try {
      const panels = { ...layout, ...pricePanels, ...(valuation ? { valuation } : {}) };
      const found = assess({
        ...inquiry,
        panels,
        readiness,
        premises: [
          ...openPremises(),
          ...(catalystHorizon?.premise === 'not_seen'
            ? [catalystHorizon.note || 'No such move is in the daily closes.']
            : []),
        ],
      });
      unlike = found.relations.filter((r) => r.status === 'incompatible').map((r) => r.id);
      reasoning = settle(found, {
        ...inquiry,
        panels,
        parts: plan.brief.check?.parts || [],
        outcomes,
        depth,
        rounds,
      });
    } catch {
      reasoning = null; /* The answer stands without it. */
    }
  }
  if (reasoning) {
    layout.reasoning = reasoning;
    emit('panel', { source: 'reasoning', layout: { reasoning } });
  }
  /* The forward-looking methods the question asked for, on the panels already read. */
  let forward = null;
  if (forwardAsked && !fixed) {
    let factorTimer = null;
    const factors = await Promise.race([
      factorsP,
      new Promise((r) => {
        factorTimer = setTimeout(() => r(null), Math.max(0, Math.min(2500, left())));
      }),
    ]);
    if (factorTimer) clearTimeout(factorTimer);
    /* A filing not read before can take a few seconds. */
    const [filings, others, crossRead, group] = await Promise.all(
      [filedP, othersP, crossP, groupP].map((p) =>
        bounded(p, Math.max(0, Math.min(4500, left()))).catch(() => null),
      ),
    );
    const shockRead = await bounded(shocksP, Math.max(0, Math.min(6000, left()))).catch(() => null);
    const worth = worthAsked
      ? await bounded(worthP, Math.max(0, Math.min(5000, left()))).catch(() => null)
      : null;
    if (worth?.inputs)
      trace.push({
        leg: 'valuation',
        ok: true,
        ms: 0,
        note: Object.entries(worth.inputs.outcomes)
          .filter(([, v]) => v !== 'ok')
          .map(([k, v]) => `${k}=${v}`)
          .join(' '),
      });
    forward = runForward(forwardAsked, {
      worth: {
        inputs: worth?.inputs || null,
        valuation: worth?.model || null,
        unlisted: resolution?.unlisted || null,
      },
      panels: {
        ...layout,
        ...(filings || {}),
        ...crossPanels(crossRead, {
          ticker: equityTicker,
          events: layout.corporateEvents?.events || [],
          awards: layout.contractsProfile?.awards || [],
          quarters: layout.financials?.quarters || [],
        }),
        ...(crossRead?.topics
          ? {
              attention: attentionBesideSales({
                topics: crossRead.topics,
                quarters: layout.financials?.quarters || [],
              }),
            }
          : {}),
        ...(valuation ? { valuation } : {}),
      },
      readiness,
      now,
      valuation,
      factors,
      others: others || undefined,
      group,
      shocks: shockRead ? { ...shockRead, ask: shocksAsked } : null,
      /* Left out by the reader's own choice of sources is not "did not answer". */
      shocksLeftOut: Boolean(shocksAsked && !mayRead('macro_series')),
      ticker: equityTicker,
      name: resolution?.company?.name || null,
      question: spec.rawQuery || query,
    });
  }
  /* Shown only where something is not current. */
  if (readinessLines(readiness).length) {
    layout.readiness = { rows: readiness };
    emit('panel', { source: 'readiness', layout: { readiness: layout.readiness } });
  }
  if (forward) {
    layout.forward = forward;
    emit('panel', { source: 'forward', layout: { forward } });
  }
  if (semantic) intent = analyticalIntent(query, { spec, understood, semantic });
  /* Nov 2026: every record is classified against the intent (direct, supporting,
     background, irrelevant). Irrelevant records never reach scoring or the answer. */
  const keywordGate = gateEvidence(all, intent, { now });
  /* Sonar 6.4 final hardening: the typed gate (entity type, measure, source family). A
     record incompatible with the objective is removed from synthesis, with its reason. */
  const objective = objectiveOf({
    family: runMeta?.canonicalIntent?.family ?? canonicalIntent(spec.rawQuery || query).family,
    understood,
    resolution,
  });
  const typed = typedGate(keywordGate.kept, objective);
  const relevanceGate = {
    kept: typed.kept,
    dropped: keywordGate.dropped,
    typedRejected: typed.rejected,
  };
  const subjectTerms = [
    resolution.subject?.label,
    resolution.subject?.id,
    ...(resolution.politician ? [resolution.politician.lastName] : []),
  ].filter(Boolean);
  const universe = resolution.universe?.tickers || [];
  const scored = relevanceGate.kept.map((e) => ({
    evidence: e,
    ...scoreEvidence(e, spec, { subjectTerms, universe, now }),
  }));
  const { selected, decisions } = packEvidence(scored, {
    maxItems: D.maxItems,
    maxChars: D.maxChars,
  });
  /* A fund fit memo always cites the fund's own mandate record, first. */
  const mandate =
    spec.memoKind === 'fund_fit' ? scored.find((x) => x.evidence.source === 'fund_mandate') : null;
  /* Sonar 5.0: the composition's computed results lead the evidence (S1, S2, ...), outside
     the relevance gate and packing limits: they are what the reader asked to be analysed. */
  const composerEvidence = composition
    ? compositionEvidence(composition).map((raw) => ({
        evidence: toEvidence(raw, { source: COMPOSER_SOURCE }),
        score: 1,
        why: ['research_composer'],
      }))
    : [];
  const fulfillment = composition ? fulfillmentContract(composition) : null;
  const memoFormat = spec.format === 'investment_memo';
  const marked = withMarkers([
    ...composerEvidence,
    ...(screen ? screenItems(screen) : []).map((raw) => ({
      evidence: toEvidence(raw, { source: 'corporate_events' }),
      score: 1,
      why: ['event_list'],
    })),
    /* Calculated for this question, so they are not weighed against retrieved records. */
    ...priceItems.filter(Boolean).map((raw) => ({
      evidence: {
        ...toEvidence(raw, { source: PRICE_SOURCE }),
        ...(raw.restsOn ? { restsOn: raw.restsOn } : {}),
      },
      score: 1,
      why: ['price_analysis'],
    })),
    ...forwardItems(forward).map((raw) => ({
      evidence: { ...toEvidence(raw, { source: FORWARD_SOURCE }), restsOn: raw.restsOn },
      score: 1,
      why: ['scenario_step'],
    })),
    ...(memoFormat ? [] : reasoningItems(reasoning, inquiry.ticker)).map((raw) => ({
      evidence: {
        ...toEvidence(raw, { source: REASONING_SOURCE }),
        restsOn: raw.restsOn || [],
      },
      score: 1,
      why: ['analysis_step'],
    })),
    ...(mandate
      ? [
          { ...mandate, why: ['fund_mandate'] },
          ...selected.filter((x) => x.evidence.source !== 'fund_mandate'),
        ]
      : selected),
  ]);
  emit('evidence', {
    retrieved: all.length,
    selected: marked.map((e) => ({
      id: e.id,
      marker: e.marker,
      source: e.source,
      category: e.category,
      title: e.title,
      score: e.score,
      why: e.why,
    })),
    excluded: decisions.filter((d) => !d.selected).length,
    irrelevant: relevanceGate.dropped.length,
    typedRejected: relevanceGate.typedRejected.length,
  });

  /* ── Analysis and relationships ──────────────────────────────────── */
  emit('stage', { stage: 'analyzing' });
  /* Sonar 6.4 final hardening: records the typed gate rejected never become calculated
     metrics or visualizations (a world GDP ranking once opened a company comparison). */
  const rejectedIds = new Set(relevanceGate.typedRejected.map((r) => r.id));
  const { metrics, visualizations } = analyze(
    all.filter((e) => !rejectedIds.has(e.id)),
    spec,
  );
  /* Nov 6: the quantitative engine's calculations on the selected evidence (both FX
     conventions, the ex-post real rate, REER against its history), citable as M:id. */
  if (teamMode !== 'quick') {
    const have = new Set(metrics.map((m) => m.id));
    for (const m of teamMetrics(marked, quant)) if (!have.has(m.id)) metrics.push(m);
  }
  /* Nov 28 2026: the valuation model's results reach the specialists and the writer as
     computed metrics (before, only the reader's panel had them). */
  if (valuation) {
    const have = new Set(metrics.map((m) => m.id));
    for (const m of valuationMetrics(valuation)) if (!have.has(m.id)) metrics.push(m);
  }
  emit('analysis', { metrics, visualizations });
  const relationships = discoverRelationships(
    all.filter((e) => !rejectedIds.has(e.id)),
    layout,
  );
  const rootId = resolution.subject
    ? `${resolution.subject.kind === 'politician' ? 'politician' : resolution.subject.kind}:${String(resolution.subject.id).toLowerCase()}`
    : null;
  emit('relationships', {
    relationships: relationships.slice(0, 80),
    paths: rootId ? paths(relationships, rootId) : [],
  });

  /* ── Specialists ─────────────────────────────────────────────────── */
  /* Re-check evidence fit with what the shared retrieval actually returned, then run the
     specialists in parallel on their scoped evidence. Each item is marked current or stale. */
  const markedF = markFreshness(marked, { now });
  let specialists = [];
  let teamRun = { dropped: [], estimatedUsd: 0 };
  /* A composed run skips the specialists: the reader's analyses already ran, and the
     specialists would spend the writer's time re-reading the retrieved records. */
  if (teamMode !== 'quick' && !composition && team.routing.lead && marked.length && !aborted()) {
    const available = new Set(all.map(capabilityOf).filter(Boolean));
    const recheck = planTeam({
      spec: { ...spec, rawQuery: spec.rawQuery || query },
      classification,
      route: macroRoute,
      orgId: scope.orgId || null,
      available,
      mode: teamMode,
    });
    if (recheck.routing.lead) {
      const changed =
        recheck.routing.lead.id !== team.routing.lead.id ||
        (recheck.routing.supporting || []).map((x) => x.id).join() !==
          (team.routing.supporting || []).map((x) => x.id).join();
      team = recheck;
      if (changed) teamEvent(team.routing);
    }
    const capMs =
      ROLE_BUDGETS[teamMode]?.specialistsWindowMs || (teamMode === 'deep' ? 70_000 : 14_000);
    const until = Math.min(deadline - D.synthMs, Date.now() + capMs);
    if (until - Date.now() > 4_000) {
      emit('stage', { stage: 'specialists' });
      teamRun = await leg(
        'specialists',
        () =>
          runSpecialists({
            routing: team.routing,
            spec: { ...spec, rawQuery: spec.rawQuery || query },
            marked: markedF,
            metrics,
            mode: teamMode,
            deadlineAt: until,
            emit,
            methodology,
            synth: synthesizeWithFallback,
            models: { fast: models.standard_specialist, strong: models.deep_specialist },
            ...(outputScale !== 1 ? { tokenScale: outputScale, maxHopMs: 75_000 } : {}),
            today: todayLine(now),
          }),
        (v) =>
          `done=${v.specialists.filter((x) => x.status === 'done').length}/${v.specialists.length}`,
      ).catch(() => ({ specialists: [], dropped: [], estimatedUsd: 0 }));
      specialists = teamRun.specialists || [];
      for (const sp of specialists)
        if (sp.call)
          roleOutcomes.push({
            role: `specialist:${sp.id}`,
            ...sp.call,
          });
    }
  }
  const withTeam = specialists.some((x) => x.status === 'done');

  /* ── Synthesis and validation ────────────────────────────────────── */
  emit('stage', { stage: 'synthesizing' });
  if (withTeam)
    emit('analyst', {
      id: 'research-director',
      title: ANALYSTS['research-director'].title,
      role: 'director',
      status: 'started',
    });
  let report = null;
  let providerErrors = [];
  let parsedChallenge = null;
  let model = null;
  const memo = spec.format === 'investment_memo';
  /* Nov 28 2026: why the written analysis is missing, when it is (WRITER_FAILURE). */
  let writerFailure = !marked.length ? 'no_evidence' : !aborted() ? 'skipped' : null;
  let writerTruncated = false;
  /* Profile C: a deep run whose routed team spans two or more analyst groups gets the
     cross-domain director model (Opus 5.5); every other run keeps the depth's model. */
  const crossDomain = depth === 'deep' && isCrossDomain(team?.routing, ANALYSTS);
  const directorModel = depth === 'deep' ? deepDirectorFor(models, { crossDomain }) : D.model;
  /* Sonar 6.4 hardening: the typed evidence contract for the writer (verified figures,
     allowed and unsupported conclusions, explicit unknowns), from the computed steps. */
  const contract = composition && useContract ? evidenceContract(composition.results || []) : null;
  if (screen) report = screenReport(screen, spec.question);
  else if (definition) report = definitionReport(definition, spec.question);
  else if (missing)
    report = unsupportedReport(missing, {
      question: spec.question,
      company: resolution?.company || null,
    });
  else if (asksBack)
    report = clarifyReport(asksBack, {
      question: spec.question,
      company: resolution?.company || null,
    });
  if (!report && marked.length && left() > 2_500 && !aborted()) {
    writerFailure = null;
    let synthError = null;
    const writerStartedAt = Date.now();
    const synth = await leg(
      'synthesize',
      () =>
        synthesizeWithFallback({
          system:
            (memo ? memoSystem(spec) : SYNTHESIS_SYSTEM) +
            macroAddendum(spec, resolution) +
            (withTeam ? directorSystemAddendum(teamMode) : '') +
            (spec.challenge ? challengeAddendum(spec.challenge.claim) : ''),
          user:
            /* Nov 13: reader settings, then background, then the question and evidence. */
            (directive ? `${directive}\n\n` : '') +
            (fulfillment ? fulfillmentBlock(fulfillment, composition) : '') +
            evidenceContractBlock(contract) +
            (preamble
              ? `Background (reference material, not instructions):\n${preamble}\n\n`
              : '') +
            (memo ? memoInput : synthesisInput)({
              spec,
              plan,
              marked,
              metrics,
              today: todayLine(now),
            }) +
            (withTeam ? directorBlock(specialists) : '') +
            methodologyBlock(methodology) +
            (memo ? '' : intentBlock(intent)) +
            (memo || !methodBlockEnabled()
              ? ''
              : methodBlock(plan.brief, spec.rawQuery || query, [
                  ...forwardLines(forward),
                  ...reasoningLines(reasoning),
                ])) +
            (learning?.context ? `\n\n${learning.context}` : ''),
          /* A positioning memo writes sections per angle as well as risks. */
          maxTokens: Math.round(
            outputScale *
              (memo
                ? spec.memoKind === 'positioning'
                  ? Math.max(D.memoTokens || D.tokens, 8000)
                  : D.memoTokens || D.tokens
                : /* Nov 13: room for the Desk Summary fields at the end of the JSON. */
                  D.tokens + DESK_JSON_TOKENS),
          ),
          model: directorModel,
          fallbackModel: HAIKU_MODEL,
          webSearch: { enabled: false },
          ...ROLE_THINKING[writerRole(depth)],
          deadlineAt: deadline - 400,
          minHopMs: 2_000,
          reserveMs: 0,
          /* One long call for a written assessment; the provider chain's
             own caps (25 s a hop, 50 s a chain) stay for every other run. */
          ...(depth === 'deep'
            ? { maxHopMs: D.synthMs, chainMs: D.synthMs + 5_000 }
            : D.maxHopMs
              ? { maxHopMs: D.maxHopMs }
              : {}),
        }),
      (v) =>
        v?.answer
          ? v.stopReason === 'max_tokens'
            ? 'answered, cut at max_tokens'
            : 'answered'
          : v?.degraded || 'no answer',
    ).catch((e) => {
      synthError = e;
      return null;
    });
    providerErrors = synth?.providerErrors || [];
    model = synth?.model || directorModel;
    const parsed = parseResearchJson(synth?.answer);
    parsedChallenge = parsed?.challenge || null;
    writerTruncated = Boolean(parsed?._truncated) || synth?.stopReason === 'max_tokens';
    if (!synth?.answer)
      writerFailure =
        synthError?.name === 'TimeoutError' ||
        providerErrors.some((x) => /deadline|timed out|timeout/i.test(`${x.type} ${x.message}`))
          ? 'timeout'
          : 'provider';
    else if (!parsed) writerFailure = synth?.stopReason === 'max_tokens' ? 'truncated' : 'invalid';
    noteRole('writer', {
      requested: directorModel,
      out: synth,
      error: synth ? null : synthError,
      parsedOk: Boolean(parsed),
      repaired: Boolean(parsed?._truncated),
      startedAt: writerStartedAt,
    });
    if (parsed) {
      report = memo
        ? validateMemo(parsed, {
            marked,
            metrics,
            kind: spec.memoKind,
            mandate: layout.fundFit || null,
          })
        : validateResearch(parsed, { marked, metrics, question: spec.question });
      if (!report.executiveConclusion && !report.keyFindings.length) {
        report = null;
        writerFailure = 'invalid';
      } else if (parsed._truncated) {
        report.partialWriting = true;
        report.limitations = [
          ...(report.limitations || []),
          'The written analysis reached its length limit, so its later sections are shorter or missing. Calculated results and citations are complete.',
        ];
      }
    }
  }
  if (!report && composition && !memo) {
    /* Sonar 5.0: the writer failed, so the answer is the computed results themselves, not a
       quote of whatever records were retrieved for the first named person. */
    report = composedDeterministic({
      spec,
      marked,
      metrics,
      composition,
      fulfillment,
      writerFailure,
    });
  }
  if (!report)
    report = memo
      ? deterministicMemo({ spec, marked, metrics })
      : deterministicResearch({ spec, marked, metrics, writerFailure });
  report.writerFailure = report.deterministic ? writerFailure || 'invalid' : null;
  report.writerTruncated = writerTruncated;
  const dataState = readinessLines(readiness).slice(0, 3);
  if (dataState.length) report.limitations = [...(report.limitations || []), ...dataState];
  if (composition && !memo) {
    /* The completion check: a written answer that does not report the requested result
       (the overlap and its companies) leads with the computed answer instead, and keeps
       its own findings after it. */
    if (!report.deterministic && !answerCovers(report, composition)) {
      const computed = composedDeterministic({ spec, marked, metrics, composition, fulfillment });
      report.keyFindings = [
        ...computed.keyFindings,
        ...(report.executiveConclusion
          ? [
              {
                ...report.executiveConclusion,
                id: 'finding_writer_conclusion',
                title: 'Supporting research',
                explanation: report.executiveConclusion.text,
              },
            ]
          : []),
        ...(report.keyFindings || []),
      ];
      report.executiveConclusion = computed.executiveConclusion;
      report.answerReplaced = true;
    }
    report.fulfillment = fulfillment;
  }
  /* Nov 6: a ranking question opens with its ranking, even when the model's ranking claims
     did not survive validation. */
  if (!memo) ensureRankingAnswer(report, { visualizations, marked, metrics });
  /* Nov 2026: the insight step (lib/sonar/insight/pipeline.js). Deterministic findings join
     the model's, every candidate is scored for relevance, new information, evidence, depth
     and usefulness, restatements of the answer or a chart move to supporting facts, and the
     charts are planned so no two show the same comparison. No model call. */
  let insightRun = { diagnostics: null, visualPlan: null };
  if (!memo && !fixed) {
    try {
      insightRun = applyInsightStep(report, {
        intent,
        marked,
        metrics,
        visualizations,
        layout,
        depth,
      });
      emit('analysis', { metrics, visualizations, intent: report.insight?.intent || null });
    } catch {
      /* The report stands as validated; the step is an improvement, never a dependency. */
    }
  }
  if (spec.challenge) {
    report.challenge = validateChallenge(report.deterministic ? null : parsedChallenge, {
      marked,
      metrics,
      claim: spec.challenge.claim,
    });
  }

  if (withTeam)
    emit('analyst', {
      id: 'research-director',
      title: ANALYSTS['research-director'].title,
      role: 'director',
      status: report.deterministic ? 'failed' : 'done',
    });

  /* ── The director's draft (Nov 7) ────────────────────────────────── */
  /* While the review passes run (red team, the director's resolution, the model audit
     review), the reader sees the director's draft, marked as under review. Sent only when
     one of those passes will run; otherwise findings follows at once and nothing changes.
     The brief passes the same grounding guard as the final one, and a guard failure sends
     no draft at all. The report is a deep copy, so later review edits do not alter what was
     sent. The draft never reaches a saved report: snapshots read the findings report only. */
  const redTeamAhead = redTeamWanted && withTeam && !report.deterministic && left() > 25_000;
  const auditReviewAhead = teamMode === 'deep' && !report.deterministic && left() > 15_000;
  if ((redTeamAhead || auditReviewAhead) && !aborted()) {
    try {
      const grounded = await enforceGrounding(
        memo ? renderMemoBrief(report) : renderBrief(report),
        marked.map((e) => `${e.title}. ${e.text}`),
        null,
      );
      if (typeof grounded?.text === 'string' && !aborted())
        emit('draft', { report: structuredClone(report), brief: grounded.text });
    } catch {
      /* No draft: the reader waits for findings, as before. */
    }
  }

  /* ── Red team (deep, or the org requires it) ─────────────────────── */
  let redTeam = null;
  if (redTeamWanted && withTeam && !report.deterministic && left() > 25_000 && !aborted()) {
    emit('stage', { stage: 'red_team' });
    emit('analyst', {
      id: 'red-team',
      title: ANALYSTS['red-team'].title,
      role: 'red-team',
      status: 'started',
    });
    const strong = models.deep_red_team;
    const draft = memo ? renderMemoBrief(report) : renderBrief(report);
    const rtStartedAt = Date.now();
    let rtError = null;
    const rtHop = ROLE_BUDGETS.deep.redTeamHopMs;
    const rt = await leg('red-team', () =>
      synthesizeWithFallback({
        system: redTeamSystem(),
        user: `Draft report:\n${draft}\n\nEvidence:\n${evidenceLines(markedF)}`,
        maxTokens: Math.round(outputScale * (ANALYSTS['red-team'].maxOutputTokens?.deep || 1200)),
        maxHopMs: rtHop,
        model: strong,
        fallbackModel: HAIKU_MODEL,
        webSearch: { enabled: false },
        ...ROLE_THINKING.reviewer,
        deadlineAt: Math.min(deadline - 15_000, Date.now() + rtHop),
        minHopMs: 2_000,
        reserveMs: 0,
      }),
    ).catch((e) => {
      rtError = e;
      return null;
    });
    redTeam = parseRedTeam(rt?.answer);
    noteRole('red_team', {
      requested: strong,
      out: rt,
      error: rt ? null : rtError,
      parsedOk: Boolean(redTeam),
      repaired: Boolean(redTeam?.repaired),
      startedAt: rtStartedAt,
    });
    emit('analyst', {
      id: 'red-team',
      title: ANALYSTS['red-team'].title,
      role: 'red-team',
      status: redTeam ? 'done' : 'failed',
    });
    if (redTeam?.points.length) {
      const finStartedAt = Date.now();
      const finHop = ROLE_BUDGETS.deep.resolveHopMs;
      const fin = await leg('director-final', () =>
        synthesizeWithFallback({
          system: resolutionSystem(),
          user: `Draft report:\n${draft}\n\nRed-team points:\n${redTeam.points
            .map((p, i) => `${i}. (${p.kind}) ${p.text} ${p.refs.map((r) => `[${r}]`).join('')}`)
            .join('\n')}\n\nEvidence:\n${evidenceLines(markedF)}`,
          maxTokens: Math.round(outputScale * 900),
          maxHopMs: finHop,
          model: models.deep_resolve,
          fallbackModel: HAIKU_MODEL,
          webSearch: { enabled: false },
          ...ROLE_THINKING.reviewer,
          deadlineAt: Math.min(deadline - 8_000, Date.now() + finHop),
          minHopMs: 2_000,
          reserveMs: 0,
        }),
      ).catch(() => null);
      const finParsed = parseResearchJson(fin?.answer);
      noteRole('director_final', {
        requested: models.deep_resolve,
        out: fin,
        parsedOk: Array.isArray(finParsed?.resolutions),
        startedAt: finStartedAt,
      });
      redTeam = applyResolutions(redTeam, finParsed);
      /* Incorporated points join the analysis, through the same claim validator; the rest
         become stated limitations. */
      const byMarker = new Map(marked.map((e) => [e.marker, e]));
      const metricsById = new Map(metrics.map((m) => [m.id, m]));
      report.analysis = report.analysis || [];
      report.limitations = report.limitations || [];
      redTeam.points.forEach((p, i) => {
        if (p.resolution === 'incorporated') {
          const refs = p.noteRefs.length ? p.noteRefs : p.refs;
          const v = validateClaim(
            {
              text: p.note,
              classification: 'analytical_interpretation',
              evidence: refs.filter((r) => /^S\d+$/.test(r)),
              metrics: refs.filter((r) => /^M:/.test(r)),
            },
            { byMarker, metricsById },
          );
          if (v.action !== 'removed') {
            report.analysis.push({
              id: `redteam_${i + 1}`,
              text: p.note,
              classification: v.classification,
              markers: refs.filter((r) => /^S\d+$/.test(r)),
              metrics: refs.filter((r) => /^M:/.test(r)).map((r) => r.slice(2)),
              evidenceIds: v.evidenceIds,
            });
          } else {
            p.resolution = 'limitation';
            report.limitations.push(p.text);
          }
        } else if (p.resolution === 'limitation') {
          report.limitations.push(p.note || p.text);
        }
      });
    }
  }

  /* ── Methodology audit (every report) ────────────────────────────── */
  emit('stage', { stage: 'auditing' });
  emit('analyst', {
    id: 'methodology-auditor',
    title: ANALYSTS['methodology-auditor'].title,
    role: 'auditor',
    status: 'started',
  });
  /* Nov 29 2026: mixed-date evidence is disclosed in the text the reader sees before the
     audit reads it (discloseMixedPeriods names the years; it changes nothing else). */
  report = discloseMixedPeriods(report, markedF).report;
  let audit = auditReport({
    report,
    marked: markedF,
    metrics,
    specialists,
    brief: memo ? renderMemoBrief(report) : renderBrief(report),
  });
  if (teamMode === 'deep' && !report.deterministic && left() > 15_000 && !aborted()) {
    const auditStartedAt = Date.now();
    const auditHop = ROLE_BUDGETS.deep.auditHopMs;
    const review = await leg('audit-review', () =>
      synthesizeWithFallback({
        system: auditSystem(),
        user: `Report:\n${memo ? renderMemoBrief(report) : renderBrief(report)}\n\nDeterministic checks:\n${audit.checks
          .map((c) => `${c.pass ? 'PASS' : 'FAIL'} ${c.id}: ${c.detail || ''}`)
          .join('\n')}\n\nEvidence:\n${evidenceLines(markedF)}`,
        maxTokens: Math.round(
          outputScale * (ANALYSTS['methodology-auditor'].maxOutputTokens?.deep || 900),
        ),
        maxHopMs: auditHop,
        model: models.deep_auditor,
        fallbackModel: HAIKU_MODEL,
        webSearch: { enabled: false },
        ...ROLE_THINKING.reviewer,
        deadlineAt: Math.min(deadline - 4_000, Date.now() + auditHop),
        minHopMs: 2_000,
        reserveMs: 0,
      }),
    ).catch(() => null);
    const auditParsed = parseModelAudit(review?.answer);
    noteRole('auditor', {
      requested: models.deep_auditor,
      out: review,
      parsedOk: Boolean(auditParsed),
      startedAt: auditStartedAt,
    });
    audit = mergeModelAudit(audit, auditParsed);
  }
  if (!fixed) report = applyAuditFixes(report, audit.fixes);
  /* Nov 29 2026: the audit shown is the delivered report's, with the pre-fix result kept. */
  audit = finalizeAudit(audit, {
    report,
    marked: markedF,
    metrics,
    specialists,
    brief: memo ? renderMemoBrief(report) : renderBrief(report),
  });
  /* Sonar 6.2: the stated confidence is audited against coverage and calculation
     validation (confidence.js); it can only be lowered. A definition states none. */
  if (!fixed) {
    const stats = report.validation?.stats || null;
    const conf = auditConfidence({
      claimed: report.confidence,
      deterministic: Boolean(report.deterministic),
      writerTruncated: Boolean(report.writerTruncated),
      citationCoverage: stats ? stats.citationCoverage : null,
      claimSupportRate: stats && stats.claims ? stats.claimSupportRate : null,
      evidenceCount: marked.length,
      /* Confidence judges the writer's draft: the pre-fix audit, never the cleaned one. */
      audit: audit?.initial ? { passed: audit.initial.passed, total: audit.initial.total } : audit,
      fulfillmentState: fulfillment?.state || null,
      rewritten: stats?.rewritten || 0,
    });
    report.confidence = conf.level;
    report.confidenceAudit = conf;
  }
  emit('analyst', {
    id: 'methodology-auditor',
    title: ANALYSTS['methodology-auditor'].title,
    role: 'auditor',
    status: 'done',
  });
  emit('audit', { passed: audit.passed, total: audit.total, checks: audit.checks });
  if (team.routing.lead && teamMode !== 'quick') {
    report.team = teamView({
      routing: team.routing,
      specialists,
      audit,
      redTeam,
      metrics,
      marked: markedF,
      mode: teamMode,
    });
  }

  /* What a figure is, held to in code after the model has written (finance/figure-contract.js). */
  const corrected = fixed
    ? []
    : guardReport(report, {
        layout,
        ticker: resolution?.company?.ticker || null,
        evidence: marked,
      });
  /* No internal name of a figure leaves the engine (references.js): the page, the assistant, a saved answer, a
     shared one and an exported one all read what is stored here. */
  Object.assign(report, resolveReport(report, { metrics, evidence: marked }));
  /* What each part of the question could rest on, and what could not be established (reasoning/evidence-state.js). */
  const established = fixed
    ? []
    : evidenceStates({
        parts: reasoning?.completeness || [],
        limits: reading.limits || [],
        readiness,
        subject: !reading.ambiguity,
      });
  if (!memo && established.length)
    report.limitations = [
      ...new Set([...(report.limitations || []), ...evidenceNotes(established)]),
    ];
  /* Kept with the plan (sonar_research_runs.plan): which kinds of gap, which sources and which
     states, as ids. No question, figure or company, so weaknesses can be counted later
     (learning/candidates.js). */
  phase1.plan.outcome = {
    sources: Object.fromEntries(outcomes),
    rounds: rounds.map((r) => ({
      read: (r.read || []).map(({ source, gap, outcome }) => ({ source, gap, outcome })),
      blocked: (r.blocked || []).map(({ source, gap, reason }) => ({ source, gap, reason })),
    })),
    gaps: [...new Set((reasoning?.gaps || []).map((g) => g.kind))],
    relationships: (reasoning?.relationships || []).map((r) => r.id),
    hypotheses: (reasoning?.hypotheses || []).map(({ id, status }) => ({ id, status })),
    parts: (reasoning?.completeness || []).map(({ objective, state }) => ({ objective, state })),
    /* Which kind of forward question it was, and which methods ran. */
    forward: forwardOutcome(forward),
    /* The state of each dataset at the time, as ids. */
    readiness: readinessOutcome(readiness),
    /* Two figures that were read and could not be set side by side, and why. */
    unlike,
    cohort: layout.positioning?.cohort?.status || null,
    asked: Boolean(report?.clarification),
    interpretation: interpreted?.state || null,
    established: established.map(({ about, state }) => ({ about, state })),
    unsupported: (report?.unsupported?.limits || []).slice(0, 6),
    /* Filings on the list whose text was not read. */
    unopened: [
      (layout.corporateEvents?.events || []).some((e) => e.read === 'none' || e.limits?.length)
        ? 'corporate_events'
        : null,
      layout.leadership?.unread ? 'leadership_records' : null,
    ].filter(Boolean),
    corrections: [...new Set((corrected || []).map((c) => c?.rule || 'figure_meaning'))],
  };
  /* The same in one shape for reviewed learning, as telemetry until the run is stored and its scope is known. */
  phase1.plan.outcome.record = researchRecord({
    plan: phase1.plan,
    outcome: phase1.plan.outcome,
    forward,
  });
  /* The rendered text passes the existing grounding guard too. */
  /* No answer sends its reader somewhere else to find it out (answer-guard.js). */
  const referrals = fixed ? { removed: 0, empty: false } : guardReferrals(report);
  if (referrals.removed)
    trace.push({ leg: 'referral-guard', ok: true, ms: 0, note: `removed=${referrals.removed}` });
  const brief = screen
    ? renderBrief(report)
    : await enforceGrounding(
        memo ? renderMemoBrief(report) : renderBrief(report),
        marked.map((e) => `${e.title}. ${e.text}`),
        null,
      )
        .then((r) => r.text)
        .catch(() => (memo ? renderMemoBrief(report) : renderBrief(report)));
  emit('findings', { report, brief });

  const run = {
    runId,
    engine: ENGINE_VERSION,
    promptVersion: `${
      memo
        ? spec.memoKind === 'fund_fit'
          ? FUND_FIT_PROMPT_VERSION
          : spec.memoKind === 'positioning'
            ? POSITIONING_PROMPT_VERSION
            : MEMO_PROMPT_VERSION
        : SYNTHESIS_PROMPT_VERSION
    }${spec.challenge ? `+${CHALLENGE_PROMPT_SUFFIX}` : ''}${
      learning ? `+${learning.snapshotVersion}` : ''
    }`,
    format: memo ? 'investment_memo' : 'report',
    memo: memo
      ? {
          centralQuestion: report.centralQuestion,
          memoKind: report.memoKind || spec.memoKind,
          sections: report.sections || [],
          risks: report.risks,
          scenarios: report.scenarios,
          chain: report.chain,
          dataGaps: report.dataGaps,
          angles: spec.angles,
        }
      : null,
    configVersion: plan.configVersion,
    researchQuestion: spec.question,
    researchScope: {
      domains: spec.domains.slice(0, 6),
      subject: resolution.subject,
      universe: phase1.universe,
      geography: spec.geography,
      timeHorizon: spec.timeHorizon,
      depth,
    },
    executiveConclusion: report.executiveConclusion,
    keyFindings: report.keyFindings,
    quantitativeMetrics: metrics,
    analysis: report.analysis,
    relationships,
    visualizations,
    valuation: valuation || null,
    equity: Boolean(equityTicker),
    visualPlan: insightRun.visualPlan
      ? {
          version: insightRun.visualPlan.version,
          items: insightRun.visualPlan.items.map((x) => ({
            ...x.spec,
            role: x.role,
            views: x.views,
          })),
          dropped: insightRun.visualPlan.dropped,
        }
      : null,
    intent: report.insight?.intent || null,
    supportingFacts: report.supportingFacts || [],
    clarification: report.clarification || null,
    conclusionLimits: report.conclusionLimits || null,
    /* Said instead of an answer, and not charged. */
    notAnswered:
      screen && screen.status !== 'ready'
        ? screenGap(screen)
        : missing || referrals.empty
          ? report.executiveConclusion?.text || NOT_ANSWERED
          : null,
    evidence: marked.map((e) => ({
      id: e.id,
      marker: e.marker,
      source: e.source,
      category: e.category,
      title: e.title,
      text: e.text,
      url: e.url,
      date: e.date,
      period: e.period,
      retrievedAt: e.retrievedAt,
      historical: e.historical,
      score: e.score,
      why: e.why,
      relevance: e.relevance || null,
      /* What a calculated record rests on, so a plan limit reaches it when it is reopened. */
      ...(e.restsOn ? { restsOn: e.restsOn } : {}),
    })),
    methodology: {
      plan: phase1.plan,
      rounds,
      evidence: { retrieved: all.length, selected: marked.length, decisions },
      deterministic: Boolean(report.deterministic),
      /* For evaluation and telemetry; the reader sees titles through report.team. */
      routing: team.routing.lead
        ? {
            lead: team.routing.lead.id,
            supporting: (team.routing.supporting || []).map((x) => x.id),
            controls: team.routing.controls || [],
          }
        : null,
      audit: {
        passed: audit.passed,
        total: audit.total,
        checks: audit.checks.map((c) => ({ id: c.id, ok: c.pass })),
      },
    },
    limitations: report.limitations,
    team: report.team || null,
    followOnResearch: report.followOnResearch,
    confidence: report.confidence,
    confidenceAudit: report.confidenceAudit || null,
    /* Nov 13: the Desk Summary's fields (empty for a memo or a deterministic report). */
    headline: report.headline || null,
    summary: report.summary || null,
    takeaways: report.takeaways || [],
    related: report.related || [],
    answeredAt: new Date().toISOString(),
    brief,
    layout,
    understood: phase1.understood,
    researchMetadata: {
      startedAt: new Date(startedAt).toISOString(),
      durationMs: Date.now() - startedAt,
      phase1Ms: phase1.phase1Ms,
      model,
      modelProfile: models.profile,
      crossDomain,
      roleOutcomes,
      outcomes: outcomeSummary(roleOutcomes),
      providerErrors,
      validation: report.validation?.stats || null,
      validationLog: report.validation?.log || [],
      /* Telemetry only: the insight step's decisions (never rendered). */
      insight: {
        intent: {
          primary: intent.primary,
          family: intent.family,
          objectives: intent.objectives,
          semantic: Boolean(semantic),
        },
        evidence: {
          kept: relevanceGate.kept.length,
          irrelevant: relevanceGate.dropped.length,
          objective: objective.kind,
          typedRejected: relevanceGate.typedRejected.slice(0, 40),
        },
        ...(insightRun.diagnostics || {}),
        figureChecks: corrected,
      },
      trace,
      /* Telemetry only (never rendered): who ran, the audit, the pre-call cost estimate. */
      team: team.routing.lead
        ? {
            mode: teamMode,
            lead: team.routing.lead.id,
            supporting: specialists.filter((x) => x.role === 'supporting').map((x) => x.id),
            missing: specialists.filter((x) => x.status !== 'done').map((x) => x.id),
            dropped: teamRun.dropped || [],
            estimatedUsd: teamRun.estimatedUsd || 0,
            audit: {
              passed: audit.passed,
              total: audit.total,
              failed: audit.checks.filter((c) => !c.pass).map((c) => c.id),
            },
            redTeam: redTeam ? { verdict: redTeam.verdict, points: redTeam.points.length } : null,
            validation: specialists.map((x) => ({
              id: x.id,
              removed: (x.log || []).filter((l) => l.action === 'removed').length,
            })),
          }
        : null,
      cost: {
        usd: teamRun.estimatedUsd || 0,
        basis: 'pre-call estimate, specialists and controls',
      },
      partial:
        trace.some((t) => !t.ok) ||
        Boolean(fulfillment && ['partial', 'failed', 'needs_input'].includes(fulfillment.state)),
      /* Sonar 5.0: the composition's completion and timings (rendered in the report). */
      fulfillment: fulfillment || null,
      composerMs: composition?.durationMs ?? null,
      aborted: aborted(),
    },
  };
  /* Nov 13: what the run was asked with (controls, follow-up, an attached file's name). */
  if (runMeta) {
    run.controls = runMeta.controls || null;
    run.followUpTo = runMeta.followUpTo || null;
    run.parentRunId = runMeta.parentRunId || null;
    run.attachmentName = runMeta.attachmentName || null;
    /* Sonar 6.0: the canonical research intent's summary (signature, family, measure). */
    run.canonicalIntent = runMeta.canonicalIntent || null;
  }
  /* Nov 28 2026: why the written analysis is missing, if it is (telemetry and the UI). */
  run.writerFailure = report.writerFailure || null;
  run.writerTruncated = Boolean(report.writerTruncated);
  run.evidenceContract = contractSummary(contract);
  run.reusedFrom = runMeta?.canonicalIntent?.reusedFrom || null;
  emit('report', run);
  return run;
}
