/**
 * Sonar 6.6: which modelling operations a question needs. Pure and deterministic.
 *
 * The planner reads the question and returns the operations to run and the order in which
 * the answer should present them. A question about one sensitivity gets that sensitivity
 * (and the model it rests on), not the whole workspace. Follow-up assumption changes are
 * detected here too, so the valuation reruns with only those changes.
 */
import { parseAssumptionChanges } from './followup';
import { isCompanyScreenText } from '../macro/route.js';

export const OPERATIONS = [
  'financial_statements',
  'normalize_periods',
  'performance',
  'build_dcf',
  'recalculate_dcf',
  'sensitivity',
  'select_peers',
  'multiples',
  'compare_peers',
  'scenarios',
  'compare_scenarios',
  'drivers',
  'reconcile',
  'completeness',
];

const has = (q, re) => re.test(q);

/* Which sensitivity grid a question names (Nov 29 repair): "sensitivity to capex" reads the
   capex against operating margin grid, a discount-rate or terminal question the WACC grid,
   a margin question the growth against margin grid. A grid named next to "sensitivity"
   wins over one merely mentioned elsewhere in the question. */
function preferredGrid(q, sens) {
  if (sens) {
    if (
      /sensitiv\w* (?:to|of|for|on) (?:the )?(?:capex|capital (?:spending|expenditure))|(?:capex|capital (?:spending|expenditure)) sensitiv/.test(
        q,
      )
    )
      return 'capexMargin';
    if (
      /sensitiv\w* (?:to|of|for|on) (?:the )?(?:wacc|discount rate|terminal)|(?:wacc|discount rate|terminal[- ]growth) sensitiv/.test(
        q,
      )
    )
      return 'waccTerminalGrowth';
    if (/sensitiv\w* (?:to|of|for|on) (?:the )?(?:operating )?margins?|margin sensitiv/.test(q))
      return 'growthMargin';
  }
  return has(q, /margin/) ? 'growthMargin' : null;
}

/**
 * -> { ops: string[], focus: string[] (presentation order), changes: parsed follow-up
 *      changes or null, isModelling: boolean }
 */
export function planModelling(question) {
  const q = String(question || '').toLowerCase();
  const changes = parseAssumptionChanges(question);
  const dcf = has(
    q,
    /\bdcf\b|discounted cash flow|intrinsic value|fair value|what is .* worth|valuation model/,
  );
  const sens = has(q, /sensitiv|how much does .* change|what if|if .* (stays|remains|rises|falls)/);
  const scen = has(q, /\bbull\b|\bbear\b|\bbase case\b|scenario/);
  const comps = has(
    q,
    /peer|comparable|comps\b|relative valuation|ev\/ebitda|ev\/revenue|p\/e\b|multiple|compare .* (and|with|against|vs\.?)/,
  );
  const drivers = has(
    q,
    /which assumptions|what drives|drivers?|matter most|why does .* (imply|differ)/,
  );
  const assumptions = has(q, /assumption|show .* (inputs|model)/);
  const perf = has(
    q,
    /margin|free cash flow|fcf|cash conversion|roic|return on|leverage|debt|growth rate|financial health|capex/,
  );
  /* Benchmark validation (Nov 30 2026): "operating margins above 25%" in a screen over a
     set of companies is a screen condition, not an assumption change to one model. */
  const recalc = !changes.unrecognized && !isCompanyScreenText(question);
  const ops = new Set();
  const focus = [];
  if (recalc) {
    ops.add('recalculate_dcf');
    focus.push('summary', 'assumptions', 'drivers');
  }
  if (dcf) {
    ['financial_statements', 'normalize_periods', 'build_dcf'].forEach((o) => ops.add(o));
    focus.push('summary', 'forecast', 'assumptions');
  }
  if (sens) {
    ops.add('build_dcf');
    ops.add('sensitivity');
    focus.push('sensitivity');
  }
  if (scen) {
    ops.add('build_dcf');
    ops.add('scenarios');
    ops.add('compare_scenarios');
    focus.push('scenarios', 'drivers');
  }
  if (comps) {
    ['select_peers', 'multiples', 'compare_peers'].forEach((o) => ops.add(o));
    focus.push('comps');
  }
  if (drivers) {
    ops.add('build_dcf');
    ops.add('sensitivity');
    ops.add('drivers');
    focus.push('drivers', 'sensitivity');
  }
  if (assumptions) focus.push('assumptions', 'integrity');
  if (perf) {
    ops.add('performance');
    focus.push('performance');
  }
  /* A direction with no magnitude: show the sensitivity for that driver, never a guessed number. */
  const SENS_FOR = {
    capexPct: 'capexMargin',
    ebitMargin: 'growthMargin',
    growth: 'growthMargin',
    wacc: 'waccTerminalGrowth',
    terminalGrowth: 'waccTerminalGrowth',
  };
  const needsMagnitude = (changes.directional || []).map((d) => ({
    ...d,
    sensitivity: SENS_FOR[d.key],
  }));
  if (needsMagnitude.length) {
    ops.add('build_dcf');
    ops.add('sensitivity');
    focus.unshift('sensitivity', 'drivers');
  }
  /* Why the DCF and the comparable values differ: both models plus the reconciliation. */
  const reconcile =
    (dcf || has(q, /intrinsic|dcf/)) &&
    comps &&
    has(q, /disagree|differ|gap|reconcil|why|versus|vs\.?|against/);
  if (reconcile) {
    ['build_dcf', 'select_peers', 'multiples', 'compare_peers', 'reconcile'].forEach((o) =>
      ops.add(o),
    );
    focus.unshift('reconcile');
  }
  const isModelling = ops.size > 0;
  if (isModelling) {
    ops.add('completeness');
    focus.push('integrity');
  }
  return {
    ops: [...ops],
    focus: [...new Set(focus)],
    changes: recalc ? changes : null,
    needsMagnitude,
    preferredSensitivity: needsMagnitude[0]?.sensitivity || preferredGrid(q, sens),
    isModelling,
  };
}
