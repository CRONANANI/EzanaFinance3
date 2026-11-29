'use client';

/**
 * SonarCompositionInspector (Sonar 6.7, Nov 29 2026): development-only view of why the
 * dashboard composer chose each card. Never shown in production builds unless
 * NEXT_PUBLIC_SONAR_INSPECTOR=1. It lists the research intent, the analytical tasks, every
 * selected card with its span and reason, and every rejected candidate with its rejection code.
 */
import { useState } from 'react';
import { REJECTION_LABELS } from '@/lib/sonar/dashboard/grammar';
import { measureBoard } from '@/lib/sonar/dashboard/visibility';

/* Nov 29 2026: what the reader can actually see, measured from the DOM on demand. */
function VisibilityAudit({ spec }) {
  const [rows, setRows] = useState(null);
  const run = (e) => {
    const root = e.currentTarget.closest('.srb');
    setRows(measureBoard(root, spec));
  };
  return (
    <div className="sdash-visibility">
      <button type="button" className="sdash-visibility-run" onClick={run}>
        Measure card visibility
      </button>
      {rows ? (
        <table className="sdash-inspector-table">
          <caption>Card visibility (mounted, open, nonzero size, chart data)</caption>
          <thead>
            <tr>
              <th scope="col">Card</th>
              <th scope="col">Size</th>
              <th scope="col">Visible</th>
              <th scope="col">Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} data-visible={r.visible ? 'yes' : 'no'}>
                <td>{r.id}</td>
                <td>{r.width != null ? `${r.width} x ${r.height}` : 'n/a'}</td>
                <td>{r.visible ? 'yes' : 'no'}</td>
                <td>{r.reason.replace(/_/g, ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

export const inspectorEnabled = () =>
  process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_SONAR_INSPECTOR === '1';

const COVERAGE_REASON = {
  missing_data: 'No candidate: the research returned no data or no adapter for it',
  relevance_scoring: 'A candidate was rejected by relevance, redundancy or the card budget',
  invalid_visualization: 'The data failed the visualization grammar',
  card_registry_gap: 'No registered card type for it',
  renderer_failure: 'Selected but not rendered',
};

export function SonarCompositionInspector({
  spec,
  validation,
  plannerDropped = [],
  coverage = null,
}) {
  if (!spec || !inspectorEnabled()) return null;
  return (
    <details className="sdash-inspector">
      <summary>
        Composition inspector: {spec.researchIntentLabel} ({spec.cards.length} cards,{' '}
        {spec.rejected.length} rejected){validation && !validation.ok ? ', spec invalid' : ''}
        {coverage?.requested?.length
          ? `, ${coverage.requested.length - coverage.missing}/${coverage.requested.length} requested dimensions covered`
          : ''}
      </summary>
      <VisibilityAudit spec={spec} />
      {coverage?.requested?.length ? (
        <table className="sdash-inspector-table">
          <caption>Requested analytical dimensions</caption>
          <thead>
            <tr>
              <th scope="col">Dimension</th>
              <th scope="col">Status</th>
              <th scope="col">Cards or reason</th>
            </tr>
          </thead>
          <tbody>
            {coverage.requested.map((d) => (
              <tr key={d.id} data-status={d.status}>
                <td>{d.label}</td>
                <td>{d.status}</td>
                <td>
                  {d.status === 'covered' ? d.by.join(', ') : COVERAGE_REASON[d.reason] || d.reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <p className="sdash-inspector-line">
        Tasks: {spec.tasks.map((t) => `${t.id} (${t.weight})`).join(', ') || 'none'}. Visual budget{' '}
        {spec.budget} at {spec.depth} depth. Spec {spec.version}.
      </p>
      {validation && !validation.ok ? (
        <p className="sdash-inspector-line">Validation: {validation.errors.join('; ')}</p>
      ) : null}
      <table className="sdash-inspector-table">
        <caption>Selected, in reading order</caption>
        <thead>
          <tr>
            <th scope="col">Card</th>
            <th scope="col">Type</th>
            <th scope="col">Span</th>
            <th scope="col">Score</th>
            <th scope="col">Reason</th>
          </tr>
        </thead>
        <tbody>
          {spec.cards.map((c) => (
            <tr key={c.id}>
              <td>{c.title || c.id}</td>
              <td>{c.representation ? `${c.type}: ${c.representation}` : c.type}</td>
              <td>
                {c.span.wide}/12, {c.span.mid}/6, row {c.row}
              </td>
              <td>{c.score ?? ''}</td>
              <td>{c.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="sdash-inspector-table">
        <caption>Rejected</caption>
        <thead>
          <tr>
            <th scope="col">Candidate</th>
            <th scope="col">Code</th>
            <th scope="col">Why</th>
          </tr>
        </thead>
        <tbody>
          {spec.rejected.map((r) => (
            <tr key={r.id}>
              <td>{r.title || r.id}</td>
              <td>{r.reason}</td>
              <td>{r.label}</td>
            </tr>
          ))}
          {plannerDropped.map((d) => (
            <tr key={`p-${d.id}`}>
              <td>{d.id}</td>
              <td>planner:{d.reason}</td>
              <td>{REJECTION_LABELS[d.reason] || 'dropped by the visualization planner'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
