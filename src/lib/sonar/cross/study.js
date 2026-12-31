/**
 * One link between datasets as a study of the answer (Phase VII, Dec 29 2026): the mechanism, what each record
 * says about it, what else could explain it and what would settle it. It uses the same shape, checks, plan
 * limits and storage as every other study (scenario/figures.js). Pure, no model.
 */
import { assume } from '../scenario/assumptions.js';
import { figure, money, ok, pct, signed } from '../scenario/figures.js';
import { segmentTable } from '../scenario/segments.js';
import {
  chronology,
  conclude,
  distinct,
  EVIDENCE_LINK_VERSION,
  inOrder,
  observe,
} from './evidence.js';
import { commitmentsBesideGrowth, OBSERVERS } from './observations.js';
import { THEME } from './themes.js';

export const CROSS_VERSION = 'cross-study-v1';
/* What would change the conclusion, by what is missing. */
const SETTLE = {
  cross_procurement: 'Revenue by customer, for several years, from the company’s own reports.',
  cross_regulation:
    'A filing in which the company says a named rule applies to it, and what it costs.',
  cross_congress:
    'Many more disclosures, across many companies, measured on days not used to choose the rule.',
  cross_positioning: 'Eight or more complete quarters from the same managers.',
  cross_geography:
    'The company’s own account of what a rule stops it from selling, and of where it makes and buys.',
  cross_consumer: 'Two or more years of matching quarters, for several companies.',
  cross_events: 'A filing or an official decision.',
  cross_insider:
    'Several years of forms across many companies, with sales on a trading plan marked as such.',
  cross_pay: 'More years, and the targets the board set beforehand.',
  cross_activist: 'What the holder asked for and what the company agreed to, in their own filings.',
  cross_funds: 'Each fund’s own statement of what it follows and why it holds the shares.',
};

export function crossStudy(
  id,
  { panels, ticker, question = '', now = new Date(), readiness = [] },
) {
  const theme = THEME[id];
  const none = (why) => ({ id, title: theme.label, status: 'none', why, entity: ticker || null });
  const found = OBSERVERS[id](panels || {}, { ticker, question, now }).filter(Boolean);
  const late = (readiness || []).filter(
    (r) =>
      theme.datasets.includes(r.id) &&
      !['current', 'not_checked', 'not_licensed'].includes(r.state),
  );
  const { kept, repeats } = distinct(found);
  const real = kept.filter((o) => o.relation !== 'unavailable');
  if (!real.length)
    return none(kept.map((o) => o.text).join(' ') || 'No record that bears on this was read.');
  const said = conclude(real, theme);
  const rows = inOrder(kept);
  const panelsUsed = [...new Set(real.map((o) => o.panel).filter((p) => p && panels?.[p] != null))];
  const outputs = real
    .filter((o) => ok(o.value) && o.unit)
    .map((o) =>
      figure(
        o.id,
        o.value,
        o.method === 'As reported'
          ? 'observed'
          : /average|correlation|sessions/i.test(`${o.method} ${o.metric}`)
            ? 'estimated'
            : 'calculated',
        {
          label: o.label,
          text: o.text,
          unit: o.unit,
          date: o.publicAt || o.observed,
          panels: [o.panel],
        },
      ),
    );
  const lead =
    rows.find((o) =>
      ['direct', 'against', 'indirect', 'exposure', 'association'].includes(o.relation),
    ) || rows[0];
  return {
    id,
    title: theme.label,
    status: kept.some((o) => o.relation === 'unavailable') || late.length ? 'partial' : 'ok',
    entity: ticker,
    says: `${said.says} ${lead.text}`,
    horizon: 'as recorded',
    assumptions: [],
    inputs: [],
    outputs,
    links: {
      version: EVIDENCE_LINK_VERSION,
      theme: id,
      state: said.state,
      conclusion: said.says,
      mechanism: theme.mechanism,
      evidence: rows,
      timeline: chronology(real).slice(-12),
      alternatives: theme.alternatives,
      confounders: theme.confounders,
      settles: SETTLE[id],
      repeats,
    },
    method: `${theme.temporal} ${theme.matching} Each record is placed by which way it points and how directly. The conclusion follows from that by fixed rules, not from how many records there are.`,
    version: CROSS_VERSION,
    limits: [
      ...theme.limits,
      ...late.map((r) => `${r.label}: ${r.says.toLowerCase()}.${r.why ? ` ${r.why}` : ''}`),
      ...(repeats
        ? [
            `${repeats} ${repeats === 1 ? 'record repeats' : 'records repeat'} one already listed and ${repeats === 1 ? 'is' : 'are'} not counted again.`,
          ]
        : []),
    ],
    panels: panelsUsed,
  };
}

