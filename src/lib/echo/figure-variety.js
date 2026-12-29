/**
 * Fits each published figure to its data (Nov 19 2026; rewritten Dec 28 2026).
 *
 * It used to redraw about half of the swappable figures in another form, picked by a hash of
 * the article's slug, so that pages looked different. The data decides now. A figure is
 * redrawn only when the other form shows every number it did AND the selector
 * (figures/select.js) scores that form higher for the same finding; otherwise the chart its
 * author chose stands. So:
 *   dossier-table whose values share one unit          -> dossier-bars
 *   multi-axis whose series share one unit, over time  -> glow-line (one honest axis)
 *   variable-pie                                       -> donut
 * Slot, label, kicker and source never change, so FIG numbering and the prose beside a figure
 * hold. The result depends only on the article, so server and browser agree.
 * Frozen articles are never touched, and a figure with an `override` is left alone.
 */
import { scoreFigure } from './figures/select';

const FROZEN = new Set(['peter-thiel-worldview-2026']);

const ORDINAL_X =
  /^(q[1-4]|h[12]|fy|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\d{2,4}|'\d{2})/i;

function toGlowFromMultiAxis(b) {
  const cats = b.categories || [];
  const series = (b.series || []).slice(0, 3);
  if (cats.length < 3 || !series.length) return null;
  const units = new Set(series.map((s) => s.unit || ''));
  if (units.size !== 1) return null;
  if (!cats.every((c) => ORDINAL_X.test(String(c).trim()))) return null;
  return {
    ...b,
    type: 'glow-line',
    categories: cats,
    unit: [...units][0],
    series: series.map((s) => ({ label: s.label, values: s.values, dash: s.dash })),
  };
}

function toDonutFromVariablePie(b) {
  const slices = (b.slices || []).filter((s) => s && Number(s.y) > 0);
  if (slices.length < 2) return null;
  return {
    figureLabel: b.figureLabel,
    kicker: b.kicker,
    hint: 'Hover a slice or a name: the middle shows its share and, below it, its magnitude.',
    source: b.source,
    type: 'donut',
    totalLabel: b.yLabel || 'Total',
    slices: slices.map((s) => ({
      label: s.label,
      value: s.y,
      detail: Number.isFinite(s.z) ? `${b.zLabel || 'magnitude'} ${s.z}` : undefined,
    })),
  };
}

/* A dossier table whose anchor metrics are all one kind of number (same
   prefix and unit, e.g. "83%" or "$4.2T") reads as ranked bars. */
const ANCHOR = /^\s*([^\d\s-]*)\s*(-?\d[\d,]*(?:\.\d+)?)\s*([A-Za-z%]{0,3})\s*$/;
function toBarsFromDossier(b) {
  const rows = b.rows || [];
  if (rows.length < 3) return null;
  const parsed = rows.map((r) => ANCHOR.exec(String(r.anchor ?? '')));
  if (parsed.some((m) => !m)) return null;
  const pre = new Set(parsed.map((m) => m[1]));
  const suf = new Set(parsed.map((m) => m[3]));
  if (pre.size !== 1 || suf.size !== 1) return null;
  return {
    ...b,
    type: 'dossier-bars',
    hint: b.hint,
    rows: rows.map((r, i) => ({ ...r, anchorValue: Number(parsed[i][2].replace(/,/g, '')) })),
  };
}

const SWAPS = {
  'dossier-table': [
    toBarsFromDossier,
    (b) => ({
      intent: 'compare-context',
      structure: 'categories',
      items: b.rows.length,
      context: true,
    }),
  ],
  'multi-axis': [
    toGlowFromMultiAxis,
    (b) => ({ intent: 'trend', items: b.series.length, observations: b.categories.length }),
  ],
  'variable-pie': [
    toDonutFromVariablePie,
    (b) => ({ intent: 'composition', items: b.slices.length }),
  ],
};

export function varyFigures(blocks, slug) {
  if (!Array.isArray(blocks) || !slug || FROZEN.has(slug)) return blocks;
  return blocks.map((b) => {
    const swap = b && !b.override && SWAPS[b.type];
    const alt = swap ? swap[0](b) : null;
    if (!alt) return b;
    const spec = swap[1](alt);
    const other = scoreFigure(alt.type, spec);
    /* multi-axis counts categories, not series, so it is scored on its own count. */
    const own = scoreFigure(b.type, { ...spec, items: undefined });
    return other != null && other > (own ?? 0) ? alt : b;
  });
}

/* ── The headline series ─────────────────────────────────────────────────
   One figure may be added: the article's own headline series (globeRail.metric, four or more
   dated points) as a full chart, when the article does not already draw it. The rail beside
   the page shows it only as a small sketch, and phones do not show the rail.

   Until Dec 28 2026 this also added a tally of a matrix, a donut of a flow diagram and a
   donut or ridgeline of a treemap. Each repeated the figure directly above it, so they are
   gone: two figures in one article do not make the same point. */

const FIG_TYPES_SKIP = new Set([
  'paragraph',
  'heading',
  'callout',
  'quote',
  'cta-callout',
  'image',
  'continuing',
  'handover',
  'transformed',
  'stat-grid',
]);
const isFigure = (b) => b && !FIG_TYPES_SKIP.has(b.type);
function railGlow(article, blocks) {
  const m = article?.globeRail?.metric;
  const data = Array.isArray(m?.data) ? m.data.filter((p) => Number.isFinite(p?.y)) : [];
  if (data.length < 4) return null;
  /* Only a series over time reads as a line; a ranked list (Lockheed to
     Comcast) does not. Both ends must read as dates. */
  const TIME =
    /^(?:\d{1,2}\s+)?(?:Q[1-4]\s+)?(?:(?:early|mid|late)[- ]?)?(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s*)?(?:\d{4}(?:[–-]\d{2,4})?E?)?$/i;
  const isTime = (lab) => {
    const t = String(lab || '')
      .split('·')[0]
      .trim();
    return (
      Boolean(t) && /\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(t) && TIME.test(t)
    );
  };
  if (!isTime(m.startLabel) || !isTime(m.endLabel)) return null;
  /* Skip when the same series is already charted in the article. */
  const ys = data.map((p) => p.y);
  const same = (vals) =>
    Array.isArray(vals) &&
    vals.length === ys.length &&
    vals.every((v, k) => Math.abs(Number(v) - ys[k]) < 1e-9);
  const lists = [];
  blocks.forEach((b) => {
    (b?.series || []).forEach((sr) => {
      if (Array.isArray(sr?.data))
        lists.push(sr.data.map((p) => (typeof p === 'object' ? p.y : p)));
      if (Array.isArray(sr?.values)) lists.push(sr.values);
    });
  });
  if (lists.some(same)) return null;
  const first = data[0].x;
  const last = data[data.length - 1].x;
  const end = (label) =>
    String(label || '')
      .split('·')[0]
      .trim();
  const statAt = blocks.findIndex((b) => b?.type === 'stat-grid');
  let at = statAt >= 0 ? statAt + 1 : 1;
  if (blocks[at]?.type === 'paragraph') at += 1;
  return {
    at,
    block: {
      type: 'glow-line',
      /* No number: it sits before FIG. 1, and published numbers never change. */
      figureLabel: 'THE HEADLINE SERIES',
      kicker:
        `${m.title}${m.startLabel && m.endLabel ? ` · ${m.startLabel} TO ${m.endLabel}` : ''}`.toUpperCase(),
      hint: 'The series the article is built on, first reading to latest. Hover for each point.',
      source: m.note ? `As compiled for this article: ${m.note}` : 'As compiled for this article.',
      series: [{ key: 'h', label: m.title, data }],
      xFormat: (x) => (x === first ? end(m.startLabel) : x === last ? end(m.endLabel) : ''),
    },
  };
}

export function enrichFigures(blocks, article) {
  const slug = article?.slug || article?.id;
  if (!Array.isArray(blocks) || !slug || FROZEN.has(slug)) return blocks;
  if (blocks.filter(isFigure).length >= 8) return blocks;
  const add = railGlow(article, blocks);
  if (!add) return blocks;
  const out = [...blocks];
  out.splice(add.at, 0, { ...add.block, derived: true });
  return out;
}
