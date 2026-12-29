'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART } from '@/lib/chart-theme';
import {
  GICS_SECTORS,
  SCENARIOS,
  computeAllocationBuckets,
  runScenarioAnalysis,
  runSensitivityAnalysis,
} from '@/lib/stress-test';
import { ActionButton } from '@/components/ds';
import { Segmented } from '@/components/dashboard/kit';
import { modelVisible } from '@/lib/research/research-filters';
import { holdingsKey, stressSector } from '@/lib/portfolio-research/model';
import {
  VIEW_BASELINE,
  currentMix,
  riskTemplate,
  riskVerdict,
  viewTilt,
} from '@/lib/portfolio-research/illustrative-models';
import { simulate } from '@/lib/portfolio-research/monte-carlo';
import { Head, Method, TextToggle } from './Sections';
import { NA, money, pct, tone } from './format';

/** The heading of one tool, under the workspace's own h2. */
function ToolHead({ title, sub, children }) {
  return (
    <div className="pfw-head">
      <div className="pfw-head__text">
        <h3 className="pfw-tooltitle">{title}</h3>
        <p className="pfw-sub">{sub}</p>
      </div>
      {children ? <div className="pfw-head__ctrl">{children}</div> : null}
    </div>
  );
}

/* ── Scenario stress testing ────────────────────────────────────── */

