/**
 * Dividends on the shares held (Dec 27 2026). Pure.
 *
 * Trailing figures only: what was paid per share over the last twelve months, times the shares
 * held now. That is an estimate at today's share count, not income received and not a promise.
 * Special dividends are kept out of the yield and shown apart. A ticker whose history could
 * not be read is named and left out of the coverage, never counted as paying nothing.
 */
const DAY = 86400000;
const r = (x, d = 6) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Median days between regular payments, or null below three payments. */
function interval(dates) {
  const gaps = dates.slice(1).map((d, i) => (Date.parse(d) - Date.parse(dates[i])) / DAY);
  if (gaps.length < 2) return null;
  const s = [...gaps].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
const rhythm = (d) =>
  d == null
    ? null
    : d < 45
      ? 'monthly'
      : d < 135
        ? 'quarterly'
        : d < 270
          ? 'twice a year'
          : 'yearly';

/**
 * @param {object} input
 *   positions: [{ ticker, sector, quantity, price, value }]
 *   dividends: { T: [{ exDate, payDate?, amount, special }] | null }  null: could not be read
 *   asOf: YYYY-MM-DD, trades: the current run's trades or null
 */
export function incomeStudy({ positions, dividends, asOf, trades = null }) {
  const end = Date.parse(asOf);
  const from = iso(end - 365 * DAY);
  const prior = iso(end - 730 * DAY);
  const invested = sum(positions.map((p) => p.value));
  const unread = [];
  const rows = [];
  for (const p of positions) {
    const raw = dividends[p.ticker];
    if (!raw) {
      unread.push(p.ticker || p.name);
      continue;
    }
    const all = raw
      .filter((d) => d.amount > 0 && d.exDate <= asOf)
      .sort((a, b) => (a.exDate < b.exDate ? -1 : 1));
    const reg = all.filter((d) => !d.special);
    const ttm = sum(reg.filter((d) => d.exDate > from).map((d) => d.amount));
    const before = sum(
      reg.filter((d) => d.exDate > prior && d.exDate <= from).map((d) => d.amount),
    );
    const special = sum(all.filter((d) => d.special && d.exDate > from).map((d) => d.amount));
    const gap = interval(reg.slice(-9).map((d) => d.exDate));
    const last = reg.at(-1) || null;
    const quiet = last ? (end - Date.parse(last.exDate)) / DAY : null;
    const covered = reg.length && Date.parse(reg[0].exDate) <= Date.parse(prior) + 120 * DAY;
    rows.push({
      ticker: p.ticker,
      sector: p.sector || null,
      weight: r(p.value / invested),
      perShare: r(ttm, 4),
      yield: p.price > 0 ? r(ttm / p.price) : null,
      income: r(ttm * p.quantity, 2),
      special: r(special * p.quantity, 2),
      /* Growth needs two full years on record and the same number of payments in each. */
      growth: before > 0 && covered && ttm > 0 ? r(ttm / before - 1) : null,
      lastExDate: last?.exDate || null,
      lastAmount: last ? r(last.amount, 4) : null,
      schedule: rhythm(gap),
      status: !reg.length
        ? 'none'
        : gap && quiet > gap * 1.7
          ? 'stopped'
          : ttm > 0
            ? 'paying'
            : 'stopped',
    });
  }
  const covered = sum(rows.map((x) => x.weight));
  const total = sum(rows.map((x) => x.income));
  if (!rows.length) return { status: 'none', reason: 'no dividend history could be read', unread };
  rows.sort((a, b) => b.income - a.income);
  const bySector = new Map();
  for (const x of rows)
    if (x.income > 0)
      bySector.set(
        x.sector || 'Unclassified',
        (bySector.get(x.sector || 'Unclassified') || 0) + x.income,
      );
  /* What the shares held on each ex-date would have paid since the account's current run began. */
  let sinceStart = null;
  if (trades?.length) {
    const start = String(trades[0].created_at).slice(0, 10);
    let paid = 0;
    for (const x of rows)
      for (const d of dividends[x.ticker]) {
        if (d.exDate <= start || d.exDate > asOf) continue;
        const held = sum(
          trades
            .filter(
              (t) =>
                String(t.ticker).toUpperCase() === x.ticker &&
                String(t.created_at).slice(0, 10) < d.exDate,
            )
            .map((t) => (t.trade_type === 'buy' ? 1 : -1) * Number(t.quantity)),
        );
        if (held > 0) paid += held * d.amount;
      }
    sinceStart = { from: start, amount: r(paid, 2) };
  }
  const payers = rows.filter((x) => x.income > 0);
  return {
    status: 'ok',
    asOf,
    coverage: r(covered),
    unread,
    annual: r(total, 2),
    /* On the value of the holdings whose history was read, so a gap does not lower the yield. */
    yield: covered > 0 ? r(total / (invested * covered)) : null,
    payers: payers.length,
    rows: rows.map((x) => ({ ...x, share: total > 0 ? r(x.income / total) : 0 })),
    sectors: [...bySector]
      .map(([sector, income]) => ({ sector, income: r(income, 2), share: r(income / total) }))
      .sort((a, b) => b.income - a.income),
    topShare: payers.length ? r(payers[0].income / total) : null,
    special: r(sum(rows.map((x) => x.special)), 2),
    sinceStart,
  };
}
