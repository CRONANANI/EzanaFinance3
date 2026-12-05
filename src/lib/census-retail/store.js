/**
 * Consumer Spending Trends reads (Dec 4 2026). Server only.
 *
 * Reads the Census MARTS observations (the 12 page categories plus the official core
 * aggregate 44W72 and 451 for the derived discretionary grouping) the macro-sync engine stored in
 * public.macro_series_values (source 'census-marts'), seasonally adjusted, for the
 * categories in CATEGORIES, plus the file metadata in dataset_snapshots
 * ('census:marts:meta'). Cached for an hour under the `census-retail` tag (the ingest
 * busts it after a good run). The browser never calls Census, and a page view never
 * triggers an ingest.
 *
 * Before the first ingest there are no rows: that reads as "not loaded yet" (empty
 * series), never as zeros.
 */
import 'server-only';
import { unstable_cache } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import {
  CPI_SERIES_KEY,
  CPI_SOURCE,
  PAGE_CODES,
  SOURCE_ID,
  parseSeriesKey,
  seriesKey,
} from './categories';

const PAGE = 1000;
const MAX_PAGES = 12;

async function loadRows(db) {
  const keys = PAGE_CODES.map((code) => seriesKey(code, 'SA'));
  const rows = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await db
      .from('macro_series_values')
      .select('series_key,period,value')
      .eq('source', SOURCE_ID)
      .in('series_key', keys)
      .order('series_key')
      .order('period')
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(`macro_series_values: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/* The stored U.S. consumer price index (context only; year-over-year comparisons). */
async function loadCpi(db) {
  const { data, error } = await db
    .from('macro_series_values')
    .select('period,value')
    .eq('source', CPI_SOURCE)
    .eq('series_key', CPI_SERIES_KEY)
    .order('period')
    .limit(1000);
  if (error) return [];
  return (data || [])
    .map((r) => ({ period: r.period, value: Number(r.value) }))
    .filter((r) => Number.isFinite(r.value));
}

/* The sync's own record: a failed refresh shows here while the last good rows stay. */
async function loadIngest(db) {
  const { data, error } = await db
    .from('macro_ingest_state')
    .select('last_error, pass_completed_at, updated_at')
    .eq('source', SOURCE_ID)
    .maybeSingle();
  if (error || !data) return null;
  return {
    lastError: data.last_error ? String(data.last_error).slice(0, 200) : null,
    passCompletedAt: data.pass_completed_at || null,
    updatedAt: data.updated_at || null,
  };
}

async function loadMeta(db) {
  const { data, error } = await db
    .from('dataset_snapshots')
    .select('payload, built_at')
    .eq('key', 'census:marts:meta')
    .maybeSingle();
  if (error || !data) return null;
  return { ...data.payload, builtAt: data.built_at };
}

async function load() {
  const db = getAdminClient();
  const [rows, meta, cpi, ingest] = await Promise.all([
    loadRows(db),
    loadMeta(db),
    loadCpi(db),
    loadIngest(db),
  ]);
  const series = Object.fromEntries(PAGE_CODES.map((code) => [code, []]));
  for (const r of rows) {
    const k = parseSeriesKey(r.series_key);
    const v = r.value == null ? null : Number(r.value);
    if (!k || k.adj !== 'SA' || !series[k.code] || !Number.isFinite(v)) continue;
    series[k.code].push({ period: r.period, value: v });
  }
  for (const code of Object.keys(series))
    series[code].sort((a, b) => a.period.localeCompare(b.period));
  return {
    series,
    meta: meta
      ? {
          releasedRaw: meta.releasedRaw || null,
          releaseDate: meta.releaseDate || null,
          advancePeriod: meta.advancePeriod || null,
          fetchedAt: meta.fetchedAt || meta.builtAt || null,
          notAvailable: meta.stats?.notAvailable ?? null,
        }
      : null,
    observations: rows.length,
    cpi,
    ingest,
  };
}

export const getConsumerSpending = unstable_cache(load, ['census-retail-v2'], {
  revalidate: 3600,
  tags: ['census-retail'],
});
