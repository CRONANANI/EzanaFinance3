'use client';

import { useMemo, useState } from 'react';
import { Spinner } from '@/components/ds/Spinner';
import { Segmented } from '@/components/dashboard/kit';
import { UNCLASSIFIED, allocation, matchHoldings } from '@/lib/portfolio-research/model';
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

export function TextToggle({ label, options, value, onChange }) {
  return (
    <Segmented
      words
      label={label}
      options={options.map(([v, text]) => ({ value: v, label: text }))}
      value={value}
      onChange={onChange}
    />
  );
}

export function Method({ title = 'Methodology and limitations', children }) {
  return (
    <details className="pfw-method">
      <summary>{title}</summary>
      <div className="pfw-method__body">{children}</div>
    </details>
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
  const shown = a.rows.slice(0, 12);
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

const RISK_ROWS = 12;

/** A signed bar: a holding that lowers the portfolio's variance runs left of the zero line. */
function ShareBar({ value, min, max }) {
  const range = max - min || 1;
  const zero = (-min / range) * 100;
  const v = Number.isFinite(value) ? value : 0;
  const width = (Math.abs(v) / range) * 100;
  return (
    <span className="pfw-bar" aria-hidden="true">
      <span
        className={v < 0 ? 'is-neg' : undefined}
        style={{ left: `${v < 0 ? zero - width : zero}%`, width: `${width}%` }}
      />
      {min < 0 ? <i style={{ left: `${zero}%` }} /> : null}
    </span>
  );
}

function RiskContribution({ r }) {
  const [all, setAll] = useState(false);
  const rows = all ? r.holdings : r.holdings.slice(0, RISK_ROWS);
  const shares = r.holdings.map((h) => h.riskShare).filter(Number.isFinite);
  const min = Math.min(0, ...shares);
  const max = Math.max(0, ...shares);
  const cash = r.cashWeight > 0;
  return (
    <div className="pfw-riskc">
      <h3 className="pfw-h3" id="pfw-riskc-h">
        Risk contribution
      </h3>
      <p className="pfw-sub">
        Share of portfolio variance: weight x covariance with the portfolio. A negative share lowers
        it.
      </p>
      <div className="pfw-scroll">
        <table className="pfw-table" aria-labelledby="pfw-riskc-h">
          <thead>
            <tr>
              <th scope="col">Holding</th>
              <th scope="col" className="pfw-num" title="At the latest daily close">
                Risk weight
              </th>
              <th scope="col" className="pfw-barcol">
                <span className="pfw-sr">Risk share, drawn</span>
              </th>
              <th scope="col" className="pfw-num">
                Risk share
              </th>
              <th scope="col" className="pfw-num">
                Volatility
              </th>
              <th scope="col" className="pfw-num">
                Beta
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.ticker}>
                <th scope="row" className="ds-num">
                  {h.ticker}
                </th>
                <td className="pfw-num">{pct(h.weight)}</td>
                <td className="pfw-barcol">
                  <ShareBar value={h.riskShare} min={min} max={max} />
                </td>
                <td className="pfw-num">{pct(h.riskShare)}</td>
                <td className="pfw-num">{pct(h.volatility, 0)}</td>
                <td className="pfw-num">{Number.isFinite(h.beta) ? h.beta.toFixed(2) : NA}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.holdings.length > RISK_ROWS ? (
        <button
          type="button"
          data-native-button
          className="pfw-link"
          aria-expanded={all}
          onClick={() => setAll((v) => !v)}
        >
          {all ? 'Show fewer' : `Show all ${r.holdings.length} holdings`}
        </button>
      ) : null}
      <p className="pfw-note">
        Risk weight is quantity at the {day(r.to)} close as a share of{' '}
        {cash ? 'account value including cash' : 'the holdings measured'}. Allocation and Holdings
        use the last recorded price and invested value only, so the two weights can differ.
      </p>
    </div>
  );
}

