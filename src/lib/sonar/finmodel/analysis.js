/**
 * Sonar 6.6: scenarios, sensitivity tables and valuation-driver attribution. Pure.
 *
 * Scenarios change business assumptions (growth, margins, capex, working capital, tax,
 * discount rate, terminal) and rerun the whole DCF; they never scale a final value. Each
 * scenario returns its full resolved assumption set beside its result.
 *
 * Every sensitivity cell is an independent full DCF run with one or two assumptions
 * changed. Invalid combinations (for example WACC not above terminal growth) are null with a
 * reason, never interpolated. The base cell is marked and equals the baseline run.
 *
 * Driver attribution between two assumption sets switches one driver at a time from the
 * "from" set to the "to" set in a fixed, documented order and records each step's change in
 * value. The steps add up exactly to the total change. Because effects interact, the same
 * walk in reverse order is also computed; the difference for each driver is reported as its
 * interaction range, so an order-dependent split is never presented as the only answer.
 */
import { ASSUMPTION_SOURCE, isNum, valueOf } from './contracts';
import { outputOf, perYear, runDcf } from './dcf';

/** A copy of the spec with some assumptions replaced (terminal fields merged). */
export function withAssumptions(spec, patch = {}) {
  const A = { ...(spec.assumptions || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'terminal') A.terminal = { ...(A.terminal || {}), ...v };
    else A[k] = v;
  }
  return { ...spec, assumptions: A };
}

const n = (spec) => valueOf(spec.horizon) ?? 5;
const path = (spec, key) => perYear(spec.assumptions?.[key], n(spec));
const shift = (arr, d) => (arr ? arr.map((v) => v + d) : null);
const scale = (arr, f) => (arr ? arr.map((v) => v * f) : null);

/**
 * The default illustrative scenarios. These are model assumptions for testing the
 * valuation's range, not forecasts, consensus or guidance, and they carry no probabilities.
 */
export const DEFAULT_SCENARIOS = [
  {
    id: 'bear',
    label: 'Bear',
    description: 'Illustrative: slower growth, lower margins, heavier reinvestment and a higher discount rate.',
    changes: { growth: -0.03, ebitMargin: -0.02, capexPct: 0.01, nwcScale: 1.5, wacc: 0.01, terminalGrowth: -0.005 },
  },
  { id: 'base', label: 'Base', description: 'The selected central assumptions.', changes: {} },
  {
    id: 'bull',
    label: 'Bull',
    description: 'Illustrative: faster growth, higher margins, lighter reinvestment and a lower discount rate.',
    changes: { growth: 0.03, ebitMargin: 0.02, capexPct: -0.01, nwcScale: 0.75, wacc: -0.005, terminalGrowth: 0.0025 },
  },
];

/** Apply a scenario's changes to a spec's assumptions; unchanged assumptions are kept as is. */
export function scenarioSpec(spec, changes = {}) {
  const patch = {};
  if (isNum(changes.growth)) patch.growth = shift(path(spec, 'growth'), changes.growth);
  if (isNum(changes.ebitMargin)) patch.ebitMargin = shift(path(spec, 'ebitMargin'), changes.ebitMargin);
  if (isNum(changes.capexPct)) patch.capexPct = shift(path(spec, 'capexPct'), changes.capexPct).map((v) => Math.max(0, v));
  if (isNum(changes.nwcScale)) patch.nwcPct = scale(path(spec, 'nwcPct'), changes.nwcScale);
  if (isNum(changes.taxRate)) patch.taxRate = shift(path(spec, 'taxRate'), changes.taxRate);
  if (isNum(changes.wacc)) patch.wacc = valueOf(spec.assumptions.wacc) + changes.wacc;
  const term = spec.assumptions?.terminal || {};
  if (isNum(changes.terminalGrowth) && valueOf(term.method) === 'perpetuity')
    patch.terminal = { growth: valueOf(term.growth) + changes.terminalGrowth };
  if (isNum(changes.exitMultiple) && valueOf(term.method) === 'exit_multiple')
    patch.terminal = { multiple: valueOf(term.multiple) + changes.exitMultiple };
  if (changes.assumptions) Object.assign(patch, changes.assumptions);
  return withAssumptions(spec, patch);
}

