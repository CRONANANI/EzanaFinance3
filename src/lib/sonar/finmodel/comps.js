/**
 * Sonar 6.6: comparable-company valuation. Pure.
 *
 * A multiple is a numerator/denominator contract. Enterprise-value multiples divide EV by
 * an operating measure available to all capital providers (revenue, EBITDA, EBIT, FCF);
 * equity multiples divide market capitalization by a measure available to shareholders
 * (net income, levered FCF). The registry fixes the pairing, so an EV numerator can never
 * be put over net income or a market cap over EBITDA.
 *
 * A zero or negative denominator is "not meaningful" (NM), recorded with a reason and left
 * out of the peer statistics, never turned into an attractive small number. Peers are
 * compared only on the same period basis (TTM with TTM, last fiscal year with last fiscal
 * year) and the same currency; anything else is excluded with its reason. Outliers (outside
 * 1.5 x the interquartile range) are flagged and, by default, kept in the median (which they
 * barely move) but excluded from the mean; the policy is stated in the result.
 *
 * Implied values apply the peer median to the subject's own denominator. An EV multiple gives
 * an enterprise value, bridged to equity with the subject's cash and debt; an equity
 * multiple gives an equity value directly. A peer median is a reference point, not the
 * subject's fair value, and comps are never averaged with a DCF automatically.
 */
import { ISSUE, STATUS, isNum } from './contracts';

export const MULTIPLES = {
  ev_revenue: { label: 'EV/Revenue', numerator: 'ev', denominator: 'revenue', kind: 'enterprise' },
  ev_ebitda: { label: 'EV/EBITDA', numerator: 'ev', denominator: 'ebitda', kind: 'enterprise' },
  ev_ebit: { label: 'EV/EBIT', numerator: 'ev', denominator: 'ebit', kind: 'enterprise' },
  ev_fcf: { label: 'EV/FCF', numerator: 'ev', denominator: 'fcf', kind: 'enterprise' },
  pe: { label: 'P/E', numerator: 'marketCap', denominator: 'netIncome', kind: 'equity' },
  p_fcf: { label: 'Price/FCF', numerator: 'marketCap', denominator: 'fcf', kind: 'equity' },
  fcf_yield: { label: 'FCF yield', numerator: 'fcf', denominator: 'marketCap', kind: 'yield' },
};

const ENTERPRISE_DENOMS = new Set(['revenue', 'ebitda', 'ebit', 'fcf']);
const EQUITY_DENOMS = new Set(['netIncome', 'fcf']);

/** Reject a custom multiple whose numerator and denominator belong to different claims. */
export function validateMultipleDef(def) {
  if (!def) return { ok: false, error: 'Unknown multiple.' };
  if (def.numerator === 'ev' && !ENTERPRISE_DENOMS.has(def.denominator))
    return { ok: false, error: `Enterprise value cannot be divided by ${def.denominator}: it belongs to equity holders only.` };
  if (def.numerator === 'marketCap' && !EQUITY_DENOMS.has(def.denominator))
    return { ok: false, error: `Market capitalization cannot be divided by ${def.denominator}: it is a measure before debt holders.` };
  return { ok: true };
}

/** Enterprise value of a row: provided EV, else market cap + debt - cash (+ minority). */
export function enterpriseValue(row) {
  if (isNum(row.ev)) return { value: row.ev, derivation: 'provided enterprise value' };
  if (isNum(row.marketCap) && isNum(row.debt) && isNum(row.cash))
    return {
      value: row.marketCap + row.debt - row.cash + (isNum(row.minority) ? row.minority : 0),
      derivation: 'market capitalization + debt - cash' + (isNum(row.minority) ? ' + noncontrolling interests' : ''),
    };
  return { value: null, derivation: null };
}

/** One multiple for one company, with its full contract. */
export function computeMultiple(row, key) {
  const def = MULTIPLES[key];
  const v = validateMultipleDef(def);
  if (!v.ok) return { key, status: 'invalid', reason: v.error, value: null };
  const ev = enterpriseValue(row);
  const num = def.numerator === 'ev' ? ev.value : row[def.numerator];
  const den = def.denominator === 'marketCap' ? row.marketCap : row[def.denominator];
  const base = {
    key,
    label: def.label,
    numerator: { field: def.numerator, value: isNum(num) ? num : null, derivation: def.numerator === 'ev' ? ev.derivation : 'provided' },
    denominator: { field: def.denominator, value: isNum(den) ? den : null },
    period: row.period || null,
    priceAsOf: row.priceAsOf || null,
    currency: row.currency || null,
    formula: `${def.numerator === 'ev' ? 'Enterprise value' : def.numerator === 'marketCap' ? 'Market capitalization' : 'Free cash flow'} / ${def.denominator}`,
  };
  if (!isNum(num) || !isNum(den)) return { ...base, status: 'missing', value: null, reason: 'Numerator or denominator not available.' };
  if (def.kind === 'yield') {
    if (!(den > 0)) return { ...base, status: 'nm', value: null, reason: 'Market capitalization is not positive.' };
    return { ...base, status: 'ok', value: num / den };
  }
  if (!(den > 0)) return { ...base, status: 'nm', value: null, reason: `${def.denominator} is zero or negative, so ${def.label} is not meaningful.` };
  if (!(num > 0)) return { ...base, status: 'nm', value: null, reason: 'The numerator is not positive.' };
  return { ...base, status: 'ok', value: num / den };
}

