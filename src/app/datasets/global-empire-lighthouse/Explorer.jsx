'use client';

/**
 * Global Country Explorer: every registered entity, ranked or not, as a table
 * (default), scorecards or a strength matrix. One list, one set of filters.
 */
import { useMemo, useState } from 'react';
import { EzDropdown } from '@/components/ui/ez-dropdown';
import { matrixRows, REASON_LABEL } from './lighthouse-model';
import { Bar, Empty, Flag, Pager, Section, Tabs, f1, searchCountries, usePage } from './parts';

const VIEWS = [
  { value: 'table', label: 'Table', icon: 'bi-table' },
  { value: 'cards', label: 'Scorecards', icon: 'bi-grid-3x3-gap' },
  { value: 'matrix', label: 'Strength matrix', icon: 'bi-grid-3x3' },
];
const SHOW = [
  { value: 'ranked', label: 'Ranked' },
  { value: 'unranked', label: 'Unranked' },
  { value: 'all', label: 'All' },
];
const COVERAGE = [
  { value: 'any', label: 'Any coverage' },
  { value: 'full', label: 'All dimensions' },
  { value: '10', label: '10 or more' },
  { value: 'low', label: 'Fewer than 8' },
];
const last = (v, dir) => (v == null ? (dir === 'asc' ? Infinity : -Infinity) : v);

function Th({ k, sort, setSort, children, num, title }) {
  const on = sort.key === k;
  return (
    <th
      scope="col"
      className={num ? 'num' : undefined}
      aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        data-native-button
        className={`gel-sort${on ? ' is-on' : ''}`}
        title={title}
        onClick={() =>
          setSort({
            key: k,
            dir: on
              ? sort.dir === 'asc'
                ? 'desc'
                : 'asc'
              : k === 'rank' || k === 'country'
                ? 'asc'
                : 'desc',
          })
        }
      >
        <span className="gel-ellipsis">{children}</span>
        {on ? (
          <i
            className={`bi ${sort.dir === 'asc' ? 'bi-arrow-up-short' : 'bi-arrow-down-short'}`}
            aria-hidden="true"
          />
        ) : null}
      </button>
    </th>
  );
}

export function Moved({ value, from }) {
  if (value == null) return <span className="gel-faint">N/A</span>;
  if (value === 0) return <span className="gel-faint">No change</span>;
  const up = value > 0;
  return (
    <span
      className={up ? 'gel-up' : 'gel-down'}
      title={`Places ${up ? 'gained' : 'lost'} since ${from}`}
    >
      <i className={`bi ${up ? 'bi-arrow-up-short' : 'bi-arrow-down-short'}`} aria-hidden="true" />
      {up ? '+' : ''}
      {value}
    </span>
  );
}

