'use client';

/**
 * SonarGeography (Jan 2 2027): a figure by country, as one part of an answer. The dotted map shows where, the table
 * beside it how much, under one heading, one unit, one period and one source, so a ranking of countries is never
 * drawn a second time as bars. Pointing at, tapping or focusing a country in either marks it in both.
 *
 * What the map knows is in lib/sonar/geography.js. A country without a figure says so. On a narrow card the table
 * goes under the map. `compact` (the assistant) keeps the table and opens the map on request.
 */
import { useMemo, useRef, useState } from 'react';
import { dotMapGeometry, WORLD_COLS, WORLD_ROWS } from '@/lib/sonar/dot-map';
import { countryAt, countryDots, countryFacts, geographyOf } from '@/lib/sonar/geography';
import './sonar-geography.css';

export function SonarGeography({ vis, takeaway = null, compact = false, titleAs: Title = 'h2' }) {
  const geo = useMemo(() => geographyOf(vis), [vis]);
  const dots = useMemo(() => dotMapGeometry(geo?.rows || []), [geo]);
  const box = useRef(null);
  const [over, setOver] = useState(null);
  const [kept, setKept] = useState(null);
  const [spot, setSpot] = useState(null);
  const [open, setOpen] = useState(!compact);
  if (!geo) return null;
  const paths = countryDots();
  const on = over || kept;
  const facts = on ? countryFacts(geo, on) : null;
  const anchor = on ? dots.markers.find((m) => m.iso3 === on) : null;
  const tip = facts
    ? spot && over
      ? spot
      : anchor
        ? { x: anchor.x / WORLD_COLS, y: anchor.y / WORLD_ROWS }
        : spot
    : null;
  const listed = new Set(geo.rows.map((r) => r.iso3));
  const recorded = [...geo.of.values()]
    .filter((x) => x.value > 0 && !listed.has(x.iso3))
    .map((x) => paths.get(x.iso3) || '')
    .join('');

  const find = (e) => {
    const r = box.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    return { iso3: countryAt(x * WORLD_COLS, y * WORLD_ROWS), x, y };
  };
  const move = (e) => {
    if (e.pointerType !== 'mouse') return;
    const f = find(e);
    setOver(f.iso3);
    setSpot(f.iso3 ? { x: f.x, y: f.y } : null);
  };
  const tap = (e) => {
    const f = find(e);
    setKept((k) => (f.iso3 && f.iso3 !== k ? f.iso3 : null));
    setSpot(f.iso3 ? { x: f.x, y: f.y } : null);
  };
  const row = (r) => ({
    onPointerEnter: (e) => {
      if (e.pointerType !== 'mouse') return;
      setSpot(null);
      setOver(r.iso3);
    },
    onPointerLeave: () => setOver(null),
  });

  return (
    <figure className={`sgeo${compact ? ' is-compact' : ''}`}>
      <figcaption className="sgeo-head">
        <Title className="sgeo-title">{geo.title}</Title>
        <span className="sgeo-sub">{[geo.per, geo.period].filter(Boolean).join(', ')}</span>
      </figcaption>
      {takeaway ? <p className="sgeo-take">{takeaway}</p> : null}
      <div className={`sgeo-body${open ? '' : ' is-list'}`}>
        {open ? (
          <div className="sgeo-mapcol">
            <div
              ref={box}
              className="sgeo-map"
              role="img"
              aria-label={`${geo.title} on a world map. The table gives the figures, and choosing a country there marks it here.`}
              onPointerMove={move}
              onPointerLeave={() => {
                setOver(null);
                setSpot(null);
              }}
              onClick={tap}
            >
              <svg
                viewBox={`0 0 ${WORLD_COLS} ${WORLD_ROWS}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
                focusable="false"
              >
                <path d={dots.base} className="sgeo-land" />
                {recorded ? <path d={recorded} className="sgeo-some" /> : null}
                {dots.ranked.map((g) => (
                  <path key={g.iso3} d={g.d} className={`sgeo-hit is-r${Math.min(g.rank, 5)}`} />
                ))}
                {on && paths.get(on) ? <path d={paths.get(on)} className="sgeo-on" /> : null}
              </svg>
              {dots.markers.map((m) => (
                <span
                  key={m.iso3}
                  className={`sgeo-pin${m.iso3 === on ? ' is-on' : ''}`}
                  style={{
                    left: `${(m.x / WORLD_COLS) * 100}%`,
                    top: `${(m.y / WORLD_ROWS) * 100}%`,
                  }}
                  aria-hidden="true"
                >
                  {m.rank}
                </span>
              ))}
              {facts && tip ? (
                <div
                  className={`sonar-tip sgeo-tip${tip.x > 0.55 ? ' is-left' : ''}${tip.y > 0.55 ? ' is-up' : ''}`}
                  style={{ left: `${tip.x * 100}%`, top: `${tip.y * 100}%` }}
                >
                  <b>{facts.name}</b>
                  {facts.none ? <span>{facts.none}</span> : null}
                  {facts.facts.map(([k, v]) => (
                    <span key={k} className="sgeo-tip-row">
                      <span>{k}</span>
                      <strong>{v}</strong>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <p className="sgeo-legend">
              <span>
                <i className="is-top" aria-hidden="true" /> Listed
              </span>
              {recorded ? (
                <span>
                  <i className="is-some" aria-hidden="true" /> On record
                </span>
              ) : null}
              <span>
                <i aria-hidden="true" /> No figure on record
              </span>
            </p>
          </div>
        ) : null}
        <div className="sgeo-listcol">
          <table className="sgeo-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Country</th>
                <th scope="col" className="is-num">
                  Figure
                </th>
                {geo.hasShare ? (
                  <th scope="col" className="is-num">
                    Of world
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {geo.rows.map((r) => (
                <tr
                  key={r.key}
                  className={r.iso3 && r.iso3 === on ? 'is-on' : undefined}
                  {...row(r)}
                >
                  <td>{r.rank}</td>
                  <th scope="row">
                    <button
                      type="button"
                      data-native-button
                      aria-pressed={Boolean(r.iso3) && kept === r.iso3}
                      disabled={!r.iso3}
                      onFocus={() => {
                        setSpot(null);
                        setOver(r.iso3);
                      }}
                      onBlur={() => setOver(null)}
                      onClick={() => {
                        setSpot(null);
                        setKept((k) => (k === r.iso3 ? null : r.iso3));
                        setOpen(true);
                      }}
                    >
                      {r.name}
                    </button>
                    <span className="sgeo-bar" aria-hidden="true">
                      <span style={{ width: `${r.width}%` }} />
                    </span>
                  </th>
                  <td className="is-num">{r.short}</td>
                  {geo.hasShare ? (
                    <td className="is-num">
                      {r.share == null ? 'N/A' : `${(r.share * 100).toFixed(1)}%`}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
          {/* The same facts in words, for a reader who cannot see the map or points with a keyboard. */}
          <p className="sgeo-said" aria-live="polite">
            {facts
              ? `${facts.name}: ${facts.none || facts.facts.map(([k, v]) => `${k} ${v}`).join(', ')}.`
              : ''}
          </p>
        </div>
      </div>
      {compact ? (
        <button
          type="button"
          data-native-button
          className="sda-more"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide the map' : 'Show on a map'}
          <i className={`bi ${open ? 'bi-chevron-up' : 'bi-chevron-down'}`} aria-hidden="true" />
        </button>
      ) : null}
      {geo.source ? <p className="sgeo-src">Source: {geo.source}.</p> : null}
    </figure>
  );
}

export default SonarGeography;
