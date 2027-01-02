/**
 * The data a research run brings back beside its text, as widget components (Dec 27 2026).
 *
 * The engine sends each source's records as a panel (`financials`, `revenueGeo`,
 * `contractsProfile` ...). The widget read three of about twenty, so a question on fundamentals
 * showed no chart while the figures for one had already arrived. Each builder below turns one
 * panel into a component the widget already draws. OBJECTIVE_VIEWS says which belong to which
 * kind of question, so Disney's capital spending does not appear under a question about its price.
 *
 * No financial figure is worked out here: every value and share is the panel's own. A panel that
 * arrived and is not drawn is named in the answer's folded section (`notDrawn`), so nothing the
 * run found is dropped in silence. Pure. Tested in scripts/check-sonar-answer-dashboard.mjs.
 */
import { axisEnd, barsOf, ok, pct } from './answer-primitives.js';
import { figureContract } from '../finance/figure-contract.js';
import { formatFigure } from './contracts.js';
import { forwardComponents, missingLine } from './forward-components.js';
import { COMPONENT_CONTRACTS } from './component-contracts.js';
import { ideasOf } from './ideas.js';
import { selectComponents } from './select.js';
import { ruleBears } from '../cross/rules.js';

const num = (x) => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const usd = (x) => formatFigure(x, 'USD', { compact: true });
const signed = (x, d = 1) => (ok(x) ? `${x > 0 ? '+' : ''}${x.toFixed(d)}%` : 'N/A');
const day = (iso) => {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? String(iso || '')
    : d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      });
};
const month = (iso) => String(iso || '').slice(0, 7);
const list = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);

/** Values by period on one axis, each printed as text. */
function periods({ id, title, unit, keys, rows, note = null, source = null }) {
  const cols = rows.filter((r) => r.values.some(ok));
  const end = axisEnd(cols.flatMap((r) => r.values));
  if (cols.length < 2 || !end) return null;
  /* The column chart starts at zero, so a loss would vanish: those are read as bars. */
  if (cols.some((r) => r.values.some((v) => ok(v) && v < 0)))
    return keys.length === 1
      ? barsOf({
          id,
          title,
          unit,
          noun: 'periods',
          shown: cols.length,
          note,
          rows: cols.map((r) => ({ key: r.x, label: r.x, value: r.values[0], text: r.texts[0] })),
        })
      : null;
  return {
    id,
    type: 'columns',
    title,
    unit,
    keys,
    end,
    endText: rows[0].fmt(end),
    columns: cols.map(({ x, values, texts, open }) => ({ x, values, texts, open: Boolean(open) })),
    note,
    source,
    period: null,
  };
}
const fact = (id, label, value, text, sub = null, basis = null) =>
  ok(value) ? { id, label, text, sub, basis, says: null } : null;
const facts = (id, items) => {
  const got = items.filter(Boolean);
  return got.length ? { id, type: 'kpis', items: got, shown: 4 } : null;
};

/** Dated records as a list: what happened, when, how firm it is and where it is written. */
function records({ id, title, rows, noun, note = null, shown = 4 }) {
  const got = rows.filter((r) => r?.text);
  return got.length
    ? { id, type: 'records', title, unit: null, noun, note, rows: got, total: got.length, shown }
    : null;
}
const STATUS = {
  signed_as: 'Signed as',
  took_effect: 'In effect',
  departed: 'In effect',
  announced: 'Announced',
  superseded: 'Replaced',
  reported: 'Reported',
  market_opinion: 'Market opinion',
  unconfirmed: 'Not read',
};

/* ── one builder per view ──────────────────────────────────────────────── */

const annual = (p) => {
  const a = list(p.financials?.years);
  return a.length ? a : list(p.capex?.years);
};

