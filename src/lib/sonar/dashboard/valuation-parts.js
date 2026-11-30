/**
 * Sonar 6.7 refinement (Nov 29 2026): the 6.6 valuation workbench as independently
 * composable dashboard cards.
 *
 * One authoritative model: every part reads the same 6.6 modelling bundle and, on the page,
 * the same WorkbenchProvider state (snapshot spec, the reader's assumption edits, the
 * deterministic recalculation). There is no second DCF: the parts are views of one model, so
 * a WACC, margin or capex edit moves every valuation card together, with no request and no
 * model call. Reported facts never change (recalculate() patches assumptions on a copy).
 *
 * The composer selects only the parts a question needs, from its analytical tasks and the
 * 6.6 modelling plan's own focus (finmodel/plan.js). A run without a 6.6 DCF result keeps
 * the single valuation_model card (the whole valuation section, with its reasons).
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-6-7.mjs.
 */

/* Part card type -> the workbench part(s) it draws and its layout. h is the estimated
   content height in px, used only to decide which cards may share a row (layout.js). */
export const VALUATION_PARTS = {
  /* Nov 29 2026 (universal dashboard repair): the approved DCF layout's primitives. Rows at
     the wide container: cash flow 8 + editor 4; capex 6 + sensitivity 6; scenarios 4 +
     bridge 4 + terminal value 4. All read the one WorkbenchProvider state. */
  /* Sonar 6.7 final (benchmark 03): the cash-flow chart is the dominant, full-width lead;
     the assumptions become the full-width inputs row (no stranded third-width card). */
  valuation_cashflow: {
    parts: ['cashflow'],
    label: 'Historical and forecast cash flow',
    span: { wide: 12, min: 8, mid: 6 },
    h: 330,
  },
  valuation_editor: {
    parts: ['editor'],
    label: 'Valuation assumptions',
    span: { wide: 12, min: 8, mid: 6 },
    h: 330,
  },
  valuation_scenario_tiles: {
    parts: ['scenario_tiles'],
    label: 'Valuation scenarios',
    span: { wide: 4, min: 4, mid: 6 },
    h: 230,
  },
  valuation_bridge: {
    parts: ['bridge'],
    label: 'Valuation bridge',
    span: { wide: 4, min: 4, mid: 6 },
    h: 230,
  },
  valuation_terminal: {
    parts: ['terminal'],
    label: 'Terminal value',
    span: { wide: 4, min: 4, mid: 6 },
    h: 230,
  },
  /* Nov 29 repair: the four headline figures of the one model, as a compact row (value per
     share, the verified market comparison or why it is withheld, WACC, terminal share). */
  valuation_kpis: {
    parts: ['kpis'],
    label: 'Valuation at a glance',
    span: { wide: 12, min: 12, mid: 6 },
    h: 110,
  },
  /* Nov 29 repair: capex intensity (reported fiscal-year windows, then the model's path) and
     the projected free cash flow, drawn from the same live state. */
  valuation_capex: {
    parts: ['capex'],
    label: 'Capex and capex intensity',
    /* Six twelfths: it pairs with the six-twelfths capex sensitivity grid on one row. */
    span: { wide: 6, min: 6, mid: 6 },
    h: 330,
  },
  valuation_summary: {
    parts: ['summary'],
    label: 'Valuation summary and equity bridge',
    span: { wide: 5, min: 5, mid: 6 },
    h: 520,
  },
  valuation_forecast: {
    parts: ['forecast'],
    label: 'Forecast cash flows',
    span: { wide: 7, min: 6, mid: 6 },
    h: 360,
  },
  valuation_scenarios: {
    parts: ['scenarios'],
    label: 'Bear, base and bull scenarios',
    /* Eight columns of assumptions and values: a full row so no column is clipped. */
    span: { wide: 12, min: 8, mid: 6 },
    h: 300,
  },
  valuation_sensitivity: {
    parts: ['sensitivity'],
    label: 'Sensitivity matrix',
    /* Five value columns and the axis: at least seven twelfths, never a clipped half. */
    span: { wide: 7, min: 7, mid: 6 },
    h: 380,
  },
  valuation_drivers: {
    parts: ['drivers'],
    label: 'Valuation drivers',
    span: { wide: 5, min: 5, mid: 6 },
    h: 420,
  },
  valuation_assumptions: {
    /* The assumption editor and the model's integrity record (status, applicability,
       lineage, snapshot id): the methodology and the safeguards travel together. */
    parts: ['assumptions', 'integrity'],
    label: 'Assumptions and methodology',
    span: { wide: 12, min: 8, mid: 6 },
    h: 620,
  },
  valuation_comps: {
    parts: ['comps', 'reconcile'],
    label: 'Comparable companies',
    span: { wide: 12, min: 8, mid: 6 },
    h: 420,
  },
  valuation_context: {
    /* v2 cards with no 6.6 equivalent: conclusion, own-multiples history, ratio peers, P/E
       range. Never the v2 DCF or scenarios (one DCF per page). */
    parts: ['context'],
    label: 'Valuation context',
    span: { wide: 12, min: 12, mid: 6 },
    h: 900,
  },
};

