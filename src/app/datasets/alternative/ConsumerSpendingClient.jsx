'use client';

/**
 * Consumer Spending Trends, research terminal layout (Dec 5 2026 redesign).
 * /datasets/alternative?dataset=spending. U.S. Census retail and food services sales
 * (MARTS), seasonally adjusted, nominal, read from Supabase by the server (the browser
 * never calls Census). The analysis model is computed once on the server
 * (src/lib/census-retail/analysis.js); this component keeps one selected category in
 * sync across the ranking, matrix, table, findings and the selected-category panel.
 * Flat canvas (ez-canvas, home-canvas.css imported last), hairlines and whitespace only.
 */
import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { EzanaQLButton } from '@/components/datasets/ezanaql-popup/EzanaQLPopup';
import ShareButton from '@/components/native/ShareButton';
import { CATEGORIES, TOTAL_CODE } from '@/lib/census-retail/categories';
import { categoryDetail } from '@/lib/census-retail/analysis';
import { shiftMonth } from '@/lib/census-retail/metrics';
import { RANGES, SalesChart, historyMonths, rangeRows } from './spending/charts';
import {
  CategoryTable,
  DemandSignals,
  Findings,
  GrowthRanking,
  Head,
  Methodology,
  Money,
  MomentumMatrix,
  Pct,
  SelectedPanel,
  TextToggle,
} from './spending/sections';
import { CONTEXT } from './spending/context';
import { NA, dataStatus, day, month, stamp } from './spending/format';
import '@/components/ds/ds.css';
import './consumer-spending.css';
import '@/styles/home-canvas.css';

const DATASETS = [
  {
    value: 'spending',
    label: 'Consumer spending trends',
    href: '/datasets/alternative?dataset=spending',
  },
  { value: 'attention', label: 'Search interest and attention', href: '/datasets/alternative' },
];
const labelFor = (code) => CATEGORIES.find((c) => c.code === code)?.label || code;

