/**
 * A quiet trial of reading questions with a model: its settings, what it records and what it would have to show before
 * anybody relies on it (Phase VIII-B, Dec 29 2026).
 *
 * Nothing here turns it on or sends a request. Every number under PROPOSED is a proposal to the owner. The limits are
 * enforced in the database when they are set (docs/security/sql/9, 11 and 22): calls a day, calls for one person, cost a
 * day for this and for everything, and an end date, without any one of which a call is refused.
 *
 * In shadow the model's reading is recorded beside the other two and changes nothing the reader gets
 * (resolve-intent.js). The record holds ids and yes or no: no question, no company, no reader, no council. Pure.
 */
import { interpretationOf } from './interpretation.js';

export const SHADOW_VERSION = 'stage-c-shadow-v1';
export const PROPOSED = {
  status: 'proposed',
  mode: 'shadow',
  readers: 'testers',
  days: 7,
  intent: { daily_requests: 100, user_daily: 30, daily_cost_micros: 500_000, max_attempts: 1 },
  all: { daily_cost_micros: 10_000_000 },
};
/** The requests an administrator would send once the owner has said yes, in order. The switch comes last. */
export function activationSteps(p = PROPOSED, now = new Date()) {
  const ends = new Date(now.getTime() + p.days * 864e5).toISOString();
  return [
    { purpose: 'all', ...p.all },
    { purpose: 'intent', ...p.intent, ends_at: ends },
    { purpose: 'intent', enabled: true, confirm: 'intent' },
  ];
}

const same = (a, b) => (a || null) === (b || null);
const diff = (a = [], b = []) => ({
  added: b.filter((x) => !a.includes(x)).slice(0, 6),
  left: a.filter((x) => !b.includes(x)).slice(0, 6),
});
const names = (list) =>
  new Set(
    (list || [])
      .flatMap((c) => [c?.name, c?.ticker, c?.surface].filter(Boolean))
      .map((x) => x.toLowerCase()),
  );

/**
 * @param {{ rules, settled, model, companies?, group?, usage? }} x
 *   rules    readResearchIntent(); settled  after the meaning match; model  modelIntent() or null
 *   usage    { inputTokens, outputTokens, costMicros } as the provider reported, or null
 * @returns {object} the record. `judged` is always "not_judged": disagreement does not say who is right
 */
export function comparisonRecord({
  rules,
  settled,
  model = null,
  companies = [],
  group = null,
  usage = null,
}) {
  const reading = (r, stage) =>
    r && {
      stage,
      primary: r.primary || null,
      secondary: (r.secondary || []).slice(0, 4),
      limits: (r.limits || []).map((l) => l.id).slice(0, 6),
      state: interpretationOf(r)?.state || null,
    };
  const a = reading(rules, 'rules');
  const b = reading(settled, settled?.resolution?.stage || 'rules');
  const c = model && {
    stage: 'model',
    primary: model.primary,
    secondary: model.secondary || [],
    limits: model.unsupported || [],
    state: model.ambiguity ? 'needs_clarification' : null,
  };
  const known = names(companies);
  return {
    version: SHADOW_VERSION,
    reason: settled?.resolution?.modelReason || null,
    readings: { rules: a, meaning: b, model: c },
    answered: Boolean(c),
    differences: c && {
      primary: { rules: same(a?.primary, c.primary), meaning: same(b?.primary, c.primary) },
      secondary: diff(b?.secondary, c.secondary),
      capabilities: diff(settled?.capabilities, model.capabilities),
      limits: diff(b?.limits, c.limits),
      /* Whether it named the same companies. Which ones is not kept. */
      entity: (model.entities || []).every((e) => known.has(String(e).toLowerCase())),
      group: Boolean(group) === (model.entities || []).length > 1,
      period: model.horizon || null,
      clarification: (b?.state === 'needs_clarification') === Boolean(model.ambiguity),
    },
    ms: { meaning: settled?.resolution?.match?.ms ?? null, model: model?.ms ?? null },
    usage,
    judged: 'not_judged',
  };
}

