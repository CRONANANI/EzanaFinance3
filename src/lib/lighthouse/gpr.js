/**
 * Geopolitical Risk (Caldara and Iacoviello) read service for
 * /datasets/geopolitical-risk (Dec 2026). SERVER ONLY.
 *
 * Unlike lighthouseLatest() (store.js), which returns [] on any failure and
 * which other pages still use unchanged, this service returns a typed result
 * so the page can tell the four cases apart:
 *
 *   status 'ok'       every series read
 *   status 'partial'  the global and country indexes read, but the threats
 *                     and acts sub-indexes did not (the page still renders)
 *   status 'empty'    the reads worked and nothing is loaded
 *   status 'error'    a read failed; `error` says which
 *
 * Sources (both written by the macro-sync GPR job, weekly):
 *   lighthouse_observations  source 'gpr': GPR (WLD) and GPRC (44 countries),
 *                            monthly from 1985
 *   macro_series_values      GPR.GPRT:WLD and GPR.GPRA:WLD, monthly from 1985
 *
 * The global index and the country indexes are on different scales: the
 * global GPR is scaled so its 1985 to 2019 average is 100; a country index
 * is the share of articles (in percent) that discuss geopolitical tensions
 * and name the country. They are never put on one axis.
 *
 * The whole history is about 23,600 numbers, read in parallel pages and
 * cached for six hours (tag 'gpr'). Failures are not cached: the cached
 * function throws and the wrapper turns the throw into status 'error'.
 */
import { unstable_cache } from 'next/cache';
import { getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';
import { summarizeCountry, summarizeGlobal } from './gpr-model';

export const GPR_TAG = 'gpr';
const PAGE = 1000;

async function readAllObservations(admin) {
  const head = await admin
    .from('lighthouse_observations')
    .select('period', { count: 'exact', head: true })
    .eq('source', 'gpr')
    .in('indicator', ['GPR', 'GPRC']);
  if (head.error) throw new Error(`observations count: ${head.error.message}`);
  const total = head.count || 0;
  if (!total) return [];
  const pages = Math.ceil(total / PAGE);
  if (pages > 60) throw new Error(`observations: unexpected size ${total}`);
  const parts = await Promise.all(
    Array.from({ length: pages }, (_, p) =>
      admin
        .from('lighthouse_observations')
        .select('indicator, ref_area, ref_area_name, period, value, synced_at')
        .eq('source', 'gpr')
        .in('indicator', ['GPR', 'GPRC'])
        .order('indicator', { ascending: true })
        .order('ref_area', { ascending: true })
        .order('period', { ascending: true })
        .range(p * PAGE, p * PAGE + PAGE - 1),
    ),
  );
  const rows = [];
  for (const r of parts) {
    if (r.error) throw new Error(`observations: ${r.error.message}`);
    rows.push(...(r.data || []));
  }
  return rows;
}

async function readSubIndexes(admin) {
  const res = await Promise.all(
    ['GPR.GPRT:WLD', 'GPR.GPRA:WLD'].map((key) =>
      admin
        .from('macro_series_values')
        .select('series_key, period, value')
        .eq('series_key', key)
        .order('period', { ascending: true })
        .limit(2000),
    ),
  );
  for (const r of res) if (r.error) throw new Error(r.error.message);
  return { GPRT: res[0].data || [], GPRA: res[1].data || [] };
}

async function build() {
  const admin = getAdminClient();
  const obs = await readAllObservations(admin);
  let sub = null;
  let subError = null;
  try {
    sub = await readSubIndexes(admin);
  } catch (e) {
    subError = e?.message || String(e);
  }

  if (!obs.length) {
    return { status: 'empty', error: null };
  }

  /* One month axis for everything: every month from the first to the last
     period on record. A month with no value stays null (never filled). */
  const periods = obs.map((o) => String(o.period).slice(0, 7)).sort();
  const first = periods[0];
  const last = periods[periods.length - 1];
  const months = [];
  for (let [y, m] = first.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= last;) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  const at = new Map(months.map((m, i) => [m, i]));
  const blank = () => new Array(months.length).fill(null);

  const globalGpr = blank();
  const countries = new Map();
  let syncedAt = '';
  let duplicates = 0;
  for (const o of obs) {
    const i = at.get(String(o.period).slice(0, 7));
    const v = o.value == null ? null : Number(o.value);
    if (o.synced_at && o.synced_at > syncedAt) syncedAt = o.synced_at;
    if (o.indicator === 'GPR') {
      if (globalGpr[i] != null) duplicates += 1;
      globalGpr[i] = Number.isFinite(v) ? v : null;
      continue;
    }
    if (!countries.has(o.ref_area)) {
      countries.set(o.ref_area, {
        iso3: o.ref_area,
        name: o.ref_area_name || o.ref_area,
        values: blank(),
      });
    }
    const c = countries.get(o.ref_area);
    if (c.values[i] != null) duplicates += 1;
    c.values[i] = Number.isFinite(v) ? v : null;
  }

  const subSeries = (rows) => {
    const out = blank();
    for (const r of rows || []) {
      const i = at.get(String(r.period).slice(0, 7));
      if (i == null) continue;
      const v = Number(r.value);
      out[i] = Number.isFinite(v) ? v : null;
    }
    return out;
  };
  const threats = sub ? subSeries(sub.GPRT) : null;
  const acts = sub ? subSeries(sub.GPRA) : null;

  return {
    status: subError ? 'partial' : 'ok',
    error: subError ? `Threats and acts sub-indexes: ${subError}` : null,
    months,
    syncedAt: syncedAt || null,
    duplicates,
    global: summarizeGlobal(months, globalGpr, threats, acts),
    countries: [...countries.values()]
      .map((c) => summarizeCountry(months, c))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

const cached = unstable_cache(build, ['gpr-bundle-v1'], { revalidate: 21600, tags: [GPR_TAG] });

/** The whole Geopolitical Risk bundle, with an explicit status. */
export async function getGprBundle() {
  if (process.env.NODE_ENV !== 'production' && process.env.GPR_DEV_FIXTURES === '1') {
    const { devGprBundle } = await import('./dev/gpr-fixture.js');
    return devGprBundle();
  }
  if (!isServerSupabaseConfigured()) {
    return { status: 'error', error: 'The database is not configured on this server.' };
  }
  try {
    return await cached();
  } catch (e) {
    console.error('[gpr] read failed:', e?.message || e);
    return { status: 'error', error: 'The geopolitical risk index could not be read.' };
  }
}
