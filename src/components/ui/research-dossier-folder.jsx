'use client';

/**
 * ResearchDossierFolder: the interactive frosted folder for a Research Dossier.
 *
 * Adapted from the 21st.dev FrostedFolderLookbook (TSX, Tailwind/shadcn
 * assumptions) into this repo's conventions: plain JSX, a scoped CSS file
 * (rdf- prefix), theme tokens instead of literal colours, Bootstrap Icons.
 * The geometry, the spring physics and the opening sequence are kept: the
 * binder clip comes off, the cover swings on its spine, the first deliverables
 * slide out, and closing puts it all back.
 *
 * What changed for real research files:
 *   - the cover is DossierCoverFace (desk, title, numbered contents, status,
 *     count), not a title card;
 *   - the sheets are deliverable cards (type, format, version, status,
 *     contributor), never photographs, never invented numbers;
 *   - only the first four deliverables slide out (a curated set); the full
 *     manifest lives in the page around the folder, so opening the folder is
 *     never the only way to reach a document;
 *   - each exposed sheet is a real button that opens the document viewer and
 *     does not close the folder;
 *   - keyboard: the toggle button opens and closes, focus moves to the first
 *     sheet on open and back to the toggle on close, Escape closes unless a
 *     dialog is on top;
 *   - reduced motion snaps to the end state; low-powered devices skip the
 *     pointer tilt. Authorization is never decided here: the folder only
 *     shows what the page passes in.
 *
 * Mount one per page (the selected dossier). Lists use DossierCoverThumb.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DossierCoverFace } from './research-dossier-cover';
import './research-dossier-folder.css';

/* #region geometry (kept from the reference; pure maths, no DOM) */
const ASPECT = 0.75;
const SPINE = 0.07;
const HINT_H = 30;
const PRINT_RATIO = 1.36;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const PAPER = [
  { dx: 0.05, dy: -0.04, w: 0.9, h: 0.955, r: -1.6 },
  { dx: 0.062, dy: 0.004, w: 0.94, h: 0.93, r: 1.1 },
  { dx: 0.055, dy: 0.036, w: 0.86, h: 0.96, r: -0.5 },
];
const STACK = [
  { dx: -0.02, r: -2.2 },
  { dx: 0.025, r: 1.4 },
  { dx: -0.01, r: -0.8 },
  { dx: 0.015, r: 0.6 },
];
const SPREAD_R = [-3, 1.6, -1.4, 2.8];

function layoutFor(W, H, n) {
  const compact = W < 700;
  const g = compact ? 16 : W < 1100 ? 40 : 56;
  const vp = compact ? 18 : 24;
  const cy = (H - vp - HINT_H) / 2;
  const areaH = cy * 2 - vp * 2;
  const fh = Math.max(
    120,
    Math.round(
      compact
        ? Math.min(areaH / 1.14, (W - g * 2) / 1.1 / ASPECT)
        : Math.min(areaH / 1.18, H * 0.74, (W / 2 - g) / 1.23 / ASPECT),
    ),
  );
  const fw = Math.round(fh * ASPECT);
  const closed = { x: W / 2 - fw / 2, y: cy - fh / 2 };
  const cols = compact ? 2 : Math.max(1, n);
  const rows = Math.ceil(Math.max(1, n) / cols);
  const gap = Math.max(12, Math.round(fw * 0.06));
  const turn = Math.sin(((compact ? 1.5 : 3) * Math.PI) / 180) * (PRINT_RATIO / 2);
  const pw = Math.floor(
    Math.min(
      (W - g * 2 - gap * (cols - 1)) / (cols + turn * 2),
      fw * 0.72,
      compact ? (fh * 1.1 - gap * (rows - 1)) / rows / PRINT_RATIO : fw,
    ),
  );
  const ph = Math.round(pw * PRINT_RATIO);
  const cards = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const inRow = Math.min(cols, n - r * cols);
    cards.push({
      x: W / 2 + (c - (inRow - 1) / 2) * (pw + gap),
      y: cy + (r - (rows - 1) / 2) * (ph + gap),
      r: compact ? SPREAD_R[i % 4] * 0.5 : SPREAD_R[i % 4],
    });
  }
  const bcW = fw * (compact ? 0.24 : 0.27);
  const jaw = { x: closed.x + fw - (bcW * 8) / 120, y: closed.y + fh * 0.415 };
  const hintTop = H - vp - HINT_H;
  const rest = compact
    ? { x: W / 2 + fw * 0.3, y: closed.y + fh + (hintTop - closed.y - fh) * 0.52, r: -16 }
    : { x: jaw.x + fw * 0.43 + bcW * 0.92, y: closed.y + fh * 0.97, r: 18 };
  const via = compact
    ? { x: jaw.x + bcW * 0.55, y: jaw.y + (rest.y - jaw.y) * 0.35 }
    : { x: jaw.x + (rest.x - jaw.x) * 0.85, y: jaw.y };
  return { W, H, compact, g, vp, cy, fw, fh, closed, pw, ph, gap, cards, n, bcW, jaw, rest, via };
}

