/**
 * Sonar 6.7 dashboard card registry (Nov 29 2026).
 *
 * Every card a Sonar research dashboard may render, as data. The composer chooses from this
 * list only: an unregistered type is rejected by validateDashboardSpec and never rendered.
 * Chart cards reuse the presentation registry's components (presentation/registry.js) and the
 * board's line chart and ranking module; nothing here holds JSX, CSS or markup from a model.
 *
 * Each entry:
 *   family        summary | kpi | visual | valuation | evidence | specialized
 *   group         reading-order group (lower first); the Desk Summary is always group 0
 *   span          preferred / minimum width in twelfths, and the mid-width (six column) span
 *   minHeight     px the card reserves
 *   pinned        always selected when its data exists (not subject to the card budget)
 *   budgeted      counts against the visual card budget
 *   tasks         analytical tasks it serves (non-visual cards; visual cards use the grammar)
 *   interactions  what the reader can do
 *   alt           its accessible alternative
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-6-7.mjs.
 */

import { VALUATION_PARTS } from './valuation-parts.js';

export const CARDS_VERSION = 'sonar-cards-6.7';

export const CARD_TYPES = {
  desk_summary: {
    family: 'summary',
    group: 0,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 220,
    pinned: true,
    budgeted: false,
    interactions: ['citations', 'save', 'share'],
    alt: 'text',
  },
  lead: {
    family: 'specialized',
    group: 1,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 0,
    pinned: true,
    budgeted: false,
    interactions: [],
    alt: 'text',
  },
  composition_result: {
    family: 'specialized',
    group: 1,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 240,
    pinned: true,
    budgeted: false,
    interactions: ['sort', 'table-view'],
    alt: 'table',
  },
  ranking_snapshot: {
    family: 'kpi',
    group: 2,
    span: { wide: 5, min: 4, mid: 3 },
    minHeight: 200,
    pinned: false,
    budgeted: false,
    tasks: ['ranking', 'comparison', 'lobbying', 'government', 'ownership'],
    interactions: [],
    alt: 'list',
  },
  valuation_snapshot: {
    family: 'valuation',
    group: 2,
    span: { wide: 5, min: 4, mid: 3 },
    minHeight: 200,
    pinned: false,
    budgeted: false,
    tasks: ['valuation', 'comparison', 'trend', 'risk'],
    interactions: ['open-valuation'],
    alt: 'list',
  },
  kpi_strip: {
    family: 'kpi',
    group: 3,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 96,
    pinned: true,
    budgeted: false,
    interactions: [],
    alt: 'text',
  },
  visual: {
    family: 'visual',
    group: 4,
    span: { wide: 6, min: 4, mid: 6 },
    minHeight: 260,
    pinned: false,
    budgeted: true,
    interactions: ['hover-tooltip', 'table-view'],
    alt: 'table',
  },
  /* Dec 28 2026: the widget's own components on the full page (presentation/board-panels.js):
     reported results, balance sheet, segments, regions, leadership and filed events. Only those
     the board does not already draw, so they are chosen before they get here. */
  answer_panel: {
    family: 'visual',
    group: 4,
    span: { wide: 6, min: 4, mid: 6 },
    minHeight: 220,
    pinned: true,
    budgeted: false,
    interactions: ['table-view'],
    alt: 'table',
  },
  activity: {
    family: 'specialized',
    group: 4,
    span: { wide: 12, min: 4, mid: 6 },
    minHeight: 200,
    pinned: true,
    budgeted: false,
    interactions: ['hover-tooltip'],
    alt: 'table',
  },
  findings: {
    family: 'evidence',
    group: 5,
    span: { wide: 7, min: 6, mid: 6 },
    minHeight: 220,
    pinned: true,
    budgeted: false,
    interactions: ['citations', 'feedback'],
    alt: 'text',
  },
  research_team: {
    family: 'evidence',
    group: 5,
    span: { wide: 5, min: 4, mid: 6 },
    minHeight: 220,
    pinned: true,
    budgeted: false,
    interactions: [],
    alt: 'text',
  },
  valuation_model: {
    family: 'valuation',
    group: 6,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 420,
    pinned: false,
    budgeted: false,
    tasks: ['valuation', 'sensitivity', 'scenario'],
    interactions: ['assumption-edit', 'scenario-toggle', 'table-view'],
    alt: 'table',
  },
  /* Nov 29 2026: a question that asks for the valuation model when the answer has none
     (a standard run, a history entry, a model that could not be built) says so right under
     the Desk Summary, with the dimensions it would have shown. Never silently absent. */
  valuation_gap: {
    family: 'evidence',
    group: 0.5,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 0,
    pinned: true,
    budgeted: false,
    interactions: ['deep-research'],
    alt: 'text',
  },
  unavailable: {
    family: 'evidence',
    group: 7,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 0,
    pinned: true,
    budgeted: false,
    interactions: [],
    alt: 'text',
  },
  methodology: {
    family: 'evidence',
    group: 8,
    span: { wide: 12, min: 5, mid: 6 },
    minHeight: 120,
    pinned: true,
    budgeted: false,
    interactions: [],
    alt: 'text',
  },
  sources: {
    family: 'evidence',
    group: 9,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 60,
    pinned: true,
    budgeted: false,
    interactions: ['open-evidence'],
    alt: 'list',
  },
  gaps: {
    family: 'evidence',
    group: 9,
    span: { wide: 12, min: 12, mid: 6 },
    minHeight: 60,
    pinned: true,
    budgeted: false,
    interactions: [],
    alt: 'list',
  },
};

