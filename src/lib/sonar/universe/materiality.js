/**
 * How large something is, against a stated measure (Phase VII-B, Dec 29 2026).
 *
 * "Material" is always material to something. Each basis has its own measure, and its own line where one exists
 * outside this code. There is no line for all of them. Being unlikely to be chance is a different thing and is
 * never used here. Without the measure to set it against, the answer is what is missing, not a guess. Pure.
 */
import { ok, pct } from '../scenario/figures.js';
import { median } from './measures.js';

export const MATERIALITY_VERSION = 'materiality-v2';
const B = (label, of, line = null, why = null) => ({ label, of, line, why });
export const BASES = {
  revenue: B('Share of revenue', 'revenue'),
  /* The only one with a line outside this code, and it is about customers and nothing else. */
  customer: B(
    'One customer’s share of revenue',
    'revenue',
    0.1,
    'US accounting rules make a company disclose a customer from 10% of revenue',
  ),
  /* Two sources and two calendars, so it is a scale and not a share (finance/procurement.js). */
  procurement: B('Commitments against revenue', 'a year’s revenue'),
  operating_income: B('Share of operating income', 'operating income'),
  assets: B('Share of total assets', 'total assets'),
  cash_flow: B('Share of cash from operations', 'cash from operations'),
  debt: B('Share of total debt', 'total debt'),
  invested: B('Share of invested value', 'invested value'),
  change: B('Change against a year before', 'the same figure a year before'),
  among_peers: B('Distance from the middle company', 'the spread between the companies read'),
  company_statement: B('Stated by the company', 'the company’s own filing'),
};

/**
 * @param {string} basis  a key of BASES
 * @param {{ amount?: number, against?: number, period?: string, quote?: string }} x
 * @returns {{ basis, label, value, text, line, crosses, missing }}
 */
export function materiality(
  basis,
  { amount = null, against = null, period = null, quote = null } = {},
) {
  const b = BASES[basis];
  if (!b) throw new Error(`Unknown basis ${basis}`);
  const as = (x) => ({
    version: MATERIALITY_VERSION,
    basis,
    label: b.label,
    value: null,
    text: null,
    line: b.line,
    crosses: null,
    missing: null,
    period,
    ...x,
  });
  if (basis === 'company_statement')
    return quote
      ? as({ text: 'The company names it in its own filing' })
      : as({ missing: 'a quote from the filing' });
  if (!ok(amount)) return as({ missing: 'the amount' });
  if (!ok(against) || !(against > 0)) return as({ missing: b.of });
  const value = Math.abs(amount) / against;
  return as({
    value,
    text: `${basis === 'procurement' ? 'equal to ' : ''}${pct(value)} of ${b.of}${period ? `, ${period}` : ''}`,
    crosses: b.line == null ? null : value >= b.line,
  });
}

/** Ten companies before one can be called unusual among them. */
export const LEAST_PEERS = 10;
const FAR = 2.5;
/**
 * Whether one value is far from the others, by the middle distance from the middle company. An average and its
 * spread would be moved by the very value being asked about.
 */
export function amongPeers(value, all) {
  const v = (all || []).filter(ok);
  if (!ok(value)) return { status: 'none', why: 'the company’s own figure is missing' };
  if (v.length < LEAST_PEERS)
    return {
      status: 'none',
      why: `${v.length} companies have this figure, and ${LEAST_PEERS} are needed`,
    };
  const mid = median(v);
  const spread = 1.4826 * median(v.map((x) => Math.abs(x - mid)));
  if (!(spread > 0)) return { status: 'none', why: 'the companies do not differ' };
  const distance = (value - mid) / spread;
  return { status: 'ok', middle: mid, distance, far: Math.abs(distance) >= FAR, of: v.length };
}
