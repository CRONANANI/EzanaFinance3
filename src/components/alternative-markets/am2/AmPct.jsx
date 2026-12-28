'use client';

import { Signed, k } from '@/components/dashboard/kit';
import { fmtSignedPct } from '@/lib/dashboard/derive';

/** A signed percent change, coloured by its sign. A missing value reads N/A, never zero. */
export function AmPct({ ch }) {
  if (typeof ch !== 'number' || !Number.isFinite(ch)) return <span className={k.muted}>N/A</span>;
  return <Signed value={ch}>{fmtSignedPct(ch)}</Signed>;
}
