'use client';

/**
 * AnswerFigures (Jan 2 2027): the key figures of a Sonar answer, in one strip under its summary.
 *
 * The app's own summary metrics (components/ds), so a research answer, a ping and a member of Congress show their
 * figures as Home and the Dashboard do. Nothing is drawn for a figure that is missing.
 *
 * Four figures or more turn towards the middle of the strip (owner, Jan 2 2027): the first is set to the right, the
 * last to the left, and those between are centred, each with its label, value, unit and date on one line of sight.
 *
 *   tiles  [{ id, label, value, per?, sub?, tone? }]   `per` is the unit, set small beside the value
 */
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';

export function AnswerFigures({ tiles, label = 'Key measures' }) {
  const shown = (tiles || []).filter((t) => t && t.value != null && t.value !== '');
  if (!shown.length) return null;
  return (
    <SummaryMetrics label={label} className={`srb-figures is-${Math.min(shown.length, 6)}`}>
      {shown.map((t) => (
        <SummaryMetric
          key={t.id || t.label}
          label={t.label}
          context={t.sub || null}
          tone={t.tone}
          valueClassName="srb-figure-value"
        >
          {t.value}
          {t.per ? <small>{t.per}</small> : null}
        </SummaryMetric>
      ))}
    </SummaryMetrics>
  );
}

export default AnswerFigures;