/** The figures that go with a link, or null. Only where the records hold them. */
export function crossFigures(id, { panels, ticker, question = '' }) {
  if (id === 'cross_procurement') return commitments(panels, ticker, question);
  if (id === 'cross_congress')
    return afterDisclosure(panels.congressEvents, 'congressEvents', ticker);
  if (id === 'cross_insider') return afterDisclosure(panels.insider?.study, 'insider', ticker);
  if (id === 'cross_pay') return payByYear(panels, ticker);
  if (id === 'cross_funds') return fundMove(panels, ticker);
  if (id === 'cross_geography') return regionFall(panels, ticker);
  if (id === 'cross_consumer') return attentionPath(panels, ticker) || retailPath(panels, ticker);
  return null;
}

function commitments(p, ticker, question) {
  const share = OBSERVERS.cross_procurement(p, { ticker }).find(
    (o) => o?.id === 'government_revenue_reported' && ok(o.value),
  );
  /* What a cut would do, only on the share the company itself states. */
  if (
    share &&
    /\b(?:cut|cuts|fall|falls|drop|reduc\w*|if|scenario|shutdown|sequest\w*|lower)\b/i.test(
      question,
    )
  ) {
    const cuts = [-0.05, -0.1, -0.2].map((v, i) =>
      assume('others_change', v, 'illustrative', {
        as: `cut_${i}`,
        label: 'Change in what the government pays this company',
        basis: 'the same steps for every company',
      }),
    );
    return {
      id: 'procurement_scenario',
      title: 'If the government spent less with the company',
      status: 'ok',
      entity: ticker,
      says: `The company states that ${pct(share.value)} of revenue comes from the government. A fall of 10% in that would take ${pct(share.value * 0.1)} off revenue, with everything else held.`,
      horizon: 'one year, once the fall reaches revenue',
      assumptions: cuts,
      inputs: [
        figure('share', share.value, 'observed', {
          label: 'Stated share of revenue from the government',
          text: pct(share.value),
          unit: 'share',
          date: share.publicAt,
          panels: ['disclosures'],
        }),
      ],
      outputs: cuts.map((c, i) =>
        figure(`revenue_${i}`, share.value * c.value, 'hypothetical', {
          label: 'Change in company revenue',
          text: signed(share.value * c.value),
          unit: 'share',
          horizon: 'one year',
          assumptions: [c.id],
          panels: ['disclosures'],
        }),
      ),
      table: {
        corner: 'Change',
        columns: [
          { id: 'cut', label: 'Government revenue', kind: 'observed' },
          { id: 'rev', label: 'Company revenue', kind: 'hypothetical' },
        ],
        rows: cuts.map((c, i) => ({
          id: `r${i}`,
          label: `Case ${i + 1}`,
          cells: [
            { text: signed(c.value, 0) },
            { text: signed(share.value * c.value), value: share.value * c.value },
          ],
        })),
      },
      method: 'Stated government share of revenue x the assumed change.',
      version: CROSS_VERSION,
      limits: [
        'A budget cut does not reach every contractor equally, and work already committed is paid over years.',
        'Profit is not worked out, because the margin on this work is not known.',
      ],
      panels: ['disclosures'],
    };
  }
  const rows = commitmentsBesideGrowth(p);
  if (rows.length < 2) return null;
  const panels = ['contractsProfile', p.financials ? 'financials' : 'capex'];
  return {
    id: 'commitments_and_revenue',
    title: 'Federal commitments beside later company growth',
    status: 'ok',
    entity: ticker,
    says: `Commitments were ${money(rows.at(-1).amount)} in federal fiscal ${rows.at(-1).fy}${ok(rows.at(-1).change) ? `, ${signed(rows.at(-1).change)} on the year before` : ''}.`,
    horizon: 'as reported',
    assumptions: [],
    inputs: [],
    outputs: rows.map((r) =>
      figure(`fy_${r.fy}`, r.amount, 'observed', {
        label: `Commitments, federal fiscal ${r.fy}`,
        text: money(r.amount),
        unit: 'USD',
        date: `${r.fy}-09-30`,
        panels: ['contractsProfile'],
      }),
    ),
    table: {
      corner: 'Federal fiscal year',
      unit: 'As reported',
      columns: [
        { id: 'amount', label: 'Committed', kind: 'observed' },
        { id: 'change', label: 'Change', kind: 'observed' },
        { id: 'next', label: 'Company revenue, year after', kind: 'observed' },
      ],
      rows: rows.map((r) => ({
        id: `y${r.fy}`,
        label: String(r.fy),
        cells: [
          { text: money(r.amount), value: r.amount },
          { text: ok(r.change) ? signed(r.change) : '' },
          {
            text: ok(r.next) ? signed(r.next) : 'not reported yet',
            sub: r.nextEnd ? `to ${r.nextEnd}` : null,
          },
        ],
      })),
    },
    method:
      'Net federal commitments in each complete federal year, beside growth in the company year that ends 2 to 14 months after.',
    version: CROSS_VERSION,
    limits: [
      'Company revenue is from all customers.',
      'Two columns beside each other are not cause and effect.',
    ],
    panels,
  };
}