function restState(n, open) {
  const v = open ? 1 : 0;
  return {
    cover: v,
    vc: 0,
    clip: v,
    vk: 0,
    prints: Array.from({ length: n }, () => v),
    vp: Array.from({ length: n }, () => 0),
  };
}

function step(S, open, ms) {
  const n = S.prints.length;
  let left = Math.min(ms, 100) / 1000;
  while (left > 1e-6) {
    const dt = Math.min(left, 0.008);
    left -= dt;
    const clipTo = open || S.cover > 0.02 ? 1 : 0;
    S.vk += ((clipTo - S.clip) * 110 - S.vk * 19) * dt;
    S.clip += S.vk * dt;
    let home = true;
    for (let i = 0; i < n; i++) if (S.prints[i] > 0.06) home = false;
    const coverTo = open ? (S.clip > 0.4 || S.cover > 0.001 ? 1.07 : -0.07) : home ? -0.07 : 1.07;
    S.vc += ((coverTo - S.cover) * 22 - S.vc * 5.4) * dt;
    S.cover += S.vc * dt;
    if (S.cover > 1) {
      S.cover = 1;
      S.vc = S.vc > 0.3 ? -S.vc * 0.3 : 0;
    } else if (S.cover < 0) {
      S.cover = 0;
      S.vc = S.vc < -0.3 ? -S.vc * 0.24 : 0;
    }
    for (let i = 0; i < n; i++) {
      const p = S.prints[i];
      const to = open
        ? (S.cover > 0.56 && (i === n - 1 || S.prints[i + 1] > 0.2)) || p > 0.02
          ? 1
          : 0
        : i === 0 || S.prints[i - 1] < 0.8 || p < 0.98
          ? 0
          : 1;
      S.vp[i] += ((to - p) * 90 - S.vp[i] * 15.5) * dt;
      S.prints[i] = p + S.vp[i] * dt;
    }
  }
  const goal = open ? 1 : 0;
  let still =
    Math.abs(S.clip - goal) < 0.002 && Math.abs(S.vk) < 0.02 && S.cover === goal && S.vc === 0;
  for (let i = 0; i < n; i++)
    if (Math.abs(S.prints[i] - goal) > 0.002 || Math.abs(S.vp[i]) > 0.02) still = false;
  if (still) {
    S.clip = goal;
    S.vk = 0;
    for (let i = 0; i < n; i++) {
      S.prints[i] = goal;
      S.vp[i] = 0;
    }
  }
  return still;
}

