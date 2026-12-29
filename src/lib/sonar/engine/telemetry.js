/**
 * Sonar research engine: structured telemetry and feedback (Sections 9.1, 9.2).
 *
 * A research run writes:
 *   sonar_research_runs    one row per run (linked to the sonar_queries
 *                          ledger row that charged it): the spec, the plan,
 *                          the report, evidence decisions, validation stats,
 *                          model, prompt and config versions, timings, status
 *   sonar_research_events  one row per pipeline leg (name, ok, ms, note)
 *
 * Feedback lands in sonar_research_feedback with status 'pending_review':
 * it is a signal for investigation, never a direct change to retrieval or
 * models. Recalibration reads only reviewed feedback (status 'accepted').
 *
 * No raw IP is ever stored (salted hash only, as the ledger does). Writes are
 * bounded and never fail a run.
 */

const MAX_JSON = 200_000;
/** The 6.6 model snapshot to keep with a run (small: spec, ids and engine version only). */
export function modelSnapshotOf(valuation) {
  const m = valuation?.modelling;
  const snap = m?.dcf?.snapshot;
  if (!snap?.spec) return null;
  return {
    id: snap.id,
    factsId: snap.factsId,
    assumptionsId: snap.assumptionsId,
    engineVersion: m.engineVersion || null,
    spec: snap.spec,
  };
}

const clip = (o) => {
  const s = JSON.stringify(o ?? null);
  return s.length > MAX_JSON ? { truncated: true, size: s.length } : o;
};

/** Over the limit, the dashboard is dropped before the written answer is. */
const clipReport = ({ dashboard, ...r }) =>
  dashboard && JSON.stringify({ ...r, dashboard }).length <= MAX_JSON
    ? { ...r, dashboard }
    : clip(r);

/**
 * Org runs (Nov 2026) also keep org_id and the folded research state
 * (`snapshot`), so the analyst can save the run as an org report. Until the
 * columns exist the row is written without them. Resolves
 * { snapshotStored } so the route only offers Save when it can work.
 */
