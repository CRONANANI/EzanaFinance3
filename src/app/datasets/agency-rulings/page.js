import { timed } from '@/lib/perf/timed';
import { toListRow } from '@/lib/federal-register/normalize';
import { getFederalRegister } from '@/lib/federal-register/source';
import AgencyRulingsClient from './AgencyRulingsClient';

/**
 * Government Agency Rulings & Decisions (Regulatory Winds). Server component.
 * Real Federal Register documents (keyless official API), read through a
 * 30-minute server cache; a page view never calls the provider by itself.
 * Abstracts load per document from /api/datasets/agency-rulings/:id. No
 * sample rows: if the source cannot be read the page says so.
 */
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Government agency rulings and decisions | Ezana',
  description:
    'Federal Register rules, proposed rules and notices from financial, health, technology, energy and transportation regulators, classified by sector with the reason shown.',
};

export default async function Page() {
  let data = null;
  let error = false;
  try {
    const ds = await timed('/datasets/agency-rulings', getFederalRegister, 'getFederalRegister')();
    data = { ...ds, documents: ds.documents.map(toListRow) };
  } catch (e) {
    console.error('[agency-rulings] federal register:', e?.message || e);
    error = true;
  }
  return <AgencyRulingsClient data={data} error={error} />;
}