export const PANEL_VIEWS = {
  correlations: {
    from: ['correlation'],
    build: (p) => {
      const c = p.correlation;
      if (!c || c.unavailable) return null;
      const two = list(c.pairs).length === 1 ? c.pairs[0] : null;
      if (two)
        return facts('correlations', [
          fact(
            'r',
            `${two.a} and ${two.b}`,
            num(two.r),
            num(two.r)?.toFixed(2),
            `correlation over ${c.observations} trading days`,
          ),
        ]);
      return barsOf({
        id: 'correlations',
        title: 'How closely each pair moved',
        unit: 'correlation, -1 to 1',
        noun: 'pairs',
        note: `${c.observations} shared trading days to ${day(c.dates?.to)}.`,
        rows: list(c.pairs).map((x) => ({
          key: `${x.a}-${x.b}`,
          label: `${x.a} / ${x.b}`,
          value: num(x.r),
          text: num(x.r)?.toFixed(2),
        })),
      });
    },
  },
  revenueYears: {
    from: ['financials', 'capex'],
    build: (p) =>
      periods({
        id: 'revenueYears',
        title: 'Revenue by fiscal year',
        unit: 'US dollars',
        keys: ['revenue'],
        source: 'Company filings',
        rows: annual(p)
          .slice(0, 5)
          .reverse()
          .map((y) => ({
            x: month(y.periodEnd),
            values: [num(y.revenue)],
            texts: [usd(num(y.revenue))],
            fmt: usd,
          })),
        note: 'Each column is the fiscal year ending in that month',
      }),
  },
  results: {
    from: ['financials', 'capex'],
    build: (p) => {
      const q = list(p.financials?.quarters)[0];
      const cq = list(p.capex?.quarters)[0];
      const y = list(p.capex?.years)[0];
      const ended = q?.periodEnd ? `quarter ended ${day(q.periodEnd)}` : null;
      const yoy = num(cq?.revenueYoy);
      return facts('results', [
        q && fact('q_revenue', 'Revenue', num(q.revenue), usd(num(q.revenue)), ended),
        yoy != null && cq.periodEnd === q?.periodEnd
          ? fact('q_growth', 'Revenue growth', yoy, signed(yoy * 100), 'same quarter a year before')
          : null,
        q && fact('gross', 'Gross margin', num(q.grossMargin), pct(num(q.grossMargin)), ended),
        q &&
          fact(
            'operating',
            'Operating margin',
            num(q.operatingMargin),
            pct(num(q.operatingMargin)),
            ended,
          ),
        y &&
          fact(
            'fcf',
            'Free cash flow',
            num(y.fcf),
            usd(num(y.fcf)),
            `fiscal year ended ${day(y.periodEnd)}`,
            'Operating cash flow less capital expenditure',
          ),
        q && fact('net', 'Net income', num(q.net_income), usd(num(q.net_income)), ended),
      ]);
    },
  },
  cashAndCapex: {
    from: ['capex'],
    build: (p) =>
      periods({
        id: 'cashAndCapex',
        title: 'Operating cash flow and capital spending',
        unit: 'US dollars',
        keys: ['operating_cash_flow', 'capital_spending'],
        source: 'Company filings',
        rows: list(p.capex?.years)
          .slice(0, 5)
          .reverse()
          .map((y) => ({
            x: month(y.periodEnd),
            values: [num(y.operating_cash_flow), num(y.capex)],
            texts: [usd(num(y.operating_cash_flow)), usd(num(y.capex))],
            fmt: usd,
          })),
      }),
  },
  multiples: {
    from: ['expectations'],
    build: (p) => {
      const e = p.expectations;
      if (!e) return null;
      const f = list(e.forward)[0];
      const at = e.asOf ? `as of ${day(e.asOf)}` : 'last twelve months';
      const x = (v) => `${v.toFixed(1)}x`;
      return facts('multiples', [
        fact('pe', 'Price to earnings', num(e.pe), x(num(e.pe) ?? 0), at, 'Last twelve months'),
        fact('ev', 'EV/EBITDA', num(e.evEbitda), x(num(e.evEbitda) ?? 0), at, 'Last twelve months'),
        fact('ps', 'Price to sales', num(e.ps), x(num(e.ps) ?? 0), at, 'Last twelve months'),
        f &&
          fact(
            'eps',
            'Expected EPS',
            num(f.epsAvg),
            `$${(num(f.epsAvg) ?? 0).toFixed(2)}`,
            `year to ${day(f.fiscalYearEnd)}${num(f.analysts) ? `, ${f.analysts} analysts` : ''}`,
          ),
      ]);
    },
  },
  peerMargins: {
    from: ['peers'],
    build: (p) =>
      peerBars(p.peers, 'operatingMargin', 'Operating margin beside peers', 'quarterEnd'),
  },
  peerGrowth: {
    from: ['peers'],
    build: (p) => peerBars(p.peers, 'annualGrowth', 'Revenue growth beside peers', 'yearEnd'),
  },
  segments: {
    from: ['segments'],
    build: (p) => {
      const s = p.segments;
      return shareBars({
        id: 'segments',
        title: 'Revenue by segment',
        unit: '% of segment revenue',
        noun: 'segments',
        rows: list(s?.segments).map((x) => ({
          label: x.segment,
          share: num(x.share),
          value: num(x.value),
          growth: num(x.growth),
        })),
        note: s?.date
          ? `${s.unit === 'quarter' ? 'Quarter' : 'Fiscal year'} ended ${day(s.date)}.`
          : null,
      });
    },
  },
  regions: {
    from: ['revenueGeo'],
    draws: ['revenue_exposure'],
    build: (p, { ticker }) => {
      const all = list(p.revenueGeo);
      const r = all.find((x) => x.ticker === ticker) || (all.length === 1 ? all[0] : null);
      if (!r) return null;
      const americas = list(r.regions).some((x) => /^americas\b/i.test(x.region));
      return shareBars({
        id: 'regions',
        title: 'Revenue by region',
        unit: '% of revenue',
        noun: 'regions',
        rows: list(r.regions).map((x) => ({
          /* "Americas Segment" under "Revenue by region" says it twice. */
          label: String(x.region).replace(/\s+segment$/i, ''),
          share: num(x.share),
          value: num(x.value),
        })),
        note: `Fiscal ${r.fiscalYear}, in the regions the company reports.${
          americas ? ' Americas is wider than the United States.' : ''
        }`,
      });
    },
  },
  regionShare: {
    from: ['revenueGeo'],
    draws: ['revenue_exposure'],
    build: (p) =>
      list(p.revenueGeo).length > 1 && list(p.revenueGeo).some((r) => r.chinaTaiwanShare > 0)
        ? shareBars({
            id: 'regionShare',
            title: 'Revenue reported in China, Taiwan and Hong Kong',
            unit: '% of revenue',
            noun: 'companies',
            rows: list(p.revenueGeo).map((r) => ({
              label: r.ticker,
              share: num(r.chinaTaiwanShare),
            })),
            note: 'Latest fiscal year. A company that reports no such region shows 0%.',
          })
        : null,
  },
  contractYears: {
    from: ['contractsProfile'],
    build: (p) => {
      const k = p.contractsProfile;
      return periods({
        id: 'contractYears',
        title: 'Federal contract obligations',
        unit: 'US dollars',
        keys: ['obligations'],
        source: 'USAspending.gov',
        rows: list(k?.years)
          .slice(-6)
          .map((y) => ({
            x: `FY${y.fy}`,
            values: [num(y.amount)],
            texts: [usd(num(y.amount))],
            open: y.complete === false,
            fmt: usd,
          })),
        note: list(k?.years)
          .slice(-6)
          .some((y) => y.complete === false)
          ? 'A lighter column is a year still being reported'
          : null,
      });
    },
  },
  contractFacts: {
    from: ['contractsProfile'],
    build: (p) => {
      const k = p.contractsProfile;
      if (!k) return null;
      const last = list(k.years).find((y) => y.fy === k.lastComplete);
      const a = list(k.agencies)[0];
      const w = k.agencyWindow;
      const y = annual(p)[0];
      return facts('contractFacts', [
        last &&
          fact(
            'obligated',
            'Contract obligations',
            num(last.amount),
            usd(num(last.amount)),
            `federal fiscal ${last.fy}`,
          ),
        fact(
          'growth',
          'Change from the year before',
          num(k.growth),
          signed((num(k.growth) ?? 0) * 100),
          k.lastComplete ? `federal fiscal ${k.lastComplete}` : null,
        ),
        a &&
          fact(
            'agency',
            'Largest agency',
            num(a.share),
            pct(num(a.share)),
            `${a.agency}${w ? `, FY${w.from} to FY${w.to}` : ''}`,
          ),
        y &&
          fact(
            'revenue',
            'Company revenue',
            num(y.revenue),
            usd(num(y.revenue)),
            `fiscal year ended ${day(y.periodEnd)}`,
          ),
      ]);
    },
  },
  agencies: {
    from: ['contractsProfile'],
    build: (p) => {
      const k = p.contractsProfile;
      const w = k?.agencyWindow;
      return shareBars({
        id: 'agencies',
        title: 'Obligations by agency',
        unit: '% of obligations',
        noun: 'agencies',
        rows: list(k?.agencies).map((a) => ({
          label: a.agency,
          share: num(a.share),
          value: num(a.amount),
        })),
        note: w ? `Fiscal ${w.from} to ${w.to}.` : null,
      });
    },
  },
  contractors: {
    from: ['contracts'],
    draws: ['contracts_leaders'],
    build: (p) => {
      const k = p.contracts;
      const by = k?.rankBy === 'latest' ? 'latest' : 'prior';
      const fy = by === 'latest' ? k?.latestFy : k?.priorFy;
      return barsOf({
        id: 'contractors',
        title: 'Federal contract obligations',
        unit: 'US dollars',
        noun: 'companies',
        note: fy ? `Federal fiscal ${fy}.` : null,
        rows: list(k?.rows).map((r) => ({
          key: r.ticker,
          label: r.ticker,
          title: r.name || r.ticker,
          value: num(r[by]),
          text: usd(num(r[by])),
        })),
      });
    },
  },
  holders: {
    from: ['positioning', 'holders'],
    draws: ['holders_leaders'],
    build: (p) => {
      const top = list(p.positioning?.top);
      if (top.length)
        return barsOf({
          id: 'holders',
          title: 'Largest institutional holders',
          unit: 'US dollars',
          noun: 'holders',
          shown: 5,
          total: top.length,
          note: `13F filings for the quarter ended ${day(p.positioning.period)}.`,
          rows: top.map((h) => ({
            key: h.filer,
            label: h.filer,
            value: num(h.value_usd),
            text: usd(num(h.value_usd)),
          })),
        });
      const lead = list(p.holders?.leaders);
      return barsOf({
        id: 'holders',
        title: 'Largest institutional holders',
        unit: 'US dollars',
        noun: 'holders',
        shown: 5,
        note: p.holders?.period
          ? `13F filings for the quarter ended ${day(p.holders.period)}.`
          : null,
        rows: lead.map((h) => ({
          key: h.filer,
          label: h.filer,
          value: num(h.value),
          text: usd(num(h.value)),
        })),
      });
    },
  },
  holderFacts: {
    from: ['positioning'],
    build: (p) => {
      const h = p.positioning;
      if (!h) return null;
      const n = (x) => Number(x).toLocaleString('en-US');
      const both = h.previous_period
        ? `managers that filed for ${day(h.previous_period)} and ${day(h.period)}`
        : null;
      return facts('holderFacts', [
        fact(
          'n',
          'Managers reporting it',
          num(h.holders),
          n(h.holders),
          `of ${n(h.filers_in_period)} in the dataset`,
        ),
        fact(
          'top10',
          'Held by the ten largest',
          num(h.top10_share),
          pct(num(h.top10_share)),
          'of reported value',
        ),
        both && fact('added', 'Added shares', num(h.added), n(h.added), both),
        both && fact('reduced', 'Reduced shares', num(h.reduced), n(h.reduced), both),
        both && fact('new', 'New positions', num(h.new_positions), n(h.new_positions), both),
        both && fact('exits', 'Sold out', num(h.exits), n(h.exits), both),
      ]);
    },
  },
  holderTrend: {
    from: ['positioning'],
    build: (p) =>
      periods({
        id: 'holderTrend',
        title: 'Managers reporting a position',
        unit: 'managers',
        keys: ['managers'],
        source: '13F filings',
        rows: list(p.positioning?.trend)
          .slice(-8)
          .map((q) => ({
            x: month(q.period),
            values: [num(q.holders)],
            texts: [Number(q.holders).toLocaleString('en-US')],
            fmt: (v) => v.toLocaleString('en-US'),
          })),
        note: 'The number of managers that file changes from quarter to quarter',
      }),
  },
  congressMonths: {
    from: ['congress'],
    draws: ['congress_monthly'],
    build: (p) => {
      const c = periods({
        id: 'congressMonths',
        title: 'Congressional trades by month',
        unit: 'disclosed trades',
        keys: ['purchases', 'sales'],
        source: 'STOCK Act disclosures',
        rows: list(p.congress?.monthly)
          .slice(-12)
          .map((m) => ({
            x: m.month,
            values: [num(m.buys), num(m.sells)],
            texts: [String(m.buys ?? 'N/A'), String(m.sells ?? 'N/A')],
            fmt: (v) => v.toLocaleString('en-US'),
          })),
      });
      return c;
    },
  },
  congressFacts: {
    from: ['congress'],
    draws: ['congress_most_traded'],
    build: (p) => {
      const c = p.congress;
      if (!c?.total) return null;
      return facts('congressFacts', [
        fact('trades', 'Disclosed trades', num(c.total), String(c.total), 'last 12 months'),
        fact('buys', 'Purchases', num(c.buys), String(c.buys), 'last 12 months'),
        fact('sells', 'Sales', num(c.sells), String(c.sells), 'last 12 months'),
        fact(
          'members',
          'Members trading',
          num(c.memberCount),
          String(c.memberCount),
          'last 12 months',
        ),
      ]);
    },
  },
  lobbyingYears: {
    from: ['lobbyingProfile'],
    build: (p) =>
      periods({
        id: 'lobbyingYears',
        title: 'Federal lobbying spend',
        unit: 'US dollars',
        keys: ['reported_spend'],
        source: 'Senate lobbying disclosures',
        rows: list(p.lobbyingProfile?.byYear)
          .slice(-6)
          .map((y) => ({
            x: String(y.year),
            values: [num(y.amount)],
            texts: [usd(num(y.amount))],
            fmt: usd,
          })),
      }),
  },
  returns: {
    from: ['performance'],
    draws: ['performance_leaders'],
    build: (p, { ticker }) => {
      const rows = list(p.performance?.rows);
      const r = rows.find((x) => x.ticker === ticker) || (rows.length === 1 ? rows[0] : null);
      if (!r) return null;
      const at = p.performance.asOf ? `to ${day(p.performance.asOf)}` : null;
      const f = (id, label, v) =>
        fact(id, label, num(v), signed(num(v)), at, 'Share price change, without dividends');
      return facts('returns', [
        f('m1', 'Past month', r.m1),
        f('m3', 'Past three months', r.m3),
        f('ytd', 'This year', r.ytd),
        f('y1', 'Past year', r.y1),
      ]);
    },
  },
  performance: {
    from: ['performance'],
    draws: ['performance_leaders'],
    build: (p) =>
      barsOf({
        id: 'performance',
        title: 'Share price change, year to date',
        unit: 'percent',
        noun: 'companies',
        note: p.performance?.asOf ? `To ${day(p.performance.asOf)}.` : null,
        rows: list(p.performance?.rows).map((r) => ({
          key: r.ticker,
          label: r.ticker,
          title: r.name || r.ticker,
          value: num(r.ytd),
          text: signed(num(r.ytd)),
        })),
      }),
  },
  customerSpend: {
    from: ['customerCapex'],
    build: (p) =>
      barsOf({
        id: 'customerSpend',
        title: 'Capital spending by its large customers',
        unit: 'US dollars',
        noun: 'customers',
        note: 'Latest fiscal year each reports. It is their whole budget, not what they spend with this company.',
        rows: list(p.customerCapex?.rows).map((r) => ({
          key: r.ticker,
          label: r.ticker,
          title: r.name || r.ticker,
          value: num(r.yearCapex),
          text: usd(num(r.yearCapex)),
        })),
      }),
  },
};

