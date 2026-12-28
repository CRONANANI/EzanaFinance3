import { timed } from '@/lib/perf/timed';
import ReactDOM from 'react-dom';
import { unstable_cache } from 'next/cache';
import PoliticianTracker from '@/components/datasets/politician-tracker/PoliticianTracker';
import { getStateTrades } from '@/lib/datasets/capitol-hub/state-trades';
import {
  chamberParam,
  partyParam,
  queryParam,
  daysParam,
  tickerParam,
  readSummary,
} from '@/lib/politicians/congress-store';
import { periodMeta } from '@/lib/politicians/tracker-model';
import { getIndexableMembers, getSlugIndex } from '@/lib/politicians/public-profile-store';
import Link from 'next/link';

/* Crawlable links to the public member profiles (/politicians/[slug]),
   in the server HTML under the interactive tracker. Empty when the
   database is unreachable. */
async function ProfileLinks() {
  try {
    const [members, index] = await Promise.all([getIndexableMembers(), getSlugIndex()]);
    const list = (members || [])
      .filter((m) => index?.byBioguide.get(m.bioguideId))
      .sort((a, b) => b.trades - a.trades)
      .slice(0, 16);
    if (!list.length) return null;
    return (
      <nav className="ptk-profiles" aria-label="Member disclosure profiles">
        <h2 className="ptk-profiles__title">Member disclosure profiles</h2>
        <ul>
          {list.map((m) => (
            <li key={m.bioguideId}>
              <Link href={`/politicians/${index.byBioguide.get(m.bioguideId)}`}>
                {m.name} stock trades
              </Link>
            </li>
          ))}
          <li>
            <Link href="/politicians">All member profiles</Link>
          </li>
        </ul>
      </nav>
    );
  } catch {
    return null;
  }
}

export const metadata = {
  title: 'Politician tracker | Ezana',
  description:
    'Every member of the U.S. House and Senate with disclosed trades under the STOCK Act, ranked by disclosed volume, buy-to-sell ratio or latest trade and filterable by ticker, with each politician’s trade activity, the members they trade most like, and the federal contractors among the companies they trade. Amounts are the ranges members disclose.',
};

/* Portrait origins. The avatars load unoptimized, straight from these
   hosts, so warming the connections during the HTML response saves a
   DNS + TLS round trip on every first portrait. No crossOrigin: the img
   requests are not CORS, and a CORS preconnect sits in a separate pool. */
function preconnectPortraits() {
  if (typeof ReactDOM.preconnect !== 'function') return;
  ReactDOM.preconnect('https://unitedstates.github.io');
  const sb = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (sb) {
    try {
      ReactDOM.preconnect(new URL(sb).origin);
    } catch {
      /* malformed env: skip the hint */
    }
  }
}

/* Mirrors PERIODS in lib/politicians/tracker-model.js. */
const PERIOD_KEYS = ['30d', '90d', '6m', '1y', '2y', 'all'];

/* The ranking, monthly counts, top and most held tickers for the first
   paint, computed in SQL on the server and cached for 15 minutes per
   filter set (the same window the /api/politicians/summary route uses).
   The client renders the ranking table from it immediately instead
   of waiting for its own round trip. Null when the database is not
   configured or the RPCs are unavailable: the client then fetches as before
   and falls back to its local model. */
const cachedSummary = unstable_cache(
  async (chamber, party, q, sort, windowDays, ticker) => {
    const summary = await timed(
      '/datasets/politician-tracker',
      readSummary,
      'readSummary',
    )({ chamber, party, q, sort, windowDays, ticker });
    if (summary.error) return null;
    return { ok: true, windowDays, sort, ...summary, error: undefined };
  },
  ['politician-tracker-summary'],
  { revalidate: 900 },
);

/* The page sorts the whole ranking itself (any key, either direction), so
   the server summary is always asked for in volume order and one cached
   summary serves every sort. */
async function initialSummaryFor({ chamber, party, q, period, ticker }) {
  try {
    return await timed('/datasets/politician-tracker', cachedSummary, 'cachedSummary')(
      chamberParam(chamber ? chamber.toLowerCase() : null),
      partyParam(party),
      queryParam(q || null),
      'volume',
      daysParam(String(periodMeta(period).days)),
      tickerParam(ticker),
    );
  } catch {
    return null;
  }
}

const str = (v) => (typeof v === 'string' ? v : null);

/* Query params the page honours on first paint: ?member= opens the panel,
   ?chamber= (from the old per-chamber redirects) preselects the chamber
   filter, ?party=, ?sort=, ?dir=, ?period=, ?ticker= and ?q= restore the toolbar. Defaults are omitted
   from the URL the page writes back. */
export default async function Page(props) {
  const searchParams = await props.searchParams;
  preconnectPortraits();
  const ch = String(str(searchParams?.chamber) || '').toLowerCase();
  const party = String(str(searchParams?.party) || '').toUpperCase();
  const sort = str(searchParams?.sort);
  const period = str(searchParams?.period);
  const initial = {
    initialMember: str(searchParams?.member),
    initialChamber: ch === 'house' ? 'House' : ch === 'senate' ? 'Senate' : null,
    initialParty: ['D', 'R', 'I'].includes(party) ? party : null,
    initialSort: ['volume', 'ratio', 'trades', 'latest'].includes(sort) ? sort : 'volume',
    initialDir: str(searchParams?.dir) === 'asc' ? 'asc' : 'desc',
    initialTicker: tickerParam(str(searchParams?.ticker)),
    initialPeriod: PERIOD_KEYS.includes(period) ? period : '1y',
    initialQuery: str(searchParams?.q) || '',
  };
  const [initialSummary, stateTrades] = await Promise.all([
    timed(
      '/datasets/politician-tracker',
      initialSummaryFor,
      'initialSummaryFor',
    )({
      chamber: initial.initialChamber,
      party: initial.initialParty,
      q: initial.initialQuery,
      period: initial.initialPeriod,
      ticker: initial.initialTicker,
    }),
    timed('/datasets/politician-tracker', getStateTrades, 'getStateTrades')(),
  ]);
  return (
    <>
      <PoliticianTracker {...initial} initialSummary={initialSummary} stateTrades={stateTrades} />
      <ProfileLinks />
    </>
  );
}
