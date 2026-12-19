/**
 * Complete, bounded reads through PostgREST.
 *
 * Supabase caps one select at the project's max-rows setting (1,000 here; see
 * the notes in oecd-store.js and sync-house-bq). Asking for `.limit(40000)`
 * still returns at most 1,000 rows, silently. The Empire matrix read asked
 * for 40,000 raw rows in year order and so kept only the OLDEST ~1,000 of
 * 7,220: its "latest value" per country was mostly 2019 to 2020.
 *
 * readAllRows() asks for the exact row count first, then reads fixed-size
 * pages with bounded concurrency over a caller-supplied STABLE order (a
 * unique key), and checks that the pages add up to the count. It throws
 * rather than return a partial result:
 *   - a page fails                    -> EmpireReadError('page_failed')
 *   - the total exceeds `maxRows`     -> EmpireReadError('too_many_rows')
 *   - pages do not add up to count    -> EmpireReadError('incomplete')
 *     (rows written mid-read; the caller retries or degrades)
 *
 * `build(query)` receives a fresh `.from(table).select(columns, opts)` builder
 * and must add the filters and the stable `.order()` calls; it is called once
 * for the count and once per page.
 */

export class EmpireReadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'EmpireReadError';
    this.code = code;
  }
}

const DEFAULT_PAGE = 1000;

export async function readAllRows(
  supabase,
  table,
  columns,
  build,
  { pageSize = DEFAULT_PAGE, maxRows = 60000, concurrency = 6 } = {},
) {
  const head = await build(supabase.from(table).select(columns, { count: 'exact', head: true }));
  if (head.error) throw new EmpireReadError('count_failed', `${table}: ${head.error.message}`);
  const total = Number(head.count ?? 0);
  if (!Number.isFinite(total) || total < 0)
    throw new EmpireReadError('count_failed', `${table}: no row count`);
  if (total > maxRows)
    throw new EmpireReadError(
      'too_many_rows',
      `${table}: ${total} rows exceeds the ${maxRows}-row bound for this read`,
    );
  if (total === 0) return [];

  const pages = Math.ceil(total / pageSize);
  const out = new Array(pages);
  let next = 0;
  async function worker() {
    while (next < pages) {
      const i = next;
      next += 1;
      const from = i * pageSize;
      const to = Math.min(total, from + pageSize) - 1;
      // eslint-disable-next-line no-await-in-loop
      const res = await build(supabase.from(table).select(columns)).range(from, to);
      if (res.error) throw new EmpireReadError('page_failed', `${table}: ${res.error.message}`);
      out[i] = res.data ?? [];
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, pages) }, worker));
  const rows = out.flat();
  if (rows.length !== total)
    throw new EmpireReadError(
      'incomplete',
      `${table}: read ${rows.length} of ${total} rows (data changed during the read)`,
    );
  return rows;
}