/* The builders of Dec 28 2026, for the sources in engine/sources-corporate.js. */
Object.assign(PANEL_VIEWS, {
  balance: {
    from: ['balanceSheet'],
    build: (p) => {
      const b = p.balanceSheet;
      if (!b) return null;
      const at = `at ${day(b.asOf)}`;
      const partial = b.debtStatus !== 'complete';
      return facts('balance', [
        fact('cash', 'Cash and equivalents', num(b.cash), usd(num(b.cash)), at),
        fact(
          'debt',
          partial ? 'Debt, in part' : 'Reported debt',
          num(b.debt),
          usd(num(b.debt)),
          at,
          'Borrowing the filing tags. Leases are not included',
        ),
        fact(
          'net',
          'Cash less debt',
          num(b.netCash),
          usd(num(b.netCash)),
          at,
          'Marketable securities are not included',
        ),
        fact(
          'liabilities',
          'Liabilities over assets',
          num(b.liabilitiesOverAssets),
          pct(num(b.liabilitiesOverAssets)),
          at,
        ),
        fact('equity', 'Shareholders’ equity', num(b.equity), usd(num(b.equity)), at),
      ]);
    },
  },
  contractorExposure: {
    from: ['contractorExposure'],
    build: (p) => {
      const k = p.contractorExposure;
      const rows = list(k?.rows).filter((r) => ok(num(r.beside)));
      return barsOf({
        id: 'contractorExposure',
        title: 'Federal obligations beside revenue',
        unit: '% of revenue',
        noun: 'companies',
        shown: 7,
        note: `Federal fiscal ${k?.fy}, among the largest listed contractors. A guide to size, not the share of revenue that comes from the government.`,
        rows: rows
          .map((r) => ({
            key: r.ticker,
            label: r.ticker,
            title: `${r.name || r.ticker}, ${usd(num(r.obligations))} obligated`,
            value: num(r.beside),
            text: pct(num(r.beside)),
          }))
          .sort((a, b) => b.value - a.value),
      });
    },
  },
  leadershipRecords: {
    from: ['leadership'],
    build: (p) => {
      const l = p.leadership;
      const rows = list(l?.records);
      /* The record that settles who is in charge comes first, opinions last. */
      const order = ['form_8k', 'insider_filing', 'news_report', 'market_odds'];
      const rank = (r) =>
        r.role === 'chief_executive' && r.person === l.leader?.person && r.person
          ? -1
          : order.indexOf(r.evidenceType);
      return records({
        id: 'leadershipRecords',
        title: 'Leadership on record',
        noun: 'records',
        note: l?.note || null,
        rows: [...rows]
          .sort((a, b) => rank(a) - rank(b))
          .map((r, i) => ({
            key: `${r.evidenceType}-${i}`,
            when: day(r.effective || r.announced || r.asOf),
            label: r.person ? `${r.person}, ${r.roleLabel}` : r.quote || r.roleLabel,
            text:
              r.status === 'market_opinion'
                ? `${pct(num(r.probability))} on a prediction market. An opinion, not a decision`
                : r.status === 'announced' && r.effective
                  ? `Announced ${day(r.announced)}, effective ${day(r.effective)}`
                  : r.source,
            status: STATUS[r.status] || null,
            url: r.url || null,
          })),
      });
    },
  },
  /* A list of filings across companies (corporate/event-screen.js). It is the answer, so it leads. */
  eventScreen: {
    from: ['eventScreen'],
    build: (p) => {
      const s = p.eventScreen;
      const row = (r, i, unclear = false) => ({
        key: `${r.accession || r.url}-${i}`,
        when: day(r.filedAt),
        label: r.person ? `${r.company}: ${r.person}` : r.company,
        text: unclear
          ? 'Mentions the post beside a departure. Could not be read with certainty, so it is not counted'
          : [
              r.change ? (r.change === 'leaves' ? 'Leaves' : 'Joins') : 'Form 8-K',
              r.interim ? 'interim' : null,
              r.effective ? `effective ${day(r.effective)}` : null,
              r.returned ? `back in the post by a filing of ${day(r.returned)}` : null,
              r.successor && !r.returned
                ? `followed by ${r.successor.person}${r.successor.interim ? ' for the interim' : ''}`
                : null,
            ]
              .filter(Boolean)
              .join(', '),
        status: unclear ? 'Not counted' : null,
        url: r.url || null,
      });
      return records({
        id: 'eventScreen',
        title: s.title,
        noun: 'filings',
        shown: 10,
        note: `Form 8-K filings, ${day(s.window?.from)} to ${day(s.window?.to)}.`,
        rows: [
          ...list(s.rows).map((r, i) => row(r, i)),
          ...list(s.unclear).map((r, i) => row(r, i, true)),
        ],
      });
    },
  },
  corporateEvents: {
    from: ['corporateEvents'],
    build: (p) =>
      records({
        id: 'corporateEvents',
        title: 'Company events filed with the SEC',
        noun: 'events',
        note: 'Typed by the item number of each Form 8-K. A quoted line is the filing’s own sentence.',
        rows: list(p.corporateEvents?.events).map((e, i) => ({
          key: `${e.filedAt}-${i}`,
          when: day(e.filedAt),
          label: e.label,
          text: [
            e.eventDate && e.eventDate !== e.filedAt
              ? `Form 8-K, event dated ${day(e.eventDate)}${e.effective ? `, effective ${day(e.effective)}` : ''}`
              : `Form 8-K${e.effective ? `, effective ${day(e.effective)}` : ''}`,
            list(e.facts)[0]?.text ? `“${list(e.facts)[0].text}”` : null,
          ]
            .filter(Boolean)
            .join('. '),
          status: null,
          url: e.url || null,
        })),
      }),
  },
  /* The reasoning panel (reasoning/assess.js). Each names the sources of the rows it shows, so a
     stored copy can be checked against a plan. */
  explanations: {
    from: ['reasoning'],
    build: (p) => {
      const hs = list(p.reasoning?.hypotheses);
      /* All open says nothing a sentence does not. */
      if (!hs.some((h) => list(h.supporting).length || list(h.against).length)) return null;
      return withSources(
        hs,
        records({
          id: 'explanations',
          title: 'Possible explanations',
          noun: 'explanations',
          shown: 3,
          note: 'Tested against the figures and events read for this answer. Consistent with the evidence is not proof of cause.',
          rows: hs.map((h) => ({
            key: h.id,
            label: h.hypothesis,
            text: h.mechanism,
            status: h.statusLabel,
            points: [
              ...list(h.supporting)
                .slice(0, 2)
                .map((f) => ({ kind: 'for', text: f.text })),
              ...list(h.against)
                .slice(0, 2)
                .map((f) => ({ kind: 'against', text: f.text })),
              ...list(h.unavailable)
                .slice(0, 1)
                .map((t) => ({ kind: 'missing', text: `Not read: ${t}` })),
            ],
          })),
        }),
      );
    },
  },
  comparisons: {
    from: ['reasoning'],
    build: (p) => {
      const rs = list(p.reasoning?.relationships);
      const side = (x) => `${x.label} ${x.text}${x.period ? ` (${x.period})` : ''}`;
      return withSources(
        rs,
        records({
          id: 'comparisons',
          title: 'How the figures relate',
          noun: 'comparisons',
          shown: 3,
          rows: rs.map((r) => ({
            key: r.id,
            label: r.says,
            text: `${side(r.left)}. ${side(r.right)}. ${r.limitation}`,
          })),
        }),
      );
    },
  },
  timeline: {
    from: ['reasoning'],
    build: (p) => {
      const es = list(p.reasoning?.timeline);
      const said = (e) =>
        [
          ['effective', 'takes effect'],
          ['filed', 'filed'],
          ['published', 'reported'],
        ]
          .filter(([k]) => e[k] && e[k] !== e.at.date)
          .map(([k, w]) => `${w} ${day(e[k])}`);
      const KIND = {
        occurred: 'Happened on this date',
        effective: 'Takes effect on this date',
        filed: 'Filed on this date',
        published: 'Reported on this date',
        period: 'Period ended on this date',
      };
      return withSources(
        es,
        records({
          id: 'timeline',
          title: 'What happened when',
          noun: 'events',
          shown: 5,
          note: 'Events close together in time are not linked by that alone.',
          rows: es.map((e, i) => ({
            key: `${e.at.date}-${i}`,
            when: day(e.at.date),
            label: e.label,
            text: [`${[KIND[e.at.kind], ...said(e)].join(', ')}.`, e.detail]
              .filter(Boolean)
              .join(' '),
            url: e.url || null,
          })),
        }),
      );
    },
  },
  coverage: {
    from: ['reasoning'],
    build: (p) => {
      const cs = list(p.reasoning?.completeness);
      /* One part, or all of them complete, needs no card. */
      if (cs.length < 2 || cs.every((c) => c.state === 'complete')) return null;
      return {
        ...records({
          id: 'coverage',
          title: 'How far each part was answered',
          noun: 'parts',
          rows: cs.map((c) => ({
            key: c.objective,
            label: c.label,
            text:
              c.limitations?.[0] ||
              (c.furtherResearch ? 'More research could add to this.' : 'Answered from records.'),
            status: c.stateLabel,
          })),
        }),
        sources: [],
      };
    },
  },
  filingPassages: {
    from: ['disclosures'],
    build: (p) =>
      records({
        id: 'filingPassages',
        title: 'What the company discloses',
        noun: 'passages',
        shown: 3,
        rows: list(p.disclosures).flatMap((d) =>
          list(d.quotes)
            .slice(0, 2)
            .map((q, i) => ({
              key: `${d.kind}-${i}`,
              when: day(d.filedAt),
              label: d.label,
              text: q.quote?.length > 260 ? `${q.quote.slice(0, 257).trim()}...` : q.quote,
              status: d.form ? `Form ${d.form}` : null,
              url: d.url || null,
            })),
        ),
      }),
  },
});

