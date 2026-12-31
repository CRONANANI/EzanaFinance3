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
  sector_index: C(
    'Sector weights beside the index',
    ['sectorIndex.rows[].{own,index,gap}'],
    '1 sector on both sides, 85% of the index classified',
    'States what is missing.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.sectorIndex?.status === 'ok' ? null : p.sectorIndex?.reason || 'not compared'),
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
  adjusted: C(
    'Return for the risk taken',
    ['study.adjusted.sharpe', 'study.adjusted.observations'],
    '60 trading days and a dated Treasury yield',
    'States which is missing.',
    'Table; errors are written beside each figure.',
    ['compact', 'full'],
    [],
    (p) =>
      p.study?.adjusted?.status === 'ok' ? null : p.study?.adjusted?.reason || 'not calculated',
  ),
  impact: C(
    'Before and after an addition',
    ['screen.before', 'screen.rows[].impact'],
    '120 shared sessions',
    'States why nothing could be tested.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) =>
      p.screen?.status === 'ok' && some(p.screen.rows) ? null : p.screen?.reason || 'not screened',
  ),
  screen: C(
    'Screening steps and results',
    ['screen.stages', 'screen.rows'],
    '1 instrument that passed',
    'States the step at which none was left.',
    'List of steps with counts, then a table.',
    ['full'],
    [],
    (p) =>
      p.screen?.status === 'ok' && some(p.screen.stages)
        ? null
        : p.screen?.reason || 'not screened',
  ),
  lookthrough: C(
    'Inside the funds',
    ['look.companies', 'look.coverage', 'look.dates'],
    '1 fund with a public filing',
    'Names the funds with no filing.',
    'Lists with values in text; coverage and filing dates in text.',
    ['compact', 'full'],
    [],
    (p) => (p.look?.funds?.length && some(p.look.companies) ? null : 'no fund holdings on file'),
  ),
  fund_matrix: C(
    'Overlap between funds',
    ['fundMatrix.share'],
    '2 funds with public filings',
    'Not shown below two funds.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (some(p.fundMatrix?.tickers, 2) ? null : 'fewer than two funds on file'),
  ),
  income: C(
    'Dividend income',
    ['income.rows', 'income.coverage'],
    '1 holding whose dividend history was read',
    'Names the holdings that could not be read.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) =>
      p.income?.status === 'ok' && some(p.income.rows)
        ? null
        : p.income?.reason || 'no dividend history',
  ),
  geography: C(
    'Where it is based',
    ['look.countries', 'look.coverage.country'],
    '1 holding with a country',
    'Unknown holdings are named, never spread over the rest.',
    'List with values in text, unknown share included.',
    ['compact', 'full'],
    [],
    (p) => (some(p.look?.countries) ? null : 'no country on record'),
  ),
  liquidity: C(
    'Time to sell',
    ['liquidity.rows', 'liquidity.participation'],
    '40 sessions of full-market volume',
    'Holdings without it are named.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.liquidity?.status === 'ok' ? null : p.liquidity?.reason || 'no volume'),
  ),
  factors: C(
    'Factor tilts',
    ['factors.rows[].{value,se}', 'factors.r2'],
    '120 shared sessions',
    'States what is missing.',
    'Table; whether a tilt is clear is written, not only coloured.',
    ['compact', 'full'],
    [],
    (p) => (p.factors?.status === 'ok' ? null : p.factors?.reason || 'not measured'),
  ),
  macro: C(
    'Link with the economy',
    ['macro.rows[].{effect,error}'],
    '120 shared sessions',
    'States what is missing.',
    'Table; whether a link is clear is written, not only coloured.',
    ['compact', 'full'],
    [],
    (p) => (p.macro?.status === 'ok' ? null : p.macro?.reason || 'not measured'),
  ),
  optimize: C(
    'Optimized mixes, tested',
    ['optimum.rows', 'optimum.current.tested'],
    '4 holdings, 172 shared sessions',
    'States what is missing.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.optimum?.status === 'ok' ? null : p.optimum?.reason || 'not run'),
  ),
  thesis: C(
    'Fit with your thesis',
    ['thesis.checks'],
    '1 recorded thesis',
    'Says that none is recorded.',
    'List; pass or miss is written.',
    ['compact', 'full'],
    [],
    (p) => (p.thesis?.status === 'ok' && some(p.thesis.checks) ? null : 'no thesis'),
  ),
  contracts: C(
    'Federal contracts',
    ['contracts.rows'],
    '1 holding with awards',
    'Says that none is on record.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.contracts?.status === 'ok' ? null : 'none on record'),
  ),
  exposures: C(
    'What several holdings share',
    ['exposures.rows[].{held,ofRevenue,tieLabel}'],
    '1 exposure on record',
    'Says that none is on record.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) =>
      p.exposures?.status === 'ok' && (some(p.exposures.rows) || some(p.exposures.links))
        ? null
        : 'none on record',
  ),
  congress: C(
    'Congressional trades',
    ['congress.rows'],
    '1 disclosed trade',
    'Says that none was disclosed.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.congress?.status === 'ok' ? null : 'none disclosed'),
  ),
  insiders: C(
    'Trades by company insiders',
    ['insiders.rows'],
    '1 reported trade',
    'Says that none was reported.',
    'Table with row and column headers.',
    ['compact', 'full'],
    [],
    (p) => (p.insiders?.status === 'ok' ? null : 'none reported'),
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
