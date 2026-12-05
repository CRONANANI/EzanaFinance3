'use client';

/**
 * Consumer Spending sections (Dec 5 2026 redesign): Demand signals, Growth by retail
 * category, Category momentum matrix, Spending by category, Selected category, What
 * changed this month, and Coverage and methodology. Flat sections on the canvas: a
 * title, hairlines and whitespace, no card surfaces. Every figure comes from the
 * analysis model or the stored series; missing values read N/A.
 */
import { useMemo, useState } from 'react';
import { NumericValue } from '@/components/ds';
import { DOCS, TOTAL_CODE } from '@/lib/census-retail/categories';
import { matrix as buildMatrix } from '@/lib/census-retail/analysis';
import { shiftMonth } from '@/lib/census-retail/metrics';
import { RANGES, SalesChart, Sparkline, historyMonths, rangeRows } from './charts';
import { NA, money, moneyExact, month, pct, pts, tone } from './format';

/* A figure through the library primitive (mono, tabular), N/A when missing. */
export function Pct({ value, className }) {
  if (!Number.isFinite(value)) return <span className={`csp-na ${className || ''}`}>{NA}</span>;
  return (
    <NumericValue value={value} colorize="auto" className={className}>
      {pct(value)}
    </NumericValue>
  );
}
export function Money({ value, exact = false, className }) {
  if (!Number.isFinite(value)) return <span className={`csp-na ${className || ''}`}>{NA}</span>;
  return (
    <NumericValue value={value} className={className}>
      {exact ? moneyExact(value) : money(value)}
    </NumericValue>
  );
}

export function Head({ id, title, sub, children }) {
  return (
    <div className="csp-head">
      <div className="csp-head-text">
        <h2 id={id} className="csp-title">
          {title}
        </h2>
        {sub ? <p className="csp-sub">{sub}</p> : null}
      </div>
      {children ? <div className="csp-head-ctrl">{children}</div> : null}
    </div>
  );
}

