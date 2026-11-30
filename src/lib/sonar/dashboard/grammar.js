/**
 * Sonar 6.7 visualization grammar (Nov 29 2026).
 *
 * The rules that decide whether a chart form is a valid way to show a piece of evidence. They
 * read the evidence's actual shape (how many points, whether open/high/low/close exist,
 * whether parts form a whole, whether units agree, whether values are finite) and never the
 * wording of the question alone. docs/SONAR_6_7_VISUALIZATION_GRAMMAR.md is the prose version.
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-6-7.mjs.
 */

export const GRAMMAR_VERSION = 'sonar-viz-grammar-6.7';

/** Representations the dashboard knows, with the analytical tasks each one serves well. */
export const REPRESENTATIONS = {
  time_series: {
    label: 'Time series',
    tasks: ['trend', 'technical', 'macro', 'ownership', 'government', 'correlation', 'forecast'],
  },
  candlestick: { label: 'Candlestick (OHLC)', tasks: ['technical'] },
  ranking: {
    label: 'Ranked bars',
    tasks: ['ranking', 'comparison', 'lobbying', 'government', 'ownership'],
  },
  table: {
    label: 'Table',
    tasks: [
      'comparison',
      'ranking',
      'ownership',
      'lobbying',
      'government',
      'valuation',
      'leadership',
    ],
  },
  composition: { label: 'Composition', tasks: ['composition', 'government', 'ownership'] },
  matrix: { label: 'Heatmap or matrix', tasks: ['comparison', 'sensitivity', 'composition'] },
  events: { label: 'Event timeline', tasks: ['event', 'leadership', 'government', 'trend'] },
  activity: { label: 'Activity over time', tasks: ['event', 'trend'] },
  metric: { label: 'Metric', tasks: [] },
  distribution: { label: 'Distribution', tasks: ['distribution', 'risk'] },
  scatter: { label: 'Scatter', tasks: ['correlation', 'comparison'] },
  sensitivity: { label: 'Sensitivity matrix', tasks: ['sensitivity', 'valuation', 'scenario'] },
  waterfall: { label: 'Bridge', tasks: ['valuation', 'decomposition'] },
  securities: { label: 'Securities monitor', tasks: ['ranking', 'event'] },
  /* Nov 29 2026: the dashboard cards adapted from the Spark Table, Analytics, Web3, Finance
     and Creator references. */
  relative: {
    label: 'Relative performance (rebased)',
    tasks: ['comparison', 'technical', 'trend'],
  },
  spark_table: {
    label: 'Measures with sparklines',
    tasks: ['macro', 'comparison', 'trend', 'correlation'],
  },
  mirrored: {
    label: 'Opposing flows',
    tasks: ['ownership', 'lobbying', 'government', 'event', 'trend'],
  },
  calendar: { label: 'Activity calendar', tasks: ['event', 'ownership', 'lobbying'] },
  gauge: { label: 'Gauge on a stated scale', tasks: ['technical', 'risk', 'macro', 'trend'] },
  range: {
    label: 'Position in range',
    tasks: ['technical', 'valuation', 'comparison', 'risk', 'trend'],
  },
  yield: { label: 'Yield and payments', tasks: ['valuation', 'macro', 'ownership', 'trend'] },
  stream: {
    label: 'Latest records',
    tasks: ['event', 'government', 'ownership', 'lobbying', 'trend'],
  },
  feed: {
    label: 'Activity feed',
    tasks: ['event', 'ownership', 'government', 'lobbying', 'trend'],
  },
};

/** Analysis visualization type (engine/analysis.js, council layer) -> representation. */
const BY_VIS_TYPE = {
  line: 'time_series',
  area: 'time_series',
  annotated_series: 'events',
  events: 'events',
  timeline: 'activity',
  candlestick: 'candlestick',
  ohlc: 'candlestick',
  bars: 'ranking',
  leaderboard: 'ranking',
  race: 'ranking',
  ranking_snapshots: 'ranking',
  table: 'table',
  donut: 'composition',
  composition: 'composition',
  stacked: 'composition',
  heatmap: 'matrix',
  treemap: 'matrix',
  metric: 'metric',
  histogram: 'distribution',
  distribution: 'distribution',
  box: 'distribution',
  scatter: 'scatter',
  sensitivity: 'sensitivity',
  waterfall: 'waterfall',
  bridge: 'waterfall',
  securities: 'securities',
  relative_performance: 'relative',
  spark_table: 'spark_table',
  mirrored_flow: 'mirrored',
  calendar: 'calendar',
  allocation: 'composition',
  gauge: 'gauge',
  range: 'range',
  yield: 'yield',
  sequence: 'stream',
  block_stream: 'stream',
  feed: 'feed',
  live_feed: 'feed',
};