/** A component made of rows that each name their sources rests on all of them. */
const withSources = (rows, c) =>
  c && { ...c, sources: [...new Set(rows.flatMap((r) => list(r.sources)))] };

function shareBars({ id, title, unit, noun, rows, note = null }) {
  const all = rows.filter((r) => ok(r.share)).sort((a, b) => b.share - a.share);
  return barsOf({
    id,
    title,
    unit,
    noun,
    note,
    rows: all.map((r) => ({
      key: r.label,
      label: r.label,
      title: [
        r.label,
        ok(r.value) ? usd(r.value) : null,
        ok(r.growth) ? `${signed(r.growth * 100)} in a year` : null,
      ]
        .filter(Boolean)
        .join(', '),
      value: r.share,
      text: pct(r.share),
    })),
  });
}
function peerBars(peers, key, title, date) {
  const rows = list(peers?.rows).filter((r) => ok(num(r[key])));
  const ends = [...new Set(rows.map((r) => r[date]).filter(Boolean))];
  return barsOf({
    id: key === 'annualGrowth' ? 'peerGrowth' : 'peerMargins',
    title,
    unit: key === 'annualGrowth' ? '% change in a year' : '% of revenue',
    noun: 'companies',
    shown: 7,
    note:
      ends.length > 1
        ? `Each company’s latest reported ${date === 'yearEnd' ? 'fiscal year' : 'quarter'}; the dates differ.`
        : ends[0]
          ? `Period ended ${day(ends[0])}.`
          : null,
    rows: rows
      .map((r) => ({
        key: r.ticker,
        label: r.ticker,
        title: r.name || r.ticker,
        value: num(r[key]),
        text: pct(num(r[key])),
        on: Boolean(r.subject),
      }))
      .sort((a, b) => b.value - a.value),
  });
}

