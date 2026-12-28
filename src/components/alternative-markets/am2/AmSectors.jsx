'use client';

import { Card, cx, k } from '@/components/dashboard/kit';
import { ContributionBars } from '@/components/charts/ContributionBars';
import { fmtSignedPct } from '@/lib/dashboard/derive';

/** Commodities only: each group's average 24 hour change, worked out from the table's rows. */
export function AmSectors({ groups }) {
  return (
    <Card title="Sector performance">
      <div className="am2-sectors">
        <ContributionBars
          label="Average 24 hour change by commodity group"
          rows={groups.map((g) => ({
            key: g.id,
            label: g.label,
            value: g.average,
            valueText: fmtSignedPct(g.average),
            detail: `${g.up} of ${g.count} rose. Best: ${g.best.name} ${fmtSignedPct(g.best.chg24h)}`,
          }))}
        />
      </div>
      <p className={cx(k.note, 'am2-foot')}>
        Simple average of the 24h changes in each group, from the illustrative figures here.
      </p>
    </Card>
  );
}