export function ExplorerCard({
  model,
  rows,
  movement,
  prevYear,
  year,
  scopeName,
  selected,
  compareIsos,
  onOpen,
  onCompare,
  onDim,
}) {
  const [view, setView] = useState('table');
  const [show, setShow] = useState('ranked');
  const [cover, setCover] = useState('any');
  const [text, setText] = useState('');
  const [sort, setSort] = useState({ key: 'rank', dir: 'asc' });

  const list = useMemo(() => {
    const hits = text.trim() ? new Set(searchCountries(model, text, 400).map((c) => c.iso)) : null;
    let out = rows
      .filter(
        (r) =>
          (hits ? hits.has(r.iso) : show === 'all' || (show === 'ranked') === (r.rank != null)) &&
          (cover === 'any' ||
            (cover === 'full'
              ? r.present === r.live
              : cover === 'low'
                ? r.present < 8
                : r.present >= 10)),
      )
      .map((r) => ({ ...r, moved: movement?.get(r.iso) ?? null }));
    if (view === 'matrix') out = matrixRows(model, out);
    const di = sort.key.startsWith('dim:')
      ? model.liveDims.findIndex((d) => d.id === sort.key.slice(4))
      : -1;
    const val = (r) => (di >= 0 ? r.cells?.[di] : sort.key === 'country' ? r.country : r[sort.key]);
    const s = sort.dir === 'asc' ? 1 : -1;
    return out.sort((x, y) =>
      sort.key === 'country'
        ? s * x.country.localeCompare(y.country)
        : s * (last(val(x), sort.dir) - last(val(y), sort.dir)) ||
          x.country.localeCompare(y.country),
    );
  }, [rows, text, show, cover, sort, view, model, movement]);

  const size = 12;
  const {
    page,
    pages,
    rows: shown,
    setPage,
  } = usePage(
    list,
    size,
    `${view}|${show}|${cover}|${text}|${sort.key}|${sort.dir}|${year}|${scopeName}`,
  );

  const actions = (r) => (
    <span className="gel-row-acts">
      <button
        type="button"
        data-native-button
        className="gel-icon"
        onClick={() => onOpen(r.iso)}
        aria-label={`Open the ${r.country} profile`}
        title="Open profile"
      >
        <i className="bi bi-person-vcard" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-native-button
        className={`gel-icon${compareIsos.includes(r.iso) ? ' is-on' : ''}`}
        disabled={!r.present || compareIsos.includes(r.iso)}
        onClick={() => onCompare(r.iso)}
        aria-label={`Compare ${r.country}`}
        title={r.present ? 'Compare' : 'No scores to compare'}
      >
        <i className="bi bi-layout-split" aria-hidden="true" />
      </button>
    </span>
  );

  return (
    <Section
      id="composite"
      title="Global Country Explorer"
      sub={`${year} · ${scopeName} · every registered country, ranked or not`}
      actions={
        <Tabs
          label="View"
          options={VIEWS}
          value={view}
          onChange={(v) => {
            setView(v);
            if (sort.key.startsWith('dim:')) setSort({ key: 'rank', dir: 'asc' });
          }}
        />
      }
    >
      <div className="gel-filters">
        <label className="gel-pick gel-pick--sm">
          <i className="bi bi-search" aria-hidden="true" />
          <span className="sr-only">Filter countries</span>
          <input
            type="text"
            value={text}
            data-search-caret
            placeholder="Filter by name or code"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <Tabs
          label="Ranked or unranked"
          options={SHOW}
          value={text.trim() ? null : show}
          onChange={(v) => {
            setText('');
            setShow(v);
          }}
        />
        <EzDropdown
          size="sm"
          label="Dimension coverage"
          options={COVERAGE}
          value={cover}
          onChange={setCover}
        />
        {view === 'cards' ? (
          <EzDropdown
            size="sm"
            label="Sort by"
            options={[
              { value: 'rank', label: 'Sort: rank' },
              { value: 'country', label: 'Sort: name' },
              { value: 'present', label: 'Sort: coverage' },
            ]}
            value={sort.key}
            onChange={(k) => setSort({ key: k, dir: k === 'present' ? 'desc' : 'asc' })}
          />
        ) : null}
      </div>

      {!shown.length ? (
        <Empty>No country matches these filters.</Empty>
      ) : view === 'table' ? (
        <div className="gel-scroll">
          <table className="gel-table gel-explorer">
            <thead>
              <tr>
                <Th k="rank" sort={sort} setSort={setSort}>
                  Rank
                </Th>
                <Th k="country" sort={sort} setSort={setSort}>
                  Country
                </Th>
                <Th k="composite" sort={sort} setSort={setSort}>
                  Score
                </Th>
                <Th k="present" sort={sort} setSort={setSort} num>
                  Coverage
                </Th>
                <th scope="col">Strongest</th>
                <th scope="col">Weakest</th>
                {movement ? (
                  <Th
                    k="moved"
                    sort={sort}
                    setSort={setSort}
                    num
                    title={`Among countries ranked in both ${prevYear} and ${year}`}
                  >
                    Since {prevYear}
                  </Th>
                ) : null}
                <th scope="col" className="num">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.iso} className={selected === r.iso ? 'is-sel' : undefined}>
                  <td className="gel-mono">{r.rank ?? <span className="gel-faint">N/A</span>}</td>
                  <th scope="row">
                    <button
                      type="button"
                      data-native-button
                      className="gel-cname"
                      onClick={() => onOpen(r.iso)}
                    >
                      <Flag iso2={r.iso2} />
                      <span>{r.country}</span>
                    </button>
                  </th>
                  <td className="gel-score-cell">
                    {r.composite != null ? (
                      <span className="gel-score">
                        <span className="gel-mono">{f1(r.composite)}</span>
                        <Bar value={r.composite} />
                      </span>
                    ) : (
                      <span className="gel-faint">{REASON_LABEL[r.unranked] || 'Not ranked'}</span>
                    )}
                  </td>
                  <td className="num">
                    {r.present}/{r.live}
                  </td>
                  <td>{r.strongest || <span className="gel-faint">N/A</span>}</td>
                  <td>{r.weakest || <span className="gel-faint">N/A</span>}</td>
                  {movement ? (
                    <td className="num">
                      <Moved value={r.moved} from={prevYear} />
                    </td>
                  ) : null}
                  <td className="num">{actions(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : view === 'cards' ? (
        <ul className="gel-cards">
          {shown.map((r) => (
            <li key={r.iso}>
              <button
                type="button"
                data-native-button
                className="gel-cc"
                onClick={() => onOpen(r.iso)}
                aria-label={`Open ${r.country}`}
              >
                <span className="gel-cc-top">
                  <Flag iso2={r.iso2} />
                  <span className="gel-ellipsis" title={r.country}>
                    {r.country}
                  </span>
                  <span className="gel-mono gel-faint">
                    {r.rank != null ? `#${r.rank}` : 'Unranked'}
                  </span>
                </span>
                {r.composite != null ? (
                  <span className="gel-score">
                    <span className="gel-mono gel-cc-s">{f1(r.composite)}</span>
                    <Bar value={r.composite} />
                    <span className="gel-mono gel-faint">
                      {r.present}/{r.live}
                    </span>
                  </span>
                ) : (
                  <span className="gel-faint gel-cc-why">
                    {REASON_LABEL[r.unranked]} · {r.present}/{r.live}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="gel-scroll">
            <table className="gel-matrix">
              <thead>
                <tr>
                  <Th k="country" sort={sort} setSort={setSort}>
                    Country
                  </Th>
                  {model.liveDims.map((d) => (
                    <Th
                      key={d.id}
                      k={`dim:${d.id}`}
                      sort={sort}
                      setSort={setSort}
                      title={`Sort by ${d.name}`}
                    >
                      {d.name}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.iso}>
                    <th scope="row">
                      <button
                        type="button"
                        data-native-button
                        className="gel-cname"
                        onClick={() => onCompare(r.iso)}
                        disabled={!r.present}
                        title={`Compare ${r.country}`}
                      >
                        <Flag iso2={r.iso2} />
                        <span>{r.country}</span>
                      </button>
                    </th>
                    {r.cells.map((v, i) => {
                      const d = model.liveDims[i];
                      return (
                        <td
                          key={d.id}
                          className={v == null ? 'is-na' : v >= 75 ? 'is-hi' : ''}
                          style={v == null ? undefined : { '--v': Math.round(6 + v * 0.84) }}
                          title={`${r.country}, ${d.name}: ${v == null ? `no ${year} score` : f1(v)}`}
                        >
                          <button
                            type="button"
                            data-native-button
                            onClick={() => onDim(d.id)}
                            tabIndex={-1}
                            aria-label={`${d.name}, ${r.country}: ${v == null ? 'no score' : f1(v)}`}
                          >
                            {v == null ? 'N/A' : Math.round(v)}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="gel-note">
            Stronger green is a higher score (0 to 100) in {year}. Hatched cells have no score.
            Choose a column to sort by it, or a country to compare it.
          </p>
        </>
      )}
      <Pager
        page={page}
        pages={pages}
        total={list.length}
        size={size}
        noun="countries"
        onPage={setPage}
      />
    </Section>
  );
}
