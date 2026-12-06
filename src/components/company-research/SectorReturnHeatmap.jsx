'use client';

/**
 * Sector heatmap (US Equities, Sector view), Dec 6 2026: the Stock Market Heatmap's format and
 * design (StockHeatmap.jsx, stock-heatmap.css) for the eleven GICS sectors. One SVG squarified
 * treemap: each tile is a sector priced through its Select Sector SPDR ETF; tile area follows
 * the size of the move over the selected period (as on the company map); colour is the same
 * diverging scale on Ezana emerald (up) and red (down). The same text-only period selector
 * (1D to 1Y) from the same live returns (/api/market/heatmap-returns, one request). Hover dims
 * the rest and opens a readout beside the tile; click opens the sector panel; Space pins the
 * readout; arrow keys walk the tiles from largest to smallest. A sector with no figure for a
 * period is left out of that period, never shown as zero.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { squarify } from '@/lib/charts/squarify';
import {
  HEATMAP_DEFAULT_PERIOD,
  HEATMAP_PERIODS,
  HEATMAP_SECTOR_ETFS,
} from '@/lib/research/heatmap-universe';
import { CANONICAL_TO_DISPLAY } from '@/lib/fmp/sector-performance';
import './stock-heatmap.css';

const GREEN = 'var(--brand-ezana-green)';
const RED = 'var(--negative)';
const GAP = 3;
const TIP_W = 188;
const TIP_GAP = 8;
/* A tile never shrinks below this weight, so a flat sector still shows. */
const MIN_WEIGHT = 1;

/** Diverging fill, as on the company map; sector moves are smaller, so full depth comes sooner. */
const tileFill = (ch) =>
  `color-mix(in srgb, ${ch >= 0 ? GREEN : RED} ${Math.round(Math.min(Math.abs(ch) / 20, 1) * 62 + 14)}%, var(--surface-card, var(--bg-primary)))`;
const ink = (ch) => `color-mix(in oklab, ${ch >= 0 ? GREEN : RED} 70%, var(--text-primary))`;
const fmtSigned = (v, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}%`;

/** A label cut to the tile's width (about 7px a character at the tile's type size). */
const fit = (text, w, px = 7) => {
  const max = Math.floor((w - 16) / px);
  if (max < 3) return '';
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`;
};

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
 * `direction` ('all', 'advancing', 'declining') comes from the research page's filter menu.
 * `onSelectSector(canonical, period)` opens the sector panel at the selected period.
 */
