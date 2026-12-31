'use client';

/**
 * PortfolioAnswer (Dec 27 2026): the one renderer for a portfolio answer, in the widget
 * (compact, sidebar) and the full workspace (full). It draws the payload portfolio/answer.js
 * calculated and validated; it computes nothing except the scenario builder, which uses the
 * same pure function the server does. Nothing here can place a trade.
 */
import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AnswerComponent,
  AnswerHead,
  BarList,
  CoverageNotice,
  Disclosure,
  Findings,
  Insight,
  LineChart,
  MainFigure,
  ResearchActions,
  StateNote,
} from '@/components/sonar/answer/AnswerParts';
import { barsOf, portfolioDashboard } from '@/lib/sonar/presentation/answer-dashboard';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { packBento } from '@/lib/sonar/dashboard/layout';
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

/** Shares and contributions on one stated scale (sonar/answer BarList). */
const Bars = ({ bare = true, ...c }) => {
  const made = barsOf({ id: 'bars', noun: 'rows', ...c });
  return made ? <BarList c={made} bare={bare} /> : null;
};

/** Lines on one scale that keeps zero in view. lines: [{ id, label, points: [{day, v}] }] */
const Lines = ({ lines, label, height = 120, format = (v) => sgn(v) }) => (
  <LineChart
    zero
    area
    lines={lines.map((l) => ({
      id: l.id,
      label: l.label,
      points: l.points.map((p) => ({ x: p.day, y: ok(p.v) ? p.v : null })),
    }))}
    label={label}
    height={height}
    format={format}
  />
);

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

const sectorRows = (p) =>
  p.concentration.sectors.map((x) => ({
    label: x.sector,
    value: x.weight,
    text: pct(x.weight),
  }));

