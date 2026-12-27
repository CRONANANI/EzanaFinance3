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

const shareRows = (rows, key, n) =>
  rows.slice(0, n).map((x) => ({ label: x[key], value: x.weight, text: pct(x.weight) }));

/** A square table of values between the same names, tinted by size. */
function Grid({ tickers, cells, text, max = 12 }) {
  const t = tickers.slice(0, max);
  return (
    <div className="pfa-scroll" tabIndex={0} role="region" aria-label={`Table of ${t.join(', ')}`}>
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
              {t.map((y, k) => {
                const c = cells[i][k];
                return (
                  <td
                    key={y}
                    style={ok(c) ? { '--c': Math.round(Math.abs(c) * 60) } : undefined}
                    className={c < 0 ? 'is-neg' : undefined}
                  >
                    {i === k ? '' : ok(c) ? text(c) : 'N/A'}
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
  return <Grid tickers={m.tickers} cells={m.corr} text={num} />;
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
  sector_index: {
    title: 'Sector weights beside the index',
    render: (p, full) => (
      <Table
        head={['Sector', 'Portfolio', p.context.benchmark, 'Difference']}
        rows={p.sectorIndex.rows
          .slice(0, full ? 12 : 6)
          .map((r) => [r.sector, pct(r.own), pct(r.index), sgn(r.gap)])}
        caption={`${p.context.benchmark} from ${p.sectorIndex.proxy} holdings, ${day(p.sectorIndex.reportDate)}. Funds you hold are opened where a public filing exists.`}
      />
    ),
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
        {full ? (
          <Table
            text={1}
            label="What each strategy does"
            head={['Strategy', 'Adds', 'Cuts', 'Cash after']}
            rows={p.strategies
              .filter((x) => x.allocation)
              .map((x) => [
                x.name,
                x.allocation.added.join(', ') ||
                  (x.allocation.raised.length ? 'Your other holdings' : 'Nothing new'),
                x.allocation.reduced.length,
                pct(x.allocation.cash.account.proposed),
              ])}
          />
        ) : null}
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
  adjusted: {
    title: 'Return for the risk taken',
    render: (p) => {
      const a = p.study.adjusted;
      return (
        <Table
          head={['', 'Portfolio', p.context.benchmark]}
          rows={[
            ['Sharpe ratio', `${num(a.sharpe)} ± ${num(a.sharpeError)}`, num(a.benchmarkSharpe)],
            ['Above Treasury bills, a year', sgn(a.excessAnnual), ''],
            ...(a.alpha
              ? [['Alpha, a year', `${sgn(a.alpha.value)} ± ${pct(a.alpha.se)}`, '']]
              : []),
          ]}
          caption={`${a.observations} trading days, against an average bill yield of ${pct(a.averageRate)}.`}
        />
      );
    },
  },
  impact: {
    title: 'What an addition would have changed',
    render: (p, full) => (
      <Table
        head={[
          'With',
          'Volatility',
          'Correlation',
          'Largest fall',
          ...(full ? ['Beta', 'Its share of risk'] : []),
        ]}
        rows={[
          [
            'Today',
            pct(p.screen.before.volatility),
            num(p.screen.before.correlation),
            pct(p.screen.before.maxDrawdown),
            ...(full ? [num(p.screen.before.beta), ''] : []),
          ],
          ...p.screen.rows
            .slice(0, full ? 8 : 4)
            .map((r) => [
              r.ticker,
              pct(r.impact.volatility.to),
              num(r.impact.correlation.to),
              pct(r.impact.maxDrawdown.to),
              ...(full ? [num(r.impact.beta.to), pct(r.riskShare)] : []),
            ]),
        ]}
        caption={`Each at ${pct(p.screen.share, 0)} of the account, sold evenly from what you hold. ${p.screen.observations} shared days to ${day(p.screen.to)}.`}
      />
    ),
  },
  screen: {
    title: 'How the options were screened',
    render: (p) => (
      <>
        <ol className="pfa-steps">
          {p.screen.stages.map((s) => (
            <li key={s.id}>
              <span>
                {s.label}
                {s.out.length ? (
                  <small>
                    {' '}
                    left out{' '}
                    {s.out
                      .slice(0, 4)
                      .map((o) => o.ticker)
                      .join(', ')}
                    {s.out.length > 4 ? ` and ${s.out.length - 4} more` : ''}: {s.out[0].why}
                  </small>
                ) : null}
              </span>
              <b>{s.left}</b>
            </li>
          ))}
        </ol>
        <Table
          text={1}
          label="Screened instruments"
          head={[
            'Instrument',
            'Type',
            'Correlation',
            'Own volatility',
            'Independent',
            'Already held inside',
          ]}
          rows={p.screen.rows.map((c) => [
            `${c.ticker} · ${c.name}`,
            c.sector && c.role === 'stock' ? c.sector : c.asset,
            num(c.correlation),
            pct(c.volatility),
            pct(c.independence, 0),
            c.overlap ? pct(c.overlap.inFund, 0) : 'No filing',
          ])}
        />
      </>
    ),
  },
  lookthrough: {
    title: 'Inside the funds',
    render: (p, full) => (
      <>
        <div className="pfa-split">
          <Bars rows={shareRows(p.look.sectors, 'sector', full ? 8 : 4)} max={1} />
          <Bars rows={shareRows(p.look.companies, 'ticker', full ? 10 : 4)} max={1} tone="is-alt" />
        </div>
        <p className="pfa-note">
          Largest holdings of {p.look.funds.map((f) => f.ticker).join(', ')} from SEC filings dated{' '}
          {day(p.look.dates.at(-1))}. Sectors known for {pct(p.look.coverage.sector, 0)} of invested
          value{p.look.missing.length ? `; nothing on file for ${p.look.missing.join(', ')}` : ''}.
        </p>
      </>
    ),
  },
  fund_matrix: {
    title: 'Overlap between your funds',
    render: (p) => (
      <Grid tickers={p.fundMatrix.tickers} cells={p.fundMatrix.share} text={(c) => pct(c, 0)} />
    ),
  },
  income: {
    title: 'Where the income comes from',
    render: (p, full) => (
      <Table
        head={[
          'Holding',
          'Yield',
          'Share of income',
          ...(full ? ['Growth', 'Pays', 'Last ex-date'] : []),
        ]}
        rows={p.income.rows
          .slice(0, full ? 15 : 5)
          .map((r) => [
            r.ticker,
            r.status === 'none' ? 'None' : pct(r.yield),
            pct(r.share, 0),
            ...(full
              ? [
                  r.growth == null ? 'N/A' : sgn(r.growth),
                  r.status === 'stopped' ? 'Stopped' : r.schedule || 'N/A',
                  r.lastExDate ? day(r.lastExDate) : 'N/A',
                ]
              : []),
          ])}
        caption={`Regular dividends of the twelve months to ${day(p.income.asOf)}. Covers ${pct(p.income.coverage, 0)} of invested value.`}
      />
    ),
  },
  geography: {
    title: 'Where it is based',
    render: (p, full) => {
      const unknown = Math.max(0, 1 - p.look.coverage.country);
      return (
        <>
          <Bars
            rows={[
              ...shareRows(p.look.countries, 'name', full ? 12 : 5),
              ...(unknown > 0.005
                ? [{ label: 'Not known', value: unknown, text: pct(unknown) }]
                : []),
            ]}
            max={1}
          />
          <p className="pfa-note">
            Business address for companies, filed issuer country for funds. Not where revenue is
            earned.
          </p>
        </>
      );
    },
  },
  liquidity: {
    title: 'Time to sell',
    render: (p, full) => (
      <Table
        head={['Holding', 'Days', 'Of a day’s volume', ...(full ? ['Traded a day'] : [])]}
        rows={p.liquidity.rows
          .slice(0, full ? 15 : 5)
          .map((r) => [
            r.ticker,
            r.days < 0.1 ? 'Under 0.1' : num(r.days, 1),
            r.ofDailyVolume < 0.0005 ? 'Under 0.1%' : pct(r.ofDailyVolume),
            ...(full ? [money(r.averageDollars)] : []),
          ])}
        caption={`Selling ${pct(p.liquidity.participation, 0)} of each day’s average volume over ${p.liquidity.window} sessions. Says nothing about the price.`}
      />
    ),
  },
  factors: {
    title: 'Factor tilts',
    render: (p, full) => (
      <Table
        head={['Factor', 'Loading', 'Clear', ...(full ? ['Error', 'Measured with'] : [])]}
        rows={p.factors.rows.map((r) => [
          r.label,
          num(r.value),
          r.clear ? 'Yes' : 'No',
          ...(full ? [num(r.se), r.proxy] : []),
        ])}
        caption={`${p.factors.observations} days to ${day(p.factors.to)}. Clear means at least two standard errors from zero. Together they explain ${pct(p.factors.r2, 0)}.`}
      />
    ),
  },
  macro: {
    title: 'Link with the economy',
    render: (p, full) => (
      <Table
        head={['On a day with', 'Portfolio', 'Clear', ...(full ? ['Error', 'Days'] : [])]}
        rows={p.macro.rows.map((r) => [
          r.says,
          sgn(r.effect, 2),
          r.clear ? 'Yes' : 'No',
          ...(full ? [pct(r.error, 2), r.observations] : []),
        ])}
        caption="Beside the market’s own move that day. Clear means at least two standard errors from zero."
      />
    ),
  },
  optimize: {
    title: 'Optimized mixes, tested on days they had not seen',
    render: (p, full) => (
      <>
        <Table
          head={[
            'Mix',
            'Volatility, unseen days',
            'Sold',
            ...(full ? ['On fitted days', 'Weights that moved'] : []),
          ]}
          rows={[
            [
              'Your weights today',
              pct(p.optimum.current.tested),
              '0%',
              ...(full ? [pct(p.optimum.current.fitted), ''] : []),
            ],
            ...p.optimum.rows.map((r) => [
              r.label,
              pct(r.tested),
              pct(r.turnover, 0),
              ...(full ? [pct(r.fitted), pct(r.drift, 0)] : []),
            ]),
          ]}
          caption={`Fitted ${day(p.optimum.from)} to ${day(p.optimum.split)}, tested to ${day(p.optimum.to)}. No position above ${pct(p.optimum.limits.position, 0)}.`}
        />
        {full ? (
          <Table
            label="Weights of each mix"
            head={['Holding', 'Now', ...p.optimum.rows.map((r) => r.label)]}
            rows={[...p.optimum.rows[0].weights]
              .sort((a, b) => b.now - a.now)
              .map((w) => [
                w.ticker,
                pct(w.now),
                ...p.optimum.rows.map((r) =>
                  pct(r.weights.find((x) => x.ticker === w.ticker).weight),
                ),
              ])}
          />
        ) : null}
      </>
    ),
  },
  thesis: {
    title: 'Against your thesis',
    render: (p) => (
      <ul className="pfa-checks">
        {p.thesis.checks.map((c) => (
          <li key={c.id}>
            <i
              className={`bi ${c.pass ? 'bi-check-circle' : 'bi-dash-circle'}`}
              aria-hidden="true"
            />
            <span>
              <b>{c.label}</b> {c.pass ? 'Fits' : 'Departs'}: {c.text}
            </span>
          </li>
        ))}
      </ul>
    ),
  },
  contracts: {
    title: 'Federal contracts by holding',
    render: (p, full) => (
      <Table
        text={full ? 3 : null}
        head={['Holding', 'Of revenue', 'Weight', ...(full ? ['Main agency', 'Awarded'] : [])]}
        rows={p.contracts.rows
          .slice(0, full ? 15 : 5)
          .map((r) => [
            r.ticker,
            pct(r.ofRevenue),
            pct(r.weight),
            ...(full ? [r.agency || 'N/A', money(r.amount)] : []),
          ])}
        caption={`Federal obligations in fiscal ${p.contracts.year}, from USAspending.`}
      />
    ),
  },
  congress: {
    title: 'Disclosed trades by members of Congress',
    render: (p, full) => (
      <Table
        head={['Holding', 'Bought', 'Sold', 'Members', ...(full ? ['Latest'] : [])]}
        rows={p.congress.rows
          .slice(0, full ? 15 : 6)
          .map((r) => [r.ticker, r.buys, r.sells, r.members, ...(full ? [day(r.last)] : [])])}
        caption={`Since ${day(p.congress.since)}.`}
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
  const places = p.book.destinations || [
    { id: 'cash', label: 'Cash' },
    { id: 'holdings', label: 'Other holdings, by size' },
  ];
  /* A strategy opens with its own instruments, so its result here is the one on its card. */
  const own = seed?.funds?.length
    ? [{ id: 'own', label: seed.funds.map((f) => f.ticker).join(' and '), funds: seed.funds }]
    : [];
  const options = [
    ...own,
    ...places,
    ...(first.to === 'peers' ? [{ id: 'peers', label: 'Same sector' }] : []),
  ];
  const [to, setTo] = useState(
    own.length ? 'own' : options.some((o) => o.id === first.to) ? first.to : 'cash',
  );
  const place = options.find((o) => o.id === to);
  const n = (s) => (s === '' || !Number.isFinite(Number(s)) ? null : Number(s) / 100);
  const res = useMemo(
    () =>
      rebalance(p.book, {
        ...(target && n(one) != null ? { targets: { [target[0]]: n(one) } } : {}),
        shift: n(shift) ?? 0,
        maxPosition: n(pos),
        sectorCaps: sector && n(sec) != null ? { [sector]: n(sec) } : {},
        ...(first.keep?.length ? { keep: first.keep } : {}),
        to: place?.funds || to,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.book, one, pos, shift, sec, to, sector],
  );
  const matrix = p.risk?.matrix;
  const known = (key) => res.rows.every((r) => !(r[key] > 0) || matrix?.tickers.includes(r.ticker));
  const vol = (key, cash) =>
    modelledVolatility(Object.fromEntries(res.rows.map((r) => [r.ticker, r[key]])), matrix, cash);
  const v0 = res.ok && matrix && known('proposed') ? vol('current', res.cash.current) : null;
  const v1 = res.ok && matrix && known('proposed') ? vol('proposed', res.cash.proposed) : null;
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
            options={options.map((o) => ({ value: o.id, label: o.label }))}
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
                head={['Share of account', 'Now', 'After', usd ? 'Dollars' : 'Change']}
                rows={[
                  ...moved.map((r) => [
                    r.ticker,
                    pct(r.account.current),
                    pct(r.account.proposed),
                    usd ? money(r.change * usd) : sgn(r.change),
                  ]),
                  ...(Math.abs(res.cash.change) > 0.0005
                    ? [
                        [
                          'Cash',
                          pct(res.cash.account.current),
                          pct(res.cash.account.proposed),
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
        Limits are shares of today’s invested value; the table is the whole account, cash included,
        so it adds up to 100%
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
          {s.note ? <p>{s.note}</p> : null}
          {s.effect ? (
            <Table
              label={`${s.name}, before and after`}
              head={['Past prices', 'Today', 'With this']}
              rows={[
                ['Volatility', pct(s.effect.volatility.from), pct(s.effect.volatility.to)],
                ['Correlation', num(s.effect.correlation.from), num(s.effect.correlation.to)],
                ['Largest fall', pct(s.effect.maxDrawdown.from), pct(s.effect.maxDrawdown.to)],
                ['Beta', num(s.effect.beta.from), num(s.effect.beta.to)],
                ['Sold', '', pct(s.allocation.turnover, 0)],
              ]}
            />
          ) : null}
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
  const blocks = p.components.filter((id) => BLOCKS[id] && (full || id !== 'screen'));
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
            {p.objectives?.text ? (
              <div>
                <dt>What you asked for</dt>
                <dd>{p.objectives.text}</dd>
              </div>
            ) : null}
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
      {p.wouldChange ? <p className="pfa-sub">What would change this: {p.wouldChange}</p> : null}
      {p.interpreting ? (
        <p className="pfa-sub" role="status">
          Interpreting these figures…
        </p>
      ) : null}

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
          <Builder
            key={seed?.id || 'own'}
            p={p}
            seed={
              seed
                ? {
                    ...seed.rules,
                    funds: seed.rules.to
                      ? null
                      : (seed.candidates || []).map((c) => ({
                          ticker: c.ticker,
                          label: c.name,
                          sector: c.sector || 'Funds',
                          share: 1,
                        })),
                  }
                : null
            }
          />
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
        <p className="pfa-note">
          {p.synthesis?.by === 'model'
            ? 'Every figure is calculated. A model wrote the explanation, and each number in it was checked against the calculation.'
            : 'Every figure and sentence is calculated from the data below.'}
        </p>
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
