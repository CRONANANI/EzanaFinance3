/**
 * What a question asks, settled in three stages (Dec 28 2026).
 *
 *   A  rules             semantic/research-intent.js. Certain and free, and final when it is sure
 *   B  meaning           semantic/capability-match.js. Asked when A found nothing, found something
 *                        weak or generic, or found two objectives about as strong
 *   ?  uncertainty       semantic/uncertainty.js. When B accepts nothing: read what clearly fits,
 *                        combine what stands out, or ask one short question
 *   C  a model           semantic/model-intent.js. Off unless switched on; asked only for the
 *                        reasons in modelReason() below
 *
 * The result is the same reading the planner already takes, with the capabilities the question
 * needs and a record of which stage decided and what the others said.
 *
 *   SONAR_SEMANTIC_ROUTING=on       (default) B decides where A is unsure, once calibrated
 *                          shadow   B is recorded and changes nothing
 *                          off      B is not run
 */
import { DEFAULTS, RESEARCH_CAPABILITY } from '../capabilities/research-capabilities.js';
import { levelOf } from '../capabilities/levels.js';
import { CALIBRATION } from './calibration.js';
import { decideMatch, maskSubject, matchCapabilities } from './capability-match.js';
import { uncertaintyOf } from './uncertainty.js';
import { modelIntent, modelIntentMode } from './model-intent.js';
import { clausesOf } from './research-intent.js';
import { comparisonRecord } from './stage-c-shadow.js';

export const RESOLVE_VERSION = 'resolve-intent-v2';
export const semanticMode = (env = process.env) =>
  ['off', 'shadow'].includes(env.SONAR_SEMANTIC_ROUTING) ? env.SONAR_SEMANTIC_ROUTING : 'on';

/* At or above this the rules matched a specific pair of ideas and are trusted. */
const SURE = 3.6;
/* The objective a company question falls into when a business word is all that was read. */
const GENERIC = new Set(['fundamentals']);

/** Why the rules alone are not enough, or null. */
export function openQuestion(reading) {
  if (!reading || reading.primary === 'definition' || reading.limits?.length) return null;
  /* How something works in general is not one of the methods, however close its words are to one. */
  if (reading.teaching) return null;
  if (!reading.primary) return 'no_objective';
  if (reading.carried) return 'carried_from_the_turn_before';
  const [a, b] = reading.objectives || [];
  if (a && a.score < SURE && GENERIC.has(a.id)) return 'generic';
  if (a && a.score < 3.4) return 'weak';
  if (a && b && a.clause === b.clause && Math.abs(a.score - b.score) < 0.3) return 'competing';
  return null;
}

/** The capabilities behind a list of objectives, the first leading, each once. */
export function capabilitiesFor(objectives, extra = [], { market = false } = {}) {
  const out = [];
  /* A list of companies is read from the record of the whole market. */
  const at = (id) => (market && id === 'government_dependency' ? 'federal_procurement' : id);
  const add = (raw) => {
    const id = at(raw);
    if (RESEARCH_CAPABILITY[id] && !out.includes(id)) out.push(id);
  };
  extra.filter((id) => RESEARCH_CAPABILITY[id]?.objective === objectives[0]).forEach(add);
  for (const o of objectives)
    (DEFAULTS[o] || []).slice(0, objectives.length > 1 ? 1 : 2).forEach(add);
  extra.forEach(add);
  return out;
}

const ENTITIES = {
  company: ['company'],
  sector: ['company', 'industry', 'market'],
  portfolio: ['portfolio'],
  economy: ['economy', 'country', 'market', 'industry'],
  unknown: null,
};

export const entitiesOf = (reading) =>
  reading.scope === 'market'
    ? ['market', 'industry', 'company']
    : (ENTITIES[reading.subject] ?? null);

/* A question that points at an analysis, whatever company it names. */
const ANALYTICAL =
  /\b(?:why|how much|how well|whether|compare\w*|versus|vs|justif\w+|sustain\w*|worth|afford\w*|depend\w*|expos\w+|impact|affect\w*|implications?|afraid|worr\w+|bet|gamble|ahead of (?:itself|themselves)|priced)\b/i;

/* The question supposes something. */
const SUPPOSES =
  /\b(?:what if|if|suppose|supposing|assuming|imagine|were to|what (?:would|could) happen)\b/i;

/**
 * Why a model should be asked to read this question, or null: the rules and the meaning match have
 * settled it. A straightforward question never gets here.
 * @param {{ question, reading, settled, facts, carried, forward }} q
 *   reading   by the rules; settled  after the meaning match; facts  what the match saw
 *   forward   the methods scenario/ask.js found for a question that looks forward, or null
 *
 * A sure reading can still leave out most of a question. Three such cases are named here, because a
 * question that stays away from the model has not been shown to be read well.
 */
