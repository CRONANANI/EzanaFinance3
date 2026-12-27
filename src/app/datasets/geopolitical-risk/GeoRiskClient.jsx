'use client';

/**
 * Geopolitical Risk Indices (Dec 2026 redesign, prefix gpr).
 *
 *   status line   frequency, data through, last loaded
 *   01 Global     five figures (Echo stat tiles, flush to both margins), the
 *                 global index since 1985 with its threats and acts
 *                 sub-indexes and labelled spikes; spikes with a known event
 *                 pulse and open the event panel (?event=YYYY-MM); beside the
 *                 chart, how US sectors moved when each event hit
 *   02 Moves      largest rises since last month; highest against the
 *                 country's own average (both respect the authors' caveat
 *                 that country indexes are not a cross-country ranking)
 *   03 Countries  searchable, sortable table with a ten-year sparkline;
 *                 a row opens the country panel (?country=ISO3)
 *   04 Source     method, citation, licence, caveat
 *
 * Flat canvas: no card fills, borders or shadows; hairlines between rows;
 * mono figures; text-only toggles. Every figure comes from the server.
 */
import {
  useSonarPageContext,
  useSonarPageFacts,
} from '@/components/sonar/companion/SonarCompanionContext';
import { countryFigure } from '@/lib/sonar/companion/page-findings';
import { useCallback, useEffect, useMemo, useState } from 'react';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import { usePublishTicker } from '@/components/datasets/ticker-slot';
import { aboveOwnAverage, biggestRises, monthLabel, num, signed } from '@/lib/lighthouse/gpr-model';
import { GlobalChart, Sparkline } from './charts';
import CountryPanel from './CountryPanel';
import EventPanel from './EventPanel';
import { SectorTable, useSectorMoves } from './SectorMoves';
import { eventForMonth } from '@/lib/lighthouse/gpr-events';
import './geopolitical-risk.css';

const SORTS = {
  name: (c) => c.name,
  latest: (c) => c.latest ?? -1,
  change: (c) => c.change ?? -Infinity,
  avg12: (c) => c.avg12 ?? -1,
  longRun: (c) => c.longRun ?? -1,
  vsOwn: (c) => c.vsOwn ?? -1,
};

