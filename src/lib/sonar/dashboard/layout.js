/**
 * How the cards of a Sonar answer share its rows (Jan 2 2027; height-aware since Nov 29 2026).
 *
 * Every full-page answer is packed here, whatever it is about: research, a ping, a country, a member of Congress.
 * Cards stay in reading order. Nothing is reordered or moved by a model, so the same cards always give the same
 * page. On a wide page the grid reads the drawn heights once, before the first paint, and repacks only when that
 * closes a clear part of the empty area (repack).
 *
 * The sequence is cut into groups, each one of a few compositions, and the cut with the least empty area wins:
 *
 *   12            one card across
 *   a | b         two cards, at the widths that bring their heights closest
 *   a | b over c  a tall card with up to three short ones in a column beside it
 *   a over b | c  the same with the column on the left
 *   a over b | c over d
 *   a | b | c     three or four small cards
 *
 * A column of short cards is a real stack and not two rows of a grid, so a tall neighbour never opens a gap
 * between them. Heights are estimates from a card's type and data and only decide grouping. A card's own minimum
 * width always holds: a table is not squeezed to fill a hole. Pure. Tested in scripts/check-sonar-answer-shell.mjs.
 */
/* The space between two sections of the page (--sonar-row-gap). */
const GAP = 40;
const COLS = 12;
/* What a row costs beyond its cards, a card drawn wider than it needs, and one moved off the width it prefers. */
const ROW = COLS * GAP;
const STRETCH = 0.6;
const SHIFT = 90;
/* A very tall card is no worse wide than a tall one, so it is not set beside a short one to avoid it. */
const TALL = 600;
/* A card with a `max` goes past it only when nothing can stand beside it. */
const OVER = 9000;
const STACK_MAX = 3;

