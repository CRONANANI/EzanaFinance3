'use client';

import { useMemo, useState } from 'react';
import { Spinner } from '@/components/ds/Spinner';
import { UNCLASSIFIED, allocation } from '@/lib/portfolio-research/model';
import { NA, day, isStale, money, pct, tone } from './format';

/* ── Primitives ─────────────────────────────────────────────────── */

export function Head({ id, title, sub, children }) {
  return (
    <div className="pfw-head">
      <div className="pfw-head__text">
        <h2 id={id} className="pfw-title">
          {title}
        </h2>
        {sub ? <p className="pfw-sub">{sub}</p> : null}
      </div>
      {children ? <div className="pfw-head__ctrl">{children}</div> : null}
    </div>
  );
}

export function TextToggle({ label, options, value, onChange, disabled = [] }) {
  return (
    <div className="pfw-toggle" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          data-native-button
          className={v === value ? 'is-active' : undefined}
          aria-pressed={v === value}
          disabled={disabled.includes(v)}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function StateLine({ children, onRetry, loading = false, icon = 'bi-info-circle' }) {
  return (
    <p className="pfw-state" role={onRetry ? 'alert' : undefined}>
      {loading ? <Spinner size={14} /> : <i className={`bi ${icon}`} aria-hidden="true" />}
      <span>{children}</span>
      {onRetry ? (
        <button type="button" data-native-button className="pfw-link" onClick={onRetry}>
          <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Retry
        </button>
      ) : null}
    </p>
  );
}

/* ── Allocation ─────────────────────────────────────────────────── */

const BAR_TONES = 8;

export function Allocation({ positions, sectorsState }) {
  const [mode, setMode] = useState('sector');
  const a = useMemo(() => allocation(positions, mode), [positions, mode]);
  const shown = a.rows.slice(0, mode === 'holding' ? 12 : 12);
  const rest = a.rows.slice(shown.length);
  const restWeight = rest.reduce((s, r) => s + r.weight, 0);
  return (
    <section className="pfw-sec" aria-labelledby="pfw-alloc-h">
      <Head id="pfw-alloc-h" title="Allocation" sub="Current exposure, share of invested value">
        <TextToggle
          label="Group allocation by"
          options={[
            ['sector', 'Sector'],
            ['holding', 'Holding'],
          ]}
          value={mode}
          onChange={setMode}
        />
      </Head>
      {!a.rows.length ? (
        <StateLine>No priced holdings.</StateLine>
      ) : (
        <>
          <div className="pfw-stack" aria-hidden="true">
            {a.rows.map((r, i) => (
              <span
                key={r.key}
                className={`pfw-stack__seg pfw-t${r.key === UNCLASSIFIED ? 0 : (i % BAR_TONES) + 1}`}
                style={{ flexGrow: r.weight }}
                title={`${r.label} ${pct(r.weight)}`}
              />
            ))}
          </div>
          <table className="pfw-table pfw-alloc">
            <thead>
              <tr>
                <th scope="col">{mode === 'sector' ? 'Sector' : 'Holding'}</th>
                <th scope="col" className="pfw-num">
                  Weight
                </th>
                <th scope="col" className="pfw-num">
                  Value
                </th>
                {mode === 'sector' ? (
                  <th scope="col" className="pfw-num">
                    Holdings
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={r.key}>
                  <th scope="row">
                    <span
                      className={`pfw-key pfw-t${r.key === UNCLASSIFIED ? 0 : (i % BAR_TONES) + 1}`}
                      aria-hidden="true"
                    />
                    {r.label}
                    {mode === 'holding' && r.sub ? (
                      <span className="pfw-muted"> {r.sub}</span>
                    ) : null}
                  </th>
                  <td className="pfw-num">{pct(r.weight)}</td>
                  <td className="pfw-num">{money(r.value)}</td>
                  {mode === 'sector' ? <td className="pfw-num">{r.count}</td> : null}
                </tr>
              ))}
              {rest.length ? (
                <tr>
                  <th scope="row" className="pfw-muted">
                    {rest.length} more
                  </th>
                  <td className="pfw-num">{pct(restWeight)}</td>
                  <td className="pfw-num">{money(rest.reduce((s, r) => s + r.value, 0))}</td>
                  {mode === 'sector' ? <td /> : null}
                </tr>
              ) : null}
            </tbody>
          </table>
          {mode === 'sector' && a.unclassifiedWeight > 0 ? (
            <p className="pfw-note">
              Unclassified: holdings with no sector in the reference data
              {sectorsState === 'error' ? ' (the sector reference could not be read just now)' : ''}
              . They are not assigned a guessed sector.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

/* ── Risk diagnostics ───────────────────────────────────────────── */

export function RiskDiagnostics({ risk, snap, source, onRetry }) {
  const r = risk.data;
  const concentration = (
    <dl className="pfw-stats">
      <div>
        <dt>Largest position</dt>
        <dd className="ds-num">
          {snap.largest
            ? `${snap.largest.ticker || snap.largest.name} ${pct(snap.largest.weight)}`
            : NA}
        </dd>
      </div>
      <div>
        <dt>Top five</dt>
        <dd className="ds-num">{pct(snap.top5)}</dd>
      </div>
      <div>
        <dt title="1 / sum of squared weights">Effective holdings</dt>
        <dd className="ds-num">
          {snap.effectiveHoldings ? snap.effectiveHoldings.toFixed(1) : NA}
        </dd>
      </div>
    </dl>
  );
  return (
    <section className="pfw-sec" aria-labelledby="pfw-risk-h">
      <Head
        id="pfw-risk-h"
        title="Risk diagnostics"
        sub={
          risk.status === 'ready'
            ? `Daily returns ${day(r.from)} to ${day(r.to)} (${r.observations} sessions), current weights, ${r.benchmark} as market`
            : 'Concentration from current weights'
        }
      />
      {concentration}
      {source === 'sample' ? (
        <StateLine>
          Return-based risk needs a connected or mock portfolio; the sample has no history.
        </StateLine>
      ) : risk.status === 'loading' ? (
        <StateLine loading>Measuring risk from a year of daily returns</StateLine>
      ) : risk.status === 'gated' ? (
        <StateLine icon="bi-lock">
          Volatility, beta and risk contribution use the Quant Lab risk engine, part of the Advanced
          plan.
        </StateLine>
      ) : risk.status === 'error' ? (
        <StateLine onRetry={onRetry}>The risk model could not run just now.</StateLine>
      ) : risk.status === 'empty' ? (
        <StateLine>
          Not enough shared price history to measure risk
          {r?.skipped?.length ? ` (no history: ${r.skipped.join(', ')})` : ''}.
        </StateLine>
      ) : risk.status === 'ready' ? (
        <>
          <dl className="pfw-stats pfw-stats--risk">
            <div>
              <dt>Volatility, annualized</dt>
              <dd className="ds-num">{pct(r.volatility)}</dd>
            </div>
            <div>
              <dt>Beta to {r.benchmark}</dt>
              <dd className="ds-num">{Number.isFinite(r.beta) ? r.beta.toFixed(2) : NA}</dd>
            </div>
            <div>
              <dt>1-day VaR 95%</dt>
              <dd className="ds-num">{pct(r.valueAtRisk95)}</dd>
            </div>
            <div>
              <dt>Worst day</dt>
              <dd className={`ds-num ${tone(r.worstDay)}`}>{pct(r.worstDay)}</dd>
            </div>
            <div>
              <dt>Avg. pairwise correlation</dt>
              <dd className="ds-num">
                {Number.isFinite(r.averageCorrelation) ? r.averageCorrelation.toFixed(2) : NA}
              </dd>
            </div>
          </dl>
          <div className="pfw-scroll">
            <table className="pfw-table pfw-riskc">
              <caption className="pfw-cap">
                Risk contribution: share of portfolio variance (weight x covariance with the
                portfolio)
              </caption>
              <thead>
                <tr>
                  <th scope="col">Holding</th>
                  <th scope="col" className="pfw-num">
                    Weight
                  </th>
                  <th scope="col" className="pfw-num">
                    Risk share
                  </th>
                  <th scope="col" className="pfw-num">
                    Vol.
                  </th>
                  <th scope="col" className="pfw-num">
                    Beta
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.holdings.slice(0, 8).map((h) => (
                  <tr key={h.ticker}>
                    <th scope="row" className="ds-num">
                      {h.ticker}
                    </th>
                    <td className="pfw-num">{pct(h.weight)}</td>
                    <td className="pfw-num">
                      <span className="pfw-bar" aria-hidden="true">
                        <span
                          style={{ width: `${Math.max(0, Math.min(1, h.riskShare || 0)) * 100}%` }}
                        />
                      </span>
                      {pct(h.riskShare)}
                    </td>
                    <td className="pfw-num">{pct(h.volatility, 0)}</td>
                    <td className="pfw-num">{Number.isFinite(h.beta) ? h.beta.toFixed(2) : NA}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.skipped?.length ? (
            <p className="pfw-note">Left out for lack of price history: {r.skipped.join(', ')}.</p>
          ) : null}
          <p className="pfw-note">
            Historical and backward-looking: today&apos;s weights replayed over past returns.
            Maximum drawdown is not shown: it needs the portfolio&apos;s own value history, not a
            replay.
          </p>
        </>
      ) : null}
    </section>
  );
}

/* ── Holdings research table ────────────────────────────────────── */

const COLS = [
  ['ticker', 'Ticker'],
  ['name', 'Security'],
  ['value', 'Value'],
  ['weight', 'Weight'],
  ['gain', 'Gain on cost'],
  ['sector', 'Sector'],
];

export function HoldingsTable({ positions, invested, riskRows, onOpen, onAsk, sample }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState({ key: 'value', dir: -1 });
  const [picked, setPicked] = useState(null);
  const riskBy = useMemo(() => new Map((riskRows || []).map((r) => [r.ticker, r])), [riskRows]);
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = positions
      .map((p) => ({
        ...p,
        weight: invested > 0 ? p.value / invested : null,
        gain: p.cost > 0 ? (p.value - p.cost) / p.cost : null,
        risk: riskBy.get(p.ticker) || null,
      }))
      .filter((p) => !term || `${p.ticker} ${p.name} ${p.sector}`.toLowerCase().includes(term));
    const k = sort.key;
    return list.sort((a, b) => {
      const x = a[k];
      const y = b[k];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir;
    });
  }, [positions, invested, riskBy, q, sort]);
  const hasRisk = riskBy.size > 0;
  return (
    <section className="pfw-sec" aria-labelledby="pfw-hold-h">
      <Head
        id="pfw-hold-h"
        title="Holdings"
        sub={`${positions.length} positions${sample ? ', sample' : ''}`}
      >
        <label className="pfw-search">
          <i className="bi bi-search" aria-hidden="true" />
          <span className="pfw-sr">Search holdings</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search holdings"
          />
        </label>
      </Head>
      <div className="pfw-scroll">
        <table className="pfw-table pfw-holdings">
          <thead>
            <tr>
              {COLS.map(([k, label]) => (
                <th
                  key={k}
                  scope="col"
                  className={['value', 'weight', 'gain'].includes(k) ? 'pfw-num' : undefined}
                  aria-sort={
                    sort.key === k ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined
                  }
                >
                  <button
                    type="button"
                    data-native-button
                    className="pfw-sort"
                    onClick={() =>
                      setSort((s) => ({
                        key: k,
                        dir:
                          s.key === k
                            ? -s.dir
                            : k === 'ticker' || k === 'name' || k === 'sector'
                              ? 1
                              : -1,
                      }))
                    }
                  >
                    {label}
                    <i
                      className={`bi ${sort.key === k ? (sort.dir > 0 ? 'bi-caret-up-fill' : 'bi-caret-down-fill') : 'bi-chevron-expand'}`}
                      aria-hidden="true"
                    />
                  </button>
                </th>
              ))}
              {hasRisk ? (
                <>
                  <th scope="col" className="pfw-num">
                    Beta
                  </th>
                  <th scope="col" className="pfw-num">
                    Risk share
                  </th>
                </>
              ) : null}
              <th scope="col">Price as of</th>
              <th scope="col">
                <span className="pfw-sr">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const key = p.ticker || p.name;
              const on = picked === key;
              return (
                <tr
                  key={key}
                  className={on ? 'is-selected' : undefined}
                  onClick={() => setPicked(key)}
                >
                  <th scope="row" className="ds-num">
                    {p.ticker || NA}
                    {p.weight >= 0.2 ? (
                      <i
                        className="bi bi-exclamation-diamond pfw-flag"
                        title="Over 20% of invested value"
                        aria-label="Concentrated position"
                      />
                    ) : null}
                  </th>
                  <td className="pfw-clip" title={p.name || undefined}>
                    {p.name || NA}
                  </td>
                  <td className="pfw-num">{money(p.value)}</td>
                  <td className="pfw-num">{pct(p.weight)}</td>
                  <td className={`pfw-num ${tone(p.gain)}`}>{pct(p.gain, 1, { sign: true })}</td>
                  <td className={p.sector ? undefined : 'pfw-muted'}>{p.sector || UNCLASSIFIED}</td>
                  {hasRisk ? (
                    <>
                      <td className="pfw-num">
                        {Number.isFinite(p.risk?.beta) ? p.risk.beta.toFixed(2) : NA}
                      </td>
                      <td className="pfw-num">{pct(p.risk?.riskShare)}</td>
                    </>
                  ) : null}
                  <td className={isStale(p.asOf) ? 'pfw-warn' : 'pfw-muted'}>
                    {p.asOf ? day(p.asOf) : sample ? 'Sample' : NA}
                    {isStale(p.asOf) ? ' (stale)' : ''}
                  </td>
                  <td className="pfw-rowacts">
                    {p.ticker ? (
                      <>
                        <button
                          type="button"
                          data-native-button
                          className="pfw-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpen(p.ticker);
                          }}
                        >
                          Research
                        </button>
                        <button
                          type="button"
                          data-native-button
                          className="pfw-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAsk(`What should I know about my ${p.ticker} position right now?`);
                          }}
                        >
                          Ping Sonar
                        </button>
                      </>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="pfw-note">
        Gain on cost: current value against recorded cost basis, not a time-weighted return. Blank
        where no cost basis is recorded.
      </p>
    </section>
  );
}

/* ── Observations ───────────────────────────────────────────────── */

export function Observations({ items, onAsk }) {
  return (
    <section className="pfw-sec" aria-labelledby="pfw-obs-h">
      <Head
        id="pfw-obs-h"
        title="Portfolio observations"
        sub="Computed from the figures on this page"
      />
      {!items.length ? (
        <StateLine>No concentration or risk pattern stands out in the loaded figures.</StateLine>
      ) : (
        <ol className="pfw-obs">
          {items.map((o, i) => (
            <li key={o.id}>
              <span className="pfw-obs__n">{i + 1}</span>
              <div>
                <p className="pfw-obs__title">{o.title}</p>
                <p className="pfw-obs__text">{o.text}</p>
                <p className="pfw-obs__basis">Basis: {o.basis}</p>
                {o.ask ? (
                  <button
                    type="button"
                    data-native-button
                    className="pfw-link"
                    onClick={() => onAsk(o.ask)}
                  >
                    Explore in Sonar <i className="bi bi-arrow-right" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
