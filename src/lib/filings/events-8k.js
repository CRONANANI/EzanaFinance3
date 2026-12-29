/**
 * Stores the Form 8-K filings of the S&P 500 and reads item 5.02 of each (Dec 29 2026). SERVER ONLY.
 *
 * Resumable, newest first. A company's filing list is read again once a day; a filing is opened once, and its item 5.02
 * is kept, so a better reader works on stored text. A filing that cannot be fetched is tried three times and then
 * counted as unreadable: it is reported, never dropped.
 */
import {
  edgarUrls,
  getSubmissions,
  getTickerMap,
  secFetchJson,
  secFetchText,
} from '../sec-edgar.js';
import { eventsFrom, plainText } from '../sonar/corporate/events.js';
import {
  OFFICER_PARSER,
  officerChanges,
  officerSection,
} from '../sonar/corporate/officer-changes.js';
import { LEAST_MEMBERS, SP500, membersFrom } from './index-companies.js';

const DAY = 864e5;
const iso = (d) => new Date(d).toISOString().slice(0, 10);
export const YEARS_KEPT = 2;
const TRIES = 3;
/* The shared limiter in sec-edgar.js allows six requests a second. Three at once never go past the SEC's ten. */
const AT_ONCE = 3;
const REFRESH_MS = 20 * 36e5;
/* A bank files thousands of notices a year, so its list comes in parts. Past this many the coverage date says so. */
const OLDER_PARTS = 30;

const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
async function each(list, work, go) {
  let at = 0;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (at < list.length && go()) {
        const x = list[at];
        at += 1;
        // eslint-disable-next-line no-await-in-loop
        await work(x);
      }
    }),
  );
  return at;
}

/** The newest filed holdings, as companies. Only runs when the fund has a newer report than the stored list. */
export async function refreshMembers(admin) {
  const [fund] = must(
    await admin
      .from('sec_etf_funds')
      .select('series_id, report_date')
      .eq('ticker', SP500.fund)
      .limit(1),
  );
  const have = must(
    await admin
      .from('index_companies')
      .select('as_of')
      .eq('index_id', SP500.id)
      .eq('active', true)
      .order('as_of', { ascending: false })
      .limit(1),
  );
  if (!fund?.report_date) return { state: have.length ? 'kept' : 'no_list' };
  if (have[0]?.as_of >= fund.report_date) return { state: 'kept', asOf: have[0].as_of };
  const lines = must(
    await admin
      .from('sec_etf_holdings')
      .select('name, cusip, ticker, asset_category')
      .eq('series_id', fund.series_id)
      .eq('report_date', fund.report_date)
      .order('line_no')
      .limit(1000),
  );
  const { members, unmatched } = membersFrom(lines, await getTickerMap());
  if (members.length < LEAST_MEMBERS) return { state: 'too_few', found: members.length };
  const now = new Date().toISOString();
  must(
    await admin.from('index_companies').upsert(
      members.map((m) => ({
        index_id: SP500.id,
        ...m,
        as_of: fund.report_date,
        source: SP500.source,
        active: true,
        updated_at: now,
      })),
      { onConflict: 'index_id,cik' },
    ),
  );
  must(
    await admin
      .from('index_companies')
      .update({ active: false, updated_at: now })
      .eq('index_id', SP500.id)
      .lt('as_of', fund.report_date),
  );
  return { state: 'updated', asOf: fund.report_date, members: members.length, unmatched };
}

/** Every 8-K since a day, with the older parts of a long list. `from` is the day it is complete from. */
export async function filingsOf(cik, since, { list = getSubmissions, part = secFetchJson } = {}) {
  const sub = await list(cik);
  const events = eventsFrom(sub, { since });
  const older = (sub?.filings?.files || [])
    .filter((f) => f.filingTo >= since)
    .sort((a, b) => b.filingTo.localeCompare(a.filingTo));
  let from = since;
  for (const [i, f] of older.entries()) {
    if (i >= OLDER_PARTS) {
      from = older[i - 1].filingFrom;
      break;
    }
    // eslint-disable-next-line no-await-in-loop
    const recent = await part(`https://data.sec.gov/submissions/${f.name}`);
    events.push(...eventsFrom({ filings: { recent } }, { since }));
  }
  const seen = new Set();
  return {
    from,
    events: events.filter(
      (e) => e.accession && e.primaryDocument && !seen.has(e.accession) && seen.add(e.accession),
    ),
  };
}

const rowOf = (c, e) => ({
  accession_no: e.accession,
  cik: c.cik,
  ticker: c.ticker,
  form: e.amended ? '8-K/A' : '8-K',
  filed_at: e.filedAt,
  accepted_at: e.acceptedAt || null,
  event_date: e.eventDate,
  items: e.items.map((i) => i.item),
  url: edgarUrls({ accessionNo: e.accession, cik: c.cik, primaryDoc: e.primaryDocument })
    .primaryDocUrl,
  officer_state: e.items.some((i) => i.item === '5.02') ? 'pending' : 'none',
});