function pose(L, S, lift) {
  const angle = clamp01(S.cover) * 180;
  const cos = Math.cos((angle * Math.PI) / 180);
  const leftEdge = L.compact ? 0 : Math.min(0, SPINE * L.fw + (1 - SPINE) * L.fw * cos);
  const bx = L.W / 2 - (leftEdge + L.fw) / 2;
  const by = L.closed.y;
  const prints = [];
  for (let i = 0; i < L.n; i++) {
    const k = STACK[i % 4];
    const p = S.prints[i];
    const pc = clamp01(p);
    const hx = bx + L.fw * (0.535 + k.dx);
    const hy =
      by +
      L.fh * (0.04 + i * 0.012) +
      L.ph / 2 -
      lift * (1 - clamp01(S.cover * 6)) * (0.06 + 0.012 * i) * L.fh;
    const c = L.cards[i];
    const swing = Math.max(-5, Math.min(5, S.vp[i] * 1.5)) * (c.x < hx ? 1 : -1);
    prints.push({
      x: hx + (c.x - hx) * p,
      y: hy + (c.y - hy) * p,
      r: k.r + (c.r - k.r) * p + swing * Math.sin(pc * Math.PI),
      p,
    });
  }
  const u = Math.max(0, Math.min(1.02, S.clip));
  const jx = (1 - u) * (1 - u) * L.jaw.x + 2 * (1 - u) * u * L.via.x + u * u * L.rest.x;
  const jy = (1 - u) * (1 - u) * L.jaw.y + 2 * (1 - u) * u * L.via.y + u * u * L.rest.y;
  return {
    bx,
    by,
    angle,
    front: angle < 90,
    flash: Math.sin((angle * Math.PI) / 180) * 0.2,
    clip: { x: jx, y: jy, r: L.rest.r * u },
    prints,
  };
}
/* #endregion */

function lowPower() {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency || 8;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  return cores <= 4 || saveData;
}

/** A dialog (document viewer, form) is on top: Escape belongs to it. */
function dialogOpen() {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
}

/**
 * @param {object} props
 * @param {object} props.cover   coverModel() output
 * @param {Array}  props.sheets  up to four { id, title, typeLabel, icon, format, version, status, statusTone, updated, contributor }
 * @param {(sheet) => void} props.onOpenSheet
 * @param {() => void} [props.onShowAll]  "+N more" on the cover
 */