/* Jan 2 2027: panels that arrived and had no view. Each is drawn only where its contract says it belongs
   (component-contracts.js): most need the question to ask for them. */
Object.assign(PANEL_VIEWS, {
  /* What was reported, then what analysts expect. The two are never one series: expected years are marked. */
  estimates: {
    from: ['expectations'],
    build: (p) => {
      const ahead = list(p.expectations?.forward).filter((f) => ok(num(f.revenueAvg)));
      if (!ahead.length) return null;
      const past = annual(p)
        .filter((y) => ok(num(y.revenue)) && y.periodEnd < ahead[0].fiscalYearEnd)
        .slice(0, 3)
        .reverse();
      const row = (x, v, open) => ({ x, values: [v], texts: [usd(v)], open, fmt: usd });
      const analysts = ahead.map((f) => f.analysts).filter(Boolean);
      return periods({
        id: 'estimates',
        title: 'Revenue reported, and expected by analysts',
        unit: 'US dollars',
        keys: ['revenue'],
        source: 'Company filings and analyst estimates',
        rows: [
          ...past.map((y) => row(`FY${String(y.periodEnd).slice(0, 4)}`, num(y.revenue), false)),
          ...ahead.map((f) =>
            row(`FY${String(f.fiscalYearEnd).slice(0, 4)} est.`, num(f.revenueAvg), true),
          ),
        ],
        note: `A lighter column is an estimate${analysts.length ? `, the average of ${Math.min(...analysts)}${Math.max(...analysts) > Math.min(...analysts) ? ` to ${Math.max(...analysts)}` : ''} analysts` : ''} as of ${day(p.expectations.asOf)}. It is their forecast and not a result`,
      });
    },
  },
  insiderMonths: {
    from: ['insiderTrades'],
    build: (p) => {
      const t = p.insiderTrades;
      return periods({
        id: 'insiderMonths',
        title: 'Open-market trades by insiders',
        unit: 'US dollars',
        keys: ['bought', 'sold'],
        source: 'SEC Form 4',
        rows: list(t?.months)
          .slice(-12)
          .map((m) => ({
            x: m.month,
            values: [num(m.bought), num(m.sold)],
            texts: [usd(num(m.bought)), usd(num(m.sold))],
            fmt: usd,
          })),
        note: `${t?.since ? `Forms filed since ${day(t.since)}. ` : ''}Many sales follow plans set months ahead, so a sale alone is not a view on the shares`,
      });
    },
  },
  insiderTrades: {
    from: ['insiderTrades'],
    build: (p) =>
      records({
        id: 'insiderTrades',
        title: 'Latest trades by insiders',
        noun: 'trades',
        shown: 5,
        rows: list(p.insiderTrades?.latest).map((r, i) => ({
          key: `${r.insider}-${r.date}-${i}`,
          when: day(r.date),
          label: r.title ? `${r.insider}, ${r.title}` : r.insider,
          text: [
            r.side === 'bought' ? 'Bought' : 'Sold',
            ok(r.shares) ? `${Math.round(r.shares).toLocaleString('en-US')} shares` : null,
            ok(r.value) ? `for ${usd(r.value)}` : null,
          ]
            .filter(Boolean)
            .join(' '),
          status: null,
          url: r.url || null,
        })),
      }),
  },
  stakesOnRecord: {
    from: ['stakes'],
    build: (p) =>
      barsOf({
        id: 'stakesOnRecord',
        title: 'Holders of more than 5%',
        unit: '% of the class',
        noun: 'holders',
        least: 1,
        note: 'The newest Schedule 13D or 13G of each holder.',
        rows: list(p.stakes?.holders).map((h) => ({
          key: h.holder || h.accession,
          label: h.holder || 'Name not given',
          title: `${h.holder || 'Holder'}, Schedule ${h.form}`,
          value: num(h.percent),
          text: ok(num(h.percent)) ? `${num(h.percent).toFixed(1)}%` : 'N/A',
        })),
      }),
  },
  fundsHolding: {
    from: ['funds'],
    build: (p) =>
      barsOf({
        id: 'fundsHolding',
        title: 'Funds with the largest weight in it',
        unit: '% of the fund',
        noun: 'funds',
        note: 'Each fund’s newest report. Weights change daily.',
        rows: list(p.funds).map((f) => ({
          key: f.ticker || f.name,
          label: f.ticker || f.name,
          title: f.name || f.ticker,
          value: num(f.pct),
          text: ok(num(f.pct)) ? `${num(f.pct).toFixed(1)}%` : 'N/A',
        })),
      }),
  },
  payYears: {
    from: ['pay'],
    build: (p) =>
      periods({
        id: 'payYears',
        title: 'Pay of the chief executive',
        unit: 'US dollars',
        keys: ['total'],
        source: 'Proxy statements',
        rows: list(p.pay?.years)
          .slice(-6)
          .map((y) => ({
            x: `FY${y.fiscalYear}`,
            values: [num(y.total)],
            texts: [usd(num(y.total))],
            fmt: usd,
          })),
        note: 'As reported in the summary table, where awards count in full in the year they are made',
      }),
  },
  memberTrades: {
    from: ['politician'],
    build: (p, { question = '' }) => {
      const d = p.politician;
      const wants = ideasOf(question);
      const [buys, sells] = [list(d?.buys12m), list(d?.sells12m)];
      const row = (side) => (g, i) => ({
        key: `${side}-${g.ticker}-${i}`,
        when: g.last ? day(g.last) : null,
        label: g.company ? `${g.ticker}, ${g.company}` : g.ticker,
        text: `${side}, ${g.count} ${g.count === 1 ? 'trade' : 'trades'}${g.range ? `, ${String(g.range).replace('–', ' to ')} disclosed` : ''}`,
        status: null,
      });
      /* The side the question names, or both. */
      const rows =
        wants.has('buying') && !wants.has('selling')
          ? buys.map(row('Bought'))
          : wants.has('selling') && !wants.has('buying')
            ? sells.map(row('Sold'))
            : [...buys.map(row('Bought')), ...sells.map(row('Sold'))];
      return records({
        id: 'memberTrades',
        title: `${d?.name || 'The member'}: trades in the past year`,
        noun: 'positions',
        shown: 8,
        note: 'Filed as ranges, up to 45 days after the trade. Largest disclosed total first.',
        rows,
      });
    },
  },
  memberHoldings: {
    from: ['politician'],
    build: (p) => {
      const d = p.politician;
      return shareBars({
        id: 'memberHoldings',
        title: `${d?.name || 'The member'}: estimated holdings`,
        unit: '% of the estimated total',
        noun: 'positions',
        rows: list(d?.holdings).map((h) => ({
          label: h.ticker || h.tag,
          share: num(h.share),
          value: num(h.est),
        })),
        note: 'Estimated from the middle of the ranges disclosed. Not verified wealth, and funds and property may be missing.',
      });
    },
  },
  rulesOnRecord: {
    from: ['exportControls', 'federalRules'],
    build: (p, { question = '' }) => {
      const own = list(p.exportControls?.rules).map((r) => ({ ...r, kind: 'Export control' }));
      const other = list(p.federalRules?.rules)
        .filter((r) => ruleBears(r, { question }))
        .map((r) => ({
          title: r.title,
          date: r.published,
          effective: r.effective,
          url: r.url,
          kind: r.status,
        }));
      return records({
        id: 'rulesOnRecord',
        title: 'Federal rules on record',
        noun: 'rules',
        shown: 5,
        note: 'From the Federal Register. A rule listed here is not a statement that it applies to one company.',
        rows: [...own, ...other].map((r, i) => ({
          key: `${r.url || r.title}-${i}`,
          when: day(r.date),
          label: r.title,
          text: r.effective ? `Takes effect ${day(r.effective)}` : 'Published',
          status: r.kind || null,
          url: r.url || null,
        })),
      });
    },
  },
  marketsOnRecord: {
    from: ['predictionMarkets'],
    build: (p) =>
      records({
        id: 'marketsOnRecord',
        title: 'What prediction markets ask',
        noun: 'markets',
        shown: 4,
        note: 'A price on a market is the view of its traders. It is not a forecast by Ezana and not a decision.',
        rows: list(p.predictionMarkets?.markets).map((m, i) => ({
          key: `${m.url || m.title}-${i}`,
          when: m.date ? day(m.date) : null,
          label: m.title,
          text: m.text || null,
          status: 'Market opinion',
          url: m.url || null,
        })),
      }),
  },
  supplyChain: {
    from: ['valueChain'],
    build: (p) =>
      records({
        id: 'supplyChain',
        title: 'Where it sits in the supply chain',
        noun: 'layers',
        shown: 6,
        note: 'An analytical framework, not a complete list of suppliers.',
        rows: list(p.valueChain?.layers).map((l) => ({
          key: l.id || l.label,
          label: l.label,
          text: l.subject ? `Sells ${l.subject.products}` : 'Buys from others here',
          status: l.subject ? 'Operates here' : null,
        })),
      }),
  },
  rivalProducts: {
    from: ['competitors'],
    build: (p) =>
      records({
        id: 'rivalProducts',
        title: 'Competing products on record',
        noun: 'products',
        shown: 5,
        note: 'From each company’s own announcements.',
        rows: list(p.competitors).map((r, i) => ({
          key: `${r.company}-${r.product}-${i}`,
          when: r.date ? day(r.date) : null,
          label: `${r.company}, ${r.product}`,
          text: r.statement,
          status: r.isCustomer ? 'Also a customer' : null,
          url: r.url || null,
        })),
      }),
  },
});

