'use client';

/**
 * US Equities Portfolio workspace (Dec 6 2026): the Portfolio view of /company-research.
 * One research surface instead of four calculator cards: controls, snapshot, performance
 * against a benchmark, allocation, risk diagnostics, stress testing, allocation models,
 * Monte Carlo, the holdings table and deterministic observations.
 *
 * Every figure comes from the reader's selected portfolio (connected, mock, or the
 * clearly labelled sample). Sources are never combined. History, benchmark and risk load
 * and fail independently. docs/redesigns/us-equities-portfolio/IMPLEMENTATION.md.
 */
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { Spinner } from '@/components/ds/Spinner';
import { useAskSonar } from '@/components/watchlist/monitor/useAskSonar';
import { modelVisible } from '@/lib/research/research-filters';
import {
  BENCHMARKS,
  PERIODS,
  SOURCES,
  allocation,
  availablePeriods,
  compareSeries,
  observations,
  seriesBasis,
  snapshot,
} from '@/lib/portfolio-research/model';
import { usePortfolioResearch } from './usePortfolioResearch';
import { PerformanceChart } from './PerformanceChart';
import {
  Allocation,
  Head,
  HoldingsTable,
  Observations,
  RiskDiagnostics,
  StateLine,
  TextToggle,
} from './Sections';
import { MonteCarloSection, OptimizationSection, StressSection } from './ModelSections';
import { NA, day, money, pct, pts, stamp, tone } from './format';
import { useSonarPageFacts } from '@/components/sonar/companion/SonarCompanionContext';
import { holdingFacts, withRiskFindings } from '@/lib/sonar/companion/page-findings';
import './portfolio-workspace.css';

