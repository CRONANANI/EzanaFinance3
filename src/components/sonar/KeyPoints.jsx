'use client';

/**
 * KeyPoints (Jan 2 2027): what an answer found, as a card beside the charts.
 *
 * The desk summary is the answer in a sentence or two. Anything else the writer found used to be a list inside
 * it, which pushed the first chart off the screen and was then said again under "Key findings". It is one card now,
 * shown only when the board has no findings of its own.
 */
import { useId } from 'react';
import { Cited } from './SonarDeskSummary';
import { takeawayStatus } from '@/lib/sonar/desk-summary';

export function KeyPoints({ items, title = 'Key findings', className = '' }) {
  const id = useId();
  if (!items || items.length < 2) return null;
  return (
    <section className={`skp ${className}`.trim()} aria-labelledby={id}>
      <h2 id={id} className="srb-chart-title cpr-eyebrow">
        {title}
      </h2>
      <ul>
        {items.map((t) => (
          <li key={t} data-status={takeawayStatus(t)}>
            <Cited text={t} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default KeyPoints;
