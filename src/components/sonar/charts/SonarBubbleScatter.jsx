'use client';

/**
 * SonarBubbleScatter (Nov 30 2026): the one bubble scatter for Sonar responses. Its design is
 * the Ezana Echo bubble field (components/echo/figures/EchoBubbleField.jsx, e.g. "Ten largest
 * accounts in Congress"), the benchmark for every Sonar bubble or scatter chart:
 *
 *   - a 680 x 520 frame; translucent emerald bubbles (fill 0.28, ring 1.4, settled at 0.5);
 *   - bubble AREA encodes the third value (radius on a square-root scale, 6 to 38);
 *   - mono point labels placed by the shared engine (lib/charts/bubble-labels.js): no label on
 *     another label or another bubble, leader lines when a label sits away from its bubble;
 *   - faint grid at the minimum, middle and maximum of each axis, an axis frame, dashed
 *     threshold lines, an emerald zone band named on its top edge;
 *   - serif axis titles; the encodings legend ("x = ...", "y = ...", "size = ...") and "n = N".
 *
 * What Sonar adds, without changing that look: tick formatters (percent, dollars), a muted tone
 * for points that are context rather than the answer, an optional size value (without one every
 * bubble is the same size and the legend has no size line), a log x axis, labels on chosen points
 * only (dense clouds), a clamped y range (a clamped point says so in its tooltip), and a compact
 * frame when the card is narrow so the text stays readable. Deterministic.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { LABEL_FS, leaderFor } from '@/lib/charts/bubble-labels';
import {
  BUBBLE_FRAMES as FRAMES,
  COMPACT_BELOW,
  EVEN_R,
  bubbleScatterModel,
} from '@/lib/charts/bubble-scatter-model';
import './sonar-bubble-scatter.css';

const identity = (v) => String(Math.round(v * 100) / 100);

function useFrame() {
  const ref = useRef(null);
  const [box, setBox] = useState({ frame: 'wide', width: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => {
      const width = Math.round(e.contentRect.width);
      setBox((b) => {
        const frame = width < COMPACT_BELOW ? 'compact' : 'wide';
        return b.frame === frame && b.width === width ? b : { frame, width };
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box.frame, box.width];
}

/* Dec 1 2026: a primary chart beside a taller column of cards may take extra plot height
   (growPx, CSS px), so the gap becomes plot area instead of empty canvas. It is converted to
   frame units at the rendered width; the caller (ScreenDashboard's PairRow) caps it. */

