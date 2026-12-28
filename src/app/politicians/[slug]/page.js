import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { SITE_URL } from '@/lib/brand';
import {
  BIOGUIDE_RE,
  PAGE_SIZE,
  PARTY_LABEL,
  fmtDate,
  filterDisclosures,
  officeLine,
  pageCount,
  sortDisclosures,
} from '@/lib/politicians/public-profile';
import {
  getConnections,
  getFreshness,
  getIndexableMembers,
  getProfile,
  getSlugIndex,
} from '@/lib/politicians/public-profile-store';
import { currentFederalFiscalYear } from '@/lib/usaspending';
import { ActivityByYear, RangeBars } from './charts';
import '../politicians.css';
import '../../../styles/home-canvas.css';

/* Public politician profile (Dec 2026). Server-rendered: every heading,
   figure, table row and link below is in the HTML a crawler or a reader
   with JavaScript off receives. Filters, sorting and pages are plain links.
   Data: the same congressional-trade tables the Politician Tracker reads,
   cached for an hour (public-profile-store.js). */

export const revalidate = 3600;

const SORTS = ['filed', 'traded', 'ticker', 'amount', 'lag'];
const OWNERS = ['SP', 'JT', 'DC', 'none'];

function readQuery(sp) {
  const one = (k) => (typeof sp?.[k] === 'string' ? sp[k] : null);
  const ticker = (one('ticker') || '').toUpperCase();
  const page = Math.max(1, Math.min(500, Math.round(Number(one('page')) || 1)));
  return {
    side: ['buy', 'sell'].includes(one('side')) ? one('side') : null,
    owner: OWNERS.includes(one('owner')) ? one('owner') : null,
    ticker: /^[A-Z0-9.\-/]{1,12}$/.test(ticker) ? ticker : null,
    options: one('options') === '1',
    sort: SORTS.includes(one('sort')) ? one('sort') : 'filed',
    dir: one('dir') === 'asc' ? 'asc' : 'desc',
    page,
  };
}

const isFiltered = (q) =>
  Boolean(q.side || q.owner || q.ticker || q.options || q.sort !== 'filed' || q.dir !== 'desc');

function hrefWith(base, q, patch) {
  const next = { ...q, ...patch };
  const p = new URLSearchParams();
  if (next.side) p.set('side', next.side);
  if (next.owner) p.set('owner', next.owner);
  if (next.ticker) p.set('ticker', next.ticker);
  if (next.options) p.set('options', '1');
  if (next.sort && next.sort !== 'filed') p.set('sort', next.sort);
  if (next.dir && next.dir !== 'desc') p.set('dir', next.dir);
  if (next.page && next.page > 1) p.set('page', String(next.page));
  const s = p.toString();
  return `${base}${s ? `?${s}` : ''}#disclosures`;
}

async function resolve(slug) {
  const index = await getSlugIndex();
  if (!index) return { unavailable: true };
  const lower = String(slug || '').toLowerCase();
  if (BIOGUIDE_RE.test(lower)) {
    const canonical = index.byBioguide.get(lower.toUpperCase());
    return canonical ? { redirect: canonical } : { missing: true };
  }
  const bioguide = index.bySlug.get(lower);
  if (!bioguide) return { missing: true };
  if (lower !== slug) return { redirect: lower };
  return { bioguide, index };
}

async function load(slug) {
  const r = await resolve(slug);
  if (r.unavailable) throw new Error('Congressional disclosures are unavailable right now.');
  if (r.missing) notFound();
  if (r.redirect) permanentRedirect(`/politicians/${r.redirect}`);
  const [profile, indexable, freshness] = await Promise.all([
    getProfile(r.bioguide),
    getIndexableMembers(),
    getFreshness(),
  ]);
  if (profile?.error) throw new Error('Congressional disclosures are unavailable right now.');
  if (!profile?.member) notFound();
  const indexableIds = new Set((indexable || []).map((m) => m.bioguideId));
  return {
    slug,
    profile,
    freshness,
    indexable: indexableIds.has(r.bioguide) && profile.disclosures.length > 0,
    others: (indexable || []).filter((m) => m.bioguideId !== r.bioguide),
    byBioguide: r.index.byBioguide,
  };
}

