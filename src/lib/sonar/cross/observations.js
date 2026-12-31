/**
 * What each dataset a run has read says about one link (Phase VII, Dec 29 2026). One function a theme, from the
 * run's panels to observations (evidence.js). A panel that is not there gives an "unavailable" line where the link
 * needs it, and nothing where it only helps. No figure is made up and none is worked out twice. Pure.
 */
import { RELATIONSHIP } from '../reasoning/relationships.js';
import { oneLine, money, ok, pct, signed } from './words.js';
import { rangeText, METRIC_LABEL } from '../scenario/guided.js';
import { inForce } from '../../filings/guidance.js';
import { segmentTable } from '../scenario/segments.js';
import { observe } from './evidence.js';
import { ruleBears } from './rules.js';

const list = (x) => (Array.isArray(x) ? x.filter(Boolean) : []);
const run = (id, p, ticker) => {
  const r = RELATIONSHIP[id]?.calculate(p, { ticker, question: '' });
  return r?.status === 'measured' ? r : null;
};
/* One result of the reasoning step as an observation. */
const measured = (relation, id, r, panel, x = {}) =>
  observe(relation, {
    id,
    label: RELATIONSHIP[id].title,
    text: `${r.left.label}: ${r.left.text}${r.left.period ? ` (${r.left.period})` : ''}. ${r.says}`,
    panel,
    metric: r.left.label,
    value: r.left.value,
    unit: 'share',
    period: r.left.period,
    method: 'Calculated from the figures read',
    limit: r.limitation,
    ...x,
  });

function outlook(p, ticker) {
  const g =
    inForce(p.guidance?.history || []).find((x) => x.metric === 'revenue') ||
    inForce(p.guidance?.history || [])[0];
  return g
    ? observe('context', {
        id: 'outlook',
        label: 'The company’s own outlook',
        text: `${METRIC_LABEL[g.metric]} for ${g.period}: ${rangeText(g)}, published ${g.publishedAt}.`,
        panel: 'guidance',
        entity: ticker,
        publicAt: g.publishedAt,
        period: g.period,
        metric: g.metric,
        limit: 'An outlook, not a result.',
        origin: g.accession,
        url: g.url,
      })
    : null;
}
function growthOf(p) {
  const y = list(p.financials?.years);
  return y[0]?.revenue > 0 && y[1]?.revenue > 0
    ? { value: y[0].revenue / y[1].revenue - 1, end: y[0].periodEnd }
    : null;
}
function results(p, ticker, relation = 'context') {
  const g = growthOf(p);
  return g
    ? observe(relation, {
        id: 'results',
        label: 'Reported revenue',
        text: `Revenue changed ${signed(g.value)} in the fiscal year to ${g.end}.`,
        panel: 'financials',
        entity: ticker,
        observed: g.end,
        period: `fiscal year to ${g.end}`,
        metric: 'revenue growth',
        unit: 'share',
        value: g.value,
        limit: 'The filing date is not stored beside it.',
      })
    : null;
}
const missing = (id, label, text, panel = null) =>
  observe('unavailable', { id, label, text, panel });

/** Commitments by federal year beside company revenue growth in the fiscal year that ends within a year after. */
export function commitmentsBesideGrowth(p) {
  const years = list(p.contractsProfile?.years).filter((y) => y.complete);
  const rev = list(p.financials?.years).length ? list(p.financials.years) : list(p.capex?.years);
  return years
    .map((y, i) => {
      const before = years[i - 1];
      const end = `${y.fy}-09-30`;
      const own = rev.find((r) => {
        const d = (Date.parse(r.periodEnd) - Date.parse(end)) / 864e5;
        return d > 60 && d <= 425;
      });
      const prior =
        own &&
        rev.find(
          (r) => Math.abs((Date.parse(own.periodEnd) - Date.parse(r.periodEnd)) / 864e5 - 365) < 12,
        );
      return {
        fy: y.fy,
        amount: y.amount,
        change: before?.amount > 0 && before.fy === y.fy - 1 ? y.amount / before.amount - 1 : null,
        next: own && prior?.revenue > 0 ? own.revenue / prior.revenue - 1 : null,
        nextEnd: own && prior?.revenue > 0 ? own.periodEnd : null,
      };
    })
    .filter((r) => r.change != null || r.next != null);
}

