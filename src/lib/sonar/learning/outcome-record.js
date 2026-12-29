/**
 * One research run as a record of how it went, for the reviewed learning that comes later (Phase VII-B, extended in Phase VIII,
 * Dec 29 2026).
 *
 * It holds ids, states and counts: what was asked for, what was read, what was missing, which methods ran and
 * which lessons were in force. It never holds the question, an answer, a figure, a company, a person or a list. It
 * starts as telemetry. Only a personal run on public data may be counted towards a candidate, and a candidate
 * changes nothing until a person reviews and approves a lesson (sonar-learning/README.md). Pure.
 *
 * Everything here was observed. None of it says that the answer was good: a run that finished may be wrong, and
 * one that named a gap may be right. `quality` says who judged it, and nobody has until a person or a benchmark does.
 */
export const OUTCOME_RECORD_VERSION = 'research-outcome-v2';
export const USES = {
  telemetry: 'Kept to run the service',
  candidate: 'May be counted towards a candidate for review',
};
const ID = /^[a-z0-9][a-z0-9_.:@-]{0,90}$/i;
const ids = (xs) =>
  [...new Set((xs || []).filter((x) => typeof x === 'string' && ID.test(x)))].slice(0, 24);
const count = (xs) => {
  const out = {};
  for (const x of xs) if (ID.test(String(x))) out[x] = (out[x] || 0) + 1;
  return out;
};
const n = (x) => (Number.isInteger(x) && x >= 0 ? x : null);

/** Decided when the run is stored, because only then is it known what the run was made from. */
export const learningUse = (scope) => (scope === 'public' ? 'candidate' : 'telemetry');

/**
 * @param {{ plan, outcome, forward?, scope?: string|null }} x
 *   `scope`: data-scope.js classifyRun().scope. Anything but `public`, or none, stays telemetry
 */
export function researchRecord({
  plan = {},
  outcome = {},
  forward = null,
  group = null,
  scope = null,
}) {
  const reading = plan.brief?.reading || {};
  const studies = (forward?.studies || []).map((s) => ({
    id: s.id,
    status: s.status,
    version: s.version || null,
  }));
  const sources = Object.entries(outcome.sources || {}).filter(([k]) => ID.test(k));
  return {
    version: OUTCOME_RECORD_VERSION,
    use: learningUse(scope),
    quality: 'not_judged',
    objective: ids([reading.primary])[0] || null,
    intent: {
      stage: ids([reading.resolution?.stage])[0] || null,
      open: ids([reading.resolution?.uncertainty?.kind || reading.resolution?.open])[0] || null,
    },
    parts: (outcome.parts || [])
      .filter((p) => ID.test(String(p?.objective)) && ID.test(String(p?.state)))
      .slice(0, 8)
      .map(({ objective, state }) => ({ objective, state })),
    depth: ids([plan.depth])[0] || null,
    capabilities: ids(reading.capabilities),
    evidence: {
      planned: ids((plan.tasks || []).map((t) => t.source)),
      read: ids(sources.filter(([, v]) => v === 'read').map(([k]) => k)),
      empty: ids(sources.filter(([, v]) => v === 'empty').map(([k]) => k)),
      failed: ids(sources.filter(([, v]) => ['failed', 'skipped'].includes(v)).map(([k]) => k)),
    },
    gaps: ids(outcome.gaps),
    unsupported: ids(outcome.unsupported),
    /* Left out by the reader's plan. A right answer to them, and not a weakness. */
    restricted: ids(
      (outcome.rounds || [])
        .flatMap((r) => r.blocked || [])
        .filter((b) => /entitle|plan/.test(String(b.reason)))
        .map((b) => b.source),
    ),
    /* What the evidence did to each reading, as counts by state. */
    hypotheses: count((outcome.hypotheses || []).map((h) => h?.status)),
    corrections: ids(outcome.corrections),
    clarified: Boolean(outcome.asked),
    /* How sure the reading was (semantic/interpretation.js), and what each part could rest on. */
    interpretation: ids([outcome.interpretation])[0] || null,
    established: (outcome.established || [])
      .filter((p) => ID.test(String(p?.about)) && ID.test(String(p?.state)))
      .slice(0, 8)
      .map(({ about, state }) => ({ about, state })),
    entity: { cohort: ids([outcome.cohort])[0] || null, unlike: ids(outcome.unlike) },
    methods: studies.filter((s) => ID.test(s.id)),
    calculation: {
      failed: n(forward?.problems?.length) ?? 0,
      refused: n(forward?.refused?.length) ?? 0,
    },
    readiness: outcome.readiness || null,
    /* How much of a group was read, and of what kind. Whose list it was, and who is on it, is not kept. */
    coverage: forward?.group
      ? {
          kind: ids([forward.group.kind])[0] || null,
          read: n(forward.group.read),
          eligible: n(forward.group.eligible),
          unread: ids(forward.group.unread),
        }
      : null,
    presentation: {
      cut: Boolean(plan.writer?.truncated),
      noText: ids([plan.writer?.failure])[0] || null,
    },
    lessons: ids(
      (plan.learning?.lessons || []).map((l) => (l?.version ? `${l.id}@${l.version}` : l?.id || l)),
    ),
  };
}

const COMPLETION = new Set(['complete', 'partial', 'failed']);
/**
 * What is known only when the run is stored: whose it was, whether it finished, what was drawn and how long it took.
 * @returns {object} the same record, completed
 */
export function closeRecord(
  record,
  { scope = null, status = null, dashboard = null, ms = null } = {},
) {
  if (!record) return record;
  const d = dashboard?.dashboard || dashboard || {};
  record.use = learningUse(scope);
  record.completion = COMPLETION.has(status) ? status : null;
  record.ms = n(Math.round(ms));
  record.presentation = {
    ...record.presentation,
    components: ids(
      [d.primary, d.kpis, ...(d.secondary || []), ...(d.library || [])].map(
        (c) => c?.kind || c?.type || c?.id,
      ),
    ),
    notDrawn: Array.isArray(d.notDrawn) ? d.notDrawn.length : 0,
  };
  return record;
}