export const representationOf = (vis) => BY_VIS_TYPE[vis?.type] || null;

/** Minimum observations for an honest render, per representation. */
export const MIN_OBSERVATIONS = {
  time_series: 2,
  candlestick: 2,
  ranking: 2,
  composition: 2,
  distribution: 20,
  scatter: 5,
  activity: 2,
  events: 1,
  relative: 2,
  spark_table: 2,
  mirrored: 2,
  calendar: 14,
  gauge: 1,
  range: 1,
  yield: 1,
  stream: 3,
  feed: 3,
};

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const toNum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

function points(vis) {
  if (Array.isArray(vis?.bars)) return vis.bars;
  if (Array.isArray(vis?.series)) return vis.series;
  if (Array.isArray(vis?.points)) return vis.points;
  return [];
}
function rows(vis) {
  if (Array.isArray(vis?.rows)) return vis.rows;
  if (Array.isArray(vis?.parts)) return vis.parts;
  return [];
}

/**
 * The evidence's shape, read from the data itself.
 * -> { representation, observations, entities, units, finite, nonFinite, missing, hasOhlc,
 *      partsSumToWhole, exclusive, matrixFinite, paired }
 */
export function inspectShape(vis) {
  const representation = representationOf(vis);
  const pts = points(vis);
  const rs = rows(vis);
  const shape = {
    representation,
    observations: 0,
    entities: 0,
    units: [],
    nonFinite: 0,
    missing: 0,
    hasOhlc: false,
    partsSumToWhole: null,
    exclusive: Boolean(vis?.exclusive),
    matrixFinite: null,
    paired: 0,
  };
  const units = new Set();
  if (vis?.unit && vis.unit !== 'value') units.add(String(vis.unit));
  for (const s of vis?.seriesUnits || []) if (s) units.add(String(s));
  shape.units = [...units];

  if (representation === 'time_series' || representation === 'activity') {
    shape.observations = pts.length;
    for (const p of pts) {
      const keys = Object.keys(p || {}).filter((k) => !['x', 'label', 'date', 'd'].includes(k));
      if (!keys.length) shape.missing += 1;
      for (const k of keys) {
        if (p[k] === null || p[k] === undefined) shape.missing += 1;
        else if (toNum(p[k]) === null) shape.nonFinite += 1;
      }
    }
  } else if (representation === 'candlestick') {
    shape.observations = pts.length;
    shape.hasOhlc =
      pts.length > 0 &&
      pts.every((p) => ['open', 'high', 'low', 'close'].every((k) => isNum(toNum(p?.[k]))));
  } else if (
    representation === 'ranking' ||
    representation === 'table' ||
    representation === 'securities'
  ) {
    shape.observations = rs.length || (Array.isArray(vis?.snapshots) ? vis.snapshots.length : 0);
    shape.entities = rs.length;
    for (const r of rs) {
      if (r?.value === undefined) continue;
      if (r.value === null) shape.missing += 1;
      else if (toNum(r.value) === null) shape.nonFinite += 1;
    }
  } else if (representation === 'composition') {
    shape.observations = rs.length;
    const vals = rs.map((r) => toNum(r?.value));
    shape.nonFinite = vals.filter((v) => v === null).length;
    const sum = vals.reduce((s, v) => s + (v || 0), 0);
    const total = toNum(vis?.total);
    shape.partsSumToWhole =
      shape.nonFinite === 0 &&
      vals.every((v) => v >= 0) &&
      (total === null ? true : Math.abs(sum - total) <= Math.max(1e-6, Math.abs(total) * 0.01));
  } else if (representation === 'matrix' || representation === 'sensitivity') {
    const cells = Array.isArray(vis?.cells)
      ? vis.cells.flat()
      : Array.isArray(vis?.tiles)
        ? vis.tiles.map((t) => t?.value)
        : [];
    shape.observations = cells.length;
    shape.matrixFinite = cells.length > 0 && cells.every((c) => toNum(c?.value ?? c) !== null);
  } else if (representation === 'distribution') {
    const vals = Array.isArray(vis?.values) ? vis.values : pts.map((p) => p?.y);
    shape.observations = vals.filter((v) => toNum(v) !== null).length;
    shape.nonFinite = vals.length - shape.observations;
  } else if (representation === 'scatter') {
    shape.paired = pts.filter((p) => toNum(p?.x) !== null && toNum(p?.y) !== null).length;
    shape.observations = shape.paired;
    shape.nonFinite = pts.length - shape.paired;
  } else if (representation === 'events') {
    shape.observations = (vis?.events || []).length + pts.length;
  } else if (representation === 'metric') {
    shape.observations = toNum(vis?.value) === null ? 0 : 1;
  } else if (representation === 'relative' || representation === 'spark_table') {
    /* Several series compared on one axis: observations are the dates they all share. */
    const list =
      representation === 'relative'
        ? (Array.isArray(vis?.series) ? vis.series : []).map((x) => x?.points || [])
        : rs.map((r) => r?.points || []);
    shape.entities = list.length;
    const sets = list.map(
      (pts) => new Set(pts.filter((p) => toNum(p?.y) !== null).map((p) => String(p?.x))),
    );
    shape.observations = sets.length
      ? [...sets[0]].filter((x) => sets.every((st) => st.has(x))).length
      : 0;
    for (const pts of list)
      for (const p of pts)
        if (p?.y !== null && p?.y !== undefined && toNum(p.y) === null) shape.nonFinite += 1;
    shape.sharedAxis = list.length >= 2 && shape.observations >= 2;
  } else if (representation === 'mirrored') {
    const pts = points(vis);
    shape.observations = pts.length;
    for (const p of pts)
      for (const k of ['up', 'down']) {
        if (p?.[k] === null || p?.[k] === undefined) continue;
        const v = toNum(p[k]);
        if (v === null) shape.nonFinite += 1;
        else if (v < 0) shape.negative = (shape.negative || 0) + 1;
      }
  } else if (representation === 'calendar') {
    const days = Array.isArray(vis?.days) ? vis.days : pts;
    shape.observations = days.filter((d) => /^\d{4}-\d{2}-\d{2}/.test(String(d?.x ?? ''))).length;
    shape.nonFinite = days.filter(
      (d) => d?.y !== null && d?.y !== undefined && toNum(d.y) === null,
    ).length;
  } else if (
    representation === 'gauge' ||
    representation === 'range' ||
    representation === 'yield'
  ) {
    /* A single reading against stated bounds. */
    const v = toNum(representation === 'yield' ? vis?.rate : vis?.value);
    shape.observations = v === null ? 0 : 1;
    if (representation === 'gauge') {
      const lo = toNum(vis?.min);
      const hi = toNum(vis?.max);
      shape.scaleStated = lo !== null && hi !== null && hi > lo;
      shape.outOfScale = shape.scaleStated && v !== null && (v < lo || v > hi);
    }
    if (representation === 'range') {
      const lo = toNum(vis?.low);
      const hi = toNum(vis?.high);
      shape.scaleStated = lo !== null && hi !== null && hi > lo;
    }
  } else if (representation === 'stream' || representation === 'feed') {
    const items = Array.isArray(vis?.items) ? vis.items : [];
    shape.observations = items.filter((it) => Number.isFinite(Date.parse(it?.x))).length;
    shape.nonFinite = items.filter(
      (it) =>
        (it?.size ?? it?.amount) !== undefined &&
        (it?.size ?? it?.amount) !== null &&
        toNum(it.size ?? it.amount) === null,
    ).length;
  } else if (representation === 'waterfall') {
    shape.observations = rs.length;
    shape.nonFinite = rs.filter((r) => toNum(r?.value) === null).length;
  }
  return shape;
}