export default function SonarBubbleScatter({
  points = [],
  xLabel = 'x',
  yLabel = 'y',
  zLabel = null,
  zFormat = null,
  xFormat = identity,
  yFormat = identity,
  xThreshold = null,
  yThreshold = null,
  zoneLabel = null,
  xLog = false,
  yDomain = null,
  evenRadius = EVEN_R,
  growPx = 0,
  ariaLabel = null,
  /* Dec 1 2026 (chart space refinement): the encodings, the size key and "n =" move to a key
     row under the plot, so the space Echo keeps above its plot becomes plot area. The axis
     titles already name x and y. Pass false for the Echo arrangement above the plot. */
  keyBelow = true,
}) {
  const [ref, frameKey, boxWidth] = useFrame();
  const echoBase = FRAMES[frameKey];
  /* With the key below, the top pad only has to hold the zone's name and the top tick. */
  const base = useMemo(
    () =>
      keyBelow
        ? {
            ...echoBase,
            H: echoBase.H - KEY_TRIM[frameKey].h,
            PAD: { ...echoBase.PAD, t: KEY_TRIM[frameKey].t },
          }
        : echoBase,
    [echoBase, keyBelow, frameKey],
  );
  /* Applied exactly (the caller caps it), so a measuring caller converges in one step. */
  const grow = growPx > 0 && boxWidth > 0 ? Math.round((growPx * base.W) / boxWidth) : 0;
  const F = useMemo(() => (grow ? { ...base, H: base.H + grow } : base), [base, grow]);
  const { W, H, PAD } = F;

  const model = useMemo(
    () =>
      bubbleScatterModel(points, {
        frame: F,
        xLog,
        yDomain,
        xThreshold,
        yThreshold,
        zLabel,
        evenRadius,
        zoneLabel,
        sizeKeyWanted: !keyBelow && typeof zFormat === 'function',
      }),
    [
      points,
      F,
      xLog,
      yDomain,
      xThreshold,
      yThreshold,
      zLabel,
      evenRadius,
      zoneLabel,
      zFormat,
      keyBelow,
    ],
  );

  const { bubbles, labels, cloud, sx, sy, xTicks, yTicks, x0, x1, y0, y1, tx, count } = model;
  if (count < 2) return null;
  const plotLeft = PAD.l;
  const plotRight = W - PAD.r;
  const plotTop = PAD.t;
  const plotBottom = H - PAD.b;
  const hasX = xThreshold != null && tx(xThreshold) >= x0 && tx(xThreshold) <= x1;
  const hasY = yThreshold != null && yThreshold >= y0 && yThreshold <= y1;

  /* The zone band (as Echo): beyond both thresholds, or the half-plane past the one given. */
  const { zone, zoneText, showKey } = model;
  const legend = [`x = ${xLabel}`, `y = ${yLabel}`, ...(model.hasZ ? [`size = ${zLabel}`] : [])];

  return (
    <div
      ref={ref}
      className={`sbs${cloud ? ' is-cloud' : ''}`}
      data-visual="bubble-scatter"
      data-frame={frameKey}
    >
      <svg
        className="sbs-svg"
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={ariaLabel || `${yLabel} against ${xLabel}`}
      >
        {zone ? (
          <g>
            <rect className="sbs-zone" x={zone.x} y={zone.y} width={zone.w} height={zone.h} />
            {zoneText ? (
              <text className="sbs-zone-l" x={zoneText.x} y={zoneText.y} textAnchor="end">
                {zoneLabel}
              </text>
            ) : null}
          </g>
        ) : null}

        {yTicks.map((v, i) => (
          <g key={`y-${i}`}>
            <line className="sbs-grid is-y" x1={plotLeft} y1={sy(v)} x2={plotRight} y2={sy(v)} />
            <text className="sbs-tick" x={plotLeft - 10} y={sy(v) + 5} textAnchor="end">
              {yFormat(v)}
            </text>
          </g>
        ))}
        {xTicks.map((v, i) => (
          <g key={`x-${i}`}>
            <line className="sbs-grid is-x" x1={sx(v)} y1={plotTop} x2={sx(v)} y2={plotBottom} />
            {/* The last tick ends at the frame's right edge instead of centring past it. */}
            <text
              className="sbs-tick"
              x={i === xTicks.length - 1 ? plotRight : sx(v)}
              y={plotBottom + 22}
              textAnchor={i === xTicks.length - 1 ? 'end' : 'middle'}
            >
              {xFormat(v)}
            </text>
          </g>
        ))}

        <line className="sbs-frame" x1={plotLeft} y1={plotTop} x2={plotLeft} y2={plotBottom} />
        <line className="sbs-frame" x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} />

        {hasX ? (
          <line
            className="sbs-threshold"
            x1={sx(xThreshold)}
            y1={plotTop}
            x2={sx(xThreshold)}
            y2={plotBottom}
          />
        ) : null}
        {hasY ? (
          <line
            className="sbs-threshold"
            x1={plotLeft}
            y1={sy(yThreshold)}
            x2={plotRight}
            y2={sy(yThreshold)}
          />
        ) : null}

        {bubbles.map((b, rank) => (
          <circle
            key={b.key}
            className={`sbs-dot is-${b.tone}`}
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            style={{ animationDelay: `${Math.min(rank, 12) * 60}ms` }}
          >
            <title>{b.title}</title>
          </circle>
        ))}
        {bubbles.map((b) => {
          const box = labels.get(b.key);
          if (!box) return null;
          const leader = box.leader ? leaderFor(b, box) : null;
          return (
            <g key={`l-${b.key}`} className={`sbs-label is-${b.tone}`}>
              {leader ? (
                <line
                  className="sbs-leader"
                  x1={leader.x1}
                  y1={leader.y1}
                  x2={leader.x2}
                  y2={leader.y2}
                />
              ) : null}
              <text
                x={box.x + box.w / 2}
                y={box.y + box.h - 4}
                textAnchor="middle"
                fontSize={LABEL_FS}
              >
                {b.label}
              </text>
            </g>
          );
        })}

        <text
          className="sbs-axis-title"
          x={(plotLeft + plotRight) / 2}
          y={H - 16}
          textAnchor="middle"
        >
          {xLabel}
        </text>
        <text
          className="sbs-axis-title"
          x={18}
          y={(plotTop + plotBottom) / 2}
          textAnchor="middle"
          transform={`rotate(-90 18 ${(plotTop + plotBottom) / 2})`}
        >
          {yLabel}
        </text>

        {keyBelow
          ? null
          : (showKey ? [...legend, `n = ${count}`] : legend).map((line, i) => (
              <text key={line} className="sbs-legend" x={plotLeft} y={PAD.t - 68 + i * 16}>
                {line}
              </text>
            ))}
        {keyBelow ? null : showKey ? (
          /* The size key (Dec 1 2026): reference bubbles at their true radius, bottom-aligned
             above the plot's top right corner, each labelled with its value. */
          <g className="sbs-sizekey" aria-hidden="true">
            {model.sizeKey.map((k, i) => {
              const big = model.sizeKey[0].r;
              const cx = plotRight - big;
              const cy = plotTop - 10 - k.r;
              return (
                <g key={k.value}>
                  <circle className="sbs-key-ring" cx={cx} cy={cy} r={k.r} />
                  <line
                    className="sbs-key-tick"
                    x1={cx}
                    x2={cx - big - 8}
                    y1={cy - k.r}
                    y2={cy - k.r}
                  />
                  <text
                    className="sbs-legend"
                    x={cx - big - 12}
                    y={cy - k.r + 4 + (i > 0 ? 2 : 0)}
                    textAnchor="end"
                  >
                    {zFormat(k.value)}
                  </text>
                </g>
              );
            })}
          </g>
        ) : (
          <text className="sbs-legend" x={plotRight} y={PAD.t - 68} textAnchor="end">
            {`n = ${count}`}
          </text>
        )}
      </svg>
      {keyBelow ? (
        <KeyRow
          sizeLabel={model.hasZ ? zLabel : null}
          sizeKey={model.hasZ && typeof zFormat === 'function' ? model.sizeKeyCompact : []}
          zFormat={zFormat}
          count={count}
          scale={boxWidth > 0 ? boxWidth / W : 1}
        />
      ) : null}
    </div>
  );
}

