'use client';

/** Dimension Intelligence: a card per scoring dimension, grouped, and one
 *  explorer with the full ranking, raw indicators, sources and history. */
import { useMemo, useState } from 'react';
import { DIMENSION_CAUTIONS } from '@/lib/empire/dimension-labels';
import { dimensionTableRows, groupDimsByCategory, SPOTLIGHTS } from './empire-rankings-model';
import { dimensionEvidence } from './lighthouse-model';
import { TrendLine } from './charts';
import { Bar, Empty, Flag, Pager, Section, Tabs, f1, fmtRaw, usePage } from './parts';

const ICON = {
  debt_burden: 'bi-bank',
  expected_growth: 'bi-graph-up-arrow',
  economic_output: 'bi-bar-chart',
  trade: 'bi-arrow-left-right',
  cost_competition: 'bi-tags',
  education: 'bi-mortarboard',
  innovation_technology: 'bi-cpu',
  resource_efficiency: 'bi-lightning-charge',
  infrastructure: 'bi-building',
  wealth_gaps: 'bi-distribute-vertical',
  military_strength: 'bi-shield',
};
const GROUP_LABEL = {
  Economic: 'Economic and financial',
  Capability: 'Education, technology, infrastructure, society and power projection',
};
const SECTION_ID = Object.fromEntries(SPOTLIGHTS.map((s) => [s.dimId, s.section]));

