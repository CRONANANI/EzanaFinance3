/**
 * Public politician profiles: the server read layer (SERVER ONLY).
 *
 * Reads the same tables the Politician Tracker reads (congress_members,
 * congress_trades) plus the House Clerk filing index (house_disclosure_filings,
 * for the real filing date of each report) and the parsed report lines
 * (house_trades, for the filing's own asset code: stock, options, ...).
 * Nothing here calls a third party, and nothing private is read: these are
 * public disclosures. The service client is used only because the tables are
 * closed to the anonymous role; every function returns plain public fields.
 *
 * Every read is cached (unstable_cache, one hour, tag 'politician-profiles')
 * so a crawler hitting many profiles does not fan out to the database per
 * request. The congressional-trades cron revalidates the tag after each
 * successful ingest.
 */
import { unstable_cache } from 'next/cache';
import { getAdminClient, isServerSupabaseConfigured } from '@/lib/supabase';
import { recipientNeedlesForTicker, tickerForRecipient } from '@/lib/usaspending';
import {
  buildSlugMap,
  docIdFromUrl,
  houseLineKey,
  passesIndexGate,
  summarize,
  toDisclosures,
} from './public-profile';

export const PROFILE_TAG = 'politician-profiles';
const HOUR = 3600;
/* Bounds: the busiest filer on record has about 3,500 lines. */
const MAX_TRADES = 6000;
const PAGE = 1000;

function db() {
  if (!isServerSupabaseConfigured()) return null;
  try {
    return getAdminClient();
  } catch {
    return null;
  }
}

const chunks = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

/* ── Members and slugs ─────────────────────────────────────────────────── */