/* Estimated content heights (px) by card type and visual representation. */
const TYPE_H = {
  desk_summary: 420,
  lead: 60,
  composition_result: 420,
  ranking_snapshot: 260,
  valuation_snapshot: 260,
  kpi_strip: 96,
  activity: 360,
  findings: 420,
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
 * Estimated height of one of the components the page and the assistant share (presentation/), from its own rows.
 * `flow` is the part of it that is text.
 */
export function componentHeight(c) {
  const rows = (c?.rows || []).length;
  const shown = Math.min(rows, c?.shown || rows);
  const foot = (c?.about ? 32 : 0) + (c?.note ? 36 : 0) + (c?.lead ? 26 : 0);
  switch (c?.type) {
    case 'lines':
      return { h: 400 + foot, flow: 0.1 };
    case 'series':
      return { h: 210 + foot, flow: 0 };
    case 'technical':
      return { h: 250 + foot, flow: 0 };
    case 'bars':
      return { h: 62 + 30 * shown + foot, flow: 0.1 };
    case 'pairs':
      return { h: 62 + 74 * shown + foot, flow: 0 };
    case 'columns':
      return { h: 210 + foot, flow: 0 };
    case 'share':
      return { h: 90 + 34 * Math.min((c.slices || c.rows || []).length || 6, 8) + foot, flow: 0 };
    case 'matrix': {
      const two = (c.rows || []).some((r) => r.cells?.some((x) => x.sub));
      return { h: 76 + (two ? 48 : 40) * rows + foot, flow: 0.05 };
    }
    case 'kpis':
      return { h: 50 + 76 * Math.ceil((c.items || []).length / 3) + foot, flow: 0.2 };
    case 'records':
    case 'links':
      return { h: 50 + 76 * Math.max(1, shown) + foot, flow: 0.45 };
    default:
      return { h: 300, flow: 0 };
  }
}

/** Findings on a full row, two across: a headline, its explanation and its status each. */
export const findingsHeight = (items) =>
  Math.round(
    60 +
      (items || []).reduce(
        (n, f) => n + 74 + 20 * Math.ceil(String(f?.explanation || '').length / 110),
        0,
      ) /
        ((items || []).length > 1 ? 2 : 1),
  );

/**
 * The width each of those components prefers and the least it can be read at, in twelfths. One rule for a kind of
 * component, whatever the question was about, so no answer squeezes a table or stretches three bars over a page.
 */
export function componentSpan(c) {
  const columns = (c?.columns || []).length;
  switch (c?.type) {
    case 'lines':
      return { wide: 12, min: 8, mid: 6 };
    case 'matrix':
      if (columns > 4) return { wide: 12, min: 8, mid: 6 };
      return columns > 2 ? { wide: 6, min: 6, mid: 6 } : { wide: 6, min: 4, mid: 6 };
    case 'series':
    case 'technical':
      return { wide: 8, min: 6, mid: 6 };
    case 'records':
    case 'links':
      return { wide: 6, min: 5, mid: 6 };
    default:
      return { wide: 6, min: 4, mid: 6 };
  }
}

/** Estimated height at a width. The part that is text grows as the card narrows; a chart or a table does not. */
export const heightAt = (c, span) => {
  const h = Number.isFinite(c.h) ? c.h : 300;
  const flow = Math.max(0, Math.min(1, c.flow || 0));
  return h * (1 - flow + flow * ((c.at || c.span || COLS) / span));
};

/**
 * @param {{ id, span, min, h, flow?, max? }[]} items  in reading order, widths in twelfths
 * @returns {{ id, span, row, stack: string|null }[]} in the same order. Cards with one `stack` share its column
 */
export function packRows(items) {
  const list = (items || [])
    .filter((s) => s?.id)
    .map((s) => {
      const span = Math.max(1, Math.min(COLS, Math.round(s.span || COLS)));
      return { ...s, span, min: Math.max(1, Math.min(span, Math.round(s.min || span))) };
    });
  const n = list.length;
  /* One column of a row: its cards, its width and how tall it is. */
  const column = (from, to, span) => {
    const cards = list.slice(from, to);
    if (cards.some((c) => c.min > span)) return null;
    return {
      cards,
      span,
      h: cards.reduce((s, c) => s + heightAt(c, span), 0) + GAP * (cards.length - 1),
      shift: cards.reduce((s, c) => s + Math.abs(c.span - span), 0),
    };
  };
  const rate = (cols) => {
    if (cols.some((c) => !c)) return null;
    const H = Math.max(...cols.map((c) => c.h));
    const empty = cols.reduce((s, c) => s + c.span * (H - c.h), 0);
    const wide = cols.reduce(
      (s, c) =>
        s +
        c.cards.reduce(
          (t, k) => t + Math.max(0, c.span - k.span) * Math.min(heightAt(k, c.span), TALL),
          0,
        ),
      0,
    );
    const over = cols.some((c) => c.cards.some((k) => k.max && c.span > k.max)) ? OVER : 0;
    return ROW + empty + STRETCH * wide + SHIFT * cols.reduce((s, c) => s + c.shift, 0) + over;
  };
  const splits = (i) => {
    const out = [[column(i, i + 1, COLS)]];
    for (let left = 1; left <= STACK_MAX; left += 1)
      for (let right = 1; right <= STACK_MAX; right += 1) {
        /* Two stacks side by side are two and two, the second column read after the first. */
        if (left + right > 4 || i + left + right > n) continue;
        for (let a = 3; a <= 9; a += 1)
          out.push([column(i, i + left, a), column(i + left, i + left + right, COLS - a)]);
      }
    for (const count of [3, 4])
      if (i + count <= n)
        out.push(Array.from({ length: count }, (_, k) => column(i + k, i + k + 1, COLS / count)));
    return out;
  };
  const best = Array(n + 1).fill(null);
  best[n] = { cost: 0, cols: null, next: n };
  for (let i = n - 1; i >= 0; i -= 1)
    for (const cols of splits(i)) {
      const cost = rate(cols);
      if (cost == null) continue;
      const next = i + cols.reduce((s, c) => s + c.cards.length, 0);
      const total = cost + best[next].cost;
      if (!best[i] || total < best[i].cost - 1e-6) best[i] = { cost: total, cols, next };
    }
  const out = [];
  for (let i = 0, row = 0; i < n; i = best[i].next, row += 1)
    for (const c of best[i].cols)
      for (const k of c.cards)
        out.push({
          id: k.id,
          span: c.span,
          row,
          stack: c.cards.length > 1 ? `stack-${c.cards[0].id}` : null,
        });
  return out;
}

/* How much of the empty area a second packing has to close before cards may change places. */
export const WORTH_MOVING = 0.15;
/* Less than this is never worth moving a card for: about one short card. */
const LEAST_GAIN = 4 * 120;

/** The empty area of a placement, in twelfths times pixels. */
export function emptyArea(items, places) {
  const of = new Map((items || []).map((c) => [c.id, c]));
  const rows = new Map();
  for (const p of places || []) {
    const c = of.get(p.id);
    if (!c) continue;
    const at = p.row ?? p.id;
    const cols = rows.get(at) || new Map();
    const key = p.stack || p.id;
    const col = cols.get(key) || { span: p.span, h: -GAP };
    col.h += heightAt(c, p.span) + GAP;
    cols.set(key, col);
    rows.set(at, cols);
  }
  let out = 0;
  for (const cols of rows.values()) {
    const all = [...cols.values()];
    const H = Math.max(...all.map((c) => c.h));
    out += all.reduce((s, c) => s + c.span * (H - c.h), 0);
    out += Math.max(0, COLS - all.reduce((s, c) => s + c.span, 0)) * H;
  }
  return out;
}

/**
 * The placement once the real heights are known, or null to leave the cards where they are. A card keeps its
 * minimum width and its place in the reading order, whatever its height turned out to be.
 * @param {object[]} items   as for packRows()
 * @param {object[]} places  where the cards are now
 * @param {Map<string, { h: number, span: number }>} drawn  the height of each card and the width it had
 */
export function repack(items, places, drawn) {
  if (!items?.length || items.length < 3) return null;
  const real = items.map((c) => {
    const d = drawn.get(c.id);
    /* Far below its estimate, a card has not loaded what it shows yet: the estimate is the better guess. */
    return d?.h >= heightAt(c, d?.span) / 2 ? { ...c, h: d.h, at: d.span } : c;
  });
  const next = packRows(real);
  const [now, then] = [emptyArea(real, places), emptyArea(real, next)];
  return now - then >= Math.max(LEAST_GAIN, WORTH_MOVING * now) ? next : null;
}