function afterDisclosure(s, panel, ticker) {
  const cells = ['purchases', 'sales'].flatMap((k) =>
    (s?.[k]?.horizons || []).filter((h) => h.n).map((h) => ({ k, h })),
  );
  if (!cells.length) return null;
  const name = (x) =>
    `After ${x.k === 'purchases' ? 'a purchase' : 'a sale'} was disclosed, ${x.h.horizon} sessions`;
  return {
    id: 'after_disclosure',
    title: 'Shares against the market after a disclosure',
    status: 'ok',
    entity: ticker,
    says: `${name(cells.at(-1))}: ${signed(cells.at(-1).h.average)} on average over ${cells.at(-1).h.n} separate days.`,
    horizon: '5 and 21 sessions',
    assumptions: [],
    inputs: [],
    outputs: cells.map((x) =>
      figure(`${x.k}_${x.h.horizon}`, x.h.average, x.h.enough ? 'estimated' : 'calculated', {
        label: name(x),
        text: signed(x.h.average),
        unit: 'share',
        date: s.to,
        panels: [panel],
      }),
    ),
    table: {
      corner: 'After the disclosure',
      unit: 'Against the market',
      columns: [
        { id: 'n', label: 'Days', kind: 'observed' },
        { id: 'avg', label: 'Average', kind: 'estimated' },
        { id: 'med', label: 'Median', kind: 'estimated' },
        { id: 'above', label: 'Beat it', kind: 'observed' },
      ],
      rows: cells.map((x) => ({
        id: `${x.k}_${x.h.horizon}`,
        label: `${x.k === 'purchases' ? 'Purchase' : 'Sale'}, ${x.h.horizon} sessions`,
        cells: [
          { text: String(x.h.n) },
          {
            text: signed(x.h.average),
            value: x.h.average,
            sub: x.h.enough && ok(x.h.se) ? `± ${pct(x.h.se)}` : 'too few to test',
          },
          { text: signed(x.h.median) },
          { text: `${x.h.above} of ${x.h.n}` },
        ],
      })),
    },
    method:
      'Return of the shares less a broad market fund, from the first session after each disclosure. Several disclosures on one day are one. Errors allow for days that overlap.',
    version: s.version,
    limits: [
      'One company, chosen because it was asked about, so this is a description and no test of a rule.',
      'Prices are adjusted for splits and leave out dividends. Trading costs are not taken off.',
    ],
    panels: [panel],
  };
}

/** Pay by year with what stood beside it. A year without a figure says so. */
function payByYear(p, ticker) {
  const s = p.pay;
  if (!s || s.years.length < 2) return null;
  const step = new Map(s.steps.map((x) => [x.year, x]));
  return {
    id: 'pay_and_results',
    title: 'Chief executive pay beside profit and return',
    status: 'ok',
    entity: ticker,
    says: `Total pay was ${money(s.latest.total)} in fiscal ${s.latest.fiscalYear}${step.get(s.latest.fiscalYear) ? `, ${signed(step.get(s.latest.fiscalYear).pay)} on the year before` : ''}.`,
    horizon: 'as reported',
    assumptions: [],
    inputs: [],
    outputs: s.years.map((y) =>
      figure(`pay_${y.fiscalYear}`, y.total, 'observed', {
        label: `Total pay, fiscal ${y.fiscalYear}`,
        text: money(y.total),
        unit: 'USD',
        date: y.filedAt ? String(y.filedAt).slice(0, 10) : null,
        panels: ['pay'],
      }),
    ),
    table: {
      corner: 'Fiscal year',
      unit: 'As reported',
      columns: [
        { id: 'pay', label: 'Total pay', kind: 'observed' },
        { id: 'income', label: 'Net income', kind: 'observed' },
        { id: 'tsr', label: 'Shares, over the year', kind: 'observed' },
        { id: 'peer', label: 'Peer group', kind: 'observed' },
      ],
      rows: s.years.map((y) => {
        const d = step.get(y.fiscalYear);
        const or = (v) => (ok(v) ? { text: signed(v), value: v } : { text: 'not stated' });
        return {
          id: `y${y.fiscalYear}`,
          label: String(y.fiscalYear),
          cells: [
            { text: money(y.total), value: y.total },
            ok(y.netIncome)
              ? { text: money(y.netIncome), value: y.netIncome }
              : { text: 'not stated' },
            or(d?.shares),
            or(d?.peers),
          ],
        };
      }),
    },
    method:
      'The company’s pay-versus-performance table. The return of one year is the value of $100 at its end over the value a year before.',
    version: CROSS_VERSION,
    limits: [
      'Total pay is an accounting value, not money received.',
      'The company chooses its own peer group.',
    ],
    panels: ['pay'],
  };
}