export function modelReason({
  question,
  reading,
  settled,
  facts = {},
  carried = false,
  forward = null,
}) {
  if (reading.primary === 'definition' || reading.teaching || reading.limits?.length) return null;
  const { why = null, verdict = null, unclear = null, clauses = [], parts = [] } = facts;
  const found = [settled.primary, ...(settled.secondary || [])].filter(Boolean);
  if (unclear?.kind === 'objective') return 'would_ask_the_reader';
  if (unclear?.kind === 'several' || unclear?.kind === 'tentative') return 'several_readings';
  if (!settled.primary) return unclear?.kind === 'general' ? null : 'not_understood';
  if (!why && verdict?.objective && !found.includes(verdict.objective)) return 'readings_conflict';
  if (carried && reading.carried && !verdict?.objective) return 'depends_on_the_conversation';
  if (why === 'generic' && !verdict?.objective && ANALYTICAL.test(question))
    return 'generic_answer_to_a_specific_question';
  if (why === 'competing' && !verdict?.objective) return 'several_readings';
  if (why && clauses.length > 1 && !parts.length && found.length < 2) return 'parts_not_separated';
  if (forward) return null;
  const company = reading.subject === 'company';
  /* "What if it loses its largest contract?" was read as "how much does it get in contracts?" */
  if (company && SUPPOSES.test(question)) return 'supposition_not_covered';
  /* One part of the question found an objective and another, long enough to be one, did not. */
  if (
    !why &&
    clauses.length > 1 &&
    found.length < 2 &&
    clauses.some(
      (c) =>
        c.trim().split(/\s+/).length > 3 && !(reading.objectives || []).some((o) => o.clause === c),
    )
  )
    return 'part_not_covered';
  /* Sure, and only of the broadest objective, for a question that points at something narrower. */
  if (
    !why &&
    company &&
    found.length === 1 &&
    GENERIC.has(found[0]) &&
    !verdict?.lead &&
    ANALYTICAL.test(question)
  )
    return 'broad_reading_of_a_narrow_question';
  return null;
}

/**
 * What a question asks. Rules and meaning first (settleIntent); a model only when it is switched on
 * for this reader and modelReason() gives a reason.
 * @param {{ tester?: boolean, ...}} opts  see settleIntent; `tester`: the reader is an approved tester
 */
export async function resolveIntent(question, reading, opts = {}) {
  const env = opts.env || process.env;
  const facts = {};
  const settled = await settleIntent(question, reading, { ...opts, env }, facts);
  const reason = modelReason({
    question,
    reading,
    settled,
    facts,
    carried: Boolean(opts.context?.length),
    forward: opts.forward || null,
  });
  const mode = modelIntentMode(env, { tester: opts.tester });
  /* Recorded in every mode, so what switching it on would ask, and cost, is known beforehand. */
  const resolution = { ...settled.resolution, modelReason: reason, modelMode: mode };
  if (!reason || mode === 'off') return { ...settled, resolution };
  const companies = opts.companies || [];
  const m = await modelIntent(question, {
    call: opts.call,
    purpose: opts.purpose,
    companies: opts.named || companies,
    context: opts.context || [],
    datasets: opts.datasets || [],
    reader: opts.reader || null,
    mode,
    env,
  }).catch(() => null);
  /* In shadow the reader gets exactly what they would have got. What the model said is kept as ids beside the other
     two readings, and its own words are not kept at all. */
  if (mode === 'shadow') {
    resolution.comparison = comparisonRecord({
      rules: reading,
      settled: { ...settled, resolution },
      model: m,
      companies,
    });
    return { ...settled, resolution };
  }
  resolution.model = m;
  if (!m) return { ...settled, resolution };
  /* Where the rules were sure and the meaning match disagreed, the model settles between the two. A
     third answer is not evidence against both. */
  if (
    reason === 'readings_conflict' &&
    ![reading.primary, facts.verdict.objective].includes(m.primary)
  )
    return { ...settled, resolution };
  const objectives = [m.primary, ...m.secondary];
  return {
    ...reading,
    status: 'clear',
    primary: m.primary,
    secondary: m.secondary,
    carried: false,
    objectives: objectives.map((id) => ({ id, score: null, clause: reading.question })),
    modelIntent: m,
    capabilities: capabilitiesFor(
      objectives,
      [...m.capabilities, ...m.evidence.map((e) => e.capability)],
      { market: reading.scope === 'market' },
    ),
    resolution: { ...resolution, stage: 'model', uncertainty: null },
  };
}

/**
 * @param {string} question
 * @param {object} reading   readResearchIntent()
 * @param {{ embed?, call?, companies?, datasets?, env?, timeoutMs? }} opts
 * @returns {Promise<object>} the reading, with `capabilities` and `resolution`
 */