/** What the shares did after trades became public, for either kind of trader. A test only with enough days. */
function afterTrades(s, panel, ticker) {
  const out = [];
  for (const k of ['purchases', 'sales']) {
    const h = s[k].horizons.find((x) => x.horizon === 21);
    if (!h?.n) continue;
    const base = `${h.n} separate days on which ${k} were disclosed. Over the next 21 sessions the shares did ${signed(h.average)} against the market on average, and beat it ${h.above} of ${h.n} times.`;
    const clear = h.enough && Math.abs(h.t ?? 0) >= 1.96;
    /* A purchase followed by a fall, or a sale followed by a rise, speaks against it. */
    const way = (k === 'purchases') === h.average > 0;
    out.push(
      observe(
        !h.enough ? 'insufficient' : clear ? (way ? 'association' : 'against') : 'insufficient',
        {
          id: `after_${k}`,
          label: `After disclosed ${k}`,
          text: h.enough
            ? `${base} ${clear ? 'That is larger than its error.' : 'That is within its error, so it shows nothing.'}`
            : `${base} At least ${s.least} are needed for a test.`,
          panel,
          entity: ticker,
          period: `${s.from} to ${s.to}`,
          metric: 'return against the market',
          unit: 'share',
          value: h.average,
          method: 'First session after disclosure, 21 sessions, less the market',
          limit: 'One company. Days overlap.',
        },
      ),
    );
  }
  return out;
}