function StressTool({ positions, sample }) {
  const [mode, setMode] = useState('scenario');
  const [sector, setSector] = useState('Technology');
  const [shock, setShock] = useState(-10);
  const [scenarioId, setScenarioId] = useState('2008');
  const [result, setResult] = useState(null);
  const holdings = holdingsKey(positions);

  /* The tables take { sector, marketValue }; Information Technology is "Technology"
     there. Unclassified equities keep a null sector (the scenario's broad factor). */
  const stressPositions = useMemo(
    () =>
      positions.map((p) => ({
        symbol: p.ticker,
        sector: stressSector(p.sector) || null,
        marketValue: p.value,
      })),
    [positions],
  );
  const unclassified = stressPositions.filter((p) => !p.sector).length;
  const weather = useMemo(
    () =>
      computeAllocationBuckets(
        positions.map((p) => ({
          marketValue: p.value,
          sector: p.sector || (!p.type || /stock|equity|common/.test(p.type) ? 'Equity' : null),
        })),
      ),
    [positions],
  );

  const run = () => {
    if (mode === 'sensitivity') {
      const r = runSensitivityAnalysis(stressPositions, sector, shock);
      const rows = stressPositions
        .filter((p) => p.sector === sector)
        .map((p) => ({ label: p.symbol, deltaUsd: p.marketValue * (shock / 100) }))
        .sort((a, b) => a.deltaUsd - b.deltaUsd);
      setResult({
        kind: 'sensitivity',
        ...r,
        rows,
        holdings,
        context: `${shock > 0 ? '+' : ''}${shock}% in ${sector}`,
      });
    } else {
      const r = runScenarioAnalysis(
        stressPositions.map((p) => ({ ...p, sector: p.sector || 'Unclassified' })),
        scenarioId,
      );
      const s = SCENARIOS.find((x) => x.id === scenarioId);
      const rows = (r.breakdown || []).map((b) => ({
        label: b.symbol || b.sector,
        sub: b.sector,
        deltaUsd: b.deltaUsd,
        factor: b.beta,
      }));
      setResult({
        kind: 'scenario',
        ...r,
        rows,
        holdings,
        context: `${s?.label} (${s?.windowLabel})`,
      });
    }
  };

  const after = result ? result.totalValue + result.deltaUsd : null;

  return (
    <>
      <ToolHead
        title="Scenario stress test"
        sub="Heuristic sector sensitivities, not a calibrated risk forecast"
      >
        <TextToggle
          label="Stress test mode"
          options={[
            ['scenario', 'Historical scenario'],
            ['sensitivity', 'Sector shock'],
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setResult(null);
          }}
        />
      </ToolHead>
      <div className="pfw-tool">
        <div className="pfw-form pfw-form--row">
          {mode === 'scenario' ? (
            <label className="pfw-field">
              <span>Scenario</span>
              <select
                className="pfw-select"
                value={scenarioId}
                onChange={(e) => setScenarioId(e.target.value)}
              >
                {SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({s.windowLabel})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="pfw-field">
                <span>Sector</span>
                <select
                  className="pfw-select"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                >
                  {GICS_SECTORS.map((s) => (
                    <option key={s} value={s}>
                      {s === 'Technology' ? 'Information Technology' : s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pfw-field">
                <span>
                  Shock magnitude{' '}
                  <strong className="ds-num">{shock > 0 ? `+${shock}` : shock}%</strong>
                </span>
                <input
                  type="range"
                  min={-30}
                  max={30}
                  step={1}
                  value={shock}
                  onChange={(e) => setShock(Number(e.target.value))}
                />
              </label>
            </>
          )}
          <ActionButton
            variant="primary"
            icon="bi-lightning-charge"
            onClick={run}
            disabled={!positions.length}
          >
            Run stress test
          </ActionButton>
        </div>
        <div className="pfw-result" aria-live="polite">
          {!result ? (
            <p className="pfw-note">
              Runs on {sample ? 'the sample' : 'these'} holdings at their last recorded values.
            </p>
          ) : (
            <>
              {result.holdings !== holdings ? (
                <p className="pfw-note pfw-warn">
                  <i className="bi bi-exclamation-triangle" aria-hidden="true" /> The portfolio has
                  changed since this run. These results belong to the previous holdings.
                </p>
              ) : null}
              <dl className="pfw-stats">
                <div>
                  <dt>Estimated impact</dt>
                  <dd className={`ds-num pfw-big ${tone(result.deltaPct)}`}>
                    {pct(result.deltaPct / 100, 2, { sign: true })}
                  </dd>
                </div>
                <div>
                  <dt>In dollars</dt>
                  <dd className={`ds-num ${tone(result.deltaUsd)}`}>{money(result.deltaUsd)}</dd>
                </div>
                <div>
                  <dt>Before, after</dt>
                  <dd className="ds-num">
                    {money(result.totalValue)} to {money(after)}
                  </dd>
                </div>
                <div>
                  <dt>Exposure affected</dt>
                  <dd className="ds-num">
                    {result.kind === 'sensitivity'
                      ? `${money(result.sectorValue)} in ${result.affectedCount}`
                      : `${result.rows.length} holdings`}
                  </dd>
                </div>
              </dl>
              <p className="pfw-note">{result.context}</p>
              <div className="pfw-scroll">
                <table className="pfw-table">
                  <thead>
                    <tr>
                      <th scope="col">Holding</th>
                      {result.kind === 'scenario' ? <th scope="col">Sector</th> : null}
                      {result.kind === 'scenario' ? (
                        <th scope="col" className="pfw-num">
                          Factor
                        </th>
                      ) : null}
                      <th scope="col" className="pfw-num">
                        Impact
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r, i) => (
                      <tr key={`${r.label}-${i}`}>
                        <th scope="row" className="ds-num">
                          {r.label}
                        </th>
                        {result.kind === 'scenario' ? (
                          <td>
                            {r.sub === 'Unclassified'
                              ? 'Unclassified (broad factor)'
                              : r.sub === 'Technology'
                                ? 'Information Technology'
                                : r.sub}
                          </td>
                        ) : null}
                        {result.kind === 'scenario' ? (
                          <td className="pfw-num">{pct(r.factor, 0)}</td>
                        ) : null}
                        <td className={`pfw-num ${tone(r.deltaUsd)}`}>{money(r.deltaUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="pfw-weather">
        <h4 className="pfw-h3">All Weather comparison (model illustration)</h4>
        <div className="pfw-weather__rows">
          {weather.map((row) => (
            <span key={row.label}>
              {row.label} <strong className="ds-num">{pct(row.current, 0)}</strong>
              <span className="pfw-muted"> to {pct(row.weight, 0)}</span>
            </span>
          ))}
        </div>
        <p className="pfw-note">
          A published risk-parity mix shown for comparison only. Nothing here places or prepares
          trades.
        </p>
      </div>
      <Method>
        <p>
          Sector shock: the chosen move applied to the market value of holdings in that sector;
          other holdings unchanged. Historical scenario: each holding scaled by an approximate
          peak-to-trough factor for its sector in that episode.
        </p>
        <p>
          The factors are order-of-magnitude estimates, not fitted to these holdings, and ignore
          correlation changes, rebalancing and recovery.{' '}
          {unclassified
            ? `${unclassified} holding${unclassified === 1 ? ' has' : 's have'} no sector and use the scenario's broad-market factor; a sector shock leaves them unchanged.`
            : ''}
        </p>
      </Method>
    </>
  );
}

/* ── Portfolio optimization (illustrative) ─────────────────────── */

function MixBar({ mix, label }) {
  const entries = Object.entries(mix || {}).filter(([, v]) => v > 0);
  return (
    <div className="pfw-mix">
      <span className="pfw-mix__label">{label}</span>
      <div className="pfw-stack" aria-hidden="true">
        {entries.map(([k, v], i) => (
          <span
            key={k}
            className={`pfw-stack__seg pfw-t${k === 'Not mapped' ? 0 : (i % 8) + 1}`}
            style={{ flexGrow: v }}
            title={`${k} ${v.toFixed(0)}%`}
          />
        ))}
      </div>
    </div>
  );
}

function AllocationTool({ positions, cash, models }) {
  const both = models.includes('mpt') && models.includes('bl');
  const [model, setModel] = useState(models[0] || 'mpt');
  const [risk, setRisk] = useState(55);
  const [bull, setBull] = useState('US Large');
  const [bear, setBear] = useState('EM');
  const [confidence, setConfidence] = useState(50);
  const active = models.includes(model) ? model : models[0];
  const proposed =
    active === 'mpt' ? riskTemplate(risk) : viewTilt(VIEW_BASELINE, bull, bear, confidence);
  const current = currentMix(positions, cash, active);
  const keys = active === 'mpt' ? Object.keys(proposed) : Object.keys(VIEW_BASELINE);

  const diffRows =
    current &&
    (active === 'mpt'
      ? keys.map((k) => ({ k, cur: current[k] ?? 0, mod: proposed[k] }))
      : [
          {
            k: 'US equities (Large + Small)',
            cur: current['US equities'] ?? 0,
            mod: proposed['US Large'] + proposed['US Small'],
          },
          ...keys
            .filter((k) => k !== 'US Large' && k !== 'US Small')
            .map((k) => ({ k, cur: 0, mod: proposed[k] })),
        ]);

  return (
    <>
      <ToolHead
        title="Allocation models"
        sub="Illustrative models, not optimizers: no efficient frontier or expected returns are computed"
      >
        {both ? (
          <TextToggle
            label="Model"
            options={[
              ['mpt', 'Risk-tolerance template (MPT)'],
              ['bl', 'Views tilt (Black-Litterman)'],
            ]}
            value={active}
            onChange={setModel}
          />
        ) : null}
      </ToolHead>
      <div className="pfw-split">
        <div className="pfw-form">
          {active === 'mpt' ? (
            <label className="pfw-field">
              <span>
                Risk tolerance <strong className="ds-num">{risk}/100</strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={risk}
                onChange={(e) => setRisk(Number(e.target.value))}
              />
            </label>
          ) : (
            <>
              <label className="pfw-field">
                <span>Bullish on</span>
                <select
                  className="pfw-select"
                  value={bull}
                  onChange={(e) => setBull(e.target.value)}
                >
                  {Object.keys(VIEW_BASELINE).map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
              <label className="pfw-field">
                <span>Bearish on</span>
                <select
                  className="pfw-select"
                  value={bear}
                  onChange={(e) => setBear(e.target.value)}
                >
                  {Object.keys(VIEW_BASELINE).map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </label>
              <label className="pfw-field">
                <span>
                  Confidence <strong className="ds-num">{confidence}%</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                />
              </label>
            </>
          )}
          <p className="pfw-note">
            {active === 'mpt'
              ? riskVerdict(risk)
              : 'A bullish view adds up to 10 points, a bearish view removes up to 8, scaled by confidence.'}
          </p>
        </div>
        <div className="pfw-result">
          {current ? <MixBar mix={current} label="Current" /> : null}
          <MixBar mix={proposed} label="Model" />
          <div className="pfw-scroll">
            <table className="pfw-table">
              <thead>
                <tr>
                  <th scope="col">Bucket</th>
                  <th scope="col" className="pfw-num">
                    Current
                  </th>
                  <th scope="col" className="pfw-num">
                    Model
                  </th>
                  <th scope="col" className="pfw-num">
                    Difference
                  </th>
                </tr>
              </thead>
              <tbody>
                {(diffRows || keys.map((k) => ({ k, cur: null, mod: proposed[k] }))).map((r) => (
                  <tr key={r.k}>
                    <th scope="row">{r.k}</th>
                    <td className="pfw-num">{r.cur == null ? NA : `${r.cur.toFixed(0)}%`}</td>
                    <td className="pfw-num">{r.mod}%</td>
                    <td
                      className={`pfw-num ${r.cur == null ? '' : tone(Math.round(r.mod - r.cur))}`}
                    >
                      {r.cur == null
                        ? NA
                        : `${Math.round(r.mod - r.cur) > 0 ? '+' : ''}${Math.round(r.mod - r.cur) || 0} pts`}
                    </td>
                  </tr>
                ))}
                {current?.['Not mapped'] ? (
                  <tr>
                    <th scope="row" className="pfw-muted">
                      Not mapped
                    </th>
                    <td className="pfw-num">{current['Not mapped'].toFixed(0)}%</td>
                    <td className="pfw-num">{NA}</td>
                    <td className="pfw-num">{NA}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <Method>
        {active === 'mpt' ? (
          <p>
            The model interpolates between a defensive template (25% stocks, 55% bonds) and an
            aggressive one (80% stocks, 10% bonds) by the risk-tolerance slider. It is a template,
            not a mean-variance optimization: no covariance matrix or expected returns are
            estimated, so no efficient frontier is drawn.
          </p>
        ) : (
          <p>
            The model starts from a fixed neutral mix and tilts it toward one view and away from
            another in proportion to confidence. It is not a statistical Black-Litterman posterior:
            there are no equilibrium returns, no view uncertainty matrix and no optimized weights.
          </p>
        )}
        <p>
          Current mix uses security types only: equities count as{' '}
          {active === 'mpt' ? 'Stocks' : 'US equities'}, other holdings are Not mapped rather than
          assigned a bucket. A research comparison: nothing is rebalanced.
        </p>
      </Method>
    </>
  );
}

/* ── Monte Carlo ────────────────────────────────────────────────── */

function MonteCarloTool({ startValue }) {
  const [start, setStart] = useState(() => Math.round(startValue > 0 ? startValue : 50000));
  const [monthly, setMonthly] = useState(1000);
  const [years, setYears] = useState(20);
  const [mean, setMean] = useState(7);
  const [vol, setVol] = useState(18);
  const [runs, setRuns] = useState(2000);
  const [goal, setGoal] = useState(1000000);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const inputs = [start, monthly, years, mean, vol, runs, goal].join('|');

  const run = () => {
    setBusy(true);
    /* Yield once so the busy state paints; 2,000 x 240 months runs in well under a second. */
    window.setTimeout(() => {
      try {
        setResult({
          ...simulate({ start, monthly, years, mean: mean / 100, vol: vol / 100, goal, runs }),
          inputs,
        });
      } finally {
        setBusy(false);
      }
    }, 0);
  };

  const field = (label, value, set, props = {}) => (
    <label className="pfw-field">
      <span>{label}</span>
      <input
        className="pfw-input ds-num"
        type="number"
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        {...props}
      />
    </label>
  );

  return (
    <>
      <ToolHead
        title="Monte Carlo simulation"
        sub="Simulated outcomes from your assumptions, not a forecast"
      />
      <div className="pfw-tool">
        <div className="pfw-form pfw-form--grid">
          {field('Starting value ($)', start, setStart, { min: 0 })}
          {field('Monthly contribution ($)', monthly, setMonthly)}
          {field('Horizon (years)', years, setYears, { min: 1, max: 60 })}
          {field('Expected return (%/yr)', mean, setMean, { step: 0.5 })}
          {field('Volatility (%/yr)', vol, setVol, { min: 0, step: 0.5 })}
          {field('Simulations', runs, setRuns, { min: 100, max: 10000, step: 100 })}
          {field('Goal ($)', goal, setGoal, { min: 0 })}
          <ActionButton variant="primary" icon="bi-lightning-charge" onClick={run} disabled={busy}>
            Run {Number(runs).toLocaleString()} simulations
          </ActionButton>
        </div>
        <div className="pfw-result" aria-live="polite">
          {!result ? null : (
            <>
              {result.inputs !== inputs ? (
                <p className="pfw-note pfw-warn">
                  <i className="bi bi-exclamation-triangle" aria-hidden="true" /> The assumptions
                  have changed since this run. Run it again to update the results.
                </p>
              ) : null}
              <dl className="pfw-stats">
                <div>
                  <dt>Goal reached</dt>
                  <dd className="ds-num pfw-big">{pct(result.probability, 0)}</dd>
                </div>
                <div>
                  <dt>Median outcome</dt>
                  <dd className="ds-num">{money(result.median)}</dd>
                </div>
                <div>
                  <dt>10th to 90th percentile</dt>
                  <dd className="ds-num">
                    {money(result.p10)} to {money(result.p90)}
                  </dd>
                </div>
                <div>
                  <dt>Contributed</dt>
                  <dd className="ds-num">{money(result.contributed)}</dd>
                </div>
              </dl>
              <div className="pfw-chart" style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={result.bands}
                    margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray={CHART.gridDash}
                      stroke={CHART.gridStroke}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="year"
                      tick={CHART.tick}
                      tickMargin={CHART.xTickMargin}
                      axisLine={CHART.xAxisLine}
                      tickLine={false}
                      tickFormatter={(y) => `${y}y`}
                    />
                    <YAxis
                      tick={CHART.tick}
                      tickMargin={CHART.yTickMargin}
                      axisLine={false}
                      tickLine={false}
                      width={60}
                      tickFormatter={(v) => money(v)}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const b = payload[0].payload;
                        return (
                          <div className="pfw-tip">
                            <div className="pfw-tip__day">Year {b.year}</div>
                            <div>
                              90th <strong className="ds-num">{money(b.p90)}</strong>
                            </div>
                            <div>
                              Median <strong className="ds-num">{money(b.p50)}</strong>
                            </div>
                            <div>
                              10th <strong className="ds-num">{money(b.p10)}</strong>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey={(b) => [b.p10, b.p90]}
                      stroke="none"
                      fill="var(--emerald)"
                      fillOpacity={0.12}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="p90"
                      stroke={CHART.benchmarkStroke}
                      strokeDasharray={CHART.benchmarkDash}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="p10"
                      stroke={CHART.benchmarkStroke}
                      strokeDasharray={CHART.benchmarkDash}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="p50"
                      stroke={CHART.primaryStroke}
                      strokeWidth={CHART.primaryStrokeWidth}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div
                className="pfw-chart"
                style={{ height: 110 }}
                role="img"
                aria-label="Distribution of simulated final values"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={result.histogram}
                    margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
                  >
                    <XAxis
                      dataKey="from"
                      tick={CHART.tick}
                      tickMargin={CHART.xTickMargin}
                      axisLine={CHART.xAxisLine}
                      tickLine={false}
                      tickFormatter={(v) => money(v)}
                      minTickGap={40}
                    />
                    <YAxis hide />
                    <Tooltip
                      content={({ active, payload }) =>
                        active && payload?.length ? (
                          <div className="pfw-tip">
                            {money(payload[0].payload.from)} to {money(payload[0].payload.to)}:{' '}
                            <strong className="ds-num">{payload[0].payload.count}</strong> paths
                          </div>
                        ) : null
                      }
                    />
                    <Bar
                      dataKey="count"
                      fill="var(--emerald)"
                      fillOpacity={0.6}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      </div>
      <Method>
        <p>
          Each month the value moves by a normally distributed return with the chosen annual mean
          and volatility (scaled to monthly), then the contribution is added; values cannot fall
          below zero. Paths are drawn from a fixed seed, so the same inputs give the same result.
        </p>
        <p>
          The model assumes independent returns with no fat tails, fees, taxes or inflation. Bands
          show the 10th, median and 90th percentile of simulated values each year. Outcomes are not
          forecasts or guarantees.
        </p>
      </Method>
    </>
  );
}

/* ── The workspace ──────────────────────────────────────────────── */

/**
 * The three tools behind one row of tabs. Every panel stays mounted and only the chosen one is
 * shown, so inputs and results survive a change of tab and nothing runs again. The parent keys
 * this by portfolio, so choosing another portfolio starts clean.
 */
export function ModelingWorkspace({ models, positions, cash, startValue, sample }) {
  const allocationModels = [
    modelVisible(models, 'mpt') ? 'mpt' : null,
    modelVisible(models, 'black_litterman') ? 'bl' : null,
  ].filter(Boolean);
  const tabs = [
    modelVisible(models, 'stress') ? { value: 'stress', label: 'Scenario stress test' } : null,
    allocationModels.length ? { value: 'allocation', label: 'Allocation models' } : null,
    modelVisible(models, 'monte_carlo')
      ? { value: 'monte-carlo', label: 'Monte Carlo simulation' }
      : null,
  ].filter(Boolean);
  const [picked, setPicked] = useState('stress');
  if (!tabs.length) return null;
  const tab = tabs.some((t) => t.value === picked) ? picked : tabs[0].value;
  const panels = {
    stress: <StressTool positions={positions} sample={sample} />,
    allocation: <AllocationTool positions={positions} cash={cash} models={allocationModels} />,
    'monte-carlo': <MonteCarloTool startValue={startValue} />,
  };
  return (
    <section className="pfw-sec" aria-labelledby="pfw-models-h">
      <Head
        id="pfw-models-h"
        title="Portfolio modeling"
        sub="Research tools on the holdings above. Nothing here places or prepares trades"
      >
        <Segmented
          words
          tabs="pfw-models"
          label="Portfolio modeling tool"
          options={tabs}
          value={tab}
          onChange={setPicked}
        />
      </Head>
      {tabs.map((t) => (
        <div
          key={t.value}
          role="tabpanel"
          id={`pfw-models-panel-${t.value}`}
          aria-labelledby={`pfw-models-tab-${t.value}`}
          hidden={t.value !== tab}
        >
          {panels[t.value]}
        </div>
      ))}
    </section>
  );
}
