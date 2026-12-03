'use client';

/**
 * Stock market heatmap (US Equities), Nov 19, 2026 redesign after the
 * 21st.dev "market heatmap": one SVG squarified treemap. Sectors are laid out
 * first, each with a label strip, then each sector's tickers inside it. Tile
 * area follows the size basis (absolute return over the selected period);
 * colour is a diverging scale on Ezana emerald (up) and red (down), deeper
 * for bigger moves. Hover dims the rest of the map and opens a readout parked
 * beside the tile, never on top of it. Click opens the stock; Space pins the
 * readout; arrow keys walk the tiles from largest to smallest.
 *
 * Nov 30, 2026: live returns for every period (1D, 1W, 1M, 3M, 6M, YTD, 1Y)
 * from /api/market/heatmap-returns, one request, with a text-only period
 * selector top right; the hard-coded YTD figures, the count line and the
 * Down/Up legend are gone. A stock with no figure for a period is left out
 * of that period rather than shown as zero.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { filterHeatmap } from '@/lib/research/research-filters';
import { squarify } from '@/lib/charts/squarify';
import {
  HEATMAP_DEFAULT_PERIOD,
  HEATMAP_PERIODS,
  HEATMAP_UNIVERSE,
} from '@/lib/research/heatmap-universe';
import './stock-heatmap.css';

/* ── Layout ──────────────────────────────────────────────────────────── */

const GREEN = 'var(--brand-ezana-green)';
const RED = 'var(--negative)';
const LABEL_H = 20;
const GAP = 3;
const TIP_W = 168;
const TIP_GAP = 8;
/* A tile never shrinks below this weight, so a flat stock still shows. */
const MIN_WEIGHT = 2;

/** Diverging fill: the hue says direction, its strength says size. */
const tileFill = (ch) =>
  `color-mix(in srgb, ${ch >= 0 ? GREEN : RED} ${Math.round(Math.min(Math.abs(ch) / 40, 1) * 62 + 14)}%, var(--surface-card, var(--bg-primary)))`;
