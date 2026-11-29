/**
 * Composition coverage audit and query-aware sub-navigation (Nov 29 2026 repair).
 *
 * compositionCoverage: the analytical dimensions a question explicitly asks for (a DCF, free
 * cash flow, capex intensity, the discount rate, terminal value, a sensitivity, technical
 * indicators, a ranking...), whether a selected card answers each one, and when none does,
 * why: no candidate was produced (missing data or no adapter), the candidate was rejected
 * (relevance, budget, an invalid visualization) or it was selected but did not render. The
 * development inspector shows it, so an answer that leaves a requested dimension out is never
 * silently treated as complete.
 *
 * subNavFor: the composed cards a reader would jump to (valuation parts, the technical card,
 * the charts), as entries under their section in the left navigation.
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-response-repair.mjs.
 */

const isType =
  (...types) =>
  (c) =>
    types.includes(c.type);
const isRep =
  (...reps) =>
  (c) =>
    c.type === 'visual' && reps.includes(c.representation);
const any =
  (...preds) =>
  (c) =>
    preds.some((p) => p(c));
const titled = (re) => (c) => re.test(String(c.title || c.id || ''));

/* [id, label, question cue, cards that answer it] */
export const DIMENSIONS = [
  [
    'dcf',
    'DCF valuation',
    /\bdcf\b|discounted cash flow|intrinsic value|fair value/i,
    isType(
      'valuation_bridge',
      'valuation_terminal',
      'valuation_cashflow',
      'valuation_summary',
      'valuation_kpis',
      'valuation_model',
    ),
  ],
  [
    'fcf',
    'Free cash flow',
    /free cash flow|\bfcff?\b|cash flow assumptions/i,
    any(
      isType('valuation_cashflow', 'valuation_forecast', 'valuation_model'),
      titled(/free cash flow|fcf/i),
    ),
  ],
  [
    'capex',
    'Capex intensity',
    /\bcapex\b|capital (?:spending|expenditures?)/i,
    any(isType('valuation_capex', 'valuation_model'), titled(/capex|capital spending/i)),
  ],
  [
    'wacc',
    'Discount rate',
    /discount rate|\bwacc\b|cost of capital/i,
    isType(
      'valuation_editor',
      'valuation_kpis',
      'valuation_summary',
      'valuation_assumptions',
      'valuation_model',
    ),
  ],
  [
    'terminal',
    'Terminal value',
    /terminal (?:value|growth)/i,
    isType('valuation_terminal', 'valuation_kpis', 'valuation_summary', 'valuation_model'),
  ],
  [
    'sensitivity',
    'Sensitivity',
    /sensitiv|what happens .{0,40} if|what if/i,
    isType('valuation_sensitivity', 'valuation_drivers', 'valuation_model'),
  ],
  [
    'scenarios',
    'Scenarios',
    /\bbull\b|\bbear\b|scenarios?/i,
    isType('valuation_scenario_tiles', 'valuation_scenarios', 'valuation_model'),
  ],
  [
    'peers',
    'Peer comparison',
    /\bcompare|comparison|\bpeers?\b|versus|\bvs\.?\b/i,
    any(
      isType('valuation_comps'),
      isRep('relative', 'grouped', 'ranking', 'spark_table', 'table', 'small_multiples', 'bar'),
    ),
  ],
  [
    'price',
    'Price history',
    /oversold|overbought|technical|price (?:history|action|chart)|momentum/i,
    any(isRep('candlestick', 'line', 'area', 'relative'), titled(/price/i)),
  ],
  [
    'rsi',
    'RSI',
    /\brsi\b|oversold|overbought/i,
    (c) => Boolean(c.indicators?.rsi) || titled(/\brsi\b|relative strength/i)(c),
  ],
  [
    'contracts',
    'Government contracts',
    /government contracts?|federal (?:awards?|contracts?)|contracting/i,
    any(isType('ranking_snapshot', 'composition_result'), (c) => c.type === 'visual'),
  ],
  [
    'lobbying',
    'Lobbying evidence',
    /lobby/i,
    any(isType('ranking_snapshot', 'composition_result', 'activity'), (c) => c.type === 'visual'),
  ],
  [
    'ownership',
    'Institutional ownership',
    /institutional|\b13f\b|who owns|holders?|ownership/i,
    any(isType('ranking_snapshot', 'composition_result'), (c) => c.type === 'visual'),
  ],
  [
    'macro',
    'Macro time series',
    /interest rates?|\bdollar\b|yields?|inflation|currenc/i,
    (c) => c.type === 'visual' || c.type === 'composition_result',
  ],
];

/* Rejection code -> the audit's reason category. */
const REASON = {
  low_relevance: 'relevance_scoring',
  budget: 'relevance_scoring',
  over_budget: 'relevance_scoring',
  redundant: 'relevance_scoring',
  valuation_part_not_needed: 'relevance_scoring',
  valuation_not_requested: 'relevance_scoring',
  unregistered: 'card_registry_gap',
  unregistered_type: 'card_registry_gap',
};
const reasonOf = (code) =>
  REASON[code] ||
  (/insufficient|invalid|shape|ohlc|mixed|points|grammar/.test(String(code))
    ? 'invalid_visualization'
    : 'relevance_scoring');

/**
 * -> { requested: [{ id, label, status: 'covered'|'missing', by: [card ids], reason? }],
 *      missing: number, complete: boolean }
 */