const quantile = (xs, q) => {
  const v = [...xs].sort((a, b) => a - b);
  if (!v.length) return null;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
};

/**
 * Peer statistics for one multiple. `excludeOutliers` drops IQR outliers from the median too.
 * -> { n, median, mean, p25, p75, outliers: [ticker], used: [ticker] }
 */
export function peerStats(values, { excludeOutliers = false } = {}) {
  const ok = values.filter((x) => isNum(x.value));
  if (!ok.length) return { n: 0, median: null, mean: null, p25: null, p75: null, outliers: [], used: [] };
  const xs = ok.map((x) => x.value);
  const p25 = quantile(xs, 0.25);
  const p75 = quantile(xs, 0.75);
  const iqr = p75 - p25;
  const lo = p25 - 1.5 * iqr;
  const hi = p75 + 1.5 * iqr;
  const outliers = ok.length >= 4 ? ok.filter((x) => x.value < lo || x.value > hi).map((x) => x.ticker) : [];
  const inliers = ok.filter((x) => !outliers.includes(x.ticker));
  const medianSet = excludeOutliers ? inliers : ok;
  return {
    n: ok.length,
    median: quantile(medianSet.map((x) => x.value), 0.5),
    mean: inliers.length ? inliers.reduce((s, x) => s + x.value, 0) / inliers.length : null,
    p25,
    p75,
    outliers,
    used: medianSet.map((x) => x.ticker),
  };
}

export const MAX_MARKET_DATE_GAP_DAYS = 10;
const dayGap = (a, b) => {
  const x = Date.parse(a || '');
  const y = Date.parse(b || '');
  return Number.isFinite(x) && Number.isFinite(y) ? Math.abs(Math.round((y - x) / 86400000)) : null;
};

/**
 * Peer selection: deterministic and explained. Scores each candidate on the shared
 * classification and operating fields that are actually present; a reason is written only
 * from a field both companies have. Coverage reports what was considered, eligible,
 * excluded (with reasons), missing data and selected; the candidate universe is stated as
 * capped, never as an exhaustive industry search.
 */
export function selectPeers(subject, candidates = [], { max = 6, universeNote = null } = {}) {
  const considered = [];
  const excluded = [];
  const missingData = [];
  const eligible = [];
  for (const c of candidates) {
    if (!c?.ticker || c.ticker === subject.ticker) continue;
    considered.push(c.ticker);
    if (subject.currency && c.currency && c.currency !== subject.currency) {
      excluded.push({ ticker: c.ticker, reason: `Reports in ${c.currency}, not ${subject.currency}.` });
      continue;
    }
    if (!isNum(c.marketCap) && !isNum(c.ev)) {
      missingData.push({ ticker: c.ticker, reason: 'No market valuation available.' });
      continue;
    }
    const reasons = [];
    let score = 0;
    if (subject.industry && c.industry && subject.industry === c.industry) {
      score += 3;
      reasons.push(`Same industry (${c.industry})`);
    } else if (subject.sector && c.sector && subject.sector === c.sector) {
      score += 1;
      reasons.push(`Same sector (${c.sector})`);
    }
    /* Only compared on the same basis (QA Nov 29: a fiscal-year figure against a trailing
       year-over-year figure is not a like-for-like similarity). */
    if (isNum(subject.revenueGrowth) && isNum(c.revenueGrowth) && (subject.revenueGrowthBasis || null) === (c.revenueGrowthBasis || null) && Math.abs(subject.revenueGrowth - c.revenueGrowth) <= 0.1) {
      score += 1;
      reasons.push(c.revenueGrowthBasis === 'ttm_yoy' ? 'Trailing revenue growth within 10 points' : 'Revenue growth within 10 points');
    }
    if (isNum(subject.operatingMargin) && isNum(c.operatingMargin) && Math.abs(subject.operatingMargin - c.operatingMargin) <= 0.1) {
      score += 1;
      reasons.push('Trailing operating margin within 10 points');
    }
    if (isNum(subject.marketCap) && isNum(c.marketCap) && c.marketCap > 0) {
      const ratio = subject.marketCap / c.marketCap;
      if (ratio <= 5 && ratio >= 0.2) {
        score += 1;
        reasons.push('Market capitalization within 5x');
      }
    }
    if (!reasons.length) {
      excluded.push({ ticker: c.ticker, reason: 'No shared classification or operating similarity in the available data.' });
      continue;
    }
    eligible.push({ ...c, score, reasons });
  }
  eligible.sort((a, b) => b.score - a.score || String(a.ticker).localeCompare(String(b.ticker)));
  const selected = eligible.slice(0, max);
  for (const e of eligible.slice(max)) excluded.push({ ticker: e.ticker, reason: `Ranked below the ${max} selected peers.` });
  return {
    selected,
    coverage: {
      considered,
      eligible: eligible.map((e) => e.ticker),
      excluded,
      missingData,
      selected: selected.map((s) => s.ticker),
      universe: universeNote || `A capped candidate list of ${considered.length} companies, not an exhaustive industry search.`,
    },
  };
}

