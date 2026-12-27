/**
 * Portfolio components (Dec 27 2026): one contract per component the answer may show, in the
 * same shape as adaptive/component-registry.js. The server drops any component whose data does
 * not pass `validate`, so a panel can be missing but never wrong. No markup comes from a model.
 */
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const some = (a, n = 1) => Array.isArray(a) && a.length >= n;
const C = (label, required, min, empty, a11y, modes, interact, validate) => ({
  label,
  required,
  min,
  empty,
  a11y,
  modes,
  interact,
  validate,
});

export const PORTFOLIO_COMPONENTS = {
  concentration: C(
    'Concentration',
    ['concentration.holdings', 'concentration.sectors'],
    '1 holding',
    'Not shown without a valued holding.',
    'Lists with values in text; bars are decorative.',
    ['compact', 'full'],
    [],
    (p) => (some(p.concentration?.holdings) ? null : 'no holdings'),
  ),
  holdings: C(
    'Holding weights',
    ['concentration.holdings'],
    '1 holding',
    'Not shown without a valued holding.',
    'List with values in text.',
    ['compact', 'full'],
    [],
    (p) => (some(p.concentration?.holdings) ? null : 'no holdings'),
  ),
  sectors: C(
    'Sector weights',
    ['concentration.sectors'],
    '1 sector',
    'Not shown without a classified holding.',
    'List with values in text.',
    ['compact', 'full'],
    [],
    (p) => (some(p.concentration?.sectors) ? null : 'no sectors'),
  ),
  classes: C(
    'Asset classes',
    ['concentration.classes'],
    '1 class',
    'Not shown without holdings.',
    'List with values in text.',
    ['compact', 'full'],
    [],
    (p) => (some(p.concentration?.classes) ? null : 'no classes'),
  ),
  performance: C(
    'Performance against the benchmark',
    ['study.series', 'study.from', 'study.to'],
    '3 shared days; statistics need 20',
    'States why the comparison is missing.',
    'Chart has a text label with both returns; the same figures are in the metric grid.',
    ['compact', 'full'],
    ['rolling (full)'],
    (p) => (some(p.study?.series, 3) ? null : 'too few shared days'),
  ),
  risk: C(
    'Risk contribution',
    ['risk.holdings[].riskShare'],
    '61 shared sessions',
    'States the plan or history that is missing.',
    'Two labelled values per holding.',
    ['compact', 'full'],
    [],
    (p) =>
      p.risk?.status === 'ok' && p.risk.holdings.some((h) => num(h.riskShare))
        ? null
        : 'no risk report',
  ),
  matrix: C(
    'Correlation matrix',
    ['risk.matrix.corr'],
    '61 shared sessions, 2 holdings',
    'Compact shows the closest and least related pairs instead.',
    'A table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.risk?.status === 'ok' && some(p.risk.matrix?.tickers, 2) ? null : 'no matrix'),
  ),
  strategies: C(
    'Strategy cards',
    ['strategies[].{name,why,changes,reduces,adds}'],
    '1 strategy that fits',
    'Not shown when none fits.',
    'Disclosure buttons.',
    ['compact', 'full'],
    ['expand', 'open in the scenario builder'],
    (p) =>
      some(p.strategies) && p.strategies.every((s) => s.name && s.why && s.adds)
        ? null
        : 'no strategy fits',
  ),
  rebalance: C(
    'Scenario builder',
    ['book.holdings'],
    '2 holdings',
    'Not shown below two holdings.',
    'Labelled number inputs; results announced.',
    ['compact', 'full'],
    ['position limit', 'sector limit', 'destination'],
    (p) => (some(p.book?.holdings, 2) ? null : 'too few holdings'),
  ),
  compare: C(
    'Scenarios replayed over past prices',
    ['comparison.rows'],
    '61 shared sessions, 2 allocations',
    'States why it was not run.',
    'Table of figures beside the lines.',
    ['compact', 'full'],
    [],
    (p) => (p.comparison?.status === 'ok' && some(p.comparison.rows, 2) ? null : 'not run'),
  ),
  stress: C(
    'Shock arithmetic',
    ['stress.rows', 'stress.assumption'],
    '1 affected holding',
    'States what is missing.',
    'List with values in text.',
    ['compact', 'full'],
    [],
    (p) => (some(p.stress?.rows) && p.stress.assumption ? null : 'no shock'),
  ),
  attribution: C(
    'Contribution by holding',
    ['attribution.rows', 'attribution.total'],
    '1 trade',
    'Mock accounts only: other accounts have cash flows Sonar cannot see.',
    'List with signed values.',
    ['compact', 'full'],
    [],
    (p) => (some(p.attribution?.rows) && num(p.attribution.total) ? null : 'no trades'),
  ),
  fits: C(
    'Benchmark fit',
    ['fits[].r2'],
    '20 shared days, 2 benchmarks',
    'Not shown without two benchmarks.',
    'Table.',
    ['compact', 'full'],
    [],
    (p) => (some(p.fits, 2) ? null : 'too few benchmarks'),
  ),
  overlap: C(
    'Fund overlap',
    ['overlap.rows'],
    '1 fund with a public filing',
    'States which funds have no public holdings.',
    'Table.',
    ['compact', 'full'],
    [],
    (p) => (some(p.overlap?.rows) ? null : 'no fund holdings'),
  ),
  candidates: C(
    'Research candidates',
    ['strategies[].candidates'],
    '1 measured fund',
    'Not shown without a measured fund.',
    'Table.',
    ['full'],
    [],
    (p) => (p.strategies?.some((s) => some(s.candidates)) ? null : 'none measured'),
  ),
  freshness: C(
    'Data and methods',
    ['freshness'],
    'always',
    'Always shown.',
    'Disclosure.',
    ['compact', 'full'],
    ['expand'],
    (p) => (p.freshness ? null : 'missing'),
  ),
};

/** The components that may render, in order, and why any was left out. */
export function selectComponents(payload, wanted) {
  const shown = [];
  const omitted = [];
  for (const id of [...new Set(wanted)]) {
    const c = PORTFOLIO_COMPONENTS[id];
    const why = c ? c.validate(payload) : 'unknown component';
    if (why) omitted.push({ id, why });
    else shown.push(id);
  }
  return { shown, omitted };
}
