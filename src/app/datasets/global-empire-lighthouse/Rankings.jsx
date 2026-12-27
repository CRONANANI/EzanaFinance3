'use client';

/** Global Power Rankings (7 of 12 columns) and Country Comparison (5). */
import { useMemo, useState } from 'react';
import { EzRadar } from '@/components/charts/EzRadar';
import { DIMENSION_OPTIONS } from '@/lib/empire-dimension-groups';
import { empireAxesForFocus } from '../oecd-macro/oecd-empire-model';
import { pairRows } from './empire-rankings-model';
import { comparison } from './lighthouse-model';
import { Bar, CountryPicker, Empty, Flag, Section, Tabs, f1, signed } from './parts';

const TOP = [
  { value: 5, label: 'Top 5' },
  { value: 10, label: 'Top 10' },
  { value: 25, label: 'Top 25' },
];
const DIR = [
  { value: 'desc', label: 'Strongest' },
  { value: 'asc', label: 'Weakest' },
];

export const COMPOSITE_NOTE =
  'An Ezana composite of sourced indicators, not an official index or a definitive measure of national power. Each score is the plain average of the dimensions a country has data for (at least 8 of 11).';

export function RankingsCard({ rows, scopeName, year, compareIsos, onOpen, onCompare }) {
  const [top, setTop] = useState(10);
  const [dir, setDir] = useState('desc');
  const ranked = useMemo(() => rows.filter((r) => r.rank != null), [rows]);
  const shown = useMemo(
    () => (dir === 'desc' ? ranked : [...ranked].reverse()).slice(0, top),
    [ranked, dir, top],
  );
  return (
    <Section
      id="section-economic-power"
      title="Global Power Rankings"
      info={COMPOSITE_NOTE}
      sub={`${year} · ${scopeName} · ${ranked.length} ranked`}
      actions={
        <>
          <Tabs label="How many countries" options={TOP} value={top} onChange={setTop} />
          <Tabs label="Order" options={DIR} value={dir} onChange={setDir} />
        </>
      }
    >
      {shown.length ? (
        <div className="gel-rank">
          <div className="gel-rank-axis gel-mono" aria-hidden="true">
            {[0, 25, 50, 75, 100].map((t) => (
              <span key={t} style={{ left: `${t}%` }}>
                {t}
              </span>
            ))}
          </div>
          <ol className="gel-rank-list">
            {shown.map((r) => {
              const slot = compareIsos.indexOf(r.iso);
              return (
                <li key={r.iso} className="gel-rank-row">
                  <span className="gel-mono gel-rank-n">{r.rank}</span>
                  <button
                    type="button"
                    data-native-button
                    className="gel-rank-name"
                    onClick={() => onOpen(r.iso)}
                    title={r.country}
                    aria-label={`Open ${r.country}: rank ${r.rank}, score ${f1(r.composite)}, ${r.present} of ${r.live} dimensions`}
                  >
                    <Flag iso2={r.iso2} />
                    <span className="gel-ellipsis">{r.country}</span>
                  </button>
                  <Bar value={r.composite} tone={slot === 0 ? 'a' : slot === 1 ? 'b' : 'base'} />
                  <span className="gel-mono gel-rank-s">{f1(r.composite)}</span>
                  <span
                    className="gel-mono gel-rank-c"
                    title={`Scored on ${r.present} of ${r.live} dimensions`}
                  >
                    {r.present}/{r.live}
                  </span>
                  <button
                    type="button"
                    data-native-button
                    className={`gel-icon${slot >= 0 ? ' is-on' : ''}`}
                    onClick={() => onCompare(r.iso)}
                    disabled={slot >= 0}
                    title={slot >= 0 ? 'In the comparison' : `Compare ${r.country}`}
                    aria-label={
                      slot >= 0 ? `${r.country} is in the comparison` : `Compare ${r.country}`
                    }
                  >
                    <i
                      className={`bi ${slot >= 0 ? 'bi-check2' : 'bi-plus-lg'}`}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <Empty>No country in this population has enough data to be ranked for {year}.</Empty>
      )}
    </Section>
  );
}

function Side({ tone, iso, row, model, label, onPick }) {
  return (
    <div className={`gel-side is-${tone}`}>
      <CountryPicker model={model} value={iso} onPick={onPick} label={label} onlyScored />
      <dl>
        <div>
          <dt>Score</dt>
          <dd className="gel-mono">{f1(row?.composite)}</dd>
        </div>
        <div>
          <dt>Rank</dt>
          <dd className="gel-mono">{row?.rank ?? 'Unranked'}</dd>
        </div>
        <div>
          <dt>Coverage</dt>
          <dd className="gel-mono">{row ? `${row.present}/${row.live}` : 'N/A'}</dd>
        </div>
      </dl>
    </div>
  );
}

export function CompareCard({ model, rows, a, b, onPick, year }) {
  const [focus, setFocus] = useState('all');
  const [table, setTable] = useState(false);
  const byIso = useMemo(() => new Map(rows.map((r) => [r.iso, r])), [rows]);
  const nameA = model.nameByCode.get(a) || a;
  const nameB = model.nameByCode.get(b) || b;
  const groups = useMemo(
    () =>
      DIMENSION_OPTIONS.map((o) => ({
        value: o.value,
        label: o.value === 'all' ? 'All' : o.value === 'military' ? 'Power and resources' : o.label,
        n: empireAxesForFocus(model, o.value).length,
      })).filter((o) => o.n >= 3),
    [model],
  );
  const { both, missing, leadA, leadB } = useMemo(() => {
    const ids = new Set(empireAxesForFocus(model, focus).map((d) => d.id));
    const all = model.liveDims
      .filter((d) => ids.has(d.id))
      .map((d) => ({ id: d.id, name: d.name, a: null, b: null }));
    const have = new Map(pairRows(model, a, b).map((r) => [r.id, r]));
    return comparison(all.map((r) => have.get(r.id) || r));
  }, [model, a, b, focus]);
  return (
    <Section
      id="section-energy-power"
      title="Country Comparison"
      info="Scores run 0 to 100 and further out is stronger. Only dimensions both countries reported are drawn; a missing score is never plotted as zero."
      sub={`${year} · ${both.length} comparable dimensions`}
      actions={<Tabs label="Dimension group" options={groups} value={focus} onChange={setFocus} />}
    >
      <div className="gel-sides">
        <Side
          tone="a"
          iso={a}
          row={byIso.get(a)}
          model={model}
          label="First country"
          onPick={(i) => onPick(0, i)}
        />
        <Side
          tone="b"
          iso={b}
          row={byIso.get(b)}
          model={model}
          label="Second country"
          onPick={(i) => onPick(1, i)}
        />
      </div>
      {both.length >= 3 ? (
        <EzRadar
          className="gel-radar"
          data={both.map((r) => ({ dimension: r.name, a: r.a, b: r.b }))}
          series={[
            { key: 'a', label: nameA, color: 'var(--emerald)' },
            { key: 'b', label: nameB, color: 'var(--gel-b)' },
          ]}
          height={286}
          outerRadius="76%"
          showLegend={false}
          ariaLabel={`${nameA} against ${nameB} on ${both.length} dimensions`}
        />
      ) : (
        <Empty>
          These two countries share fewer than three scored dimensions here, so no chart is drawn.
        </Empty>
      )}
      <div className="gel-leads">
        <p>
          <span className="gel-dot is-a" aria-hidden="true" />
          {leadA ? (
            <>
              {nameA} leads most on <b>{leadA.name}</b>{' '}
              <span className="gel-mono">{signed(leadA.a - leadA.b)}</span>
            </>
          ) : (
            <>{nameA} leads on none of these</>
          )}
        </p>
        <p>
          <span className="gel-dot is-b" aria-hidden="true" />
          {leadB ? (
            <>
              {nameB} leads most on <b>{leadB.name}</b>{' '}
              <span className="gel-mono">{signed(leadB.b - leadB.a)}</span>
            </>
          ) : (
            <>{nameB} leads on none of these</>
          )}
        </p>
        {missing.length ? (
          <p className="gel-faint">
            Not compared:{' '}
            {missing
              .map((r) =>
                r.a == null && r.b == null
                  ? `${r.name} (neither country has a ${year} score)`
                  : `${r.name} (no ${year} score for ${r.a == null ? nameA : nameB})`,
              )
              .join('; ')}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        data-native-button
        className="gel-link"
        aria-expanded={table}
        onClick={() => setTable((v) => !v)}
      >
        {table ? 'Hide scores' : 'Show every score'}
        <i className={`bi ${table ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
      </button>
      {table ? (
        <div className="gel-scroll">
          <table className="gel-table gel-table--tight">
            <thead>
              <tr>
                <th scope="col">Dimension</th>
                <th scope="col" className="num">
                  {nameA}
                </th>
                <th scope="col" className="num">
                  {nameB}
                </th>
                <th scope="col" className="num">
                  Gap
                </th>
              </tr>
            </thead>
            <tbody>
              {[...both, ...missing].map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.name}</th>
                  <td className="num">{f1(r.a)}</td>
                  <td className="num">{f1(r.b)}</td>
                  <td className="num">{r.a != null && r.b != null ? signed(r.a - r.b) : 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Section>
  );
}
