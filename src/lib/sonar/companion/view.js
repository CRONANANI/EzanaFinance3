/**
 * Sonar Companion: one normalized view of a research result for every presentation mode
 * (Nov 28 2026).
 *
 * The compact widget, the sidebar and the full Sonar workspace all read the same result.
 * viewFromResearch() normalizes a research stream state (or a stored run); viewFromCouncil()
 * normalizes a council answer. The modes differ only in how much they show (limits), never in
 * the values: a metric in the compact card is the same object, formatted by the same
 * function, as in the sidebar and the full report.
 *
 * Pure and client-safe; unit-tested in scripts/check-sonar-companion.mjs.
 */
import { readable } from '../research-state.js';
import { formatFigure } from '@/lib/sonar/presentation/contracts';

export const MODE_LIMITS = {
  compact: { findings: 4, metrics: 6, visuals: 2, citations: 12 },
  sidebar: { findings: 8, metrics: 8, visuals: 4, citations: 24 },
  full: { findings: Infinity, metrics: Infinity, visuals: Infinity, citations: Infinity },
};

/* The evidence event carries { retrieved, selected: [...] }; a stored run may carry a list. */
const evidenceList = (ev) =>
  (Array.isArray(ev)
    ? ev
    : Array.isArray(ev?.selected)
      ? ev.selected
      : Array.isArray(ev?.items)
        ? ev.items
        : []
  ).filter((e) => e && (e.id || e.title));

const fmtMetric = (m) => ({
  id: m.id || m.label,
  label: m.label,
  value: m.value ?? null,
  unit: m.unit || null,
  text: formatFigure(m.value, m.unit),
  /* The figure's own period and method, when the analysis states them. */
  period: m.period?.label || (typeof m.period === 'string' ? m.period : null),
  method: m.method || null,
});

const subjectOf = (s) =>
  s?.label || s?.id ? { kind: s.kind || null, id: s.id || null, label: s.label || s.id } : null;

/* The writer cites as [S3] and [M:pe]; the widget lists its sources below the answer. */
const plain = (t) =>
  String(t || '')
    .replace(/\s*\[(?:S\d+|M:[^\],]+)(?:,\s*(?:S\d+|M:[^\],]+))*\]/g, '')
    .trim();