export function compositionCoverage({
  question = '',
  spec = null,
  rendered = null,
  gap = null,
} = {}) {
  const q = String(question || '');
  const cards = spec?.cards || [];
  const rejected = spec?.rejected || [];
  const shown = rendered ? new Set(rendered) : null;
  const requested = [];
  for (const [id, label, cue, answers] of DIMENSIONS) {
    if (!cue.test(q)) continue;
    /* Nov 29 2026: a card collapsed into supporting detail does not cover a dimension;
       the reader has to see it. */
    const by = cards.filter((c) => !c.supporting && answers(c)).map((c) => c.id);
    if (by.length) {
      const unrendered = shown ? by.filter((x) => !shown.has(x)) : [];
      requested.push(
        unrendered.length === by.length
          ? { id, label, status: 'missing', by, reason: 'renderer_failure' }
          : { id, label, status: 'covered', by },
      );
      continue;
    }
    const lost = rejected.find((r) => answers({ ...r, type: r.type || r.cardType }));
    requested.push({
      id,
      label,
      status: 'missing',
      by: [],
      reason:
        gap && VALUATION_DIMS.has(id) ? gap.code : lost ? reasonOf(lost.reason) : 'missing_data',
      ...(lost ? { rejected: lost.id } : {}),
    });
  }
  const missing = requested.filter((r) => r.status === 'missing').length;
  return { requested, missing, complete: missing === 0 };
}

const SUB_LABEL = {
  valuation_cashflow: 'Cash flow',
  valuation_editor: 'Assumptions',
  valuation_scenario_tiles: 'Scenarios',
  valuation_bridge: 'Valuation bridge',
  valuation_terminal: 'Terminal value',
  valuation_kpis: 'Valuation at a glance',
  valuation_summary: 'Value and equity bridge',
  valuation_forecast: 'Forecast detail',
  valuation_capex: 'Capex intensity',
  valuation_sensitivity: 'Sensitivities',
  valuation_drivers: 'Drivers',
  valuation_scenarios: 'Scenario detail',
  valuation_assumptions: 'Assumption detail',
  valuation_comps: 'Peers',
  valuation_context: 'Valuation context',
};
const clip = (s, n = 30) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * cells    the rendered cells in page order ({ id, section })
 * spec     the composed spec (card types and titles)
 * anchors  Map(cell id -> section anchor) for the first cell of each section
 * -> [{ key, parent, label, id, cardId }] under the 'valuation' and 'charts' sections
 */
export function subNavFor(cells = [], spec = null, anchors = new Map()) {
  const byId = new Map((spec?.cards || []).map((c) => [c.id, c]));
  const out = [];
  for (const cell of cells) {
    const card = byId.get(cell.id);
    if (!card || card.supporting) continue;
    let label = null;
    if (SUB_LABEL[card.type]) label = SUB_LABEL[card.type];
    else if (card.type === 'visual' && cell.section === 'charts')
      label =
        card.componentId === 'price-technical' || cell.id === 'chart:technical'
          ? 'Price and momentum'
          : card.title
            ? clip(String(card.title))
            : null;
    if (!label || card.type === 'valuation_kpis') continue;
    const parent = cell.section === 'valuation' || cell.section === 'charts' ? cell.section : null;
    if (!parent) continue;
    out.push({
      key: `card:${cell.id}`,
      parent,
      label,
      id: anchors.get(cell.id) || `sa-card-${cell.id.replace(/[^a-z0-9_-]/gi, '-')}`,
      cardId: cell.id,
    });
  }
  /* A section with a single entry needs no sub-list. */
  const per = out.reduce((m, e) => m.set(e.parent, (m.get(e.parent) || 0) + 1), new Map());
  return out.filter((e) => per.get(e.parent) > 1).slice(0, 10);
}

const VALUATION_DIMS = new Set([
  'dcf',
  'fcf',
  'capex',
  'wacc',
  'terminal',
  'sensitivity',
  'scenarios',
]);

/**
 * When a question asks for the valuation model and the answer carries none, why.
 * -> null, or { code, title, reason, dims: [labels], deep: boolean }
 *   origin   'history' for a reopened history entry (written answer only)
 *   status   panels.valuationStatus from the engine (the model could not be built)
 *   depth    the run depth; the model is built on deep research
 */
export function valuationGap({
  question = '',
  hasModel = false,
  origin = null,
  status = null,
  depth = 'standard',
} = {}) {
  if (hasModel) return null;
  const dims = DIMENSIONS.filter(
    ([id, , cue]) => VALUATION_DIMS.has(id) && cue.test(String(question || '')),
  ).map(([, label]) => label);
  if (!dims.length) return null;
  if (origin === 'history')
    return {
      code: 'history_text_only',
      title: 'Valuation charts are not kept in history',
      reason:
        'A history entry keeps the written answer only. The model, its charts and the assumption editor are kept in a saved copy; run the question again to rebuild them.',
      dims,
      deep: false,
    };
  if (status?.state === 'unavailable')
    return {
      code: 'model_unavailable',
      title: 'Valuation model unavailable',
      reason: status.reason,
      dims,
      deep: false,
    };
  if (depth !== 'deep')
    return {
      code: 'requires_deep_research',
      title: 'The valuation model runs on Deep Research',
      reason:
        'This answer is a standard run, so the discounted cash flow model and its charts were not built. Deep Research builds them from the stored financial statements.',
      dims,
      deep: true,
    };
  return {
    code: 'model_unavailable',
    title: 'Valuation model unavailable',
    reason:
      'No valuation model came back for this run, so no model figures are shown; nothing is estimated in their place.',
    dims,
    deep: false,
  };
}
