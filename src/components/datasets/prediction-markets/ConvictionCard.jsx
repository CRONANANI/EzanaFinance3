'use client';

/**
 * Card 8, Price Conviction: liquidity against spread. A price is only as
 * informative as the money behind it. Kalshi publishes no liquidity, so its
 * markets plot on volume and draw hollow.
 *
 * Dec 5 2026 rebuild. The recharts scatter piled hundreds of dots onto one
 * line (most Polymarket spreads are a single 0.1 point tick), started at a
 * hard edge (only the 300 deepest markets were kept) and set its axis titles
 * under the wrong axes. Now:
 *  - the sample is the most-traded quoted markets (convictionLayout);
 *  - spread is drawn as labelled bands, tight at the bottom, because quoted
 *    spreads are discrete ticks, and dots swarm inside their band
 *    (dodge.js) so none hides another;
 *  - liquidity is a log axis fitted to the markets shown;
 *  - the deep and tight zone covers spreads of 2 points or less at $250K of
 *    liquidity or more, and its count is in the label.
 * Exact liquidity and spread are in the tooltip and in the table of the 20
 * deepest markets.
 */
import { useMemo, useState } from 'react';
import {
  CATEGORY_LABEL,
  CONVICTION,
  SPREAD_BANDS,
  convictionGroup,
  convictionLayout,
  liquidityFrame,
  spreadBand,
} from '@/lib/prediction-markets/page-model';
import { dodge } from '@/lib/prediction-markets/dodge';
import { Card, CardHead, Skeleton, StateBox, cx } from './parts';
import { int, pct, usd, venueVolume } from './format';
import { useSize } from './use-size';

const PLOT_H = 300;
const LEFT = 64;
const RIGHT = 14;
const TOP = 22;
const AXIS_H = 26;
const BAND_MIN = 30;
const BAND_MAX = 56;
const R_MIN = 2.5;
const R_MAX = 6;

const GROUP_LABEL = {
  politics: 'Politics and elections',
  sports: 'Sports',
  crypto: 'Crypto',
  other: 'Other',
};

function spreadText(v) {
  return `${v.toFixed(v < 1 ? 2 : 1).replace(/0$/, '')} pt${v === 1 ? '' : 's'}`;
}

