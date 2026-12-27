'use client';

/**
 * PortfolioAnswer (Dec 27 2026): the one renderer for a portfolio answer, in the widget
 * (compact, sidebar) and the full workspace (full). It draws the payload portfolio/answer.js
 * calculated and validated; it computes nothing except the scenario builder, which uses the
 * same pure function the server does. Nothing here can place a trade.
 */
import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { contextChange } from '@/lib/sonar/portfolio/context';
import { modelledVolatility, rebalance } from '@/lib/sonar/portfolio/rebalance';
import './portfolio-answer.css';

const ok = (x) => typeof x === 'number' && Number.isFinite(x);
/* No negative zero: -0.004 prints as 0.00. */
const num = (x, d = 2) => (ok(x) ? x.toFixed(d).replace(/^-(0(\.0+)?)$/, '$1') : 'N/A');
const pct = (x, d = 1) => (ok(x) ? `${num(x * 100, d)}%` : 'N/A');
const sgn = (x, d = 1) => (ok(x) ? `${x > 0 ? '+' : ''}${num(x * 100, d)}%` : 'N/A');
const money = (x) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(x);
const day = (iso) =>
  iso
    ? new Date(`${String(iso).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'N/A';

/* ── pieces ────────────────────────────────────────────────────────────── */

function Bars({ rows, max = null, tone = '' }) {
  const top = max ?? Math.max(...rows.map((r) => Math.abs(r.value)), 0.0001);
  return (
    <ul className="pfa-bars">
      {rows.map((r) => (
        <li key={r.key || r.label}>
          <span className="pfa-bars-l" title={r.title || r.label}>
            {r.label}
          </span>
          <span className="pfa-track" aria-hidden="true">
            <span
              className={`pfa-fill ${r.value < 0 ? 'is-neg' : tone}`}
              style={{ width: `${Math.min(100, (Math.abs(r.value) / top) * 100)}%` }}
            />
          </span>
          <b>{r.text}</b>
        </li>
      ))}
    </ul>
  );
}

/** Lines on one scale. lines: [{ id, label, points: [{day, v}] }] */
function Lines({ lines, label, height = 120, format = (v) => sgn(v) }) {
  const all = lines.flatMap((l) => l.points.map((p) => p.v)).filter(ok);
  if (all.length < 2) return null;
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const span = hi - lo || 1;
  const W = 340;
  const y = (v) => 6 + (1 - (v - lo) / span) * (height - 12);
  const days = lines[0].points;
  return (
    <figure className="pfa-lines">
      <div className="pfa-lines-key">
        {lines.map((l, i) => (
          <span key={l.id}>
            <i className={`pfa-key is-${i}`} aria-hidden="true" />
            {l.label} <b>{format(l.points.at(-1).v)}</b>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
        style={{ height }}
      >
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="pfa-zero" />
        {lines.map((l, i) => (
          <polyline
            key={l.id}
            className={`pfa-line is-${i}`}
            points={l.points
              .map((p, k) =>
                ok(p.v)
                  ? `${((k / (l.points.length - 1)) * W).toFixed(1)},${y(p.v).toFixed(1)}`
                  : null,
              )
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </svg>
      <figcaption>
        <span>{day(days[0].day)}</span>
        <span>{day(days.at(-1).day)}</span>
      </figcaption>
    </figure>
  );
}

function Table({ head, rows, caption, label = 'Table', text = null }) {
  return (
    <div className="pfa-scroll" tabIndex={0} role="region" aria-label={label || caption}>
      {caption ? <p className="pfa-note">{caption}</p> : null}
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={i && i !== text ? 'num' : undefined}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) =>
                i ? (
                  <td key={head[i]} className={i === text ? 'pfa-txt' : 'num'}>
                    {c}
                  </td>
                ) : (
                  <th key={head[i]} scope="row">
                    {c}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── data blocks, one per registry component ───────────────────────────── */

const holdingRows = (p, n) =>
  p.concentration.holdings.slice(0, n).map((h) => ({
    label: h.ticker,
    title: h.name || h.ticker,
    value: h.weight,
    text: pct(h.weight),
  }));
const sectorRows = (p, n) =>
  p.concentration.sectors
    .slice(0, n)
    .map((s) => ({ label: s.sector, value: s.weight, text: pct(s.weight) }));

function Matrix({ m, compact, risk }) {
  if (compact)
    return (
      <Table
        head={['Pair', 'Correlation']}
        rows={[
          ...new Map(
            [...risk.closest, ...risk.least].map((x) => [
              `${x.a}, ${x.b}`,
              [`${x.a}, ${x.b}`, num(x.c)],
            ]),
          ).values(),
        ]}
      />
    );
  const n = Math.min(12, m.tickers.length);
  const t = m.tickers.slice(0, n);
  return (
    <div className="pfa-scroll">
      <table className="pfa-matrix">
        <thead>
          <tr>
            <td />
            {t.map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.map((x, i) => (
            <tr key={x}>
              <th scope="row">{x}</th>
              {t.map((y, j) => {
                const c = m.corr[i][j];
                return (
                  <td
                    key={y}
                    style={ok(c) ? { '--c': Math.round(Math.abs(c) * 60) } : undefined}
                    className={c < 0 ? 'is-neg' : undefined}
                  >
                    {i === j ? '' : ok(c) ? num(c) : 'N/A'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const BLOCKS = {
  concentration: {
    title: 'Where the money is',
    render: (p, full) => (
      <div className="pfa-split">
        <Bars rows={sectorRows(p, full ? 8 : 3)} max={1} />
        <Bars rows={holdingRows(p, full ? 10 : 4)} max={1} tone="is-alt" />
      </div>
    ),
  },
  holdings: {
    title: 'Holdings by weight',
    render: (p, full) => <Bars rows={holdingRows(p, full ? 12 : 6)} max={1} tone="is-alt" />,
  },
  sectors: {
    title: 'Sectors by weight',
    render: (p, full) => <Bars rows={sectorRows(p, full ? 12 : 6)} max={1} />,
  },
  classes: {
    title: 'Asset classes',
    render: (p) => (
      <Bars
        rows={p.concentration.classes.map((c) => ({
          label: c.label,
          value: c.weight,
          text: pct(c.weight),
        }))}
        max={1}
      />
    ),
  },
  performance: {
    title: 'Against the benchmark',
    render: (p, full) => (
      <>
        <Lines
          label={`Portfolio ${sgn(p.study.portfolioReturn)}, ${p.context.benchmark} ${sgn(p.study.benchmarkReturn)}, ${day(p.study.from)} to ${day(p.study.to)}`}
          lines={[
            {
              id: 'p',
              label: 'Portfolio',
              points: p.study.series.map((s) => ({ day: s.day, v: s.portfolio })),
            },
            {
              id: 'b',
              label: p.context.benchmark,
              points: p.study.series.map((s) => ({ day: s.day, v: s.benchmark })),
            },
          ]}
          height={full ? 200 : 110}
        />
        {full && p.study.rolling?.length > 1 ? (
          <div className="pfa-split">
            {['correlation', 'beta'].map((k) => (
              <div key={k}>
                <h4>
                  Rolling {k}, {p.study.rollingWindow} days
                </h4>
                <Lines
                  label={`Rolling ${k}`}
                  format={(v) => num(v)}
                  height={90}
                  lines={[
                    {
                      id: k,
                      label: 'Latest',
                      points: p.study.rolling.map((r) => ({ day: r.day, v: r[k] })),
                    },
                  ]}
                />
              </div>
            ))}
          </div>
        ) : null}
      </>
    ),
  },
  risk: {
    title: 'Share of money and share of risk',
    render: (p, full) => (
      <Table
        head={['Holding', 'Weight', 'Risk', ...(full ? ['Beta', 'Volatility'] : [])]}
        rows={[...p.risk.holdings]
          .sort((a, b) => (b.riskShare ?? -9) - (a.riskShare ?? -9))
          .slice(0, full ? 15 : 5)
          .map((h) => [
            h.ticker,
            pct(h.weight),
            pct(h.riskShare),
            ...(full ? [num(h.beta), pct(h.volatility)] : []),
          ])}
      />
    ),
  },
  matrix: {
    title: 'Correlation between holdings',
    render: (p, full) => <Matrix m={p.risk.matrix} risk={p.risk} compact={!full} />,
  },
  compare: {
    title: 'Replayed over past prices',
    render: (p, full) => (
      <>
        <Lines
          label="Cumulative return of each allocation"
          height={full ? 200 : 110}
          lines={[
            ...p.comparison.rows,
            { ...p.comparison.benchmark, label: p.context.benchmark },
          ].map((r) => ({ id: r.id, label: r.label, points: r.path }))}
        />
        <Table
          head={[
            'Allocation',
            'Return',
            'Volatility',
            'Largest fall',
            ...(full ? ['Beta', 'Correlation', 'Turnover'] : []),
          ]}
          rows={[
            ...p.comparison.rows,
            { ...p.comparison.benchmark, label: p.context.benchmark },
          ].map((r) => [
            r.label,
            sgn(r.cumulative),
            pct(r.volatility),
            pct(r.maxDrawdown),
            ...(full
              ? [num(r.beta), num(r.correlation), ok(r.turnover) ? pct(r.turnover, 0) : 'N/A']
              : []),
          ])}
        />
        <p className="pfa-note">
          Hypothetical, {day(p.comparison.from)} to {day(p.comparison.to)}. {p.comparison.method}
        </p>
      </>
    ),
  },
  stress: {
    title: 'Where the loss comes from',
    render: (p, full) => (
      <Bars
        rows={p.stress.rows
          .slice(0, full ? 12 : 5)
          .map((r) => ({ label: r.ticker, value: r.loss, text: pct(r.loss) }))}
      />
    ),
  },
  attribution: {
    title: 'Contribution to return',
    render: (p, full) => (
      <>
        <Bars
          rows={[...p.attribution.rows]
            .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
            .slice(0, full ? 15 : 6)
            .map((r) => ({ label: r.ticker, value: r.contribution, text: sgn(r.contribution) }))}
        />
        <p className="pfa-note">
          All holdings together: {sgn(p.attribution.total)}
          {p.attribution.missing.length
            ? `. No prices for ${p.attribution.missing.join(', ')}`
            : ''}
          .
        </p>
      </>
    ),
  },
  fits: {
    title: 'Fit to each benchmark',
    render: (p) => (
      <Table
        head={['Benchmark', 'Explained', 'Correlation', 'Beta']}
        rows={p.fits.map((f) => [f.symbol, pct(f.r2, 0), num(f.correlation), num(f.beta)])}
      />
    ),
  },
  overlap: {
    title: 'Shared holdings',
    render: (p) => (
      <Table
        head={['Fund', 'With', 'Shared']}
        rows={p.overlap.rows.map((r) => [r.a, r.b, pct(r.share, 0)])}
        caption={`From SEC filings dated ${day(p.overlap.rows[0].reportDate)}`}
      />
    ),
  },
  candidates: {
    title: 'Funds measured against your portfolio',
    render: (p) => (
      <Table
        caption="Screened by past correlation with your holdings. Research starting points, not recommendations."
        text={1}
        label="Funds measured against your portfolio"
        head={['Fund', 'Type', 'Correlation', 'Beta', 'Volatility', 'Already held inside']}
        rows={[
          ...new Map(
            p.strategies
              .flatMap((s) => s.candidates)
              .map((c) => [
                c.ticker,
                [
                  `${c.ticker} · ${c.name}`,
                  c.asset,
                  num(c.correlation),
                  num(c.beta),
                  pct(c.volatility),
                  c.overlap ? pct(c.overlap.inFund, 0) : 'No filing',
                ],
              ]),
          ).values(),
        ]}
      />
    ),
  },
};

/* ── the scenario builder ──────────────────────────────────────────────── */

function Limit({ label, value, onChange, min = 1 }) {
  const id = useId();
  return (
    <label className="pfa-limit" htmlFor={id}>
      <span>{label}</span>
      <span className="pfa-num">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max="100"
          step="1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        %
      </span>
    </label>
  );
}

function Builder({ p, seed }) {
  const first = seed || p.scenarioResult?.rules || {};
  const sector = Object.keys(first.sectorCaps || {})[0] || p.book.topSector;
  const inPct = (x) => (ok(x) ? String(Math.round(x * 100)) : '');
  const target = Object.entries(first.targets || {})[0] || null;
  const [one, setOne] = useState(target ? inPct(target[1]) : '');
  const [pos, setPos] = useState(inPct(first.maxPosition));
  const [shift, setShift] = useState(inPct(first.shift));
  const [sec, setSec] = useState(inPct(first.sectorCaps?.[sector]));
  const [to, setTo] = useState('cash');
  const n = (s) => (s === '' || !Number.isFinite(Number(s)) ? null : Number(s) / 100);
  const res = useMemo(
    () =>
      rebalance(p.book, {
        ...(target && n(one) != null ? { targets: { [target[0]]: n(one) } } : {}),
        shift: n(shift) ?? 0,
        maxPosition: n(pos),
        sectorCaps: sector && n(sec) != null ? { [sector]: n(sec) } : {},
        to,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.book, one, pos, shift, sec, to, sector],
  );
  const matrix = p.risk?.matrix;
  const vol = (key, cash) =>
    modelledVolatility(Object.fromEntries(res.rows.map((r) => [r.ticker, r[key]])), matrix, cash);
  const v0 = res.ok && matrix ? vol('current', res.cash.current) : null;
  const v1 = res.ok && matrix ? vol('proposed', res.cash.proposed) : null;
  const moved = res.ok ? res.rows.filter((r) => Math.abs(r.change) > 0.0005) : [];
  const usd = p.book.invested;
  return (
    <div className="pfa-builder">
      <div className="pfa-limits">
        {target ? <Limit label={target[0]} value={one} onChange={setOne} /> : null}
        {first.shift ? (
          <Limit label="Move out of every holding" value={shift} onChange={setShift} min={0} />
        ) : null}
        <Limit label="Any one position, at most" value={pos} onChange={setPos} />
        {sector ? <Limit label={`${sector}, at most`} value={sec} onChange={setSec} /> : null}
        <span className="pfa-limit">
          <span>Money freed goes to</span>
          <EzDropdown
            size="sm"
            label="Money freed goes to"
            value={to}
            onChange={setTo}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'holdings', label: 'Other holdings' },
            ]}
          />
        </span>
      </div>
      <div aria-live="polite">
        {!res.ok ? (
          <p className="pfa-warn">{res.problems.join(' ')}</p>
        ) : (
          <>
            <p className="pfa-result">
              {moved.length ? (
                <>
                  Sells <b>{pct(res.turnover, 0)}</b> of invested value
                  {usd ? ` (about ${money(res.turnover * usd)})` : ''}. Largest position{' '}
                  <b>{pct(res.largest.current)}</b> to <b>{pct(res.largest.proposed)}</b>. Effective
                  holdings <b>{res.effective.current}</b> to <b>{res.effective.proposed}</b>.
                  {ok(v0) && ok(v1) ? (
                    <>
                      {' '}
                      Volatility on past data <b>{pct(v0)}</b> to <b>{pct(v1)}</b>.
                    </>
                  ) : null}
                </>
              ) : (
                'Your weights already meet these limits.'
              )}
            </p>
            {moved.length ? (
              <Table
                head={['Holding', 'Now', 'Scenario', usd ? 'Dollars' : 'Change']}
                rows={[
                  ...moved.map((r) => [
                    r.ticker,
                    pct(r.current),
                    pct(r.proposed),
                    usd ? money(r.change * usd) : sgn(r.change),
                  ]),
                  ...(Math.abs(res.cash.change) > 0.0005
                    ? [
                        [
                          'Cash',
                          pct(res.cash.current),
                          pct(res.cash.proposed),
                          usd ? money(res.cash.change * usd) : sgn(res.cash.change),
                        ],
                      ]
                    : []),
                ]}
              />
            ) : null}
            {res.warnings.map((w) => (
              <p key={w} className="pfa-warn">
                {w}
              </p>
            ))}
          </>
        )}
      </div>
      <p className="pfa-note">
        Shares of today’s invested value
        {usd ? '' : '; dollar amounts are withheld because prices are from different dates'}.
        Hypothetical, before costs and tax. No trade is placed.
      </p>
    </div>
  );
}

/* ── strategies ────────────────────────────────────────────────────────── */

function Strategy({ s, open, onToggle, onTry }) {
  const id = useId();
  return (
    <li className={`pfa-strat${open ? ' is-open' : ''}`}>
      <button
        type="button"
        data-native-button
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <i className={`bi ${s.icon}`} aria-hidden="true" />
        <span>
          <b>{s.name}</b>
          <small>{s.objective}</small>
        </span>
        <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
      </button>
      {open ? (
        <div id={id} className="pfa-strat-body">
          <p>{s.why}</p>
          <dl>
            {[
              ['Changes', s.changes],
              ['May reduce', s.reduces],
              ['Adds', s.adds],
              ['Your approach', s.preserves],
              ['Still needed', s.needs],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
            {s.candidates.length ? (
              <div>
                <dt>To research</dt>
                <dd>
                  {s.candidates.map((c) => (
                    <span key={c.ticker} className="pfa-cand">
                      <b>{c.ticker}</b> {c.name}: correlation with your portfolio{' '}
                      {num(c.correlation)}, beta {num(c.beta)}
                    </span>
                  ))}
                </dd>
              </div>
            ) : null}
          </dl>
          <button type="button" data-native-button className="pfa-link" onClick={() => onTry(s)}>
            <i className="bi bi-sliders" aria-hidden="true" /> Try it on my weights
          </button>
        </div>
      ) : null}
    </li>
  );
}

/* ── the answer ────────────────────────────────────────────────────────── */

export function PortfolioAnswer({
  p,
  mode = 'compact',
  current = null,
  onAsk = null,
  onOpenFull = null,
}) {
  const full = mode === 'full';
  const [open, setOpen] = useState(null);
  const [seed, setSeed] = useState(null);
  const [showCtx, setShowCtx] = useState(false);
  if (!p) return null;

  if (p.status !== 'ok')
    return (
      <article className="pfa" aria-label="Portfolio answer">
        <h3 className="pfa-h">{p.headline}</h3>
        {p.summary.map((t) => (
          <p key={t}>{t}</p>
        ))}
        {p.choices?.length && onAsk ? (
          <div className="pfa-next">
            {p.choices.map((c) => (
              <button
                key={c.source}
                type="button"
                data-native-button
                onClick={() => onAsk(c.question)}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : null}
        {p.href ? (
          <Link className="pfa-link" href={p.href}>
            {p.status === 'signin' ? 'Sign in' : 'Open portfolio research'}
          </Link>
        ) : null}
      </article>
    );

  const c = p.context;
  const f = p.freshness;
  const changed = contextChange(c, current);
  const blocks = p.components.filter((id) => BLOCKS[id] && (full || id !== 'candidates'));
  const lead = full ? blocks : blocks.slice(0, 1);
  const rest = full ? [] : blocks.slice(1);
  const canBuild = p.book.holdings.length > 1;
  const showBuilder = canBuild && (seed || p.components.includes('rebalance'));
  const block = (id) => (
    <section key={id} className="pfa-block">
      <h4>{BLOCKS[id].title}</h4>
      {BLOCKS[id].render(p, full)}
    </section>
  );

  return (
    <article className={`pfa${full ? ' is-full' : ''}`} aria-label="Portfolio answer">
      <div className="pfa-ctx">
        <button
          type="button"
          data-native-button
          aria-expanded={showCtx}
          onClick={() => setShowCtx((v) => !v)}
        >
          <i
            className={`bi ${f.aligned ? 'bi-check-circle' : 'bi-exclamation-triangle'}`}
            aria-hidden="true"
          />
          <span>
            {c.label} · {c.holdings} holding{c.holdings === 1 ? '' : 's'} · {c.benchmark} ·{' '}
            {c.period}
          </span>
          <i className={`bi ${showCtx ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
        </button>
        {showCtx ? (
          <dl>
            <div>
              <dt>Holdings valued at</dt>
              <dd>{f.valuedAt ? `${day(f.valuedAt)} close` : 'last saved prices'}</dd>
            </div>
            {f.performance ? (
              <div>
                <dt>Performance</dt>
                <dd>
                  {day(f.performance.from)} to {day(f.performance.to)}
                </dd>
              </div>
            ) : null}
            {f.risk ? (
              <div>
                <dt>Risk window</dt>
                <dd>
                  {day(f.risk.from)} to {day(f.risk.to)}, {f.risk.observations} sessions
                </dd>
              </div>
            ) : null}
            {f.explain ? <p>{f.explain}</p> : null}
            {f.history ? <p>{f.history}</p> : null}
          </dl>
        ) : null}
      </div>
      {changed ? (
        <p className="pfa-warn" role="status">
          {changed}
        </p>
      ) : null}
      {f.note ? <p className="pfa-warn">{f.note}</p> : null}

      <h3 className="pfa-h">{p.headline}</h3>
      {p.summary.map((t) => (
        <p key={t}>{t}</p>
      ))}

      {p.metrics.length ? (
        <dl className="pfa-metrics">
          {p.metrics.slice(0, full ? 10 : 4).map((m) => (
            <div key={m.id} title={m.basis}>
              <dt>{m.label}</dt>
              <dd>{m.text}</dd>
              <dd className="pfa-sub">{m.sub}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {p.strategies.length && p.components[0] === 'strategies' ? null : lead.map(block)}

      {p.strategies.length ? (
        <section className="pfa-block">
          <h4>Strategies to research</h4>
          <ul className="pfa-strats">
            {p.strategies.map((s) => (
              <Strategy
                key={s.id}
                s={s}
                open={open === s.id}
                onToggle={() => setOpen((o) => (o === s.id ? null : s.id))}
                onTry={(x) => setSeed(x)}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {p.strategies.length && p.components[0] === 'strategies' ? lead.map(block) : null}

      {showBuilder ? (
        <section className="pfa-block">
          <h4>{seed ? `${seed.name}: illustrative limits` : 'Change the limits'}</h4>
          <Builder key={seed?.id || 'own'} p={p} seed={seed?.rules || null} />
        </section>
      ) : null}

      {rest.map((id) => (
        <details key={id} className="pfa-fold">
          <summary>{BLOCKS[id].title}</summary>
          {BLOCKS[id].render(p, false)}
        </details>
      ))}

      {p.upgrade ? (
        <p className="pfa-note">
          {p.upgrade.text} <Link href={p.upgrade.href}>See plans</Link>
        </p>
      ) : null}
      <details className="pfa-fold" open={full || undefined}>
        <summary>Limits and sources</summary>
        <ul>
          {p.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <ul>
          {p.evidence.map((e) => (
            <li key={e.id}>
              {e.title} <span className="pfa-sub">({e.kind.toLowerCase()})</span>
            </li>
          ))}
        </ul>
      </details>

      {onAsk && p.actions.length ? (
        <div className="pfa-next" aria-label="Follow-up research">
          {p.actions.map((a) => (
            <button key={a.id} type="button" data-native-button onClick={() => onAsk(a.question)}>
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
      {onOpenFull ? (
        <button type="button" data-native-button className="pfa-link" onClick={onOpenFull}>
          <i className="bi bi-arrows-fullscreen" aria-hidden="true" /> Open the full analysis
        </button>
      ) : null}
    </article>
  );
}

export default PortfolioAnswer;