export function DimensionsCard({
  model,
  empire,
  history,
  raw,
  scope,
  scopeName,
  dimId,
  onDim,
  onOpen,
  selected,
  sectionRef,
}) {
  const year = model.year;
  /* Two groups: the small Fundamentals, Social and Power Projection categories
     share one, so a category with a single dimension is not a row of its own. */
  const groups = useMemo(() => {
    const all = groupDimsByCategory(model.liveDims);
    const rest = all.filter((g) => g.category !== 'Economic').flatMap((g) => g.dims);
    return [
      ...all.filter((g) => g.category === 'Economic'),
      ...(rest.length ? [{ category: 'Capability', dims: rest }] : []),
    ];
  }, [model]);
  const tables = useMemo(
    () => new Map(model.liveDims.map((d) => [d.id, dimensionTableRows(model, d, scope)])),
    [model, scope],
  );
  const dim = model.liveDims.find((d) => d.id === dimId) || null;
  return (
    <Section
      id="dimensions"
      sectionRef={sectionRef}
      title="Dimension Intelligence"
      info="Every score runs 0 to 100 and higher is stronger. Indicators where lower is better (debt, inflation, inequality, energy use) are inverted once, before scoring."
      sub={`${year} · ${scopeName} · ${model.liveDims.length} active dimensions, ${model.pendingDims.length} awaiting a source`}
    >
      {groups.map((g) => (
        <div key={g.category} className="gel-dgroup">
          <h3 className="gel-kicker">{GROUP_LABEL[g.category] || g.category}</h3>
          <ul className="gel-dgrid">
            {g.dims.map((d) => {
              const rows = tables.get(d.id) || [];
              const on = d.id === dimId;
              return (
                <li key={d.id} id={SECTION_ID[d.id]} className={`gel-dcard${on ? ' is-on' : ''}`}>
                  <div className="gel-dcard-head">
                    <i className={`bi ${ICON[d.id] || 'bi-circle'}`} aria-hidden="true" />
                    <h4>{d.name}</h4>
                    <span className="gel-mono gel-faint">
                      {rows.length} · {year}
                    </span>
                  </div>
                  {rows.length ? (
                    <ol className="gel-dtop">
                      {rows.slice(0, 3).map((r) => (
                        <li key={r.iso}>
                          <Flag iso2={model.metaByCode.get(r.iso)?.iso2} />
                          <span className="gel-ellipsis" title={r.country}>
                            {r.country}
                          </span>
                          <Bar value={r.score} />
                          <span className="gel-mono">{f1(r.score)}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <Empty>No country here has a {year} score.</Empty>
                  )}
                  <button
                    type="button"
                    data-native-button
                    className="gel-link"
                    aria-expanded={on}
                    onClick={() => onDim(on ? null : d.id)}
                  >
                    {on ? 'Close' : 'Explore'} <span className="sr-only">{d.name}</span>
                    <i className={`bi ${on ? 'bi-x-lg' : 'bi-arrow-right'}`} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {dim && g.dims.some((d) => d.id === dim.id) ? (
            <DimensionExplorer
              key={dim.id}
              dim={dim}
              rows={tables.get(dim.id) || []}
              model={model}
              empire={empire}
              history={history}
              raw={raw}
              onOpen={onOpen}
              selected={selected}
            />
          ) : null}
        </div>
      ))}
    </Section>
  );
}

function DimensionExplorer({ dim, rows, model, empire, history, raw, onOpen, selected }) {
  const [dir, setDir] = useState('desc');
  const evidence = useMemo(() => dimensionEvidence(empire, dim.id), [empire, dim.id]);
  const snapshotYear = empire.year;
  const showRaw = model.year === snapshotYear;
  const list = useMemo(() => (dir === 'desc' ? rows : [...rows].reverse()), [rows, dir]);
  const {
    page,
    pages,
    rows: shown,
    setPage,
  } = usePage(list, 10, `${dim.id}|${dir}|${model.year}|${rows.length}`);
  const at = history?.dims.indexOf(dim.id) ?? -1;
  const trend = useMemo(() => {
    if (at < 0) return [];
    const isos = [
      ...new Set([selected, ...rows.slice(0, 4).map((r) => r.iso)].filter(Boolean)),
    ].slice(0, 5);
    return isos
      .filter((iso) => history.scores[iso]?.some((y) => y[at] != null))
      .map((iso) => ({
        name: model.nameByCode.get(iso) || iso,
        values: history.scores[iso].map((y) => y[at]),
      }));
  }, [at, history, rows, selected, model]);

  return (
    <div className="gel-dx" id={`dim-${dim.id}`}>
      <div className="gel-dx-head">
        <h4>{dim.name}: full ranking</h4>
        <Tabs
          label="Order"
          options={[
            { value: 'desc', label: 'Strongest' },
            { value: 'asc', label: 'Weakest' },
          ]}
          value={dir}
          onChange={setDir}
        />
      </div>
      {DIMENSION_CAUTIONS[dim.id] ? (
        <p className="gel-caution">
          <i className="bi bi-exclamation-triangle" aria-hidden="true" />{' '}
          {DIMENSION_CAUTIONS[dim.id]}
        </p>
      ) : null}
      <div className="gel-scroll">
        <table className="gel-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Country</th>
              <th scope="col">Score</th>
              {showRaw
                ? evidence.map((m) => (
                    <th key={m.id} scope="col" className="num">
                      {m.label}
                      {m.unit && m.unit.length < 5 ? `, ${m.unit}` : ''}
                    </th>
                  ))
                : null}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.iso} className={selected === r.iso ? 'is-sel' : undefined}>
                <td className="gel-mono">{r.rank}</td>
                <th scope="row">
                  <button
                    type="button"
                    data-native-button
                    className="gel-cname"
                    onClick={() => onOpen(r.iso)}
                  >
                    <Flag iso2={model.metaByCode.get(r.iso)?.iso2} />
                    <span>{r.country}</span>
                  </button>
                </th>
                <td className="gel-score-cell">
                  <span className="gel-score">
                    <span className="gel-mono">{f1(r.score)}</span>
                    <Bar value={r.score} />
                  </span>
                </td>
                {showRaw
                  ? evidence.map((m) => {
                      const v = raw.get(`${r.iso}|${m.id}`);
                      const used = v?.year === snapshotYear;
                      return (
                        <td
                          key={m.id}
                          className={`num${used ? '' : ' gel-faint'}`}
                          title={
                            v
                              ? `Observed ${v.year}${used ? '' : `, not used in the ${snapshotYear} score`}`
                              : 'No observation loaded'
                          }
                        >
                          {v ? fmtRaw(v.value, m.unit) : 'N/A'}
                          {v && !used ? <small> ({v.year})</small> : null}
                        </td>
                      );
                    })
                  : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager
        page={page}
        pages={pages}
        total={list.length}
        size={10}
        noun="countries"
        onPage={setPage}
      />
      {showRaw ? (
        <p className="gel-note">
          Values with a year in brackets are older than {snapshotYear}. They are shown for context
          and are not in the score.
        </p>
      ) : (
        <p className="gel-note">
          Raw indicator values are shown for the {snapshotYear} snapshot year.
        </p>
      )}
      <div className="gel-two">
        <div className="gel-scroll">
          <table className="gel-table gel-table--tight">
            <caption>What feeds this score</caption>
            <thead>
              <tr>
                <th scope="col">Indicator</th>
                <th scope="col">World Bank series</th>
                <th scope="col">Stronger when</th>
                <th scope="col" className="num">
                  Weight
                </th>
                <th scope="col" className="num">
                  Countries, {snapshotYear}
                </th>
                <th scope="col" className="num">
                  Latest year
                </th>
              </tr>
            </thead>
            <tbody>
              {evidence.map((m) => (
                <tr key={m.id}>
                  <th scope="row">{m.label}</th>
                  <td className="gel-mono">{m.series || 'N/A'}</td>
                  <td>{m.invert ? 'Lower' : 'Higher'}</td>
                  <td className="num">
                    {m.share != null ? `${Math.round(m.share * 100)}%` : 'N/A'}
                  </td>
                  <td className="num">{m.inYear}</td>
                  <td className="num">{m.latestYear ?? 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {trend.length ? (
          <TrendLine title="Score by year" years={history.years} series={trend} domain={[0, 100]} />
        ) : null}
      </div>
    </div>
  );
}