function exportCsv(positions, invested, label) {
  const head = [
    'ticker',
    'security',
    'sector',
    'market_value',
    'weight_pct',
    'cost_basis',
    'price_as_of',
    'source',
  ];
  const esc = (v) =>
    v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const lines = [head.join(',')].concat(
    positions.map((p) =>
      [
        p.ticker,
        p.name,
        p.sector || 'Unclassified',
        p.value.toFixed(2),
        invested > 0 ? ((p.value / invested) * 100).toFixed(2) : '',
        p.cost ?? '',
        p.asOf || '',
        label,
      ]
        .map(esc)
        .join(','),
    ),
  );
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `ezana-portfolio-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Kpi({ label, children, sub }) {
  return (
    <div className="pfw-kpi">
      <dt>{label}</dt>
      <dd className="pfw-kpi__v">{children}</dd>
      {sub ? <dd className="pfw-kpi__s">{sub}</dd> : null}
    </div>
  );
}

function EmptyChoice({ hasMock, onPick }) {
  return (
    <section className="pfw-empty" aria-labelledby="pfw-empty-h">
      <h2 id="pfw-empty-h" className="pfw-title">
        No connected portfolio yet
      </h2>
      <p className="pfw-sub">
        Portfolio research runs on holdings you choose. Nothing is filled in for you.
      </p>
      <div className="pfw-empty__actions">
        <Link href="/home" className="pfw-run">
          <i className="bi bi-link-45deg" aria-hidden="true" /> Connect a brokerage on Home
        </Link>
        {hasMock ? (
          <button
            type="button"
            data-native-button
            className="pfw-link"
            onClick={() => onPick('mock')}
          >
            Use my mock portfolio
          </button>
        ) : (
          <Link href="/trading/mock" className="pfw-link">
            Start a mock portfolio
          </Link>
        )}
        <button
          type="button"
          data-native-button
          className="pfw-link"
          onClick={() => onPick('sample')}
        >
          Explore a sample analysis
        </button>
      </div>
    </section>
  );
}

export function PortfolioWorkspace({ filters, onOpenCompany, onSelection }) {
  const [picked, setPicked] = useState(null);
  const [benchmark, setBenchmark] = useState('SPY');
  const [period, setPeriod] = useState('1Y');
  const askSonar = useAskSonar();

  /* The source is the reader's choice; the default is the first real one available. */
  const probe = usePortfolioResearch({ source: picked || 'none', benchmark });
  const conn = probe.holdings.connected?.positions?.length || 0;
  const mockN = probe.holdings.mock?.positions?.length || 0;
  const ready = probe.holdings.status === 'ready';
  useEffect(() => {
    if (!ready || picked) return;
    if (conn) setPicked('connected');
    else if (mockN) setPicked('mock');
  }, [ready, picked, conn, mockN]);
  const source = picked || 'none';
  const d = probe;

  const options = [
    conn ? { value: 'connected', label: `${SOURCES.connected} (${conn})` } : null,
    mockN ? { value: 'mock', label: `${SOURCES.mock} (${mockN})` } : null,
    { value: 'sample', label: SOURCES.sample },
  ].filter(Boolean);

  const snap = useMemo(() => snapshot(d.positions, d.cash), [d.positions, d.cash]);
  const alloc = useMemo(() => allocation(d.positions, 'sector'), [d.positions]);
  const periods = useMemo(
    () => (d.series.data ? availablePeriods(d.series.data) : []),
    [d.series.data],
  );
  const activePeriod = periods.includes(period) ? period : periods[periods.length - 1] || period;
  const cmp = useMemo(
    () => (d.series.data ? compareSeries(d.series.data, d.bench.data, activePeriod) : null),
    [d.series.data, d.bench.data, activePeriod],
  );
  /* Dec 27 2026: tell the page (and through it Sonar) which portfolio, benchmark and period
     are selected. The sample is not the reader's, so it is never offered as theirs. */
  useEffect(() => {
    onSelection?.(
      source === 'mock' || source === 'connected'
        ? { source, benchmark, period: activePeriod }
        : null,
    );
  }, [onSelection, source, benchmark, activePeriod]);
  /* Dec 27 2026: the holdings and the figures on this page that stand out, so Sonar suggests
     questions about them. Beta and correlation are the risk report's, against the S&P 500; a
     return beside the benchmark counts only without outside cash flows (the mock account). */
  const report = d.risk.status === 'ready' && !d.risk.data?.empty ? d.risk.data : null;
  useSonarPageFacts(
    ready && source !== 'sample'
      ? withRiskFindings(
          holdingFacts(
            source === 'none'
              ? []
              : (d.positions || []).map((p) => ({
                  ...p,
                  sector: d.sectorOf?.[p.ticker] || p.sector,
                })),
            { cash: d.cash },
          ),
          {
            period: activePeriod,
            relativeReturn:
              source === 'mock' && cmp?.benchmarkPct != null
                ? cmp.portfolioPct - cmp.benchmarkPct
                : null,
            beta: benchmark === 'SPY' ? report?.beta : null,
            correlation: benchmark === 'SPY' ? report?.correlation : null,
            volatilityRatio:
              benchmark === 'SPY' && report?.benchmarkVolatility > 0
                ? report.volatility / report.benchmarkVolatility
                : null,
            trackingError: benchmark === 'SPY' ? report?.trackingError : null,
            drawdown: report?.maxDrawdown,
            basis: 'replay',
            holdings: report?.holdings,
          },
        )
      : null,
  );
  const basis = seriesBasis(source, d.series.body);
  const obs = useMemo(
    () => observations({ snap, alloc, risk: d.risk.status === 'ready' ? d.risk.data : null }),
    [snap, alloc, d.risk],
  );
  const benchLabel = BENCHMARKS.find((b) => b.value === benchmark)?.label || benchmark;
  const models = filters?.portfolio?.models || [];
  const optModels = ['mpt', 'bl'].filter((m) =>
    modelVisible(models, m === 'bl' ? 'black_litterman' : 'mpt'),
  );

  if (!ready) {
    return (
      <div className="pfw" aria-busy="true">
        <StateLine loading>Loading your portfolios</StateLine>
      </div>
    );
  }

  if (source === 'none') {
    return (
      <div className="pfw">
        <EmptyChoice hasMock={mockN > 0} onPick={setPicked} />
      </div>
    );
  }

  const sample = source === 'sample';
  /* A KPI vs the benchmark is only meaningful without external cash flows (mock). */
  const relative =
    source === 'mock' && cmp?.benchmarkPct != null ? cmp.portfolioPct - cmp.benchmarkPct : null;

  return (
    <div className="pfw">
      <div className="pfw-controls" role="toolbar" aria-label="Portfolio controls">
        <div className="pfw-ctrl">
          <span className="pfw-cap">Portfolio</span>
          <EzDropdown
            size="sm"
            label="Portfolio"
            value={source}
            options={options}
            onChange={setPicked}
          />
        </div>
        <div className="pfw-ctrl">
          <span className="pfw-cap">Benchmark</span>
          <EzDropdown
            size="sm"
            label="Benchmark"
            value={benchmark}
            options={BENCHMARKS}
            onChange={setBenchmark}
            disabled={sample}
          />
        </div>
        <div className="pfw-ctrl">
          <span className="pfw-cap">Period</span>
          <TextToggle
            label="Analysis period"
            options={PERIODS.map((p) => [p, p])}
            value={activePeriod}
            onChange={setPeriod}
            disabled={PERIODS.filter((p) => !periods.includes(p))}
          />
        </div>
        <span className="pfw-ctrl pfw-muted">
          {d.series.status === 'loading' || d.risk.status === 'loading' ? (
            <Spinner size={12} />
          ) : (
            <i className="bi bi-clock" aria-hidden="true" />
          )}
          {sample ? 'Illustrative values' : `Read ${stamp(d.holdings.readAt) || NA}`}
        </span>
        <div className="pfw-actions">
          <button type="button" data-native-button className="pfw-act" onClick={d.refresh}>
            <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Refresh
          </button>
          <button
            type="button"
            data-native-button
            className="pfw-act"
            onClick={() => exportCsv(d.positions, snap.invested, SOURCES[source])}
            disabled={!d.positions.length}
          >
            <i className="bi bi-download" aria-hidden="true" /> Export
          </button>
        </div>
      </div>

      {sample ? (
        <p className="pfw-banner" role="note">
          <i className="bi bi-info-circle" aria-hidden="true" />
          <span>
            <strong>Sample portfolio.</strong> Ten illustrative holdings to show how the tools work.
            None of these values, weights or results are yours.
          </span>
        </p>
      ) : null}

      <dl className="pfw-kpis">
        <Kpi
          label={sample ? 'Sample value' : 'Market value'}
          sub={
            sample
              ? 'Illustrative'
              : `${snap.count} holdings${snap.cash > 0 ? `, ${money(snap.cash)} cash` : ''}${snap.oldestPrice ? `, prices as of ${day(snap.oldestPrice)}` : ''}`
          }
        >
          <span className="ds-num">{money(snap.total)}</span>
        </Kpi>
        <Kpi
          label={`${activePeriod} change`}
          sub={
            cmp?.portfolioPct != null
              ? basis.returnKind
              : sample
                ? 'No history for the sample'
                : 'Needs value history'
          }
        >
          <span className={`ds-num ${tone(cmp?.portfolioPct)}`}>
            {pct(cmp?.portfolioPct, 1, { sign: true })}
          </span>
        </Kpi>
        <Kpi
          label={`vs ${benchmark}`}
          sub={
            relative != null
              ? `${benchmark} ${pct(cmp.benchmarkPct, 1, { sign: true })}, same days`
              : source === 'connected'
                ? 'Not compared: account value includes deposits and withdrawals'
                : 'Needs portfolio and benchmark history'
          }
        >
          <span className={`ds-num ${tone(relative)}`}>{pts(relative)}</span>
        </Kpi>
        <Kpi
          label="Gain on cost"
          sub={
            snap.gainOnCost != null
              ? `Against recorded cost basis${snap.costCoverage < 1 ? `, ${Math.round(snap.costCoverage * 100)}% of holdings` : ''}; not a time-weighted return`
              : 'No cost basis recorded'
          }
        >
          <span className={`ds-num ${tone(snap.gainOnCostPct)}`}>
            {pct(snap.gainOnCostPct, 1, { sign: true })}
          </span>
        </Kpi>
        <Kpi label="Largest position" sub={`Top five ${pct(snap.top5)} of invested value`}>
          <span className="ds-num">
            {snap.largest
              ? `${snap.largest.ticker || snap.largest.name} ${pct(snap.largest.weight)}`
              : NA}
          </span>
        </Kpi>
      </dl>

      <section className="pfw-sec" aria-labelledby="pfw-perf-h">
        <Head
          id="pfw-perf-h"
          title="Performance"
          sub={
            cmp?.rows?.length
              ? `${basis.label}. Cumulative % change, ${day(cmp.from)} to ${day(cmp.to)}`
              : 'Cumulative % change against the benchmark'
          }
        >
          {cmp?.rows?.length ? (
            <span className="pfw-legend" aria-hidden="true">
              <span className="pfw-legend__p" /> Portfolio
              {cmp.benchmarkAligned ? (
                <>
                  <span className="pfw-legend__b" /> {benchLabel}
                </>
              ) : null}
            </span>
          ) : null}
        </Head>
        {sample ? (
          <StateLine>
            The sample portfolio has no history, so no performance is drawn. Current exposure and
            the models below still apply.
          </StateLine>
        ) : d.series.status === 'loading' ? (
          <StateLine loading>Loading value history</StateLine>
        ) : d.series.status === 'error' ? (
          <StateLine onRetry={d.refresh}>Value history could not be read just now.</StateLine>
        ) : d.series.status === 'unsupported' || !cmp?.rows?.length ? (
          <StateLine>
            Not enough recorded history to chart performance yet. Daily snapshots build it over
            time; a curve is not reconstructed from today&apos;s holdings.
          </StateLine>
        ) : (
          <>
            <PerformanceChart rows={cmp.rows} benchmarkLabel={benchLabel} />
            <p className="pfw-note">
              Both lines start at 0% on the first day both have a close, using days both observed.
              {d.bench.status === 'error'
                ? ' The benchmark could not be read just now; the portfolio is shown alone.'
                : ''}
              {basis.partial ? ` ${basis.partial}` : ''}
            </p>
          </>
        )}
      </section>

      <div className="pfw-row">
        <Allocation positions={d.positions} sectorsState={d.sectors.status} />
        <RiskDiagnostics risk={d.risk} snap={snap} source={source} onRetry={d.retryRisk} />
      </div>

      {modelVisible(models, 'stress') ? (
        <StressSection positions={d.positions} sample={sample} />
      ) : null}
      {optModels.length ? (
        <OptimizationSection positions={d.positions} cash={d.cash} models={optModels} />
      ) : null}
      {modelVisible(models, 'monte_carlo') ? (
        <MonteCarloSection key={source} startValue={snap.total} />
      ) : null}

      <Observations items={sample ? [] : obs} onAsk={askSonar} />
      <HoldingsTable
        positions={d.positions}
        invested={snap.invested}
        riskRows={d.risk.status === 'ready' ? d.risk.data.holdings : null}
        onOpen={onOpenCompany || (() => {})}
        onAsk={askSonar}
        sample={sample}
      />

      <section className="pfw-sec pfw-sec--quiet" aria-labelledby="pfw-attr-h">
        <Head id="pfw-attr-h" title="Attribution" />
        <p className="pfw-note">
          Not shown: contribution over a period needs historical weights or transactions for each
          holding. Applying today&apos;s weights to past returns would misstate it. The holdings
          table shows each position&apos;s gain on cost instead.
        </p>
      </section>
    </div>
  );
}

export default PortfolioWorkspace;
