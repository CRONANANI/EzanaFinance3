/**
 * Economic series for the portfolio analysis and for sensitivity questions about one company, kept for
 * twelve hours. A series that could not be read is an error and is not kept.
 */
import { unstable_cache } from 'next/cache';
import { fredObservations } from '@/lib/eyes/fred';

export const getMacroCached = unstable_cache(
  async (id, from) => {
    const rows = (await fredObservations(id, from)).filter((o) => o.value != null);
    if (!rows.length) throw new Error(`no observations for ${id}`);
    return rows;
  },
  ['sonar-portfolio-macro-v1'],
  { revalidate: 12 * 3600 },
);