export function TextToggle({ label, options, value, onChange, disabled = [] }) {
  return (
    <div className="csp-toggle" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          data-native-button
          aria-pressed={value === key}
          disabled={disabled.includes(key)}
          className={value === key ? 'is-active' : undefined}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function Empty({ children }) {
  return <p className="csp-empty">{children}</p>;
}

/* ---------------- Demand signals ---------------- */

export function DemandSignals({ signals, period }) {
  const { rows, total, price, statements } = signals;
  return (
    <section className="csp-sec" aria-labelledby="csp-sig-h">
      <Head
        id="csp-sig-h"
        title="Demand signals"
        sub={`Latest month, ${month(period, 'long')}, seasonally adjusted`}
      />
      <table className="csp-sig">
        <caption className="sr-only">Demand signals, month over month and year over year</caption>
        <thead>
          <tr>
            <th scope="col">Signal</th>
            <th scope="col" className="csp-num">
              MoM
            </th>
            <th scope="col" className="csp-num">
              YoY
            </th>
          </tr>
        </thead>
        <tbody>
          {[
            ...rows,
            { ...total, id: 'total', label: 'Total retail and food services', official: true },
          ].map((r) => (
            <tr key={r.id} className={r.id === 'total' ? 'is-ref' : undefined}>
              <th scope="row">
                <span className="csp-sig-label">{r.label}</span>
                {r.official === false ? (
                  <span className="csp-derived" title={r.note}>
                    Derived
                    <i className="bi bi-info-circle" aria-hidden="true" />
                    <span className="sr-only">: {r.note}</span>
                  </span>
                ) : null}
              </th>
              <td className="csp-num">
                <Pct value={r.mom} />
              </td>
              <td className="csp-num">
                <Pct value={r.yoy} />
              </td>
            </tr>
          ))}
          <tr className="is-price">
            <th scope="row">
              <span className="csp-sig-label">Consumer prices, all items</span>
              <span
                className="csp-derived"
                title="U.S. consumer price index, not seasonally adjusted, compared year over year only. Context, not a deflator."
              >
                Context
                <i className="bi bi-info-circle" aria-hidden="true" />
              </span>
            </th>
            <td className="csp-num csp-na">YoY only</td>
            <td className="csp-num" title={price.reason || undefined}>
              <Pct value={price.yoy} />
            </td>
          </tr>
        </tbody>
      </table>
      {statements.length ? (
        <div className="csp-statements" aria-live="polite">
          {statements.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </div>
      ) : null}
      <p className="csp-note">
        Nominal growth. Retail sales growth is not the same as growth in real consumption.
        {price.reason
          ? ` Prices: ${price.reason.charAt(0).toLowerCase()}${price.reason.slice(1)}`
          : ''}
      </p>
    </section>
  );
}

/* ---------------- Growth by retail category ---------------- */

export function GrowthRanking({ ranking, totalYoy, period, selected, onSelect }) {
  const [order, setOrder] = useState('high');
  const rows = useMemo(
    () => (order === 'high' ? ranking.rows : [...ranking.rows].reverse()),
    [ranking.rows, order],
  );
  const vals = [...ranking.rows.map((r) => r.yoy), Number.isFinite(totalYoy) ? totalYoy : 0, 0];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const x = (v) => ((v - lo) / span) * 100;
  return (
    <section className="csp-sec" aria-labelledby="csp-rank-h">
      <Head
        id="csp-rank-h"
        title="Growth by retail category"
        sub={`Year over year, ${month(period)} vs ${month(period && shiftMonth(period, -12))}`}
      >
        <TextToggle
          label="Sort categories"
          options={[
            ['high', 'Highest'],
            ['low', 'Lowest'],
          ]}
          value={order}
          onChange={setOrder}
        />
      </Head>
      {!rows.length ? (
        <Empty>No category has a comparable month a year earlier.</Empty>
      ) : (
        <div className="csp-rank" role="list">
          <div className="csp-rank-axis" aria-hidden="true">
            <span className="csp-rank-zero" style={{ left: `${x(0)}%` }} />
            {Number.isFinite(totalYoy) ? (
              <span className="csp-rank-total" style={{ left: `${x(totalYoy)}%` }}>
                <span>Total {pct(totalYoy)}</span>
              </span>
            ) : null}
          </div>
          {rows.map((r) => {
            const a = x(Math.min(0, r.yoy));
            const b = x(Math.max(0, r.yoy));
            const vsTotal = Number.isFinite(totalYoy) ? r.yoy - totalYoy : null;
            return (
              <div key={r.code} className="csp-rank-row" role="listitem">
                <button
                  type="button"
                  data-native-button
                  className={`csp-rank-label${selected === r.code ? ' is-active' : ''}`}
                  onClick={() => onSelect(r.code)}
                  aria-pressed={selected === r.code}
                  title={`${r.label}: ${pct(r.yoy)} YoY${vsTotal != null ? `, ${pts(vsTotal)} vs total` : ''}`}
                >
                  {r.label}
                </button>
                <span className="csp-rank-track">
                  <span className="csp-rank-zero" style={{ left: `${x(0)}%` }} aria-hidden="true" />
                  <span
                    className={`csp-rank-bar ${r.yoy >= 0 ? 'is-pos' : 'is-neg'}`}
                    style={{ left: `${a}%`, width: `${Math.max(0.6, b - a)}%` }}
                    aria-hidden="true"
                  />
                </span>
                <Pct value={r.yoy} className="csp-rank-val" />
              </div>
            );
          })}
        </div>
      )}
      <p className="csp-note">
        The dashed marker is total retail and food services. Positive in emerald, negative in red,
        both signed.
        {ranking.missing.length ? ` No comparable month: ${ranking.missing.join(', ')}.` : ''}
      </p>
    </section>
  );
}

/* ---------------- Category momentum matrix ---------------- */

export function MomentumMatrix({ series, period, selected, onSelect }) {
  const [mode, setMode] = useState('mom');
  const [sort, setSort] = useState('latest');
  const [hover, setHover] = useState(null);
  const mx = useMemo(() => buildMatrix(series, period, mode), [series, period, mode]);
  const rows = useMemo(() => {
    const key = sort === 'latest' ? 'latest' : 'momentum';
    return [...mx.rows].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (!Number.isFinite(av) && !Number.isFinite(bv)) return a.label.localeCompare(b.label);
      if (!Number.isFinite(av)) return 1;
      if (!Number.isFinite(bv)) return -1;
      return bv - av;
    });
  }, [mx.rows, sort]);
  const unit = mode === 'mom' ? 'MoM' : 'YoY';
  const fill = (c) =>
    c.cls === 'up' || c.cls === 'down'
      ? {
          background: `color-mix(in srgb, var(${c.cls === 'up' ? '--emerald' : '--negative'}) ${Math.round(18 + c.level * 62)}%, transparent)`,
        }
      : undefined;
  return (
    <section className="csp-sec" aria-labelledby="csp-mx-h">
      <Head
        id="csp-mx-h"
        title="Category momentum matrix"
        sub={`${mode === 'mom' ? 'Month-over-month' : 'Year-over-year'} change, ${month(mx.months[0])} to ${month(mx.months[11])}`}
      >
        <TextToggle
          label="Measure"
          options={[
            ['mom', 'MoM'],
            ['yoy', 'YoY'],
          ]}
          value={mode}
          onChange={setMode}
        />
        <TextToggle
          label="Sort rows"
          options={[
            ['latest', 'Latest'],
            ['momentum', '3M momentum'],
          ]}
          value={sort}
          onChange={setSort}
        />
      </Head>
      <div className="csp-mx-wrap">
        <table className="csp-mx" onMouseLeave={() => setHover(null)}>
          <caption className="sr-only">
            {unit} percent change by category and month. Values are in each cell&apos;s label.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="csp-mx-cat">
                Category
              </th>
              {mx.months.map((p) => (
                <th key={p} scope="col">
                  {month(p, 'm')}
                </th>
              ))}
              <th scope="col" className="csp-num">
                12M YoY
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}>
                <th scope="row" className="csp-mx-cat">
                  <button
                    type="button"
                    data-native-button
                    className={`csp-mx-label${selected === r.code ? ' is-active' : ''}`}
                    onClick={() => onSelect(r.code)}
                    aria-pressed={selected === r.code}
                    title={r.label}
                  >
                    {r.label}
                  </button>
                </th>
                {r.cells.map((c) => {
                  const text = `${r.label}, ${month(c.period, 'long')}: ${c.value == null ? 'no comparable observation' : `${pct(c.value)} ${unit}`}`;
                  return (
                    <td
                      key={c.period}
                      className={`csp-mx-cell is-${c.cls}`}
                      style={fill(c)}
                      title={text}
                      aria-label={text}
                      onMouseEnter={() => setHover(text)}
                    />
                  );
                })}
                <td className="csp-num">
                  <Pct value={r.yoy} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="csp-mx-foot">
        <span className="csp-mx-legend" aria-hidden="true">
          <span className="csp-mx-key is-down" /> Decline
          <span className="csp-mx-key is-flat" /> Flat (within {mode === 'mom' ? '0.1' : '0.25'}{' '}
          pts)
          <span className="csp-mx-key is-up" /> Growth
          <span className="csp-mx-key is-missing" /> Unavailable
        </span>
        <span className="csp-mx-hover" aria-live="polite">
          {hover || `Hover a cell for its value. Source: U.S. Census Bureau.`}
        </span>
      </div>
    </section>
  );
}

