'use client';

/**
 * Consumer Spending Trends (Consumer Whispers, /datasets/alternative?dataset=spending).
 * U.S. Census Bureau retail and food services sales (MARTS), seasonally adjusted, nominal.
 * Every figure is computed from the stored Census observations; a comparison without the
 * months it needs shows N/A, and gaps are never filled.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import HubQueryLink from '@/components/datasets/HubQueryLink';
import { CHART } from '@/lib/chart-theme';
import { CATEGORIES, DOCS, TOTAL_CODE } from '@/lib/census-retail/categories';
import { indexSeries, shiftMonth, strongestYoy, summarize } from '@/lib/census-retail/metrics';
import './consumer-spending.css';

const NA = 'N/A';
const RANGES = [
  ['1Y', 12],
  ['3Y', 36],
  ['5Y', 60],
  ['All', null],
];

/* Factual notes on what each category measures and does not. */
const CONTEXT = {
  '44X72':
    'Sales of all retail stores, nonstore retailers and food service businesses in the United States. It covers goods and restaurant spending, not services such as housing, health care, travel or financial services, so it is a part of household consumption, not the whole of it.',
  441: 'New and used vehicle dealers and parts stores. Vehicle prices and financing conditions move this category strongly; it is the largest swing factor in the monthly total, which is why Census also publishes the total excluding autos.',
  442: 'Furniture and home furnishings stores. Demand here tends to follow housing turnover and big-ticket discretionary budgets.',
  443: 'Electronics and appliance stores. Online sales of the same goods by nonstore retailers are counted in nonstore retailers, not here.',
  444: 'Building material and garden equipment dealers, including home improvement centres. It reflects home improvement and repair spending, and some contractor purchases.',
  445: 'Grocery, specialty food and beer, wine and liquor stores. Food at home is a staple purchase, so sales tend to track food prices more than discretionary appetite.',
  446: 'Pharmacies, drug stores and other health and personal care stores. Prescription drug prices affect it; it does not measure health care services spending.',
  447: 'Gasoline station sales, including convenience items sold there. Fuel prices drive most of the movement, so higher sales can mean higher prices rather than more gallons.',
  448: 'Clothing, shoe and jewelry stores. Online apparel sales by nonstore retailers are counted under nonstore retailers.',
  452: 'Department stores, warehouse clubs, supercenters and other general merchandise stores. A store is classified by its main line of business, so a single chain can sit in one category while selling across several.',
  454: 'Nonstore retailers: electronic shopping and mail-order houses, fuel dealers and direct sellers. It is a broad view of demand through nonstore channels, not a direct measure of any one company’s revenue.',
  722: 'Restaurants, other eating places and drinking places. It is the only services-type category in the total, and a common read on discretionary spending outside the home.',
};

function fmtMoney(millions) {
  if (!Number.isFinite(millions)) return NA;
  if (Math.abs(millions) >= 1000) return `$${(millions / 1000).toFixed(1)}B`;
  return `$${Math.round(millions).toLocaleString('en-US')}M`;
}
const fmtExact = (millions) =>
  Number.isFinite(millions) ? `$${Math.round(millions).toLocaleString('en-US')} million` : NA;
function fmtPct(v, digits = 1) {
  if (!Number.isFinite(v)) return NA;
  const r = Number(v.toFixed(digits));
  if (r === 0) return `${(0).toFixed(digits)}%`;
  return `${r > 0 ? '+' : ''}${r.toFixed(digits)}%`;
}
const pctClass = (v) =>
  !Number.isFinite(v) ? 'csp-na' : v > 0 ? 'csp-pos' : v < 0 ? 'csp-neg' : '';
function fmtMonth(period, style = 'long') {
  if (!period) return NA;
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
function fmtDay(d) {
  if (!d) return null;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t)
    ? new Date(t).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;
}
function fmtStamp(iso) {
  const t = Date.parse(iso || '');
  return Number.isFinite(t)
    ? new Date(t).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
        timeZoneName: 'short',
      })
    : null;
}

const COLS = [
  { key: 'label', label: 'Category' },
  { key: 'latest', label: 'Latest sales' },
  { key: 'mom', label: 'MoM' },
  { key: 'yoy', label: 'YoY' },
  { key: 'momentum3', label: '3-mo momentum' },
  { key: 'period', label: 'Month' },
];

