/**
 * Exposures the holdings share that sector labels do not show, from Ezana's own datasets
 * (Dec 27 2026). Pure: run-core.js reads the rows.
 *
 * Verified links only: a contract or a disclosed trade is matched by the ticker stored with
 * it. Contracts are obligations to the company in one federal fiscal year, set against the
 * company's reported annual revenue; a company with no row is "none on record", which is not
 * the same as none.
 */
const r = (x, d = 6) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);

/**
 * @param {object} input
 *   positions: [{ ticker, value }], year
 *   contracts: [{ ticker, awarding_agency, total_amount, award_count }]
 *   revenue: { T: { value, periodEnd } }
 */
export function contractExposure({ positions, contracts = [], revenue = {}, year }) {
  const invested = positions.reduce((s, p) => s + p.value, 0);
  const rows = positions
    .map((p) => {
      const own = contracts.filter((c) => c.ticker === p.ticker);
      const amount = own.reduce((s, c) => s + (Number(c.total_amount) || 0), 0);
      const top = [...own].sort((a, b) => b.total_amount - a.total_amount)[0];
      const rev = revenue[p.ticker]?.value;
      return {
        ticker: p.ticker,
        weight: r(p.value / invested),
        amount: r(amount, 0),
        agency: top?.awarding_agency || null,
        ofRevenue: rev > 0 && amount > 0 ? r(amount / rev) : null,
        agencies: own.filter((c) => c.total_amount > 0).map((c) => c.awarding_agency),
      };
    })
    .filter((x) => x.amount > 0)
    .sort((a, b) => (b.ofRevenue ?? 0) - (a.ofRevenue ?? 0) || b.amount - a.amount);
  if (!rows.length)
    return {
      status: 'none',
      reason: 'no federal contracts are on record for these holdings',
      year,
    };
  const by = new Map();
  for (const x of rows)
    for (const a of new Set(x.agencies)) by.set(a, [...(by.get(a) || []), x.ticker]);
  const agency = [...by].sort((a, b) => b[1].length - a[1].length)[0];
  return {
    status: 'ok',
    year,
    rows: rows.map(({ agencies, ...x }) => x),
    /* Weight in companies where contracts are at least a twentieth of revenue. */
    dependent: r(rows.filter((x) => x.ofRevenue >= 0.05).reduce((s, x) => s + x.weight, 0)),
    dependentNames: rows.filter((x) => x.ofRevenue >= 0.05).map((x) => x.ticker),
    common: agency?.[1].length > 1 ? { agency: agency[0], tickers: agency[1] } : null,
  };
}

/** Members' disclosed trades in the holdings. Amounts are disclosed as ranges; counts only. */
export function congressActivity({ positions, trades = [], since }) {
  const held = new Set(positions.map((p) => p.ticker));
  const by = new Map();
  for (const t of trades) {
    if (!held.has(t.ticker)) continue;
    const x = by.get(t.ticker) || {
      ticker: t.ticker,
      buys: 0,
      sells: 0,
      members: new Set(),
      last: null,
    };
    if (/purchase/i.test(t.type)) x.buys += 1;
    else if (/sale/i.test(t.type)) x.sells += 1;
    x.members.add(t.bioguide_id);
    if (!x.last || t.transaction_date > x.last) x.last = t.transaction_date;
    by.set(t.ticker, x);
  }
  const rows = [...by.values()]
    .map((x) => ({ ...x, members: x.members.size }))
    .sort((a, b) => b.buys + b.sells - (a.buys + a.sells));
  return rows.length
    ? { status: 'ok', since, rows, none: [...held].filter((t) => !by.has(t)) }
    : { status: 'none', reason: 'no disclosed trades in these holdings', since };
}

/**
 * Open-market trades by insiders of the companies held (Dec 31 2026). Awards, exercises and tax payments are
 * left out before this. Purchases come first: a sale is often planned long before.
 * @param {{ positions, trades: Array<{ ticker, code, who, date, value }>, since }} q  `since`: the first form read
 */
export function insiderActivity({ positions, trades = [], since }) {
  const weight = new Map(positions.map((p) => [p.ticker, p.weight]));
  const by = new Map();
  const seen = new Set();
  for (const t of trades) {
    /* The same trade on an amended form is one trade. */
    const key = [t.ticker, t.who, t.date, t.code, t.value].join('|');
    if (!weight.has(t.ticker) || !['P', 'S'].includes(t.code) || seen.has(key)) continue;
    seen.add(key);
    const x = by.get(t.ticker) || {
      ticker: t.ticker,
      weight: weight.get(t.ticker) ?? null,
      buyers: new Set(),
      sellers: new Set(),
      bought: 0,
      sold: 0,
      last: null,
    };
    const buy = t.code === 'P';
    (buy ? x.buyers : x.sellers).add(t.who);
    x[buy ? 'bought' : 'sold'] += Number(t.value) || 0;
    if (!x.last || t.date > x.last) x.last = t.date;
    by.set(t.ticker, x);
  }
  const rows = [...by.values()]
    .map((x) => ({ ...x, buyers: x.buyers.size, sellers: x.sellers.size }))
    .sort((a, b) => b.bought - a.bought || b.sold - a.sold);
  return rows.length
    ? { status: 'ok', since, rows, none: [...weight.keys()].filter((t) => !by.has(t)) }
    : { status: 'none', reason: 'no open-market trade by an insider in these holdings', since };
}
