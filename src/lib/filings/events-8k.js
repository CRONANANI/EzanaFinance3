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
import { LEAST_MEMBERS, SP500, membersFrom, tickersOf } from './index-companies.js';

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

/** The newest filed holdings, as companies. Asks the SEC only for a newer report or a company still missing. */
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
  const lines = must(
    await admin
      .from('sec_etf_holdings')
      .select('name, cusip, ticker, asset_category')
      .eq('series_id', fund.series_id)
      .eq('report_date', fund.report_date)
      .order('line_no')
      .limit(1000),
  );
  /* The list is complete when every company the fund holds has a row. Until then a run tries again. */
  const held = new Set(tickersOf(lines));
  const known = must(
    await admin
      .from('index_companies')
      .select('ticker')
      .eq('index_id', SP500.id)
      .eq('active', true)
      .limit(1000),
  );
  if (have[0]?.as_of >= fund.report_date && known.length >= held.size)
    return { state: 'kept', asOf: have[0].as_of };
  /* A company that stopped trading since is gone from the SEC's list of tickers, not from its records. */
  const filed = must(
    await admin
      .from('company_industry')
      .select('ticker, cik')
      .in('ticker', [...held])
      .limit(1000),
  );
  const { members, unmatched } = membersFrom(lines, await getTickerMap(), filed);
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

/* "Mondel z", "Brod n": an accented letter that an earlier version dropped. */
const LOST_LETTER = /\p{L}{2} (?:[b-hj-z](?=[\s,.;])|[,;])/u;
const itemText = async (url) => {
  const text = plainText(await secFetchText(url));
  /* A filing that sets the heading in a way nobody expected is read whole. */
  return officerSection(text) || text.slice(0, 9000);
};
const keep = async (admin, f, text) => {
  const { changes, state, posts } = officerChanges(text, {
    company: f.company,
    filedAt: f.filed_at,
  });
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

  /* A newer reader goes over what the older one read, before anything new, so an answer never mixes the two. The stored
     text is used, unless a letter was lost from it or it came out empty: those filings are opened again. */
  const old = left() > 30_000 ? await toReadAgain(admin) : [];
  await each(
    old,
    async (f) => {
      try {
        const kept = f.officer_text || '';
        const text = !kept || LOST_LETTER.test(kept) ? await itemText(f.url) : kept;
        await keep(admin, { ...f, company: names.get(f.cik)?.company || '' }, text);
        stats.reread += 1;
      } catch (e) {
        errors.push(`${f.ticker} ${f.accession_no} again: ${e?.message || e}`);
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
        const text = await itemText(f.url);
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

  const rest = await admin
    .from('company_filing_events')
    .select('accession_no', { count: 'exact', head: true })
    .eq('officer_state', 'pending');
  return { members, ...stats, still_to_read: rest.count ?? null, errors };
}

const toReadAgain = (admin) =>
  pages(() =>
    admin
      .from('company_filing_events')
      .select('accession_no, cik, ticker, url, filed_at, officer_text')
      .lt('officer_parser', OFFICER_PARSER)
      .in('officer_state', ['read', 'unclear'])
      .order('filed_at', { ascending: false })
      .order('accession_no'),
  );
const todo = (admin) =>
  pages(() =>
    admin
      .from('company_filing_events')
      .select('accession_no, cik, ticker, url, filed_at, attempts')
      .eq('officer_state', 'pending')
      .order('filed_at', { ascending: false })
      .order('accession_no'),
  );

async function pages(make) {
  const out = [];
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const page = must(await make().range(i * 1000, i * 1000 + 999));
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}