export default function ConsumerSpendingClient({ data, error = false }) {
  const series = useMemo(() => data?.series || {}, [data]);
  const meta = data?.meta || null;
  const rows = useMemo(() => summarize(series, CATEGORIES), [series]);
  const total = rows.find((r) => r.code === TOTAL_CODE);
  const latest = total?.period || null;
  const hasData = rows.some((r) => r.observations > 0);
  const strongest = latest ? strongestYoy(rows, TOTAL_CODE, latest) : null;
  const isAdvance = (p) => !!p && p === meta?.advancePeriod;

  const [selected, setSelected] = useState(TOTAL_CODE);
  const [range, setRange] = useState('3Y');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState({ key: 'yoy', desc: true });
  /* Narrow screens: a slimmer label column so the bars keep room (labels shortened). */
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 640px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);

  const sel = CATEGORIES.find((c) => c.code === selected) || CATEGORIES[0];
  const selRow = rows.find((r) => r.code === sel.code);

  const chart = useMemo(() => {
    const { byPeriod, periods } = indexSeries(series[sel.code]);
    if (!periods.length) return { points: [], missing: 0 };
    const last = periods[periods.length - 1];
    const months = RANGES.find(([k]) => k === range)?.[1];
    const first = months ? shiftMonth(last, -(months - 1)) : periods[0];
    const start = first < periods[0] ? periods[0] : first;
    const points = [];
    let missing = 0;
    for (let p = start; p <= last; p = shiftMonth(p, 1)) {
      const v = byPeriod.has(p) ? byPeriod.get(p) : null;
      if (v == null) missing += 1;
      points.push({ period: p, value: v });
    }
    return { points, missing };
  }, [series, sel.code, range]);

  const tableRows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter(
      (r) => !needle || `${r.label} ${r.code} ${r.sector}`.toLowerCase().includes(needle),
    );
    return list.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const c = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
      return sort.desc ? -c : c;
    });
  }, [rows, q, sort]);

  const yoyBars = useMemo(
    () =>
      rows
        .filter((r) => r.code !== TOTAL_CODE && r.period === latest && Number.isFinite(r.yoy))
        .sort((a, b) => b.yoy - a.yoy)
        .map((r) => ({ code: r.code, label: r.label, yoy: Number(r.yoy.toFixed(2)) })),
    [rows, latest],
  );
  const yoyMissing = rows.filter(
    (r) => r.code !== TOTAL_CODE && !(r.period === latest && Number.isFinite(r.yoy)),
  );

  const released = fmtDay(meta?.releaseDate);
  const fetched = fmtStamp(meta?.fetchedAt);

  return (
    <div className="csp-page">
      <header className="csp-header">
        <h1 className="sr-only">Consumer Spending Trends</h1>
        <p className="sr-only">
          Track U.S. retail spending across major categories, identify changes in consumer demand,
          and examine the economic signals behind consumer-facing industries.
        </p>
        <ul className="csp-facts" aria-label="About this data">
          <li>
            <span>Source</span>U.S. Census Bureau, Advance Monthly Retail Trade Survey
          </li>
          <li>
            <span>Latest month</span>
            {latest ? (
              <>
                {fmtMonth(latest)}
                {isAdvance(latest) ? ' (advance estimate)' : ''}
              </>
            ) : (
              NA
            )}
          </li>
          <li>
            <span>Frequency</span>Monthly
          </li>
          <li>
            <span>Adjustment</span>Seasonally adjusted, nominal dollars
          </li>
          <li>
            <span>Released</span>
            {released || NA}
          </li>
          <li>
            <span>Coverage</span>United States
          </li>
        </ul>
      </header>

      <HubQueryLink dimension="whispers" />

      {error ? (
        <p className="csp-empty" role="alert">
          The stored Census observations could not be read just now. Please try again shortly;
          nothing on this page is shown without source data.
        </p>
      ) : !hasData ? (
        <p className="csp-empty">
          Census retail sales have not been loaded yet. The daily sync reads the official MARTS
          file; figures appear here after its first successful run.
        </p>
      ) : (
        <>
          <dl className="csp-kpis">
            <div className="csp-kpi">
              <dt>Total retail and food services</dt>
              <dd className="csp-mono">{fmtMoney(total?.latest)}</dd>
              <span>{fmtMonth(latest, 'short')}, seasonally adjusted</span>
            </div>
            <div className="csp-kpi">
              <dt>Month over month</dt>
              <dd className={`csp-mono ${pctClass(total?.mom)}`}>{fmtPct(total?.mom)}</dd>
              <span>
                {fmtMonth(latest, 'short')} vs {fmtMonth(latest && shiftMonth(latest, -1), 'short')}
              </span>
            </div>
            <div className="csp-kpi">
              <dt>Year over year</dt>
              <dd className={`csp-mono ${pctClass(total?.yoy)}`}>{fmtPct(total?.yoy)}</dd>
              <span>
                {fmtMonth(latest, 'short')} vs{' '}
                {fmtMonth(latest && shiftMonth(latest, -12), 'short')}
              </span>
            </div>
            <div className="csp-kpi">
              <dt>Strongest category, YoY</dt>
              <dd className={`csp-mono ${pctClass(strongest?.yoy)}`}>
                {strongest ? fmtPct(strongest.yoy) : NA}
              </dd>
              <span>{strongest ? `${strongest.label}, ${fmtMonth(latest, 'short')}` : NA}</span>
            </div>
          </dl>
          <p className="csp-scope">
            Nominal sales in current dollars; growth is not adjusted for inflation.
            {isAdvance(latest)
              ? ` ${fmtMonth(latest)} is an advance estimate and will be revised.`
              : ''}
          </p>

          <section className="csp-card csp-section" aria-labelledby="csp-chart-h">
            <div className="csp-head">
              <div>
                <h2 id="csp-chart-h" className="csp-title">
                  {sel.label}
                </h2>
                <p className="csp-sub">
                  Monthly sales, USD, seasonally adjusted, nominal. Census code {sel.code}.
                </p>
              </div>
              <div className="csp-controls">
                <label className="sr-only" htmlFor="csp-cat">
                  Category
                </label>
                <select
                  id="csp-cat"
                  className="csp-select"
                  value={sel.code}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <div className="csp-toggle" role="group" aria-label="Date range">
                  {RANGES.map(([k]) => (
                    <button
                      key={k}
                      type="button"
                      data-native-button
                      aria-pressed={range === k}
                      className={range === k ? 'is-active' : undefined}
                      onClick={() => setRange(k)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {chart.points.length ? (
              <div className="csp-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart.points} margin={{ top: 6, right: 8, bottom: 0, left: 4 }}>
                    <CartesianGrid
                      strokeDasharray={CHART.gridDash}
                      stroke={CHART.gridStroke}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="period"
                      tick={CHART.tick}
                      tickMargin={CHART.xTickMargin}
                      axisLine={CHART.xAxisLine}
                      tickLine={false}
                      minTickGap={40}
                      tickFormatter={(p) => fmtMonth(p, 'short')}
                    />
                    <YAxis
                      tick={CHART.tick}
                      tickMargin={CHART.yTickMargin}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      domain={['auto', 'auto']}
                      tickFormatter={fmtMoney}
                    />
                    <Tooltip
                      labelFormatter={(p) => `${fmtMonth(p)}${isAdvance(p) ? ' (advance)' : ''}`}
                      formatter={(v) => [v == null ? 'No observation' : fmtExact(v), 'Sales']}
                      contentStyle={{
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-md)',
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="linear"
                      dataKey="value"
                      stroke="var(--emerald)"
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="csp-empty">No observations for this category.</p>
            )}
            <p className="csp-note">
              {chart.points.length
                ? `${fmtMonth(chart.points[0].period, 'short')} to ${fmtMonth(chart.points[chart.points.length - 1].period, 'short')}. `
                : ''}
              {chart.missing
                ? `${chart.missing} month${chart.missing === 1 ? '' : 's'} without an observation are left as gaps. `
                : 'No missing months in this range. '}
              Source: U.S. Census Bureau, MARTS.
            </p>
          </section>

          <div className="csp-grid csp-section">
            <section className="csp-card" aria-labelledby="csp-table-h">
              <div className="csp-head">
                <h2 id="csp-table-h" className="csp-title">
                  Spending by category
                </h2>
                <input
                  className="csp-input ds-search-input"
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search categories"
                  aria-label="Search categories"
                />
              </div>
              <div className="csp-table-wrap">
                <table className="csp-table">
                  <thead>
                    <tr>
                      {COLS.map((c) => (
                        <th
                          key={c.key}
                          scope="col"
                          aria-sort={
                            sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="csp-sort"
                            data-native-button
                            onClick={() =>
                              setSort((s) => ({
                                key: c.key,
                                desc: s.key === c.key ? !s.desc : c.key !== 'label',
                              }))
                            }
                          >
                            {c.label}
                            {sort.key === c.key ? (sort.desc ? ' ▾' : ' ▴') : ''}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((r) => (
                      <tr key={r.code} className={r.code === sel.code ? 'is-selected' : undefined}>
                        <td>
                          <button
                            type="button"
                            className="csp-cat"
                            data-native-button
                            onClick={() => setSelected(r.code)}
                            aria-label={`Chart ${r.label}`}
                          >
                            {r.label}
                          </button>
                          <span className="csp-code">Census code {r.code}</span>
                        </td>
                        <td className="csp-mono csp-num">{fmtMoney(r.latest)}</td>
                        <td className={`csp-mono csp-num ${pctClass(r.mom)}`}>{fmtPct(r.mom)}</td>
                        <td className={`csp-mono csp-num ${pctClass(r.yoy)}`}>{fmtPct(r.yoy)}</td>
                        <td className={`csp-mono csp-num ${pctClass(r.momentum3)}`}>
                          {fmtPct(r.momentum3)}
                        </td>
                        <td className="csp-nowrap">
                          {fmtMonth(r.period, 'short')}
                          {isAdvance(r.period) ? <span className="csp-adv"> adv.</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!tableRows.length ? <p className="csp-empty">No category matches.</p> : null}
              </div>
              <p className="csp-note">
                MoM: against the prior month. YoY: against the same month a year earlier. 3-mo
                momentum: average of the latest three months against the three before. All on
                seasonally adjusted nominal sales; N/A where a needed month is missing.
              </p>
            </section>

            <section className="csp-card" aria-labelledby="csp-ctx-h">
              <h2 id="csp-ctx-h" className="csp-title">
                {sel.label}
              </h2>
              <p className="csp-sector">Market context: {sel.sector}</p>
              <p className="csp-body">{CONTEXT[sel.code]}</p>
              {selRow?.period ? (
                <dl className="csp-mini">
                  <div>
                    <dt>{fmtMonth(selRow.period, 'short')}</dt>
                    <dd className="csp-mono">{fmtExact(selRow.latest)}</dd>
                  </div>
                  <div>
                    <dt>YoY</dt>
                    <dd className={`csp-mono ${pctClass(selRow.yoy)}`}>{fmtPct(selRow.yoy)}</dd>
                  </div>
                  <div>
                    <dt>3-mo momentum</dt>
                    <dd className={`csp-mono ${pctClass(selRow.momentum3)}`}>
                      {fmtPct(selRow.momentum3)}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <p className="csp-note">
                The market context is a reference to the part of the stock market the category is
                usually read against. A Census category is a statistical grouping of stores by their
                main line of business; it is not a market sector and does not measure any
                company&apos;s revenue.
              </p>
            </section>
          </div>

          <section className="csp-card csp-section" aria-labelledby="csp-yoy-h">
            <div className="csp-head">
              <h2 id="csp-yoy-h" className="csp-title">
                Year-over-year growth by category
              </h2>
              <span className="csp-sub">
                {fmtMonth(latest)} vs {fmtMonth(latest && shiftMonth(latest, -12))}, seasonally
                adjusted
              </span>
            </div>
            {yoyBars.length ? (
              <div className="csp-bars" style={{ height: Math.max(220, yoyBars.length * 30 + 30) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={yoyBars}
                    layout="vertical"
                    margin={{ top: 4, right: narrow ? 12 : 40, bottom: 0, left: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray={CHART.gridDash}
                      stroke={CHART.gridStroke}
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      tick={CHART.tick}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                      domain={[
                        (min) => Math.min(0, Math.floor(min)),
                        (max) => Math.max(0, Math.ceil(max)),
                      ]}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      tick={CHART.tick}
                      axisLine={false}
                      tickLine={false}
                      width={narrow ? 112 : 190}
                      interval={0}
                      tickFormatter={(l) =>
                        narrow && l.length > 17 ? `${l.slice(0, 16)}\u2026` : l
                      }
                    />
                    <ReferenceLine x={0} stroke="var(--text-muted)" />
                    <Tooltip
                      labelFormatter={(l) => l}
                      formatter={(v) => [fmtPct(v), 'YoY']}
                      cursor={{ fill: 'var(--border-secondary)' }}
                      contentStyle={{
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-md)',
                        fontSize: 12,
                      }}
                    />
                    <Bar
                      dataKey="yoy"
                      isAnimationActive={false}
                      onClick={(d) => d?.code && setSelected(d.code)}
                      cursor="pointer"
                    >
                      {yoyBars.map((b) => (
                        <Cell
                          key={b.code}
                          fill={b.yoy >= 0 ? 'var(--emerald)' : 'var(--negative)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="csp-empty">No category has both months needed.</p>
            )}
            <p className="csp-note">
              Total retail and food services is the reference ({fmtPct(total?.yoy)}) and is not
              drawn.
              {yoyMissing.length
                ? ` Not shown, no comparable observation: ${yoyMissing.map((r) => r.label).join(', ')}.`
                : ''}
            </p>
          </section>
        </>
      )}

      <section className="csp-section csp-method" aria-labelledby="csp-method-h">
        <h2 id="csp-method-h" className="csp-title">
          Coverage and methodology
        </h2>
        <div className="csp-method-grid">
          <p>
            <strong>What it measures.</strong> The Census Bureau&apos;s monthly retail surveys
            estimate sales of U.S. retail and food service businesses, grouped by the
            business&apos;s main line of trade (NAICS 44, 45 and 722). These are survey estimates of
            business sales, not card or transaction data.
          </p>
          <p>
            <strong>What it excludes.</strong> Most consumer services (housing, health care,
            education, travel, insurance, financial services) are outside retail trade, so retail
            sales are a part of household spending, not total consumption.
          </p>
          <p>
            <strong>Nominal, not real.</strong> Figures are current dollars. Higher sales can
            reflect higher prices as well as higher volumes; inflation-adjusted spending needs a
            price index, which this page does not apply.
          </p>
          <p>
            <strong>Seasonal adjustment.</strong> The page uses Census&apos;s seasonally adjusted
            series, which remove regular calendar patterns (holidays, trading days), so months can
            be compared. Unadjusted series are stored too but not charted here.
          </p>
          <p>
            <strong>Advance and revised.</strong> The most recent month in the MARTS file is an
            advance estimate from a subsample of firms; it is superseded in later months by revised
            estimates from the full Monthly Retail Trade Survey. Each refresh keeps the latest
            published value for every month; earlier vintages are not kept.
          </p>
          <p>
            <strong>History and cadence.</strong> {CATEGORIES.length} categories, monthly from
            January 1992. Census releases MARTS about mid-month for the month before; this page
            re-reads the official file daily.
            {released ? ` Current release: ${released}.` : ''}
            {fetched ? ` Last successful read ${fetched}.` : ''}
          </p>
        </div>
        <p className="csp-links">
          Census documentation:{' '}
          <a href={DOCS.program} target="_blank" rel="noopener noreferrer">
            Retail trade program
          </a>
          {' · '}
          <a href={DOCS.marts} target="_blank" rel="noopener noreferrer">
            About the surveys
          </a>
          {' · '}
          <a href={DOCS.datasets} target="_blank" rel="noopener noreferrer">
            Machine-readable datasets
          </a>
        </p>
      </section>

      <footer className="csp-foot">
        Source: U.S. Census Bureau, Advance Monthly Retail Trade Survey (MARTS), official
        machine-readable file. Public domain.
      </footer>
    </div>
  );
}