/* ── which views a question gets ───────────────────────────────────────── */

const FALLBACK = { charts: ['revenueYears', 'segments'], facts: ['results'] };
export const OBJECTIVE_VIEWS = {
  fundamentals: {
    charts: ['revenueYears', 'segments', 'peerMargins'],
    facts: ['results', 'balance'],
  },
  valuation: {
    /* The estimates hold the reported years too, so with both on file the plain history gives way. */
    charts: ['estimates', 'revenueYears', 'peerGrowth', 'peerMargins'],
    facts: ['multiples'],
  },
  technical: { charts: [], facts: ['returns'] },
  price_move: { charts: ['performance', 'corporateEvents'], facts: ['returns'] },
  government_dependency: {
    charts: ['contractorExposure', 'contractYears', 'agencies', 'contractors'],
    facts: ['contractFacts'],
  },
  ownership: {
    charts: ['holders', 'holderTrend', 'insiderMonths', 'insiderTrades', 'stakesOnRecord'],
    facts: ['holderFacts'],
  },
  political_regulatory: {
    charts: ['memberTrades', 'memberHoldings', 'congressMonths', 'lobbyingYears', 'rulesOnRecord'],
    facts: ['congressFacts'],
  },
  geopolitical_exposure: { charts: ['regions', 'regionShare', 'segments'], facts: [] },
  company_risk: {
    charts: ['segments', 'regions', 'peerMargins', 'filingPassages'],
    facts: ['results', 'multiples', 'balance'],
  },
  leadership_succession: { charts: ['leadershipRecords', 'corporateEvents'], facts: [] },
  leadership: { charts: ['leadershipRecords', 'corporateEvents'], facts: [] },
  definition: { charts: [], facts: [] },
  macro: { charts: [], facts: [] },
  quant_strategy: { charts: [], facts: [] },
  scenario_analysis: { charts: [], facts: [] },
};