export function ResearchDossierFolder({
  cover,
  sheets = [],
  onOpenSheet,
  onShowAll,
  openLabel = 'Open dossier',
  closeLabel = 'Close dossier',
  height = '540px',
  defaultOpen = false,
  onOpenChange,
  className = '',
  label,
}) {
  const list = useMemo(() => (sheets || []).slice(0, 4), [sheets]);
  const n = list.length;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [open, setOpen] = useState(defaultOpen);
  const [L, setL] = useState(null);

  const rootRef = useRef(null);
  const shellRef = useRef(null);
  const coverRef = useRef(null);
  const faceRef = useRef(null);
  const bclipRef = useRef(null);
  const hintRef = useRef(null);
  const sheetRefs = useRef([]);
  const gradRef = useRef(null);
  const glossRef = useRef(null);
  const m = useRef({
    L: null,
    S: restState(n, defaultOpen),
    open: defaultOpen,
    raf: 0,
    last: 0,
    reduced: false,
    lite: false,
    mx: 0,
    my: 0,
    tx: 0,
    ty: 0,
    vx: 0,
    vy: 0,
    hover: 0,
    lift: 0,
    vl: 0,
  });

  const paint = useCallback(() => {
    const s = m.current;
    const lay = s.L;
    const shell = shellRef.current;
    const coverEl = coverRef.current;
    if (!lay || !shell || !coverEl) return;
    const P = pose(lay, s.S, s.lift);
    const amp = 10 - 7.5 * (P.angle / 180);
    shell.style.transformOrigin = `${(lay.W / 2 - P.bx).toFixed(1)}px ${(lay.cy - P.by).toFixed(1)}px`;
    shell.style.transform = `translate3d(${P.bx.toFixed(2)}px,${P.by.toFixed(2)}px,0) rotateX(${(-s.ty * amp).toFixed(3)}deg) rotateY(${(s.tx * amp).toFixed(3)}deg)`;
    shell.style.setProperty('--rdf-lx', `${(50 + s.tx * 40).toFixed(1)}%`);
    shell.style.setProperty('--rdf-ly', `${(38 + s.ty * 34).toFixed(1)}%`);
    shell.style.setProperty('--rdf-fl', P.flash.toFixed(3));
    coverEl.style.transform = `rotateY(${(-P.angle).toFixed(2)}deg)`;
    if (faceRef.current) faceRef.current.style.opacity = P.front ? '1' : '0';
    for (let i = 0; i < P.prints.length; i++) {
      const el = sheetRefs.current[i];
      if (!el) continue;
      const q = P.prints[i];
      const deep = (1 - Math.max(0, Math.min(1, q.p))) * lay.fw * 0.007 * (1 + i * 0.2);
      el.style.transform = `translate3d(${(q.x - lay.pw / 2 - P.bx - s.tx * deep).toFixed(2)}px,${(q.y - lay.ph / 2 - P.by - s.ty * deep).toFixed(2)}px,0) rotate(${q.r.toFixed(3)}deg)`;
      el.style.zIndex = P.front ? '2' : '6';
    }
    const bc = bclipRef.current;
    if (bc)
      bc.style.transform = `translate3d(${(P.clip.x - lay.jaw.x - (P.bx - lay.closed.x)).toFixed(2)}px,${(P.clip.y - lay.jaw.y).toFixed(2)}px,0) rotate(${P.clip.r.toFixed(2)}deg)`;
    if (gradRef.current)
      gradRef.current.setAttribute(
        'gradientTransform',
        `rotate(${(18 + s.tx * 50 + s.ty * 24).toFixed(1)} .5 .5)`,
      );
    if (glossRef.current) glossRef.current.setAttribute('x', (86 + s.tx * 9).toFixed(1));
  }, []);

  const kick = useCallback(() => {
    const s = m.current;
    if (s.raf) return;
    s.last = 0;
    const tick = () => {
      const now = performance.now();
      const dt = s.last ? Math.min(100, now - s.last) : 16;
      s.last = now;
      let still = true;
      if (s.reduced) {
        s.S = restState(s.S.prints.length, s.open);
        s.tx = s.ty = s.vx = s.vy = s.lift = s.vl = 0;
      } else {
        still = step(s.S, s.open, dt);
        let left = dt / 1000;
        while (left > 1e-6) {
          const h = Math.min(left, 0.008);
          left -= h;
          s.vx += ((s.mx - s.tx) * 70 - s.vx * 11.5) * h;
          s.tx += s.vx * h;
          s.vy += ((s.my - s.ty) * 70 - s.vy * 11.5) * h;
          s.ty += s.vy * h;
          s.vl += ((s.hover - s.lift) * 150 - s.vl * 14) * h;
          s.lift += s.vl * h;
        }
        if (
          Math.abs(s.mx - s.tx) > 0.002 ||
          Math.abs(s.my - s.ty) > 0.002 ||
          Math.abs(s.vx) > 0.01 ||
          Math.abs(s.vy) > 0.01
        )
          still = false;
        if (Math.abs(s.hover - s.lift) > 0.003 || Math.abs(s.vl) > 0.01) still = false;
      }
      paint();
      s.raf = still ? 0 : requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  }, [paint]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    m.current.reduced = mq.matches;
    m.current.lite = lowPower();
    const onMq = () => {
      m.current.reduced = mq.matches;
      kick();
    };
    mq.addEventListener('change', onMq);
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      if (r.width < 10 || r.height < 10) return;
      const lay = layoutFor(r.width, r.height, n);
      m.current.L = lay;
      if (m.current.S.prints.length !== n) m.current.S = restState(n, m.current.open);
      setL(lay);
    });
    ro.observe(el);
    const state = m.current;
    return () => {
      ro.disconnect();
      mq.removeEventListener('change', onMq);
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    };
  }, [n, kick]);

  useLayoutEffect(() => {
    paint();
  }, [L, paint]);

  const toggle = useCallback(
    (next, { viaKeyboard = false } = {}) => {
      const s = m.current;
      const to = next === undefined ? !s.open : next;
      if (to === s.open) return;
      s.open = to;
      if (to) s.hover = 0;
      setOpen(to);
      if (onOpenChange) onOpenChange(to);
      kick();
      if (viaKeyboard || to === false) {
        // Focus follows the content: the first sheet on open, the toggle on close.
        setTimeout(
          () => {
            if (to) sheetRefs.current[0]?.querySelector('button')?.focus();
            else if (rootRef.current?.contains(document.activeElement) || viaKeyboard)
              hintRef.current?.focus();
          },
          s.reduced ? 0 : 520,
        );
      }
    },
    [kick, onOpenChange],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || dialogOpen()) return;
      toggle(false, { viaKeyboard: true });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, toggle]);

  const onPointerMove = (e) => {
    const s = m.current;
    if (e.pointerType !== 'mouse' || s.reduced || s.lite) return;
    const r = e.currentTarget.getBoundingClientRect();
    s.mx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    s.my = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    kick();
  };
  const onPointerLeave = () => {
    const s = m.current;
    s.mx = s.my = 0;
    s.hover = 0;
    kick();
  };
  const onHover = (v) => (e) => {
    const s = m.current;
    if (e.pointerType !== 'mouse' || s.reduced) return;
    s.hover = s.open ? 0 : v;
    kick();
  };

  const fw = L ? L.fw : 0;
  const fh = L ? L.fh : 0;
  const pw = L ? L.pw : 0;
  const vars = {
    '--rdf-fs': `${(L ? Math.max(10, Math.min(13, fw * 0.04)) : 11).toFixed(2)}px`,
    '--rdf-c': `${(L ? Math.max(10.5, Math.min(13, pw * 0.058)) : 11).toFixed(2)}px`,
    '--rdf-m': `${L ? Math.max(8, Math.round(pw * 0.06)) : 10}px`,
    '--rdf-lx': '50%',
    '--rdf-ly': '38%',
    '--rdf-fl': '0',
  };
  const pcH = fh * 0.17;
  const bcW = L ? L.bcW : 0;
  const heading = label || cover?.title || 'Research dossier';

  return (
    <div
      ref={rootRef}
      className={`rdf-root${open ? ' rdf-open' : ''}${className ? ` ${className}` : ''}`}
      style={{ ...vars, height, minHeight: height }}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      role="region"
      aria-label={`${heading}: folder view`}
    >
      <div className="rdf-glow" aria-hidden="true" />
      <div className="rdf-rig" style={{ visibility: L ? 'visible' : 'hidden' }}>
        <div
          ref={shellRef}
          className="rdf-shell"
          style={{ width: fw, height: fh }}
          onClick={() => {
            if (!m.current.open) toggle(true);
          }}
          onPointerEnter={onHover(1)}
          onPointerLeave={onHover(0)}
        >
          <div className="rdf-back" aria-hidden="true" />
          {L && !L.compact ? <div className="rdf-tab" aria-hidden="true" /> : null}
          {PAPER.map((k, i) => (
            <div
              key={i}
              className={`rdf-paper${i === PAPER.length - 1 ? ' rdf-ruled' : ''}`}
              aria-hidden="true"
              style={{
                left: `${((0.5 + k.dx - k.w / 2) * 100).toFixed(2)}%`,
                top: `${((0.5 + k.dy - k.h / 2) * 100).toFixed(2)}%`,
                width: `${(k.w * 100).toFixed(2)}%`,
                height: `${(k.h * 100).toFixed(2)}%`,
                transform: `rotate(${k.r}deg)`,
              }}
            />
          ))}
          {list.map((sh, i) => (
            <div
              key={sh.id}
              ref={(el) => {
                sheetRefs.current[i] = el;
              }}
              className="rdf-sheet"
              style={{ width: pw, height: L ? L.ph : 0 }}
              aria-hidden={!open}
              onClick={(e) => {
                if (m.current.open) e.stopPropagation();
              }}
            >
              <button
                type="button"
                className="rdf-in"
                tabIndex={open ? 0 : -1}
                disabled={!open}
                aria-label={`Open ${sh.title} (${sh.typeLabel}, ${sh.format})`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (m.current.open && onOpenSheet) onOpenSheet(sh);
                }}
              >
                <span className="rdf-doc">
                  <span className="rdf-doc__top">
                    <span className="rdf-doc__type">{sh.typeLabel}</span>
                    <span className="rdf-doc__fmt">{sh.format}</span>
                  </span>
                  <i
                    className={`bi ${sh.icon || 'bi-file-earmark'} rdf-doc__icon`}
                    aria-hidden="true"
                  />
                  <span className="rdf-doc__rule" aria-hidden="true" />
                  <span className="rdf-doc__rule rdf-doc__rule--short" aria-hidden="true" />
                </span>
                <span className="rdf-cap">
                  <span className="rdf-name">{sh.title}</span>
                  <span className="rdf-meta">
                    {[sh.version ? `v${sh.version}` : null, sh.updated].filter(Boolean).join(' · ')}
                  </span>
                  <span className="rdf-meta">
                    <span className={`rdf-st rdf-st--${sh.statusTone || 'muted'}`}>
                      {sh.status}
                    </span>
                    {sh.contributor ? ` · ${sh.contributor}` : ''}
                  </span>
                </span>
              </button>
            </div>
          ))}
          <div
            ref={coverRef}
            className="rdf-cover"
            style={{ left: `${SPINE * 100}%`, transformOrigin: '0 50%' }}
          >
            <div className="rdf-sheen" aria-hidden="true" />
            <div ref={faceRef} className="rdf-face">
              <DossierCoverFace cover={cover} onShowAll={onShowAll} />
              <svg
                className="rdf-pclip"
                viewBox="0 0 24 94"
                width={pcH * (24 / 94)}
                height={pcH}
                style={{ top: -pcH * 0.13 }}
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    ref={gradRef}
                    id={`${uid}p`}
                    x1="0"
                    y1="0"
                    x2="1"
                    y2="0"
                    gradientTransform="rotate(18 .5 .5)"
                  >
                    <stop offset="0" stopColor="var(--rdf-metal-1)" />
                    <stop offset=".3" stopColor="var(--rdf-metal-hi)" />
                    <stop offset=".5" stopColor="var(--rdf-metal-2)" />
                    <stop offset=".72" stopColor="var(--rdf-metal-hi)" />
                    <stop offset="1" stopColor="var(--rdf-metal-3)" />
                  </linearGradient>
                </defs>
                <path
                  d="M9 26V72a4.5 4.5 0 0 0 9 0V12a8 8 0 0 0-16 0V80a10 10 0 0 0 20 0V30"
                  fill="none"
                  stroke={`url(#${uid}p)`}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
          <div className="rdf-spine" style={{ width: `${SPINE * 100}%` }} aria-hidden="true" />
          <svg
            ref={bclipRef}
            className="rdf-bclip"
            viewBox="0 0 120 64"
            width={bcW}
            height={bcW * (64 / 120)}
            style={{
              marginLeft: fw - bcW * (104 / 120),
              marginTop: fh * 0.415 - bcW * (32 / 120),
              transformOrigin: '80% 50%',
            }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`${uid}w`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--rdf-metal-hi)" />
                <stop offset=".5" stopColor="var(--rdf-metal-2)" />
                <stop offset="1" stopColor="var(--rdf-metal-hi)" />
              </linearGradient>
              <linearGradient id={`${uid}b`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="var(--rdf-clip-1)" />
                <stop offset=".35" stopColor="var(--rdf-clip-2)" />
                <stop offset="1" stopColor="var(--rdf-clip-3)" />
              </linearGradient>
              <linearGradient id={`${uid}g`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="var(--rdf-metal-hi)" stopOpacity="0" />
                <stop offset=".5" stopColor="var(--rdf-metal-hi)" stopOpacity=".5" />
                <stop offset="1" stopColor="var(--rdf-metal-hi)" stopOpacity="0" />
              </linearGradient>
              <clipPath id={`${uid}k`}>
                <path d="M76 5h30a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H76z" />
              </clipPath>
            </defs>
            <path
              d="M80 15C60 19 46 27 31 23.5a9 9 0 1 0 0 17C46 37 60 45 80 49"
              fill="none"
              stroke={`url(#${uid}w)`}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path d="M76 5h30a5 5 0 0 1 5 5v44a5 5 0 0 1-5 5H76z" fill={`url(#${uid}b)`} />
            <g clipPath={`url(#${uid}k)`}>
              <rect ref={glossRef} x="86" y="5" width="9" height="54" fill={`url(#${uid}g)`} />
            </g>
            <path d="M76 5v54" stroke="var(--rdf-clip-edge)" strokeWidth="1.4" />
          </svg>
        </div>
      </div>
      <button
        ref={hintRef}
        type="button"
        className="rdf-hint"
        style={{ bottom: L ? L.vp : 18, height: HINT_H }}
        aria-expanded={open}
        onClick={(e) => toggle(undefined, { viaKeyboard: e.detail === 0 })}
      >
        <i aria-hidden="true" />
        {open ? closeLabel : openLabel}
        {n === 0 ? <span className="rdf-hint__note"> (no deliverables to preview)</span> : null}
      </button>
    </div>
  );
}

export default ResearchDossierFolder;
