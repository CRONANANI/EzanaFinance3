/**
 * Sonar adaptive research: the gross margin sensitivity model (Dec 13 2026). Pure and
 * client-safe (SonarIndustrySections imports it); industry-supply.js re-exports it.
 */
/**
 * The margin model (deterministic; the reader's own assumptions, all in percent):
 *   grossMargin    starting gross margin, % of revenue
 *   materialShare  materials as a share of cost of goods sold
 *   freightShare   freight and logistics as a share of COGS
 *   importShare    imported goods as a share of COGS (what a tariff applies to)
 *   materialChange % change in material costs; freightChange % change in freight
 *   tariffChange   change in the tariff rate, percentage points
 *   passThrough    share of the cost increase recovered through prices, %
 * Revenue is 100. Returns the new margin and its change in percentage points.
 */
export function marginModel(a) {
  const v = (k, lo, hi) => Math.min(hi, Math.max(lo, Number(a?.[k]) || 0));
  const gm = v('grossMargin', 0, 95);
  const cogs = 100 - gm;
  const added =
    cogs *
    ((v('materialShare', 0, 100) / 100) * (v('materialChange', -100, 300) / 100) +
      (v('freightShare', 0, 100) / 100) * (v('freightChange', -100, 300) / 100) +
      (v('importShare', 0, 100) / 100) * (v('tariffChange', -100, 200) / 100));
  const recovered = added * (v('passThrough', 0, 100) / 100);
  const revenue = 100 + recovered;
  const newGm = ((revenue - (cogs + added)) / revenue) * 100;
  return {
    before: Number(gm.toFixed(2)),
    after: Number(newGm.toFixed(2)),
    changePp: Number((newGm - gm).toFixed(2)),
    addedCost: Number(added.toFixed(2)),
    recovered: Number(recovered.toFixed(2)),
  };
}
export const MARGIN_DEFAULTS = {
  grossMargin: 50,
  materialShare: 30,
  freightShare: 8,
  importShare: 60,
  materialChange: 10,
  freightChange: 20,
  tariffChange: 0,
  passThrough: 0,
};