export function runScenarios(spec, defs = DEFAULT_SCENARIOS) {
  return defs.map((d) => {
    const s = scenarioSpec(spec, d.changes);
    const res = runDcf(s);
    return {
      id: d.id,
      label: d.label,
      description: d.description || null,
      source: d.id === 'base' ? 'model_assumption' : ASSUMPTION_SOURCE.ILLUSTRATIVE,
      /* QA Nov 29: the bear and bull increments are illustrative model assumptions, not
         forecasts, consensus or guidance; the label travels with the result. */
      illustrative: d.id !== 'base',
      changes: d.changes,
      assumptions: res.assumptions || null,
      status: res.status,
      issues: res.issues,
      enterpriseValue: outputOf(res, 'enterpriseValue'),
      equity: outputOf(res, 'equity'),
      perShare: outputOf(res, 'perShare'),
      upside: res.market?.verified ? res.market.upside : null,
      terminalShare: res.terminal?.shareOfEv ?? null,
      fcff: (res.years || []).map((y) => y.fcff),
    };
  });
}

/* ── Sensitivity ─────────────────────────────────────────────────────── */

const PARAMS = {
  wacc: { label: 'WACC', apply: (s, v) => withAssumptions(s, { wacc: v }), kind: 'absolute' },
  terminalGrowth: { label: 'Terminal growth', apply: (s, v) => withAssumptions(s, { terminal: { growth: v } }), kind: 'absolute' },
  exitMultiple: { label: 'Exit multiple', apply: (s, v) => withAssumptions(s, { terminal: { multiple: v } }), kind: 'absolute' },
  growthShift: { label: 'Revenue growth change', apply: (s, d) => withAssumptions(s, { growth: shift(path(s, 'growth'), d) }), kind: 'shift' },
  marginShift: { label: 'Operating margin change', apply: (s, d) => withAssumptions(s, { ebitMargin: shift(path(s, 'ebitMargin'), d) }), kind: 'shift' },
  capexShift: {
    label: 'Capex share of revenue change',
    apply: (s, d) => withAssumptions(s, { capexPct: path(s, 'capexPct').map((v) => v + d) }),
    kind: 'shift',
    valid: (s, d) => path(s, 'capexPct').every((v) => v + d >= 0),
  },
  ebitdaScale: {
    label: 'Final-year EBITDA change',
    apply: (s, f) => withAssumptions(s, { ebitMargin: scale(path(s, 'ebitMargin'), f), daPct: scale(path(s, 'daPct'), f) }),
    kind: 'scale',
  },
};

function cellValue(spec, output) {
  const res = runDcf(spec);
  const v = outputOf(res, output);
  return v == null
    ? { value: null, reason: (res.issues || []).map((i) => i.detail).join(' ') || 'Not computable.' }
    : { value: v };
}

/**
 * One table: rows x cols, each cell a full model run. `rowValues`/`colValues` are absolute
 * values for absolute parameters, deltas for shifts and factors for scales. `base` gives the
 * baseline row and column values so the base cell can be marked.
 */
export function sensitivityTable(spec, { row, rowValues, col, colValues, output = 'perShare', baseRow, baseCol, illustrative = true }) {
  const R = PARAMS[row];
  const C = PARAMS[col];
  if (!R || !C) throw new Error('Unknown sensitivity parameter');
  const fallback = output === 'perShare' && outputOf(runDcf(spec), 'perShare') == null ? 'enterpriseValue' : output;
  const cells = rowValues.map((rv) =>
    colValues.map((cv) => {
      if ((R.valid && !R.valid(spec, rv)) || (C.valid && !C.valid(spec, cv)))
        return { value: null, reason: 'Capex share of revenue cannot be negative.' };
      const out = cellValue(C.apply(R.apply(spec, rv), cv), fallback);
      return { ...out, base: rv === baseRow && cv === baseCol };
    }),
  );
  return {
    row: { key: row, label: R.label, kind: R.kind, values: rowValues },
    col: { key: col, label: C.label, kind: C.kind, values: colValues },
    output: fallback,
    illustrative,
    note: 'Every cell is a full recalculation of the model. Ranges are illustrative.',
    cells,
  };
}

