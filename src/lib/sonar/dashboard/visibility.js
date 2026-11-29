/**
 * dashboardVisibilityAudit (Nov 29 2026, universal dashboard repair).
 *
 * The composed spec says which cards should exist; this says which ones a reader can actually
 * see. Run in the browser against the rendered board: for every spec card, is a node mounted,
 * is it collapsed, does it have a nonzero box, and does it carry chart data (an SVG with
 * marks, a canvas, or a table with rows)? Development-only (the inspector); it reads the DOM
 * and nothing else, sends nothing, and logs no user data.
 *
 * Pure apart from the DOM reads passed in, so the classification is unit-tested with plain
 * objects (scripts/check-sonar-universal-dashboard.mjs).
 */

/** Classify one measured card. m: { mounted, width, height, collapsed, marks, rows, canvas } */
export function classifyVisibility(m) {
  if (!m?.mounted) return { visible: false, reason: 'not_mounted' };
  if (m.collapsed) return { visible: false, reason: 'collapsed' };
  if (!(m.width > 0 && m.height > 0)) return { visible: false, reason: 'zero_size' };
  const data = (m.marks || 0) > 0 || (m.rows || 0) > 0 || Boolean(m.canvas);
  return { visible: true, reason: data ? 'visible_with_data' : 'visible_no_chart', data };
}

/** Measure the board's cards in the browser. root: the `.srb` element. */
export function measureBoard(root, spec) {
  if (!root || !spec) return [];
  const cells = new Map(
    [...root.querySelectorAll('.srb-grid > .srb-cell[data-card]')].map((e) => [e.dataset.card, e]),
  );
  return spec.cards.map((card) => {
    const el = cells.get(card.id) || null;
    if (!el) return { id: card.id, type: card.type, ...classifyVisibility({ mounted: false }) };
    const r = el.getBoundingClientRect();
    const first = el.firstElementChild;
    const collapsed = Boolean(first && first.tagName === 'DETAILS' && !first.open);
    /* SVG marks, or the board's HTML bar rows (ranked bars are drawn with divs). */
    const marks = el.querySelectorAll(
      'svg rect, svg circle, svg path, svg polyline, [class*="-bar"], [class*="bar-fill"], [role="img"]',
    ).length;
    const rows = el.querySelectorAll('table tbody tr').length;
    const canvas = Boolean(el.querySelector('canvas'));
    const m = { mounted: true, width: r.width, height: r.height, collapsed, marks, rows, canvas };
    return {
      id: card.id,
      type: card.type,
      width: Math.round(r.width),
      height: Math.round(r.height),
      ...classifyVisibility(m),
    };
  });
}
