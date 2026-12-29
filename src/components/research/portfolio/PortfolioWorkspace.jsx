'use client';

/**
 * US Equities Portfolio workspace (Dec 6 2026): the Portfolio view of /company-research.
 * Order (Dec 28 2026): controls, five summary metrics, performance against a benchmark, then
 * allocation and observations beside risk, the holdings table, and the three modeling tools in
 * one tabbed section.
 *
 * Every figure comes from the reader's selected portfolio (connected, mock, or the
 * clearly labelled sample). Sources are never combined. History, benchmark and risk load
 * and fail independently. docs/redesigns/us-equities-portfolio/IMPLEMENTATION.md.
 */
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { Spinner } from '@/components/ds/Spinner';
import { ActionButton } from '@/components/ds';
import { SummaryMetric, SummaryMetrics } from '@/components/ds/SummaryMetric';
import { DateSelector } from '@/components/ui/DateSelector';
import { SeriesLegend } from '@/components/charts/SeriesLegend';
import { PortfolioComparisonChart } from '@/components/home/PortfolioComparisonChart';
import { indexColor } from '@/lib/home/comparison-rows';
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
  stalePrices,
} from '@/lib/portfolio-research/model';
import { usePortfolioResearch } from './usePortfolioResearch';
import {
  Allocation,
  Head,
  HoldingsTable,
  Observations,
  RiskDiagnostics,
  StateLine,
} from './Sections';
import { ModelingWorkspace } from './ModelSections';
import { NA, day, isStale, money, pct, pts, stamp, sign, tick } from './format';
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
        <ActionButton variant="primary" icon="bi-link-45deg" href="/home">
          Connect a brokerage on Home
        </ActionButton>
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