function exportCsv(rows, period) {
  const head = [
    'category',
    'census_code',
    'month',
    'sales_usd_millions',
    'mom_pct',
    'yoy_pct',
    'momentum_3m_pct',
    'share_12m_pct',
  ];
  const f = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : '');
  const lines = [head.join(',')].concat(
    rows.map((r) =>
      [
        `"${r.label}"`,
        r.code,
        r.period || '',
        f(r.latest, 0),
        f(r.mom),
        f(r.yoy),
        f(r.momentum3),
        f(r.share),
      ].join(','),
    ),
  );
  const note =
    '# U.S. Census Bureau, Advance Monthly Retail Trade Survey; seasonally adjusted, nominal';
  const blob = new Blob([`${note}\n${lines.join('\n')}\n`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `consumer-spending-${period}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function Controls({ model, meta, ingest, onExport }) {
  const router = useRouter();
  const status = dataStatus(meta, ingest);
  const fetched = stamp(meta?.fetchedAt);
  return (
    <div className="csp-controls" role="toolbar" aria-label="Dataset controls">
      <div className="csp-ctrl-group">
        <span className="csp-cap">Dataset</span>
        <EzDropdown
          size="sm"
          label="Dataset"
          value="spending"
          options={DATASETS}
          onChange={(v) => {
            const d = DATASETS.find((x) => x.value === v);
            if (d && v !== 'spending') router.push(d.href);
          }}
        />
      </div>
      <span className="csp-ctrl-item">
        <i className="bi bi-geo-alt" aria-hidden="true" />
        United States
      </span>
      <span className="csp-ctrl-item">
        <span className="csp-cap">Latest observation</span>
        <strong className="ds-num">{month(model.period)}</strong>
        {meta?.advancePeriod === model.period ? <span className="csp-muted">(advance)</span> : null}
      </span>
      <span className={`csp-ctrl-item csp-status is-${status.state}`}>
        <i
          className={`bi ${
            status.state === 'current'
              ? 'bi-check-circle'
              : status.state === 'unknown'
                ? 'bi-dash-circle'
                : 'bi-exclamation-triangle'
          }`}
          aria-hidden="true"
        />
        <span>{status.label}</span>
        {fetched ? <span className="csp-muted">Data read {fetched}</span> : null}
      </span>
      <div className="csp-actions">
        <EzanaQLButton dimension="whispers" className="csp-act" />
        <ShareButton className="csp-act" title="Consumer Spending Trends" label="Share" />
        <button type="button" data-native-button className="csp-act" onClick={onExport}>
          <i className="bi bi-download" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </div>
  );
}

function Kpis({ model }) {
  const { kpis, period } = model;
  return (
    <dl className="csp-kpis">
      <div className="csp-kpi">
        <dt>Retail and food services</dt>
        <dd>
          <Money value={kpis.total} className="csp-kpi-v" />
        </dd>
        <span className="csp-kpi-s">Total sales, {month(period)}, seasonally adjusted</span>
      </div>
      <div className="csp-kpi">
        <dt>Month over month</dt>
        <dd>
          <Pct value={kpis.mom} className="csp-kpi-v" />
        </dd>
        <span className="csp-kpi-s">vs {month(shiftMonth(period, -1))}</span>
      </div>
      <div className="csp-kpi">
        <dt>Year over year</dt>
        <dd>
          <Pct value={kpis.yoy} className="csp-kpi-v" />
        </dd>
        <span className="csp-kpi-s">vs {month(shiftMonth(period, -12))}, nominal</span>
      </div>
      <div className="csp-kpi">
        <dt>Leading category</dt>
        <dd className="csp-kpi-lead">
          <span className="csp-kpi-name" title={kpis.leader?.label}>
            {kpis.leader ? kpis.leader.label : NA}
          </span>
          <Pct value={kpis.leader?.yoy} className="csp-kpi-v" />
        </dd>
        <span className="csp-kpi-s">Highest YoY growth, {month(period)}</span>
      </div>
    </dl>
  );
}

function Momentum({ points, advancePeriod }) {
  const avail = historyMonths(points);
  const [range, setRange] = useState('3Y');
  const [prior, setPrior] = useState(true);
  const rows = useMemo(() => rangeRows(points, range, prior), [points, range, prior]);
  const disabled = RANGES.filter(([, n]) => n && n > avail).map(([k]) => k);
  const gaps = rows.filter((r) => r.value == null).length;
  return (
    <section className="csp-sec" aria-labelledby="csp-mom-h">
      <Head
        id="csp-mom-h"
        title="Retail sales momentum"
        sub="Monthly retail and food services sales, seasonally adjusted, nominal"
      >
        <span className="csp-legend" aria-hidden="true">
          <span className="csp-legend-cur" /> Current
          {prior ? (
            <>
              <span className="csp-legend-prior" /> 12 months earlier
            </>
          ) : null}
        </span>
        <TextToggle
          label="Year-earlier comparison"
          options={[['on', 'Compare']]}
          value={prior ? 'on' : ''}
          onChange={() => setPrior((p) => !p)}
        />
        <TextToggle
          label="Range"
          options={RANGES.map(([k]) => [k, k])}
          value={range}
          onChange={setRange}
          disabled={disabled}
        />
      </Head>
      {rows.length ? (
        <SalesChart rows={rows} showPrior={prior} height={300} advancePeriod={advancePeriod} />
      ) : (
        <p className="csp-empty">No observations yet.</p>
      )}
      <p className="csp-note">
        {rows.length ? `${month(rows[0].period)} to ${month(rows[rows.length - 1].period)}. ` : ''}
        {gaps ? `${gaps} month${gaps === 1 ? '' : 's'} without an observation left as gaps. ` : ''}
        The dotted line is the same series 12 months earlier, in the same units and adjustment.
        Source: U.S. Census Bureau.
      </p>
    </section>
  );
}

export default function ConsumerSpendingClient({ data, model, error = false }) {
  const router = useRouter();
  const series = useMemo(() => data?.series || {}, [data]);
  const meta = data?.meta || null;
  const ingest = data?.ingest || null;
  const [selected, setSelected] = useState('454');
  const select = useCallback((code) => setSelected(code), []);
  const period = model?.period || null;
  const detail = useMemo(
    () => (period ? categoryDetail(series, selected, period) : null),
    [series, selected, period],
  );
  const selCat = CATEGORIES.find((c) => c.code === selected) || CATEGORIES[0];

  if (error) {
    return (
      <div className="csp-page ez-canvas">
        <h1 className="sr-only">Consumer Spending Trends</h1>
        <div className="csp-alert" role="alert">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />
          <span>
            The stored Census observations could not be read just now. Nothing is shown without
            source data.
          </span>
          <button
            type="button"
            data-native-button
            className="csp-act"
            onClick={() => router.refresh()}
          >
            <i className="bi bi-arrow-clockwise" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  if (!model || model.empty) {
    return (
      <div className="csp-page ez-canvas">
        <h1 className="sr-only">Consumer Spending Trends</h1>
        <p className="csp-empty">
          Census retail sales have not been loaded yet. The daily sync reads the official file;
          figures appear after its first successful run.{' '}
          <button
            type="button"
            data-native-button
            className="csp-link"
            onClick={() => router.refresh()}
          >
            Check again
            <i className="bi bi-arrow-clockwise" aria-hidden="true" />
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="csp-page ez-canvas">
      <h1 className="sr-only">Consumer Spending Trends</h1>
      <p className="sr-only">
        Track U.S. retail spending across major categories, identify changes in consumer demand, and
        examine the economic signals behind consumer-facing industries.
      </p>
      <Controls
        model={model}
        meta={meta}
        ingest={ingest}
        onExport={() => exportCsv(model.table, period)}
      />
      <Kpis model={model} />

      <div className="csp-row csp-row--a">
        <Momentum points={series[TOTAL_CODE]} advancePeriod={meta?.advancePeriod} />
        <DemandSignals signals={model.signals} period={period} />
      </div>
      <div className="csp-row csp-row--b">
        <GrowthRanking
          ranking={model.ranking}
          totalYoy={model.kpis.yoy}
          period={period}
          selected={selected}
          onSelect={select}
        />
        <MomentumMatrix series={series} period={period} selected={selected} onSelect={select} />
      </div>
      <div className="csp-row csp-row--c">
        <CategoryTable rows={model.table} period={period} selected={selected} onSelect={select} />
        {detail ? (
          <SelectedPanel
            key={selected}
            detail={detail}
            points={series[selected] || []}
            advancePeriod={meta?.advancePeriod}
            sector={selCat.sector}
            context={CONTEXT[selected]}
          />
        ) : null}
      </div>
      <div className="csp-row csp-row--d">
        <Findings items={model.findings} period={period} onSelect={select} labelFor={labelFor} />
        <Methodology
          released={day(meta?.releaseDate)}
          fetched={stamp(meta?.fetchedAt)}
          firstPeriod={model.firstPeriod}
          period={period}
          advancePeriod={meta?.advancePeriod || period}
        />
      </div>
      <p className="csp-foot">
        Source: U.S. Census Bureau, Advance Monthly Retail Trade Survey (public domain). Seasonally
        adjusted, nominal. Descriptive only; not investment advice.
      </p>
    </div>
  );
}
