/**
 * What a question asks, settled in three stages (Dec 28 2026).
 *
 *   A  rules             semantic/research-intent.js. Certain and free, and final when it is sure
 *   B  meaning           semantic/capability-match.js. Asked when A found nothing, found something
 *                        weak or generic, or found two objectives about as strong
 *   ?  uncertainty       semantic/uncertainty.js. When B accepts nothing: read what clearly fits,
 *                        combine what stands out, or ask one short question
 *   C  a model           semantic/model-intent.js. Off unless switched on; asked only when A and B
 *                        both leave the question open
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
import { decideMatch, maskSubject, matchCapabilities } from './capability-match.js';
import { uncertaintyOf } from './uncertainty.js';
import { modelIntent, modelIntentMode } from './model-intent.js';
import { clausesOf } from './research-intent.js';

export const RESOLVE_VERSION = 'resolve-intent-v1';
export const semanticMode = (env = process.env) =>
  ['off', 'shadow'].includes(env.SONAR_SEMANTIC_ROUTING) ? env.SONAR_SEMANTIC_ROUTING : 'on';

/* At or above this the rules matched a specific pair of ideas and are trusted. */
const SURE = 3.6;
/* The objective a company question falls into when a business word is all that was read. */
const GENERIC = new Set(['fundamentals']);

/** Why the rules alone are not enough, or null. */
export function openQuestion(reading) {
  if (!reading || reading.primary === 'definition' || reading.limits?.length) return null;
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

/**
 * @param {string} question
 * @param {object} reading   readResearchIntent()
 * @param {{ embed?, call?, companies?, datasets?, env?, timeoutMs? }} opts
 * @returns {Promise<object>} the reading, with `capabilities` and `resolution`
 */
export async function resolveIntent(question, reading, opts = {}) {
  const {
    embed,
    call,
    companies = [],
    datasets = [],
    env = process.env,
    timeoutMs = 700,
    onlyWhenOpen = false,
    /* Who asks, what the conversation already resolved, and how a call is counted (stage C). */
    reader = null,
    context = [],
    named = companies,
    purpose = undefined,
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
  let unclear = null;
  if (match) {
    const verdict = decideMatch(match, undefined, {
      against: why !== 'no_objective',
    });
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
       read, if anything (uncertainty.js). A model, when switched on, is asked first. */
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
            status: 'clear',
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
  if (why && !reading.primary && modelIntentMode(env) !== 'off') {
    const m = await modelIntent(question, {
      call,
      purpose,
      companies: named,
      context,
      datasets,
      reader,
      env,
    }).catch(() => null);
    base.model = m;
    if (m && modelIntentMode(env) === 'on')
      return done(
        {
          ...reading,
          status: 'clear',
          primary: m.primary,
          secondary: m.secondary,
          carried: false,
          objectives: [m.primary, ...m.secondary].map((id) => ({
            id,
            score: null,
            clause: reading.question,
          })),
          modelIntent: m,
        },
        { ...base, stage: 'model' },
        [...m.capabilities, ...m.evidence.map((e) => e.capability)],
      );
  }
  if (unclear) {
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