export function viewFromResearch(given) {
  if (!given) return null;
  const state = readable(given);
  const report = state.report || state.draft?.report || null;
  const run = state.run || null;
  const brief = state.plan?.plan?.brief || run?.methodology?.plan?.brief || null;
  const conclusion = report?.executiveConclusion?.text || run?.summary || report?.summary || null;
  return {
    kind: 'research',
    status: state.status,
    stage: state.stage || null,
    runId: state.runId || state.plan?.runId || null,
    question: state.plan?.spec?.question || null,
    headline: run?.headline || report?.headline || null,
    summary: conclusion,
    /* The written step was down and the report lists records only (engine methodology). */
    degraded: Boolean(
      report?.deterministic ||
      report?.methodology?.deterministic ||
      run?.methodology?.deterministic,
    ),
    findings: (report?.keyFindings || [])
      .map((f) => ({
        id: f.id,
        title: f.title || null,
        text: f.explanation || f.text || f.claim || '',
        comparison: f.comparison || null,
        implication: f.implication || null,
        caveat: f.caveat || null,
        markers: f.markers || f.evidenceIds || [],
      }))
      .filter((f) => f.text),
    metrics: (state.analysis?.metrics || []).map(fmtMetric),
    visuals: state.analysis?.visualizations || [],
    /* Dec 27 2026: what the plan read the question as, whom it is about, and the technical
       panel; the widget's layout follows them (presentation/answer-dashboard.js). */
    method: brief?.intent || null,
    /* Every part of a two-part question, so each gets its own chart. */
    objectives: [
      ...new Set([brief?.intent, ...(brief?.also || []), ...(brief?.reading?.secondary || [])]),
    ].filter(Boolean),
    /* The views of the capabilities the plan combined (engine/compose-plan.js). */
    views: brief?.capabilities?.views || [],
    subject: subjectOf(
      state.plan?.subject || state.plan?.spec?.subject || run?.researchScope?.subject,
    ),
    /* The records each source brought back (presentation/panel-components.js draws them). */
    panels: state.panels || null,
    /* The writer's longer notes and its short takeaways, which the widget used to leave out. */
    analysis: [
      report?.summary && plain(report.summary) !== plain(conclusion) ? report.summary : null,
      ...(report?.analysis || []).map((a) => (typeof a === 'string' ? a : a?.text)),
      ...(report?.takeaways?.length ? report.takeaways : run?.takeaways || []).map((t) =>
        typeof t === 'string' ? t : t?.text,
      ),
    ]
      .filter(Boolean)
      .map(plain)
      .filter((t, i, a) => t && a.indexOf(t) === i),
    /* A past answer's own charts, and the datasets the reader's plan no longer covers. */
    stored: state.stored || null,
    withheld: state.withheld || [],
    askedAt: state.run?.researchMetadata?.startedAt || null,
    fromHistory: state.origin === 'history' && !state.panels?.portfolio,
    technical: state.panels?.technical?.unavailable ? null : state.panels?.technical || null,
    unavailable: state.panels?.technical?.unavailable ? state.panels.technical.reason : null,
    limitations: (report?.limitations || [])
      .map((l) => (typeof l === 'string' ? l : l?.text))
      .filter(Boolean),
    /* `related` is often an empty list, and an empty list is not "none". */
    related: (report?.related?.length ? report.related : report?.followOnResearch || [])
      .filter((q) => typeof q === 'string' && q.trim())
      .slice(0, 4),
    /* Nov 30 2026: the catalyst analysis for a "why did X move" question (catalyst-panel.js). */
    catalysts: state.panels?.catalysts || null,
    /* Dec 27 2026: the calculated portfolio answer (portfolio/answer.js). */
    portfolio: state.panels?.portfolio || null,
    citations: (evidenceList(state.evidence).length
      ? evidenceList(state.evidence)
      : evidenceList(run?.evidence)
    ).map((e) => ({
      id: e.id,
      title: e.title || e.label || e.source || 'Source',
      url: e.url || null,
    })),
    error: state.error || null,
    gated: state.status === 'gated' || state.status === 'quota',
    remaining: state.remaining ?? null,
  };
}

export function viewFromCouncil(data) {
  const r = data?.result;
  if (!r) return null;
  return {
    kind: 'council',
    status: 'done',
    runId: null,
    capability: r.capability,
    question: null,
    headline: r.desk?.headline || null,
    summary: (r.desk?.paragraphs || []).join(' ') || null,
    qualification: r.desk?.qualification || null,
    hypothetical: Boolean(r.hypothetical),
    findings: [],
    metrics: [],
    visuals: r.visuals || [],
    citations: (r.evidence || []).map((e) => ({ id: e.id, title: e.label, url: null })),
    limitations: r.limitations || [],
    proposals: r.proposals || [],
    error: null,
    gated: false,
  };
}

/** The slice a mode shows. Same objects, fewer of them. */
export function forMode(view, mode = 'compact') {
  if (!view) return null;
  const l = MODE_LIMITS[mode] || MODE_LIMITS.compact;
  return {
    ...view,
    findings: view.findings.slice(0, l.findings),
    metrics: view.metrics.slice(0, l.metrics),
    visuals: view.visuals.slice(0, l.visuals),
    citations: view.citations.slice(0, l.citations),
    more:
      view.findings.length > l.findings ||
      view.visuals.length > l.visuals ||
      view.citations.length > l.citations,
  };
}

/**
 * The full-screen handoff: a stable address for the stored run (never the report payload in
 * the URL), or the council tab for a council answer.
 */
export function fullScreenHref(view) {
  if (!view) return '/sonar';
  if (view.kind === 'council') return '/org-team-hub/sonar?tab=intelligence';
  return view.runId ? `/sonar/history/${encodeURIComponent(view.runId)}` : '/sonar';
}