export async function recordRun(
  admin,
  run,
  {
    queryId = null,
    userId = null,
    ipHash = null,
    status = 'complete',
    orgId = null,
    snapshot = null,
    /* Dec 28 2026: the answer's dashboard (presentation/stored-dashboard.js), so it reopens as it
       was without a rerun. */
    dashboard = null,
    /* Nov 13 (research workspace): what the run was asked with. Never an attached file's
       contents, only its name. */
    controls = null,
    parentRunId = null,
    attachmentName = null,
    /* Which execution of the submission made this (model-ledger.js). The database refuses an older one. */
    execution = null,
  } = {},
) {
  if (!admin || !run?.runId) return { snapshotStored: false };
  const m = run.researchMetadata || {};
  const row = {
    id: run.runId,
    query_id: queryId,
    user_id: userId,
    ip_hash: ipHash,
    status,
    engine_version: run.engine,
    prompt_version: run.promptVersion,
    config_version: run.configVersion,
    model: m.model || null,
    question: String(run.researchQuestion || '').slice(0, 500),
    primary_domain: run.researchScope?.domains?.[0]?.id || null,
    domains: run.researchScope?.domains || [],
    subject: run.researchScope?.subject || null,
    depth: run.researchScope?.depth || null,
    /* Nov 28 2026: the canonical intent summary (signature, family, measure; never the
       query text) and why the written analysis is missing, kept with the plan so the
       existing column carries them without a migration. */
    plan: clip({
      ...(run.methodology?.plan || {}),
      canonicalIntent: run.canonicalIntent || null,
      writer: {
        failure: run.writerFailure || null,
        truncated: Boolean(run.writerTruncated),
        reused: run.reusedFrom || null,
        /* Sonar 6.4 hardening: evidence contract counts (no figures). */
        evidenceContract: run.evidenceContract || null,
      },
      /* Nov 28 2026: model routing telemetry for the Profile D canary (per role outcome,
         served model, fallbacks, cost). */
      models: {
        profile: m.modelProfile || null,
        crossDomain: m.crossDomain ?? null,
        outcomes: m.outcomes || null,
        roles: (m.roleOutcomes || []).slice(0, 16),
        usage: m.modelUsage || null,
      },
    }),
    evidence_decisions: clip(run.methodology?.evidence),
    report: clipReport({
      headline: run.headline || null,
      summary: run.summary || null,
      executiveConclusion: run.executiveConclusion,
      keyFindings: run.keyFindings,
      analysis: run.analysis,
      takeaways: run.takeaways,
      followOnResearch: run.followOnResearch,
      limitations: run.limitations,
      confidence: run.confidence,
      /* Sonar 6.3: why the stated confidence was lowered, for production audit. */
      confidenceAudit: run.confidenceAudit || null,
      metrics: run.quantitativeMetrics,
      evidence: run.evidence,
      /* Sonar 6.6 QA: the frozen model snapshot (spec, ids, engine version), so a follow-up
         such as "change WACC to 10%" reruns from the same facts and assumptions. */
      modelSnapshot: modelSnapshotOf(run.valuation),
      /* Dec 27 2026: a portfolio answer's calculated payload (the owner's row only), so it
         reopens in the full workspace without being calculated again. */
      ...(run.portfolio ? { portfolio: run.portfolio } : {}),
      ...(dashboard ? { dashboard } : {}),
      /* Whose this answer is (data-scope.js), so anything built on it stays as private. */
      dataScope: run.dataScope || null,
    }),
    validation: m.validation,
    deterministic: Boolean(run.methodology?.deterministic),
    partial: Boolean(m.partial),
    duration_ms: m.durationMs ?? null,
    phase1_ms: m.phase1Ms ?? null,
    provider_errors: m.providerErrors || [],
  };
  if (orgId) row.org_id = orgId;
  if (orgId && snapshot) row.snapshot = snapshot;
  if (controls && typeof controls === 'object') row.controls = controls;
  if (parentRunId) row.parent_run_id = parentRunId;
  if (attachmentName) row.attachment_name = String(attachmentName).slice(0, 120);
  if (execution) row.execution = execution;
  let snapshotStored = Boolean(row.snapshot);
  let { error } = await admin.from('sonar_research_runs').upsert(row, { onConflict: 'id' });
  /* SQL 11 is not there yet, so no execution can be newer. */
  if (
    error &&
    'execution' in row &&
    ['42703', 'PGRST204'].includes(error.code) &&
    /execution/.test(error.message || '')
  ) {
    delete row.execution;
    ({ error } = await admin.from('sonar_research_runs').upsert(row, { onConflict: 'id' }));
  }
  /* The controls column is not migrated yet: keep the run without it. */
  if (
    error &&
    'controls' in row &&
    ['42703', 'PGRST204'].includes(error.code) &&
    /controls/.test(error.message || '')
  ) {
    /* Never the link to the earlier run or the file's name: those say who may read this one. */
    delete row.controls;
    ({ error } = await admin.from('sonar_research_runs').upsert(row, { onConflict: 'id' }));
  }
  /* A run the database refuses (a council's kept as personal, a follow-up to someone else's work)
     is not stored at all: never in a weaker form. */
  if (error) {
    snapshotStored = false;
    console.warn('[sonar-engine] run telemetry failed', error.message);
  }
  const events = (m.trace || []).map((t, i) => ({
    run_id: run.runId,
    seq: i,
    leg: t.leg,
    ok: t.ok,
    ms: t.ms,
    note: t.note ? String(t.note).slice(0, 200) : null,
  }));
  if (events.length) {
    const { error: e2 } = await admin.from('sonar_research_events').insert(events);
    if (e2) console.warn('[sonar-engine] event telemetry failed', e2.message);
  }
  /* The evidence graph across runs: every observed or inferred relationship
     with its evidence ids, so later research can traverse it. */
  const rels = (run.relationships || []).slice(0, 300).map((r) => ({
    run_id: run.runId,
    rel_key: r.id.slice(0, 500),
    rel_type: r.type,
    source_node: r.source.id,
    source_label: r.source.label,
    target_node: r.target.id,
    target_label: r.target.label,
    evidence_ids: r.evidenceIds || [],
    period: r.period || null,
    confidence: r.confidence,
    status: r.status,
    note: r.note,
  }));
  if (rels.length) {
    const { error: e3 } = await admin
      .from('sonar_research_relationships')
      .upsert(rels, { onConflict: 'run_id,rel_key', ignoreDuplicates: true });
    if (e3) console.warn('[sonar-engine] relationship telemetry failed', e3.message);
  }
  return { snapshotStored };
}

export const FEEDBACK_KINDS = [
  'helpful',
  'incomplete',
  'incorrect_finding',
  'irrelevant_source',
  'outdated_evidence',
  'missing_relationship',
  'incorrect_calculation',
  'insufficient_depth',
  /* Phase VIII (docs/security/sql/21). */
  'misunderstood',
  'too_detailed',
  'unhelpful_chart',
  'other',
];

/** Validate a feedback body. Returns the clean row or an error string. */
export function cleanFeedback(body) {
  const runId = String(body?.runId || '');
  if (!/^[0-9a-f-]{36}$/i.test(runId)) return { error: 'Unknown research run.' };
  const kind = String(body?.kind || '');
  if (!FEEDBACK_KINDS.includes(kind)) return { error: 'Unknown feedback type.' };
  const findingId = body?.findingId ? String(body.findingId).slice(0, 60) : null;
  const evidenceId = body?.evidenceId ? String(body.evidenceId).slice(0, 60) : null;
  const note = body?.note
    ? String(body.note)
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .slice(0, 1000)
    : null;
  return { row: { run_id: runId, kind, finding_id: findingId, evidence_id: evidenceId, note } };
}
