/**
 * How two reported figures bear on each other (Phase V, Dec 28 2026).
 *
 * Each relationship is a fixed calculation on figures a run has already read: revenue growth
 * beside margin change, capital spending beside the cash that pays for it, obligations beside
 * revenue. It states what was compared, over which periods, the result and what the result does
 * not show. A relationship is calculated only when both sides exist and their periods can be
 * compared; otherwise it says which it was, and gaps.js decides whether that matters.
 *
 *   measured       both sides, compatible periods
 *   incompatible   both sides, periods or definitions that cannot be set side by side
 *   missing        a side was not read
 *
 * Two things changing together is never written as one causing the other. Portfolio
 * relationships (weight against risk, holdings against effective diversification, return against
 * benchmark) are calculated by portfolio/analytics.js from private holdings and stay there.
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
import { formatFigure } from '../presentation/contracts.js';

export const RELATIONSHIPS_VERSION = 'relationships-v1';

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const list = (x) => (Array.isArray(x) ? x : []);
const usd = (v) => formatFigure(v, 'USD');
const pct = (v) => `${(v * 100).toFixed(1)}%`;
const signed = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const points = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)} points`;
const days = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
/* Fiscal years a company reports are 52 or 53 weeks apart. */
const yearApart = (a, b) => {
  const d = days(a, b);
  return d > 350 && d < 380;
};
const side = (label, value, text, period) => ({ label, value, text, period });
const measured = (left, right, reading, says, limitation) => ({
  status: 'measured',
  left,
  right,
  reading,
  says,
  limitation,
});
const no = (status, why, needs = []) => ({ status, why, needs });
const growth = (now, before) => (before > 0 && now != null ? now / before - 1 : null);

/** Two consecutive fiscal years with the fields asked for. */
function years(rows, ...keys) {
  const [a, b] = list(rows);
  if (!a || !b) return null;
  if (keys.some((k) => num(a[k]) == null || num(b[k]) == null)) return null;
  return yearApart(a.periodEnd, b.periodEnd) ? [a, b] : 'gap';
}
const fy = (y) => `fiscal year ended ${y.periodEnd}`;