/** What a move in one share does to each fund, at its reported weight and with everything else held. */
function fundMove(p, ticker) {
  const rows = (p.funds || []).filter((f) => f.pct > 0).slice(0, 6);
  if (!rows.length) return null;
  const cut = assume('others_change', -0.1, 'illustrative', {
    as: 'share_fall',
    label: 'Fall in the share price',
    basis: 'the same for every fund',
  });
  return {
    id: 'fund_exposure',
    title: 'Funds with the largest weight, and a 10% fall in the shares',
    status: 'ok',
    entity: ticker,
    says: `A 10% fall in the shares would take ${pct((rows[0].pct / 100) * 0.1, 2)} off ${rows[0].ticker}, with its other holdings unchanged.`,
    horizon: 'one move',
    assumptions: [cut],
    inputs: rows.map((f) =>
      figure(`weight_${f.ticker}`, f.pct / 100, 'observed', {
        label: `Weight in ${f.ticker}`,
        text: pct(f.pct / 100),
        unit: 'share',
        date: f.reportDate,
        panels: ['funds'],
      }),
    ),
    outputs: rows.map((f) =>
      figure(`effect_${f.ticker}`, (f.pct / 100) * cut.value, 'hypothetical', {
        label: `Change in ${f.ticker}`,
        text: signed((f.pct / 100) * cut.value, 2),
        unit: 'share',
        horizon: 'one move',
        assumptions: [cut.id],
        panels: ['funds'],
      }),
    ),
    table: {
      corner: 'Fund',
      columns: [
        { id: 'weight', label: 'Weight', kind: 'observed' },
        { id: 'effect', label: 'Change in the fund', kind: 'hypothetical' },
      ],
      rows: rows.map((f) => ({
        id: f.ticker,
        label: f.ticker,
        cells: [
          { text: pct(f.pct / 100), value: f.pct / 100, sub: f.reportDate },
          { text: signed((f.pct / 100) * cut.value, 2), value: (f.pct / 100) * cut.value },
        ],
      })),
    },
    method: 'Reported weight x the assumed move.',
    version: CROSS_VERSION,
    limits: [
      'Weights have moved since the report.',
      'Other holdings often fall with it, which this leaves out.',
    ],
    panels: ['funds'],
  };
}

/** Store sales beside the company’s own, where no page views are tied to it. */
function retailPath(p, ticker) {
  const k = p.retail;
  if (!k || k.rows.length < 2) return null;
  const rows = k.rows.slice(-8);
  const last = rows.at(-1);
  return {
    id: 'retail_and_sales',
    title: 'Company sales beside all US stores of its kind',
    status: 'ok',
    entity: ticker,
    says: `In the quarter to ${last.end} the company’s revenue changed ${signed(last.company)} and sales of all US ${k.label} ${signed(last.category)}.`,
    horizon: 'as reported',
    assumptions: [],
    inputs: [],
    outputs: rows.map((r) =>
      figure(`gap_${r.end}`, r.company - r.category, 'calculated', {
        label: `Company less all stores, quarter to ${r.end}`,
        text: signed(r.company - r.category),
        unit: 'share',
        date: r.end,
        panels: ['retail', 'financials'],
      }),
    ),
    table: {
      corner: 'Quarter to',
      unit: 'Against a year before',
      columns: [
        { id: 'company', label: 'Company revenue', kind: 'observed' },
        { id: 'stores', label: 'All US stores', kind: 'observed' },
      ],
      rows: rows.map((r) => ({
        id: r.end,
        label: r.end,
        cells: [
          { text: signed(r.company), value: r.company },
          { text: signed(r.category), value: r.category },
        ],
      })),
    },
    method:
      'Growth on the same quarter a year before. Store sales are the three months nearest the company’s quarter, before inflation.',
    version: CROSS_VERSION,
    limits: [
      'Company revenue includes other countries and other lines of business.',
      'Growing faster than all stores is not the same as taking customers from them.',
    ],
    panels: ['retail', 'financials'],
  };
}

