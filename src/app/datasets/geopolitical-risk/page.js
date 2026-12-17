import { timed } from '@/lib/perf/timed';
import { getGprBundle } from '@/lib/lighthouse/gpr';
import GeoRiskClient from './GeoRiskClient';

/**
 * Geopolitical Risk Indices (Dec 2026 redesign). The Caldara and Iacoviello
 * index: the global index with its threats and acts sub-indexes since 1985,
 * and 44 country indexes, each compared with its own history.
 *
 * The read service returns an explicit status (ok, partial, empty, error),
 * so a failed read is never shown as "no data". The client gets the full
 * global history and the last ten years of each country; a country's full
 * history since 1985 loads from /api/datasets/gpr when its panel asks.
 */
export const dynamic = 'force-dynamic';

const CLIENT_MONTHS = 120;

export default async function GeopoliticalRiskPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const bundle = await timed('/datasets/geopolitical-risk', getGprBundle, 'getGprBundle')();
  const ok = bundle.status === 'ok' || bundle.status === 'partial';
  const months = ok ? bundle.months : [];
  const cut = Math.max(0, months.length - CLIENT_MONTHS);
  const countries = ok
    ? bundle.countries.map(({ values, ...c }) => ({ ...c, recent: values.slice(cut) }))
    : [];
  const initialCountry =
    typeof sp.country === 'string' && /^[A-Z]{3}$/.test(sp.country) ? sp.country : null;
  const initialEvent =
    typeof sp.event === 'string' && /^\d{4}-\d{2}$/.test(sp.event) ? sp.event : null;

  return (
    <GeoRiskClient
      status={bundle.status}
      error={bundle.error || null}
      months={months}
      recentFrom={cut}
      syncedAt={ok ? bundle.syncedAt : null}
      global={ok ? bundle.global : null}
      countries={countries}
      initialCountry={initialCountry}
      initialEvent={initialEvent}
    />
  );
}
