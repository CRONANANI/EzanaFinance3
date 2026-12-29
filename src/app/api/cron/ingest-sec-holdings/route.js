import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getAdminClient } from '@/lib/supabase';
import {
  secFetchText,
  getFilingIndexJson,
  find13FInfoTableUrl,
  getTickerMap,
  buildCikTickerIndex,
  edgarUrls,
  secRequestCount,
} from '@/lib/sec-edgar';
import {
  parseInfoTable,
  normalize13FValue,
  parseActivistCover,
  parseSchedule13Xml,
} from '@/lib/sec-13f-parse';
import { recentPeriods } from '@/lib/sec/quarters';
import {
  SCHEDULE13_PARSER_VERSION,
  parseSecHeader,
  buildActivistRow,
} from '@/lib/sec/schedule13-meta';
import { cronRoute } from '@/lib/cron/with-cron-lock';
import { explicitPeriods, parseCover, parseOutcome } from '@/lib/sec/13f-backfill';

/**
 * Phase 2: parse holdings for filings already in sec_filings.
 *   - 13F  -> INFORMATION TABLE XML -> sec_13f_holdings (whole-USD normalized).
 *            Only filings for recent quarters are parsed (the running quarter,
 *            the latest complete one and the one before it); late filings for
 *            old periods stay indexed in sec_filings but are not parsed.
 *            Tickers: a 13F names securities by CUSIP, so the ticker comes from
 *            sec_cusip_map (filled from OpenFIGI by /api/cron/map-cusips); a
 *            CUSIP not mapped yet stays null and apply_cusip_tickers() fills it
 *            later.
 *   - 13D/13G -> the structured XML cover (SCHEDULE 13D/13G, Dec 2024 on) or,
 *            for older text/HTML filings, the best-effort cover scrape ->
 *            sec_activist_positions. Parser v2 (Oct 2026) also stores the
 *            investor (from the cover, or for legacy filings from the SEC
 *            header's FILED BY block), Item 3 source of funds, Item 4 purpose
 *            and its keyword tags, reporting-person types, voting and
 *            dispositive power, the 13G filing rule, the group flag and the
 *            amendment number. Rows parsed by an older parser version are
 *            re-read from EDGAR, newest first, up to ?maxReparse per run.
 * Retention: holdings for quarters older than the parse window are deleted at
 * the end of each run (sec_filings rows are never deleted).
 *
 * Bounded per run so it stays within the function timeout and the SEC throttle
 * (each 13F costs two SEC requests, each 13D/13G one or two; at about 6 req/s
 * the default caps take well under a minute of SEC time). Idempotent.
 * Auth: CRON_SECRET bearer only (cronRoute).
 *   GET /api/cron/ingest-sec-holdings?max13f=40&maxActivist=40[&maxReparse=20]
 */
/* Reads the cover page once: what it declares decides what an empty table means. */
async function readCover(index, f) {
  const items = index?.directory?.item || [];
  const doc = items.find((it) => /primary_?doc\.xml$/i.test(it?.name || ''));
  if (!doc) return null;
  const { base } = edgarUrls({ accessionNo: f.accession_no, cik: f.cik });
  return parseCover(await secFetchText(`${base}/${doc.name}`));
}

/* SQL 15 may not be there yet. Then a filing has no state, and the jobs work as they did before it. */
const noColumn = (e) => ['42703', 'PGRST204'].includes(e?.code);

