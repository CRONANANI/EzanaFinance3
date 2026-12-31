/**
 * Sonar 6.7 refinement (Nov 29 2026): height-aware bento packing for the dashboard.
 *
 * Cards stay in reading order (no reordering, no masonry, no measurement after render, so
 * the layout is identical for identical inputs and never shifts). Widths follow the same
 * rules as packDetailRows: preferred span when it fits, shrink to the minimum to share a row,
 * spare columns handed to the row's cards. Heights add three deliberate rules:
 *
 *   1. Stack. A tall card followed by two short cards that both fit the remaining columns
 *      becomes a two-row group: the tall card spans both rows, the short cards sit one above
 *      the other beside it (CSS grid-row: span 2; DOM order is the reading order).
 *   2. Natural height. A card much shorter than the tallest card in its row keeps its own
 *      height (align-self: start) instead of stretching into a mostly empty panel.
 *   3. No pairing of extremes. A card more than three times taller than the row it would
 *      join starts its own row instead.
 *
 * Heights are estimates from the card type and its data (estimateHeight), not measurements:
 * they only decide grouping. Stacks apply to the 12-column layout; the 6-column and single
 * column layouts keep plain rows (the CSS resets the row span there).
 *
 * Pure. Unit-tested in scripts/check-sonar-6-7.mjs.
 */

/* Cards whose estimated heights differ by more than this do not stretch to match. */
export const NATURAL_RATIO = 1.6;
/* A card this many times taller than its would-be row starts a new row. */
export const SPLIT_RATIO = 3;
/* Two stacked cards (plus the row gap) may total up to this share of the tall card. */
export const STACK_FILL = 1.15;
/* The space between two rows of the board (--sonar-row-gap). */
const GAP = 40;

/* Estimated content heights (px) by card type and visual representation. */
const TYPE_H = {
  desk_summary: 420,
  lead: 60,
  composition_result: 420,
  ranking_snapshot: 260,
  valuation_snapshot: 260,
  kpi_strip: 96,
  activity: 360,
  findings: 460,
  research_team: 420,
  valuation_model: 1600,
  unavailable: 80,
  methodology: 160,
  sources: 120,
  gaps: 100,
};
const REP_H = {
  time_series: 340,
  candlestick: 380,
  ranking: 320,
  table: 300,
  composition: 260,
  matrix: 340,
  events: 300,
  activity: 300,
  metric: 120,
  distribution: 300,
  scatter: 320,
  sensitivity: 340,
  waterfall: 320,
  securities: 300,
  relative: 340,
  spark_table: 300,
  mirrored: 320,
  calendar: 260,
};

/** Estimated height of a selected card (a candidate may carry its own estHeight). */
export function estimateHeight(c, partH = null) {
  if (Number.isFinite(c?.estHeight)) return c.estHeight;
  if (Number.isFinite(partH)) return partH;
  if (c?.type === 'kpi_strip') {
    const n = Number.isInteger(c.tiles) ? c.tiles : 2;
    return c.layout === 'side' ? 24 + n * 96 : 96;
  }
  if (c?.type === 'visual') {
    const rows = (c.vis?.rows || []).length;
    if (c.rep === 'ranking' && rows) return 160 + 28 * Math.min(rows, 10);
    if (c.rep === 'table' && rows) return 110 + 34 * Math.min(rows, 12);
    if (c.componentId === 'price-technical') return 560;
    return REP_H[c.rep] || 320;
  }
  return TYPE_H[c?.type] || 300;
}

/**
 * items: [{ id, span, min, h }] in reading order (span/min in twelfths)
 * -> [{ id, span, row, rowSpan, natural }] in the same order
 */
export function packBento(items, cols = 12) {
  const list = (items || []).filter((s) => s && s.id);
  const out = new Map();
  let row = [];
  let used = 0;
  let rowNo = 0;
  const maxH = () => Math.max(0, ...row.map((r) => r.h));
  const close = () => {
    if (!row.length) return;
    let spare = cols - used;
    const order = [...row].sort((a, b) => b.span - a.span);
    for (let k = 0; spare > 0; k += 1) {
      order[k % order.length].span += 1;
      spare -= 1;
    }
    const tallest = maxH();
    for (const r of row)
      out.set(r.id, {
        id: r.id,
        span: r.span,
        row: rowNo,
        rowSpan: 1,
        natural: row.length > 1 && r.h > 0 && tallest / r.h > NATURAL_RATIO,
      });
    rowNo += 1;
    row = [];
    used = 0;
  };
  for (let i = 0; i < list.length; i += 1) {
    const s = list[i];
    const span = Math.max(1, Math.min(cols, Math.round(s.span || cols)));
    const min = Math.max(1, Math.min(span, Math.round(s.min || span)));
    const h = Number.isFinite(s.h) ? s.h : 0;

    /* 1. Stack: [tall] + two short cards that fit beside it, one above the other. */
    const a = s;
    const b = list[i + 1];
    if (row.length === 1 && b && row[0].h > 0) {
      const t = row[0];
      const rest = cols - t.span;
      const aMin = Math.max(1, Math.round(a.min || a.span || cols));
      const bMin = Math.max(1, Math.round(b.min || b.span || cols));
      const ha = Number.isFinite(a.h) ? a.h : 0;
      const hb = Number.isFinite(b.h) ? b.h : 0;
      if (
        rest >= Math.max(aMin, bMin) &&
        ha > 0 &&
        hb > 0 &&
        ha + hb + GAP <= t.h * STACK_FILL &&
        Math.max(ha, hb) * NATURAL_RATIO <= t.h
      ) {
        out.set(t.id, { id: t.id, span: t.span, row: rowNo, rowSpan: 2, natural: false });
        out.set(a.id, {
          id: a.id,
          span: rest,
          row: rowNo,
          rowSpan: 1,
          natural: false,
          stacked: true,
        });
        out.set(b.id, {
          id: b.id,
          span: rest,
          row: rowNo + 1,
          rowSpan: 1,
          natural: false,
          stacked: true,
        });
        rowNo += 2;
        row = [];
        used = 0;
        i += 1;
        continue;
      }
    }

    /* 3. Extremes start a new row. */
    if (row.length && h > 0 && maxH() > 0 && (h / maxH() > SPLIT_RATIO || maxH() / h > SPLIT_RATIO))
      close();

    if (used + span <= cols) {
      row.push({ id: s.id, span, h });
      used += span;
    } else if (used + min <= cols) {
      row.push({ id: s.id, span: cols - used, h });
      used = cols;
    } else {
      close();
      row.push({ id: s.id, span, h });
      used = span;
    }
    if (used >= cols) close();
  }
  close();
  return list.map((s) => out.get(s.id));
}
