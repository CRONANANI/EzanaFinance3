'use client';

/**
 * Global Empire Lighthouse (/datasets/global-empire-lighthouse), client side:
 * the toolbar, headline counts, shared filters and the order of the sections.
 * Each section is its own file in this folder; every score, rank and composite
 * comes from the shared empire model, and nothing here scores anything.
 *
 * URL: ?country=<ISO3> opens a profile, ?dim=<id> expands a dimension,
 * ?scope= and ?year= set the population and reporting year, and ?layers=
 * (Market Analysis, "Show me data") maps to a dimension. The query is read in
 * a small Suspense-wrapped component so the rest still renders on the server.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePublishTicker } from '@/components/datasets/ticker-slot';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import { HubBar } from '@/components/datasets/hub/HubClient';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { DEFAULT_SCOPE, dimensionScopeFor, scopeLabel, scopeOptions } from '@/lib/empire/scopes';
import { PAGE_PATH, compositeTableRows, resolveEmpireQuery } from './empire-rankings-model';
import {
  coverageCounts,
  explorerRows,
  modelForYear,
  momentum,
  observedSet,
  rawLookup,
  selectableYears,
  yearlyComposites,
} from './lighthouse-model';
import { CountryPicker, Section } from './parts';
import { CompareCard, RankingsCard } from './Rankings';
import { ExplorerCard } from './Explorer';
import { ProfileCard } from './Profile';
import { DimensionsCard } from './Dimensions';
import { DebtCard, MomentumCard, ScaleCard } from './Structure';
import { MacroCard, RiskCard, SanctionsCard } from './Intel';
import { DatasetsCard } from './Datasets';
import { MethodologyCard } from './Methodology';

const KEYS = ['dim', 'country', 'layers', 'scope', 'year'];

function QuerySync({ onChange }) {
  const sp = useSearchParams();
  const key = sp?.toString() || '';
  useEffect(() => {
    onChange({
      ...Object.fromEntries(KEYS.map((k) => [k, sp?.get(k) || null])),
      hash: window.location.hash,
    });
    // `key` captures every change to the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, onChange]);
  return null;
}

/** Which Global Power Map layers the reader arrived with. */
function LayersBanner({ raw }) {
  const [closed, setClosed] = useState(null);
  const layers = (raw || '')
    .split(',')
    .map((s) => s.trim().replace(/_/g, ' '))
    .filter(Boolean);
  if (!layers.length || closed === raw) return null;
  return (
    <p className="gel-banner" role="status">
      <i className="bi bi-layers" aria-hidden="true" />
      <span>
        Showing data for your Global Power Map layers: <b>{layers.join(', ')}</b>
      </span>
      <button
        type="button"
        data-native-button
        className="gel-icon"
        onClick={() => setClosed(raw)}
        aria-label="Dismiss"
      >
        <i className="bi bi-x-lg" aria-hidden="true" />
      </button>
    </p>
  );
}