async function recordFiling(admin, f, cover, outcome) {
  const patch = {};
  if (!cover) cover = {};
  if (cover.entries != null) {
    patch.table_entry_total = cover.entries;
    patch.table_value_total = cover.value;
  }
  /* RESTATEMENT replaces the original; NEW HOLDINGS adds to it. The quarter's filing set
     (titans_13f_filing_set) depends on the difference. */
  if (cover.amendmentType) patch.amendment_type = cover.amendmentType;
  const whole = { ...patch, ...outcome, parsed_at: new Date().toISOString() };
  const { error } = await admin
    .from('sec_filings')
    .update(whole)
    .eq('accession_no', f.accession_no);
  if (noColumn(error) && Object.keys(patch).length)
    await admin.from('sec_filings').update(patch).eq('accession_no', f.accession_no);
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

const RUN_BUDGET_MS = 230_000;
const PROBE_BATCH = 40;
const INSERT_CHUNK = 1000;
const IN_CHUNK = 300;

/** Recent-period 13F filings that are still to be read: newest period first. A filing whose state is final
 *  (read, empty, a notice, failed) or whose next try is later does not take a place in the queue. */
async function unparsed13F(admin, periods, cap) {
  const list = [];
  let states = true;
  for (let from = 0; ; from += 1000) {
    let q = admin
      .from('sec_filings')
      .select(
        `accession_no, cik, filed_at, period_of_report${states ? ', parse_state, parse_attempts' : ''}`,
      )
      .eq('form_family', 'institutional')
      .in('period_of_report', periods);
    if (states)
      q = q
        .or('parse_state.is.null,parse_state.in.(pending,retry)')
        .or(`parse_next_at.is.null,parse_next_at.lte.${new Date().toISOString()}`);
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await q
      .order('period_of_report', { ascending: false })
      .order('filed_at', { ascending: false })
      .range(from, from + 999);
    if (states && noColumn(error)) {
      states = false;
      from = -1000;
      list.length = 0;
      continue;
    }
    if (error) throw new Error(error.message);
    list.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  /* A holdings row per filing is enough to know it is parsed. One tiny probe
     per filing (in parallel batches) instead of an in() that would return
     every holding row. */
  const out = [];
  for (let i = 0; i < list.length && out.length < cap; i += PROBE_BATCH) {
    const batch = list.slice(i, i + PROBE_BATCH);
    // eslint-disable-next-line no-await-in-loop
    const probes = await Promise.all(
      batch.map((f) =>
        admin.from('sec_13f_holdings').select('id').eq('accession_no', f.accession_no).limit(1),
      ),
    );
    const readBefore = [];
    batch.forEach((f, j) => {
      if (probes[j].error) return;
      if ((probes[j].data || []).length) readBefore.push(f.accession_no);
      else out.push(f);
    });
    /* Read before states were kept: written down once, so it is not looked at again. */
    if (states && readBefore.length)
      // eslint-disable-next-line no-await-in-loop
      await admin
        .from('sec_filings')
        .update({ parse_state: 'holdings', parse_reason: null })
        .in('accession_no', readBefore);
  }
  return out.slice(0, cap);
}

/** Activist filings, newest first, not yet in sec_activist_positions. */
async function unparsedActivist(admin, lookback, cap) {
  const { data } = await admin
    .from('sec_filings')
    .select('accession_no, cik, form_type, filed_at, primary_doc_url')
    .eq('form_family', 'activist')
    .order('filed_at', { ascending: false })
    .limit(lookback);
  const list = data || [];
  const done = new Set();
  for (let i = 0; i < list.length; i += IN_CHUNK) {
    const accs = list.slice(i, i + IN_CHUNK).map((f) => f.accession_no);
    // eslint-disable-next-line no-await-in-loop
    const { data: rows } = await admin
      .from('sec_activist_positions')
      .select('accession_no')
      .in('accession_no', accs);
    for (const r of rows || []) done.add(r.accession_no);
  }
  return list.filter((f) => !done.has(f.accession_no)).slice(0, cap);
}

/** CUSIP -> mapped ticker from sec_cusip_map. */
async function tickersFor(admin, cusips) {
  const out = new Map();
  const list = [...new Set(cusips.filter(Boolean).map((c) => String(c).trim().toUpperCase()))];
  for (let i = 0; i < list.length; i += IN_CHUNK) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await admin
      .from('sec_cusip_map')
      .select('cusip, ticker')
      .eq('status', 'mapped')
      .in('cusip', list.slice(i, i + IN_CHUNK));
    for (const r of data || []) if (r.ticker) out.set(r.cusip, r.ticker);
  }
  return out;
}

/* EDGAR serves the structured cover through an XSL rendering
   (…/xslSCHEDULE_13D_X01/primary_doc.xml); the raw XML sits one level up. */
const rawXmlUrl = (url) => String(url || '').replace(/\/xsl[^/]*\//i, '/');

/* Legacy (pre-structured) filing: the full submission .txt carries both the
   SEC header (SUBJECT COMPANY / FILED BY, which tells the investor apart from
   the target) and the cover text, in one request. */
async function fetchLegacyCover(f) {
  const { base } = edgarUrls({ accessionNo: f.accession_no, cik: f.cik });
  let text = null;
  try {
    text = await secFetchText(`${base}/${f.accession_no}.txt`);
  } catch {
    if (f.primary_doc_url) text = await secFetchText(f.primary_doc_url);
  }
  if (!text) return null;
  const header = parseSecHeader(text);
  const cover = parseActivistCover(text);
  return {
    form_type: null,
    subject_name: cover.subject_name || header.subject?.name || null,
    subject_cik: header.subject?.cik || null,
    subject_cusip: null,
    event_date: null,
    percent_of_class: cover.percent_of_class,
    shares: cover.shares,
    reporting_persons: [],
    header,
    via: 'text',
  };
}

async function fetchActivistCover(f) {
  const structured = /^SCHEDULE\s/i.test(String(f.form_type || ''));
  if (!structured) return fetchLegacyCover(f);
  let url = f.primary_doc_url ? rawXmlUrl(f.primary_doc_url) : null;
  if (!url || !/\.xml$/i.test(url)) {
    // New-style filing whose search hit pointed at another document: find the
    // XML primary document in the filing index.
    const index = await getFilingIndexJson({ cik: f.cik, accessionNo: f.accession_no });
    const items = index?.directory?.item || [];
    const xml =
      items.find((it) => /primary_doc\.xml$/i.test(it?.name || '')) ||
      items.find((it) => /\.xml$/i.test(it?.name || ''));
    if (xml) url = `${edgarUrls({ accessionNo: f.accession_no, cik: f.cik }).base}/${xml.name}`;
  }
  if (!url) return fetchLegacyCover(f);
  const parsed = parseSchedule13Xml(await secFetchText(url));
  return parsed ? { ...parsed, via: 'xml' } : fetchLegacyCover(f);
}

/** Filings whose stored row came from an older parser, newest first. */
async function staleActivist(admin, cap) {
  if (cap <= 0) return [];
  const { data: stale, error } = await admin
    .from('sec_activist_positions')
    .select('accession_no')
    .or(`parser_version.is.null,parser_version.lt.${SCHEDULE13_PARSER_VERSION}`)
    .limit(cap * 3);
  if (error || !stale?.length) return [];
  const { data } = await admin
    .from('sec_filings')
    .select('accession_no, cik, form_type, filed_at, primary_doc_url')
    .in(
      'accession_no',
      stale.map((r) => r.accession_no),
    )
    .order('filed_at', { ascending: false })
    .limit(cap);
  return data || [];
}

/** Quarters under backfill and not yet materialised: their raw holdings are kept. */
async function protectedPeriods(admin) {
  const { data, error } = await admin
    .from('sec_13f_backfill_quarters')
    .select('period, status')
    .neq('status', 'materialised');
  /* Table absent (migration not applied): nothing is protected, as before. A read error
     on a present table protects everything older, so a backfill is never deleted. */
  if (error) return error.code === '42P01' || error.code === 'PGRST205' ? [] : null;
  return (data || []).map((r) => String(r.period).slice(0, 10));
}

/** Delete holdings of filings older than the parse window, by accession. */
async function applyRetention(admin, oldestKept, errors) {
  let removed = 0;
  const accs = [];
  const keep = await protectedPeriods(admin);
  if (keep === null) {
    errors.push('retention: backfill quarters unreadable; nothing removed');
    return 0;
  }
  for (let from = 0; ; from += 1000) {
    let q = admin
      .from('sec_filings')
      .select('accession_no')
      .eq('form_family', 'institutional')
      .lt('period_of_report', oldestKept);
    if (keep.length) q = q.not('period_of_report', 'in', `(${keep.join(',')})`);
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await q.order('accession_no').range(from, from + 999);
    if (error) {
      errors.push(`retention list: ${error.message}`);
      return removed;
    }
    accs.push(...(data || []).map((r) => r.accession_no));
    if (!data || data.length < 1000) break;
  }
  for (let i = 0; i < accs.length; i += 50) {
    /* Without its rows a filing is to be read again if its quarter is ever wanted. */
    // eslint-disable-next-line no-await-in-loop
    await admin
      .from('sec_filings')
      .update({ parse_state: 'pending', parse_reason: 'rows_removed', parse_attempts: 0 })
      .in('accession_no', accs.slice(i, i + 50))
      .eq('parse_state', 'holdings');
    // eslint-disable-next-line no-await-in-loop
    const { count, error } = await admin
      .from('sec_13f_holdings')
      .delete({ count: 'exact' })
      .in('accession_no', accs.slice(i, i + 50));
    if (error) errors.push(`retention: ${error.message}`);
    else removed += count || 0;
  }
  return removed;
}

async function run(request) {
  const started = Date.now();
  const outOfTime = () => Date.now() - started > RUN_BUDGET_MS;
  const { searchParams } = new URL(request.url);
  const maxActivist = Math.min(Math.max(Number(searchParams.get('maxActivist')) || 15, 1), 60);

  const admin = getAdminClient();
  const errors = [];
  /* ?periods=2026-03-31,2026-09-30 parses named quarters (the 13F backfill). Only quarter
     ends that are not in the future, at most four. Without it: the rolling window. */
  const named = explicitPeriods(searchParams.get('periods'));
  const periods = named || recentPeriods(new Date());
  /* A backfill may ask for more; the time budget and the SEC's request rate still bound it. */
  const max13f = Math.min(Math.max(Number(searchParams.get('max13f')) || 12, 1), named ? 240 : 60);
  let filings13f = 0;
  const states13f = {};
  let holdingsRows = 0;
  let mappedAtInsert = 0;
  let positions = 0;
  let viaXml = 0;

  // ── 13F holdings ──────────────────────────────────────────────────────────
  let f13 = [];
  try {
    f13 = await unparsed13F(admin, periods, max13f);
  } catch (e) {
    errors.push(`13f queue: ${e?.message || e}`);
  }
  for (const f of f13) {
    if (outOfTime()) break;
    let cover = null;
    /* Every way this can end is written down, so a filing is never read for ever and never lost. */
    const end = async (q) => {
      const outcome = parseOutcome({ cover, attempts: f.parse_attempts || 0, ...q });
      states13f[outcome.parse_state] = (states13f[outcome.parse_state] || 0) + 1;
      /* A filing that will be tried again is written down with its reason. It is not a failed run. */
      if (outcome.parse_state === 'failed')
        errors.push(`13f ${f.accession_no}: ${outcome.parse_reason}`);
      await recordFiling(admin, f, cover, outcome);
    };
    try {
      // eslint-disable-next-line no-await-in-loop
      const index = await getFilingIndexJson({ cik: f.cik, accessionNo: f.accession_no });
      /* The cover page declares how many rows the information table holds, and whether the filing has
         holdings of its own at all. */
      // eslint-disable-next-line no-await-in-loop
      cover = await readCover(index, f).catch(() => null);
      const url = find13FInfoTableUrl(index, { cik: f.cik, accessionNo: f.accession_no });
      if (!url) {
        const text =
          !cover && !(index?.directory?.item || []).some((it) => /\.xml$/i.test(it?.name || ''));
        // eslint-disable-next-line no-await-in-loop
        await end({ table: text ? 'text' : 'missing' });
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const xml = await secFetchText(url);
      const parsed = parseInfoTable(xml);
      if (!parsed.length) {
        // eslint-disable-next-line no-await-in-loop
        await end({ table: 'read' });
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const known = await tickersFor(
        admin,
        parsed.map((p) => p.cusip),
      );
      const rows = parsed.map((p) => {
        const cusip = p.cusip ? String(p.cusip).trim().toUpperCase() : null;
        const ticker = (cusip && known.get(cusip)) || null;
        if (ticker) mappedAtInsert += 1;
        return {
          accession_no: f.accession_no,
          name_of_issuer: p.name_of_issuer,
          cusip,
          ticker,
          value_usd: normalize13FValue(p.value, {
            periodOfReport: f.period_of_report,
            filedAt: f.filed_at,
          }),
          shares: p.shares,
          share_type: p.share_type,
          put_call: p.put_call,
        };
      });
      // Replace this filing's holdings in ONE transaction
      // (replace_13f_holdings): a failure can no longer leave it half
      // written. Before that migration is applied, the old delete + chunked
      // insert runs, with its own clean-up on failure.
      // eslint-disable-next-line no-await-in-loop
      const { error: rpcErr } = await admin.rpc('replace_13f_holdings', {
        p_accession: f.accession_no,
        p_rows: rows.map(({ accession_no: _a, ...r }) => r),
      });
      if (rpcErr && rpcErr.code !== 'PGRST202' && rpcErr.code !== '42883') {
        errors.push(`13f ${f.accession_no}: ${rpcErr.message}`);
        continue;
      }
      if (rpcErr) {
        // eslint-disable-next-line no-await-in-loop
        await admin.from('sec_13f_holdings').delete().eq('accession_no', f.accession_no);
        let failed = false;
        for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
          // eslint-disable-next-line no-await-in-loop
          const { error } = await admin
            .from('sec_13f_holdings')
            .insert(rows.slice(i, i + INSERT_CHUNK));
          if (error) {
            errors.push(`13f ${f.accession_no}: ${error.message}`);
            failed = true;
            break;
          }
        }
        if (failed) {
          // eslint-disable-next-line no-await-in-loop
          await admin.from('sec_13f_holdings').delete().eq('accession_no', f.accession_no);
          continue;
        }
      }
      // eslint-disable-next-line no-await-in-loop
      await end({ table: 'read', rows: rows.length });
      filings13f += 1;
      holdingsRows += rows.length;
    } catch (e) {
      console.warn(`[ingest-sec-holdings] 13f ${f.accession_no}: ${e?.message || e}`);
      // eslint-disable-next-line no-await-in-loop
      await end({ table: 'unavailable' }).catch((x) =>
        errors.push(`13f ${f.accession_no}: ${x?.message || x}`),
      );
    }
  }
  /* One missing filing is one filing. When most cannot be read, the source is down, and that is a failure. */
  if ((states13f.retry || 0) >= 3 && states13f.retry > filings13f)
    errors.push(`13f: ${states13f.retry} filings could not be read and wait for another try`);

  // ── 13D/13G stakes: new filings first, then rows from an older parser ────
  const maxReparse = Math.min(Math.max(Number(searchParams.get('maxReparse') ?? 20) || 0, 0), 60);
  let reparsed = 0;
  let legacyFilerFound = 0;
  let cikTicker = null;

  const subjectTickerFor = async (cover) => {
    if (cover.subject_cusip) {
      const t = (await tickersFor(admin, [cover.subject_cusip])).get(cover.subject_cusip);
      if (t) return t;
    }
    if (!cover.subject_cik) return null;
    if (!cikTicker) {
      try {
        cikTicker = buildCikTickerIndex(await getTickerMap());
      } catch (e) {
        cikTicker = new Map();
        errors.push(`ticker map: ${e?.message || e}`);
      }
    }
    return cikTicker.get(String(parseInt(cover.subject_cik, 10))) || null;
  };

  const processActivist = async (f) => {
    const cover = await fetchActivistCover(f);
    if (!cover) return false;
    if (cover.via === 'xml') viaXml += 1;
    if (cover.via === 'text' && cover.header?.filedBy) legacyFilerFound += 1;
    const row = buildActivistRow({
      accessionNo: f.accession_no,
      filingFormType: f.form_type,
      cover,
      subjectTicker: await subjectTickerFor(cover),
    });
    const { error } = await admin
      .from('sec_activist_positions')
      .upsert(row, { onConflict: 'accession_no' });
    if (error) {
      errors.push(`activist ${f.accession_no}: ${error.message}`);
      return false;
    }
    return true;
  };

  const act = await unparsedActivist(admin, 400, maxActivist);
  for (const f of act) {
    if (outOfTime()) break;
    try {
      // eslint-disable-next-line no-await-in-loop
      if (await processActivist(f)) positions += 1;
    } catch (e) {
      errors.push(`activist ${f.accession_no}: ${e?.message || e}`);
    }
  }

  const stale = outOfTime() ? [] : await staleActivist(admin, maxReparse);
  for (const f of stale) {
    if (outOfTime()) break;
    try {
      // eslint-disable-next-line no-await-in-loop
      if (await processActivist(f)) reparsed += 1;
    } catch (e) {
      errors.push(`activist reparse ${f.accession_no}: ${e?.message || e}`);
    }
  }

  // ── Retention: holdings only for the parse window ─────────────────────────
  /* A named-period run is a backfill: it never removes anything. */
  const oldestKept = periods[periods.length - 1];
  const removed = named ? 0 : await applyRetention(admin, oldestKept, errors);
  if (removed)
    console.log(
      `[ingest-sec-holdings] retention removed ${removed} holdings older than ${oldestKept}`,
    );

  /* Nov 24 2026: newly parsed 13Fs move their filers' latest filing at once (the
     15-minute schedule is the backstop). Absent before migration 20261129090000. */
  if ((holdingsRows || removed) && !outOfTime()) {
    const { error: effErr } = await admin.rpc('sec_13f_refresh_effective_filings');
    if (effErr && !/function .* does not exist|Could not find the function/i.test(effErr.message))
      /* Not a failed run: the filings are stored, and the 15-minute schedule does this step again. */
      console.warn(
        `[ingest-sec-holdings] effective filings left to the schedule: ${effErr.message}`,
      );
  }

  if (holdingsRows || positions || reparsed || removed) {
    revalidateTag('titans', { expire: 0 });
    revalidateTag('hubs', { expire: 0 });
    revalidateTag('api-v1-titans', { expire: 0 });
    revalidateTag('api-v1-cross', { expire: 0 });
    /* The Burry watcher reads Scion's 13F (24 h cache otherwise). */
    revalidateTag('burry', { expire: 0 });
  }

  return NextResponse.json({
    ok: errors.length === 0,
    periods,
    filings_13f: filings13f,
    states_13f: states13f,
    holdings_rows: holdingsRows,
    tickers_at_insert: mappedAtInsert,
    activist_positions: positions,
    activist_xml: viaXml,
    activist_reparsed: reparsed,
    activist_legacy_filer_found: legacyFilerFound,
    retention_removed: removed,
    sec_requests: secRequestCount(),
    errors: errors.slice(0, 20),
  });
}

export const GET = cronRoute('ingest-sec-holdings', run, { ttlSeconds: 360 });