/* ---------------- Spending by category ---------------- */

const COLS = [
  { key: 'label', label: 'Category' },
  { key: 'latest', label: 'Sales', num: true },
  { key: 'mom', label: 'MoM', num: true },
  { key: 'yoy', label: 'YoY', num: true },
  { key: 'momentum3', label: '3M momentum', num: true },
  { key: 'share', label: '12M share', num: true },
  { key: 'trend', label: '12M trend', sortable: false },
];

export function CategoryTable({ rows, period, selected, onSelect }) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState({ key: 'latest', desc: true });
  const body = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => r.code !== TOTAL_CODE)
      .filter((r) => !needle || `${r.label} ${r.code} ${r.sector}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        const av = a[sort.key];
        const bv = b[sort.key];
        if (av == null && bv == null) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        const c = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
        return sort.desc ? -c : c;
      });
  }, [rows, q, sort]);
  const total = rows.find((r) => r.code === TOTAL_CODE);
  const renderRow = (r, isTotal = false) => (
    <tr
      key={r.code}
      className={`${selected === r.code ? 'is-selected' : ''}${isTotal ? ' is-total' : ''}`}
    >
      <th scope="row">
        <button
          type="button"
          data-native-button
          className="csp-cat"
          onClick={() => onSelect(r.code)}
          aria-pressed={selected === r.code}
        >
          {r.label}
        </button>
      </th>
      <td className="csp-num">
        <Money value={r.latest} />
      </td>
      <td className="csp-num">
        <Pct value={r.mom} />
      </td>
      <td className="csp-num">
        <Pct value={r.yoy} />
      </td>
      <td className="csp-num">
        <Pct value={r.momentum3} />
      </td>
      <td className="csp-num">
        {Number.isFinite(r.share) ? (
          <NumericValue value={r.share}>{`${r.share.toFixed(1)}%`}</NumericValue>
        ) : (
          <span className="csp-na">{NA}</span>
        )}
      </td>
      <td className="csp-trend">
        <Sparkline points={r.trend} />
      </td>
    </tr>
  );
  return (
    <section className="csp-sec" aria-labelledby="csp-tbl-h">
      <Head
        id="csp-tbl-h"
        title="Spending by category"
        sub={`Sales and growth, ${month(period)}, seasonally adjusted`}
      >
        <label className="csp-search">
          <i className="bi bi-search" aria-hidden="true" />
          <span className="sr-only">Search categories</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search categories"
          />
        </label>
      </Head>
      <div className="csp-table-wrap">
        <table className="csp-table">
          <thead>
            <tr>
              {COLS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={c.num ? 'csp-num' : c.key === 'trend' ? 'csp-trend' : undefined}
                  aria-sort={
                    c.sortable === false
                      ? undefined
                      : sort.key === c.key
                        ? sort.desc
                          ? 'descending'
                          : 'ascending'
                        : 'none'
                  }
                >
                  {c.sortable === false ? (
                    c.label
                  ) : (
                    <button
                      type="button"
                      data-native-button
                      className="csp-sort"
                      onClick={() =>
                        setSort((s) => ({
                          key: c.key,
                          desc: s.key === c.key ? !s.desc : c.num === true,
                        }))
                      }
                    >
                      {c.label}
                      <i
                        className={`bi ${sort.key === c.key ? (sort.desc ? 'bi-chevron-down' : 'bi-chevron-up') : 'bi-chevron-expand'}`}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{body.map((r) => renderRow(r))}</tbody>
          {total ? <tfoot>{renderRow(total, true)}</tfoot> : null}
        </table>
        {!body.length ? <Empty>No category matches.</Empty> : null}
      </div>
      <p className="csp-note">
        12M share: the category&apos;s last 12 months of sales over total retail and food services
        in the same months (each category is a part of the total). 3M momentum: the latest three
        months&apos; average against the three before. Select a row to open it in the panel.
      </p>
    </section>
  );
}

/* ---------------- Selected category ---------------- */

const ACCEL_TEXT = {
  improving: 'Improving',
  weakening: 'Weakening',
  unchanged: 'Unchanged',
};

export function SelectedPanel({ detail, points, advancePeriod, sector, context }) {
  const avail = historyMonths(points);
  const [range, setRange] = useState('1Y');
  const rows = useMemo(() => rangeRows(points, range), [points, range]);
  const disabled = RANGES.filter(([, n]) => n && n > avail).map(([k]) => k);
  return (
    <section className="csp-sec csp-panel" aria-labelledby="csp-sel-h" aria-live="polite">
      <Head
        id="csp-sel-h"
        title={
          <>
            Selected category: <span className="csp-accent">{detail.label}</span>
          </>
        }
        sub="Monthly sales, seasonally adjusted, nominal"
      >
        <TextToggle
          label="Panel range"
          options={RANGES.filter(([k]) => k !== '5Y').map(([k]) => [k, k])}
          value={range}
          onChange={setRange}
          disabled={disabled}
        />
      </Head>
      <dl className="csp-stats">
        <div>
          <dt>Latest, {month(detail.period)}</dt>
          <dd>
            <Money value={detail.latest} />
          </dd>
        </div>
        <div>
          <dt>MoM</dt>
          <dd>
            <Pct value={detail.mom} />
          </dd>
        </div>
        <div>
          <dt>YoY</dt>
          <dd>
            <Pct value={detail.yoy} />
          </dd>
        </div>
        <div>
          <dt>3M momentum</dt>
          <dd>
            <Pct value={detail.momentum3} />
          </dd>
        </div>
        {detail.code !== TOTAL_CODE ? (
          <div>
            <dt>YoY vs total</dt>
            <dd className={`ds-num csp-${tone(detail.relative)}`}>{pts(detail.relative)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Momentum</dt>
          <dd
            title={
              detail.accel
                ? `Average monthly growth ${pct(detail.accel.recent, 2)} over the last three months vs ${pct(detail.accel.prior, 2)} over the three before (threshold 0.10 pts)`
                : undefined
            }
          >
            {detail.accel ? ACCEL_TEXT[detail.accel.state] : NA}
          </dd>
        </div>
      </dl>
      {rows.length ? (
        <SalesChart rows={rows} height={160} advancePeriod={advancePeriod} />
      ) : (
        <Empty>No observations for this category.</Empty>
      )}
      {detail.statement ? <p className="csp-body">{detail.statement}</p> : null}
      <h3 className="csp-h3">Recent observations</h3>
      <table className="csp-recent">
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col" className="csp-num">
              Sales
            </th>
            <th scope="col" className="csp-num">
              MoM
            </th>
          </tr>
        </thead>
        <tbody>
          {detail.recent.slice(0, 4).map((r) => (
            <tr key={r.period}>
              <td className="ds-num">
                {month(r.period)}
                {r.period === advancePeriod ? <span className="csp-adv"> advance</span> : null}
              </td>
              <td className="csp-num">
                <Money value={r.value} exact />
              </td>
              <td className="csp-num">
                <Pct value={r.mom} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="csp-h3">Context</h3>
      <p className="csp-body">{context}</p>
      <p className="csp-note">
        Market context: {sector}. A Census category groups stores by their main line of business; it
        is not a market sector and does not measure any company&apos;s revenue. Not a forecast of
        prices.
      </p>
    </section>
  );
}

/* ---------------- What changed this month ---------------- */

export function Findings({ items, period, onSelect, labelFor }) {
  return (
    <section className="csp-sec" aria-labelledby="csp-fx-h">
      <Head
        id="csp-fx-h"
        title="What changed this month"
        sub={`${month(period, 'long')}, computed from the published figures`}
      />
      {!items.length ? (
        <Empty>Not enough comparable months to compute this month&apos;s findings.</Empty>
      ) : (
        <ol className="csp-findings">
          {items.map((f, i) => (
            <li key={f.id}>
              <span className="csp-fx-n ds-num">{i + 1}</span>
              <div>
                <h3 className="csp-fx-title">{f.title}</h3>
                <p className="csp-fx-text">{f.text}</p>
                <p className="csp-fx-cav">{f.caveat}</p>
                <button
                  type="button"
                  data-native-button
                  className="csp-link"
                  onClick={() => onSelect(f.ref)}
                >
                  {labelFor(f.ref)}
                  <i className="bi bi-arrow-right" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ---------------- Coverage and methodology ---------------- */

export function Methodology({ released, fetched, firstPeriod, period, advancePeriod }) {
  const items = [
    [
      'Source',
      'U.S. Census Bureau, Advance Monthly Retail Trade Survey, the official machine-readable file.',
    ],
    [
      'Coverage',
      'Retail trade and food services (NAICS 44, 45, 722). Most consumer services are outside it, so it is a part of household spending, not total consumption.',
    ],
    ['Units', 'Millions of current U.S. dollars, monthly, United States.'],
    [
      'Seasonal adjustment',
      'Seasonally adjusted series throughout. Unadjusted series are stored, not shown.',
    ],
    [
      'Nominal',
      'Not adjusted for inflation. Higher sales can mean higher prices, not more volume. Consumer prices appear as context only.',
    ],
    [
      'Advance and revised',
      `${month(advancePeriod, 'long')} is an advance estimate from a subsample of firms; later releases revise it and earlier months.`,
    ],
    [
      'Revisions',
      'Each refresh keeps the latest published value for every month; earlier vintages are not kept.',
    ],
    [
      'Release and lag',
      `Census publishes about mid-month for the month before.${released ? ` Current release: ${released}.` : ''}${fetched ? ` Last successful read: ${fetched}.` : ''}`,
    ],
    [
      'History',
      `${month(firstPeriod)} to ${month(period)}. Derived groupings are sums of distinct subsectors, shown only where every member reported.`,
    ],
  ];
  return (
    <section className="csp-sec csp-sec--meth" aria-labelledby="csp-meth-h">
      <Head id="csp-meth-h" title="Coverage and methodology" />
      <dl className="csp-meth">
        {items.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="csp-links">
        <a href={DOCS.program} target="_blank" rel="noopener noreferrer">
          Retail trade program
        </a>
        <a href={DOCS.marts} target="_blank" rel="noopener noreferrer">
          About the surveys
        </a>
        <a href={DOCS.datasets} target="_blank" rel="noopener noreferrer">
          Machine-readable datasets
        </a>
      </p>
    </section>
  );
}