/** Duplicate time keys, or dated keys out of order: the axis would misplace observations. */
function misalignedAxis(pts) {
  const keys = pts.map((p) => p?.x ?? p?.date ?? p?.d ?? p?.label).filter((k) => k != null);
  if (new Set(keys.map(String)).size !== keys.length) return true;
  const dated = keys.filter((k) => /^\d{4}-\d{2}-\d{2}/.test(String(k)));
  if (dated.length === keys.length)
    for (let i = 1; i < dated.length; i++) if (String(dated[i]) < String(dated[i - 1])) return true;
  return false;
}

/**
 * Why this evidence cannot be shown in its representation, or null when it can.
 * Every reason is a stable code; REJECTION_LABELS turns it into prose.
 */
export function grammarRejection(vis, shape = inspectShape(vis)) {
  const rep = shape.representation;
  if (!rep) return 'no_registered_representation';
  if (rep === 'candlestick' && !shape.hasOhlc) return 'candlestick_without_ohlc';
  if (rep === 'composition') {
    if (!shape.exclusive) return 'composition_not_mutually_exclusive';
    if (shape.partsSumToWhole === false) return 'composition_not_a_whole';
  }
  if ((rep === 'matrix' || rep === 'sensitivity') && shape.matrixFinite === false)
    return 'matrix_has_non_finite_cells';
  if (shape.units.length > 1 && !vis?.unitsTransformed) return 'incompatible_units';
  /* A cumulative measure (award-start cohort, holdings) and a period flow (obligations in the
     period, net buys) cannot share one series or axis. */
  if (Array.isArray(vis?.measureKinds) && new Set(vis.measureKinds.filter(Boolean)).size > 1)
    return 'mixed_cumulative_and_flow';
  if ((rep === 'time_series' || rep === 'activity') && misalignedAxis(points(vis)))
    return 'misaligned_time_axis';
  if ((rep === 'relative' || rep === 'spark_table') && shape.entities < 2) return 'too_few_series';
  if ((rep === 'relative' || rep === 'spark_table') && !shape.sharedAxis)
    return 'misaligned_time_axis';
  if (rep === 'relative' && !(vis?.series || []).some((x) => x?.role === 'subject'))
    return 'no_subject_series';
  if (rep === 'mirrored' && shape.negative) return 'mirrored_negative_values';
  if ((rep === 'gauge' || rep === 'range') && shape.observations && !shape.scaleStated)
    return 'scale_not_stated';
  if (rep === 'gauge' && shape.outOfScale) return 'value_outside_scale';
  const min = MIN_OBSERVATIONS[rep];
  if (min && shape.observations < min)
    return rep === 'distribution' ? 'distribution_too_few_observations' : 'too_few_observations';
  if (shape.nonFinite > 0 && rep !== 'activity') return 'non_finite_values';
  if (rep === 'time_series' && shape.observations > 0 && shape.missing === shape.observations)
    return 'no_observed_values';
  return null;
}

