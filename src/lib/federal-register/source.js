/**
 * Federal Register API reads for /datasets/agency-rulings (Dec 4 2026).
 * Server only. Keyless, official API: GET /api/v1/documents.json.
 *
 * Two bounded queries (see QUERY_GROUPS in ./normalize.js), each at most
 * MAX_PAGES pages of PER_PAGE results, for the last WINDOW_DAYS days. The whole
 * normalized dataset is cached for 30 minutes under the `federal-register` tag,
 * so a page view never triggers an upstream request by itself. If a refresh
 * fails after a good load, the last good dataset keeps being served; a first
 * load that fails throws and the page shows an error, never invented rows.
 */
import 'server-only';
import { unstable_cache } from 'next/cache';
import { API_BASE, FIELDS, QUERY_GROUPS, WINDOW_DAYS, buildDataset } from './normalize';

const PER_PAGE = 1000;
const MAX_PAGES = 3;
const TIMEOUT_MS = 15000;
export const REVALIDATE_SECONDS = 1800;

const utcDay = (offset = 0) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

export function buildQuery(group, since, page = 1) {
  const p = new URLSearchParams();
  p.set('per_page', String(PER_PAGE));
  p.set('page', String(page));
  p.set('order', 'newest');
  p.set('conditions[publication_date][gte]', since);
  for (const t of group.types) p.append('conditions[type][]', t);
  for (const a of group.agencies) p.append('conditions[agencies][]', a);
  for (const f of FIELDS) p.append('fields[]', f);
  return `${API_BASE}/documents.json?${p.toString()}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One request: 15s timeout, one retry on timeout, 429 or 5xx. Validates the schema. */
async function getJson(url) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'EzanaFinance/1.0 (https://ezana.world)',
        },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (res.status === 429 || res.status >= 500) {
        const after = Number(res.headers.get('retry-after'));
        lastError = new Error(`Federal Register HTTP ${res.status}`);
        if (attempt === 0) {
          await sleep(Number.isFinite(after) && after > 0 ? Math.min(after * 1000, 5000) : 1500);
          continue;
        }
        throw lastError;
      }
      if (!res.ok) throw new Error(`Federal Register HTTP ${res.status}`);
      let body;
      try {
        body = await res.json();
      } catch {
        throw new Error('Federal Register returned invalid JSON');
      }
      if (!body || !Array.isArray(body.results) || !Number.isFinite(body.count)) {
        // An empty window comes back as { count: 0 } with no results array.
        if (body && body.count === 0) return { count: 0, results: [], total_pages: 0 };
        throw new Error('Unexpected Federal Register response schema');
      }
      return body;
    } catch (e) {
      lastError = e?.name === 'AbortError' ? new Error('Federal Register request timed out') : e;
      if (attempt === 0 && e?.name === 'AbortError') {
        await sleep(1500);
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

/** All pages of one group, within the page budget. Reports whether it is complete. */
async function fetchGroup(group, since) {
  const results = [];
  let count = 0;
  let pages = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    // eslint-disable-next-line no-await-in-loop
    const body = await getJson(buildQuery(group, since, page));
    pages += 1;
    count = body.count;
    results.push(...body.results);
    if (results.length >= count || !body.results.length || page >= (body.total_pages || 1)) break;
  }
  return {
    results,
    meta: {
      id: group.id,
      types: group.types,
      agencies: group.agencies.length,
      reported: count,
      fetched: results.length,
      pages,
      complete: results.length >= count,
    },
  };
}

async function load() {
  const since = utcDay(-WINDOW_DAYS);
  const until = utcDay(0);
  const groups = await Promise.all(QUERY_GROUPS.map((g) => fetchGroup(g, since)));
  return buildDataset(
    groups.flatMap((g) => g.results),
    { since, until, fetchedAt: new Date().toISOString(), groups: groups.map((g) => g.meta) },
  );
}

export const getFederalRegister = unstable_cache(load, ['federal-register-v1'], {
  revalidate: REVALIDATE_SECONDS,
  tags: ['federal-register'],
});

/** One document's source abstract and reasons, from the same cached dataset. */
export async function getFederalRegisterDocument(id) {
  const data = await getFederalRegister();
  return data.documents.find((d) => d.id === id) || null;
}
