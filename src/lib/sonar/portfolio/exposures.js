/**
 * Exposures that several holdings share, by the evidence for each (Phase VII-B, Dec 29 2026; Phase VIII).
 *
 * Five figures that are easily mixed are kept apart, and never stand for one another:
 *
 *   held       invested value in companies tied to it. It is not a loss, and not what they earn from it
 *   ofRevenue  the reported part of those companies' revenue, weighted by what is invested in each
 *   scale      federal commitments against a year of their revenue, by the same weights. Not a part of revenue
 *   link       how the portfolio has moved with a rate, a currency or a price in the past
 *   what if    revenue the holdings would lose on average if those customers bought a tenth less. Only from a share
 *              the companies report themselves
 *
 * A fund is opened to its largest companies, from its newest public filing. A company held directly and inside a
 * fund is one company, with both parts added. What a fund holds beyond those stays unread and is said to be.
 *
 * The exposures overlap: one company can be in several, so they are counted once together and never added up.
 * The records and the rules for what counts are the same as for any group of companies (universe/). Pure.
 */
import { issuerOf } from '../share-class.js';
import { companyRecords } from '../universe/measures.js';
import { TIES, sharedDependencies } from '../universe/dependencies.js';

export const EXPOSURE_VERSION = 'portfolio-exposure-v3';
const r6 = (x) => (Number.isFinite(x) ? Number(x.toFixed(6)) : null);

/**
 * @param {{
 *   positions: Array<{ ticker, value, name?, fund?: boolean }>,  value keeps its sign: a short is negative
 *   contracts?: { year, contracts: Array<{ ticker, awarding_agency, total_amount }>, revenue: object } | null,
 *   disclosures?: Record<string, object[]>,
 *   macro?: { status, rows } | null,
 *   funds?: Record<string, { reportDate, rows: Array<{ ticker, name, pct, asset }> }>,  fund holdings
 *   inside?: string[],   companies inside the funds whose records were read
 *   closed?: string[],   datasets the reader's plan leaves out
 *   now?: Date
 * }} q
 */
export function sharedExposures({
  positions,
  contracts = null,
  disclosures = {},
  macro = null,
  closed = [],
  funds = {},
  inside = [],
  now,
}) {
  const invested = positions.reduce((s, p) => s + Math.abs(p.value), 0);
  if (!(invested > 0)) return { status: 'none', reason: 'nothing is invested' };
  const direct = Object.fromEntries(positions.map((p) => [p.ticker, p.value / invested]));
  const wanted = new Set([...inside, ...positions.filter((p) => !p.fund).map((p) => p.ticker)]);
  /* Another share class of a company that is looked at is the same company. */
  const as = new Map([...wanted].map((t) => [issuerOf(t), t]));
  const known = (t) => (wanted.has(t) ? t : as.get(issuerOf(t)) || null);
  const via = {};
  const opened = [];
  const names = {};
  for (const p of positions.filter((x) => x.fund && funds[x.ticker]?.rows?.length)) {
    let covered = 0;
    let read = 0;
    for (const x of funds[p.ticker].rows) {
      if (x.pct > 0) read += x.pct / 100;
      const t = x.ticker && known(x.ticker);
      if (x.pct > 0 && t && !/^(?:DBT|ABS|ST)/i.test(x.asset || '')) {
        via[t] = (via[t] || 0) + (direct[p.ticker] * x.pct) / 100;
        names[t] ||= x.name;
        covered += x.pct / 100;
      }
    }
    opened.push({
      ticker: p.ticker,
      date: funds[p.ticker].reportDate,
      covered: r6(Math.min(1, covered)),
      /* In the fund and not looked at here: its smaller holdings, and what its filing did not name. */
      unread: r6(Math.max(0, 1 - covered)),
      listed: r6(Math.min(1, read)),
    });
  }
  const weight = { ...direct };
  for (const [t, w] of Object.entries(via)) weight[t] = (weight[t] || 0) + w;
  const own = positions.filter((p) => !p.fund);
  const companies = [
    ...own,
    ...Object.keys(via)
      .filter((t) => !own.some((p) => p.ticker === t))
      .map((ticker) => ({ ticker, name: names[ticker] })),
  ];
  const awards = {};
  for (const c of contracts?.contracts || []) {
    const x = (awards[c.ticker] ||= { year: contracts.year, now: 0, before: 0, agencies: [] });
    const v = Number(c.total_amount) || 0;
    x.now += v;
    if (v > 0) x.agencies.push({ agency: c.awarding_agency, amount: v });
  }
  const rows = Object.entries(contracts?.revenue || {}).map(([ticker, v]) => ({
    ticker,
    concept: 'revenue',
    period_end: v.periodEnd,
    value: v.value,
  }));
  const records = companyRecords(rows, companies, { contracts: awards, disclosures, now });
  const found = sharedDependencies(records, { least: 1 });
  const held = (t) => t.reduce((s, x) => s + weight[x], 0);
  const list = found.rows.map((f) => {
    const t = f.companies.map((c) => c.ticker);
    const known = f.companies.filter((c) => c.share != null);
    const ofRevenue = known.length
      ? known.reduce((s, c) => s + weight[c.ticker] * Math.min(1, c.share), 0)
      : null;
    const sized = f.companies.filter((c) => c.scale != null);
    return {
      id: f.id,
      family: f.family,
      label: f.label,
      tie: f.tie,
      tieLabel: TIES[f.tie],
      tickers: t,
      held: r6(held(t)),
      viaFunds: r6(t.reduce((s, x) => s + (via[x] || 0), 0)) || null,
      ofRevenue: r6(ofRevenue),
      scale: sized.length ? r6(sized.reduce((s, c) => s + weight[c.ticker] * c.scale, 0)) : null,
      whatIf: r6(ofRevenue == null ? null : -0.1 * ofRevenue),
      shared: t.length > 1,
      quote: f.companies.find((c) => c.share == null && c.scale == null)?.text || null,
    };
  });
  const links = (macro?.status === 'ok' ? macro.rows : [])
    .filter((m) => m.clear)
    .map((m) => ({
      id: m.key || m.says,
      label: m.says,
      tie: 'measured',
      tieLabel: TIES.measured,
      effect: m.effect,
    }));
  const inOne = [...new Set(list.flatMap((x) => x.tickers))];
  const read = records
    .filter((r) => r.now || r.contracts || r.disclosures.length)
    .map((r) => r.ticker);
  const unread = positions
    .map((p) => p.ticker)
    .filter((t) => !read.includes(t) && !opened.some((f) => f.ticker === t));
  const out = {
    version: EXPOSURE_VERSION,
    year: contracts?.year || null,
    rows: list
      .sort((a, b) => Number(b.shared) - Number(a.shared) || Math.abs(b.held) - Math.abs(a.held))
      .slice(0, 10),
    links,
    /* Once each, whatever number of exposures they are in. */
    together: { tickers: inOne, held: r6(held(inOne)) },
    twice: inOne.filter((t) => list.filter((x) => x.tickers.includes(t)).length > 1),
    unread: { tickers: unread, held: r6(unread.reduce((s, t) => s + Math.abs(direct[t]), 0)) },
    opened,
    funds: positions
      .filter((p) => p.fund && !opened.some((f) => f.ticker === p.ticker))
      .map((p) => p.ticker),
    shorts: positions.filter((p) => p.value < 0).map((p) => p.ticker),
    closed,
  };
  return list.length || links.length
    ? { status: 'ok', ...out }
    : {
        ...out,
        status: 'none',
        reason: 'no shared customer, agency or trade rule is on record for these holdings',
      };
}