/**
 * The full comparable valuation: multiples for subject and peers on a common period basis,
 * peer statistics, the subject's premium or discount, and implied values.
 */
export function compareValuation(subject, peers, { multiples = ['ev_revenue', 'ev_ebitda', 'ev_ebit', 'pe', 'p_fcf', 'fcf_yield'], excludeOutliers = false } = {}) {
  const basis = subject?.period?.basis || null;
  const issues = [];
  const excluded = [];
  const usable = [];
  for (const p of peers || []) {
    if (basis && p.period?.basis !== basis) {
      excluded.push({ ticker: p.ticker, reason: `Period basis ${p.period?.basis || 'unknown'} does not match the subject's ${basis}.` });
      continue;
    }
    if (subject.currency && p.currency && p.currency !== subject.currency) {
      excluded.push({ ticker: p.ticker, reason: `Currency ${p.currency} does not match ${subject.currency}.` });
      continue;
    }
    const gap = dayGap(subject.priceAsOf, p.priceAsOf);
    if (gap != null && gap > MAX_MARKET_DATE_GAP_DAYS) {
      excluded.push({ ticker: p.ticker, reason: `Market value observed ${gap} days apart from the subject's (more than ${MAX_MARKET_DATE_GAP_DAYS}).` });
      continue;
    }
    usable.push(p);
  }
  if (usable.length < (peers || []).length) issues.push({ code: ISSUE.PARTIAL_PEERS, detail: `${excluded.length} peer(s) excluded for period, currency or date mismatch.` });
  const undated = usable.filter((p) => !p.priceAsOf).map((p) => p.ticker);
  if (undated.length)
    issues.push({
      code: ISSUE.DATE_MISMATCH,
      detail: `Market values for ${undated.join(', ')} are the provider's current trailing snapshot without an observation date, so their dates cannot be matched exactly to the subject's.`,
    });
  const table = multiples.map((key) => {
    const subj = computeMultiple(subject, key);
    const peerVals = usable.map((p) => ({ ticker: p.ticker, ...computeMultiple(p, key) }));
    const stats = peerStats(peerVals, { excludeOutliers });
    const def = MULTIPLES[key];
    let relative = null;
    if (subj.status === 'ok' && isNum(stats.median) && stats.median > 0)
      relative = def.kind === 'yield' ? subj.value - stats.median : subj.value / stats.median - 1;
    let implied = null;
    const den = def.denominator === 'marketCap' ? null : subject[def.denominator];
    if (def.kind !== 'yield' && isNum(stats.median) && stats.n >= 3 && isNum(den) && den > 0) {
      const v = stats.median * den;
      if (def.kind === 'enterprise') {
        const bridgeOk = isNum(subject.cash) && isNum(subject.debt);
        const equity = bridgeOk ? v + subject.cash - subject.debt - (isNum(subject.minority) ? subject.minority : 0) : null;
        const positive = equity != null && equity > 0;
        implied = {
          enterpriseValue: v,
          equity: positive ? equity : null,
          perShare: positive && subject.sharesDiluted > 0 ? equity / subject.sharesDiluted : null,
          note: !bridgeOk ? 'Equity value withheld: subject cash or debt not available.' : !positive ? 'Equity value withheld: the implied enterprise value does not cover net debt.' : 'Peer median x subject denominator, bridged with subject cash and debt.',
        };
      } else {
        implied = { enterpriseValue: null, equity: v, perShare: subject.sharesDiluted > 0 ? v / subject.sharesDiluted : null, note: 'Peer median x subject denominator (an equity value).' };
      }
    }
    return { key, label: def.label, kind: def.kind, subject: subj, peers: peerVals, stats, relative, implied };
  });
  const status = usable.length < 3 ? STATUS.PARTIAL : issues.length ? STATUS.COMPLETE_LIMITED : STATUS.COMPLETE;
  return {
    model: 'comparable_multiples',
    status,
    basis,
    currency: subject?.currency || null,
    table,
    excluded,
    issues,
    outlierPolicy: excludeOutliers
      ? 'Outliers outside 1.5x the interquartile range are excluded from the median and mean.'
      : 'Outliers outside 1.5x the interquartile range are flagged, kept in the median and excluded from the mean.',
    note: 'A peer median is a reference point, not a fair value. Comparable values are reported separately from the DCF and are not averaged with it.',
  };
}