export const VALUATION_PART_TYPES = Object.keys(VALUATION_PARTS);
export const isValuationPart = (t) => Object.prototype.hasOwnProperty.call(VALUATION_PARTS, t);

/* 6.6 plan focus key -> part card type. */
const FOCUS_TO_PART = {
  summary: 'valuation_summary',
  forecast: 'valuation_forecast',
  scenarios: 'valuation_scenarios',
  sensitivity: 'valuation_sensitivity',
  drivers: 'valuation_drivers',
  assumptions: 'valuation_assumptions',
  integrity: 'valuation_assumptions',
  comps: 'valuation_comps',
  reconcile: 'valuation_comps',
  performance: 'valuation_context',
};

/* Default reading order of the parts when the plan sets no focus. */
const DEFAULT_ORDER = [
  'valuation_cashflow',
  'valuation_editor',
  'valuation_capex',
  'valuation_scenario_tiles',
  'valuation_bridge',
  'valuation_terminal',
  'valuation_kpis',
  'valuation_summary',
  'valuation_forecast',
  'valuation_sensitivity',
  'valuation_drivers',
  'valuation_scenarios',
  'valuation_comps',
  'valuation_assumptions',
  'valuation_context',
];

/**
 * The valuation candidates a run offers the composer. A 6.6 DCF result -> one candidate per
 * part (each with the plan focus and what its data holds); otherwise the single
 * valuation_model card when a valuation model exists at all.
 */
export function valuationCandidates(model) {
  if (!model) return [];
  const m = model.modelling || null;
  if (!m?.dcf?.result) return [{ id: 'valuation', type: 'valuation_model' }];
  const focus = m.plan?.focus || [];
  const res = m.dcf.result;
  const has = {
    valuation_cashflow: Boolean(res.years?.length),
    valuation_editor: Boolean(m.dcf.snapshot?.spec),
    valuation_scenario_tiles: Boolean(m.scenarios?.length),
    valuation_bridge: Number.isFinite(res.enterpriseValue),
    valuation_terminal:
      Number.isFinite(res.terminal?.pv) && Number.isFinite(res.terminal?.shareOfEv),
    valuation_kpis: Boolean(Number.isFinite(m.dcf.result.perShare)),
    valuation_capex: Boolean(m.dcf.result.years?.length),
    valuation_summary: true,
    valuation_forecast: Boolean(m.dcf.result.years?.length),
    valuation_scenarios: Boolean(m.scenarios?.length),
    valuation_sensitivity: Boolean(m.sensitivity && Object.keys(m.sensitivity).length),
    valuation_drivers: Boolean(m.drivers || m.capexElevated?.attribution || m.dcf.applied?.length),
    valuation_assumptions: Boolean(m.dcf.snapshot?.spec),
    valuation_comps: Boolean(m.comps?.table),
    /* The conclusion is not counted: beside the parts it would restate the summary. */
    valuation_context: Boolean(model.history?.metrics?.length || model.peers?.rows?.length),
  };
  return VALUATION_PART_TYPES.filter((t) => has[t]).map((t) => ({
    id: t.replace('valuation_', 'valuation-'),
    type: t,
    title: VALUATION_PARTS[t].label,
    focus,
    ops: m.plan?.ops || [],
    followUp: Boolean(m.dcf.applied?.length || m.basis?.kind === 'previous_snapshot'),
    needsMagnitude: Boolean(m.plan?.needsMagnitude?.length),
    preferredSensitivity: m.plan?.preferredSensitivity || null,
  }));
}