function Kpis({ counts, model, onCoverage }) {
  const items = [
    ['bi-globe2', 'Registered countries and economies', counts.registered, 'coverage'],
    ['bi-trophy', 'Composite-ranked', counts.ranked, 'coverage'],
    ['bi-bullseye', 'Active dimensions', `${model.liveDims.length} of ${model.totalDims}`],
    [
      'bi-pie-chart',
      'Ranking coverage',
      counts.rankedPct == null ? 'N/A' : `${counts.rankedPct.toFixed(1)}%`,
      'coverage',
      'Ranked countries as a share of registered ones. This is not the share with any data loaded.',
    ],
    ['bi-calendar3', 'Reporting year', model.year],
  ];
  return (
    <ul className="gel-kpis" aria-label="Snapshot at a glance">
      {items.map(([icon, label, value, go, title]) => {
        const body = (
          <>
            <i className={`bi ${icon}`} aria-hidden="true" />
            <span className="gel-kpi-l">{label}</span>
            <b className="gel-mono">{value}</b>
          </>
        );
        return (
          <li key={label} title={title}>
            {go ? (
              <button type="button" data-native-button className="gel-kpi" onClick={onCoverage}>
                {body}
              </button>
            ) : (
              <span className="gel-kpi">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function EmpireRankingsClient({
  empire,
  history = null,
  movers = { status: 'error' },
  risk = { status: 'error' },
  sanctions = { status: 'error' },
  datasets = [],
  ezanaql = null,
}) {
  const router = useRouter();
  const [query, setQuery] = useState({
    dim: null,
    country: null,
    scope: DEFAULT_SCOPE,
    year: null,
  });
  const [layers, setLayers] = useState(null);
  const [picked, setPicked] = useState([null, null]);
  const [methodOpen, setMethodOpen] = useState(false);

  const years = useMemo(() => (empire ? selectableYears(empire, history) : []), [empire, history]);
  const year = query.year && years.includes(query.year) ? query.year : (empire?.year ?? null);
  const base = useMemo(() => modelForYear(empire, history, empire?.year), [empire, history]);
  const model = useMemo(
    () => (year === empire?.year ? base : modelForYear(empire, history, year)),
    [base, empire, history, year],
  );
  const available = Boolean(model?.liveDims.length);
  const liveIds = useMemo(() => (base ? base.liveDims.map((d) => d.id) : []), [base]);
  const isoSet = useMemo(() => new Set((base?.countries || []).map((c) => c.iso)), [base]);

  const goTo = useRef(null); // element id to reveal after the next render
  const first = useRef(true);
  const onQuery = useCallback(
    (params) => {
      const r = resolveEmpireQuery(params, liveIds, isoSet);
      setLayers(params.layers);
      setQuery({
        dim: r.dimId,
        country: r.country,
        scope: r.scope,
        year: Number(params.year) || null,
      });
      if (!first.current) return;
      first.current = false;
      if (r.focus === 'dim' || /^#dim-/.test(params.hash || '')) goTo.current = `dim-${r.dimId}`;
      else if (r.focus === 'composite') goTo.current = 'composite';
      else if (r.country) goTo.current = 'country-profile';
    },
    [liveIds, isoSet],
  );

  const reveal = useCallback((id) => {
    const el = document.getElementById(id);
    if (!el) return false;
    const top = el.getBoundingClientRect().top;
    if (top >= 60 && top < window.innerHeight * 0.5) return true;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    return true;
  }, []);
  useEffect(() => {
    /* Kept until the target exists: on arrival this runs once before the query
       has opened the section it points at. */
    if (goTo.current && reveal(goTo.current)) goTo.current = null;
  }, [query, reveal]);

  /* Shallow URL update. `layers` drops out once the reader picks something. */
  const write = useCallback(
    (patch, go = null) => {
      const next = { ...query, ...patch };
      goTo.current = go;
      setQuery(next);
      const qs = new URLSearchParams();
      if (next.dim) qs.set('dim', next.dim);
      if (next.country) qs.set('country', next.country);
      if (next.scope !== DEFAULT_SCOPE) qs.set('scope', next.scope);
      if (next.year && next.year !== empire?.year) qs.set('year', String(next.year));
      const s = qs.toString();
      router.replace(s ? `${PAGE_PATH}?${s}` : PAGE_PATH, { scroll: false });
    },
    [query, router, empire],
  );
  const openCountry = useCallback(
    (iso) => iso && write({ country: iso }, 'country-profile'),
    [write],
  );
  const openDim = useCallback((id) => write({ dim: id }, id ? `dim-${id}` : null), [write]);

  const scope = query.scope;
  const scopeName = scopeLabel(scope);
  const observed = useMemo(() => observedSet(empire), [empire]);
  const raw = useMemo(() => rawLookup(empire), [empire]);
  const composites = useMemo(
    () => yearlyComposites(history, empire?.methodology?.minDimensions ?? 8),
    [history, empire],
  );
  const rows = useMemo(
    () => (available ? explorerRows(model, scope, observed) : []),
    [available, model, scope, observed],
  );
  const counts = useMemo(
    () => (available ? coverageCounts(model, observed) : null),
    [available, model, observed],
  );
  const prevYear = year - 1;
  const movement = useMemo(() => {
    const m = available ? momentum(model, history, composites, prevYear, year, scope) : null;
    return m?.panel ? new Map(m.rows.map((r) => [r.iso, r.moved])) : null;
  }, [available, model, history, composites, prevYear, year, scope]);
  const scopes = useMemo(
    () =>
      base
        ? scopeOptions(base.metaByCode).map((o) => ({
            value: o.id,
            label: `${o.label} (${o.count})`,
          }))
        : [],
    [base],
  );

  /* The comparison opens on the two highest-ranked countries in view. */
  const [cmpA, cmpB] = useMemo(() => {
    const top = rows.filter((r) => r.present).map((r) => r.iso);
    const a = picked[0] || top.find((i) => i !== picked[1]) || null;
    return [a, picked[1] || top.find((i) => i !== a) || null];
  }, [picked, rows]);
  const compareIsos = useMemo(() => [cmpA, cmpB], [cmpA, cmpB]);
  const pick = (slot, iso) =>
    setPicked(
      iso === compareIsos[1 - slot]
        ? [cmpB, cmpA] // choosing the other side's country swaps them
        : slot === 0
          ? [iso, cmpB]
          : [cmpA, iso],
    );
  /* "Compare" on any row keeps the first country and replaces the second. */
  const compareWith = (iso) => {
    if (compareIsos.includes(iso)) {
      reveal('section-energy-power');
      return;
    }
    setPicked([cmpA, iso]);
    requestAnimationFrame(() => reveal('section-energy-power'));
  };

  /* The belt always carries the published snapshot's own ranking, whatever the
     filters say, so its ranks never change meaning. */
  const ticker = useMemo(
    () =>
      base?.liveDims.length
        ? compositeTableRows(base, DEFAULT_SCOPE)
            .filter((r) => r.rank != null)
            .slice(0, 30)
            .map((r) => ({
              id: r.iso,
              lead: `#${r.rank}`,
              main: r.country,
              value: r.composite.toFixed(1),
            }))
        : undefined,
    [base],
  );
  const openRef = useRef(openCountry);
  openRef.current = openCountry;
  const onTicker = useCallback((it) => openRef.current(it?.id), []);
  usePublishTicker({
    items: ticker,
    onSelect: onTicker,
    ariaLabel: `Composite ranking, ${empire?.year ?? ''} annual snapshot`,
  });

  const dirty =
    query.dim || query.country || query.scope !== DEFAULT_SCOPE || year !== empire?.year;
  const profileRow = rows.find((r) => r.iso === query.country);
  const reason = profileRow
    ? profileRow.unranked
    : query.country && !observed.has(query.country)
      ? 'not_loaded'
      : 'not_in_scope';
  const at = history ? history.years.indexOf(year) + 1 : 0;
  const trend =
    query.country && composites[query.country]
      ? {
          years: history.years.slice(0, at),
          points: composites[query.country].slice(0, at).map((v) => ({ v })),
        }
      : null;

  return (
    <div className="dsx-page">
      <Suspense fallback={null}>
        <QuerySync onChange={onQuery} />
      </Suspense>
      <main className="dsx-main gel">
        <h1 className="sr-only">Global Empire Lighthouse</h1>

        <div className="gel-toolbar">
          <Link href="/market-analysis" className="gel-tab">
            <i className="bi bi-arrow-left" aria-hidden="true" /> Back to Global Market Analysis
          </Link>
          {available ? (
            <span className="gel-status">
              <i className="bi bi-patch-check" aria-hidden="true" /> Published snapshot · annual
              data, {empire.year} · {empire.methodology?.version || 'methodology N/A'}
            </span>
          ) : null}
          <HubQueryLink dimension="lighthouse" />
        </div>

        <LayersBanner raw={layers} />

        {available ? (
          <>
            <Kpis
              counts={counts}
              model={model}
              onCoverage={() => {
                setMethodOpen(true);
                reveal('methodology');
              }}
            />
            <div className="gel-filterbar" role="search" aria-label="Filter the page">
              <CountryPicker
                model={base}
                onPick={openCountry}
                label="Search countries by name or code"
                placeholder="Search any country, ranked or not"
              />
              <EzDropdown
                size="sm"
                label="Population"
                options={scopes}
                value={scope}
                onChange={(v) => write({ scope: v })}
              />
              <EzDropdown
                size="sm"
                label="Reporting year"
                options={years.map((y) => ({ value: y, label: String(y) }))}
                value={year}
                onChange={(v) => write({ year: v })}
              />
              <EzDropdown
                size="sm"
                label="Dimension"
                options={[
                  { value: '', label: 'All dimensions' },
                  ...model.liveDims.map((d) => ({ value: d.id, label: d.name })),
                ]}
                value={query.dim || ''}
                onChange={(v) => openDim(v || null)}
              />
              <button
                type="button"
                data-native-button
                className="gel-tab"
                disabled={!dirty}
                onClick={() => {
                  setPicked([null, null]);
                  write({ dim: null, country: null, scope: DEFAULT_SCOPE, year: null });
                }}
              >
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" /> Reset
              </button>
            </div>

            <div className="gel-row gel-row--75">
              <RankingsCard
                rows={rows}
                scopeName={scopeName}
                year={year}
                compareIsos={compareIsos}
                onOpen={openCountry}
                onCompare={compareWith}
              />
              {cmpA && cmpB ? (
                <CompareCard
                  model={model}
                  rows={rows}
                  a={cmpA}
                  b={cmpB}
                  onPick={pick}
                  year={year}
                />
              ) : null}
            </div>

            {query.country ? (
              <ProfileCard
                model={model}
                iso={query.country}
                scope={scope}
                scopeName={scopeName}
                reason={reason}
                trend={trend}
                year={year}
                onClose={() => write({ country: null })}
                onDim={openDim}
                onCompare={compareWith}
              />
            ) : null}

            <ExplorerCard
              model={model}
              rows={rows}
              movement={movement}
              prevYear={prevYear}
              year={year}
              scopeName={scopeName}
              selected={query.country}
              compareIsos={compareIsos}
              onOpen={openCountry}
              onCompare={compareWith}
              onDim={openDim}
            />

            <DimensionsCard
              model={model}
              empire={empire}
              history={history}
              raw={raw}
              scope={dimensionScopeFor(scope)}
              scopeName={scopeName}
              dimId={query.dim}
              onDim={openDim}
              onOpen={openCountry}
              selected={query.country}
            />

            {history ? (
              <MomentumCard
                model={model}
                history={history}
                composites={composites}
                scope={scope}
                scopeName={scopeName}
                year={year}
                compareIsos={compareIsos}
                onOpen={openCountry}
              />
            ) : null}

            <div className="gel-row">
              <ScaleCard empire={empire} raw={raw} selected={query.country} onOpen={openCountry} />
              <DebtCard empire={empire} raw={raw} selected={query.country} onOpen={openCountry} />
            </div>
          </>
        ) : (
          <p className="gel-empty" role="status">
            Rankings are refreshing. Scores load from the World Bank every Monday.
          </p>
        )}

        <MacroCard movers={movers} model={base} />
        <div className="gel-row">
          <RiskCard risk={risk} model={base} />
          <SanctionsCard sanctions={sanctions} />
        </div>
        <DatasetsCard items={datasets} />
        <Section id="ezanaql" title="Query with EzanaQL" className="gel-ql">
          {ezanaql ? (
            <HubBar
              dimension="lighthouse"
              seedQuery={ezanaql.seed}
              examplePrompts={ezanaql.prompts}
            />
          ) : (
            <p className="gel-empty">EzanaQL opens here when a dataset in this group is live.</p>
          )}
        </Section>
        {available ? (
          <MethodologyCard
            key={methodOpen ? 'open' : 'closed'}
            model={model}
            empire={empire}
            counts={counts}
            observed={observed}
            open={methodOpen}
          />
        ) : null}
      </main>
    </div>
  );
}