/** The standard 6.6 tables for a spec (each only when it applies). */
export function standardSensitivities(spec) {
  const out = {};
  const w = valueOf(spec.assumptions.wacc);
  const term = spec.assumptions.terminal || {};
  const steps = [-0.01, -0.005, 0, 0.005, 0.01];
  if (valueOf(term.method) === 'perpetuity') {
    const g = valueOf(term.growth);
    out.waccTerminalGrowth = sensitivityTable(spec, {
      row: 'wacc',
      rowValues: steps.map((d) => w + d),
      col: 'terminalGrowth',
      colValues: steps.map((d) => g + d),
      baseRow: w,
      baseCol: g,
    });
  } else {
    const m = valueOf(term.multiple);
    out.exitMultipleEbitda = sensitivityTable(spec, {
      row: 'exitMultiple',
      rowValues: [-4, -2, 0, 2, 4].map((d) => m + d).filter((v) => v > 0),
      col: 'ebitdaScale',
      colValues: [0.8, 0.9, 1, 1.1, 1.2],
      baseRow: m,
      baseCol: 1,
    });
  }
  out.growthMargin = sensitivityTable(spec, {
    row: 'growthShift',
    rowValues: [-0.04, -0.02, 0, 0.02, 0.04],
    col: 'marginShift',
    colValues: [-0.04, -0.02, 0, 0.02, 0.04],
    baseRow: 0,
    baseCol: 0,
  });
  out.capexMargin = sensitivityTable(spec, {
    row: 'capexShift',
    rowValues: [-0.04, -0.02, 0, 0.02, 0.04],
    col: 'marginShift',
    colValues: [-0.04, -0.02, 0, 0.02, 0.04],
    baseRow: 0,
    baseCol: 0,
  });
  return out;
}

/* ── Drivers ─────────────────────────────────────────────────────────── */

export const DRIVER_ORDER = [
  ['growth', 'Revenue growth'],
  ['ebitMargin', 'Operating margin'],
  ['capexPct', 'Capital expenditure'],
  ['daPct', 'Depreciation and amortization'],
  ['nwcPct', 'Working capital investment'],
  ['taxRate', 'Cash tax rate'],
  ['wacc', 'Discount rate'],
  ['terminal', 'Terminal assumptions'],
  ['shares', 'Diluted share count'],
];

function apply(spec, from, to, key) {
  if (key === 'shares') return { ...spec, shares: to.shares };
  return withAssumptions(spec, { [key]: to.assumptions?.[key] });
}

function walk(fromSpec, toSpec, order, output) {
  let cur = fromSpec;
  let v = outputOf(runDcf(cur), output);
  const steps = {};
  for (const [key] of order) {
    const next = apply(cur, fromSpec, toSpec, key);
    const nv = outputOf(runDcf(next), output);
    steps[key] = v != null && nv != null ? nv - v : null;
    cur = next;
    v = nv;
  }
  return steps;
}

/**
 * Explain the change in value from one spec to another, driver by driver.
 * -> { output, from, to, total, steps: [{ key, label, contribution, reverseContribution, interaction }], method }
 */
export function attributeChange(fromSpec, toSpec, { output: wanted = 'perShare' } = {}) {
  let output = wanted;
  let a = outputOf(runDcf(fromSpec), output);
  let b = outputOf(runDcf(toSpec), output);
  if ((a == null || b == null) && output === 'perShare') {
    output = 'enterpriseValue';
    a = outputOf(runDcf(fromSpec), output);
    b = outputOf(runDcf(toSpec), output);
  }
  if (a == null || b == null) return { output, from: a, to: b, total: null, steps: [], method: null, error: 'One of the two models has no valid value to compare.' };
  const forward = walk(fromSpec, toSpec, DRIVER_ORDER, output);
  const reverse = walk(fromSpec, toSpec, [...DRIVER_ORDER].reverse(), output);
  const steps = DRIVER_ORDER.map(([key, label]) => ({
    key,
    label,
    contribution: forward[key],
    reverseContribution: reverse[key],
    interaction: forward[key] != null && reverse[key] != null ? forward[key] - reverse[key] : null,
  })).filter((s) => s.contribution != null && (Math.abs(s.contribution) > 1e-9 || Math.abs(s.reverseContribution || 0) > 1e-9));
  const sum = steps.reduce((s, x) => s + x.contribution, 0);
  return {
    output,
    from: a,
    to: b,
    total: b - a,
    residual: b - a - sum,
    steps,
    maxInteraction: steps.reduce((m, s) => Math.max(m, Math.abs(s.interaction || 0)), 0),
    method:
      'Sequential substitution in the listed order (each step changes one driver and reruns the full model). The steps sum to the total. The reverse-order walk is shown as the interaction range: where the two differ, the drivers interact and the split depends on order.',
  };
}
