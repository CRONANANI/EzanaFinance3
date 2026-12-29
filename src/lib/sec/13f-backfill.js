/**
 * 13F historical backfill helpers (Nov 2026). Shared by the holdings parser and the
 * backfill driver (/api/cron/sec-13f-backfill). Pure functions; no I/O.
 */

const QUARTER_END = /^\d{4}-(03-31|06-30|09-30|12-31)$/;

/** Validated ?periods= list (quarter ends, not in the future, at most four, newest first), or null. */
export function explicitPeriods(raw, now = new Date()) {
  if (!raw) return null;
  const today = now.toISOString().slice(0, 10);
  const list = [
    ...new Set(
      String(raw)
        .split(',')
        .map((p) => p.trim())
        .filter((p) => QUARTER_END.test(p) && p <= today),
    ),
  ]
    .sort()
    .reverse()
    .slice(0, 4);
  return list.length ? list : null;
}

/** tableEntryTotal and tableValueTotal from a 13F cover page. */
export function parseDeclaredTotals(xml) {
  const num = (tag) => {
    const m = new RegExp(`<(?:\\w+:)?${tag}>\\s*([\\d.,]+)\\s*<`, 'i').exec(String(xml || ''));
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  };
  return { entries: num('tableEntryTotal'), value: num('tableValueTotal') };
}

/** Every calendar day from `from` to `to` inclusive, as YYYY-MM-DD. */
export function daysBetween(from, to) {
  const out = [];
  const end = new Date(`${to}T00:00:00Z`);
  for (let d = new Date(`${from}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/**
 * The filing days to search for one quarter's 13Fs: from the day after the quarter ends to
 * the 45-day deadline plus a grace month for late filers, capped at `today`. Amendments
 * filed later are caught by the rolling ingest.
 */
export function filingWindow(period, today = new Date().toISOString().slice(0, 10)) {
  const end = new Date(`${period}T00:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() + 1);
  const last = new Date(end);
  last.setUTCDate(last.getUTCDate() + 75);
  const to = last.toISOString().slice(0, 10) < today ? last.toISOString().slice(0, 10) : today;
  return daysBetween(start.toISOString().slice(0, 10), to);
}

const tagText = (xml, tag) => {
  const m = new RegExp(`<(?:\\w+:)?${tag}>\\s*([^<]*?)\\s*<`, 'i').exec(String(xml || ''));
  return m ? m[1].trim() : null;
};

const reportTypeOf = (s) => {
  const t = String(s || '').toUpperCase();
  return /NOTICE/.test(t)
    ? 'notice'
    : /COMBINATION/.test(t)
      ? 'combination'
      : /HOLDINGS/.test(t)
        ? 'holdings'
        : null;
};

/* ── what became of one filing (docs/security/sql/15_FILING_STATES.md) ── */

export const PARSE_MAX_ATTEMPTS = 6;
/* Hours before the next try, by how many there have been. */
const WAIT_HOURS = [0, 3, 12, 24, 72, 168];
/** States nothing more is done about. */
export const PARSE_DONE = new Set(['holdings', 'empty', 'notice', 'failed']);

/**
 * The state of one 13F filing after it was read, or after reading it failed.
 *
 * Empty only when the filing itself says so: its cover declares no entries, or it is a holdings report whose
 * table was read and declares none. A table with no rows and a cover that declares some is unreadable, not
 * empty. A document that could not be fetched is neither.
 *
 * @param {{ cover?: object|null, rows?: number, table?: 'read'|'missing'|'unavailable'|'text', attempts?: number }} q
 *   table  what became of the information table; 'text' is the pre-2013 text table, which is not supported
 * @returns {{ parse_state, parse_reason, parse_attempts, parse_next_at, report_type }}
 */
export function parseOutcome({ cover = null, rows = 0, table, attempts = 0 }, now = new Date()) {
  const tried = attempts + 1;
  const as = (parse_state, parse_reason = null) => ({
    parse_state,
    parse_reason,
    parse_attempts: tried,
    parse_next_at: null,
    report_type: cover?.reportType || null,
  });
  const again = (reason) => {
    if (tried >= PARSE_MAX_ATTEMPTS) return as('failed', reason);
    const wait = WAIT_HOURS[Math.min(tried, WAIT_HOURS.length - 1)];
    return {
      ...as('retry', reason),
      parse_next_at: new Date(now.getTime() + wait * 36e5).toISOString(),
    };
  };
  if (rows > 0) {
    /* Stored all the same: which quarter may use it is decided by the quarter's own check. */
    return as('holdings', cover?.entries != null && cover.entries !== rows ? 'rows_differ' : null);
  }
  if (cover?.reportType === 'notice') return as('notice', 'reported_by_other_managers');
  if (table === 'unavailable') return again('unavailable');
  if (cover?.entries === 0) return as('empty', 'declared_none');
  if (table === 'text') return as('failed', 'unsupported');
  if (table === 'missing') return again('no_table');
  return again(cover?.entries > 0 ? 'unreadable' : 'no_rows');
}

/**
 * The parts of a 13F cover page the backfill needs: the declared row count and value, whether
 * it is an amendment, and if so which kind. 'RESTATEMENT' replaces the original; 'NEW
 * HOLDINGS' adds rows to it (titans_13f_filing_set depends on telling them apart).
 */
export function parseCover(xml) {
  const totals = parseDeclaredTotals(xml);
  const type = tagText(xml, 'amendmentType');
  const isAmendment = /^(true|y|yes|1)$/i.test(tagText(xml, 'isAmendment') || '');
  const norm = type ? type.toUpperCase().replace(/\s+/g, ' ') : null;
  return {
    ...totals,
    isAmendment,
    reportType: reportTypeOf(tagText(xml, 'reportType')),
    amendmentType: norm === 'RESTATEMENT' || norm === 'NEW HOLDINGS' ? norm : null,
  };
}

/**
 * 13F-HR and 13F-HR/A filings for the given report periods from one filer's EDGAR
 * submissions JSON (data.sec.gov/submissions/CIK##########.json), as sec_filings rows.
 * The submissions feed lists every filing with its report date, unlike full-text search.
 */
export function submissionsRows(json, periods, urls) {
  const recent = json?.filings?.recent;
  if (!recent || !Array.isArray(recent.accessionNumber)) return [];
  const want = new Set(periods);
  const cik = String(json.cik || '')
    .replace(/\D/g, '')
    .padStart(10, '0');
  const name = String(json.name || '').trim() || 'Unknown filer';
  const out = [];
  for (let i = 0; i < recent.accessionNumber.length; i += 1) {
    const form = String(recent.form?.[i] || '');
    if (form !== '13F-HR' && form !== '13F-HR/A') continue;
    const period = String(recent.reportDate?.[i] || '').slice(0, 10);
    if (!want.has(period)) continue;
    const accessionNo = recent.accessionNumber[i];
    const doc =
      String(recent.primaryDocument?.[i] || '')
        .split('/')
        .pop() || null;
    const { indexUrl, primaryDocUrl } = urls({ accessionNo, cik, primaryDoc: doc });
    out.push({
      accession_no: accessionNo,
      form_type: form,
      form_family: 'institutional',
      cik,
      filer_name: name,
      ticker: null,
      filed_at: recent.filingDate?.[i] || null,
      period_of_report: period,
      primary_doc_url: primaryDocUrl,
      index_url: indexUrl,
    });
  }
  return out.filter((r) => r.filed_at);
}
