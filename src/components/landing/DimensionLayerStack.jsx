'use client';

import { useId } from 'react';

/**
 * Isometric layer stack for the Portfolio intelligence section (adapted from the
 * Affect UI "Layer Stack"). Seven layers, one per dataset dimension, sit between
 * the "Your portfolio" card on the left and the dimension card on the right.
 *
 * The active dimension lifts its layer out of the stack in that dimension's
 * colour, the layers above it rise a little further and turn glassier so it
 * shows through, and two flow lines run from the portfolio card, through the
 * lifted layer, into the dimension card. Below the stack, the dimension list
 * carries a wash that glides behind the selected row.
 *
 * State is owned by DimensionScrollSection (scroll drives `active`); this
 * component only renders it and reports picks through `onPick`.
 * Colours are theme tokens and the taxonomy's per-dimension colour. Icons are
 * Bootstrap Icons glyphs, drawn as text on the layer face so they take the
 * isometric projection with it.
 */

/* Bootstrap Icons code points for the taxonomy's `biIcon` values. */
const BI_GLYPH = {
  'bi-bank': '',
  'bi-buildings': '',
  'bi-broadcast-pin': '',
  'bi-graph-up-arrow': '',
  'bi-people': '',
  'bi-globe2': '',
  'bi-journal-text': '',
};
const FALLBACK_GLYPH = ''; // bi-circle

/* Geometry on a 360 x 300 grid. A layer is a SIZE x SIZE square projected to a
   rhombus 2*SIZE wide and SIZE tall; (0,0) is its back corner. */
const VB_W = 360;
const VB_H = 300;
const SIZE = 84;
const STEP = 19; // vertical distance between resting layers
const GAP = 26; // the active layer lifts off the ones below it
const ABOVE = 16; // the layers above it lift a little further
const THICK = 8;
const CX = VB_W / 2;
const TOP = 52; // back-corner y of the top layer when nothing is lifted
const ISO = 'matrix(1 0.5 -1 0.5 0 0)';

export function DimensionLayerStack({ dims, active, onPick }) {
  const uid = `dlyr${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const last = dims.length - 1;
  const yOf = (i) =>
    TOP + i * STEP - (i < active ? GAP + ABOVE : i === active && active < last ? GAP : 0);

  const activeDim = dims[active] || dims[0];
  /* Flow lines sit level with the lifted layer's side corners. */
  const flowY = yOf(active) + SIZE / 2;

  const onKeyDown = (e, i) => {
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const n = (next + dims.length) % dims.length;
    onPick(n);
    e.currentTarget.parentElement?.querySelectorAll('button')[n]?.focus();
  };

  return (
    <div className="dlyr" style={{ '--dlyr-accent': activeDim.color }}>
      <svg
        className="dlyr-stack"
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter id={`${uid}-glow`} x="-60%" y="-120%" width="220%" height="340%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>

        {/* Flow lines: portfolio card -> lifted layer -> dimension card. */}
        <g className="dlyr-flow" style={{ transform: `translateY(${flowY}px)` }}>
          <line className="dlyr-flow-line" x1={0} y1={0} x2={CX - SIZE} y2={0} />
          <line className="dlyr-flow-line" x1={CX + SIZE} y1={0} x2={VB_W} y2={0} />
          <circle className="dlyr-flow-node" cx={CX - SIZE} cy={0} r={2.5} />
          <circle className="dlyr-flow-node" cx={CX + SIZE} cy={0} r={2.5} />
        </g>

        {/* Bottom layer first, so the upper ones overlap it. */}
        {dims
          .map((d, i) => (
            <g
              key={d.id}
              className="dlyr-layer"
              data-active={i === active ? '' : undefined}
              data-above={i < active ? '' : undefined}
              style={{ transform: `translate(${CX}px, ${yOf(i)}px)`, '--dlyr-c': d.color }}
            >
              <ellipse
                className="dlyr-glow"
                cx={0}
                cy={SIZE / 2 + THICK + 16}
                rx={58}
                ry={20}
                filter={`url(#${uid}-glow)`}
              />
              <g transform={`translate(0 ${THICK}) ${ISO}`}>
                <rect className="dlyr-side" width={SIZE} height={SIZE} rx={8} />
                <rect className="dlyr-side-on" width={SIZE} height={SIZE} rx={8} />
              </g>
              <g transform={ISO}>
                <rect className="dlyr-face" width={SIZE} height={SIZE} rx={8} />
                <rect className="dlyr-face-on" width={SIZE} height={SIZE} rx={8} />
                <text
                  className="dlyr-icon"
                  x={SIZE / 2}
                  y={SIZE / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {BI_GLYPH[d.biIcon] || FALLBACK_GLYPH}
                </text>
              </g>
            </g>
          ))
          .reverse()}
      </svg>

      <div
        className="dlyr-menu"
        role="tablist"
        aria-label="Seven dataset dimensions"
        aria-orientation="vertical"
      >
        <span
          className="dlyr-pill"
          aria-hidden="true"
          style={{ transform: `translateY(calc(${active} * var(--dlyr-row)))` }}
        />
        {dims.map((d, i) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            className="dlyr-row"
            style={{ '--dlyr-c': d.color }}
            onClick={() => onPick(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="dlyr-num">{String(i + 1).padStart(2, '0')}</span>
            <span className="dlyr-title">{d.label}</span>
            <span className="dlyr-hint">{d.items.length} datasets</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default DimensionLayerStack;