const titleFor = (name) => `${name} Stock Trades & Congressional Disclosures`;

function descriptionFor(p) {
  const s = p.summary;
  const name = p.member.full_name;
  if (!s.count) {
    return `${name}: no periodic transaction reports are on file in Ezana's congressional disclosure records. Source documents, coverage and how members disclose trades.`;
  }
  const latest = s.lastFiled ? ` Latest report on file: ${fmtDate(s.lastFiled)}.` : '';
  return `${s.count} stock and asset transactions disclosed by ${name} in periodic transaction reports, ${s.firstTransaction?.slice(0, 4)} to ${s.lastTransaction?.slice(0, 4)}: dates, tickers, owner, disclosed value ranges and the original filings.${latest}`;
}

export async function generateMetadata(props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const d = await load(params.slug);
  const p = d.profile;
  const q = readQuery(searchParams);
  const base = `${SITE_URL}/politicians/${d.slug}`;
  const filtered = isFiltered(q);
  const title = titleFor(p.member.full_name);
  const description = descriptionFor(p);
  const canonical = !filtered && q.page > 1 ? `${base}?page=${q.page}` : base;
  return {
    title: `${title} | Ezana`,
    description,
    alternates: { canonical },
    robots:
      d.indexable && !filtered ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      type: 'profile',
      url: canonical,
      siteName: 'Ezana',
      title,
      description,
      images: [{ url: `/politicians/${d.slug}/og`, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`/politicians/${d.slug}/og`],
    },
  };
}