const R = (id, x) => ({ id, asks: [], ...x });
export const RELATIONSHIPS = [
  /* ── revenue and profitability ─────────────────────────────────────── */
  R('revenue_vs_operating_income', {
    title: 'Revenue growth beside operating income growth',
    capabilities: ['revenue_growth', 'profitability'],
    objectives: ['fundamentals', 'company_risk', 'valuation'],
    from: ['financials'],
    source: 'company_financials',
    calculate(p) {
      const y = years(p.financials?.years, 'revenue', 'operating_income');
      if (!y)
        return no('missing', 'two fiscal years of revenue and operating income', [
          'company_financials',
        ]);
      if (y === 'gap')
        return no('incompatible', 'the two latest fiscal years are not a year apart');
      const g = growth(y[0].revenue, y[1].revenue);
      if (y[1].operating_income <= 0 || y[0].operating_income <= 0)
        return no(
          'incompatible',
          'operating income was a loss in one of the years, so a growth rate means nothing',
        );
      const o = growth(y[0].operating_income, y[1].operating_income);
      return measured(
        side('Revenue', g, signed(g), fy(y[0])),
        side('Operating income', o, signed(o), fy(y[0])),
        o < g - 0.005 ? 'behind' : o > g + 0.005 ? 'ahead' : 'level',
        o < g - 0.005
          ? 'Profit from operations grew more slowly than sales, so each dollar of sales earned less.'
          : o > g + 0.005
            ? 'Profit from operations grew faster than sales, so each dollar of sales earned more.'
            : 'Profit from operations grew in line with sales.',
        'One year. It does not say why costs changed.',
      );
    },
  }),
  R('revenue_vs_margin', {
    title: 'Revenue growth beside the change in operating margin',
    capabilities: ['revenue_growth', 'profitability'],
    objectives: ['fundamentals', 'company_risk', 'price_move'],
    from: ['capex', 'financials'],
    source: 'company_financials',
    calculate(p) {
      /* The latest quarter against the same quarter a year before: seasons cancel out. */
      const q = list(p.financials?.quarters);
      const a = q[0];
      const b = a && q.find((x) => yearApart(a.periodEnd, x.periodEnd));
      if (a && b && num(a.operatingMargin) != null && num(b.operatingMargin) != null) {
        const g = growth(a.revenue, b.revenue);
        const m = a.operatingMargin - b.operatingMargin;
        if (g != null) return margins(g, m, `quarter ended ${a.periodEnd}, against ${b.periodEnd}`);
      }
      const y = years(p.financials?.years, 'revenue', 'operatingMargin');
      if (!y)
        return no('missing', 'operating margin in two comparable periods', ['company_financials']);
      if (y === 'gap')
        return no('incompatible', 'the two latest fiscal years are not a year apart');
      return margins(
        growth(y[0].revenue, y[1].revenue),
        y[0].operatingMargin - y[1].operatingMargin,
        fy(y[0]),
      );
    },
  }),
  R('segment_vs_total', {
    title: 'Fastest segment beside the whole company',
    capabilities: ['revenue_growth', 'competitive_position'],
    objectives: ['fundamentals'],
    from: ['segments'],
    source: 'product_segments',
    calculate(p) {
      const s = p.segments;
      const rows = list(s?.segments).filter((x) => num(x.growth) != null && num(x.value) > 0);
      const total = num(s?.totalChange);
      if (rows.length < 2 || total == null)
        return no('missing', 'segment revenue a year apart', ['product_segments']);
      const now = rows.reduce((n, x) => n + x.value, 0);
      const before = now - total;
      const all = growth(now, before);
      const top = [...rows].sort((a, b) => b.growth - a.growth)[0];
      if (all == null) return no('incompatible', 'segment totals are not comparable');
      return measured(
        side(top.segment, top.growth, signed(top.growth), `${s.unit} ended ${s.date}`),
        side('All reported segments', all, signed(all), `${s.unit} ended ${s.date}`),
        top.share < 0.25 ? 'small_driver' : 'large_driver',
        top.share < 0.25
          ? `The fastest segment is ${pct(top.share)} of segment revenue, so its growth moves the total less than its rate suggests.`
          : `The fastest segment is ${pct(top.share)} of segment revenue, so it carries much of the total.`,
        'Segment revenue only. Segment profit is not read here.',
      );
    },
  }),
  /* ── capital investment and cash flow ──────────────────────────────── */
  R('capex_vs_operating_cash', {
    title: 'Capital spending beside operating cash flow',
    capabilities: ['capital_investment'],
    objectives: ['fundamentals', 'company_risk', 'valuation'],
    from: ['capex'],
    source: 'capex_monetization',
    calculate(p) {
      const y = years(p.capex?.years, 'capex', 'operating_cash_flow');
      if (!y)
        return no('missing', 'capital spending and operating cash flow for two years', [
          'capex_monetization',
        ]);
      if (y === 'gap')
        return no('incompatible', 'the two latest fiscal years are not a year apart');
      if (y[0].operating_cash_flow <= 0 || y[1].operating_cash_flow <= 0)
        return no(
          'incompatible',
          'operating cash flow was negative, so a share of it means nothing',
        );
      const now = y[0].capex / y[0].operating_cash_flow;
      const was = y[1].capex / y[1].operating_cash_flow;
      return measured(
        side('Share of operating cash spent on capital', now, pct(now), fy(y[0])),
        side('A year before', was, pct(was), fy(y[1])),
        now > 1
          ? 'exceeds_cash'
          : now > was + 0.02
            ? 'rising'
            : now < was - 0.02
              ? 'falling'
              : 'level',
        now > 1
          ? 'Capital spending was more than the cash the business produced, so the rest came from savings or borrowing.'
          : now > was + 0.02
            ? 'A larger part of the cash the business produces now goes into capital spending.'
            : now < was - 0.02
              ? 'A smaller part of the cash the business produces now goes into capital spending.'
              : 'Capital spending took about the same part of operating cash as a year before.',
        'Assets acquired under leases are not in capital spending.',
      );
    },
  }),
  R('capex_vs_free_cash', {
    title: 'Capital spending growth beside free cash flow',
    capabilities: ['capital_investment'],
    objectives: ['fundamentals', 'company_risk', 'price_move'],
    from: ['capex'],
    source: 'capex_monetization',
    calculate(p) {
      const y = years(p.capex?.years, 'capex', 'fcf');
      if (!y)
        return no('missing', 'capital spending and free cash flow for two years', [
          'capex_monetization',
        ]);
      if (y === 'gap')
        return no('incompatible', 'the two latest fiscal years are not a year apart');
      const c = growth(y[0].capex, y[1].capex);
      if (c == null) return no('incompatible', 'capital spending a year before was zero');
      const change = y[0].fcf - y[1].fcf;
      return measured(
        side('Capital spending', c, signed(c), fy(y[0])),
        side(
          'Change in free cash flow',
          change,
          `${change >= 0 ? '+' : ''}${usd(change)}`,
          fy(y[0]),
        ),
        c > 0 && change < 0 ? 'squeezed' : change < 0 ? 'falling' : 'absorbed',
        c > 0 && change < 0
          ? 'Free cash flow fell while capital spending rose.'
          : change < 0
            ? 'Free cash flow fell although capital spending did not rise.'
            : 'Free cash flow did not fall, so operating cash covered the spending.',
        'Free cash flow is operating cash flow less capital spending. One year can be shaped by timing.',
      );
    },
  }),
  R('capex_vs_later_revenue', {
    title: 'Capital spending beside the revenue that followed',
    capabilities: ['capital_investment', 'revenue_growth'],
    objectives: ['fundamentals', 'valuation'],
    from: ['capex'],
    source: 'capex_monetization',
    calculate(p) {
      const y = list(p.capex?.years).slice(0, 3);
      if (y.length < 3 || y.some((r) => num(r.capex) == null || num(r.revenue) == null))
        return no('missing', 'three years of capital spending and revenue', ['capex_monetization']);
      if (!yearApart(y[0].periodEnd, y[1].periodEnd) || !yearApart(y[1].periodEnd, y[2].periodEnd))
        return no('incompatible', 'the last three fiscal years are not a year apart');
      const c = growth(y[1].capex, y[2].capex);
      const r = growth(y[0].revenue, y[1].revenue);
      if (c == null || r == null) return no('incompatible', 'a base year was zero');
      return measured(
        side('Capital spending', c, signed(c), fy(y[1])),
        side('Revenue in the next year', r, signed(r), fy(y[0])),
        c > 0.1 && r < c / 3 ? 'not_yet' : 'followed',
        c > 0.1 && r < c / 3
          ? 'Revenue in the following year grew far less than the spending had.'
          : 'Revenue grew in the year after the spending.',
        'One year is short for assets that last many years, and revenue has other causes. This is timing, not a return on the spending.',
      );
    },
  }),
  /* ── valuation and expectations ────────────────────────────────────── */
  R('multiple_vs_expected_growth', {
    title: 'Price to earnings beside expected earnings growth',
    capabilities: ['valuation_multiples', 'growth_expectations'],
    objectives: ['valuation', 'company_risk'],
    from: ['expectations'],
    source: 'estimates',
    calculate(p) {
      const e = p.expectations;
      const [a, b] = list(e?.forward);
      const pe = num(e?.pe);
      if (pe == null || num(a?.epsAvg) == null || num(b?.epsAvg) == null)
        return no('missing', 'a price to earnings ratio and two years of expected earnings', [
          'estimates',
        ]);
      if (pe <= 0 || a.epsAvg <= 0 || b.epsAvg <= 0)
        return no('incompatible', 'earnings are negative, so the ratio means nothing');
      if (!yearApart(a.fiscalYearEnd, b.fiscalYearEnd))
        return no('incompatible', 'the expected years are not a year apart');
      const g = growth(b.epsAvg, a.epsAvg);
      return measured(
        side('Price to earnings', pe, `${pe.toFixed(1)}x`, `last twelve months, as of ${e.asOf}`),
        side('Expected earnings growth', g, signed(g), `year ending ${b.fiscalYearEnd}`),
        g <= 0 ? 'no_growth' : pe / (g * 100) > 2 ? 'demanding' : 'covered',
        g <= 0
          ? 'Analysts expect earnings to stand still or fall, while the price still pays for current earnings at this multiple.'
          : `The price is ${(pe / (g * 100)).toFixed(1)} times the expected growth rate, so it leans on that growth ${pe / (g * 100) > 2 ? 'heavily' : 'less heavily'}.`,
        'The multiple is on past earnings and the growth is a forecast by others. It is a comparison and not a fair value.',
      );
    },
  }),
  R('multiple_vs_peer_profitability', {
    title: 'Operating margin beside listed peers',
    capabilities: ['valuation_multiples', 'competitive_position'],
    objectives: ['valuation', 'fundamentals'],
    from: ['peers'],
    source: 'peer_financials',
    calculate(p) {
      const rows = list(p.peers?.rows);
      const own = rows.find((r) => r.ticker === p.peers?.ticker);
      const others = rows.filter((r) => r !== own && num(r.operatingMargin) != null);
      if (num(own?.operatingMargin) == null || others.length < 3)
        return no('missing', 'operating margin for the company and three peers', [
          'peer_financials',
        ]);
      const near = others.filter(
        (r) => own.quarterEnd && r.quarterEnd && days(own.quarterEnd, r.quarterEnd) <= 100,
      );
      if (near.length < 3) return no('incompatible', 'the peers report quarters too far apart');
      const v = near.map((r) => r.operatingMargin).sort((a, b) => a - b);
      const mid =
        v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
      const d = own.operatingMargin - mid;
      return measured(
        side(
          own.ticker,
          own.operatingMargin,
          pct(own.operatingMargin),
          `quarter ended ${own.quarterEnd}`,
        ),
        side(`Median of ${near.length} peers`, mid, pct(mid), 'latest quarters within 100 days'),
        d > 0.02 ? 'above' : d < -0.02 ? 'below' : 'level',
        d > 0.02
          ? 'It keeps more of each dollar of sales than the middle peer, which can support a higher price for its earnings.'
          : d < -0.02
            ? 'It keeps less of each dollar of sales than the middle peer.'
            : 'Its margin is close to the middle peer.',
        'Peers are chosen by the data provider and their quarters differ. Peer prices are not compared here.',
      );
    },
  }),
  R('valuation_vs_history', {
    title: 'Valuation beside its own past range',
    capabilities: ['valuation_history'],
    objectives: ['valuation'],
    from: ['valuation'],
    source: null,
    calculate() {
      /* The deep valuation model reports the range itself. A short run has no past multiples. */
      return no('missing', 'past multiples, which are read in deep research only');
    },
  }),
  /* ── growth and the share price ────────────────────────────────────── */
  R('growth_vs_price', {
    title: 'Revenue growth beside the share price',
    capabilities: ['revenue_growth', 'price_catalysts'],
    objectives: ['price_move', 'fundamentals', 'valuation'],
    from: ['financials', 'capex', 'performance', 'catalysts'],
    source: 'price_performance',
    calculate(p, { ticker }) {
      const q = list(p.financials?.quarters);
      const a = q[0];
      const b = a && q.find((x) => yearApart(a.periodEnd, x.periodEnd));
      const cq = list(p.capex?.quarters)[0];
      const g = b ? growth(a.revenue, b.revenue) : num(cq?.revenueYoy);
      const end = b ? a.periodEnd : cq?.periodEnd;
      const row = list(p.performance?.rows).find((r) => r.ticker === ticker);
      const r = num(p.catalysts?.return) ?? num(row?.y1);
      const span =
        num(p.catalysts?.return) != null
          ? `${p.catalysts.window.from} to ${p.catalysts.window.to}`
          : `one year to ${p.performance?.asOf}`;
      if (g == null || r == null)
        return no('missing', 'revenue growth and a share price change', [
          ...(g == null ? ['company_financials'] : []),
          ...(r == null ? ['price_performance'] : []),
        ]);
      return measured(
        side('Revenue', g, signed(g), `quarter ended ${end}, against a year before`),
        side('Share price', r, signed(r), span),
        g > 0.03 && r < -0.03 ? 'diverging' : g < -0.03 && r > 0.03 ? 'diverging' : 'aligned',
        g > 0.03 && r < -0.03
          ? 'Sales grew while the shares fell, so the reason lies somewhere other than sales growth.'
          : g < -0.03 && r > 0.03
            ? 'Sales fell while the shares rose, so buyers were paying for something else.'
            : 'Sales and the share price did not move in opposite directions.',
        'The two periods differ. Prices look ahead and results look back, so this shows a difference and not its cause.',
      );
    },
  }),
  /* ── government exposure ───────────────────────────────────────────── */
  R('obligations_vs_revenue', {
    title: 'Federal obligations beside company revenue',
    capabilities: ['government_dependency'],
    objectives: ['government_dependency', 'company_risk'],
    from: ['contractsProfile', 'financials', 'capex'],
    source: 'contracts_profile',
    calculate(p) {
      const k = p.contractsProfile;
      const last = list(k?.years).find((y) => y.fy === k?.lastComplete);
      if (!last)
        return no('missing', 'a complete federal fiscal year of obligations', [
          'contracts_profile',
        ]);
      const rows = [...list(p.financials?.years), ...list(p.capex?.years)];
      /* The federal year ends on September 30: the company year must end within six months. */
      const y = rows.find(
        (r) => num(r.revenue) > 0 && days(r.periodEnd, `${last.fy}-09-30`) <= 184,
      );
      if (!y)
        return rows.length
          ? no('incompatible', 'no company fiscal year ends within six months of the federal one')
          : no('missing', 'company revenue', ['company_financials']);
      const share = last.amount / y.revenue;
      return measured(
        side('Federal obligations', last.amount, usd(last.amount), `federal fiscal ${last.fy}`),
        side('Company revenue', y.revenue, usd(y.revenue), fy(y)),
        share > 0.4 ? 'large' : share > 0.1 ? 'moderate' : 'small',
        `Obligations equal ${pct(share)} of revenue, a guide to size and not the share earned from the government.`,
        'Obligations are commitments that can run for years, and subcontracts are not included.',
      );
    },
  }),
  R('agency_concentration', {
    title: 'Largest agency beside all obligations',
    capabilities: ['government_dependency'],
    objectives: ['government_dependency'],
    from: ['contractsProfile'],
    source: 'contracts_profile',
    calculate(p) {
      const k = p.contractsProfile;
      const a = list(k?.agencies)[0];
      const w = k?.agencyWindow;
      if (!a || !w) return no('missing', 'obligations by agency', ['contracts_profile']);
      return measured(
        side(a.agency, a.share, pct(a.share), `federal fiscal ${w.from} to ${w.to}`),
        side('All agencies', w.total, usd(w.total), `federal fiscal ${w.from} to ${w.to}`),
        a.share > 0.6 ? 'concentrated' : 'spread',
        a.share > 0.6
          ? 'One agency makes most of the commitments, so its budget matters more than federal spending in general.'
          : 'The commitments are spread over several agencies.',
        'A share of federal obligations, not of company revenue.',
      );
    },
  }),
  /* ── institutional positioning ─────────────────────────────────────── */
  R('ownership_vs_price', {
    title: 'Reported ownership beside the share price',
    capabilities: ['institutional_ownership', 'price_technicals'],
    objectives: ['ownership', 'price_move'],
    from: ['positioning', 'performance'],
    source: 'holder_positioning',
    calculate(p) {
      const t = list(p.positioning?.trend)
        .filter((q) => num(q.shares) > 0)
        .sort((x, y) => String(x.period).localeCompare(String(y.period)));
      const [a, b] = t.slice(-2);
      if (!a || !b) return no('missing', 'reported shares in two quarters', ['holder_positioning']);
      if (Math.abs(growth(num(b.filers), num(a.filers)) ?? 0) > 0.05)
        return no(
          'incompatible',
          'the number of managers in the dataset changed too much between the quarters',
        );
      if (num(a.value_usd) == null || num(b.value_usd) == null)
        return no('missing', 'the reported value of the holding in both quarters');
      const s = growth(b.shares, a.shares);
      const v = growth(num(b.value_usd), num(a.value_usd));
      return measured(
        side('Reported shares', s, signed(s), `${a.period} to ${b.period}`),
        side('Reported value', v, signed(v), `${a.period} to ${b.period}`),
        Math.sign(s) !== Math.sign(v) && Math.abs(s) > 0.01 ? 'price_led' : 'aligned',
        Math.sign(s) !== Math.sign(v) && Math.abs(s) > 0.01
          ? 'The value moved with the price while the number of shares went the other way, so the value alone would mislead.'
          : 'Shares and value moved the same way.',
        'Long positions at the end of each quarter, filed up to 45 days later. It does not show trading now.',
      );
    },
  }),
  R('holder_concentration', {
    title: 'Ten largest holders beside the managers covered',
    capabilities: ['institutional_ownership'],
    objectives: ['ownership'],
    from: ['positioning'],
    source: 'holder_positioning',
    calculate(p) {
      const d = p.positioning;
      const t = num(d?.top10_share);
      const n = num(d?.holders);
      const f = num(d?.filers_in_period);
      if (t == null || !n || !f) return no('missing', 'reported holders', ['holder_positioning']);
      return measured(
        side('Ten largest holders', t, pct(t), `quarter ended ${d.period}`),
        side(
          'Managers reporting a position',
          n / f,
          `${n.toLocaleString('en-US')} of ${f.toLocaleString('en-US')}`,
          `quarter ended ${d.period}`,
        ),
        t > 0.5 ? 'concentrated' : 'spread',
        t > 0.5
          ? 'More than half of the reported value sits with ten managers.'
          : 'The reported value is spread beyond the ten largest managers.',
        'A share of value reported in this dataset, not of all shares outstanding.',
      );
    },
  }),
  /* ── geography and rules ───────────────────────────────────────────── */
  R('export_rules_vs_region', {
    title: 'Export restrictions beside revenue by region',
    capabilities: ['geographic_revenue', 'regulatory_exposure'],
    objectives: ['geopolitical_exposure', 'company_risk', 'political_regulatory'],
    from: ['revenueGeo', 'disclosures', 'exportControls'],
    source: 'revenue_geo',
    calculate(p, { ticker }) {
      const all = list(p.revenueGeo);
      const g = all.find((r) => r.ticker === ticker) || (all.length === 1 ? all[0] : null);
      const d = list(p.disclosures).find((x) => x.kind === 'export_risk');
      if (!g || !d)
        return no('missing', 'reported regions and a filing passage on export rules', [
          ...(g ? [] : ['revenue_geo']),
          ...(d ? [] : ['disclosures']),
        ]);
      const s = num(g.chinaTaiwanShare);
      if (!s)
        return no('incompatible', 'the company reports no region for China, Taiwan or Hong Kong');
      return measured(
        side(
          'Revenue reported in China, Taiwan and Hong Kong',
          s,
          pct(s),
          `fiscal ${g.fiscalYear}`,
        ),
        side(
          'Company passage on export rules',
          1,
          `Form ${d.form}`,
          d.filedAt ? `filed ${String(d.filedAt).slice(0, 10)}` : null,
        ),
        s > 0.2 ? 'large' : 'moderate',
        'The company names export rules as a risk and reports revenue in the region they cover.',
        'Revenue is by the customer’s billing location in some companies, and only part of it is covered by the rules.',
      );
    },
  }),
];

