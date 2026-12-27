/**
 * A portfolio answer in the shape of a research run (Dec 27 2026), so it is charged, stored,
 * reopened from history and handed to the full workspace exactly as every other run is. Pure.
 *
 * The run is PRIVATE: `private: true` keeps it out of the shared research memory, and `orgId`
 * is set only for a council fund, never for a personal portfolio read by a council member.
 */
import { PORTFOLIO_VERSION } from './answer.js';

export function runFromPayload(p, { runId, startedAt, durationMs, orgId = null }) {
  const ids = p.evidence.map((e) => e.id);
  const answered = p.status === 'ok';
  return {
    runId,
    private: true,
    orgId,
    engine: PORTFOLIO_VERSION,
    promptVersion: 'none',
    configVersion: PORTFOLIO_VERSION,
    researchQuestion: p.question,
    researchScope: {
      subject: {
        kind: 'portfolio',
        id: p.context?.source || null,
        label: p.context?.label || 'Portfolio',
      },
      domains: [{ id: 'portfolio', label: p.scenario.label }],
      depth: 'standard',
    },
    headline: p.headline,
    summary: p.summary.join(' '),
    executiveConclusion: { id: 'EC', text: p.summary.join(' '), evidenceIds: ids },
    keyFindings: [],
    analysis: [],
    limitations: p.limitations,
    confidence: null,
    quantitativeMetrics: p.metrics.map((m) => ({
      id: m.id,
      label: m.label,
      value: m.value,
      text: m.text,
    })),
    evidence: p.evidence.map((e) => ({ ...e, text: e.title, source: 'portfolio' })),
    relationships: [],
    followOnResearch: p.actions.map((a) => a.question),
    methodology: {
      plan: { tasks: [], excluded: [], scenario: p.scenario },
      evidence: { retrieved: ids.length, selected: ids.length },
      deterministic: true,
    },
    researchMetadata: {
      startedAt,
      durationMs,
      model: null,
      partial: !answered,
      trace: [],
      validation: null,
      providerErrors: [],
    },
    portfolio: p,
    answered,
  };
}