/* ── Structured data: only facts the page shows. ─────────────────────── */
function jsonLd(d, base) {
  const m = d.profile.member;
  const s = d.profile.summary;
  const graph = [
    {
      '@type': 'WebPage',
      '@id': `${base}#page`,
      url: base,
      name: titleFor(m.full_name),
      description: descriptionFor(d.profile),
      isPartOf: { '@id': `${SITE_URL}/#website` },
      about: { '@id': `${base}#person` },
      breadcrumb: { '@id': `${base}#breadcrumbs` },
      inLanguage: 'en',
      ...(d.profile.lastAdded ? { dateModified: d.profile.lastAdded } : {}),
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${base}#breadcrumbs`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Politicians', item: `${SITE_URL}/politicians` },
        { '@type': 'ListItem', position: 3, name: m.full_name, item: base },
      ],
    },
    {
      '@type': 'Person',
      '@id': `${base}#person`,
      name: m.full_name,
      ...(m.first_name ? { givenName: m.first_name } : {}),
      ...(m.last_name ? { familyName: m.last_name } : {}),
      ...(m.in_office ? { jobTitle: officeLine(m) } : {}),
      sameAs: [`https://bioguide.congress.gov/search/bio/${m.bioguide_id}`],
    },
  ];
  if (s.count) {
    graph.push({
      '@type': 'Dataset',
      '@id': `${base}#disclosures`,
      name: `${m.full_name} periodic transaction report disclosures`,
      description: `Transactions disclosed by ${m.full_name} under the STOCK Act, as filed with the ${m.chamber === 'senate' ? 'Secretary of the Senate' : 'Clerk of the U.S. House of Representatives'}. Values are the disclosed ranges.`,
      url: `${base}#disclosures`,
      temporalCoverage: `${s.firstTransaction}/${s.lastTransaction}`,
      isAccessibleForFree: true,
      creator: { '@id': `${SITE_URL}/#organization` },
      about: { '@id': `${base}#person` },
      variableMeasured: [
        'Transaction date',
        'Filing date',
        'Ticker',
        'Transaction type',
        'Owner',
        'Disclosed value range',
      ],
      ...(d.profile.lastAdded ? { dateModified: d.profile.lastAdded } : {}),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

/* ── Small pieces ────────────────────────────────────────────────────── */

function Fact({ label, children }) {
  return (
    <div className="pol-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="pol-stat">
      <dt>{label}</dt>
      <dd className="pol-mono">{value}</dd>
      {note ? <dd className="pol-stat__note">{note}</dd> : null}
    </div>
  );
}

const pluralize = (n, one, many = `${one}s`) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const money = (n) =>
  n >= 1e9
    ? `$${(n / 1e9).toFixed(2)}B`
    : n >= 1e6
      ? `$${(n / 1e6).toFixed(2)}M`
      : `$${Math.round(n).toLocaleString('en-US')}`;
const tracker = (params) =>
  `/datasets/politician-tracker?${new URLSearchParams(params).toString()}`;

function SortHead({ label, col, q, base, align }) {
  const on = q.sort === col;
  const dir = on && q.dir === 'desc' ? 'asc' : 'desc';
  return (
    <th
      scope="col"
      className={align === 'right' ? 'pol-num' : undefined}
      aria-sort={on ? (q.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <a href={hrefWith(base, q, { sort: col, dir, page: 1 })} rel="nofollow">
        {label}
        {on ? (
          <i
            className={`bi ${q.dir === 'asc' ? 'bi-arrow-up' : 'bi-arrow-down'}`}
            aria-hidden="true"
          />
        ) : null}
      </a>
    </th>
  );
}

/* ── Page ────────────────────────────────────────────────────────────── */

export default async function PoliticianPage(props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const d = await load(params.slug);
  const { member: m, summary: s, disclosures } = d.profile;
  const q = readQuery(searchParams);
  const path = `/politicians/${d.slug}`;
  const base = `${SITE_URL}${path}`;
  const name = m.full_name;

  const filtered = sortDisclosures(filterDisclosures(disclosures, q), q.sort, q.dir);
  const pages = pageCount(filtered.length);
  const page = Math.min(q.page, pages);
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const spouseShare = s.owners.Spouse ? Math.round((s.owners.Spouse / s.count) * 100) : 0;
  const notStated = s.owners['Not stated'] || 0;

  const topTickers = s.topTickers.slice(0, 12);
  const fy = currentFederalFiscalYear().fyEndYear - 1;
  const lobbyYear = new Date().getUTCFullYear() - 1;
  const connections = s.count
    ? await getConnections(topTickers.map((t) => t.ticker).join(','), fy, lobbyYear)
    : { fiscalYear: null, contracts: [], lobbying: [] };
  const cfy = connections.fiscalYear || fy;
  const others = d.others
    .filter((o) => d.byBioguide.get(o.bioguideId))
    .sort((a, b) => b.trades - a.trades)
    .slice(0, 8);
  const sourceName =
    m.chamber === 'senate'
      ? 'Secretary of the Senate (eFD)'
      : 'Clerk of the U.S. House of Representatives';
  const latestPrimary = disclosures.find((r) => r.sourceKind === 'primary' && r.filedDate);
  const feedRows = disclosures.filter((r) => r.sourceKind === 'feed').length;

  return (
    <main className="pol-page ez-canvas" id="top">
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd(d, base)).replace(/</g, '\\u003c'),
        }}
      />

      <nav className="pol-crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <Link href="/politicians">Politicians</Link>
          </li>
          <li aria-current="page">{name}</li>
        </ol>
      </nav>

      {/* A. Research header */}
      <header className="pol-head">
        <h1 className="pol-title">{titleFor(name)}</h1>
        <p className="pol-lede">
          {s.count
            ? `${pluralize(s.count, 'transaction')} disclosed in ${pluralize(s.filings, 'periodic transaction report')} on file, ${fmtDate(s.firstTransaction)} to ${fmtDate(s.lastTransaction)}. Every row links to the original filing.`
            : 'No periodic transaction reports are on file for this member in our records.'}
        </p>
        <dl className="pol-facts">
          <Fact label="Office">
            {officeLine(m)}
            {m.in_office ? '' : ' (former member)'}
          </Fact>
          <Fact label="Party">{PARTY_LABEL[m.party] || 'Not on record'}</Fact>
          <Fact label="Coverage">
            {s.count ? `${fmtDate(s.firstTransaction)} to ${fmtDate(s.lastTransaction)}` : 'N/A'}
          </Fact>
          <Fact label="Latest report on file">
            {s.latestFiling?.date ? (
              s.latestFiling.url ? (
                <a href={s.latestFiling.url} rel="noopener nofollow" target="_blank">
                  {fmtDate(s.latestFiling.date)}{' '}
                  <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                  <span className="pol-sr"> (opens the filing)</span>
                </a>
              ) : (
                fmtDate(s.latestFiling.date)
              )
            ) : (
              'N/A'
            )}
          </Fact>
          <Fact label="Latest transaction disclosed">{fmtDate(s.lastTransaction)}</Fact>
          <Fact label="Source">{sourceName}, periodic transaction reports</Fact>
          <Fact label="Records last checked">
            {d.freshness?.lastIngest ? fmtDate(d.freshness.lastIngest.slice(0, 10)) : 'N/A'}
          </Fact>
        </dl>
        {s.count > 0 && (spouseShare > 0 || notStated > 0) && (
          <p className="pol-note">
            <i className="bi bi-info-circle" aria-hidden="true" /> Members report trades made by
            their spouse and dependent children as well as their own.
            {spouseShare > 0
              ? ` ${spouseShare}% of these disclosures name the spouse as the owner.`
              : ''}
            {notStated > 0
              ? ` ${pluralize(notStated, 'row')} on record ${notStated === 1 ? 'does' : 'do'} not state an owner; we do not assume one.`
              : ''}{' '}
            A disclosure does not mean {name} personally placed the trade.
          </p>
        )}
      </header>

      {s.count > 0 && (
        <>
          {/* B. Trading overview */}
          <section className="pol-sec" aria-labelledby="pol-overview">
            <h2 id="pol-overview" className="pol-h2">
              Disclosure overview
            </h2>
            <dl className="pol-stats">
              <Stat label="Transactions disclosed" value={s.count.toLocaleString('en-US')} />
              <Stat label="Purchases" value={s.buys.toLocaleString('en-US')} />
              <Stat
                label="Sales"
                value={s.sells.toLocaleString('en-US')}
                note={s.partialSells ? `${s.partialSells} partial` : null}
              />
              <Stat label="Distinct securities" value={s.securities.toLocaleString('en-US')} />
              <Stat label="Reports filed" value={s.filings.toLocaleString('en-US')} />
              <Stat
                label="Median filing delay"
                value={s.medianLagDays == null ? 'N/A' : `${s.medianLagDays} days`}
                note={s.lagSample ? `from ${pluralize(s.lagSample, 'dated row')}` : null}
              />
            </dl>
            {(s.options > 0 || s.exchanges > 0) && (
              <p className="pol-foot">
                {s.options > 0
                  ? `${pluralize(s.options, 'row')} carry the filing's options code. `
                  : ''}
                {s.exchanges > 0
                  ? `${pluralize(s.exchanges, 'row')} ${s.exchanges === 1 ? 'is an exchange' : 'are exchanges'} (for example a spin-off), neither a purchase nor a sale.`
                  : ''}
              </p>
            )}
          </section>

          {/* C. Disclosure history */}
          <section className="pol-sec" id="disclosures" aria-labelledby="pol-history">
            <div className="pol-sechead">
              <h2 id="pol-history" className="pol-h2">
                Disclosure history
              </h2>
              <p className="pol-count pol-mono">
                {filtered.length === disclosures.length
                  ? pluralize(disclosures.length, 'row')
                  : `${filtered.length.toLocaleString('en-US')} of ${disclosures.length.toLocaleString('en-US')} rows`}
              </p>
            </div>
            <nav className="pol-filters" aria-label="Filter disclosures">
              <span className="pol-filters__label">Type</span>
              {[
                [null, 'All'],
                ['buy', 'Purchases'],
                ['sell', 'Sales'],
              ].map(([v, label]) => (
                <a
                  key={label}
                  href={hrefWith(path, q, { side: v, page: 1 })}
                  rel="nofollow"
                  aria-current={q.side === v ? 'true' : undefined}
                >
                  {label}
                </a>
              ))}
              <span className="pol-filters__label">Owner</span>
              {[
                [null, 'All'],
                ['SP', 'Spouse'],
                ['JT', 'Joint'],
                ['DC', 'Child'],
                ['none', 'Not stated'],
              ]
                .filter(
                  ([v]) =>
                    !v ||
                    (v === 'none'
                      ? notStated > 0
                      : s.owners[{ SP: 'Spouse', JT: 'Joint', DC: 'Dependent child' }[v]]),
                )
                .map(([v, label]) => (
                  <a
                    key={label}
                    href={hrefWith(path, q, { owner: v, page: 1 })}
                    rel="nofollow"
                    aria-current={q.owner === v ? 'true' : undefined}
                  >
                    {label}
                  </a>
                ))}
              {s.options > 0 && (
                <a
                  href={hrefWith(path, q, { options: !q.options, page: 1 })}
                  rel="nofollow"
                  aria-current={q.options ? 'true' : undefined}
                >
                  Options only
                </a>
              )}
              {q.ticker && (
                <a
                  href={hrefWith(path, q, { ticker: null, page: 1 })}
                  rel="nofollow"
                  className="pol-chip"
                >
                  {q.ticker} <i className="bi bi-x" aria-hidden="true" />
                  <span className="pol-sr"> (clear ticker filter)</span>
                </a>
              )}
            </nav>

            <div className="pol-scroll" role="region" aria-labelledby="pol-history" tabIndex={0}>
              <table className="pol-table">
                <caption className="pol-sr">
                  Transactions disclosed by {name},{' '}
                  {q.sort === 'filed' ? 'newest filing first' : `sorted by ${q.sort}`}
                </caption>
                <thead>
                  <tr>
                    <SortHead label="Traded" col="traded" q={q} base={path} />
                    <SortHead label="Filed" col="filed" q={q} base={path} />
                    <SortHead label="Security" col="ticker" q={q} base={path} />
                    <th scope="col">Asset type</th>
                    <th scope="col">Transaction</th>
                    <th scope="col">Owner</th>
                    <SortHead
                      label="Disclosed value"
                      col="amount"
                      q={q}
                      base={path}
                      align="right"
                    />
                    <SortHead label="Delay" col="lag" q={q} base={path} align="right" />
                    <th scope="col" className="pol-num">
                      Filing
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id}>
                      <td className="pol-mono pol-nowrap">{fmtDate(r.transactionDate)}</td>
                      <td className="pol-mono pol-nowrap">{fmtDate(r.filedDate)}</td>
                      <td className="pol-sec-cell">
                        {r.ticker ? (
                          <a
                            className="pol-ticker pol-mono"
                            href={hrefWith(path, q, { ticker: r.ticker, page: 1 })}
                            rel="nofollow"
                          >
                            {r.ticker}
                          </a>
                        ) : null}
                        <span className="pol-asset">{r.assetName || 'Name not parsed'}</span>
                      </td>
                      <td className="pol-nowrap">{r.assetType}</td>
                      <td className="pol-nowrap">{r.typeLabel}</td>
                      <td className={r.owner ? 'pol-nowrap' : 'pol-nowrap pol-muted'}>
                        {r.ownerLabel}
                      </td>
                      <td className="pol-num pol-mono pol-nowrap">{r.range}</td>
                      <td className="pol-num pol-mono pol-nowrap">
                        {r.lagDays == null ? 'N/A' : `${r.lagDays}d`}
                      </td>
                      <td className="pol-num pol-nowrap">
                        {r.sourceUrl ? (
                          <a href={r.sourceUrl} rel="noopener nofollow" target="_blank">
                            PDF
                            <span className="pol-sr">
                              {' '}
                              of the filing for this {r.ticker || 'transaction'}
                            </span>{' '}
                            <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                          </a>
                        ) : (
                          'N/A'
                        )}
                        {r.reReportedIn.length ? (
                          <span
                            className="pol-rerep"
                            title="The same transaction appears again in a later report"
                          >
                            also in {r.reReportedIn.length} later report
                            {r.reReportedIn.length > 1 ? 's' : ''}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                  {!shown.length && (
                    <tr>
                      <td colSpan={9} className="pol-empty">
                        No disclosures match these filters.{' '}
                        <a href={`${path}#disclosures`}>Show every row</a>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="pol-tablefoot">
              <span>
                {filtered.length
                  ? `Showing ${((page - 1) * PAGE_SIZE + 1).toLocaleString('en-US')} to ${Math.min(page * PAGE_SIZE, filtered.length).toLocaleString('en-US')} of ${filtered.length.toLocaleString('en-US')}`
                  : 'No rows'}
              </span>
              {pages > 1 && (
                <nav className="pol-pages" aria-label="Disclosure pages">
                  {page > 1 && <a href={hrefWith(path, q, { page: page - 1 })}>Previous</a>}
                  {Array.from({ length: pages }, (_, i) => i + 1)
                    .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2)
                    .map((n) => (
                      <a
                        key={n}
                        href={hrefWith(path, q, { page: n })}
                        aria-current={n === page ? 'page' : undefined}
                      >
                        {n}
                      </a>
                    ))}
                  {page < pages && <a href={hrefWith(path, q, { page: page + 1 })}>Next</a>}
                </nav>
              )}
            </div>
            <p className="pol-foot">
              Traded is the transaction date as reported, not a fill time. Filed is the date the
              report reached the {m.chamber === 'senate' ? 'Senate' : 'House Clerk'}. Delay is the
              days between the two. Values are the ranges the filing discloses, never an exact
              amount.
              {d.profile.merged > 0
                ? ` ${pluralize(d.profile.merged, 'transaction')} reported again in a later filing ${d.profile.merged === 1 ? 'is' : 'are'} shown once, with the later report noted.`
                : ''}
              {s.unclassified > 0
                ? ` Asset type comes from the code printed on the filing; ${pluralize(s.unclassified, 'row')} without a readable code ${s.unclassified === 1 ? 'is' : 'are'} marked Not classified. Open the filing to check whether a row was an option.`
                : ''}
              {feedRows > 0
                ? ` ${pluralize(feedRows, 'recent row')} ${feedRows === 1 ? 'comes' : 'come'} from a disclosure feed while the ${m.chamber === 'senate' ? 'Senate' : 'House Clerk'} index catches up; ${feedRows === 1 ? 'it links' : 'they link'} to the same official PDF.`
                : ''}
            </p>
          </section>

          {/* D. Commonly traded securities */}
          <section className="pol-sec" aria-labelledby="pol-securities">
            <h2 id="pol-securities" className="pol-h2">
              Most frequently disclosed securities
            </h2>
            <div className="pol-split">
              <div
                className="pol-scroll"
                role="region"
                aria-labelledby="pol-securities"
                tabIndex={0}
              >
                <table className="pol-table">
                  <thead>
                    <tr>
                      <th scope="col">Security</th>
                      <th scope="col" className="pol-num">
                        Rows
                      </th>
                      <th scope="col" className="pol-num">
                        Purchases
                      </th>
                      <th scope="col" className="pol-num">
                        Sales
                      </th>
                      <th scope="col" className="pol-num">
                        Latest
                      </th>
                      <th scope="col" className="pol-num">
                        Research
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {topTickers.map((t) => (
                      <tr key={t.ticker}>
                        <td className="pol-sec-cell">
                          <a
                            className="pol-ticker pol-mono"
                            href={hrefWith(path, q, { ticker: t.ticker, page: 1 })}
                            rel="nofollow"
                          >
                            {t.ticker}
                          </a>
                          <span className="pol-asset">{t.name}</span>
                          {t.options ? (
                            <span className="pol-tag">{pluralize(t.options, 'option line')}</span>
                          ) : null}
                        </td>
                        <td className="pol-num pol-mono">{t.count}</td>
                        <td className="pol-num pol-mono">{t.buys}</td>
                        <td className="pol-num pol-mono">{t.sells}</td>
                        <td className="pol-num pol-mono pol-nowrap">{fmtDate(t.last)}</td>
                        <td className="pol-num pol-nowrap">
                          <Link href={tracker({ ticker: t.ticker })}>
                            Who in Congress trades {t.ticker}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pol-charts">
                <ActivityByYear years={s.years} />
                <RangeBars ranges={s.ranges} total={s.count} />
              </div>
            </div>
            <p className="pol-foot">
              Counted from the disclosure rows above, one row per transaction line. A count is not a
              position size: values are ranges, and a purchase line can be an option or a fund unit.
            </p>
          </section>

          {/* E. Government data connections */}
          <section className="pol-sec" aria-labelledby="pol-gov">
            <h2 id="pol-gov" className="pol-h2">
              Government data on these companies
            </h2>
            <p className="pol-body">
              Federal contracts and lobbying reports for the companies {name} has disclosed most
              often. This is context from separate public datasets. A company appearing in both a
              member&apos;s disclosures and in contract or lobbying records does not show any
              connection between the two, and nothing here suggests the member influenced an award,
              a report or a bill.
            </p>
            <div className="pol-split pol-split--even">
              <div>
                <h3 className="pol-h3">Federal contract obligations, FY{cfy}</h3>
                {connections.contracts.length ? (
                  <table className="pol-table">
                    <thead>
                      <tr>
                        <th scope="col">Company</th>
                        <th scope="col" className="pol-num">
                          Obligated
                        </th>
                        <th scope="col">Largest agency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {connections.contracts.map((c) => (
                        <tr key={c.ticker}>
                          <td>
                            <span className="pol-ticker pol-mono">{c.ticker}</span>
                            <span className="pol-asset">{c.recipients.join(', ')}</span>
                          </td>
                          <td className="pol-num pol-mono">{money(c.total)}</td>
                          <td>{c.topAgency || 'N/A'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="pol-muted">
                    None of these companies is among the largest contract recipients we map to a
                    ticker for FY{cfy}.
                  </p>
                )}
                <p className="pol-foot">
                  Source: USAspending.gov award data, the 1,000 largest recipients of FY{cfy}{' '}
                  (October to September), mapped to a ticker only when the recipient is unambiguous.{' '}
                  <Link href="/datasets/government/contracts">Government Contracts</Link>
                </p>
              </div>
              <div>
                <h3 className="pol-h3">Lobbying reports, {lobbyYear}</h3>
                {connections.lobbying.length ? (
                  <table className="pol-table">
                    <thead>
                      <tr>
                        <th scope="col">Company</th>
                        <th scope="col" className="pol-num">
                          Reports
                        </th>
                        <th scope="col" className="pol-num">
                          Filing firms
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {connections.lobbying.map((l) => (
                        <tr key={l.ticker}>
                          <td>
                            <span className="pol-ticker pol-mono">{l.ticker}</span>
                          </td>
                          <td className="pol-num pol-mono">{l.reports}</td>
                          <td className="pol-num pol-mono">{l.registrants}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="pol-muted">
                    No lobbying reports name these companies as the client in {lobbyYear}.
                  </p>
                )}
                <p className="pol-foot">
                  Source: Senate Lobbying Disclosure Act filings (lda.gov), original quarterly
                  reports naming the company as client, amendments excluded. Filing firms counts the
                  company and any outside lobbying firms. Clients are matched to a ticker by exact
                  legal name. <Link href="/datasets/government/lobbying">Lobbying</Link>
                </p>
              </div>
            </div>
            <h3 className="pol-h3">Committee assignments</h3>
            {d.profile.committees.length ? (
              <ul className="pol-list">
                {d.profile.committees.map((c) => (
                  <li key={c.name}>
                    {c.name}
                    {c.sub ? ' (subcommittee)' : ''}
                    {c.title ? `, ${c.title}` : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pol-muted">
                No current committee assignments are listed for {name} in the congressional
                committee roster.
              </p>
            )}
          </section>
        </>
      )}

      {/* F. Performance methodology */}
      <section className="pol-sec" aria-labelledby="pol-perf">
        <h2 id="pol-perf" className="pol-h2">
          Why there is no return figure on this page
        </h2>
        <p className="pol-body">
          A periodic transaction report gives a date and a value range, not a price, a share count
          or a fill time, and option lines need their strike and expiry from the filing&apos;s
          description. Any return built from these reports would be an estimate presented as a
          result, so we do not show one, and no figure here is a personal portfolio return or a net
          worth. Price moves after a disclosed date describe the security, not what the filer
          earned.
        </p>
      </section>

      {/* G. Questions */}
      <section className="pol-sec" aria-labelledby="pol-faq">
        <h2 id="pol-faq" className="pol-h2">
          Questions about {name}&apos;s disclosures
        </h2>
        <div className="pol-faq">
          <h3 className="pol-h3">What are {name}&apos;s latest disclosed stock trades?</h3>
          <p className="pol-body">
            {s.count
              ? `The newest report on file was filed on ${fmtDate(s.latestFiling?.date)}, and the latest transaction date disclosed is ${fmtDate(s.lastTransaction)}. The table above lists every disclosure, newest filing first.${latestPrimary && s.latestFiling?.date !== latestPrimary.filedDate ? ` The newest report in the official House Clerk index we hold is dated ${fmtDate(latestPrimary.filedDate)}.` : ''}`
              : `No periodic transaction reports are on file for ${name} in our records.`}
          </p>
          <h3 className="pol-h3">How are congressional stock trades disclosed?</h3>
          <p className="pol-body">
            Under the STOCK Act, members of Congress file a periodic transaction report for
            purchases, sales and exchanges of stocks, bonds, options and other securities over
            $1,000. House reports go to the Clerk of the House and are published on{' '}
            <a
              href="https://disclosures-clerk.house.gov/FinancialDisclosure"
              rel="noopener"
              target="_blank"
            >
              the Clerk&apos;s disclosure site
            </a>
            ; Senate reports go to the Secretary of the Senate.
          </p>
          <h3 className="pol-h3">Do the disclosures include trades by a spouse?</h3>
          <p className="pol-body">
            Yes. Reports cover the member, their spouse and dependent children, and each line
            carries an owner code: SP for spouse, JT for joint, DC for dependent child.
            {s.count && spouseShare
              ? ` For ${name}, ${spouseShare}% of the rows on file name the spouse.`
              : ''}
          </p>
          <h3 className="pol-h3">How long after a trade does a disclosure become public?</h3>
          <p className="pol-body">
            The House Ethics Committee&apos;s instructions set the deadline at 30 days from being
            made aware of the transaction, and no later than 45 days after it.
            {s.medianLagDays != null
              ? ` Across the dated rows for ${name}, the median gap between the transaction and the filing is ${s.medianLagDays} days.`
              : ''}{' '}
            <a href="https://ethics.house.gov/" rel="noopener" target="_blank">
              House Committee on Ethics
            </a>
          </p>
          <h3 className="pol-h3">Can investors know the exact amount of a trade?</h3>
          <p className="pol-body">
            No. Reports disclose a value range, such as $1,001 to $15,000 or $1,000,001 to
            $5,000,000. Ezana shows the range as filed and never converts it into a single number.
          </p>
          <h3 className="pol-h3">How should options transactions be read?</h3>
          <p className="pol-body">
            An options line is a purchase or sale of option contracts, or their exercise, not a
            trade in the common stock itself. The filing&apos;s description gives the strike price,
            expiry and number of contracts. Rows marked Options here carry the filing&apos;s own
            options code; open the PDF for the details.
          </p>
        </div>
      </section>

      {/* H. Related research */}
      <section className="pol-sec" aria-labelledby="pol-related">
        <h2 id="pol-related" className="pol-h2">
          Related research
        </h2>
        <ul className="pol-related">
          <li>
            <Link href={tracker({ member: m.bioguide_id })}>
              {name} in the Politician Tracker: activity by period and the members who trade most
              alike
            </Link>
          </li>
          <li>
            <Link href="/datasets/politician-tracker">
              Politician Tracker: every member&apos;s disclosed trades, ranked
            </Link>
          </li>
          <li>
            <Link href="/datasets/government/contracts">
              Government Contracts: federal awards by company and agency
            </Link>
          </li>
          <li>
            <Link href="/datasets/government/lobbying">
              Lobbying: quarterly reports by client and issue
            </Link>
          </li>
          <li>
            <Link href="/datasets/committees">Congressional committees and their members</Link>
          </li>
        </ul>
        {others.length > 0 && (
          <>
            <h3 className="pol-h3">Other members&apos; disclosures</h3>
            <ul className="pol-others">
              {others.map((o) => (
                <li key={o.bioguideId}>
                  <Link href={`/politicians/${d.byBioguide.get(o.bioguideId)}`}>
                    {o.name} stock trades
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/politicians">All member profiles</Link>
              </li>
            </ul>
          </>
        )}
        <p className="pol-foot">
          Ezana is not affiliated with {name} or any member of Congress. This page reports public
          filings and is not investment advice. Official biography:{' '}
          <a
            href={`https://bioguide.congress.gov/search/bio/${m.bioguide_id}`}
            rel="noopener"
            target="_blank"
          >
            Biographical Directory of the U.S. Congress
          </a>
          .
        </p>
      </section>
    </main>
  );
}