export function PortfolioWorkspace({
  filters,
  onOpenCompany,
  onSelection,
  query = '',
  onQuery,
  onHoldings,
}) {
  const [picked, setPicked] = useState(null);
  const [benchmark, setBenchmark] = useState('SPY');
  const [period, setPeriod] = useState('1Y');
  const [showBench, setShowBench] = useState(true);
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

  /* The page's search looks through the holdings shown here. */
  useEffect(() => {
    onHoldings?.(d.positions);
  }, [onHoldings, d.positions]);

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
  /* The Home chart's rows: percent from the first shared day, and the account value behind it. */
  const rows = useMemo(
    () =>
      (cmp?.rows || []).map((r) => ({
        at: r.day,
        value: r.value,
        portfolio: r.portfolio * 100,
        ...(r.benchmark == null ? null : { bench: r.benchmark * 100 }),
      })),
    [cmp],
  );
  const stale = useMemo(() => stalePrices(d.positions, isStale), [d.positions]);
  const obs = useMemo(
    () => observations({ snap, alloc, risk: d.risk.status === 'ready' ? d.risk.data : null }),
    [snap, alloc, d.risk],
  );
  const benchLabel = BENCHMARKS.find((b) => b.value === benchmark)?.label || benchmark;
  const models = filters?.portfolio?.models || [];
  /* Only the first load blanks the page: a refresh keeps the holdings, and any modeling results,
     in place while it reads. */
  if (!ready && !d.positions.length) {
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

  const benchName = benchLabel.replace(/ \([A-Z]+\)$/, '');
  const span = rows.length ? (Date.parse(cmp.to) - Date.parse(cmp.from)) / 86400000 : 0;
  const lines = [
    {
      key: 'portfolio',
      label: 'Portfolio',
      color: 'var(--emerald)',
      pct: cmp?.portfolioPct,
      on: true,
    },
    ...(cmp?.benchmarkAligned
      ? [
          {
            key: 'bench',
            label: benchName,
            color: indexColor('S&P 500'),
            pct: cmp.benchmarkPct,
            on: showBench,
          },
        ]
      : []),
  ].map((l) => ({ ...l, pctText: pct(l.pct, 1, { sign: true }), disabled: l.pct == null }));

  return (
    <div className="pfw">
      <div className="pfw-controls" role="toolbar" aria-label="Portfolio controls">
        <EzDropdown label="Portfolio" value={source} options={options} onChange={setPicked} />
        <EzDropdown
          label="Benchmark"
          value={benchmark}
          options={BENCHMARKS}
          onChange={setBenchmark}
          disabled={sample}
        />
        <div className="pfw-actions">
          <span className="pfw-read">
            {d.series.status === 'loading' || d.risk.status === 'loading' ? (
              <Spinner size={12} />
            ) : (
              <i className="bi bi-clock" aria-hidden="true" />
            )}
            {sample ? 'Illustrative values' : `Read ${stamp(d.holdings.readAt) || NA}`}
          </span>
          <button type="button" data-native-button className="pfw-act" onClick={d.refresh}>
            <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Refresh
          </button>
          <ActionButton
            icon="bi-download"
            onClick={() => exportCsv(d.positions, snap.invested, SOURCES[source])}
            disabled={!d.positions.length}
          >
            Export
          </ActionButton>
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

      <div>
        <SummaryMetrics label="Portfolio summary">
          <SummaryMetric
            label={sample ? 'Sample value' : 'Market value'}
            context={
              sample
                ? 'Illustrative'
                : `${snap.count} holding${snap.count === 1 ? '' : 's'}${snap.cash > 0 ? `, ${money(snap.cash)} cash` : ''}`
            }
          >
            {money(snap.total)}
          </SummaryMetric>
          <SummaryMetric
            label={activePeriod === 'ALL' ? 'Change, all history' : `${activePeriod} change`}
            tone={sign(cmp?.portfolioPct)}
            na={cmp?.portfolioPct == null}
            context={
              cmp?.portfolioPct != null
                ? source === 'mock'
                  ? 'Simulated return'
                  : 'Account value, with cash flows'
                : sample
                  ? 'No history for the sample'
                  : 'Needs value history'
            }
          >
            {pct(cmp?.portfolioPct, 1, { sign: true })}
          </SummaryMetric>
          <SummaryMetric
            label={`vs ${benchName}`}
            tone={sign(relative)}
            na={relative == null}
            context={
              relative != null
                ? `${benchmark} ${pct(cmp.benchmarkPct, 1, { sign: true })}, same days`
                : source === 'connected'
                  ? 'Not compared'
                  : 'Needs shared history'
            }
          >
            {pts(relative)}
          </SummaryMetric>
          <SummaryMetric
            label="Gain on cost"
            tone={sign(snap.gainOnCostPct)}
            na={snap.gainOnCostPct == null}
            context={
              snap.gainOnCost == null
                ? 'No cost basis recorded'
                : snap.costCoverage < 1
                  ? `Recorded cost, ${Math.round(snap.costCoverage * 100)}% of holdings`
                  : 'Recorded cost basis'
            }
          >
            {pct(snap.gainOnCostPct, 1, { sign: true })}
          </SummaryMetric>
          <SummaryMetric label="Largest position" context="Of invested value" na={!snap.largest}>
            {snap.largest
              ? `${snap.largest.ticker || snap.largest.name} ${pct(snap.largest.weight)}`
              : NA}
          </SummaryMetric>
        </SummaryMetrics>
        <p className="pfw-note pfw-context">
          {stale.count ? (
            <span className="pfw-warn">
              <i className="bi bi-exclamation-triangle" aria-hidden="true" /> Prices for{' '}
              {stale.count === stale.total ? 'all' : `${stale.count} of`} {stale.total} holdings are
              stale: last recorded {stale.sameDay ? 'on' : 'as early as'} {day(stale.oldest)}.
            </span>
          ) : snap.oldestPrice ? (
            <span>Prices as of {day(snap.oldestPrice)}.</span>
          ) : null}
          {cmp?.portfolioPct != null ? <span>{basis.returnKind}.</span> : null}
          {source === 'connected' ? (
            <span>
              Not compared with a benchmark: account value includes deposits and withdrawals.
            </span>
          ) : null}
          {snap.gainOnCost != null ? (
            <span>
              Gain on cost is current value against recorded cost, not a time-weighted return.
            </span>
          ) : null}
          {snap.top5 != null ? (
            <span>The top five holdings are {pct(snap.top5)} of invested value.</span>
          ) : null}
        </p>
      </div>

      <section className="pfw-sec" aria-labelledby="pfw-perf-h">
        <Head
          id="pfw-perf-h"
          title="Portfolio performance"
          sub={
            cmp?.rows?.length
              ? `${basis.label}. Cumulative % change, ${day(cmp.from)} to ${day(cmp.to)}`
              : 'Cumulative % change against the benchmark'
          }
        >
          {rows.length ? (
            <DateSelector
              ranges={PERIODS}
              value={activePeriod}
              onChange={setPeriod}
              showCustomDateButton={false}
              disabledRanges={PERIODS.filter((p) => !periods.includes(p))}
              size="xs"
            />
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
        ) : d.series.status === 'unsupported' || !rows.length ? (
          <StateLine>
            Not enough recorded history to chart performance yet. Daily snapshots build it over
            time; a curve is not reconstructed from today&apos;s holdings.
          </StateLine>
        ) : (
          <>
            <div className="pfw-legend">
              <SeriesLegend
                items={lines}
                onToggle={(key) => key === 'bench' && setShowBench((v) => !v)}
              />
            </div>
            <PortfolioComparisonChart
              data={rows}
              series={lines
                .filter((l) => l.on)
                .map((l) => ({
                  key: l.key,
                  label: l.label,
                  color: l.color,
                  lead: l.key === 'portfolio',
                }))}
              timeframe={activePeriod}
              showRanges={false}
              showChip={false}
              formatTick={(at) => tick(at, span)}
              formatDate={(at) => day(at)}
              detail={(row, key) =>
                key === 'portfolio' ? money(row.value, { compact: false }) : null
              }
              summary={`Portfolio ${lines[0].pctText} from ${day(cmp.from)} to ${day(cmp.to)}${lines[1] ? `, ${benchName} ${lines[1].pctText}` : ''}.`}
              height={320}
            />
            <p className="pfw-note">
              Both lines start at 0% on the first day both have a close, using days both observed.
              The period also sets the change and benchmark figures above.
              {d.bench.status === 'error'
                ? ' The benchmark could not be read just now; the portfolio is shown alone.'
                : ''}
              {basis.partial ? ` ${basis.partial}` : ''}
            </p>
          </>
        )}
      </section>

      {/* Two independent stacks: neither column is stretched to the height of the other. */}
      <div className="pfw-columns">
        <div className="pfw-stackcol">
          <Allocation positions={d.positions} sectorsState={d.sectors.status} />
          {sample ? null : <Observations items={obs} onAsk={askSonar} />}
        </div>
        <div className="pfw-stackcol">
          <RiskDiagnostics risk={d.risk} snap={snap} source={source} onRetry={d.retryRisk} />
        </div>
      </div>

      <HoldingsTable
        positions={d.positions}
        invested={snap.invested}
        riskRows={d.risk.status === 'ready' ? d.risk.data.holdings : null}
        onOpen={onOpenCompany || (() => {})}
        onAsk={askSonar}
        sample={sample}
        stale={stale}
        query={query}
        onQuery={onQuery}
      />

      <ModelingWorkspace
        key={source}
        models={models}
        positions={d.positions}
        cash={d.cash}
        startValue={snap.total}
        sample={sample}
      />
    </div>
  );
}

export default PortfolioWorkspace;