/* What each panel is called when it arrived and this answer does not draw it. */
const PANEL_LABEL = {
  financials: 'reported results',
  capex: 'cash flow and capital spending',
  revenueGeo: 'revenue by region',
  segments: 'revenue by segment',
  performance: 'share price changes',
  peers: 'peer results',
  expectations: 'valuation multiples and estimates',
  contracts: 'federal contracts',
  contractsProfile: 'federal contracts',
  positioning: 'institutional holdings',
  holders: 'institutional holdings',
  congress: 'congressional trades',
  congressActivity: 'congressional trades',
  politician: 'congressional records',
  lobbyingProfile: 'lobbying spend',
  associations: 'trade associations',
  disclosures: 'passages from company filings',
  balanceSheet: 'balance sheet',
  contractorExposure: 'the largest federal contractors',
  leadership: 'leadership records',
  corporateEvents: 'company events filed with the SEC',
  eventScreen: 'a list of company filings',
  exportControls: 'export controls',
  sanctions: 'sanctions records',
  customerCapex: 'customer capital spending',
  hyperscalers: 'cloud company spending',
  valueChain: 'industry position',
  competitors: 'competing products',
  industry: 'industry map',
  country: 'country profile',
  macro: 'economic series',
  commodity: 'commodity prices',
  correlation: 'price correlation',
  valuation: 'a valuation model',
  factorSensitivity: 'price sensitivity to economic series',
  guidance: 'management guidance',
  filingFacts: 'segments and debt',
  congressEvents: 'disclosed trades and prices',
  bothBought: 'purchases by insiders and members of Congress',
  insider: 'trades by company insiders',
  insiderTrades: 'trades by company insiders',
  pay: 'executive pay',
  stakes: 'large holders',
  funds: 'fund weights',
  retail: 'store sales',
  entity: 'company names over time',
  attention: 'public attention',
  federalRules: 'federal rules',
  predictionMarkets: 'prediction markets',
  fundFit: 'fit with your fund',
};
/* Handled elsewhere in the widget, or a status and not data. */
const NOT_DATA = new Set([
  'portfolio',
  'technical',
  'catalysts',
  'valuationStatus',
  'fundFit',
  'readiness',
]);
/** The datasets behind an answer that are late, partly loaded or absent. Nothing when all are current. */
function readinessComponent(rows) {
  const say = list(rows).filter(
    (r) => !['current', 'not_licensed', 'not_checked'].includes(r.state),
  );
  return say.length
    ? {
        id: 'dataset_readiness',
        type: 'records',
        title: 'How complete the data behind this is',
        unit: null,
        noun: 'datasets',
        note: null,
        rows: say.map((r) => ({
          key: r.id,
          label: r.label,
          text:
            [r.why, r.latest ? `Newest record: ${r.latest}.` : null, r.delay]
              .filter(Boolean)
              .join(' ') || r.says,
          status: r.says,
        })),
        total: say.length,
        shown: 4,
        sources: [],
      }
    : null;
}
const empty = (x) =>
  x == null || (Array.isArray(x) && !x.length) || (typeof x === 'object' && !Object.keys(x).length);