async function readMembers() {
  const client = db();
  if (!client) return null;
  const rows = [];
  for (let p = 0; p < 5; p += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await client
      .from('congress_members')
      .select(
        'bioguide_id, full_name, first_name, last_name, chamber, party, state, district, in_office',
      )
      .order('bioguide_id', { ascending: true })
      .range(p * PAGE, p * PAGE + PAGE - 1);
    if (error) return null;
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

export const getMembers = unstable_cache(readMembers, ['politician-members-v1'], {
  revalidate: HOUR * 6,
  tags: [PROFILE_TAG],
});

/** { bySlug, byBioguide, members } or null when the database is not reachable. */
export async function getSlugIndex() {
  const members = await getMembers();
  if (!members) return null;
  const { bySlug, byBioguide } = buildSlugMap(members);
  return { bySlug, byBioguide, members };
}

/* ── Which profiles are indexable ──────────────────────────────────────── */

async function readIndexable() {
  const client = db();
  if (!client) return null;
  const { data, error } = await client.rpc('politician_rankings', {
    window_days: 36500,
    p_chamber: null,
    p_party: null,
    p_q: null,
    p_sort: 'volume',
    lim: 1000,
  });
  if (error) return null;
  return (data || [])
    .filter((x) => passesIndexGate({ trades: x.trades, topTickers: x.top_tickers }))
    .map((x) => ({
      bioguideId: x.bioguide_id,
      name: x.full_name,
      chamber: x.chamber,
      party: x.party,
      state: x.state,
      trades: Number(x.trades) || 0,
      lastTrade: x.last_trade || null,
      topTickers: (x.top_tickers || []).filter(Boolean),
    }));
}

export const getIndexableMembers = unstable_cache(readIndexable, ['politician-indexable-v1'], {
  revalidate: HOUR,
  tags: [PROFILE_TAG],
});

/**
 * When each indexable member's record last changed (newest created_at of
 * their trade rows), for truthful sitemap dates. One grouped read per call,
 * cached with the rest.
 */
async function readLastChanged(ids) {
  const client = db();
  if (!client || !ids.length) return {};
  const out = {};
  for (const part of chunks(ids, 60)) {
    // eslint-disable-next-line no-await-in-loop
    const res = await Promise.all(
      part.map((id) =>
        client
          .from('congress_trades')
          .select('created_at')
          .eq('bioguide_id', id)
          .order('created_at', { ascending: false })
          .limit(1),
      ),
    );
    res.forEach(({ data }, i) => {
      if (data?.[0]?.created_at) out[part[i]] = data[0].created_at;
    });
  }
  return out;
}

export const getLastChanged = unstable_cache(
  async (key) => readLastChanged(key ? key.split(',') : []),
  ['politician-last-changed-v1'],
  { revalidate: HOUR * 6, tags: [PROFILE_TAG] },
);

/* ── One profile ───────────────────────────────────────────────────────── */

async function readProfile(bioguide) {
  const client = db();
  if (!client) return { error: 'not configured' };

  const { data: member, error: mErr } = await client
    .from('congress_members')
    .select(
      'bioguide_id, full_name, first_name, last_name, chamber, party, state, district, in_office, photo_url',
    )
    .eq('bioguide_id', bioguide)
    .maybeSingle();
  if (mErr) return { error: mErr.message };
  if (!member) return { member: null };

  /* Every disclosure on file, newest first, bounded. */
  const trades = [];
  for (let p = 0; p * PAGE < MAX_TRADES; p += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await client
      .from('congress_trades')
      .select(
        'id, transaction_date, disclosure_date, ticker, asset_name, type, amount_min, amount_max, owner, source, source_url, created_at',
      )
      .eq('bioguide_id', bioguide)
      .order('transaction_date', { ascending: false })
      .order('id', { ascending: true })
      .range(p * PAGE, p * PAGE + PAGE - 1);
    if (error) return { error: error.message };
    trades.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }

  /* Real filing dates from the House Clerk index, by report URL. */
  const urls = [...new Set(trades.map((t) => t.source_url).filter(Boolean))];
  const filingByUrl = new Map();
  for (const part of chunks(urls, 150)) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await client
      .from('house_disclosure_filings')
      .select('pdf_url, filing_date, filing_type')
      .in('pdf_url', part);
    for (const f of data || []) filingByUrl.set(f.pdf_url, f);
  }

  /* Senate reports: the filing date from the eFD index, by report URL. */
  const senateUrls = [
    ...new Set(
      trades
        .filter((t) => t.source === 'senate_efd')
        .map((t) => t.source_url)
        .filter(Boolean),
    ),
  ];
  for (const part of chunks(senateUrls, 150)) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await client
      .from('senate_disclosure_filings')
      .select('report_url, filing_date')
      .in('report_url', part);
    for (const f of data || []) filingByUrl.set(f.report_url, { filing_date: f.filing_date });
  }

  /* The filing's own asset code for each House line ("[ST]", "[OP]"). */
  const docIds = [...new Set(urls.map(docIdFromUrl).filter(Boolean))];
  const codeByLine = new Map();
  for (const part of chunks(docIds, 100)) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await client
      .from('house_trades')
      .select('doc_id, tx_date, ticker, tx_type, amount_low, asset_type')
      .in('doc_id', part)
      .ilike('last_name', member.last_name || '%')
      .limit(8000);
    for (const h of data || []) {
      if (!h.asset_type) continue;
      const type = /^P/i.test(h.tx_type) ? 'purchase' : /^S/i.test(h.tx_type) ? 'sale' : 'exchange';
      codeByLine.set(
        houseLineKey({
          docId: h.doc_id,
          date: h.tx_date,
          amountLow: h.amount_low,
          ticker: h.ticker,
          type,
        }),
        h.asset_type,
      );
    }
  }

  const rows = trades.map((t) => {
    const filing = filingByUrl.get(t.source_url);
    /* House and Senate rows: the filing date from the chamber's own index.
       Feed rows (reports the index has not reached yet): the disclosure
       date the feed carries, which is the filing date. */
    const filingDate =
      t.source === 'house_clerk' || t.source === 'senate_efd'
        ? filing?.filing_date || null
        : t.disclosure_date || null;
    const code =
      t.source === 'house_clerk'
        ? codeByLine.get(
            houseLineKey({
              docId: docIdFromUrl(t.source_url),
              date: t.transaction_date,
              amountLow: t.amount_min,
              ticker: t.ticker,
              type: t.type,
            }),
          ) || null
        : null;
    return {
      ...t,
      /* For House rows disclosure_date holds the report's notification date. */
      disclosure_date: t.source === 'house_clerk' ? t.disclosure_date : null,
      filing_date: filingDate,
      asset_code: code,
    };
  });

  const disclosures = toDisclosures(rows);
  const summary = summarize(disclosures);

  const { data: committees } = await client
    .from('congress_committee_members')
    .select('title, side, congress_committees!inner(name, is_subcommittee, url)')
    .eq('bioguide_id', bioguide)
    .limit(40);

  const lastAdded = trades.reduce((m, t) => (t.created_at > m ? t.created_at : m), '');

  return {
    error: null,
    member,
    disclosures,
    summary,
    rawCount: trades.length,
    merged: trades.length - disclosures.length,
    truncated: trades.length >= MAX_TRADES,
    lastAdded: lastAdded || null,
    committees: (committees || [])
      .map((c) => ({
        name: c.congress_committees?.name,
        sub: Boolean(c.congress_committees?.is_subcommittee),
        title: c.title || null,
      }))
      .filter((c) => c.name)
      .sort((a, b) => Number(a.sub) - Number(b.sub) || a.name.localeCompare(b.name)),
  };
}

export const getProfile = unstable_cache(readProfile, ['politician-profile-v1'], {
  revalidate: HOUR,
  tags: [PROFILE_TAG],
});

/* ── Freshness ─────────────────────────────────────────────────────────── */

