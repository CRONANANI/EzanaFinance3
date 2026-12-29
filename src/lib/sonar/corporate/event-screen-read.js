/**
 * Reads the stored Form 8-K events of the S&P 500 for event-screen.js (Dec 29 2026). SERVER ONLY. Public records.
 */
import { SP500 } from '../../filings/index-companies.js';
import { INDUSTRIES } from '../universe/ask.js';
import { eventScreen, officerRows, screenWindow } from './event-screen.js';

const PAGE = 1000;
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);

async function pages(make, most = 6) {
  const out = [];
  for (let i = 0; i < most; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await make().range(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if ((data || []).length < PAGE) return out;
  }
  throw new Error('more filings than one answer reads');
}

const dots = (t) => String(t).replace(/-/g, '.');
async function within(admin, group, members) {
  if (!group) return members;
  const rows =
    group.kind === 'industry'
      ? await pages(() =>
          admin
            .from('company_industry')
            .select('ticker, cik')
            .in('sic', INDUSTRIES.find((i) => i.id === group.id).sic)
            .order('ticker'),
        )
      : await pages(() =>
          admin
            .from('ticker_sectors')
            .select('ticker, cik')
            .eq('sector', group.id)
            .eq('is_current', true)
            .order('ticker'),
        );
  const tickers = new Set(rows.map((r) => dots(r.ticker)));
  return members.filter((m) => tickers.has(dots(m.ticker)));
}

/** @returns {Promise<object>}  eventScreen(); `status` is ready, future, before, untyped or missing */
export async function readEventScreen(admin, ask, { now = new Date() } = {}) {
  const none = (status, x = {}) =>
    eventScreen(ask, { status, rows: [], unclear: [], unread: 0, ...x }, now);
  if (ask.kind === 'untyped') return none('untyped');
  const w = screenWindow(ask.window, now);
  if (w.future) return none('future');
  try {
    const { data, error } = await admin
      .from('index_companies')
      .select('cik, ticker, company, as_of, read_at, covered_from')
      .eq('index_id', SP500.id)
      .eq('active', true)
      .limit(PAGE);
    if (error) throw new Error(error.message);
    const members = await within(admin, ask.group, data || []);
    const done = members.filter((m) => m.covered_from);
    if (!done.length) return none('missing');
    const starts = done.map((m) => m.covered_from).sort();
    if (w.to < starts[0]) return none('before', { coveredFrom: starts[0] });
    const companies = new Map(members.map((m) => [m.cik, m]));
    const item = ask.kind === 'officer' ? '5.02' : ask.item;
    /* Before the period too, so a second filing about a departure already announced is not taken for a new one. */
    const officer = ask.kind === 'officer';
    const [events, changes] = await Promise.all([
      pages(() =>
        admin
          .from('company_filing_events')
          .select(
            'accession_no, cik, form, filed_at, event_date, items, url, officer_state, officer_posts',
          )
          .contains('items', [item])
          .gte('filed_at', officer ? addDays(w.from, -365) : w.from)
          .lte('filed_at', officer ? now.toISOString().slice(0, 10) : w.to)
          .order('filed_at', { ascending: false })
          .order('accession_no'),
      ),
      officer
        ? pages(() => {
            const q = admin
              .from('officer_changes')
              .select(
                'accession_no, cik, filed_at, person, role, change, interim, effective, quote',
              )
              .gte('filed_at', addDays(w.from, -365))
              .order('filed_at', { ascending: false })
              .order('accession_no')
              .order('line_no');
            return ask.post ? q.eq('role', ask.post) : q;
          })
        : [],
    ]);
    const filings = new Map(events.map((e) => [e.accession_no, e]));
    const inside = events.filter(
      (e) => companies.has(e.cik) && e.filed_at >= w.from && e.filed_at <= w.to,
    );
    const nameOf = (e) => ({
      ticker: companies.get(e.cik).ticker,
      company: companies.get(e.cik).company,
      filedAt: e.filed_at,
      url: e.url,
    });
    const rows = officer
      ? officerRows(ask, changes, { from: w.from, to: w.to, filings, companies })
      : inside.map((e) => ({
          cik: e.cik,
          ...nameOf(e),
          eventDate: e.event_date,
          amended: e.form === '8-K/A',
          accession: e.accession_no,
        }));
    const late = done.filter((m) => m.covered_from > w.from);
    return eventScreen(
      ask,
      {
        status: 'ready',
        asOf: members[0]?.as_of || null,
        listed: members.length,
        readSoFar: done.length,
        filingsRead: inside.length,
        coveredFrom: starts[0],
        partFrom: late.length
          ? {
              companies: late.length,
              day: late
                .map((m) => m.covered_from)
                .sort()
                .at(-1),
            }
          : null,
        rows,
        unclear: officer
          ? inside
              .filter(
                (e) =>
                  e.officer_state === 'unreadable' ||
                  (e.officer_state === 'unclear' &&
                    (!ask.post || !e.officer_posts?.length || e.officer_posts.includes(ask.post))),
              )
              .map(nameOf)
          : [],
        unread: officer ? inside.filter((e) => e.officer_state === 'pending').length : 0,
      },
      now,
    );
  } catch (e) {
    console.error('[sonar/event-screen]', e?.message || e);
    return none('missing');
  }
}