const shareRows = (rows, key) =>
  rows.map((x) => ({ label: x[key], value: x.weight, text: pct(x.weight) }));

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
  sectors: {
    title: 'Sectors by weight',
    render: (p, full) => (
      <Bars rows={sectorRows(p)} unit="% of invested value" noun="sectors" shown={full ? 12 : 5} />
    ),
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
        unit="% of invested value"
        noun="classes"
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
          height={full ? 220 : 140}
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
  /* Every holding with its beta and volatility. The widget draws money beside risk instead. */
  risk: {
    title: 'Risk by holding',
    render: (p) => (
      <Table
        head={['Holding', 'Weight', 'Risk', 'Beta', 'Volatility']}
        rows={[...p.risk.holdings]
          .sort((x, y) => (y.riskShare ?? -9) - (x.riskShare ?? -9))
          .slice(0, 15)
          .map((h) => [h.ticker, pct(h.weight), pct(h.riskShare), num(h.beta), pct(h.volatility)])}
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
        rows={p.stress.rows.map((r) => ({ label: r.ticker, value: r.loss, text: pct(r.loss) }))}
        unit="% of the account"
        noun="holdings"
        shown={full ? 12 : 5}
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
            .map((r) => ({ label: r.ticker, value: r.contribution, text: sgn(r.contribution) }))}
          unit="% of the starting value"
          noun="holdings"
          shown={full ? 15 : 6}
        />
        {full || p.attribution.missing.length || Math.abs(p.attribution.unexplained) >= 0.005 ? (
          <p className="pfa-note">
            All holdings together: {sgn(p.attribution.total)}
            {p.attribution.missing.length
              ? `. No prices for ${p.attribution.missing.join(', ')}`
              : ''}
            .
          </p>
        ) : null}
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
          <Bars
            rows={shareRows(p.look.sectors, 'sector')}
            unit="% of invested value, by sector"
            noun="sectors"
            shown={full ? 8 : 4}
          />
          <Bars
            rows={shareRows(p.look.companies, 'ticker')}
            unit="% of invested value, by company"
            noun="companies"
            shown={full ? 10 : 4}
          />
        </div>
        <p className="pfa-note">
          Largest holdings of {p.look.funds.map((f) => f.ticker).join(', ')} from SEC filings dated{' '}
          {day(p.look.dates.at(-1))}. Sectors known for {pct(p.look.coverage.sector, 0)} of invested
          value{p.look.missing.length ? `; nothing on file for ${p.look.missing.join(', ')}` : ''}.
          {p.look.notOpened > 0.005
            ? ` ${pct(p.look.notOpened, 0)} of invested value is in funds’ other holdings, which are not listed here.`
            : ''}
        </p>
        {full && p.look.companies.some((c) => c.through?.length) ? (
          <Table
            head={['Company', 'Held directly', 'Through funds', 'Together']}
            rows={p.look.companies
              .filter((c) => c.through?.length)
              .slice(0, 8)
              .map((c) => [
                c.classes ? c.classes.join(', ') : c.ticker,
                c.direct ? pct(c.direct) : 'None',
                c.through.map((t) => `${t.fund} ${pct(t.weight)}`).join(', '),
                pct(c.weight),
              ])}
          />
        ) : null}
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
              ...shareRows(p.look.countries, 'name'),
              ...(unknown > 0.005
                ? [{ label: 'Not known', value: unknown, text: pct(unknown) }]
                : []),
            ]}
            unit="% of invested value"
            noun="countries"
            shown={full ? 12 : 6}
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
        head={['Holding', 'Against revenue', 'Weight', ...(full ? ['Main agency', 'Awarded'] : [])]}
        rows={p.contracts.rows
          .slice(0, full ? 15 : 5)
          .map((r) => [
            r.ticker,
            pct(r.ofRevenue),
            pct(r.weight),
            ...(full ? [r.agency || 'N/A', money(r.amount)] : []),
          ])}
        caption={`Federal obligations in fiscal ${p.contracts.year}, from USAspending, set against a year of revenue. They compare sizes and are not a share of revenue.`}
      />
    ),
  },
  exposures: {
    title: 'What several holdings share',
    render: (p, full) => (
      <Table
        text={full ? 4 : null}
        head={['Exposure', 'Held', 'Reported sales', ...(full ? ['Holdings', 'Evidence'] : [])]}
        rows={[
          ...p.exposures.rows
            .slice(0, full ? 10 : 5)
            .map((r) => [
              r.label,
              pct(r.held),
              ok(r.ofRevenue) ? pct(r.ofRevenue) : ok(r.scale) ? 'Awards only' : 'Not stated',
              ...(full ? [r.tickers.join(', '), r.tieLabel] : []),
            ]),
        ]}
        caption={`Held is invested value in those companies, not a possible loss. Reported sales is what the companies say comes from it, weighted by what you hold. The rows overlap and do not add up.${p.exposures.year ? ` Contracts are for federal fiscal ${p.exposures.year}.` : ''}`}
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
  insiders: {
    title: 'Open-market trades by company insiders',
    render: (p, full) => (
      <Table
        head={['Holding', 'Bought', 'Buyers', 'Sold', ...(full ? ['Sellers', 'Latest'] : [])]}
        rows={p.insiders.rows
          .slice(0, full ? 15 : 6)
          .map((r) => [
            r.ticker,
            r.buyers ? money(r.bought) : 'none',
            r.buyers,
            r.sellers ? money(r.sold) : 'none',
            ...(full ? [r.sellers, day(r.last)] : []),
          ])}
        caption={`Forms filed since ${day(p.insiders.since)}. Awards and tax payments are left out.`}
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

/* ── how wide each piece is in the workspace ───────────────────────────── */

const count = (x) => (Array.isArray(x) ? x.length : 0);
/** [preferred twelfths, least twelfths, estimated height]. A table with many columns takes a row. */
function sizeOf(id, p) {
  const bars = (n) => [6, 4, 90 + 30 * Math.min(n, 15)];
  const table = (n, wide = false) => [wide ? 12 : 6, wide ? 8 : 5, 90 + 32 * Math.min(n, 15)];
  switch (id) {
    case 'performance':
      return p.study?.rolling?.length > 1 ? [12, 7, 480] : [7, 6, 330];
    case 'attribution':
      return [5, 4, 110 + 30 * Math.min(count(p.attribution?.rows), 15)];
    case 'sectors':
      return bars(count(p.concentration?.sectors));
    case 'classes':
      return bars(count(p.concentration?.classes));
    case 'stress':
      return bars(count(p.stress?.rows));
    case 'geography':
      return bars(count(p.look?.countries));
    case 'risk':
      return table(count(p.risk?.holdings));
    case 'sector_index':
      return table(count(p.sectorIndex?.rows));
    case 'income':
      return table(count(p.income?.rows), true);
    case 'fits':
      return table(4);
    case 'adjusted':
      return table(3);
    case 'factors':
      return table(count(p.factors?.rows));
    case 'macro':
      return table(count(p.macro?.rows));
    case 'liquidity':
      return table(count(p.liquidity?.rows));
    case 'congress':
      return table(count(p.congress?.rows));
    case 'insiders':
      return table(count(p.insiders?.rows));
    case 'matrix':
    case 'fund_matrix':
      return [7, 6, 420];
    default:
      return [12, 8, 420];
  }
}
/** Rows of the grid, by the board's own packing: reading order kept, no short piece stretched. */
function packCells(list) {
  const items = list.filter(Boolean);
  const placed = new Map(
    packBento(items.map(([id, , [span, min, h]]) => ({ id, span, min, h }))).map((x) => [x.id, x]),
  );
  return items.map(([id, node]) => ({ id, node, ...placed.get(id) }));
}

/* ── the answer ────────────────────────────────────────────────────────── */

export function PortfolioAnswer({
  p,
  mode = 'compact',
  current = null,
  level = null,
  onAsk = null,
  onOpenFull = null,
}) {
  const full = mode === 'full';
  const [open, setOpen] = useState(null);
  const [seed, setSeed] = useState(null);
  if (!p) return null;

  if (p.status !== 'ok')
    return (
      <article className="sda pfa" aria-label="Portfolio answer">
        <AnswerHead category="Portfolio intelligence" title={p.headline} />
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
  const d = portfolioDashboard(p, { level });
  const changed = contextChange(c, current);
  /* The first picture, the bars and the money-beside-risk rows draw these themselves. */
  const drawn = new Set(['concentration', ...(d.drawn.holdings ? ['holdings'] : [])]);
  if (!full && d.drawn.risk) drawn.add('risk');
  const blocks = p.components.filter(
    (id) => BLOCKS[id] && !drawn.has(id) && (full || id !== 'screen'),
  );
  const fewSectors = Boolean(d.primary?.parts) && p.concentration.sectors.length <= 5;
  if (!full && fewSectors && blocks.includes('sectors'))
    blocks.splice(blocks.indexOf('sectors'), 1);
  /* The allocation bar already names every sector when there are few. */
  if (p.components.includes('concentration') && !blocks.includes('sectors') && !fewSectors)
    blocks.push('sectors');
  /* How the options were screened is method: it follows what was found. */
  if (full && blocks.includes('screen')) blocks.push(...blocks.splice(blocks.indexOf('screen'), 1));
  /* A question about a return opens with the two lines when there are enough days for them, and
     then with what each holding added. */
  if (blocks.includes('performance') && ['attribution', 'benchmark'].includes(p.scenario.primary))
    blocks.sort((a, b) => (b === 'performance') - (a === 'performance'));
  const about = p.scenario.primary === 'attribution' ? 2 : 1;
  const lead = full ? blocks : blocks.slice(0, d.primary ? 0 : about);
  const rest = full ? [] : blocks.slice(lead.length);
  const canBuild = p.book.holdings.length > 1;
  const showBuilder = canBuild && (seed || p.components.includes('rebalance'));
  const block = (id) => (
    <section key={id} className="pfa-block">
      <h4>{BLOCKS[id].title}</h4>
      {BLOCKS[id].render(p, full)}
    </section>
  );
  /* The chart comes before the smaller figures, which explain it. */
  const chartFirst =
    !d.primary && ['performance', 'attribution', 'stress', 'compare'].includes(lead[0]);
  const strategiesLead = p.components[0] === 'strategies';
  const strategies = p.strategies.length ? (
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
  ) : null;
  /* A caveat that changes how a figure reads stays in view. */
  const beside = (
    <>
      {changed ? (
        <p className="pfa-warn" role="status">
          {changed}
        </p>
      ) : null}
      {f.note ? <StateNote>{f.note}</StateNote> : null}
      {p.answers === false ? (
        <StateNote kind="unsupported">
          The figures this question needs were not available, so it is not answered.
        </StateNote>
      ) : null}
    </>
  );

  /* The workspace: each piece as wide as what it holds, packed in reading order. A piece that has
     nothing to show takes no place. */
  const cells = full
    ? packCells([
        ...lead.filter((id) => id !== 'screen').map((id) => [id, block(id), sizeOf(id, p)]),
        d.drawn.holdings && [
          'holdings',
          <AnswerComponent key="h" c={d.drawn.holdings} />,
          [6, 5, 90 + 30 * d.drawn.holdings.shown],
        ],
        d.drawn.risk && [
          'risk-pairs',
          <AnswerComponent key="r" c={d.drawn.risk} />,
          [6, 5, 120 + 76 * d.drawn.risk.shown],
        ],
        (d.findings.length || d.insight) && [
          'findings',
          <div key="f" className="pfa-words">
            <Findings items={d.findings} shown={8} />
            {d.insight ? <Insight>{d.insight}</Insight> : null}
          </div>,
          [6, 5, 60 + 84 * (d.findings.length + (d.insight ? 1 : 0))],
        ],
        lead.includes('screen') && ['screen', block('screen'), sizeOf('screen', p)],
      ])
    : [];

  return (
    <article className={`sda pfa${full ? ' is-full' : ''}`} aria-label="Portfolio answer">
      <AnswerHead category={d.category} nature={d.nature} title={d.title} conclusion={d.conclusion}>
        {full ? <p className="sda-note">{`${c.text} · ${c.holdings} holdings`}</p> : null}
        {/* What the figures cover is said before any of them. */}
        <CoverageNotice c={d.coverage} />
        {beside}
        {d.lead ? <p>{d.lead}</p> : null}
        {p.interpreting ? (
          <p className="pfa-sub" role="status">
            Interpreting these figures…
          </p>
        ) : null}
      </AnswerHead>

      {full ? (
        <>
          {d.main || d.primary || d.kpis ? (
            <div className="pfa-top">
              {d.main ? <MainFigure m={d.main} /> : null}
              {d.primary ? <AnswerComponent c={d.primary} /> : null}
              {d.kpis ? (
                <AnswerComponent c={d.kpis} explain={d.explain} without={d.main?.id} />
              ) : null}
            </div>
          ) : null}
          {strategiesLead ? strategies : null}
          <div className="pfa-grid">
            {cells.map((c) => (
              <div
                key={c.id}
                className="pfa-cell"
                style={{ '--span': c.span, '--rows': c.rowSpan }}
              >
                {c.node}
              </div>
            ))}
          </div>
          {strategiesLead ? null : strategies}
        </>
      ) : (
        <>
          {d.main ? <MainFigure m={d.main} /> : null}
          {chartFirst ? block(lead[0]) : null}
          <div className={d.primary && d.kpis ? 'sda-top' : 'sda-stack'}>
            {d.primary ? <AnswerComponent c={d.primary} /> : null}
            {d.kpis ? (
              <AnswerComponent c={d.kpis} explain={d.explain} without={d.main?.id} />
            ) : null}
          </div>

          {strategiesLead ? strategies : null}
          {!d.primary ? lead.slice(chartFirst ? 1 : 0).map(block) : null}
          {d.drawn.holdings ? <AnswerComponent c={d.drawn.holdings} /> : null}
          {d.drawn.risk ? <AnswerComponent c={d.drawn.risk} /> : null}
          {d.insight ? <Insight>{d.insight}</Insight> : null}
          {d.primary ? lead.map(block) : null}
          {strategiesLead ? null : strategies}

          <Findings items={d.findings} shown={3} />
        </>
      )}
      {p.wouldChange ? <p className="pfa-sub">What would change this: {p.wouldChange}</p> : null}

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
                      : (seed.candidates || []).map((x) => ({
                          ticker: x.ticker,
                          label: x.name,
                          sector: x.sector || 'Funds',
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
          <summary>
            {BLOCKS[id].title}
            <i className="bi bi-chevron-down" aria-hidden="true" />
          </summary>
          {BLOCKS[id].render(p, false)}
        </details>
      ))}

      {p.upgrade ? (
        <p className="pfa-note">
          {p.upgrade.text} <Link href={p.upgrade.href}>See plans</Link>
        </p>
      ) : null}

      <ResearchActions actions={d.actions} onAsk={onAsk} />

      <Disclosure open={full}>
        <dl className="sda-facts">
          <Fact k="Portfolio">{`${c.label}, ${c.holdings} holding${c.holdings === 1 ? '' : 's'}`}</Fact>
          <Fact k="Benchmark">{c.benchmarkLabel || c.benchmark}</Fact>
          {p.objectives?.text ? <Fact k="What you asked for">{p.objectives.text}</Fact> : null}
          <Fact k="Holdings valued at">
            {f.valuedAt ? `${day(f.valuedAt)} close` : 'last saved prices'}
          </Fact>
          {f.performance ? (
            <Fact k="Performance">{`${day(f.performance.from)} to ${day(f.performance.to)}`}</Fact>
          ) : null}
          {f.risk ? (
            <Fact k="Risk window">
              {`${day(f.risk.from)} to ${day(f.risk.to)}, ${f.risk.observations} sessions`}
            </Fact>
          ) : null}
        </dl>
        {f.explain ? <p>{f.explain}</p> : null}
        {f.history ? <p>{f.history}</p> : null}
        <div>
          <h5>Limitations</h5>
          <ul>
            {p.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
        {(p.metrics || []).length ? (
          <div>
            <h5>How the figures are calculated</h5>
            <ul>
              {p.metrics
                .filter((m) => m.basis)
                .map((m) => (
                  <li key={m.id}>
                    <b>{m.label}</b>: {m.basis}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
        <div>
          <h5>Sources</h5>
          <ul>
            {p.evidence.map((e) => (
              <li key={e.id}>
                {e.title} <span className="pfa-sub">({e.kind.toLowerCase()})</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="pfa-note">
          {p.synthesis?.by === 'model'
            ? 'Every figure is calculated. A model wrote the explanation, and each number in it was checked against the calculation.'
            : 'Every figure and sentence is calculated from the data above.'}
        </p>
      </Disclosure>

      {onOpenFull ? (
        <button type="button" data-native-button className="pfa-link" onClick={onOpenFull}>
          <i className="bi bi-arrows-fullscreen" aria-hidden="true" /> Open the full analysis
        </button>
      ) : null}
    </article>
  );
}

const Fact = ({ k, children }) => (
  <div>
    <dt>{k}</dt>
    <dd>{children}</dd>
  </div>
);

export default PortfolioAnswer;