export const REJECTION_LABELS = {
  valuation_part_not_needed: 'this part of the valuation model is not needed for the question',
  covered_by_primitives:
    'its figures already show in the KPI row, the bridge, the terminal value or the assumptions card',
  no_registered_representation: 'no registered component can show this evidence',
  candlestick_without_ohlc:
    'no open, high, low and close observations; a candlestick would be invented',
  composition_not_mutually_exclusive:
    'the categories are not mutually exclusive, so they are not parts of one whole',
  composition_not_a_whole: 'the parts do not add up to the stated total',
  matrix_has_non_finite_cells: 'a matrix cell has no calculated value',
  incompatible_units: 'the series use different units and were not transformed onto one scale',
  mixed_cumulative_and_flow: 'a cumulative measure and a period flow cannot share one series',
  misaligned_time_axis: 'the time axis has duplicate or out-of-order dates',
  too_few_observations: 'too few observations for this chart',
  distribution_too_few_observations: 'a distribution needs at least 20 observations',
  non_finite_values: 'the data contains values that are not finite numbers',
  no_observed_values: 'no observed values in the period',
  unrelated_to_question: 'does not address any part of the question',
  redundant: 'shows the same relationship as a card already selected',
  below_budget_cutoff: 'ranked below the card budget for this research depth',
  duplicate_valuation_summary: 'the valuation section already shows this valuation',
  valuation_not_requested: 'valuation is not part of this question',
  unavailable_data: 'the data for this card is not available',
  too_few_series: 'a comparison needs at least two series',
  no_subject_series: 'no series is marked as the subject being compared',
  mirrored_negative_values: 'opposing flows must be magnitudes; a negative value was returned',
  scale_not_stated: 'the scale or range is not stated, so it would have to be invented',
  value_outside_scale: 'the reading is outside the stated scale',
  owned_by_composition: "replaced by the answer's own dashboard, which owns this part",
  shown_in_composition: "the answer's own dashboard already shows this measure",
  additional_context: 'related to the question but not the answer: under Additional context',
};

/** How well a representation serves a set of weighted tasks (0 to 1). */
export function taskFit(representation, tasks) {
  const served = REPRESENTATIONS[representation]?.tasks || [];
  let best = 0;
  for (const t of tasks || []) if (served.includes(t.id)) best = Math.max(best, t.weight);
  return best;
}