async function settleIntent(question, reading, opts, facts) {
  const {
    embed,
    companies = [],
    env = process.env,
    timeoutMs = 700,
    onlyWhenOpen = false,
    /* Scores already measured, for the evaluation. */
    match: given = null,
  } = opts;
  const mode = semanticMode(env);
  const why = openQuestion(reading);
  const base = {
    version: RESOLVE_VERSION,
    stage: 'rules',
    open: why,
    match: null,
    model: null,
  };
  facts.why = why;
  const objectives = [reading.primary, ...(reading.secondary || [])].filter(Boolean);
  const done = (r, resolution, extra = []) => ({
    ...r,
    capabilities: capabilitiesFor([r.primary, ...(r.secondary || [])].filter(Boolean), extra, {
      market: r.scope === 'market',
    }),
    resolution,
  });
  /* The match also names the parts of a question the rules did read, so it runs for a company
     question of any kind; only an open question lets it change the objective. */
  const wanted =
    (why || !onlyWhenOpen) &&
    mode !== 'off' &&
    reading.primary !== 'definition' &&
    !reading.teaching &&
    !reading.unsupportedOnly;
  /* A question in parts is also read part by part; a part can only add an objective. */
  const clauses = wanted && why && !given ? clausesOf(reading.question || question) : [];
  const partsP =
    clauses.length > 1 && clauses.length <= 3
      ? Promise.all(
          clauses.map((c) =>
            matchCapabilities(c, { embed, companies, timeoutMs, entities: entitiesOf(reading) })
              .then((m) => decideMatch(m, undefined, { against: true }))
              .catch(() => null),
          ),
        )
      : Promise.resolve([]);
  const match = given
    ? given
    : wanted
      ? await matchCapabilities(question, {
          embed,
          companies,
          timeoutMs,
          entities: entitiesOf(reading),
        }).catch(() => null)
      : null;
  const parts = (await partsP).filter((v) => v?.objective);
  Object.assign(facts, { clauses: clausesOf(reading.question || question), parts });
  let unclear = null;
  if (match) {
    const verdict = decideMatch(match, undefined, {
      against: why !== 'no_objective',
    });
    facts.verdict = mode === 'on' ? verdict : null;
    base.match = {
      mode,
      reason: verdict.reason,
      objective: verdict.objective,
      share: match.objectives[0]?.share ?? null,
      lead: verdict.lead?.id || null,
      also: verdict.also.map((x) => x.id),
      top: match.ranked.slice(0, 4).map(({ id, lift, similarity }) => ({ id, lift, similarity })),
      ms: match.ms,
    };
    /* No objective reached the accepted value: what kind of uncertainty it is decides what is
       read, if anything (uncertainty.js). */
    if (mode === 'on' && why === 'no_objective' && verdict.reason === 'below_acceptance')
      unclear = uncertaintyOf({
        match,
        masked: maskSubject(question, companies),
        subject: reading.subject,
        named: companies.length > 0,
      });
    const extra = [verdict.lead?.id, ...verdict.also.map((x) => x.id)].filter(Boolean);
    if (mode === 'on' && verdict.lead) {
      if (why) {
        const lead = verdict.lead.objective;
        /* What the rules read stays as a second part, unless it was only a guess from the turn
           before or the generic one. */
        const rest = [
          ...new Set([
            ...objectives.filter(
              (o) => o !== lead && !reading.carried && (!GENERIC.has(o) || why === 'competing'),
            ),
            ...parts.map((v) => v.objective).filter((o) => o !== lead),
          ]),
        ].slice(0, 3);
        return done(
          {
            ...reading,
            /* Accepted, and just: the answer says how the question was read. */
            status: verdict.share >= CALIBRATION.acceptAgainst ? 'clear' : 'tentative',
            primary: lead,
            secondary: rest,
            carried: false,
            objectives: [
              { id: lead, score: null, clause: reading.question },
              ...(reading.objectives || []).filter((o) => rest.includes(o.id)),
            ],
            level: lead === 'price_move' ? 'diagnostic' : reading.level || levelOf(question),
          },
          { ...base, stage: 'meaning' },
          extra,
        );
      }
      return done(reading, base, extra);
    }
    /* The rules are sure of the objective; what else stands out adds its evidence. */
    if (mode === 'on' && !why && extra.length) return done(reading, base, extra);
  }
  if (unclear) {
    facts.unclear = unclear;
    base.uncertainty = unclear;
    if (unclear.kind === 'tentative')
      return done(
        {
          ...reading,
          status: 'tentative',
          primary: unclear.objective,
          objectives: [{ id: unclear.objective, score: null, clause: reading.question }],
        },
        { ...base, stage: 'tentative' },
        unclear.capabilities,
      );
    if (unclear.kind === 'several')
      return done(reading, { ...base, stage: 'several' }, unclear.capabilities);
  }
  return done(reading, base);
}
