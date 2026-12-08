import Link from 'next/link';
import { SITE_URL } from '@/lib/brand';
import { PARTY_LABEL, STATE_NAMES, fmtDate } from '@/lib/politicians/public-profile';
import { getIndexableMembers, getSlugIndex } from '@/lib/politicians/public-profile-store';
import './politicians.css';
import '../../styles/home-canvas.css';

/* Directory of public member profiles (Dec 2026): only members whose
   disclosures pass the profile threshold (public-profile.js) are listed,
   the same set the sitemap carries. Server-rendered. */

export const revalidate = 3600;

const URL = `${SITE_URL}/politicians`;
const TITLE = 'Congressional Stock Trades by Member';
const DESCRIPTION =
  'Public profiles of the members of Congress with the most periodic transaction reports on file: disclosed stock trades, owners, value ranges, filing delays and the original House and Senate filings.';

export const metadata = {
  title: `${TITLE} | Ezana`,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    type: 'website',
    url: URL,
    siteName: 'Ezana',
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export default async function PoliticiansIndex() {
  const [members, index] = await Promise.all([getIndexableMembers(), getSlugIndex()]);
  if (!members || !index) throw new Error('Congressional disclosures are unavailable right now.');
  const rows = members
    .filter((m) => index.byBioguide.get(m.bioguideId))
    .sort((a, b) => b.trades - a.trades);
  const groups = [
    ['House', rows.filter((m) => m.chamber === 'house')],
    ['Senate', rows.filter((m) => m.chamber === 'senate')],
  ];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${URL}#page`,
    url: URL,
    name: TITLE,
    description: DESCRIPTION,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    inLanguage: 'en',
  };

  return (
    <main className="pol-page ez-canvas">
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <header className="pol-head">
        <h1 className="pol-title">{TITLE}</h1>
        <p className="pol-lede">
          {rows.length} members with at least twelve disclosed transactions across three or more
          securities. Each profile lists every periodic transaction report on file with a link to
          the original filing. For every member, ranked and filterable, use the{' '}
          <Link href="/datasets/politician-tracker">Politician Tracker</Link>.
        </p>
      </header>
      {groups.map(([label, list]) =>
        list.length ? (
          <section key={label} className="pol-sec" aria-labelledby={`pol-dir-${label}`}>
            <div className="pol-sechead">
              <h2 id={`pol-dir-${label}`} className="pol-h2">
                {label}
              </h2>
              <p className="pol-count pol-mono">{list.length} members</p>
            </div>
            <div
              className="pol-scroll"
              role="region"
              aria-labelledby={`pol-dir-${label}`}
              tabIndex={0}
            >
              <table className="pol-table">
                <thead>
                  <tr>
                    <th scope="col">Member</th>
                    <th scope="col">Party</th>
                    <th scope="col">State</th>
                    <th scope="col" className="pol-num">
                      Transactions on file
                    </th>
                    <th scope="col" className="pol-num">
                      Latest transaction
                    </th>
                    <th scope="col" className="pol-num">
                      Most disclosed
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((m) => (
                    <tr key={m.bioguideId}>
                      <td>
                        <Link href={`/politicians/${index.byBioguide.get(m.bioguideId)}`}>
                          {m.name}
                        </Link>
                      </td>
                      <td>{PARTY_LABEL[m.party] || 'N/A'}</td>
                      <td>{STATE_NAMES[m.state] || m.state || 'N/A'}</td>
                      <td className="pol-num pol-mono">{m.trades.toLocaleString('en-US')}</td>
                      <td className="pol-num pol-mono pol-nowrap">{fmtDate(m.lastTrade)}</td>
                      <td className="pol-num pol-mono">{m.topTickers.join(' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null,
      )}
      <p className="pol-foot">
        Counts are rows on file in our congressional disclosure records, before duplicate reports
        are merged on each profile. Ezana is not affiliated with any member of Congress.
      </p>
    </main>
  );
}