function stampLabel(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function Delta({ value, digits = 2, unit = '' }) {
  if (value == null) return <span className="gpr-na">N/A</span>;
  /* Direction follows the figure as shown, so -0.004 reads 0.00, flat. */
  const shown = Number(Number(value).toFixed(digits));
  const dir = shown > 0 ? 'up' : shown < 0 ? 'down' : 'flat';
  return (
    <span className={`gpr-delta gpr-delta--${dir}`}>
      <i
        className={`bi ${dir === 'up' ? 'bi-arrow-up-right' : dir === 'down' ? 'bi-arrow-down-right' : 'bi-dash'}`}
        aria-hidden="true"
      />
      {signed(value, digits)}
      {unit}
      <span className="sr-only">{dir === 'up' ? ' (rise)' : dir === 'down' ? ' (fall)' : ''}</span>
    </span>
  );
}

function StateNote({ kind, children, onRetry }) {
  return (
    <p className={`gpr-state gpr-state--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <i
        className={`bi ${kind === 'error' ? 'bi-exclamation-triangle' : kind === 'partial' ? 'bi-info-circle' : 'bi-hourglass'}`}
        aria-hidden="true"
      />
      <span>{children}</span>
      {onRetry && (
        <button type="button" className="gpr-textbtn" onClick={onRetry}>
          Retry
        </button>
      )}
    </p>
  );
}

export default function GeoRiskClient({
  status,
  error,
  months,
  recentFrom,
  syncedAt,
  global,
  countries,
  initialCountry,
  initialEvent = null,
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState({ key: 'latest', dir: 'desc' });
  const [open, setOpen] = useState(
    initialCountry && countries.some((c) => c.iso3 === initialCountry) ? initialCountry : null,
  );
  const [openEvent, setOpenEvent] = useState(eventForMonth(initialEvent) ? initialEvent : null);
  const sonarCountry = open ? countries.find((c) => c.iso3 === open) : null;
  useSonarPageContext(
    sonarCountry
      ? { entity: { type: 'country', id: sonarCountry.iso3, name: sonarCountry.name } }
      : null,
  );
  const moves = useSectorMoves();
  const ok = status === 'ok' || status === 'partial';
  const recentMonths = useMemo(() => months.slice(recentFrom), [months, recentFrom]);
  const latestMonth = global?.latest?.month || countries[0]?.month || null;

  /* Keep ?country= in the address so a country can be shared; Back closes it. */
  useEffect(() => {
    const url = new URL(window.location.href);
    if (open) url.searchParams.set('country', open);
    else url.searchParams.delete('country');
    if (openEvent) url.searchParams.set('event', openEvent);
    else url.searchParams.delete('event');
    window.history.replaceState(null, '', url);
  }, [open, openEvent]);

  /* One drawer at a time. */
  const showEvent = useCallback((m) => {
    setOpen(null);
    setOpenEvent(m);
  }, []);
  const showCountry = useCallback((iso3) => {
    setOpenEvent(null);
    setOpen(iso3);
  }, []);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = needle
      ? countries.filter(
          (c) => c.name.toLowerCase().includes(needle) || c.iso3.toLowerCase().includes(needle),
        )
      : countries;
    const f = SORTS[sort.key];
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      if (x < y) return -dir;
      if (x > y) return dir;
      return a.name.localeCompare(b.name);
    });
  }, [countries, q, sort]);

  const rises = useMemo(() => biggestRises(countries), [countries]);
  /* The open country's monthly change, or the largest rise in the table. */
  const moved = sonarCountry || rises[0] || null;
  useSonarPageFacts(
    moved?.change != null
      ? countryFigure('riskIndexChange', {
          iso3: moved.iso3,
          name: moved.name,
          value: moved.change,
          asOf: moved.month,
        })
      : null,
  );
  const above = useMemo(() => aboveOwnAverage(countries), [countries]);

  const tickerItems = useMemo(
    () =>
      [...countries]
        .filter((c) => c.change != null)
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
        .slice(0, 24)
        .map((c) => ({
          id: c.iso3,
          lead: c.iso3,
          main: c.name,
          value: `${num(c.latest)} (${signed(c.change)})`,
          _iso3: c.iso3,
        })),
    [countries],
  );
  const onTickerSelect = useCallback((it) => showCountry(it._iso3), [showCountry]);
  usePublishTicker({
    items: tickerItems,
    onSelect: onTickerSelect,
    ariaLabel: 'Largest monthly moves in country geopolitical risk indexes',
  });

  const sortBy = (key) =>
    setSort((s) => ({
      key,
      dir: s.key === key && s.dir === 'desc' ? 'asc' : key === 'name' ? 'asc' : 'desc',
    }));
  const ariaSort = (key) =>
    sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const Head = ({ k, children, align }) => (
    <th scope="col" className={align === 'right' ? 'gpr-num' : undefined} aria-sort={ariaSort(k)}>
      <button
        type="button"
        className="gpr-sort"
        data-on={sort.key === k || undefined}
        onClick={() => sortBy(k)}
      >
        {children}
        {sort.key === k && (
          <i
            className={`bi ${sort.dir === 'asc' ? 'bi-arrow-up' : 'bi-arrow-down'}`}
            aria-hidden="true"
          />
        )}
      </button>
    </th>
  );

  const openCountry = countries.find((c) => c.iso3 === open) || null;

  return (
    <div className="gpr-page">
      <header className="gpr-header">
        {/* Dec 3, 2026: no visible page title or description; the heading stays for screen readers. */}
        <h1 className="sr-only">Geopolitical risk indices</h1>
        <p className="gpr-status">
          <span>Monthly</span>
          {latestMonth && <span>Data through {monthLabel(latestMonth)}</span>}
          {syncedAt && <span>Loaded {stampLabel(syncedAt)}</span>}
          {countries.length > 0 && <span>{countries.length} country indexes</span>}
        </p>
      </header>

      <HubQueryLink dimension="lighthouse" />

      {status === 'error' && (
        <StateNote kind="error" onRetry={() => window.location.reload()}>
          {error || 'The geopolitical risk index could not be read.'} This is a read problem, not
          missing data.
        </StateNote>
      )}
      {status === 'empty' && (
        <StateNote kind="empty">
          No index data is loaded yet. The index is published monthly and loaded weekly.
        </StateNote>
      )}
      {status === 'partial' && (
        <StateNote kind="partial">
          The threats and acts sub-indexes could not be read; the global and country indexes are
          complete.
        </StateNote>
      )}

      {ok && global && (
        <>
          {/* 01 Global index */}
          <section className="gpr-sec" aria-labelledby="gpr-global">
            <div className="gpr-sechead">
              <h2 id="gpr-global" className="gpr-h2">
                Global geopolitical risk
              </h2>
              <span
                className="gpr-info"
                title="The share of articles in ten leading newspapers that discuss adverse geopolitical events and threats, scaled so the 1985 to 2019 average is 100."
              >
                <i className="bi bi-info-circle" aria-hidden="true" />
                <span className="sr-only">
                  The share of articles in ten leading newspapers that discuss adverse geopolitical
                  events and threats, scaled so the 1985 to 2019 average is 100.
                </span>
              </span>
            </div>
            <dl className="gpr-kpis">
              <div className="gpr-kpi">
                <dt>Global index, {monthLabel(global.latest?.month)}</dt>
                <dd className="gpr-kpi__value">{num(global.latest?.value, 1)}</dd>
                <dd className="gpr-kpi__sub">
                  <Delta value={global.change} digits={1} /> from {num(global.latest?.prior, 1)}
                </dd>
              </div>
              <div className="gpr-kpi">
                <dt>Against the 1985 to 2019 average</dt>
                <dd className="gpr-kpi__value">
                  {global.vsBaselinePct == null ? 'N/A' : `${signed(global.vsBaselinePct, 0)}%`}
                </dd>
                <dd className="gpr-kpi__sub">Average {num(global.baseline, 1)}</dd>
              </div>
              <div className="gpr-kpi">
                <dt>Threats sub-index</dt>
                <dd className="gpr-kpi__value">{num(global.threats?.value, 1)}</dd>
                <dd className="gpr-kpi__sub">
                  {global.threats ? (
                    <>
                      <Delta
                        value={
                          global.threats.prior == null
                            ? null
                            : global.threats.value - global.threats.prior
                        }
                        digits={1}
                      />{' '}
                      on the month
                    </>
                  ) : (
                    'N/A'
                  )}
                </dd>
              </div>
              <div className="gpr-kpi">
                <dt>Acts sub-index</dt>
                <dd className="gpr-kpi__value">{num(global.acts?.value, 1)}</dd>
                <dd className="gpr-kpi__sub">
                  {global.acts ? (
                    <>
                      <Delta
                        value={
                          global.acts.prior == null ? null : global.acts.value - global.acts.prior
                        }
                        digits={1}
                      />{' '}
                      on the month
                    </>
                  ) : (
                    'N/A'
                  )}
                </dd>
              </div>
              <div className="gpr-kpi">
                <dt>12-month range</dt>
                <dd className="gpr-kpi__value">
                  {num(global.low12, 1)} to {num(global.high12, 1)}
                </dd>
                <dd className="gpr-kpi__sub">Monthly readings</dd>
              </div>
            </dl>
            <div className="gpr-chartgrid">
              <GlobalChart
                months={months}
                global={global}
                onEvent={showEvent}
                activeEvent={openEvent}
              />
              <SectorTable moves={moves} onOpen={showEvent} activeEvent={openEvent} />
            </div>
          </section>

          {/* 02 Moves */}
          <section className="gpr-sec gpr-pair" aria-label="Country moves this month">
            <div>
              <h2 className="gpr-h3">Largest rises since last month</h2>
              <p className="gpr-sub">
                Index points, {monthLabel(latestMonth)} against the month before.
              </p>
              <MoveList
                items={rises}
                value={(c) => <Delta value={c.change} />}
                detail={(c) => `${num(c.prior)} to ${num(c.latest)}`}
                onOpen={showCountry}
                empty="No country index rose this month."
              />
            </div>
            <div>
              <h2 className="gpr-h3">Highest against their own average</h2>
              <p className="gpr-sub">
                Latest reading as a multiple of the country&apos;s average since 1985.
              </p>
              <MoveList
                items={above}
                value={(c) => <span className="gpr-mono">{num(c.vsOwn)}×</span>}
                detail={(c) => `${num(c.latest)} against ${num(c.longRun)}`}
                onOpen={showCountry}
                empty="No country is above its own average this month."
              />
            </div>
            <p className="gpr-caveat">
              <i className="bi bi-info-circle" aria-hidden="true" /> Country indexes count articles
              that name a country alongside geopolitical tensions. They show how coverage of one
              country changes over time; they are not a ranking of how dangerous countries are.
            </p>
          </section>

          {/* 03 Countries */}
          <section className="gpr-sec" aria-labelledby="gpr-countries">
            <div className="gpr-sechead">
              <h2 id="gpr-countries" className="gpr-h2">
                Country indexes
              </h2>
              <label className="gpr-search">
                <i className="bi bi-search" aria-hidden="true" />
                <span className="sr-only">Search countries</span>
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by country or code"
                />
              </label>
            </div>
            <div className="gpr-scroll">
              <table className="gpr-table">
                <caption className="sr-only">
                  Country geopolitical risk indexes, {monthLabel(latestMonth)}. Values are the share
                  of articles, in percent.
                </caption>
                <thead>
                  <tr>
                    <Head k="name">Country</Head>
                    <Head k="latest" align="right">
                      {monthLabel(latestMonth)}
                    </Head>
                    <Head k="change" align="right">
                      Change
                    </Head>
                    <Head k="avg12" align="right">
                      12-month avg
                    </Head>
                    <Head k="longRun" align="right">
                      Avg since 1985
                    </Head>
                    <Head k="vsOwn" align="right">
                      Vs own avg
                    </Head>
                    <th scope="col">Last 10 years</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.iso3} data-on={open === c.iso3 || undefined}>
                      <td>
                        <button
                          type="button"
                          className="gpr-country"
                          onClick={() => showCountry(c.iso3)}
                        >
                          <span className="gpr-iso gpr-mono">{c.iso3}</span>
                          {c.name}
                        </button>
                      </td>
                      <td className="gpr-num gpr-mono">{num(c.latest)}</td>
                      <td className="gpr-num gpr-mono">
                        <Delta value={c.change} />
                      </td>
                      <td className="gpr-num gpr-mono">{num(c.avg12)}</td>
                      <td className="gpr-num gpr-mono">{num(c.longRun)}</td>
                      <td className="gpr-num gpr-mono">
                        {c.vsOwn == null ? 'N/A' : `${num(c.vsOwn)}×`}
                      </td>
                      <td className="gpr-sparkcell">
                        <Sparkline values={c.recent} label={`${c.name}, last ten years`} />
                      </td>
                    </tr>
                  ))}
                  {!rows.length && (
                    <tr>
                      <td colSpan={7} className="gpr-empty">
                        No country matches &ldquo;{q}&rdquo;.{' '}
                        <button type="button" className="gpr-textbtn" onClick={() => setQ('')}>
                          Clear the search
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="gpr-fine">
              Values are the share of newspaper articles, in percent, that discuss geopolitical
              tensions and name the country. Change is in index points. Select a country for its
              history since 1985.
            </p>
          </section>
        </>
      )}

      {/* 04 Source */}
      <section className="gpr-sec gpr-source" aria-labelledby="gpr-source">
        <h2 id="gpr-source" className="gpr-h3">
          How we source it
        </h2>
        <p>
          The Geopolitical Risk (GPR) index by Dario Caldara and Matteo Iacoviello counts the share
          of articles in ten leading newspapers that discuss adverse geopolitical events and
          threats. The threats sub-index covers threats of war, military build-ups and nuclear or
          terror threats; the acts sub-index covers the start or escalation of wars and terror acts.
          Caldara and Iacoviello (2022), &ldquo;Measuring Geopolitical Risk,&rdquo; American
          Economic Review. CC BY.
        </p>
        <p>
          The authors publish the index monthly; we load it weekly. Country indexes are comparable
          over time for one country, not across countries. Nothing here is investment advice.
        </p>
      </section>

      {openEvent && eventForMonth(openEvent) && global && (
        <EventPanel
          event={eventForMonth(openEvent)}
          reading={global.series.gpr[months.indexOf(openEvent)] ?? null}
          baseline={global.baseline}
          moves={moves}
          onClose={() => setOpenEvent(null)}
        />
      )}

      {openCountry && (
        <CountryPanel
          country={openCountry}
          recentMonths={recentMonths}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function MoveList({ items, value, detail, onOpen, empty }) {
  if (!items.length) return <p className="gpr-empty">{empty}</p>;
  return (
    <ol className="gpr-moves">
      {items.map((c, i) => (
        <li key={c.iso3}>
          <span className="gpr-mono gpr-rank">{i + 1}</span>
          <button type="button" className="gpr-country" onClick={() => onOpen(c.iso3)}>
            {c.name}
          </button>
          <span className="gpr-moves__detail gpr-mono">{detail(c)}</span>
          <span className="gpr-moves__value">{value(c)}</span>
        </li>
      ))}
    </ol>
  );
}
