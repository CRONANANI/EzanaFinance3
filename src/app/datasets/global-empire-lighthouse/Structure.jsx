'use client';

/** Power Momentum and the two raw-indicator charts (size against prosperity,
 *  government debt against growth). */
import { useMemo, useState } from 'react';
import { momentum, scatterRows } from './lighthouse-model';
import { RawScatter, TrendLine } from './charts';
import { Empty, Flag, Section, Tabs, compact, f1, signed } from './parts';

export function MomentumCard({
  model,
  history,
  composites,
  scope,
  scopeName,
  year,
  compareIsos,
  onOpen,
}) {
  const [span, setSpan] = useState(5);
  const from = year - span;
  const m = useMemo(
    () => momentum(model, history, composites, from, year, scope),
    [model, history, composites, from, year, scope],
  );
  const end = history.years.indexOf(year);
  const years = history.years.slice(0, end + 1);
  const lines = useMemo(() => {
    const lead = m
      ? [...m.rows]
          .sort((a, b) => a.rankTo - b.rankTo)
          .slice(0, 5)
          .map((r) => r.iso)
      : [];
    return [...new Set([...compareIsos, ...lead])].slice(0, 5).map((iso) => ({
      name: model.nameByCode.get(iso) || iso,
      values: (composites[iso] || []).slice(0, end + 1),
    }));
  }, [m, compareIsos, model, composites, end]);
  const Col = ({ title, rows }) => (
    <div>
      <h3 className="gel-kicker">{title}</h3>
      <ol className="gel-mv">
        {rows.map((r) => (
          <li key={r.iso}>
            <button
              type="button"
              data-native-button
              className="gel-cname"
              onClick={() => onOpen(r.iso)}
            >
              <Flag iso2={model.metaByCode.get(r.iso)?.iso2} />
              <span className="gel-ellipsis">{r.name}</span>
            </button>
            <span className="gel-mono gel-faint">
              {f1(r.from)} to {f1(r.to)}
            </span>
            <span className={`gel-mono ${r.change >= 0 ? 'gel-up' : 'gel-down'}`}>
              {signed(r.change)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
  return (
    <Section
      id="momentum"
      title="Power Momentum"
      info="All years come from one published snapshot and one methodology version. Scores are relative to each year's reporters, so a change can reflect new or missing indicators as well as real change."
      sub={`${from} to ${year} · ${scopeName}${m ? ` · ${m.panel} countries ranked in both years` : ''}`}
      actions={
        <Tabs
          label="Period"
          options={[1, 5, 10].map((v) => ({
            value: v,
            label: `${v}Y`,
            disabled: !history.years.includes(year - v),
          }))}
          value={span}
          onChange={setSpan}
        />
      }
    >
      {m?.panel ? (
        <div className="gel-mom">
          <TrendLine title="Composite score" years={years} series={lines} height={250} />
          <Col title="Largest gains" rows={m.rows.filter((r) => r.change > 0).slice(0, 6)} />
          <Col
            title="Largest falls"
            rows={[...m.rows]
              .reverse()
              .filter((r) => r.change < 0)
              .slice(0, 6)}
          />
        </div>
      ) : (
        <Empty>
          No country in this population qualifies in both {from} and {year}.
        </Empty>
      )}
    </Section>
  );
}

const usd = (v) => `$${compact(v)}`;

export function ScaleCard({ empire, raw, selected, onOpen }) {
  const rows = useMemo(
    () =>
      scatterRows(empire, raw, 'gdp_ppp_current', 'gdp_per_capita_ppp', { minYear: empire.year }),
    [empire, raw],
  );
  const labelled = useMemo(() => {
    const by = (k, n) =>
      [...rows]
        .sort((a, b) => b[k] - a[k])
        .slice(0, n)
        .map((r) => r.iso);
    return new Set([...by('x', 4), ...by('y', 1)]);
  }, [rows]);
  if (rows.length < 5) return null;
  return (
    <Section
      id="scale"
      title="Economic Scale and Prosperity"
      info="Raw World Bank values, not scores. A large economy and a rich one are different things: the composite's Economic Output dimension blends them, this chart keeps them apart."
      sub={`${empire.year} · ${rows.length} countries · both axes logarithmic`}
    >
      <RawScatter
        title="GDP against GDP per person"
        rows={rows}
        labelled={labelled}
        xLabel="GDP, PPP"
        yLabel="GDP per person, PPP"
        fmtX={usd}
        fmtY={usd}
        log
        xDomain={[1e11, 1e14]}
        xTicks={[1e11, 1e12, 1e13, 1e14]}
        yDomain={[1000, 300000]}
        yTicks={[1000, 10000, 100000]}
        selected={selected}
        onPick={onOpen}
      />
    </Section>
  );
}

export function DebtCard({ empire, raw, selected, onOpen }) {
  const min = empire.year - 3;
  const rows = useMemo(
    () =>
      scatterRows(empire, raw, 'central_gov_debt_pct_gdp', 'gdp_growth_annual', { minYear: min }),
    [empire, raw, min],
  );
  const labelled = useMemo(
    () =>
      new Set(
        [...rows]
          .sort((a, b) => b.x - a.x)
          .slice(0, 5)
          .map((r) => r.iso),
      ),
    [rows],
  );
  if (rows.length < 5) return null;
  const xMax = Math.ceil(Math.max(...rows.map((r) => r.x)) / 50) * 50;
  const yLo = Math.floor(Math.min(0, ...rows.map((r) => r.y)) / 2) * 2;
  const yHi = Math.ceil((Math.max(...rows.map((r) => r.y)) + 0.6) / 2) * 2;
  const steps = (a, b, d) =>
    Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => a + i * d);
  return (
    <Section
      id="debt-growth"
      title="Government Debt and Growth"
      info="Central government debt only. External debt is a different measure and is left out. Countries without a recent central government figure, including several large economies, are not shown."
      sub={`${rows.length} countries reporting · each country's latest debt figure, ${min} to ${empire.year}`}
    >
      <RawScatter
        title="Central government debt against real GDP growth"
        rows={rows}
        labelled={labelled}
        xLabel="Central government debt, % of GDP"
        yLabel="Real GDP growth, %"
        fmtX={(v) => `${Math.round(v)}%`}
        fmtY={(v) => `${Number(v).toFixed(1)}%`}
        xDomain={[0, xMax]}
        xTicks={steps(0, xMax, 50)}
        yDomain={[yLo, yHi]}
        yTicks={steps(yLo, yHi, 2)}
        selected={selected}
        onPick={onOpen}
      />
    </Section>
  );
}
