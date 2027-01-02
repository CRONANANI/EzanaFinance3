'use client';

/**
 * Armed Conflict Tracker (Nov 7): organized violence worldwide from the UCDP Georeferenced
 * Event Dataset. Every figure comes from the server (no sample data).
 *
 *   01 Headline measures   deaths (with UCDP's range), active conflicts, countries, civilians
 *   02 Conflict map        1 degree event cells over a country choropleth: 3M / 12M / 36M,
 *                          by violence type; beside it, the fastest-rising countries
 *   03 Country panel       opens on a map, table or ticker pick (shared with Sonar)
 *   04 Monthly deaths      36 months stacked by type, preliminary months hatched
 *   05 Countries           sortable ranking with region filter
 *   06 Conflicts | Regions the deadliest conflicts; deaths by region vs the prior year
 *   07 About this data     definitions, releases, coverage, attribution
 *
 * One selection (the country) is shared by the map, rising list, table, ticker and panel.
 */
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import { usePublishTicker } from '@/components/datasets/ticker-slot';
import ConflictCountryPanel from '@/components/conflict/ConflictCountryPanel';
import ConflictMonthlyChart from '@/components/conflict/ConflictMonthlyChart';
import { overviewKpis, risingCountries, tickerItems, dayLabel } from '@/lib/ucdp/view';
import {
  useSonarPageContext,
  useSonarPageFacts,
} from '@/components/sonar/companion/SonarCompanionContext';
import { countryFigure } from '@/lib/sonar/companion/page-findings';
import ConflictMap from './ConflictMap';
import CountryTable from './CountryTable';
import { ConflictsCard, RegionsCard, AboutCard, RisingCard } from './Cards';
import './conflict-page.css';

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function ConflictClient({ overview, initialMap, world, initialCountry = null }) {
  const [iso3, setIso3] = useState(initialCountry?.iso3 || null);
  const [country, setCountry] = useState(initialCountry);
  const [countryState, setCountryState] = useState(initialCountry ? 'ready' : 'idle');
  const panelRef = useRef(null);
  const reqId = useRef(0);

  useSonarPageContext(
    iso3 && country?.iso3 === iso3 && country?.name
      ? { entity: { type: 'country', id: iso3, name: country.name } }
      : null,
  );

  const pick = useCallback((code) => setIso3((cur) => (cur === code ? null : code)), []);

  /* The country panel: one fetch per pick; the server's ?country= answer is reused. */
  useEffect(() => {
    if (!iso3) {
      setCountry(null);
      setCountryState('idle');
      return undefined;
    }
    if (country?.iso3 === iso3) return undefined;
    const id = ++reqId.current;
    const ctrl = new AbortController();
    setCountryState('loading');
    fetch(`/api/datasets/conflict/country?iso3=${iso3}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (id !== reqId.current) return;
        if (res.status === 404) return setCountryState('none');
        if (!res.ok) return setCountryState('error');
        setCountry(await res.json());
        setCountryState('ready');
      })
      .catch((e) => {
        if (e?.name !== 'AbortError' && id === reqId.current) setCountryState('error');
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso3]);

  /* Keep ?country= in the address so a pick can be shared. */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (iso3) url.searchParams.set('country', iso3);
    else url.searchParams.delete('country');
    window.history.replaceState(null, '', url);
  }, [iso3]);

  useEffect(() => {
    if (iso3 && countryState === 'ready' && country?.iso3 === iso3 && !initialCountry) {
      panelRef.current?.scrollIntoView({
        behavior: reducedMotion() ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryState, iso3]);

  const items = useMemo(() => tickerItems(overview), [overview]);
  const onTickerSelect = useCallback((it) => setIso3(it._iso3), []);
  usePublishTicker({
    items,
    onSelect: onTickerSelect,
    ariaLabel: 'Deadliest countries for organized violence over the last 12 months',
  });

  const kpis = overviewKpis(overview);
  const rising = risingCountries(overview);
  /* 100 or more recorded deaths and a year to compare with: risingCountries() */
  useSonarPageFacts(
    rising[0]
      ? countryFigure('deathsChange', {
          iso3: rising[0].iso3,
          name: rising[0].country,
          value: rising[0].change / 100,
          asOf: overview?.asof || null,
        })
      : null,
  );

  return (
    <div className="cfx-page">
      <header className="cfx-header">
        {/* Dec 3, 2026: no visible page title or description; the heading stays for screen readers. */}
        <h1 className="cfx-title sr-only">Armed conflict tracker</h1>
      </header>

      <HubQueryLink dimension="lighthouse" />

      {!overview ? (
        <section className="cfx-card cfx-empty">
          <i className="bi bi-globe2" aria-hidden="true" />
          <p>Conflict data has not loaded yet. It refreshes weekly from UCDP.</p>
        </section>
      ) : (
        <div className="cfx-main">
          <p className="cfx-asof">
            Latest recorded event {dayLabel(overview.asof)}. Last 12 months:{' '}
            {dayLabel(overview.window?.from)} to {dayLabel(overview.window?.to)}.
          </p>

          <SummaryMetrics label="Headline measures">
            {kpis.map((k) => (
              <SummaryMetric
                key={k.id}
                label={k.label}
                context={
                  k.delta || k.sub ? (
                    <>
                      {k.delta ? (
                        <span className={`cfx-delta ${k.delta.up ? 'is-up' : 'is-down'}`}>
                          {k.delta.text}
                        </span>
                      ) : null}
                      {k.delta && k.sub ? ' ' : null}
                      {k.sub}
                    </>
                  ) : null
                }
              >
                {k.value}
              </SummaryMetric>
            ))}
          </SummaryMetrics>

          <div className="cfx-pair">
            <ConflictMap
              world={world}
              initial={initialMap}
              overview={overview}
              selected={iso3}
              onPick={pick}
            />
            <RisingCard rows={rising} selected={iso3} onPick={pick} />
          </div>

          {iso3 ? (
            <section
              className="cfx-card cfx-country"
              ref={panelRef}
              aria-live="polite"
              aria-labelledby="cfx-country-h"
            >
              {countryState === 'ready' && country ? (
                <ConflictCountryPanel
                  data={country}
                  onClose={() => setIso3(null)}
                  headingId="cfx-country-h"
                />
              ) : (
                <p className="cfx-note" id="cfx-country-h">
                  {countryState === 'loading'
                    ? 'Loading the country picture...'
                    : countryState === 'none'
                      ? 'UCDP has no recorded events for this country in the last three years.'
                      : 'The country picture could not be loaded. Try again shortly.'}
                </p>
              )}
            </section>
          ) : null}

          <section className="cfx-card" aria-labelledby="cfx-monthly-h">
            <div className="cfx-card-head">
              <h2 className="cfx-card-title" id="cfx-monthly-h">
                Deaths in organized violence by month
              </h2>
              <span className="cfx-chip">Worldwide · 36 months</span>
            </div>
            <ConflictMonthlyChart monthly={overview.monthly} months={36} height={220} />
          </section>

          <CountryTable overview={overview} selected={iso3} onPick={pick} />

          <div className="cfx-pair cfx-pair--even">
            <ConflictsCard conflicts={overview.conflicts} />
            <RegionsCard regions={overview.regions} />
          </div>

          <AboutCard overview={overview} />
        </div>
      )}
    </div>
  );
}
