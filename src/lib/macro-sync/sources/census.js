/**
 * U.S. Census Bureau retail sales (MARTS), keyless official file (Dec 4 2026).
 *
 * census-marts  https://www.census.gov/econ_getzippedfile/?programCode=MARTS
 *               Zip with MARTS-mf.csv: monthly retail and food services sales, U.S. total,
 *               millions of current dollars, seasonally adjusted and not, Jan 1992 on.
 *               Parsed by src/lib/census-retail/marts.js. All 21 published categories on
 *               both adjustment bases are written (MARTS.SM:{code}:{SA|NSA}).
 *
 * The time-series API (api.census.gov/data/timeseries/eits/marts) needs a key: a keyless
 * data query redirects to /data/missing_key.html. The file does not.
 *
 * Runs through the shared engine (checkpointed, upserted on source,series_key,period, so a
 * re-run or a revision overwrites a month in place and never duplicates it). A failed
 * download throws before anything is written, so the last good observations stay. The
 * file is re-read daily (refreshAfterDays: 1); Census publishes MARTS once a month.
 * After a good batch the file's own metadata (release timestamp, notes, latest month) is
 * stored in dataset_snapshots under `census:marts:meta` for the page.
 */
import {
  FILE_URL,
  SOURCE_ID,
  TOTAL_CODE,
  parseMarts,
  readZip,
  toMacroRows,
  latestPeriod,
} from '../../census-retail/marts.js';

const TIMEOUT_MS = 30000;
const UA = 'Mozilla/5.0 (compatible; EzanaFinanceDataSync/1.0; +https://ezana.world)';
/* A full file has about 17,500 sales observations; a much smaller one is not trusted. */
const MIN_SALES_OBSERVATIONS = 5000;

let lastMeta = null;

function retryable(message) {
  const e = new Error(message);
  e.retryable = true;
  return e;
}

/** One bounded download: 30 s timeout, one retry on timeout, 429 or 5xx. */
export async function downloadMarts({
  fetchImpl = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try {
      res = await fetchImpl(FILE_URL, {
        headers: { 'User-Agent': UA, Accept: 'application/zip, application/octet-stream, */*' },
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      last = retryable(
        e?.name === 'TimeoutError' || e?.name === 'AbortError'
          ? 'census.gov: request timed out'
          : `census.gov: ${e?.message || 'network error'}`,
      );
      if (attempt === 0) {
        await sleep(2000);
        continue;
      }
      throw last;
    }
    if (res.status === 429 || res.status >= 500) {
      last = retryable(`${res.status} from www.census.gov`);
      if (attempt === 0) {
        const ra = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 10000) : 3000);
        continue;
      }
      throw last;
    }
    if (!res.ok) throw new Error(`census.gov: HTTP ${res.status}`);
    const finalUrl = res.url || FILE_URL;
    if (/missing_key|\.html(\?|$)/i.test(finalUrl)) {
      throw new Error(`census.gov redirected to a page instead of data (${finalUrl})`);
    }
    if (/text\/html/i.test(res.headers.get('content-type') || '')) {
      throw new Error('census.gov returned an HTML page instead of the data file');
    }
    const len = Number(res.headers.get('content-length'));
    if (Number.isFinite(len) && len > 8 * 1024 * 1024) {
      throw new Error(`census.gov file too large (${len} bytes)`);
    }
    return Buffer.from(await res.arrayBuffer());
  }
  throw last;
}

/** Zip bytes -> validated parse. Exported for tests. */
export function parseMartsZip(buf) {
  const files = readZip(buf);
  const csv = files.get('MARTS-mf.csv');
  if (!csv) throw new Error('Census zip has no MARTS-mf.csv');
  return parseMarts(csv.toString('utf8'));
}

export const censusMarts = {
  source: SOURCE_ID,
  minIntervalMs: 1000,
  refreshAfterDays: 1,
  attribution: 'U.S. Census Bureau, Advance Monthly Retail Trade Survey (public domain)',
  buildBatches() {
    return [{ label: 'MARTS machine-readable file' }];
  },
  async fetchBatch(_batch, _fetchWithRetry, opts = {}) {
    const parsed = parseMartsZip(await downloadMarts(opts));
    const min = opts.minObservations ?? MIN_SALES_OBSERVATIONS; // tests use a trimmed file
    if (parsed.stats.sales < min) {
      throw new Error(`Census file has only ${parsed.stats.sales} sales observations; not written`);
    }
    const latest = latestPeriod(parsed.observations, TOTAL_CODE, 'SA');
    if (!latest) throw new Error('Census file has no seasonally adjusted total series');
    lastMeta = {
      releasedRaw: parsed.releasedRaw,
      releaseDate: parsed.releaseDate,
      advancePeriod: latest,
      notes: parsed.notes,
      stats: parsed.stats,
      categories: parsed.categories,
      fetchedAt: new Date().toISOString(),
    };
    return toMacroRows(parsed);
  },
  async afterBatch(db) {
    if (!lastMeta) return;
    const { error } = await db.from('dataset_snapshots').upsert({
      key: 'census:marts:meta',
      payload: lastMeta,
      build_ms: 0,
      built_at: lastMeta.fetchedAt,
      source_max_updated_at: lastMeta.releaseDate ? `${lastMeta.releaseDate}T00:00:00Z` : null,
    });
    if (error) throw new Error(`dataset_snapshots (census meta): ${error.message}`);
    try {
      const { revalidateTag } = await import('next/cache');
      revalidateTag('census-retail', { expire: 0 });
    } catch {
      /* outside a request scope (backfill script) */
    }
  },
};