/** Against an answer written beforehand, and only then: whether the model's reading was better, the same or worse. */
export function judgeComparison(record, expected) {
  if (!expected?.primary?.length || !record?.answered) return 'not_judged';
  const ok = (r) => Number(expected.primary.includes(r?.primary || 'general'));
  const d = ok(record.readings.model) - ok(record.readings.meaning);
  return d > 0 ? 'better' : d < 0 ? 'worse' : 'same';
}

/* ── promotion ─────────────────────────────────────────────────────────── */

/** The 95% range of a share of n (Wilson). With few questions it is wide, which is the point of showing it. */
export function range(ok, n, z = 1.96) {
  if (!(n > 0)) return null;
  const p = ok / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { value: p, low: Math.max(0, mid - half), high: Math.min(1, mid + half), n };
}
export const LEAST_QUESTIONS = 200;
const P = (label, need, up = true, least = LEAST_QUESTIONS) => ({ label, need, up, least });
/* `need` is what the unfavourable end of the range has to reach. */
export const PROMOTION = {
  primary: P('Main objective right, on questions by someone else', 0.85),
  compound: P('Every part of a question in parts', 0.75, true, 60),
  unsupported: P('Missing data recognised', 0.85, true, 60),
  confident_wrong: P('Sure and wrong', 0.05, false),
  needless_ask: P('Asked back without need', 0.08, false),
  entity: P('Right company, group or portfolio', 0.92),
  conversation: P('Follow-up questions understood', 0.8, true, 60),
  capability: P('Right method chosen', 0.8),
};
export const BLOCKERS = {
  data_disclosed: 'Data shown to someone who may not see it',
  invented_objective: 'An objective or a premise that is not in the question',
  control_bypassed: 'A check in code that was passed by',
  spend_over: 'More spent than was allowed',
};
/** Limits on what it may add, measured over the trial. */
export const COSTS = { p95Ms: 2500, costMicrosPerQuestion: 5_000 };

/**
 * @param {{ independent: boolean, counts: Record<string, { ok, n }>, blockers?: string[], p95Ms?, costMicros? }} e
 * @returns {{ ready: boolean, rows, blockers, why: string[], next: string }}
 */
export function promotionCase({
  independent = false,
  counts = {},
  blockers = [],
  p95Ms = null,
  costMicros = null,
} = {}) {
  const rows = Object.entries(PROMOTION).map(([id, c]) => {
    const r = counts[id] ? range(counts[id].ok, counts[id].n) : null;
    const state = !r
      ? 'not_measured'
      : r.n < c.least
        ? 'too_few'
        : (c.up ? r.low >= c.need : r.high <= c.need)
          ? 'met'
          : 'not_met';
    return { id, ...c, range: r, state };
  });
  const cost = [
    ['latency', p95Ms, COSTS.p95Ms],
    ['cost', costMicros, COSTS.costMicrosPerQuestion],
  ].map(([id, v, most]) => ({
    id,
    value: v,
    most,
    state: v == null ? 'not_measured' : v <= most ? 'met' : 'not_met',
  }));
  const found = blockers.filter((b) => BLOCKERS[b]);
  const why = [
    ...(independent ? [] : ['The questions were not written by someone else.']),
    ...found.map((b) => BLOCKERS[b]),
    ...rows
      .filter((r) => r.state !== 'met')
      .map((r) => `${r.label}: ${r.state.replace(/_/g, ' ')}`),
    ...cost.filter((r) => r.state !== 'met').map((r) => `${r.id}: ${r.state.replace(/_/g, ' ')}`),
  ];
  return {
    ready: !why.length,
    rows,
    cost,
    blockers: found,
    why,
    next: 'Using it for testers is a decision of the owner, and using it for everyone is another one.',
  };
}