function margins(g, m, period) {
  return measured(
    side('Revenue', g, signed(g), period),
    side('Operating margin', m, points(m), period),
    g > 0 && m < -0.005
      ? 'compressing'
      : m > 0.005
        ? 'widening'
        : m < -0.005
          ? 'narrowing'
          : 'level',
    g > 0 && m < -0.005
      ? 'Sales grew while the operating margin narrowed.'
      : m > 0.005
        ? 'The operating margin widened.'
        : m < -0.005
          ? 'The operating margin narrowed.'
          : 'The operating margin barely changed.',
    'It does not say which costs changed.',
  );
}
export const RELATIONSHIP = Object.fromEntries(RELATIONSHIPS.map((r) => [r.id, r]));

/**
 * The relationships that bear on what was asked, each calculated or not.
 * @param {object} panels    the run's layout
 * @param {{ objectives: string[], capabilities?: string[], ticker?: string, also?: string[] }} q
 *   also  relationship ids a hypothesis needs
 */
export function relate(
  panels,
  { objectives = [], capabilities = [], ticker = null, also = [] } = {},
) {
  const caps = new Set(capabilities);
  return RELATIONSHIPS.filter(
    (r) =>
      also.includes(r.id) ||
      (r.objectives.some((o) => objectives.includes(o)) &&
        (!caps.size || r.capabilities.some((c) => caps.has(c)))),
  ).map((r) => ({
    id: r.id,
    title: r.title,
    capabilities: r.capabilities,
    source: r.source,
    panels: r.from.filter((k) => panels?.[k] != null),
    ...r.calculate(panels || {}, { ticker }),
  }));
}

/** One measured relationship as evidence for the writer: figures, periods, what it means and does not. */
export const relationshipItem = (r, ticker) => ({
  category: 'calculated',
  reliability: 0.9,
  kind: 'aggregate',
  title: r.title,
  text: `${r.left.label} ${r.left.text}${r.left.period ? ` (${r.left.period})` : ''}; ${r.right.label.charAt(0).toLowerCase()}${r.right.label.slice(1)} ${r.right.text}${r.right.period ? ` (${r.right.period})` : ''}. ${r.says} Limit: ${r.limitation}`,
  entities: ticker ? [ticker] : [],
  data: { metric: 'relationship', id: r.id, reading: r.reading },
});