async function readFreshness() {
  const client = db();
  if (!client) return null;
  const [runs, house] = await Promise.all([
    client
      .from('ingest_runs')
      .select('finished_at')
      .eq('source', 'ingest-congress-trades')
      .eq('status', 'ok')
      .order('finished_at', { ascending: false })
      .limit(1),
    client
      .from('house_disclosure_filings')
      .select('filing_date')
      .eq('is_ptr', true)
      .order('filing_date', { ascending: false })
      .limit(1),
  ]);
  return {
    lastIngest: runs.data?.[0]?.finished_at || null,
    lastHouseIndexFiling: house.data?.[0]?.filing_date || null,
  };
}

export const getFreshness = unstable_cache(readFreshness, ['politician-freshness-v1'], {
  revalidate: HOUR,
  tags: [PROFILE_TAG],
});

/* ── Government data connections ───────────────────────────────────────── */

/**
 * Federal contract obligations (one complete fiscal year, the recipient
 * rollup of the 1,000 largest recipients) and lobbying reports (original
 * quarterly LD-2 reports, amendments excluded) for a set of tickers.
 * Context only: co-occurrence says nothing about cause.
 */
async function readConnections(tickerKey, latestFiscalYear, lobbyYear) {
  const client = db();
  const tickers = tickerKey ? tickerKey.split(',') : [];
  if (!client || !tickers.length) return { fiscalYear: null, contracts: [], lobbying: [] };

  /* A fiscal year counts only once the rollup was synced after it closed
     (Sep 30); otherwise the year before is the latest complete one. */
  let fiscalYear = latestFiscalYear;
  const { data: sync } = await client
    .from('gov_contract_recipient_rollup')
    .select('synced_at')
    .eq('fiscal_year', fiscalYear)
    .order('synced_at', { ascending: false })
    .limit(1);
  const syncedAt = sync?.[0]?.synced_at || '';
  if (!syncedAt || syncedAt.slice(0, 10) < `${fiscalYear}-10-01`) fiscalYear -= 1;

  const contracts = [];
  for (const t of tickers) {
    const needles = recipientNeedlesForTicker(t);
    if (!needles.length) continue;
    const or = needles.map((n) => `recipient_name.ilike.%${n.replace(/[%,()]/g, ' ')}%`).join(',');
    // eslint-disable-next-line no-await-in-loop
    const { data } = await client
      .from('gov_contract_recipient_rollup')
      .select('recipient_name, awarding_agency, total_amount, award_count')
      .eq('fiscal_year', fiscalYear)
      .or(or)
      .limit(400);
    const rows = (data || []).filter((r) => tickerForRecipient(r.recipient_name) === t);
    if (!rows.length) continue;
    const agencies = new Map();
    let total = 0;
    let awards = 0;
    const recipients = new Set();
    for (const r of rows) {
      const v = Number(r.total_amount) || 0;
      total += v;
      awards += Number(r.award_count) || 0;
      recipients.add(r.recipient_name);
      agencies.set(r.awarding_agency, (agencies.get(r.awarding_agency) || 0) + v);
    }
    const topAgency = [...agencies.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    contracts.push({
      ticker: t,
      total,
      awards,
      recipients: [...recipients].slice(0, 3),
      topAgency,
    });
  }

  const lobbying = [];
  const { data: names } = await client
    .from('lobbying_client_tickers')
    .select('client_name, ticker')
    .in('ticker', tickers)
    .eq('verified', true);
  const byTicker = new Map();
  for (const n of names || []) {
    if (!byTicker.has(n.ticker)) byTicker.set(n.ticker, []);
    byTicker.get(n.ticker).push(n.client_name);
  }
  for (const [t, clientNames] of byTicker) {
    // eslint-disable-next-line no-await-in-loop
    const { data } = await client
      .from('lobbying_filings')
      .select('registrant_name, dt_posted, filing_type_code')
      .in('client_name', clientNames.slice(0, 20))
      .eq('filing_year', lobbyYear)
      .in('filing_type_code', ['Q1', 'Q2', 'Q3', 'Q4', '1T', '2T', '3T', '4T'])
      .limit(500);
    if (!data?.length) continue;
    /* Counts, not a dollar total: an outside firm's income can also sit in
       the company's own report, so summing amounts would double count. */
    lobbying.push({
      ticker: t,
      reports: data.length,
      registrants: new Set(data.map((r) => r.registrant_name).filter(Boolean)).size,
      lastPosted:
        data.reduce((m, r) => (r.dt_posted > m ? r.dt_posted : m), '').slice(0, 10) || null,
    });
  }
  contracts.sort((a, b) => b.total - a.total);
  lobbying.sort((a, b) => b.reports - a.reports);
  return { fiscalYear, contracts, lobbying };
}

export const getConnections = unstable_cache(readConnections, ['politician-connections-v1'], {
  revalidate: HOUR * 6,
  tags: [PROFILE_TAG],
});
