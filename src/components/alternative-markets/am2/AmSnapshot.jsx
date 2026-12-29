'use client';

import { Card, cx, k } from '@/components/dashboard/kit';
import { AmPct } from './AmPct';

/** Label, value and (where the data has one) a change, one per line. */
export function FactRows({ rows }) {
  return (
    <dl className={cx(k.facts, 'am2-facts')}>
      {rows.map((r) => (
        <div key={r.label}>
          <dt className={k.factLabel}>
            {r.icon ? <i className={`bi ${r.icon}`} aria-hidden="true" /> : null}
            {r.label}
          </dt>
          <dd>
            {r.value}
            {r.tag ? <span className="am2-tag">{r.tag}</span> : null}
            {r.change !== undefined ? <AmPct ch={r.change} /> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Market snapshot: only figures the page's sample data carries or that follow from it. */
export function AmSnapshot({ rows, note }) {
  return (
    <Card title="Market snapshot">
      <FactRows rows={rows} />
      <p className={cx(k.note, 'am2-foot')}>{note}</p>
    </Card>
  );
}