const keep = async (admin, f, text) => {
  const { changes, state, posts } = officerChanges(text, { company: f.company });
  must(
    await admin.rpc('save_officer_changes', {
      p_accession: f.accession_no,
      p_state: state,
      p_text: text || null,
      p_posts: posts,
      p_parser: OFFICER_PARSER,
      p_changes: changes,
    }),
  );
  return { changes: changes.length, state };
};

/** @param {{ admin, left: () => number, now?: Date }} q */
export async function ingestEvents({ admin, left, now = new Date() }) {
  const stats = { lists: 0, filings: 0, read: 0, unclear: 0, unreadable: 0, changes: 0, reread: 0 };
  const errors = [];
  const members = await refreshMembers(admin);
  const names = new Map(
    must(
      await admin
        .from('index_companies')
        .select('cik, ticker, company, read_at, covered_from')
        .eq('index_id', SP500.id)
        .eq('active', true)
        .limit(1000),
    ).map((c) => [c.cik, c]),
  );
  const start = iso(now.getTime() - YEARS_KEPT * 366 * DAY);
  const due = [...names.values()]
    .filter((c) => !c.read_at || now - new Date(c.read_at) > REFRESH_MS)
    .sort((a, b) => String(a.read_at || '').localeCompare(String(b.read_at || '')));
  await each(
    due,
    async (c) => {
      /* After the first full read, the last forty days are enough: a filing never changes. */
      const since = c.covered_from ? iso(new Date(c.read_at).getTime() - 40 * DAY) : start;
      try {
        const got = await filingsOf(c.cik, since);
        for (let i = 0; i < got.events.length; i += 200)
          must(
            // eslint-disable-next-line no-await-in-loop
            await admin.from('company_filing_events').upsert(
              got.events.slice(i, i + 200).map((e) => rowOf(c, e)),
              {
                onConflict: 'accession_no',
                ignoreDuplicates: true,
              },
            ),
          );
        must(
          await admin
            .from('index_companies')
            .update({
              read_at: now.toISOString(),
              covered_from: c.covered_from || got.from,
              last_error: null,
            })
            .eq('index_id', SP500.id)
            .eq('cik', c.cik),
        );
        stats.lists += 1;
        stats.filings += got.events.length;
      } catch (e) {
        errors.push(`${c.ticker} list: ${e?.message || e}`);
        await admin
          .from('index_companies')
          .update({ last_error: String(e?.message || e).slice(0, 300) })
          .eq('index_id', SP500.id)
          .eq('cik', c.cik);
      }
    },
    () => left() > 25_000,
  );

  const pending = left() > 30_000 ? await todo(admin) : [];
  await each(
    pending,
    async (f) => {
      f.company = names.get(f.cik)?.company || '';
      try {
        const text = officerSection(plainText(await secFetchText(f.url)));
        const got = await keep(admin, f, text);
        stats.read += 1;
        stats.changes += got.changes;
        if (got.state === 'unclear') stats.unclear += 1;
      } catch (e) {
        const last = f.attempts + 1 >= TRIES;
        if (last) stats.unreadable += 1;
        errors.push(`${f.ticker} ${f.accession_no}: ${e?.message || e}`);
        await admin
          .from('company_filing_events')
          .update({
            attempts: f.attempts + 1,
            last_error: String(e?.message || e).slice(0, 300),
            ...(last ? { officer_state: 'unreadable' } : {}),
          })
          .eq('accession_no', f.accession_no);
      }
    },
    () => left() > 25_000,
  );

  /* A newer reader goes over the text already stored. Nothing is fetched. */
  if (left() > 30_000) {
    const old = must(
      await admin
        .from('company_filing_events')
        .select('accession_no, cik, ticker, officer_text')
        .lt('officer_parser', OFFICER_PARSER)
        .in('officer_state', ['read', 'unclear'])
        .order('filed_at', { ascending: false })
        .limit(1000),
    );
    await each(
      old,
      async (f) => {
        try {
          await keep(
            admin,
            { ...f, company: names.get(f.cik)?.company || '' },
            f.officer_text || '',
          );
          stats.reread += 1;
        } catch (e) {
          errors.push(`${f.ticker} ${f.accession_no} again: ${e?.message || e}`);
        }
      },
      () => left() > 20_000,
    );
  }
  const rest = await admin
    .from('company_filing_events')
    .select('accession_no', { count: 'exact', head: true })
    .eq('officer_state', 'pending');
  return { members, ...stats, still_to_read: rest.count ?? null, errors };
}

async function todo(admin) {
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    const page = must(
      // eslint-disable-next-line no-await-in-loop
      await admin
        .from('company_filing_events')
        .select('accession_no, cik, ticker, url, attempts')
        .eq('officer_state', 'pending')
        .order('filed_at', { ascending: false })
        .order('accession_no')
        .range(i * 1000, i * 1000 + 999),
    );
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}
