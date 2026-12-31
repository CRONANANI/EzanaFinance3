/**
 * What was read from filings, stored (docs/security/sql/16_COMPANY_OUTLOOK.md). SERVER ONLY.
 *
 * The three tables may not exist yet. Then there is nothing stored, which is said, and a question reads the
 * filings itself (engine/filing-panels.js).
 */
const GONE = new Set(['42P01', 'PGRST205']);
export const notThere = (e) => GONE.has(e?.code);

/** @returns {{ there: boolean, guidance: object[], reports: object[], reads: object[] }} */
export async function storedOutlook(admin, ticker) {
  const [g, r, s] = await Promise.all([
    admin
      .from('company_guidance')
      .select(
        'metric, unit, currency, low, high, point, growth, period, basis, withdrawn, resolved, unresolved_reason, quote, accession_no, published_at, source_url',
      )
      .eq('ticker', ticker)
      .order('published_at', { ascending: false })
      .limit(200),
    admin
      .from('company_report_facts')
      .select('accession_no, form_type, filed_at, calendar, facts, source_url')
      .eq('ticker', ticker)
      .order('filed_at', { ascending: false })
      .limit(4),
    admin
      .from('company_outlook_reads')
      .select('accession_no, kind, state, filed_at')
      .eq('ticker', ticker)
      .limit(60),
  ]);
  const bad = [g, r, s].find((x) => x.error);
  if (bad) {
    if (notThere(bad.error)) return { there: false, guidance: [], reports: [], reads: [] };
    throw bad.error;
  }
  return {
    there: true,
    guidance: g.data.map(fromRow),
    reports: r.data.map((x) => ({
      accession: x.accession_no,
      form: x.form_type,
      filedAt: x.filed_at,
      calendar: x.calendar,
      facts: x.facts || [],
      url: x.source_url,
    })),
    reads: s.data,
  };
}
const num = (v) => (v == null ? null : Number(v));
const fromRow = (x) => ({
  metric: x.metric,
  unit: x.unit,
  currency: x.currency,
  low: num(x.low),
  high: num(x.high),
  point: num(x.point),
  growth: x.growth,
  period: x.period,
  basis: x.basis,
  withdrawn: x.withdrawn,
  resolved: x.resolved,
  why: x.unresolved_reason,
  quote: x.quote,
  accession: x.accession_no,
  publishedAt: String(x.published_at).slice(0, 10),
  url: x.source_url,
});
export const toGuidanceRow = (r, { ticker, cik }) => ({
  ticker,
  cik: String(cik),
  metric: r.metric,
  unit: r.unit,
  currency: r.currency,
  low: r.low,
  high: r.high,
  point: r.point,
  growth: Boolean(r.growth),
  period: r.period,
  basis: r.basis,
  withdrawn: Boolean(r.withdrawn),
  resolved: Boolean(r.resolved),
  unresolved_reason: r.why || null,
  quote: r.quote.slice(0, 700),
  accession_no: r.accession,
  published_at: r.publishedAt,
  source_url: r.url,
  extractor: r.extractor,
});

/**
 * One filing's result. A second read of the same filing changes nothing.
 * @returns {Promise<Array<{ metric, period, why }>>} rows the table refused, for the run's report
 */
export async function saveRead(admin, { ticker, cik, filing, got }) {
  const refused = [];
  if (filing.kind === 'release' && got.rows.length) {
    const rows = got.rows.map((r) => toGuidanceRow(r, { ticker, cik }));
    const save = (some) =>
      admin.from('company_guidance').upsert(some, {
        onConflict: 'accession_no,metric,period_key,basis_key,growth',
        ignoreDuplicates: true,
      });
    const { error } = await save(rows);
    /* A rule of the table refused a row (SQLSTATE class 23). The rest of the filing is still good, so
       the rows are saved one by one and the refused ones are reported. Anything else stops here. */
    if (error && !/^23/.test(error.code || '')) throw error;
    if (error)
      for (const row of rows) {
        // eslint-disable-next-line no-await-in-loop
        const { error: e } = await save([row]);
        if (e && !/^23/.test(e.code || '')) throw e;
        if (e) refused.push({ metric: row.metric, period: row.period, why: e.message });
      }
    /* Every row refused is a fault in the reading, not in one row: the filing stays unread. */
    if (refused.length && refused.length === rows.length) throw new Error(refused[0].why);
  }
  if (filing.kind === 'report' && got.state === 'read') {
    const { error } = await admin.from('company_report_facts').upsert(
      {
        accession_no: filing.accession,
        ticker,
        cik: String(cik),
        form_type: filing.form,
        filed_at: filing.filedAt,
        calendar: got.calendar,
        facts: got.facts,
        version: got.version,
        source_url: got.url,
      },
      { onConflict: 'accession_no' },
    );
    if (error) throw error;
  }
  /* Last, so a filing whose figures did not save is read again. */
  const { error } = await admin.from('company_outlook_reads').upsert(
    {
      accession_no: filing.accession,
      ticker,
      kind: filing.kind,
      state: got.state,
      filed_at: filing.filedAt,
      kept: filing.kind === 'release' ? got.rows.length - refused.length : got.facts.length,
      read_at: new Date().toISOString(),
    },
    { onConflict: 'accession_no' },
  );
  if (error) throw error;
  return refused;
}