const weightOf = (tasks, id) => (tasks || []).find((t) => t.id === id)?.weight || 0;

/* The 6.6 plan operations that make a question a modelling question. */
const MODEL_OPS = [
  'build_dcf',
  'recalculate_dcf',
  'sensitivity',
  'scenarios',
  'compare_scenarios',
  'drivers',
];
/* A what-if about a valuation input ("what happens if margins improve"): a sensitivity and
   attribution question even when the 6.6 plan only recognized the input. */
const WHAT_IF =
  /\bwhat (?:happens|if)\b|\bif\b.{0,40}\b(?:improv|ris|fall|fell|expand|contract|increas|decreas|chang|stay)\w*/i;
/* Supporting parts read last in the valuation block, whatever the plan's focus order. */
const LAST = ['valuation_assumptions', 'valuation_context'];
/* A question that names capital spending or free cash flow (Nov 29 repair): the capex
   intensity and cash flow card, and the capex grid, answer it directly. */
const CAPEX_Q =
  /\bcapex\b|capital (?:spending|expenditures?)|reinvestment|free cash flow|\bfcff?\b/i;

/**
 * Which parts to show, and why.
 *   parts      candidates of part types (from valuationCandidates)
 *   tasks      dashboard tasks (tasks.js); valuationAsked/contextual from the composer
 *   question   the run's question, for the what-if cue
 * -> { selected: [{ ...candidate, order, reason }], rejected: [{ candidate, code }] }
 *
 * A valuation question (the composer's tasks or a 6.6 modelling operation) gets the summary,
 * forecast, sensitivity, scenarios and the assumptions; drivers when the question is about
 * sensitivity, scenarios, a what-if or a follow-up change; comps for a comparison; the v2
 * context on deep research only. A question that only names the company gets the summary and
 * the assumptions, so a value never appears without its method and safeguards. A question
 * with no valuation side gets none.
 */