/* Nov 29 refinement: the 6.6 workbench parts as cards (valuation-parts.js). They are views
   of the one model on the page: one shared assumption state and snapshot, never a second DCF. */
for (const [type, p] of Object.entries(VALUATION_PARTS)) {
  CARD_TYPES[type] = {
    family: 'valuation',
    group: 6,
    span: { ...p.span },
    minHeight: 0,
    pinned: false,
    budgeted: false,
    tasks: ['valuation', 'sensitivity', 'scenario'],
    interactions:
      type === 'valuation_assumptions'
        ? ['assumption-edit']
        : type === 'valuation_sensitivity'
          ? ['table-toggle']
          : ['table-view'],
    alt: 'table',
  };
}

/** Preferred and minimum spans for a visual card, by representation. */
export const VISUAL_SPANS = {
  time_series: { wide: 8, min: 6, mid: 6, minHeight: 280 },
  candlestick: { wide: 8, min: 6, mid: 6, minHeight: 300 },
  ranking: { wide: 6, min: 4, mid: 6, minHeight: 260 },
  table: { wide: 12, min: 6, mid: 6, minHeight: 220 },
  composition: { wide: 4, min: 4, mid: 3, minHeight: 240 },
  matrix: { wide: 8, min: 6, mid: 6, minHeight: 280 },
  events: { wide: 12, min: 8, mid: 6, minHeight: 240 },
  activity: { wide: 8, min: 6, mid: 6, minHeight: 240 },
  metric: { wide: 3, min: 3, mid: 3, minHeight: 112 },
  distribution: { wide: 6, min: 4, mid: 6, minHeight: 240 },
  scatter: { wide: 6, min: 6, mid: 6, minHeight: 280 },
  sensitivity: { wide: 6, min: 5, mid: 6, minHeight: 260 },
  waterfall: { wide: 6, min: 6, mid: 6, minHeight: 260 },
  securities: { wide: 12, min: 6, mid: 6, minHeight: 240 },
  relative: { wide: 8, min: 6, mid: 6, minHeight: 300 },
  spark_table: { wide: 6, min: 6, mid: 6, minHeight: 260 },
  mirrored: { wide: 6, min: 6, mid: 6, minHeight: 280 },
  calendar: { wide: 6, min: 6, mid: 6, minHeight: 240 },
  gauge: { wide: 4, min: 4, mid: 3, minHeight: 200 },
  range: { wide: 4, min: 4, mid: 3, minHeight: 180 },
  yield: { wide: 4, min: 4, mid: 3, minHeight: 200 },
  stream: { wide: 8, min: 6, mid: 6, minHeight: 200 },
  feed: { wide: 6, min: 6, mid: 6, minHeight: 280 },
};

export const isRegisteredType = (t) => Object.prototype.hasOwnProperty.call(CARD_TYPES, t);
