/**
 * Chooses a chart for a finding (Dec 28 2026). Rules and arithmetic only: no model, no cost,
 * and the same answer every time.
 *
 * The question comes first: what must the reader see (`intent`)? The data then rules charts
 * out. What is left is scored, and the clearest wins. An editor may still choose another
 * registered chart by saying why (`override: { reason }`); it has to pass validateFigure().
 *
 *   selectFigure({
 *     intent: 'compare-context',      // required, a key of INTENTS
 *     structure: 'categories',        // the shape of the data
 *     items: 9,                       // entities, slices, events: what the chart counts
 *     observations: 0,                // points in time, for a trend
 *     units: 'single',                // or 'mixed'
 *     context: true,                  // each item has a record worth opening
 *     comparable: true,               // the values can sit on one axis
 *     negative: false,                // some values are below zero
 *     alike: false,                   // the parts are all about the same size
 *     completeness: 1,                // share of the values that are known
 *     sourced: true,
 *   })
 */
import { APPROVED_FIGURES, INTENTS, figureEntry } from './registry';

const WEIGHTS = {
  relevance: 0.34, // does it answer this question
  data: 0.2, // does the data have its shape and size
  readability: 0.18, // how quickly is it understood
  density: 0.08, // is it neither empty nor crowded
  responsive: 0.08, // does it work on a phone without sideways scrolling
  interaction: 0.06, // is there a record to open, and can it
  completeness: 0.06, // how much of the data is known
};
const PHONE = { reflow: 1, scale: 0.8, scroll: 0.5 };

/* Shapes that hold the same information, so one can be drawn from the other. */
const COMPATIBLE = {
  categories: ['categories', 'records'],
  records: ['records', 'categories'],
  parts: ['parts', 'categories'],
  'time-series': ['time-series'],
  events: ['events'],
  points: ['points'],
  grid: ['grid'],
  'nodes-links': ['nodes-links'],
  stages: ['stages'],
  steps: ['steps', 'stages'],
};
const LINES = new Set(['glow-line', 'trajectory', 'scrolly-spotlight']);
const ROUND = new Set(['donut', 'variable-pie', 'radial-stack']);
const AXIS = new Set(['dossier-bars', 'multi-axis', 'market-treemap', 'glow-line', 'trajectory']);

function reject(entry, spec) {
  if (!(entry.intents[spec.intent] > 0)) return 'answers a different question';
  if (spec.structure && !(COMPATIBLE[spec.structure] || [spec.structure]).includes(entry.structure))
    return `needs ${entry.structure} data`;
  const n = spec.items;
  if (Number.isFinite(n) && !LINES.has(entry.id)) {
    if (n < entry.min) return `needs at least ${entry.min} items`;
    if (n > entry.max) return `reads well up to ${entry.max} items`;
  }
  if (
    (LINES.has(entry.id) || spec.intent === 'trend') &&
    Number.isFinite(spec.observations) &&
    spec.observations < 3
  )
    return 'a trend needs at least three readings';
  if (spec.units === 'mixed' && entry.units === 'single') return 'needs one unit';
  if (spec.comparable === false && AXIS.has(entry.id)) return 'the values cannot share an axis';
  if (
    spec.negative &&
    (ROUND.has(entry.id) || ['dossier-bars', 'sentiment-bar', 'market-treemap'].includes(entry.id))
  )
    return 'cannot show values below zero';
  if (spec.alike && ROUND.has(entry.id)) return 'the parts are too alike to compare by angle';
  if (Number.isFinite(spec.completeness) && spec.completeness < 0.6) return 'too much is missing';
  if (spec.sourced === false) return 'has no source';
  return null;
}

function score(entry, spec) {
  const n = spec.items;
  const parts = {
    relevance: entry.intents[spec.intent],
    data: !spec.structure || spec.structure === entry.structure ? 1 : 0.7,
    readability: entry.read,
    density:
      Number.isFinite(n) && !LINES.has(entry.id) ? Math.min(1, 1.25 - n / (entry.max * 1.2)) : 0.9,
    responsive: PHONE[entry.phone] ?? 0.5,
    interaction: spec.context
      ? entry.interactions.some((x) => x === 'dossier' || x === 'record')
        ? 1
        : 0.2
      : 0.8,
    completeness: spec.completeness ?? 1,
  };
  const total = Object.entries(WEIGHTS).reduce((a, [k, w]) => a + w * parts[k], 0);
  return { total: Math.round(total * 1000) / 1000, parts };
}

/**
 * { choice, ranked: [{ id, name, score, parts }], rejected: [{ id, reason }], advice }
 * `choice` is null when no chart would help; `advice` then says what to write instead.
 */
export function selectFigure(spec) {
  if (!INTENTS[spec?.intent]) throw new Error(`Unknown intent "${spec?.intent}"`);
  const ranked = [];
  const rejected = [];
  for (const id of APPROVED_FIGURES) {
    const entry = figureEntry(id);
    const reason = reject(entry, spec);
    if (reason) rejected.push({ id, reason });
    else {
      const s = score(entry, spec);
      ranked.push({ id, name: entry.name, score: s.total, parts: s.parts });
    }
  }
  /* Same score: registry order, so the answer never depends on the engine's sort. */
  ranked.sort(
    (a, b) => b.score - a.score || APPROVED_FIGURES.indexOf(a.id) - APPROVED_FIGURES.indexOf(b.id),
  );
  const choice = ranked[0]?.id || null;
  return {
    choice,
    ranked,
    rejected,
    advice: choice
      ? null
      : spec.intent === 'statistic' || (spec.items || 0) <= 1
        ? 'One number: use a callout.'
        : spec.sourced === false
          ? 'Find a source first. Without one there is no figure.'
          : 'No chart fits this data. Say it in prose, or use a table.',
  };
}

/** The score of one registered chart for a spec, or null when the data rules it out. */
export function scoreFigure(id, spec) {
  const entry = figureEntry(id);
  if (!entry || reject(entry, spec)) return null;
  return score(entry, spec).total;
}
