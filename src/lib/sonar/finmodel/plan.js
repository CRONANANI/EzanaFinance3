/**
 * Sonar 6.6: which modelling operations a question needs. Pure and deterministic.
 *
 * The planner reads the question and returns the operations to run and the order in which
 * the answer should present them. A question about one sensitivity gets that sensitivity
 * (and the model it rests on), not the whole workspace. Follow-up assumption changes are
 * detected here too, so the valuation reruns with only those changes.
 */
import { parseAssumptionChanges } from './followup';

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

/**
 * -> { ops: string[], focus: string[] (presentation order), changes: parsed follow-up
 *      changes or null, isModelling: boolean }
 */
export function planModelling(question) {
  const q = String(question || '').toLowerCase();
  const changes = parseAssumptionChanges(question);
  const dcf = has(q, /\bdcf\b|discounted cash flow|intrinsic value|fair value|what is .* worth|valuation model/);
  const sens = has(q, /sensitiv|how much does .* change|what if|if .* (stays|remains|rises|falls)/);
  const scen = has(q, /\bbull\b|\bbear\b|\bbase case\b|scenario/);
  const comps = has(q, /peer|comparable|comps\b|relative valuation|ev\/ebitda|ev\/revenue|p\/e\b|multiple|compare .* (and|with|against|vs\.?)/);
  const drivers = has(q, /which assumptions|what drives|drivers?|matter most|why does .* (imply|differ)/);
  const assumptions = has(q, /assumption|show .* (inputs|model)/);
  const perf = has(q, /margin|free cash flow|fcf|cash conversion|roic|return on|leverage|debt|growth rate|financial health|capex/);
  const recalc = !changes.unrecognized;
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
  const SENS_FOR = { capexPct: 'capexMargin', ebitMargin: 'growthMargin', growth: 'growthMargin', wacc: 'waccTerminalGrowth', terminalGrowth: 'waccTerminalGrowth' };
  const needsMagnitude = (changes.directional || []).map((d) => ({ ...d, sensitivity: SENS_FOR[d.key] }));
  if (needsMagnitude.length) {
    ops.add('build_dcf');
    ops.add('sensitivity');
    focus.unshift('sensitivity', 'drivers');
  }
  /* Why the DCF and the comparable values differ: both models plus the reconciliation. */
  const reconcile = (dcf || has(q, /intrinsic|dcf/)) && comps && has(q, /disagree|differ|gap|reconcil|why|versus|vs\.?|against/);
  if (reconcile) {
    ['build_dcf', 'select_peers', 'multiples', 'compare_peers', 'reconcile'].forEach((o) => ops.add(o));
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
    preferredSensitivity: needsMagnitude[0]?.sensitivity || (has(q, /margin/) ? 'growthMargin' : null),
    isModelling,
  };
}