export function selectValuationParts({
  parts = [],
  tasks = [],
  valuationAsked = false,
  contextual = false,
  depth = 'standard',
  question = '',
}) {
  const selected = [];
  const rejected = [];
  if (!parts.length) return { selected, rejected, asked: false };
  const focus = parts[0].focus || [];
  const ops = parts[0].ops || [];
  const focused = new Set(focus.map((f) => FOCUS_TO_PART[f]).filter(Boolean));
  const asked = valuationAsked || ops.some((o) => MODEL_OPS.includes(o));
  const whatIf = WHAT_IF.test(String(question || ''));
  const followUp = parts.some((p) => p.followUp);
  const needsMagnitude = parts.some((p) => p.needsMagnitude);
  const capexQ =
    CAPEX_Q.test(String(question || '')) ||
    parts.some((p) => p.preferredSensitivity === 'capexMargin');
  const sensQ =
    ops.includes('sensitivity') ||
    whatIf ||
    needsMagnitude ||
    weightOf(tasks, 'sensitivity') >= 0.8;
  const driversQ =
    sensQ ||
    followUp ||
    ops.some((o) => ['scenarios', 'compare_scenarios', 'drivers', 'recalculate_dcf'].includes(o)) ||
    focused.has('valuation_drivers') ||
    weightOf(tasks, 'scenario') >= 0.8;
  const compsQ =
    weightOf(tasks, 'comparison') >= 0.5 ||
    ops.some((o) => ['select_peers', 'compare_peers', 'multiples', 'reconcile'].includes(o)) ||
    focused.has('valuation_comps');
  const want = (t) => {
    if (!asked && !contextual) return [false, 'valuation_not_requested'];
    if (t === 'valuation_summary' && !asked)
      return [true, 'The model\u2019s value and its bridge to equity'];
    if (t === 'valuation_assumptions')
      return asked
        ? [true, 'Model detail: every assumption, its source and the safeguards', 'supporting']
        : [true, 'The assumptions, method and safeguards behind the value'];
    if (!asked) return [false, 'valuation_part_not_needed'];
    switch (t) {
      /* The approved layout's visible primitives. */
      case 'valuation_cashflow':
        return [true, 'Reported free cash flow and the model\u2019s projected FCFF, apart'];
      case 'valuation_editor':
        return [true, 'The assumptions that drive the value, editable here'];
      case 'valuation_capex':
        return capexQ
          ? [true, 'Capex and capex intensity, as the question asks']
          : [false, 'valuation_part_not_needed'];
      case 'valuation_sensitivity':
        return [
          true,
          sensQ || capexQ
            ? 'How the value moves with the input the question is about'
            : 'How the value moves with its key assumptions',
        ];
      case 'valuation_scenario_tiles':
        return [true, 'Bear, base and bull per share'];
      case 'valuation_bridge':
        return [true, 'Enterprise value to equity, from the model\u2019s present values'];
      case 'valuation_terminal':
        return [true, 'How much of enterprise value the terminal period carries'];
      case 'valuation_drivers':
        return driversQ
          ? [true, 'What moves the value between assumption sets']
          : [false, 'valuation_part_not_needed'];
      case 'valuation_comps':
        return compsQ
          ? [true, 'Peer multiples for the comparison asked']
          : [false, 'valuation_part_not_needed'];
      /* Detail behind the primitives: kept, collapsed under the dashboard. */
      case 'valuation_forecast':
        return [true, 'Model detail: the year-by-year forecast', 'supporting'];
      case 'valuation_scenarios':
        return [true, 'Model detail: each scenario\u2019s assumptions', 'supporting'];
      /* Covered by the primitives and the KPI row above the Desk Summary. */
      case 'valuation_kpis':
      case 'valuation_summary':
        return [false, 'covered_by_primitives'];
      case 'valuation_context':
        return depth === 'deep'
          ? [true, 'Conclusion, own-multiples history and peers on deep research', 'supporting']
          : [false, 'valuation_part_not_needed'];
      default:
        return [false, 'valuation_part_not_needed'];
    }
  };
  /* Reading order: summary; then a sensitivity question's analysis first; then the plan's
     focus order; then the default; assumptions and context close the block. */
  const lead = [
    'valuation_cashflow',
    'valuation_editor',
    ...(capexQ ? ['valuation_capex', 'valuation_sensitivity'] : ['valuation_sensitivity']),
    'valuation_scenario_tiles',
    'valuation_bridge',
    'valuation_terminal',
    /* The attribution of a change follows the primitives (a what-if or a follow-up). */
    ...(sensQ ? ['valuation_drivers'] : []),
  ];
  const order = [
    ...(asked ? [] : ['valuation_summary']),
    ...new Set(
      [...lead, ...focus.map((f) => FOCUS_TO_PART[f]).filter(Boolean), ...DEFAULT_ORDER].filter(
        (t) => !LAST.includes(t),
      ),
    ),
    ...LAST,
  ];
  for (const p of parts) {
    const [ok, why, role] = want(p.type);
    if (ok)
      selected.push({
        ...p,
        order: order.indexOf(p.type),
        reason: why,
        supporting: role === 'supporting',
        /* Beside the capex chart the grid takes the other half of the row. */
        ...(p.type === 'valuation_sensitivity' && capexQ && asked
          ? { span: { wide: 6, min: 6, mid: 6 } }
          : {}),
      });
    else rejected.push({ candidate: p, code: why });
  }
  selected.sort((a, b) => a.order - b.order);
  return { selected, rejected, asked };
}