const ink = (ch) => `color-mix(in oklab, ${ch >= 0 ? GREEN : RED} 70%, var(--text-primary))`;
const fmtSigned = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}%`;

/** Park the readout beside the tile: above, below, right, left, else a corner. */
function place(t, h, W, H) {
  const cx = Math.max(0, Math.min(W - TIP_W, t.x + t.w / 2 - TIP_W / 2));
  const cy = Math.max(0, Math.min(H - h, t.y + t.h / 2 - h / 2));
  const above = t.y - TIP_GAP - h;
  if (above >= 0) return { left: cx, top: above };
  const below = t.y + t.h + TIP_GAP;
  if (below + h <= H) return { left: cx, top: below };
  const right = t.x + t.w + TIP_GAP;
  if (right + TIP_W <= W) return { left: right, top: cy };
  const left = t.x - TIP_GAP - TIP_W;
  if (left >= 0) return { left, top: cy };
  return { left: t.x < W / 2 ? W - TIP_W : 0, top: t.y < H / 2 ? H - h : 0 };
}

/**
 * `sectors` (names, empty for all) and `movers` ('all', 'gainers' or
 * 'decliners') come from the research page's filter menu.
 */
/* Dec 3 2026: `header` (the card's icon, title and caption) renders in the same row as the
   period selector, so the caption's last line and the selector text share one baseline. */
export function StockHeatmap({ onSelectStock, sectors = [], movers = 'all', header = null }) {
  const reduced = useReducedMotion();
  const [period, setPeriod] = useState(HEATMAP_DEFAULT_PERIOD);
  const [returns, setReturns] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    setReturns(null);
    fetch('/api/market/heatmap-returns', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setReturns(d?.returns || {}))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const periodMeta = HEATMAP_PERIODS.find((p) => p.id === period) || HEATMAP_PERIODS[0];

  /* { sector: [{ t, ch }] } for the selected period, live figures only. */
  const sectorData = useMemo(() => {
    if (!returns) return {};
    const out = {};
    for (const [sector, tickers] of Object.entries(HEATMAP_UNIVERSE)) {
      const rows = tickers
        .map((t) => ({ t, ch: returns[t]?.[period] }))
        .filter((r) => typeof r.ch === 'number' && Number.isFinite(r.ch));
      if (rows.length) out[sector] = rows;
    }
    return out;
  }, [returns, period]);
  const stageRef = useRef(null);
  const [W, setW] = useState(900);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = Math.round(Math.max(360, Math.min(560, W * (W < 640 ? 1.1 : 0.5))));

  const groups = useMemo(
    () =>
      Object.entries(filterHeatmap(sectorData, { sectors, movers })).map(([sector, stocks]) => {
        const items = stocks
          .map((st) => ({ ...st, sector, weight: Math.max(Math.abs(st.ch), MIN_WEIGHT) }))
          .sort((a, b) => b.weight - a.weight);
        return { sector, items, weight: items.reduce((a, it) => a + it.weight, 0) };
      }),
    [sectorData, sectors, movers],
  );

  const { tiles, labels } = useMemo(() => {
    const sectorRects = squarify(
      [...groups].sort((a, b) => b.weight - a.weight),
      0,
      0,
      W,
      H,
    );
    const outTiles = [];
    const outLabels = [];
    sectorRects.forEach((r) => {
      const g = r.it;
      const inner = { x: r.x + GAP / 2, y: r.y + GAP / 2, w: r.w - GAP, h: r.h - GAP };
      const showLabel = inner.h > LABEL_H + 24 && inner.w > 48;
      if (showLabel) outLabels.push({ sector: g.sector, x: inner.x, y: inner.y, w: inner.w });
      const top = showLabel ? LABEL_H : 0;
      squarify(g.items, inner.x, inner.y + top, inner.w, inner.h - top).forEach((t) =>
        outTiles.push({ x: t.x, y: t.y, w: t.w, h: t.h, s: t.it }),
      );
    });
    return { tiles: outTiles, labels: outLabels };
  }, [groups, W, H]);

  /* Keyboard order: largest move first. */
  const order = useMemo(() => [...tiles].sort((a, b) => b.s.weight - a.s.weight), [tiles]);
  const [hover, setHover] = useState(null);
  const [pin, setPin] = useState(null);
  const hot = pin ?? hover;
  const hotTile = tiles.find((t) => t.s.t === hot) || null;
  const tipRef = useRef(null);
  const [tipH, setTipH] = useState(70);
  useLayoutEffect(() => {
    if (tipRef.current) setTipH(tipRef.current.offsetHeight);
  }, [hot]);
  const tip = hotTile ? place(hotTile, tipH, W, H) : null;

  return (
    <div className="heatmap-container shm">
      <div className={`shm-bar${header ? ' shm-bar--head' : ''}`}>
        {header}
        <div className="shm-periods" role="group" aria-label="Return period">
          {HEATMAP_PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`shm-period${p.id === period ? ' is-on' : ''}`}
              aria-pressed={p.id === period}
              onClick={() => {
                setPin(null);
                setHover(null);
                setPeriod(p.id);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div ref={stageRef} className="shm-stage">
        {failed ? (
          <div className="shm-state" role="alert" style={{ height: H }}>
            <p>Returns are not available right now.</p>
            <button type="button" className="shm-retry" onClick={load}>
              Retry
            </button>
          </div>
        ) : !returns ? (
          <div
            className="shm-skel"
            aria-busy="true"
            aria-label="Loading returns"
            style={{ height: H }}
          />
        ) : !groups.length ? (
          <p className="crx-filter-empty" role="status">
            {Object.keys(sectorData).length
              ? 'No stocks match these filters. Change or reset them from the filter menu in the search bar.'
              : `No returns are available ${periodMeta.phrase}.`}
          </p>
        ) : (
          <div
            className="shm-box"
            tabIndex={0}
            role="group"
            aria-label="Stock market heatmap. Arrow keys read each stock, Enter opens it, Space pins the readout."
            onFocus={() => setHover((h) => h ?? pin ?? order[0]?.s.t ?? null)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              const at = order.findIndex((t) => t.s.t === hot);
              const step =
                e.key === 'ArrowRight' || e.key === 'ArrowDown'
                  ? 1
                  : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                    ? -1
                    : 0;
              if (step) {
                e.preventDefault();
                setPin(null);
                setHover(order[(at + step + order.length) % order.length].s.t);
              } else if (e.key === 'Enter' && hot) {
                e.preventDefault();
                onSelectStock?.(hot);
              } else if (e.key === ' ' && hot) {
                e.preventDefault();
                setPin((p) => (p === hot ? null : hot));
              } else if (e.key === 'Escape') {
                setPin(null);
                setHover(null);
              }
            }}
          >
            <svg
              className="shm-svg"
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={`Stock market heatmap, ${tiles.length} stocks, ${tiles.filter((t) => t.s.ch >= 0).length} up ${periodMeta.phrase}`}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setHover(null);
              }}
            >
              {labels.map((l) => (
                <text key={l.sector} x={l.x + 4} y={l.y + 13} className="shm-sector">
                  {l.sector.toUpperCase()}
                </text>
              ))}
              {tiles.map((t, i) => {
                const on = hot === t.s.t;
                const pinned = pin === t.s.t;
                const dim = hot !== null && !on;
                const big = t.w > 58 && t.h > 36;
                const mid = !big && t.w > 30 && t.h > 18;
                return (
                  <motion.g
                    key={`${t.s.sector}-${t.s.t}`}
                    className="shm-tile"
                    onPointerEnter={() => {
                      if (!pin) setHover(t.s.t);
                    }}
                    onClick={() => onSelectStock?.(t.s.t)}
                    initial={{ opacity: reduced ? 1 : 0 }}
                    animate={{ opacity: dim ? 0.45 : 1 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : {
                            duration: 0.35,
                            ease: [0.16, 1, 0.3, 1],
                            delay: Math.min(i * 0.012, 0.5),
                          }
                    }
                  >
                    <rect
                      x={t.x + 0.5}
                      y={t.y + 0.5}
                      width={Math.max(0, t.w - 1)}
                      height={Math.max(0, t.h - 1)}
                      rx={4}
                      fill={tileFill(t.s.ch)}
                      stroke={
                        on
                          ? t.s.ch >= 0
                            ? GREEN
                            : RED
                          : 'color-mix(in srgb, var(--text-primary) 10%, transparent)'
                      }
                      strokeWidth={pinned ? 2 : on ? 1.5 : 1}
                      strokeDasharray={pinned ? '3 2' : undefined}
                    />
                    {big ? (
                      <>
                        <text x={t.x + 8} y={t.y + 19} className="shm-sym">
                          {t.s.t}
                        </text>
                        <text x={t.x + 8} y={t.y + 33} className="shm-chg">
                          {fmtSigned(t.s.ch, 1)}
                        </text>
                      </>
                    ) : mid ? (
                      <text
                        x={t.x + t.w / 2}
                        y={t.y + t.h / 2 + 3.5}
                        textAnchor="middle"
                        className="shm-sym shm-sym--sm"
                      >
                        {t.s.t}
                      </text>
                    ) : null}
                  </motion.g>
                );
              })}
            </svg>

            {hotTile && tip ? (
              <div
                ref={tipRef}
                role="status"
                className="shm-tip"
                style={{ width: TIP_W, left: tip.left, top: tip.top }}
              >
                <div className="shm-tip__row">
                  <span className="shm-tip__sym">{hotTile.s.t}</span>
                  <span className="shm-tip__chg" style={{ color: ink(hotTile.s.ch) }}>
                    {fmtSigned(hotTile.s.ch)}
                  </span>
                </div>
                <div className="shm-tip__sub">
                  {hotTile.s.sector} · return {periodMeta.phrase}
                </div>
                <div className="shm-tip__hint">
                  {pin ? 'Pinned · Space to release' : 'Click to open'}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

export default StockHeatmap;