export function SectorReturnHeatmap({ onSelectSector, direction = 'all', header = null }) {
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

  /* [{ sector, name, etf, ch }] for the selected period, live figures only. */
  const rows = useMemo(() => {
    if (!returns) return [];
    return Object.entries(HEATMAP_SECTOR_ETFS)
      .map(([sector, etf]) => ({
        sector,
        etf,
        name: CANONICAL_TO_DISPLAY[sector] || sector,
        ch: returns[etf]?.[period],
      }))
      .filter((r) => typeof r.ch === 'number' && Number.isFinite(r.ch));
  }, [returns, period]);

  const shown = useMemo(
    () =>
      rows
        .filter((r) =>
          direction === 'advancing' ? r.ch > 0 : direction === 'declining' ? r.ch < 0 : true,
        )
        .map((r) => ({ ...r, weight: Math.max(Math.abs(r.ch), MIN_WEIGHT) }))
        .sort((a, b) => b.weight - a.weight),
    [rows, direction],
  );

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

  const tiles = useMemo(
    () =>
      squarify(shown, 0, 0, W, H).map((t) => ({
        x: t.x + GAP / 2,
        y: t.y + GAP / 2,
        w: Math.max(0, t.w - GAP),
        h: Math.max(0, t.h - GAP),
        s: t.it,
      })),
    [shown, W, H],
  );

  /* Keyboard order: largest move first. */
  const order = useMemo(() => [...tiles].sort((a, b) => b.s.weight - a.s.weight), [tiles]);
  const [hover, setHover] = useState(null);
  const [pin, setPin] = useState(null);
  const hot = pin ?? hover;
  const hotTile = tiles.find((t) => t.s.sector === hot) || null;
  const tipRef = useRef(null);
  const [tipH, setTipH] = useState(70);
  useLayoutEffect(() => {
    if (tipRef.current) setTipH(tipRef.current.offsetHeight);
  }, [hot]);
  const tip = hotTile ? place(hotTile, tipH, W, H) : null;
  const open = (sector) => onSelectSector?.(sector, period);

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
        ) : !shown.length ? (
          <p className="crx-filter-empty" role="status">
            {rows.length
              ? `No sectors are ${direction === 'advancing' ? 'advancing' : 'declining'} ${periodMeta.phrase}. Change or reset the filter from the filter menu in the search bar.`
              : `No sector returns are available ${periodMeta.phrase}.`}
          </p>
        ) : (
          <div
            className="shm-box"
            tabIndex={0}
            role="group"
            aria-label="Sector heatmap. Arrow keys read each sector, Enter opens it, Space pins the readout."
            onFocus={() => setHover((h) => h ?? pin ?? order[0]?.s.sector ?? null)}
            onBlur={() => setHover(null)}
            onKeyDown={(e) => {
              const at = order.findIndex((t) => t.s.sector === hot);
              const step =
                e.key === 'ArrowRight' || e.key === 'ArrowDown'
                  ? 1
                  : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                    ? -1
                    : 0;
              if (step) {
                e.preventDefault();
                setPin(null);
                setHover(order[(at + step + order.length) % order.length].s.sector);
              } else if (e.key === 'Enter' && hot) {
                e.preventDefault();
                open(hot);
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
              aria-label={`Sector heatmap, ${tiles.length} sectors, ${tiles.filter((t) => t.s.ch >= 0).length} up ${periodMeta.phrase}`}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') setHover(null);
              }}
            >
              {tiles.map((t, i) => {
                const on = hot === t.s.sector;
                const pinned = pin === t.s.sector;
                const dim = hot !== null && !on;
                const big = t.w > 84 && t.h > 52;
                const mid = !big && t.w > 34 && t.h > 20;
                const name = big ? fit(t.s.name, t.w) : '';
                return (
                  <motion.g
                    key={t.s.sector}
                    className="shm-tile"
                    onPointerEnter={() => {
                      if (!pin) setHover(t.s.sector);
                    }}
                    onClick={() => open(t.s.sector)}
                    initial={{ opacity: reduced ? 1 : 0 }}
                    animate={{ opacity: dim ? 0.45 : 1 }}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : {
                            duration: 0.35,
                            ease: [0.16, 1, 0.3, 1],
                            delay: Math.min(i * 0.03, 0.4),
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
                          {name || t.s.etf}
                        </text>
                        <text x={t.x + 8} y={t.y + 34} className="shm-chg">
                          {fmtSigned(t.s.ch, 1)}
                        </text>
                        <text x={t.x + 8} y={t.y + 48} className="shm-chg shm-etf">
                          {t.s.etf}
                        </text>
                      </>
                    ) : mid ? (
                      <text
                        x={t.x + t.w / 2}
                        y={t.y + t.h / 2 + 3.5}
                        textAnchor="middle"
                        className="shm-sym shm-sym--sm"
                      >
                        {t.s.etf}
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
                  <span className="shm-tip__sym">{hotTile.s.name}</span>
                  <span className="shm-tip__chg" style={{ color: ink(hotTile.s.ch) }}>
                    {fmtSigned(hotTile.s.ch)}
                  </span>
                </div>
                <div className="shm-tip__sub">
                  {hotTile.s.etf} · return {periodMeta.phrase}
                </div>
                <div className="shm-tip__hint">
                  {pin ? 'Pinned · Space to release' : 'Click for sector details'}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

export default SectorReturnHeatmap;