function regionFall(p, ticker) {
  const t = segmentTable(p.filingFacts?.facts, 'geography');
  if (!t || t.span !== 'year' || !ok(t.total.revenue)) return null;
  const cut = assume('others_change', -0.25, 'illustrative', {
    as: 'region_fall',
    label: 'Fall in revenue from one region',
    basis: 'the same for every region',
  });
  const rows = t.rows.slice(0, 5);
  return {
    id: 'region_scenario',
    title: 'If revenue from one region fell by a quarter',
    status: 'ok',
    entity: ticker,
    says: `A 25% fall in ${rows[0].label} would take ${pct(rows[0].share * 0.25)} off company revenue, with the other regions held.`,
    horizon: 'one year',
    assumptions: [cut],
    inputs: rows.map((r, i) =>
      figure(`region_${i}`, r.revenue, 'observed', {
        label: `Revenue, ${r.label}`,
        text: money(r.revenue),
        unit: 'USD',
        date: t.end,
        panels: ['filingFacts'],
      }),
    ),
    outputs: rows.map((r, i) =>
      figure(`effect_${i}`, r.share * cut.value, 'hypothetical', {
        label: `Company revenue if ${r.label} fell 25%`,
        text: signed(r.share * cut.value),
        unit: 'share',
        horizon: 'one year',
        assumptions: [cut.id],
        panels: ['filingFacts'],
      }),
    ),
    table: {
      corner: 'Region',
      columns: [
        { id: 'rev', label: 'Revenue', kind: 'observed' },
        { id: 'share', label: 'Share', kind: 'observed' },
        { id: 'eff', label: 'Company revenue', kind: 'hypothetical' },
      ],
      rows: rows.map((r, i) => ({
        id: `g${i}`,
        label: r.label,
        cells: [
          { text: money(r.revenue) },
          { text: pct(r.share) },
          { text: signed(r.share * cut.value), value: r.share * cut.value },
        ],
      })),
    },
    method: 'Region’s share of revenue x the assumed fall.',
    version: CROSS_VERSION,
    limits: [
      'An illustration for each region, not a view on which could fall.',
      'Costs, suppliers and factories in the region are not known and not included.',
    ],
    panels: ['filingFacts'],
  };
}

function attentionPath(p, ticker) {
  const rows = (p.attention?.rows || []).filter((r) => ok(r.salesGrowth)).slice(-8);
  if (rows.length < 2 || !rows.some((r) => ok(r.viewsGrowth))) return null;
  return {
    id: 'attention_and_sales',
    title: 'Page views and sales, each against a year before',
    status: 'ok',
    entity: ticker,
    says: `In the quarter to ${rows.at(-1).end}, sales changed ${signed(rows.at(-1).salesGrowth)}${ok(rows.at(-1).viewsGrowth) ? ` and page views ${signed(rows.at(-1).viewsGrowth)}` : ''} on a year before.`,
    horizon: 'by quarter',
    assumptions: [],
    inputs: [],
    outputs: rows.map((r) =>
      figure(`sales_${r.end}`, r.salesGrowth, 'calculated', {
        label: `Sales growth, quarter to ${r.end}`,
        text: signed(r.salesGrowth),
        unit: 'share',
        date: r.end,
        panels: ['financials'],
      }),
    ),
    table: {
      corner: 'Quarter to',
      unit: 'Against a year before',
      columns: [
        { id: 'v', label: 'Page views', kind: 'observed' },
        { id: 's', label: 'Sales', kind: 'observed' },
      ],
      rows: rows.map((r) => ({
        id: r.end,
        label: r.end,
        cells: [
          { text: ok(r.viewsGrowth) ? signed(r.viewsGrowth) : 'not collected' },
          { text: signed(r.salesGrowth) },
        ],
      })),
    },
    method:
      'Average daily views in the 91 days to the quarter end, and reported revenue, each over the same quarter a year before.',
    version: p.attention.version,
    limits: ['Attention is not demand, and a company’s sales are more than one brand.'],
    panels: ['attention', 'financials'],
  };
}
export { observe };