/* The trimmed top pad and height for the key-below arrangement, per frame (frame units). */
const KEY_TRIM = { wide: { t: 34, h: 36 }, compact: { t: 30, h: 34 } };

/* The key row under the plot: "size = <label>" with reference rings drawn at the chart's own
   scale (so a ring is the size of a bubble of that value), then "n = N". */
function KeyRow({ sizeLabel, sizeKey, zFormat, count, scale }) {
  const rings = sizeKey.map((k) => ({ ...k, px: Math.max(2, k.r * scale) }));
  const big = rings.length ? rings[0].px : 0;
  return (
    <div className="sbs-keyrow">
      {sizeLabel ? <span className="sbs-keyrow-t">size = {sizeLabel}</span> : null}
      {rings.length ? (
        <span className="sbs-keyrow-rings" aria-hidden="true">
          {rings.map((k) => (
            <span key={k.value} className="sbs-keyrow-ring">
              <svg width={Math.ceil(big * 2 + 2)} height={Math.ceil(k.px * 2 + 2)}>
                <circle className="sbs-key-ring" cx={big + 1} cy={k.px + 1} r={k.px} />
              </svg>
              <span>{zFormat(k.value)}</span>
            </span>
          ))}
        </span>
      ) : null}
      <span className="sbs-keyrow-n">n = {count}</span>
    </div>
  );
}