export function RiskDiagnostics({ risk, snap, source, onRetry }) {
  const r = risk.data;
  const ready = risk.status === 'ready';
  const stats = [
    [
      'Largest position',
      snap.largest ? `${snap.largest.ticker || snap.largest.name} ${pct(snap.largest.weight)}` : NA,
    ],
    ['Top five', pct(snap.top5)],
    [
      'Effective holdings',
      snap.effectiveHoldings ? snap.effectiveHoldings.toFixed(1) : NA,
      '',
      '1 / sum of squared weights',
    ],
    ...(ready
      ? [
          ['Volatility, annualized', pct(r.volatility)],
          [`Beta to ${r.benchmark}`, Number.isFinite(r.beta) ? r.beta.toFixed(2) : NA],
          ['1-day VaR 95%', pct(r.valueAtRisk95)],
          ['Worst day', pct(r.worstDay), tone(r.worstDay)],
          [
            'Avg. pairwise correlation',
            Number.isFinite(r.averageCorrelation) ? r.averageCorrelation.toFixed(2) : NA,
          ],
        ]
      : []),
  ];
  return (
    <section className="pfw-sec" aria-labelledby="pfw-risk-h">
      <Head
        id="pfw-risk-h"
        title="Risk diagnostics"
        sub={
          ready
            ? `Daily returns ${day(r.from)} to ${day(r.to)} (${r.observations} sessions), current weights, ${r.benchmark} as market`
            : 'Concentration from current weights'
        }
      />
      <dl className="pfw-stats">
        {stats.map(([label, value, cls, title]) => (
          <div key={label}>
            <dt title={title}>{label}</dt>
            <dd className={`ds-num ${cls || ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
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
      ) : ready ? (
        <>
          <RiskContribution r={r} />
          {r.skipped?.length ? (
            <p className="pfw-note">Left out for lack of price history: {r.skipped.join(', ')}.</p>
          ) : null}
          {r.beyondCap?.length ? (
            <p className="pfw-note">
              Left out, beyond the largest positions the engine measures: {r.beyondCap.join(', ')}.
            </p>
          ) : null}
          <Method>
            <p>
              Historical and backward-looking: today&apos;s weights replayed over past returns.
              Maximum drawdown is not shown: it needs the portfolio&apos;s own value history, not a
              replay.
            </p>
            <p>
              Largest position, top five and effective holdings use invested value at the last
              recorded price. The other figures use the risk weights above.
            </p>
          </Method>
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

export function HoldingsTable({
  positions,
  invested,
  riskRows,
  onOpen,
  onAsk,
  sample,
  stale,
  query = '',
  onQuery,
}) {
  const [sort, setSort] = useState({ key: 'value', dir: -1 });
  const [picked, setPicked] = useState(null);
  const riskBy = useMemo(() => new Map((riskRows || []).map((r) => [r.ticker, r])), [riskRows]);
  const rows = useMemo(() => {
    const list = matchHoldings(positions, query).map((p) => ({
      ...p,
      weight: invested > 0 ? p.value / invested : null,
      gain: p.cost > 0 ? (p.value - p.cost) / p.cost : null,
      risk: riskBy.get(p.ticker) || null,
    }));
    const k = sort.key;
    return list.sort((a, b) => {
      const x = a[k];
      const y = b[k];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir;
    });
  }, [positions, invested, riskBy, query, sort]);
  const hasRisk = riskBy.size > 0;
  return (
    <section className="pfw-sec" id="portfolio-holdings" aria-labelledby="pfw-hold-h">
      <Head
        id="pfw-hold-h"
        title="Holdings"
        sub={`${positions.length} positions${sample ? ', sample' : ''}`}
      >
        {query.trim() ? (
          <span className="pfw-filtered" role="status">
            Showing {rows.length} of {positions.length} for “{query.trim()}”
            <button
              type="button"
              data-native-button
              className="pfw-link"
              onClick={() => onQuery?.('')}
            >
              Clear
            </button>
          </span>
        ) : null}
      </Head>
      {stale?.count > 1 ? (
        <p className="pfw-note pfw-warn">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" /> {stale.count} of{' '}
          {stale.total} prices are stale
          {stale.sameDay ? `, all from ${day(stale.oldest)}` : ''}. Values and weights use those
          prices.
        </p>
      ) : null}
      <div className="pfw-scroll">
        <table className="pfw-table pfw-holdings" aria-labelledby="pfw-hold-h">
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
            {!rows.length ? (
              <tr>
                <td colSpan={hasRisk ? 10 : 8} className="pfw-muted">
                  No holding matches.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <p className="pfw-note">
        Gain on cost: current value against recorded cost basis, not a time-weighted return. Blank
        where no cost basis is recorded.
      </p>
      <Method title="Why attribution is not shown">
        <p>
          Contribution over a period needs historical weights or transactions for each holding.
          Applying today&apos;s weights to past returns would misstate it. This table shows each
          position&apos;s gain on cost instead.
        </p>
      </Method>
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
