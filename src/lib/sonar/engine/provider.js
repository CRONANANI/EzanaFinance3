/**
 * One read from the market-data provider, with what happened to it (Dec 31 2026). SERVER ONLY.
 *
 * Every Sonar reader used to get `null` for a refused plan, a rate limit, a slow answer and a company the
 * provider does not know, and an empty answer was kept for six hours, so a company that had just listed stayed
 * unknown all day. Now each read has an outcome, only a passing failure is tried again (once, after a short
 * random wait), and a miss is kept for a much shorter time than an answer.
 *
 * The key is in the request only: never in a log, a cache key, an outcome or an error.
 */
import { providerParams } from '@/lib/sonar/share-class';
import { fetchWithTimeout } from '@/lib/http/fetch-json';
import { getFmpKey } from '@/lib/fmp/upcoming-events';
import { cacheGet, cacheSet } from './cache';

const BASE = 'https://financialmodelingprep.com/stable';
const KEEP = { ok: 6 * 3600, empty: 900, plan: 3600 };

/** ok, empty (no record for this company), key, plan, limited, upstream, malformed, timeout, network */
export function outcomeOf(status, data) {
  if (status === 401) return 'key';
  if (status === 402 || status === 403) return 'plan';
  if (status === 429) return 'limited';
  if (status >= 500) return 'upstream';
  if (status === 404) return 'empty';
  if (status < 200 || status >= 300) return 'malformed';
  if (data == null || typeof data !== 'object') return 'malformed';
  /* A refusal the provider sends with status 200. */
  if (!Array.isArray(data) && data['Error Message'])
    return /limit/i.test(data['Error Message']) ? 'limited' : 'plan';
  return (Array.isArray(data) ? data.length : Object.keys(data).length) ? 'ok' : 'empty';
}
const PASSING = new Set(['limited', 'upstream', 'network']);
const wait = (ms) =>
  new Promise((r) => {
    setTimeout(r, ms);
  });

async function once(path, params, key, ms) {
  try {
    const qs = new URLSearchParams({ ...providerParams(params), apikey: key }).toString();
    const res = await fetchWithTimeout(`${BASE}/${path}?${qs}`, { cache: 'no-store' }, ms);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { outcome: outcomeOf(res.status, data), status: res.status, data };
  } catch (e) {
    return {
      outcome: /abort|timeout/i.test(`${e?.name} ${e?.message}`) ? 'timeout' : 'network',
      status: null,
      data: null,
    };
  }
}

/** @returns {Promise<{ outcome, status, data, cached }>} data only when the outcome is ok or empty */
export async function readProvider(path, params, ms, { fresh = false } = {}) {
  const key = getFmpKey();
  if (!key) return { outcome: 'key', status: null, data: null, cached: false };
  const cacheKey = `fmp:${path}:${JSON.stringify(params)}`;
  const missKey = `${cacheKey}:miss`;
  if (!fresh) {
    const hit = await cacheGet(cacheKey);
    if (hit !== undefined) return { outcome: 'ok', status: 200, data: hit, cached: true };
    const miss = await cacheGet(missKey);
    if (miss) return { ...miss, cached: true };
  }
  const started = Date.now();
  let out = await once(path, params, key, ms);
  const left = ms - (Date.now() - started);
  if (PASSING.has(out.outcome) && left > 700) {
    await wait(150 + Math.random() * 250);
    out = await once(path, params, key, left - 400);
  }
  const keep = KEEP[out.outcome];
  const good = out.outcome === 'ok' || out.outcome === 'empty';
  const result = { outcome: out.outcome, status: out.status, data: good ? out.data : null };
  if (out.outcome === 'ok') await cacheSet(cacheKey, out.data, keep);
  else if (keep) await cacheSet(missKey, result, keep);
  return { ...result, cached: false };
}
