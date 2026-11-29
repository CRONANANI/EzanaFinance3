/**
 * Sonar 6.6: which valuation models fit which business. Pure.
 *
 * Classification uses the provider's sector and industry labels (and simple financial
 * facts: revenue, operating income). Banks, insurers and REITs are not put through the
 * unlevered enterprise DCF or EV multiples: debt and deposits are their raw material, so
 * enterprise value and FCFF do not describe them. Pre-revenue companies have no revenue to
 * project. A model that is not implemented for a type reports "Unsupported for this
 * business type"; nothing is silently replaced with another method.
 */
import { STATUS } from './contracts';

export const BUSINESS_TYPES = {
  nonfinancial: 'Nonfinancial operating company',
  bank: 'Bank or lender',
  insurer: 'Insurer',
  reit: 'Real estate investment trust',
  asset_manager: 'Asset manager or broker',
  pre_revenue: 'Pre-revenue company',
  commodity_producer: 'Commodity producer',
  loss_making: 'Loss-making operating company',
};

/* Models available in 6.6, and those designed for later releases (not operational). */
export const MODELS = {
  fcff_dcf: { label: 'Unlevered enterprise DCF', operational: true },
  comps_ev: { label: 'EV multiples', operational: true },
  comps_equity: { label: 'Equity multiples (P/E, P/FCF)', operational: true },
  ddm: { label: 'Dividend discount model', operational: false },
  residual_income: { label: 'Residual income model', operational: false },
  sotp: { label: 'Sum of the parts', operational: false },
  nav: { label: 'Net asset value (resources)', operational: false },
  ffo: { label: 'REIT FFO/AFFO', operational: false },
};

const has = (s, re) => re.test(String(s || ''));

export function classifyBusiness({ sector, industry, revenue = null, operatingIncome = null } = {}) {
  const i = String(industry || '');
  const s = String(sector || '');
  if (has(i, /\bREIT\b|real estate investment trust/i)) return 'reit';
  if (has(i, /insurance|reinsurance/i)) return 'insurer';
  if (has(i, /\bbank|banks\b|savings|thrift|credit services|mortgage finance/i)) return 'bank';
  if (has(i, /asset management|capital markets|brokerage|financial exchanges/i)) return 'asset_manager';
  if (typeof revenue === 'number' && revenue <= 0) return 'pre_revenue';
  if (has(i, /oil & gas e&p|exploration|gold|silver|copper|coal|uranium|other precious metals|steel/i)) return 'commodity_producer';
  if (typeof operatingIncome === 'number' && operatingIncome < 0) return 'loss_making';
  if (has(s, /financial/i) && !i) return 'bank';
  return 'nonfinancial';
}

/**
 * -> { type, label, models: { [model]: { supported, status, reason } } }
 */
export function modelApplicability(meta = {}) {
  const type = classifyBusiness(meta);
  const models = {};
  const set = (m, supported, reason = null, status = supported ? null : STATUS.UNSUPPORTED) => {
    models[m] = { label: MODELS[m].label, supported: supported && MODELS[m].operational, status: MODELS[m].operational ? status : 'not_implemented', reason: MODELS[m].operational ? reason : 'Designed for a later release; not operational in 6.6.' };
  };
  const financial = ['bank', 'insurer', 'reit', 'asset_manager'].includes(type);
  set('fcff_dcf', !financial && type !== 'pre_revenue', financial ? 'Unsupported for this business type: an unlevered operating DCF does not describe a balance-sheet business.' : type === 'pre_revenue' ? 'Unsupported for this business type: there is no revenue to project.' : type === 'commodity_producer' ? 'Supported with care: results depend on commodity price assumptions the model does not forecast.' : type === 'loss_making' ? 'Supported with care: negative operating income makes the value depend on a margin turnaround assumption.' : null);
  set('comps_ev', !financial && type !== 'pre_revenue', financial ? 'Unsupported for this business type: EV multiples are not meaningful for banks, insurers or REITs.' : null);
  set('comps_equity', type !== 'pre_revenue', type === 'pre_revenue' ? 'Unsupported: no earnings or cash flow to divide into.' : null);
  for (const m of ['ddm', 'residual_income', 'sotp', 'nav', 'ffo']) set(m, false);
  return { type, label: BUSINESS_TYPES[type], models };
}
