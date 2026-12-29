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
    for (const [k, label] of [
      ['purchases', 'purchases'],
      ['sales', 'sales'],
    ]) {
      const h = s[k].horizons.find((x) => x.horizon === 21);
      if (!h?.n) continue;
      const base = `${h.n} separate days on which ${label} were disclosed. Over the next 21 sessions the shares did ${signed(h.average)} against the market on average, and beat it ${h.above} of ${h.n} times.`;
      const clear = h.enough && Math.abs(h.t ?? 0) >= 1.96;
      /* A purchase followed by a fall, or a sale followed by a rise, speaks against it. */
      const way = (k === 'purchases') === h.average > 0;
      out.push(
        observe(
          !h.enough ? 'insufficient' : clear ? (way ? 'association' : 'against') : 'insufficient',
          {
            id: `after_${k}`,
            label: `After disclosed ${label}`,
            text: h.enough
              ? `${base} ${clear ? 'That is larger than its error.' : 'That is within its error, so it shows nothing.'}`
              : `${base} At least ${s.least} are needed for a test.`,
            panel: 'congressEvents',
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
};
