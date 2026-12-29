/**
 * Reads what readiness/state.js decides from (Phase VI-B, Dec 28 2026). SERVER ONLY.
 *
 * It uses the job records Ezana already keeps (ingest_runs, ingest_progress, sec_13f_backfill_quarters) and two
 * one-row reads by date for each dataset. The result is shared for ten minutes. A read that fails or runs out
 * of time leaves that dataset "not checked".
 */
import { cacheGet, cacheSet } from '../engine/cache';
import { DATASET } from './contracts.js';

const GONE = new Set(['42P01', 'PGRST205']);
const KEEP = 600;
const within = (p, ms) => {
  let t;
  return Promise.race([
    Promise.resolve(p).catch(() => null),
    new Promise((r) => {
      t = setTimeout(() => r(null), ms);
    }),
  ]).finally(() => clearTimeout(t));
};
const edge = (admin, c, ascending) =>
  admin
    .from(c.table)
    .select([c.date, c.stamp].filter(Boolean).join(', '))
    .not(c.date, 'is', null)
    .order(c.date, { ascending })
    .limit(1);
/* A fiscal year is not a day. It ends on September 30. */
const asDay = (v) =>
  typeof v === 'number'
    ? `${v}-09-30`
    : v == null
      ? null
      : String(v).length === 7
        ? `${v}-01`
        : String(v);

async function factsOf(admin, c) {
  const [newest, oldest, runs, progress, quarters] = await Promise.all([
    c.table ? edge(admin, c, false) : { data: [] },
    c.table ? edge(admin, c, true) : { data: [] },
    c.jobs.length
      ? admin
          .from('ingest_runs')
          .select('source, status, started_at, finished_at')
          .in('source', c.jobs)
          .order('started_at', { ascending: false })
          .limit(12)
      : { data: [] },
    c.backfills.length
      ? admin
          .from('ingest_progress')
          .select('job, status, detail, updated_at')
          .in('job', c.backfills)
      : { data: [] },
    c.quarters
      ? admin
          .from('sec_13f_backfill_quarters')
          .select('period, status, completeness')
          .order('period', { ascending: false })
          .limit(12)
      : { data: [] },
  ]);
  if (newest.error && GONE.has(newest.error.code)) return { checked: true, exists: false };
  if (newest.error || progress.error) return { checked: false };
  return {
    checked: true,
    exists: true,
    latest: asDay(newest.data?.[0]?.[c.date]),
    stored: c.stamp ? newest.data?.[0]?.[c.stamp] || null : null,
    earliest: oldest.error ? null : asDay(oldest.data?.[0]?.[c.date]),
    /* A run still going says nothing yet. */
    runs: (runs.data || []).filter((r) => !['running', 'skipped'].includes(r.status)),
    progress: Object.fromEntries(
      (progress.data || []).map((r) => [
        r.job,
        {
          status: r.status,
          detail: { requested: r.detail?.requested, finished: r.detail?.finished },
        },
      ]),
    ),
    quarters: quarters.data || [],
  };
}

/** @returns {Promise<Record<string, object>>} facts by dataset id, `{ checked: false }` where unread */
export async function readFacts(admin, ids, { ms = 1500 } = {}) {
  const out = await Promise.all(
    ids.map(async (id) => {
      const c = DATASET[id];
      const key = `readiness:v1:${id}`;
      const hit = await within(cacheGet(key), ms);
      if (hit) return [id, hit];
      const f = (await within(factsOf(admin, c), ms)) || { checked: false };
      if (f.checked) await within(cacheSet(key, f, KEEP), 300);
      return [id, f];
    }),
  );
  return Object.fromEntries(out);
}
