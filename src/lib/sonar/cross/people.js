/**
 * Company insiders, executive pay and large holders, each worked out for one company (Dec 31 2026). Pure: the
 * records are read in engine/cross-panels.js. Nothing here says why anybody traded, was paid or bought a stake.
 */
import { disclosureStudy } from './disclosures.js';

export const PEOPLE_VERSION = 'people-v1';
const DAY = 864e5;
const day = (x) => String(x || '').slice(0, 10) || null;
const near = (a, b, n) => Math.abs(Date.parse(a) - Date.parse(b)) <= n * DAY;

/**
 * Open-market purchases and sales by insiders. Returns start after a trade was filed, as they do for members of
 * Congress (disclosures.js), and with the same minimum number of separate days for a test.
 * @param {{ ticker, rows: Array<{ code, date, filed, who, officer, value }>, since, closes, market, events }} q
 */
export function insiderStudy({ ticker, rows = [], since, closes, market, events }) {
  /* An amended form repeats a trade. The same person, day, side and value is one. */
  const seen = new Set();
  const own = rows
    .filter((r) => ['P', 'S'].includes(r.code) && r.date && r.filed)
    .filter((r) => {
      const k = [r.who, r.date, r.code, r.value, r.shares].join('|');
      return seen.has(k) ? false : seen.add(k);
    });
  const side = (code) => {
    const l = own.filter((r) => r.code === code);
    const people = [...new Set(l.map((r) => r.who))];
    /* Three people within 30 days is agreement of a kind that one person cannot show. */
    const together = l.reduce(
      (most, a) =>
        Math.max(most, new Set(l.filter((b) => near(a.date, b.date, 30)).map((b) => b.who)).size),
      0,
    );
    return {
      trades: l.length,
      people: people.length,
      officers: new Set(l.filter((r) => r.officer).map((r) => r.who)).size,
      value: l.reduce((s, r) => s + (Number(r.value) || 0), 0),
      together,
    };
  };
  return {
    version: PEOPLE_VERSION,
    since: day(since),
    bought: side('P'),
    sold: side('S'),
    study: disclosureStudy({
      ticker,
      trades: own.map((r) => ({
        type: r.code === 'P' ? 'purchase' : 'sale',
        transaction_date: r.date,
        disclosure_date: r.filed,
        member: r.who,
      })),
      closes,
      market,
      events,
    }),
  };
}

/** Purchases by insiders and by members of Congress within 30 days of each other, by trade date. */
export function bothBought(insiders, members) {
  const mine = (insiders || []).filter((r) => r.code === 'P' && r.date);
  const theirs = (members || []).filter((t) => t.type === 'purchase' && t.transaction_date);
  const pairs = mine.filter((a) => theirs.some((b) => near(a.date, b.transaction_date, 30)));
  return {
    insiders: mine.length,
    members: theirs.length,
    days: new Set(pairs.map((r) => r.date)).size,
  };
}

/**
 * Pay of the principal executive by year beside profit and the return to shareholders.
 * `tsr` is what $100 put in at the start of the company’s own table is worth, so one year is a ratio of two.
 */
export function payStudy(rows = []) {
  const byYear = new Map();
  for (const r of rows) {
    const cur = byYear.get(r.fiscalYear);
    /* Two chiefs in one year: the one with the larger total, usually there for most of it. */
    if (r.total > 0 && (!cur || r.total > cur.total))
      byYear.set(r.fiscalYear, { ...r, shared: Boolean(cur) });
    else if (cur) cur.shared = true;
  }
  const years = [...byYear.values()].sort((a, b) => a.fiscalYear - b.fiscalYear);
  const steps = years.slice(1).flatMap((b, i) => {
    const a = years[i];
    if (b.fiscalYear !== a.fiscalYear + 1) return [];
    return [
      {
        year: b.fiscalYear,
        pay: b.total / a.total - 1,
        /* A change through a loss has no percentage. Its direction is still known. */
        profitUp:
          b.netIncome != null && a.netIncome != null ? Math.sign(b.netIncome - a.netIncome) : null,
        shares: b.tsr > 0 && a.tsr > 0 ? b.tsr / a.tsr - 1 : null,
        peers: b.peerTsr > 0 && a.peerTsr > 0 ? b.peerTsr / a.peerTsr - 1 : null,
        newChief: Boolean(a.name && b.name && a.name !== b.name),
      },
    ];
  });
  const same = (f) => {
    const l = steps.filter((s) => f(s) != null && f(s) !== 0);
    return { n: l.length, same: l.filter((s) => Math.sign(s.pay) === Math.sign(f(s))).length };
  };
  return years.length
    ? {
        version: PEOPLE_VERSION,
        years,
        steps,
        latest: years.at(-1),
        profit: same((s) => s.profitUp),
        returns: same((s) => s.shares),
      }
    : null;
}

/**
 * Large holders and what followed. The first filing of each holder counts, amendments do not start a new one.
 * @param {{ rows: Array<{ accession, holder, form, percent, eventDate, filedAt, purposes, amendment }>, events,
 *   closes, market }} q
 */
export function stakeStudy({ rows = [], events = [], closes = [], market = [] }) {
  const px = closes.filter((c) => c.close > 0).map((c) => ({ d: day(c.date), c: c.close }));
  const mk = new Map(market.filter((c) => c.close > 0).map((c) => [day(c.date), c.close]));
  const joint = px.filter((p) => mk.has(p.d)).sort((a, b) => a.d.localeCompare(b.d));
  const last = joint.at(-1);
  const list = [...rows]
    .filter((r) => r.percent != null)
    .sort((a, b) => String(b.filedAt || b.eventDate).localeCompare(a.filedAt || a.eventDate));
  /* The newest filing of each holder says what it has now. */
  const holders = [
    ...new Map([...list].reverse().map((r) => [r.holder || r.accession, r])).values(),
  ].sort((a, b) => b.percent - a.percent);
  const active = list.filter((r) => /13D/.test(r.form || ''));
  const first = active.filter((r) => !r.amendment && r.filedAt).at(-1) || null;
  const start = first ? joint.find((p) => p.d > day(first.filedAt)) : null;
  const followed = first
    ? events
        .filter(
          (e) =>
            e.filedAt > day(first.filedAt) &&
            Date.parse(e.filedAt) - Date.parse(first.filedAt) <= 365 * DAY,
        )
        .sort((a, b) => a.filedAt.localeCompare(b.filedAt))
    : [];
  return {
    version: PEOPLE_VERSION,
    holders,
    active: active.length,
    first,
    followed,
    since:
      start && last && last.d > start.d
        ? {
            from: start.d,
            to: last.d,
            shares: last.c / start.c - 1,
            market: mk.get(last.d) / mk.get(start.d) - 1,
          }
        : null,
  };
}
