/**
 * Illustrative allocation models (Dec 6 2026), moved unchanged from the former MPT and
 * Black-Litterman cards so the Portfolio workspace keeps their behaviour.
 *
 * Neither is an optimizer. The repository has no mean-variance or Black-Litterman solver
 * (no covariance matrix of asset classes, no market-cap equilibrium weights), so:
 *  - riskTemplate() interpolates between a defensive and an aggressive template by the
 *    risk-tolerance slider. It is not an efficient-frontier solution.
 *  - viewTilt() adds weight to one asset class and removes it from another in proportion
 *    to confidence, then rebalances bonds to 100%. It is not a Black-Litterman posterior.
 * The page labels both "Illustrative model" and shows no frontier and no expected returns.
 */

export const RISK_TEMPLATES = {
  defensive: { Stocks: 25, Bonds: 55, 'Real Estate': 10, Commodities: 5, Cash: 5 },
  aggressive: { Stocks: 80, Bonds: 10, 'Real Estate': 5, Commodities: 4, Cash: 1 },
};

export function riskTemplate(risk) {
  const t = Math.max(0, Math.min(1, Number(risk) / 100));
  const { defensive, aggressive } = RISK_TEMPLATES;
  const out = {};
  for (const k of Object.keys(defensive)) {
    out[k] = Math.round(defensive[k] + (aggressive[k] - defensive[k]) * t);
  }
  const diff = 100 - Object.values(out).reduce((a, b) => a + b, 0);
  if (diff !== 0) out.Stocks = Math.max(0, out.Stocks + diff);
  return out;
}

export function riskVerdict(risk) {
  if (risk < 30) return 'Capital preservation: bond-heavy template.';
  if (risk < 60) return 'Balanced: equities lead with a bond ballast.';
  if (risk < 85) return 'Growth-oriented: equity-heavy template with larger drawdowns.';
  return 'Aggressive: near the maximum equity template.';
}

export const VIEW_BASELINE = {
  'US Large': 40,
  'US Small': 10,
  'Intl Dev': 15,
  EM: 10,
  Bonds: 20,
  'REITs / Gold': 5,
};

export function viewTilt(baseline, bullish, bearish, confidence) {
  const c = Math.max(0, Math.min(1, Number(confidence) / 100));
  const out = { ...baseline };
  if (bullish && out[bullish] != null)
    out[bullish] = Math.min(60, out[bullish] + Math.round(10 * c));
  if (bearish && out[bearish] != null && bearish !== bullish)
    out[bearish] = Math.max(0, out[bearish] - Math.round(8 * c));
  const diff = 100 - Object.values(out).reduce((a, b) => a + b, 0);
  if (diff !== 0) out.Bonds = Math.max(0, out.Bonds + diff);
  return out;
}

/**
 * The reader's current mix in the model's buckets, only where the holdings say so: equity
 * holdings are Stocks (MPT) or US equities (the views model, compared with its US Large
 * plus US Small, since holdings carry no size class), cash is Cash, anything else is "Not mapped" rather
 * than a guessed bucket.
 */
export function currentMix(positions, cash, model = 'mpt') {
  const list = positions || [];
  const equity = list
    .filter((p) => !p.type || /stock|equity|common/.test(p.type))
    .reduce((s, p) => s + p.value, 0);
  const other = list.reduce((s, p) => s + p.value, 0) - equity;
  const c = Math.max(0, Number(cash) || 0);
  const total = equity + other + c;
  if (!(total > 0)) return null;
  const key = model === 'mpt' ? 'Stocks' : 'US equities';
  const out = { [key]: (equity / total) * 100 };
  if (model === 'mpt') out.Cash = (c / total) * 100;
  if (other > 0) out['Not mapped'] = (other / total) * 100;
  if (model !== 'mpt' && c > 0) out['Not mapped'] = (out['Not mapped'] || 0) + (c / total) * 100;
  return out;
}