/**
 * @param {object} panels      a run's panels, merged by name
 * @param {string[]} objectives  what the question asks, the first leading
 * @param {{ ticker?: string|null, per?: number, views?: string[] }} opts  `per`: charts for each
 *   part of a question; `views`: those of the capabilities the plan combined, which come first
 * @returns {{ charts, facts, forward, hypothetical, reasoned, draws: Set<string>, notDrawn: string[] }}
 *   `forward`: scenarios and what they rest on, which lead when the question asked for them
 */
export function panelComponents(
  panels,
  objectives = [],
  { ticker = null, per = 2, views: planned = [], question = '' } = {},
) {
  const p = panels || {};
  const parts = objectives.filter((o) => OBJECTIVE_VIEWS[o]);
  const charts = [];
  const got = [];
  const draws = new Set();
  const used = new Set();
  const build = (id) => {
    const v = PANEL_VIEWS[id];
    if (!v || !v.from.some((k) => !empty(p[k]))) return null;
    let c = null;
    try {
      c = v.build(p, { ticker, question });
    } catch {
      /* A stored or changed panel costs its own chart and nothing else. */
    }
    if (!c) return null;
    const from = v.from.filter((k) => !empty(p[k]));
    /* What the figures are, and which panels they rest on (a stored answer is checked against
       the reader's plan by them). */
    return {
      ...c,
      panels: from,
      draws: v.draws || [],
      meta: figureContract(id, { entity: ticker, period: c.period }),
    };
  };
  const made = forwardComponents(p.forward);
  const { hypothetical } = made;
  const forward = made.components.filter((c) => c.type !== 'kpis');
  if (made.components.length) used.add('forward');
  /* What the market pays today leads the figures. */
  got.push(...made.components.filter((c) => c.type === 'kpis'));
  const take = (c) => {
    c.panels.forEach((k) => used.add(k));
    c.draws.forEach((d) => draws.add(d));
    return c;
  };
  /* Asked for by its own question ("how closely do these move together"), whatever the method. */
  const together = build('correlations');
  if (together) (together.type === 'kpis' ? got : charts).push(take(together));
  const listed = build('eventScreen');
  if (listed) charts.push(take(listed));
  /* The candidates: what the plan combined, what the mapping gives this kind of question, and whatever else
     arrived that the question names. select.js decides which of them the answer shows. */
  const baseline = parts.length
    ? parts.map((o) => OBJECTIVE_VIEWS[o])
    : planned.length
      ? []
      : [FALLBACK];
  const words = ideasOf(question);
  const names = Object.entries(COMPONENT_CONTRACTS)
    .filter(
      ([id, k]) =>
        PANEL_VIEWS[id] && k.shape !== 'reason' && [...ideasOf(k.about)].some((w) => words.has(w)),
    )
    .map(([id]) => id);
  const ids = [
    ...new Set([
      ...planned,
      ...baseline.flatMap((b) => b.charts),
      ...baseline.flatMap((b) => b.facts),
      ...names,
    ]),
  ].filter((id) => !['correlations', 'eventScreen'].includes(id));
  const pool = ids
    .filter((id) => !(id === 'multiples' && got.some((f) => f?.id === 'valuation_now')))
    .map(build)
    .filter(Boolean);
  const ask = {
    question,
    objectives: parts,
    planned: parts.length || planned.length ? planned : ids,
    panels: p,
  };
  const figures = selectComponents(
    pool.filter((c) => c.type === 'kpis'),
    ask,
  );
  got.push(...figures.chosen.map(take));
  /* Two charts for one kind of question, one for each part of several, and one more where the plan or the
     question itself points at it. */
  const base = Math.max(1, parts.length) * per;
  const drawings = pool.filter((c) => c.type !== 'kpis');
  const usual = new Set(baseline.flatMap((b) => b.charts));
  const extra = Math.min(
    2,
    drawings.filter((c) => planned.includes(c.id) || (names.includes(c.id) && !usual.has(c.id)))
      .length,
  );
  const picked = selectComponents(drawings, {
    ...ask,
    per,
    room: Math.min(base + extra, 5) - charts.length,
  });
  charts.push(...picked.chosen.map(take));
  const left = [...picked.left, ...figures.left];
  /* What the analysis step worked out, after the figures it rests on. A timeline replaces the
     plain list of filings, and three of these are enough beside the charts. */
  const reasoned = ['explanations', 'comparisons', 'timeline', 'coverage']
    .map(build)
    .filter(Boolean);
  if (reasoned.some((c) => c.id === 'timeline')) {
    const at = charts.findIndex((c) => c.id === 'corporateEvents');
    if (at >= 0) charts.splice(at, 1);
  }
  const facts = got.filter(Boolean);
  /* A study that could not be worked out is a line under the analysis it belongs with. Only when nothing at all
     was drawn does it stand alone, because then it is the answer. */
  if (made.missing?.length) {
    const beside = charts.length ? charts : facts;
    if (beside.length)
      beside[0] = {
        ...beside[0],
        note: [beside[0].note, ...made.missing.map(missingLine)].filter(Boolean).join(' '),
      };
    else
      forward.push({
        id: 'not_calculated',
        type: 'records',
        title: 'What could not be calculated',
        unit: null,
        noun: 'lines',
        note: null,
        rows: made.missing.map((m) => ({
          key: m.title,
          label: m.title,
          text: m.why,
          status: null,
        })),
        total: made.missing.length,
        shown: 3,
        sources: [],
      });
  }
  const notDrawn = [
    ...new Set(
      Object.keys(p)
        .filter((k) => !NOT_DATA.has(k) && !used.has(k) && !empty(p[k]) && PANEL_LABEL[k])
        .map((k) => PANEL_LABEL[k]),
    ),
  ];
  return {
    /* Beside a scenario, two charts of what was reported are enough. */
    charts: forward.length ? charts.slice(0, Math.max(2, parts.length)) : charts,
    /* What could have been drawn and is not, with the reason. */
    left,
    facts,
    forward,
    hypothetical,
    reasoned: [
      ...reasoned.slice(0, forward.length ? 1 : 3),
      readinessComponent(p.readiness?.rows),
    ].filter(Boolean),
    draws,
    notDrawn,
  };
}