export function ConvictionCard({ className, state, rows, win, filters, onLoad, onRetry }) {
  const [focusTable, setFocusTable] = useState(false);
  const [hover, setHover] = useState(null);
  const [plotRef, plotSize] = useSize();
  const pts = useMemo(() => convictionLayout(rows, win, 300), [rows, win]);

  const data = useMemo(
    () =>
      pts.map((p) => ({
        id: p.row.id,
        question: p.row.question,
        venue: p.row.venue,
        prob: p.row.p,
        group: convictionGroup(p.row),
        xBasis: p.xBasis,
        rawX: p.x,
        spreadPts: p.spreadPts,
        band: spreadBand(p.spreadPts),
        rr:
          R_MIN + ((p.r - CONVICTION.rMin) / (CONVICTION.rMax - CONVICTION.rMin)) * (R_MAX - R_MIN),
        trusted: p.trusted,
      })),
    [pts],
  );

  /* Bands from the tightest to the widest one in use. */
  const topBand = data.length ? Math.max(...data.map((d) => d.band)) : 0;
  const bands = SPREAD_BANDS.slice(0, topBand + 1);
  const W = plotSize.w;
  const bandH = Math.max(
    BAND_MIN,
    Math.min(BAND_MAX, (PLOT_H - TOP - AXIS_H) / Math.max(1, bands.length)),
  );
  const plotH = bands.length * bandH;
  const height = TOP + plotH + AXIS_H;
  const frame = useMemo(() => liquidityFrame(data.map((d) => d.rawX)), [data]);
  const innerW = Math.max(1, W - LEFT - RIGHT);
  const lx0 = Math.log10(frame.lo);
  const lx1 = Math.log10(frame.hi);
  const xOf = (v) => LEFT + ((Math.log10(v) - lx0) / Math.max(1e-6, lx1 - lx0)) * innerW;
  /* Band 0 (tightest) at the bottom. */
  const bandMid = (i) => TOP + plotH - (i + 0.5) * bandH;

  const placed = useMemo(() => {
    if (!(W > 0)) return [];
    return dodge(
      data.map((d) => ({ ...d, x: xOf(d.rawX), y: bandMid(d.band), r: d.rr })),
      { maxDx: 3, maxDy: Math.max(4, bandH / 2 - R_MAX - 1), pad: 1, step: 2 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, W, bandH, frame, plotH]);

  const trustBands = bands.filter((b) => b.max <= CONVICTION.trustSpreadPts).length;
  const zoneX = Math.max(LEFT, Math.min(W - RIGHT, xOf(CONVICTION.trustLiquidity)));
  const showZone = W > 0 && trustBands > 0 && CONVICTION.trustLiquidity < frame.hi;
  const trustedCount = data.filter((d) => d.trusted).length;
  const top20 = useMemo(
    () =>
      [...data]
        .filter((d) => d.xBasis === 'liquidity')
        .sort((a, b) => b.rawX - a.rawX)
        .slice(0, 20),
    [data],
  );
  const hovered = hover ? placed.find((d) => d.id === hover) : null;
  const catName =
    filters.category && filters.category !== 'all' ? CATEGORY_LABEL[filters.category] : 'this view';

  return (
    <Card className={cx('pmk-card--conviction', className)} label="Price conviction">
      <CardHead
        title="Price conviction"
        sub={
          <>
            Liquidity vs spread · {win} · <span className="pmk-num">{int(data.length)}</span> most
            traded markets
          </>
        }
      >
        <p className="pmk-explainer">A price is only as informative as the money behind it.</p>
      </CardHead>
      <div className="pmk-card-body">
        {state === 'loading' ? (
          <div aria-busy="true">
            <span className="pmk-sr">Loading price conviction</span>
            <Skeleton height={PLOT_H} radius={8} />
          </div>
        ) : state === 'error' ? (
          <StateBox kind="error" onRetry={onRetry} minHeight={PLOT_H} />
        ) : data.length < 5 ? (
          <StateBox title="Not enough quotes to plot" minHeight={PLOT_H}>
            {`Fewer than 5 markets in ${catName} have a live bid and ask. Widen the category to compare liquidity and spread.`}
          </StateBox>
        ) : (
          <div className="pmk-conv">
            <div
              ref={plotRef}
              className="pmk-conv-plot"
              style={{ height }}
              role="img"
              aria-label={`${data.length} markets by liquidity and bid-ask spread. ${trustedCount} sit in the deep and tight zone: at least ${usd(CONVICTION.trustLiquidity)} of liquidity and a spread of ${CONVICTION.trustSpreadPts} points or less. The table below lists the 20 deepest.`}
            >
              {W > 0 ? (
                <svg className="pmk-conv-svg" width={W} height={height} aria-hidden="true">
                  {showZone ? (
                    <rect
                      className="pmk-conv-zone"
                      x={zoneX}
                      y={TOP + plotH - trustBands * bandH}
                      width={Math.max(0, W - RIGHT - zoneX)}
                      height={trustBands * bandH}
                    />
                  ) : null}
                  {/* spread bands */}
                  {bands.map((b, i) => (
                    <g key={b.label}>
                      {i > 0 ? (
                        <line
                          className="pmk-hz-grid"
                          x1={LEFT}
                          x2={W - RIGHT}
                          y1={TOP + plotH - i * bandH}
                          y2={TOP + plotH - i * bandH}
                        />
                      ) : null}
                      <text
                        className="pmk-hz-tick"
                        x={LEFT - 8}
                        y={bandMid(i) + 4}
                        textAnchor="end"
                      >
                        {b.label}
                      </text>
                    </g>
                  ))}
                  <text className="pmk-conv-axis-title" x={LEFT - 8} y={TOP - 8} textAnchor="end">
                    Spread, pts
                  </text>
                  {/* liquidity axis */}
                  <line
                    className="pmk-conv-axis"
                    x1={LEFT}
                    x2={W - RIGHT}
                    y1={TOP + plotH}
                    y2={TOP + plotH}
                  />
                  {frame.ticks.map((t) => (
                    <g key={t}>
                      <line
                        className="pmk-hz-grid pmk-hz-grid--v"
                        x1={xOf(t)}
                        x2={xOf(t)}
                        y1={TOP}
                        y2={TOP + plotH}
                      />
                      <text
                        className="pmk-hz-tick"
                        x={xOf(t)}
                        y={TOP + plotH + 16}
                        textAnchor="middle"
                      >
                        {usd(t)}
                      </text>
                    </g>
                  ))}
                  {showZone ? (
                    <text
                      className="pmk-conv-zone-label"
                      x={W - RIGHT - 6}
                      y={TOP + plotH - trustBands * bandH + 14}
                      textAnchor="end"
                    >
                      Deep and tight: {int(trustedCount)} markets
                    </text>
                  ) : null}
                  <text className="pmk-conv-thin-label" x={LEFT + 6} y={TOP - 8}>
                    Thin and wide: treat with care
                  </text>
                  {/* markets */}
                  {placed.map((d) => (
                    <circle
                      key={d.id}
                      cx={d.px}
                      cy={d.py}
                      r={d.r}
                      className={cx(
                        'pmk-cdot',
                        `is-${d.group}`,
                        d.xBasis === 'volume' && 'is-hollow',
                        hover === d.id && 'is-on',
                      )}
                      onClick={() => onLoad(d.id)}
                      onMouseEnter={() => setHover(d.id)}
                      onMouseLeave={() => setHover(null)}
                    />
                  ))}
                </svg>
              ) : null}
              {hovered ? (
                <div
                  className="pmk-tooltip pmk-hz-tip"
                  style={{
                    left: Math.min(Math.max(hovered.px + 12, LEFT), Math.max(LEFT, W - 250)),
                    top: Math.max(4, hovered.py - 70),
                  }}
                >
                  <p className="pmk-tooltip-q">{hovered.question}</p>
                  <p className="pmk-tooltip-cols pmk-num">
                    <span>
                      <span className="pmk-faint">Prob</span> {pct(hovered.prob)}
                    </span>
                    <span>
                      <span className="pmk-faint">
                        {hovered.xBasis === 'volume' ? 'Vol' : 'Liq'}
                      </span>{' '}
                      {hovered.xBasis === 'volume'
                        ? venueVolume(hovered.rawX, hovered.venue)
                        : usd(hovered.rawX)}
                    </span>
                    <span>
                      <span className="pmk-faint">Spread</span> {spreadText(hovered.spreadPts)}
                    </span>
                  </p>
                </div>
              ) : null}
            </div>
            <p className="pmk-conv-axes pmk-legal">
              <span>Liquidity, log scale (Kalshi: volume)</span>
              <span>Dots are nudged apart within their band; hover for exact values</span>
            </p>
            <button
              type="button"
              className="pmk-link pmk-conv-table-toggle"
              aria-expanded={focusTable}
              onClick={() => setFocusTable((v) => !v)}
            >
              {focusTable ? 'Hide' : 'Show'} the 20 deepest markets as a table
            </button>
            <table className={cx('pmk-conv-table', !focusTable && 'pmk-sr')}>
              <caption className="pmk-sr">
                The 20 markets with the most liquidity in this view
              </caption>
              <thead>
                <tr>
                  <th scope="col">Market</th>
                  <th scope="col">Prob</th>
                  <th scope="col">Liquidity</th>
                  <th scope="col">Spread</th>
                </tr>
              </thead>
              <tbody>
                {top20.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <button type="button" className="pmk-table-q" onClick={() => onLoad(d.id)}>
                        {d.question}
                      </button>
                    </td>
                    <td className="pmk-num">{pct(d.prob)}</td>
                    <td className="pmk-num">{usd(d.rawX)}</td>
                    <td className="pmk-num">{spreadText(d.spreadPts)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <footer className="pmk-foot">
        <span className="pmk-conv-legend pmk-legal">
          {Object.entries(GROUP_LABEL).map(([k, label]) => (
            <span key={k}>
              <span className={cx('pmk-cdot-key', `is-${k}`)} aria-hidden="true" />
              {label}
            </span>
          ))}
          <span>
            <span className="pmk-cdot-key is-hollow" aria-hidden="true" />
            Kalshi: volume on x
          </span>
        </span>
        <span className="pmk-legal">Dot size: {win} volume</span>
      </footer>
    </Card>
  );
}
