'use client';

/**
 * AnswerFigures (Jan 2 2027): the key figures of a Sonar answer, in one strip under its summary.
 *
 * The app's own summary metrics (components/ds), so a research answer, a ping and a member of Congress show their
 * figures as Home and the Dashboard do. Nothing is drawn for a figure that is missing.
 *
 *   tiles  [{ id, label, value, sub?, tone? }]
 */
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';

export function AnswerFigures({ tiles, label = 'Key measures' }) {
  const shown = (tiles || []).filter((t) => t && t.value != null && t.value !== '');
  if (!shown.length) return null;
  return (
    <SummaryMetrics label={label} className="srb-figures">
      {shown.map((t) => (
        <SummaryMetric
          key={t.id || t.label}
          label={t.label}
          context={t.sub || null}
          tone={t.tone}
          valueClassName="srb-figure-value"
        >
          {t.value}
        </SummaryMetric>
      ))}
    </SummaryMetrics>
  );
}

export default AnswerFigures;
