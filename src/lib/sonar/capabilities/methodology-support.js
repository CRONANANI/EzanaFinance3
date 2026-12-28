/**
 * Whether each research methodology can be answered today (Phase IV-B, Dec 27 2026).
 *
 * The state is computed from maturity.js, never asserted: the least-proven evidence a method
 * leads with decides it. `gap` is a limit of the method itself that no amount of maturity
 * removes. A question Sonar cannot answer is still understood: it is named, its limit explained,
 * and the nearest evidence offered.
 *
 *   available     its leading evidence has been read in production, or its figures checked
 *   partial       it runs, with a stated part missing or not yet proven
 *   unsupported   nothing behind it returns the evidence it needs
 *
 * Pure. Not imported by browser code.
 */
import { maturityOf } from './maturity.js';

const M = (id, label, evidence, gap = null, objectives = [id]) => ({
  id,
  label,
  evidence,
  gap,
  objectives,
});
const src = (...ids) => ids.map((id) => ({ id, kind: 'source' }));
const pf = (...ids) => ids.map((id) => ({ id: `portfolio:${id}`, kind: 'portfolio' }));

export const METHOD_SUPPORT = [
  M('fundamentals', 'Fundamental company analysis', src('company_financials', 'peer_financials')),
  M('valuation', 'Valuation', src('company_financials', 'market_snapshot')),
  M('technical', 'Technical analysis', src('price_performance')),
  M('portfolio_performance', 'Portfolio performance', pf('benchmark')),
  M(
    'portfolio_diversification',
    'Portfolio diversification',
    pf('correlation', 'risk_contribution'),
  ),
  M('portfolio_risk', 'Portfolio risk attribution', pf('risk_contribution', 'drawdown')),
  M('portfolio_factor', 'Factor analysis', pf('factor', 'macro')),
  M('government_dependency', 'Government contract dependency', src('contracts_history')),
  M(
    'ownership',
    'Institutional ownership',
    src('institutional_13f'),
    '13F filings list long positions up to 45 days after the quarter ends.',
  ),
  M(
    'political_regulatory',
    'Political and regulatory analysis',
    src('congress_company', 'lobbying_company'),
    'Records show trades, spending and rules. They do not show influence.',
  ),
  M('macro', 'Macroeconomic analysis', src('macro_series', 'macro_country')),
  M(
    'geopolitical_exposure',
    'Geopolitical exposure',
    src('revenue_geo', 'export_controls'),
    'Revenue by region follows each company’s own reporting regions, which are often broad.',
  ),
  M(
    'leadership',
    'Leadership and succession',
    src('news', 'sec_filings'),
    'There is no record of internal succession candidates beyond what the company has published.',
  ),
  M(
    'company_risk',
    'Company risk analysis',
    src('sec_filings', 'company_financials'),
    'Risks are ordered by the exposure on record. No probability is calculated for them.',
  ),
  M(
    'quant_strategy',
    'Quantitative strategy evaluation',
    [{ id: 'composer:backtesting', kind: 'composer' }],
    'Sonar can test following a member of Congress’s disclosed purchases. It does not test price rules or simulate a portfolio.',
  ),
  M(
    'cross_dataset',
    'Cross-dataset investigation',
    src('contracts_history', 'lobbying_company'),
    'Only pairs of datasets that share a company and a period can be compared, and moving together is not a cause.',
    [],
  ),
  M(
    'scenario_analysis',
    'Scenario analysis',
    pf('stress_test'),
    'Scenarios apply past sensitivity to a stated move. They are not forecasts.',
  ),
];

/** @returns {{ id, label, state: 'available'|'partial'|'unsupported', level, evidence, gap }} */
export function supportOf(id, opts) {
  const m = METHOD_SUPPORT.find((x) => x.id === id || x.objectives.includes(id));
  if (!m) return null;
  const read = m.evidence.map((e) => ({ id: e.id, level: maturityOf(e, opts).level }));
  const least = Math.min(...read.map((r) => r.level));
  const most = Math.max(...read.map((r) => r.level));
  const state = most === 0 ? 'unsupported' : least >= 2 && !m.gap ? 'available' : 'partial';
  return { id: m.id, label: m.label, state, level: least, evidence: read, gap: m.gap };
}

export const methodologySupport = (opts) => METHOD_SUPPORT.map((m) => supportOf(m.id, opts));
