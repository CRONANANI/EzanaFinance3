/**
 * Supporting research data for the Global Empire Lighthouse page. SERVER ONLY.
 * Reads the stores the dataset pages already use (OECD rollups, World Bank and
 * GPR observations, the OFAC list) and adds no pipeline of its own. Each loader
 * resolves { status: 'ok' | 'empty' | 'error', ... } so a failed read is never
 * shown as "no data".
 */
import { unstable_cache } from 'next/cache';
import { getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';
import {
  OECD_AGGREGATE_AREAS,
  OECD_CURATED_SERIES,
  OECD_CURATED_SLUGS,
  PROJECTION_FROM_YEAR,
} from '@/lib/oecd-curated';
import { WB_BY_ID, WB_MOVE_IDS } from '@/lib/lighthouse/indicators';
import { HUB_QUERIES } from '@/lib/datasets/hub-queries';
import { getDatasetSummary } from '@/lib/datasets/hub-data';
import { getGprBundle } from '@/lib/lighthouse/gpr';
import { readAllRows } from './paged-read';
import { buildMovers, pairsFromHistory } from './movers-model';

const yearOf = (p) => Number(String(p || '').slice(0, 4));

/* Failures throw inside the cache (so they are not stored) and are caught here. */
const guard = (name, fn) => async () => {
  if (!isServerSupabaseConfigured()) return { status: 'error' };
  try {
    return await fn();
  } catch (e) {
    console.warn(`[empire-page] ${name}:`, e?.message || e);
    return { status: 'error' };
  }
};

/* ── macro movers ──────────────────────────────────────────────────────── */

async function loadMovers() {
  const admin = getAdminClient();
  const [oecd, wb, hist] = await Promise.all([
    admin.rpc('oecd_latest_observations', { p_slugs: OECD_CURATED_SLUGS }),
    admin.rpc('lighthouse_latest', { p_source: 'worldbank', p_indicators: WB_MOVE_IDS }),
    readAllRows(
      admin,
      'lighthouse_observations',
      'indicator, ref_area, ref_area_name, period, value',
      (q) =>
        q
          .eq('source', 'worldbank')
          .in('indicator', WB_MOVE_IDS)
          .not('value', 'is', null)
          .order('indicator')
          .order('ref_area')
          .order('period'),
      { maxRows: 40000 },
    ),
  ]);
  if (oecd.error) throw new Error(`oecd: ${oecd.error.message}`);
  if (wb.error) throw new Error(`world bank: ${wb.error.message}`);

  const oecdRows = (oecd.data || []).filter((o) => !OECD_AGGREGATE_AREAS.includes(o.ref_area));
  const oecdSets = OECD_CURATED_SERIES.map((s) =>
    buildMovers({
      id: s.slug,
      label: s.label,
      unit: s.unitLabel,
      pairs: oecdRows
        .filter((o) => o.ezana_slug === s.slug)
        .map((o) => ({
          iso: o.ref_area,
          name: o.ref_area_name,
          y0: o.prior_year,
          v0: o.prior_value,
          y1: o.latest_year,
          v1: o.latest_value,
        })),
    }),
  )
    .filter((m) => m.available.length)
    .map((m) => {
      const withQuery = (r) => ({ ...r, query: HUB_QUERIES.oecdSeries(m.id, r.iso) });
      return {
        ...m,
        comparable: m.comparable.map(withQuery),
        available: m.available.map(withQuery),
      };
    });

  const wbSets = WB_MOVE_IDS.map((id) => {
    const obs = hist
      .filter((o) => o.indicator === id)
      .map((o) => ({
        iso: o.ref_area,
        name: o.ref_area_name,
        year: yearOf(o.period),
        value: Number(o.value),
      }));
    return buildMovers({
      id,
      label: WB_BY_ID[id].label,
      unit: WB_BY_ID[id].unit,
      pairs: (wb.data || [])
        .filter((o) => o.indicator === id)
        .map((o) => ({
          iso: o.ref_area,
          name: o.ref_area_name,
          y0: yearOf(o.prior_period),
          v0: o.prior_value,
          y1: yearOf(o.latest_period),
          v1: o.latest_value,
        })),
      history: pairsFromHistory(obs),
    });
  }).filter((m) => m.available.length);

  if (!oecdSets.length && !wbSets.length) return { status: 'empty' };
  return { status: 'ok', oecd: oecdSets, worldbank: wbSets, projectionFrom: PROJECTION_FROM_YEAR };
}
export const getMacroMovers = guard(
  'movers',
  unstable_cache(loadMovers, ['empire-page-movers-v1'], { revalidate: 21600, tags: ['hubs'] }),
);

/* ── geopolitical risk ─────────────────────────────────────────────────── */

export const getCountryRisk = guard('risk', async () => {
  const b = await getGprBundle();
  if (b.status === 'error' || b.status === 'empty') return { status: b.status };
  return {
    status: 'ok',
    syncedAt: b.syncedAt,
    countries: b.countries.map(({ values, ...c }) => ({
      iso: c.iso3,
      name: c.name,
      month: c.month,
      latest: c.latest,
      prior: c.prior,
      change: c.change,
      vsOwn: c.vsOwn,
      recent: values.slice(-24),
    })),
  };
});

/* ── sanctions: by OFAC's publication date, not Ezana's load date ───────── */

const SANCTIONS_ROWS = 100;

async function loadDesignations() {
  const admin = getAdminClient();
  const dates = await admin
    .from('sanctions_listing_dates')
    .select('ent_num, listed_on')
    .not('listed_on', 'is', null)
    .order('listed_on', { ascending: false })
    .order('ent_num', { ascending: false })
    .limit(SANCTIONS_ROWS);
  if (dates.error) throw new Error(`listing dates: ${dates.error.message}`);
  const ids = (dates.data || []).map((d) => d.ent_num);
  if (!ids.length) return { status: 'empty' };
  const entries = await admin
    .from('sanctions_entries')
    .select('ent_num, name, entry_type, programs, countries, first_seen')
    .in('ent_num', ids)
    .is('removed_on', null);
  if (entries.error) throw new Error(`entries: ${entries.error.message}`);
  const by = new Map((entries.data || []).map((e) => [e.ent_num, e]));
  const rows = (dates.data || [])
    .filter((d) => by.has(d.ent_num))
    .map((d) => {
      const e = by.get(d.ent_num);
      return {
        id: e.ent_num,
        name: e.name,
        type: e.entry_type || null,
        programs: e.programs || [],
        countries: e.countries || [],
        listedOn: d.listed_on,
        firstSeen: e.first_seen,
      };
    });
  return rows.length ? { status: 'ok', rows } : { status: 'empty' };
}
export const getLatestDesignations = guard(
  'sanctions',
  unstable_cache(loadDesignations, ['empire-page-sdn-v1'], { revalidate: 3600, tags: ['hubs'] }),
);

/* ── connected datasets ────────────────────────────────────────────────── */

const STALE_DAYS = 45;

/** One dataset's connection state from its own summary read. */
export async function getDatasetConnection(item) {
  let s = null;
  try {
    s = await getDatasetSummary(item.label);
  } catch {
    s = { error: true };
  }
  const base = { label: item.label, href: item.href, source: item.source, about: item.description };
  if (s?.error) return { ...base, status: 'unavailable' };
  const has = s && !s.empty;
  if (!has) return { ...base, status: item.live === true ? 'awaiting' : 'off' };
  const age = s.freshest ? (Date.now() - Date.parse(s.freshest)) / 86400000 : null;
  /* OECD reports the end of its latest observation year, not a load date, so
     its age says nothing about whether the feed is stale. */
  const isLoadDate = item.label !== 'OECD Macro Data';
  return {
    ...base,
    status: isLoadDate && age != null && age > STALE_DAYS ? 'stale' : 'connected',
    records: s.records ?? null,
    loaded: isLoadDate ? (s.freshest ?? null) : null,
    numbers: s.numbers || [],
  };
}