export const OBSERVERS = {
  cross_procurement(p, { ticker }) {
    const out = [];
    const stated = run('government_revenue_reported', p, ticker);
    out.push(
      stated
        ? measured(
            stated.reading === 'small' ? 'against' : 'exposure',
            'government_revenue_reported',
            stated,
            'disclosures',
            {
              entity: ticker,
              publicAt: list(p.disclosures).find((d) => d.kind === 'customer_concentration')
                ?.filedAt,
            },
          )
        : missing(
            'government_revenue_reported',
            'Government share of revenue',
            'The filings read do not state a share of revenue from the government, so how much of the company depends on it is not known.',
            'disclosures',
          ),
    );
    const scale = run('obligations_vs_revenue', p, ticker);
    if (scale)
      out.push(
        measured('context', 'obligations_vs_revenue', scale, 'contractsProfile', {
          entity: ticker,
        }),
      );
    else if (!p.contractsProfile)
      out.push(
        missing(
          'obligations',
          'Federal commitments',
          'No federal contract record is tied to this company, or it was not read.',
          'contractsProfile',
        ),
      );
    const agency = run('agency_concentration', p, ticker);
    if (agency)
      out.push(
        measured('context', 'agency_concentration', agency, 'contractsProfile', {
          entity: agency.left.label,
        }),
      );
    const rows = commitmentsBesideGrowth(p).filter((r) => r.change != null && r.next != null);
    if (rows.length) {
      const same = rows.filter((r) => Math.sign(r.change) === Math.sign(r.next)).length;
      const says = `In ${same} of ${rows.length} years, company revenue then moved the same way as commitments.`;
      out.push(
        observe(
          rows.length < 5
            ? 'insufficient'
            : same / rows.length >= 0.75
              ? 'association'
              : same / rows.length <= 0.25
                ? 'against'
                : 'insufficient',
          {
            id: 'commitments_then_revenue',
            label: 'Commitments, then revenue',
            text: `${says}${rows.length < 5 ? ' That is too few years to read anything from.' : ''}`,
            panel: 'contractsProfile',
            entity: ticker,
            period: `federal fiscal ${rows[0].fy} to ${rows.at(-1).fy}`,
            metric: 'years that moved the same way',
            method:
              'Sign of the change in commitments beside revenue growth in the company year ending within 14 months after',
            limit: 'Total revenue, not revenue from the government. Awards can pay for many years.',
          },
        ),
      );
    }
    const a = list(p.contractsProfile?.awards)[0];
    if (a?.ceiling > 0 && a.obligated > 0)
      out.push(
        observe('context', {
          id: 'ceiling',
          label: 'Largest award: committed and ceiling',
          text: `${a.agency}: ${money(a.obligated)} committed so far, of a possible ${money(a.ceiling)}. The ceiling is a maximum and may never be spent.`,
          panel: 'contractsProfile',
          entity: a.recipient,
          observed: a.date,
          metric: 'obligation',
          unit: 'USD',
          value: a.obligated,
          origin: a.piid,
          limit: 'The day it became public is not stored.',
        }),
      );
    const e = p.entity?.awards;
    if (e?.total)
      out.push(
        observe('context', {
          id: 'entity_match',
          label: 'Who the awards were made to',
          text: `Of the ${e.total} largest awards read, ${e.matched} were made to the company under a name it used on that date. The other ${e.total - e.matched} are tied to it as subsidiaries, and since when it has owned them is not stored.`,
          panel: 'entity',
          entity: ticker,
          method: 'Recipient name against the SEC register of names, by date',
          limit: p.entity.deals?.length
            ? `The company closed ${p.entity.deals.length} ${p.entity.deals.length === 1 ? 'purchase or sale' : 'purchases or sales'} of a business in this time (latest ${p.entity.deals[0].date}). Work won before it owned one may be counted.`
            : 'Work won before a subsidiary was bought may be counted.',
        }),
      );
    const bought = Number(list(p.capex?.years)[0]?.acquisitions);
    const r0 = Number(list(p.capex?.years)[0]?.revenue);
    if (bought > 0 && r0 > 0 && bought / r0 > 0.05)
      out.push(
        observe('alternative', {
          id: 'acquisitions',
          label: 'Growth that was bought',
          text: `The company paid ${money(bought)} for acquisitions in its last fiscal year, ${pct(bought / r0)} of revenue.`,
          panel: 'capex',
          entity: ticker,
          observed: list(p.capex.years)[0].periodEnd,
          metric: 'acquisitions',
          unit: 'USD',
          value: bought,
        }),
      );
    out.push(results(p, ticker), outlook(p, ticker));
    return out;
  },

  cross_regulation(p, { ticker, question, now = new Date() }) {
    const out = [];
    const own = list(p.disclosures).find((d) => d.kind === 'export_risk');
    const region = run('export_rules_vs_region', p, ticker);
    if (region)
      out.push(
        measured('exposure', 'export_rules_vs_region', region, 'revenueGeo', {
          entity: ticker,
          publicAt: own?.filedAt,
        }),
      );
    else if (own)
      out.push(
        observe('exposure', {
          id: 'own_risk',
          label: 'The company names the risk itself',
          text: `Its Form ${own.form} filed ${String(own.filedAt).slice(0, 10)} describes export rules as a risk.`,
          panel: 'disclosures',
          entity: ticker,
          publicAt: own.filedAt,
          origin: own.accession || own.url,
          url: own.url,
        }),
      );
    const l = p.lobbyingProfile;
    const issues = list(l?.issues)
      .map((i) => i.issue || i.name || i.display || i)
      .filter((x) => typeof x === 'string');
    const by = list(l?.byYear)
      .map((y) => [Number(y.year), Number(y.amount)])
      .filter(([, v]) => ok(v))
      .sort((a, b) => a[0] - b[0]);
    if (by.length > 1) {
      /* The year in progress is not a year. */
      const full = by.filter(([y]) => y < now.getUTCFullYear());
      const [a, b] = full.slice(-2);
      if (a && b && a[1] > 0)
        out.push(
          observe('context', {
            id: 'lobbying',
            label: 'Reported lobbying',
            text: `The company reported ${money(b[1])} of federal lobbying in ${b[0]}, ${signed(b[1] / a[1] - 1)} on ${a[0]}${issues.length ? `. Issues named most: ${issues.slice(0, 4).join(', ')}` : ''}.`,
            panel: 'lobbyingProfile',
            entity: ticker,
            period: String(b[0]),
            metric: 'lobbying',
            unit: 'USD',
            value: b[1],
            limit: 'One report can cover several issues, and its amount is not split between them.',
          }),
        );
    }
    const rules = list(p.federalRules?.rules)
      .map((r) => ({ r, why: ruleBears(r, { issues, question }) }))
      .filter((x) => x.why);
    for (const { r, why } of rules.slice(0, 4))
      out.push(
        observe('context', {
          id: `rule_${r.number}`,
          label: `${r.status}${r.agency ? `, ${r.agency}` : ''}`,
          text: `“${r.title}”, published ${r.published}${r.effective ? `, effective ${r.effective}` : r.final ? '' : '. A proposal binds nobody yet'}. Shown because ${why}. Whether it applies to ${ticker} is not established.`,
          panel: 'federalRules',
          entity: r.agency,
          observed: r.effective,
          publicAt: r.published,
          metric: r.type,
          origin: r.number,
          url: r.url,
        }),
      );
    for (const r of list(p.exportControls?.rules).slice(0, 2))
      out.push(
        observe('context', {
          id: `bis_${r.number}`,
          label: 'Export control rule',
          text: `“${r.title}”, published ${r.date}${r.effective ? `, effective ${r.effective}` : ''}. Whether it applies to ${ticker} is not established.`,
          panel: 'exportControls',
          entity: 'Bureau of Industry and Security',
          observed: r.effective,
          publicAt: r.date,
          origin: r.number,
          url: r.url,
        }),
      );
    if (!out.some((o) => ['federalRules', 'exportControls'].includes(o.panel)))
      out.push(
        missing(
          'rules',
          'Rules in related areas',
          'No recent rule in an area tied to this company or question was found in the agencies tracked.',
          'federalRules',
        ),
      );
    const assoc = list(p.associations)[0];
    if (assoc)
      out.push(
        observe('alternative', {
          id: 'association',
          label: 'Lobbying by an association',
          text: `The ${assoc.association} also lobbies, for all its members and not for this company alone.`,
          panel: 'associations',
          entity: assoc.association,
          period: `${assoc.from} to ${assoc.to}`,
        }),
      );
    out.push(results(p, ticker));
    return out;
  },

  cross_congress(p, { ticker }) {
    const s = p.congressEvents;
    if (!s?.trades)
      return [
        missing(
          'trades',
          'Disclosed trades',
          'No trade in this share by a member of Congress was found in the last two years.',
          'congressEvents',
        ),
      ];
    const out = [
      observe('context', {
        id: 'trades',
        label: 'Disclosed trades',
        text: `${s.trades} trades disclosed from ${s.from} to ${s.to}: ${s.purchases.disclosures} purchases and ${s.sales.disclosures} sales. Half were disclosed within ${Math.round(s.medianLag ?? 0)} days of the trade${s.late ? `, and ${s.late} after more than 45` : ''}.`,
        panel: 'congressEvents',
        entity: ticker,
        publicAt: s.to,
        metric: 'trades',
        unit: 'count',
        value: s.trades,
        limit: 'Amounts are ranges, and an amendment is not marked as one.',
      }),
    ];
    out.push(...afterTrades(s, 'congressEvents', ticker));
    if (!s.hasPrices)
      out.push(
        missing(
          'prices',
          'Prices around the disclosures',
          'Daily prices were not read.',
          'congressEvents',
        ),
      );
    for (const n of s.near.slice(0, 2))
      out.push(
        observe('context', {
          id: `near_${n.trade}_${n.filed}`,
          label: 'A company event close to a trade',
          text: `${n.event} was filed on ${n.filed}. A ${n.type === 'purchase' ? 'purchase' : 'sale'} dated ${n.trade} was disclosed on ${n.disclosed}. Two dates near each other show nothing about why.`,
          panel: 'corporateEvents',
          entity: ticker,
          observed: n.trade,
          publicAt: n.disclosed,
        }),
      );
    out.push(outlook(p, ticker), results(p, ticker));
    return out;
  },

  cross_positioning(p, { ticker }) {
    const out = [];
    const g = growthOf(p);
    const m = run('ownership_matched', p, ticker);
    if (m) {
      const way = { adding: 1, reducing: -1 }[m.reading] || 0;
      const relation =
        m.material === false || !way || !g
          ? 'context'
          : way === Math.sign(g.value)
            ? 'indirect'
            : 'against';
      out.push(
        measured(relation, 'ownership_matched', m, 'positioning', {
          entity: ticker,
          observed: p.positioning?.cohort?.period,
        }),
      );
      if (m.reading === 'coverage_led')
        out.push(
          observe('alternative', {
            id: 'coverage',
            label: 'Different managers in the data',
            text: 'The total changed because other managers are in it, not because the same ones bought or sold.',
            panel: 'positioning',
          }),
        );
    } else
      out.push(
        missing(
          'ownership_matched',
          'The same managers in two quarters',
          'Two complete quarters from the same managers were not available, so a change cannot be read.',
          'positioning',
        ),
      );
    const v = run('ownership_vs_price', p, ticker);
    if (v)
      out.push(
        measured(
          v.reading === 'price_led' ? 'alternative' : 'context',
          'ownership_vs_price',
          v,
          'positioning',
          { entity: ticker },
        ),
      );
    const c = run('holder_concentration', p, ticker);
    if (c)
      out.push(measured('context', 'holder_concentration', c, 'positioning', { entity: ticker }));
    out.push(results(p, ticker), outlook(p, ticker));
    return out;
  },

  cross_geography(p, { ticker }) {
    const out = [];
    const t = segmentTable(p.filingFacts?.facts, 'geography');
    if (t && ok(t.total.revenue))
      for (const x of t.rows.slice(0, 3))
        out.push(
          observe('exposure', {
            id: `region_${x.member}`,
            label: `Revenue in ${x.label}`,
            text: `${money(x.revenue)}, ${pct(x.share)} of revenue in the ${t.span} to ${t.end}, as the company names the region.`,
            panel: 'filingFacts',
            entity: x.label,
            observed: t.end,
            metric: 'revenue',
            unit: 'USD',
            value: x.revenue,
            limit: 'Where customers are billed. It says nothing about factories or suppliers.',
          }),
        );
    const r = run('export_rules_vs_region', p, ticker);
    if (r)
      out.push(measured('exposure', 'export_rules_vs_region', r, 'revenueGeo', { entity: ticker }));
    if (!out.length)
      out.push(
        missing(
          'regions',
          'Revenue by region',
          'No revenue by region was read, so direct business exposure is not known.',
          'filingFacts',
        ),
      );
    for (const x of list(p.exportControls?.rules).slice(0, 2))
      out.push(
        observe('context', {
          id: `bis_${x.number}`,
          label: 'Export control rule',
          text: `“${x.title}”, published ${x.date}${x.effective ? `, effective ${x.effective}` : ''}. Whether it covers what this company sells is not established.`,
          panel: 'exportControls',
          entity: 'Bureau of Industry and Security',
          observed: x.effective,
          publicAt: x.date,
          origin: x.number,
          url: x.url,
        }),
      );
    if (p.sanctions)
      out.push(
        observe('context', {
          id: 'sanctions',
          label: 'Sanctions records',
          text: 'Sanctions name people, companies and some whole countries. None of the records read names this company, and doing business in a country is not the same as being sanctioned.',
          panel: 'sanctions',
          limit: 'A name search, not legal advice.',
        }),
      );
    for (const i of list(p.macro?.items).slice(0, 2))
      out.push(
        observe('context', {
          id: `macro_${i.title}`,
          label: 'Wider economy',
          text: `${i.title}. Broad background, not this company’s exposure.`,
          panel: 'macro',
        }),
      );
    out.push(results(p, ticker));
    return out;
  },

  cross_consumer(p, { ticker }) {
    const a = p.attention;
    const out = [];
    if (!a?.labels?.length)
      out.push(
        missing(
          'attention',
          'Public attention',
          'No reviewed article is tied to this company, so attention cannot be measured for it.',
          'attention',
        ),
      );
    else {
      if (a.recent)
        out.push(
          observe('context', {
            id: 'attention_recent',
            label: 'Page views, last 28 days',
            text: `Views of ${a.labels.join(', ')} changed ${signed(a.recent.change)} against the 28 days before.`,
            panel: 'attention',
            entity: a.labels[0],
            observed: a.to,
            metric: 'page views',
            unit: 'share',
            value: a.recent.change,
            limit: 'Attention, not purchases. News can move it.',
          }),
        );
      out.push(
        a.correlation == null
          ? observe('insufficient', {
              id: 'attention_sales',
              label: 'Views and sales, year on year',
              text: `${a.compared} quarters have both figures with a year before. At least ${a.least} are needed.`,
              panel: 'attention',
              entity: ticker,
              period: a.from ? `${a.from} to ${a.to}` : null,
            })
          : observe(
              a.interval && a.interval[0] > 0
                ? 'association'
                : a.interval && a.interval[1] < 0
                  ? 'against'
                  : 'insufficient',
              {
                id: 'attention_sales',
                label: 'Views and sales, year on year',
                text: `Over ${a.compared} quarters the correlation is ${a.correlation.toFixed(2)}, with a 95% range of ${a.interval.map((v) => v.toFixed(2)).join(' to ')}.`,
                panel: 'attention',
                entity: ticker,
                period: `${a.from} to ${a.to}`,
                metric: 'correlation',
                unit: 'ratio',
                value: a.correlation,
                method: 'Growth on the same quarter a year before, both sides',
                limit: 'Few and overlapping quarters. The range is likely too narrow.',
              },
            ),
      );
    }
    const k = p.retail;
    const kLast = k?.rows.at(-1);
    if (kLast)
      out.push(
        observe('context', {
          id: 'retail_latest',
          label: `Sales of all US ${k.label}`,
          text: `In the quarter to ${kLast.end}, sales of all US ${k.label} changed ${signed(kLast.category)} on a year before and the company’s revenue ${signed(kLast.company)}. It grew faster than they did in ${k.ahead} of ${k.rows.length} quarters.`,
          panel: 'retail',
          entity: ticker,
          observed: kLast.end,
          period: `quarter to ${kLast.end}`,
          metric: 'store sales growth',
          unit: 'share',
          value: kLast.category,
          method: 'Three months of store sales against the same months a year before',
          limit:
            'Company revenue includes other countries and other lines of business. Neither side is adjusted for prices.',
        }),
        k.correlation == null
          ? observe('insufficient', {
              id: 'retail_sales',
              label: 'Store sales and company sales, year on year',
              text: `${k.rows.length} quarters have both figures. At least ${k.least} are needed.`,
              panel: 'retail',
              entity: ticker,
            })
          : observe(
              k.interval?.[0] > 0
                ? 'association'
                : k.interval?.[1] < 0
                  ? 'against'
                  : 'insufficient',
              {
                id: 'retail_sales',
                label: 'Store sales and company sales, year on year',
                text: `Over ${k.rows.length} quarters the correlation is ${k.correlation.toFixed(2)}${k.interval ? `, with a 95% range of ${k.interval.map((v) => v.toFixed(2)).join(' to ')}` : ''}.`,
                panel: 'retail',
                entity: ticker,
                period: `${k.rows[0].end} to ${kLast.end}`,
                metric: 'correlation',
                unit: 'ratio',
                value: k.correlation,
                method: 'Growth on the same quarter a year before, both sides',
                limit: 'A company this size can itself be part of the store sales.',
              },
            ),
      );
    for (const i of list(p.macro?.items).slice(0, 3))
      out.push(
        observe('context', {
          id: `macro_${i.title}`,
          label: 'Consumers as a whole',
          text: `${i.title}. It does not say how this company’s own customers are doing.`,
          panel: 'macro',
        }),
      );
    const m = run('revenue_vs_margin', p, ticker);
    if (m) out.push(measured('context', 'revenue_vs_margin', m, 'financials', { entity: ticker }));
    out.push(results(p, ticker), outlook(p, ticker));
    return out;
  },

  cross_events(p, { ticker }) {
    const out = [];
    for (const e of list(p.corporateEvents?.events).slice(0, 4)) {
      const ahead = list(e.facts).find((f) => f.forward);
      out.push(
        observe(ahead ? 'context' : 'direct', {
          id: `event_${e.accession}`,
          label: ahead ? 'Announced, not yet happened' : 'Confirmed in a filing',
          text: `${e.label}, filed ${e.filedAt}.${ahead ? ` ${ahead.text}` : ''}`,
          panel: 'corporateEvents',
          entity: ticker,
          observed: e.eventDate,
          publicAt: e.filedAt,
          origin: e.accession,
          url: e.url,
        }),
      );
    }
    const mk = list(p.predictionMarkets?.markets).slice(0, 3);
    for (const m of mk)
      out.push(
        observe('context', {
          id: `market_${m.title}`,
          label: 'Market-implied, unresolved',
          text: `“${oneLine(m.title)}”${m.date ? `, read ${m.date}` : ''}. A price people trade at, on the terms of that market. It is not an established probability and confirms nothing.`,
          panel: 'predictionMarkets',
          entity: ticker,
          observed: m.date,
          origin: m.url,
          url: m.url,
          limit: 'How much is traded is not always known.',
        }),
      );
    if (!mk.length)
      out.push(
        missing(
          'markets',
          'Prediction markets',
          'No open market about this company was found.',
          'predictionMarkets',
        ),
      );
    if (!list(p.corporateEvents?.events).length)
      out.push(
        missing(
          'events',
          'Company filings',
          'No recent event filing was read, so nothing here is confirmed.',
          'corporateEvents',
        ),
      );
    out.push(results(p, ticker));
    return out;
  },

  cross_insider(p, { ticker }) {
    const s = p.insider;
    if (!s || !(s.bought.trades || s.sold.trades))
      return [
        missing(
          'insider',
          'Trades by insiders',
          s
            ? `No open-market purchase or sale by an insider was found in the forms read since ${s.since}. Awards and tax payments are left out.`
            : 'The insider forms were not read.',
          'insider',
        ),
        results(p, ticker),
      ];
    const [b, d] = [s.bought, s.sold];
    const out = [
      observe(b.together >= 3 ? 'indirect' : 'context', {
        id: 'insider_purchases',
        label: 'Purchases by insiders',
        text: b.trades
          ? `${b.people} ${b.people === 1 ? 'insider' : 'insiders'} bought ${money(b.value)} on the market in the forms read since ${s.since}${b.together >= 3 ? `, ${b.together} of them within 30 days of each other` : ''}.`
          : `No insider bought on the market in the forms read since ${s.since}.`,
        panel: 'insider',
        entity: ticker,
        publicAt: s.study.to,
        metric: 'purchases',
        unit: 'USD',
        value: b.value,
        method: 'Shares times price of each reported trade, added up',
        limit: 'A purchase shows a view, not a fact about the business.',
      }),
    ];
    if (d.trades)
      out.push(
        observe('context', {
          id: 'insider_sales',
          label: 'Sales by insiders',
          text: `${d.people} ${d.people === 1 ? 'insider' : 'insiders'} sold ${money(d.value)}. Many sales follow a plan set months before, so a sale alone says little.`,
          panel: 'insider',
          entity: ticker,
          publicAt: s.study.to,
          metric: 'sales',
          unit: 'USD',
          value: d.value,
          method: 'Shares times price of each reported trade, added up',
          limit: 'Whether a sale was on a trading plan is not stored.',
        }),
      );
    out.push(...afterTrades(s.study, 'insider', ticker));
    for (const n of s.study.near.slice(0, 2))
      out.push(
        observe('context', {
          id: `insider_near_${n.trade}_${n.filed}_${n.type}`,
          label: 'A company event close to a trade',
          text: `${n.event} was filed on ${n.filed}. An insider’s ${n.type} is dated ${n.trade}. Two dates near each other show nothing about why.`,
          panel: 'corporateEvents',
          entity: ticker,
          observed: n.trade,
          publicAt: n.disclosed,
        }),
      );
    const both = p.bothBought;
    if (both?.insiders && both.members)
      out.push(
        observe('context', {
          id: 'insiders_and_congress',
          label: 'Insiders and members of Congress',
          text: both.days
            ? `On ${both.days} ${both.days === 1 ? 'day' : 'days'} an insider bought within 30 days of a purchase by a member of Congress. The two are reported under different laws, and neither explains the other.`
            : 'No purchase by an insider was within 30 days of one by a member of Congress.',
          panel: 'bothBought',
          entity: ticker,
          metric: 'days',
          unit: 'count',
          value: both.days,
          method: 'Trade dates compared',
        }),
      );
    out.push(outlook(p, ticker), results(p, ticker));
    return out;
  },

  cross_pay(p, { ticker }) {
    const s = p.pay;
    if (!s)
      return [
        missing(
          'pay',
          'Executive pay',
          'No pay table of this company is on file, so its pay cannot be set beside results.',
          'pay',
        ),
        results(p, ticker),
      ];
    const y = s.latest;
    const url = y.href || null;
    const span = `fiscal ${s.years[0].fiscalYear} to ${y.fiscalYear}`;
    const out = [
      observe('context', {
        id: 'pay_latest',
        label: 'Total pay of the chief executive',
        text: `${y.name ? `${y.name}: ` : ''}${money(y.total)} in fiscal ${y.fiscalYear}${ok(y.paid) ? `, and ${money(y.paid)} once share awards are valued again` : ''}.${y.shared ? ' More than one person held the post that year; the larger amount is shown.' : ''}`,
        panel: 'pay',
        entity: ticker,
        publicAt: y.filedAt,
        period: `fiscal ${y.fiscalYear}`,
        metric: 'total pay',
        unit: 'USD',
        value: y.total,
        url,
        limit: 'An accounting value, most of it in shares, and not money received.',
      }),
    ];
    if (y.tsr > 0 && y.peerTsr > 0)
      out.push(
        observe('context', {
          id: 'return_beside_peers',
          label: 'Return to shareholders and to the peer group',
          text: `$100 put in at the start of the company’s table was worth $${Math.round(y.tsr)}, against $${Math.round(y.peerTsr)} in the peer group the company chose.`,
          panel: 'pay',
          entity: ticker,
          publicAt: y.filedAt,
          period: `to fiscal ${y.fiscalYear}`,
          metric: 'return against peers',
          unit: 'share',
          value: y.tsr / y.peerTsr - 1,
          method: 'One value over the other, less one',
          url,
        }),
      );
    for (const [id, label, r, what] of [
      ['pay_profit', 'Pay and profit', s.profit, 'net income'],
      ['pay_return', 'Pay and shareholder return', s.returns, 'the value of the shares'],
    ]) {
      if (!r.n) continue;
      const part = r.same / r.n;
      out.push(
        observe(
          r.n < 4
            ? 'insufficient'
            : part >= 0.75
              ? 'association'
              : part <= 0.25
                ? 'against'
                : 'insufficient',
          {
            id,
            label,
            text: `Pay moved the same way as ${what} in ${r.same} of ${r.n} years.${r.n < 4 ? ' That is too few years to read anything from.' : ''}`,
            panel: 'pay',
            entity: ticker,
            period: span,
            metric: 'years that moved the same way',
            method: 'Direction of each change from one year to the next',
            limit: 'A few years, and awards are often made in advance.',
          },
        ),
      );
    }
    const swap = s.steps.filter((x) => x.newChief).at(-1);
    if (swap)
      out.push(
        observe('alternative', {
          id: 'new_chief',
          label: 'A change of chief executive',
          text: `The post changed hands in fiscal ${swap.year}. A first year often holds a one-time award.`,
          panel: 'pay',
          entity: ticker,
          period: `fiscal ${swap.year}`,
        }),
      );
    out.push(results(p, ticker));
    return out;
  },

  cross_activist(p, { ticker }) {
    const s = p.stakes;
    if (!s?.holders.length)
      return [
        missing(
          'stakes',
          'Large holders',
          'No filing by a holder of more than 5% of this company is on file.',
          'stakes',
        ),
        results(p, ticker),
      ];
    const out = s.holders.slice(0, 4).map((h) =>
      observe(/13D/.test(h.form) ? 'exposure' : 'context', {
        id: `stake_${h.accession}`,
        label: /13D/.test(h.form)
          ? 'A holder who may seek change'
          : 'A holder who files as passive',
        text: `${h.holder || 'A holder whose name was not confirmed'}: ${h.percent.toFixed(1)}% of the shares, Schedule ${h.form}${h.filedAt ? ` filed ${String(h.filedAt).slice(0, 10)}` : ''}.${h.purposes?.length ? ` Stated purpose: ${h.purposes.join(', ')}.` : ''}`,
        panel: 'stakes',
        entity: h.holder,
        observed: h.eventDate,
        publicAt: h.filedAt,
        metric: 'share of the class',
        unit: 'share',
        value: h.percent / 100,
        origin: h.accession,
        url: h.url,
      }),
    );
    if (s.first) {
      out.push(
        ...s.followed.slice(0, 3).map((e) =>
          observe('precedes', {
            id: `after_stake_${e.accession}`,
            label: 'Filed by the company afterwards',
            text: `${e.label}, filed ${e.filedAt}, after the Schedule 13D of ${String(s.first.filedAt).slice(0, 10)}. That it came after does not show that the holder brought it about.`,
            panel: 'corporateEvents',
            entity: ticker,
            observed: e.eventDate,
            publicAt: e.filedAt,
            origin: e.accession,
            url: e.url,
          }),
        ),
      );
      if (s.since)
        out.push(
          observe('context', {
            id: 'since_stake',
            label: 'Shares since the first Schedule 13D on file',
            text: `From ${s.since.from} to ${s.since.to} the shares changed ${signed(s.since.shares)} and the market ${signed(s.since.market)}. One case, with everything else that happened in it.`,
            panel: 'stakes',
            entity: ticker,
            period: `${s.since.from} to ${s.since.to}`,
            metric: 'return against the market',
            unit: 'share',
            value: s.since.shares - s.since.market,
            method: 'Change in the shares less the change in a broad market fund',
          }),
        );
    }
    out.push(results(p, ticker));
    return out;
  },

  cross_funds(p, { ticker }) {
    const rows = list(p.funds);
    if (!rows.length)
      return [missing('funds', 'Funds', 'None of the funds tracked holds this company.', 'funds')];
    const out = rows.slice(0, 5).map((f) =>
      observe(f.pct >= 1 ? 'exposure' : 'context', {
        id: `fund_${f.ticker}`,
        label: `Weight in ${f.ticker}`,
        text: `${f.pct.toFixed(1)}% of ${f.fund || f.ticker}, ${money(f.value)}, on ${f.reportDate}.`,
        panel: 'funds',
        entity: f.ticker,
        observed: f.reportDate,
        metric: 'weight',
        unit: 'share',
        value: f.pct / 100,
        limit: 'From the fund’s last public report.',
      }),
    );
    out.push(
      observe('context', {
        id: 'funds_total',
        label: 'Held by the funds tracked',
        text: `${rows.length} tracked ${rows.length === 1 ? 'fund holds' : 'funds hold'} ${money(rows.reduce((t, f) => t + f.value, 0))} of the shares together, each on the date of its own report.`,
        panel: 'funds',
        entity: ticker,
        metric: 'value held',
        unit: 'USD',
        value: rows.reduce((t, f) => t + f.value, 0),
        method: 'Reported values added up',
      }),
    );
    return out;
  },
};
