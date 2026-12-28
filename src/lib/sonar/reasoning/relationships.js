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
import { decomposePrice } from '../finance/earnings-base.js';
import { formatFigure } from '../presentation/contracts.js';

export const RELATIONSHIPS_VERSION = 'relationships-v2';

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
/* `material: false` marks a difference too small to rest an explanation on. */
const measured = (left, right, reading, says, limitation, { material = true } = {}) => ({
  status: 'measured',
  material,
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
      const all = list(p.capex?.years).filter((r) => num(r.capex) > 0 && num(r.revenue) > 0);
      let n = 1;
      while (n < all.length && yearApart(all[n - 1].periodEnd, all[n].periodEnd)) n += 1;
      const y = all.slice(0, n);
      if (y.length < 3)
        return no(
          list(p.capex?.years).length < 3 ? 'missing' : 'incompatible',
          'three fiscal years in a row of capital spending and revenue',
          list(p.capex?.years).length < 3 ? ['capex_monetization'] : [],
        );
      /* Spending a year before the growth it is set beside, and two years where the filings allow. */
      const at = (lag) =>
        y.length >= lag + 2
          ? { c: growth(y[lag].capex, y[lag + 1].capex), r: growth(y[0].revenue, y[lag].revenue) }
          : null;
      const one = at(1);
      const two = at(2);
      const lagging = (x) => x && x.c > 0.1 && x.r < x.c / 3;
      const bought = acquired(y[0]);
      return measured(
        side('Capital spending', one.c, signed(one.c), fy(y[1])),
        side('Revenue in the next year', one.r, signed(one.r), fy(y[0])),
        lagging(one) ? 'not_yet' : 'followed',
        `${
          lagging(one)
            ? 'Revenue in the following year grew far less than the spending had.'
            : 'Revenue grew in the year after the spending.'
        }${two ? ` Two years after ${y[2].periodEnd}, when spending changed ${signed(two.c)}, revenue had changed ${signed(two.r)}.` : ''}`,
        `This is order in time and not a return on the spending. ${bought}${changedSegments(p) ? ' The company’s segments changed, so the years are not alike throughout.' : ''}`,
      );
    },
  }),
  R('free_cash_after_stock_pay', {
    title: 'Free cash flow beside pay in shares',
    capabilities: ['capital_investment'],
    objectives: ['fundamentals', 'valuation'],
    from: ['capex'],
    source: 'capex_monetization',
    calculate(p) {
      const y = list(p.capex?.years)[0];
      if (num(y?.fcf) == null || num(y?.sbc) == null)
        return no('missing', 'free cash flow and stock-based pay for the same year');
      if (y.fcf <= 0) return no('incompatible', 'free cash flow was negative');
      const s = y.sbc / y.fcf;
      return measured(
        side('Free cash flow', y.fcf, usd(y.fcf), fy(y)),
        side('Pay in shares', y.sbc, usd(y.sbc), fy(y)),
        s > 0.25 ? 'large' : 'small',
        s > 0.25
          ? `Pay in shares equals ${pct(s)} of free cash flow. It costs no cash and adds shares, so free cash flow alone looks better than owners do.`
          : `Pay in shares equals ${pct(s)} of free cash flow.`,
        'Free cash flow here is operating cash flow less capital expenditure. Acquisitions, software costs capitalized apart and financing are not in it.',
        { material: s > 0.1 },
      );
    },
  }),
  R('uses_of_cash', {
    title: 'What operating cash paid for',
    capabilities: ['capital_investment'],
    objectives: ['fundamentals', 'company_risk'],
    from: ['capex'],
    source: 'capex_monetization',
    calculate(p) {
      const y = list(p.capex?.years)[0];
      const parts = [
        ['capital expenditure', num(y?.capex)],
        ['acquisitions', num(y?.acquisitions)],
        ['software development', num(y?.capitalized_software)],
        ['dividends', num(y?.dividends_paid)],
        ['buying back shares', num(y?.buybacks)],
      ].filter(([, v]) => v > 0);
      if (!(num(y?.operating_cash_flow) > 0) || parts.length < 3)
        return no('missing', 'acquisitions, dividends or buybacks for the year');
      const sum = parts.reduce((t, [, v]) => t + v, 0);
      const s = sum / y.operating_cash_flow;
      return measured(
        side('Operating cash flow', y.operating_cash_flow, usd(y.operating_cash_flow), fy(y)),
        side('Spent on these', sum, usd(sum), fy(y)),
        s > 1 ? 'more_than_earned' : 'covered',
        `${parts.map(([l, v]) => `${l} ${usd(v)}`).join(', ')}. ${
          s > 1
            ? 'Together that is more than operating cash flow, so the rest came from savings or financing.'
            : 'Operating cash flow covered all of it.'
        }`,
        'Only uses the filing tags by these names. Companies do not say which part of capital expenditure maintains the business and which part grows it.',
      );
    },
  }),
  R('debt_vs_operating_cash', {
    title: 'Debt beside operating cash flow',
    capabilities: ['balance_sheet'],
    objectives: ['company_risk', 'fundamentals', 'price_move'],
    from: ['balanceSheet', 'capex'],
    source: 'balance_sheet',
    calculate(p) {
      const b = p.balanceSheet;
      const y = list(p.capex?.years)[0];
      if (num(b?.debt) == null || num(y?.operating_cash_flow) == null)
        return no('missing', 'reported debt and operating cash flow', [
          ...(b ? [] : ['balance_sheet']),
          ...(y ? [] : ['capex_monetization']),
        ]);
      if (b.debtStatus !== 'complete')
        return no('incompatible', 'the filing tags only part of the debt');
      if (y.operating_cash_flow <= 0) return no('incompatible', 'operating cash flow was negative');
      const x = b.debt / y.operating_cash_flow;
      return measured(
        side('Reported debt', b.debt, usd(b.debt), `at ${b.asOf}`),
        side('Operating cash flow', y.operating_cash_flow, usd(y.operating_cash_flow), fy(y)),
        x > 4 ? 'heavy' : x > 2 ? 'moderate' : 'light',
        `Debt equals ${x.toFixed(1)} years of operating cash flow.`,
        'Leases and the dates debt falls due are not read. Some businesses carry more debt by nature.',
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
  R('free_cash_yield', {
    title: 'Free cash flow beside the market value',
    capabilities: ['valuation_multiples', 'capital_investment'],
    objectives: ['valuation'],
    from: ['expectations', 'capex'],
    source: 'estimates',
    calculate(p) {
      const e = p.expectations;
      const cap = num(e?.marketCap);
      const f = trailing(p.capex, 'fcf');
      if (!cap || !f)
        return no('missing', 'market value and a year of free cash flow', [
          ...(e ? [] : ['estimates']),
          ...(p.capex ? [] : ['capex_monetization']),
        ]);
      const s = f.value / cap;
      return measured(
        side('Free cash flow yield', s, pct(s), `${f.label}, over market value on ${e.asOf}`),
        side('Free cash flow', f.value, usd(f.value), f.label),
        s < 0 ? 'negative' : s < 0.025 ? 'low' : s > 0.06 ? 'high' : 'middle',
        s < 0
          ? 'The business used more cash than it produced after capital spending, so there is no yield.'
          : `Each $100 of market value came with $${(s * 100).toFixed(1)} of free cash flow over the year.`,
        'Trailing figures. Heavy investment lowers it for as long as the investment lasts.',
      );
    },
  }),
  R('multiple_at_stated_assumption', {
    title: 'The price at the multiple you gave',
    capabilities: ['valuation_multiples'],
    objectives: ['valuation'],
    from: ['expectations'],
    source: 'estimates',
    calculate(p, { question }) {
      const e = p.expectations;
      const m = statedMultiple(question);
      if (!m) return no('not_asked', 'the question gives no multiple');
      if (!(num(e?.pe) > 0)) return no('missing', 'a price to earnings ratio', ['estimates']);
      const change = m / e.pe - 1;
      return measured(
        side('Multiple in the question', m, `${m}x`, 'your assumption'),
        side(
          'Price to earnings now',
          e.pe,
          `${e.pe.toFixed(1)}x`,
          `last twelve months, as of ${e.asOf}`,
        ),
        change < 0 ? 'lower' : 'higher',
        `At ${m} times the same trailing earnings the price would be ${pct(Math.abs(change))} ${change < 0 ? 'lower' : 'higher'}. That is arithmetic on your assumption and not a forecast.`,
        'Earnings are held still. If they change, so does the result.',
      );
    },
  }),
  R('price_made_of', {
    title: 'What the price change is made of',
    capabilities: ['price_catalysts', 'valuation_multiples'],
    objectives: ['price_move', 'valuation'],
    from: ['financials', 'catalysts', 'performance'],
    source: 'company_financials',
    calculate(p, { ticker }) {
      const w = priceSpan(p, ticker);
      const base = p.financials?.earningsBase;
      if (!w) return no('missing', 'a price change with its dates', ['price_performance']);
      if (!list(base).length)
        return no(
          'missing',
          'trailing earnings a share',
          p.financials ? [] : ['company_financials'],
        );
      const d = decomposePrice({ base, ...w });
      if (d.status !== 'measured') return no(d.status, d.why);
      const span = `${w.from} to ${w.to}`;
      const multiple = Math.abs(Math.log(1 + d.multiple)) > Math.abs(Math.log(1 + d.earnings));
      return measured(
        side(
          'Trailing earnings a share',
          d.earnings,
          signed(d.earnings),
          `known on those dates (to ${d.start.periodEnd} and ${d.end.periodEnd})`,
        ),
        side('Multiple paid for them', d.multiple, signed(d.multiple), span),
        multiple ? (d.multiple < 0 ? 'multiple_fell' : 'multiple_rose') : 'earnings_led',
        d.same
          ? `No new results came out in between, so all of the ${signed(w.priceReturn)} is a change in the multiple.`
          : `The share price changed ${signed(w.priceReturn)}. ${multiple ? 'More of that is the multiple than the earnings.' : 'More of that is the earnings than the multiple.'}`,
        'Arithmetic on the price without dividends. It does not say why anyone bought or sold.',
        { material: Math.abs(w.priceReturn) >= 0.03 },
      );
    },
  }),
  R('valuation_vs_history', {
    title: 'Valuation beside its own past range',
    capabilities: ['valuation_history'],
    objectives: ['valuation'],
    from: ['valuation'],
    source: null,
    calculate(p) {
      /* Only the deep valuation model reads past multiples, and it reports its own dates. */
      const v = p.valuation?.history;
      const h = list(v?.rows).find((m) => m.unit !== '%' && num(m.value) > 0 && num(m.median) > 0);
      if (!h) return no('missing', 'past multiples, which are read in deep research only');
      const x = h.value / h.median - 1;
      return measured(
        side(`${h.label || 'Multiple'} now`, h.value, `${h.value.toFixed(1)}x`, 'latest close'),
        side(
          'Its own median',
          h.median,
          `${h.median.toFixed(1)}x`,
          `${h.observations || 'its'} month ends over ${v.lookbackYears || 'several'} years`,
        ),
        x > 0.15 ? 'above' : x < -0.15 ? 'below' : 'level',
        x > 0.15
          ? 'The multiple is above its own past middle.'
          : x < -0.15
            ? 'The multiple is below its own past middle.'
            : 'The multiple is near its own past middle.',
        'A business can deserve a different multiple than it had. The past range is not a target.',
      );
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
      const r = num(p.catalysts?.return) ?? yearReturn(row);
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
  R('government_revenue_reported', {
    title: 'Government revenue the company reports',
    capabilities: ['government_dependency'],
    objectives: ['government_dependency', 'company_risk'],
    from: ['disclosures'],
    source: 'disclosures',
    calculate(p) {
      const g = governmentShare(p.disclosures);
      if (!g)
        return no('missing', 'a government share of revenue stated in a filing', ['disclosures']);
      return measured(
        side('Revenue from government customers', g.share, pct(g.share), g.period),
        side('Stated in', 1, `Form ${g.form}`, g.filedAt ? `filed ${g.filedAt}` : null),
        g.share > 0.4 ? 'large' : g.share > 0.1 ? 'moderate' : 'small',
        `The company states that ${pct(g.share)} of its ${g.of} came from ${g.party}. This is the measure of dependence, ahead of any contract total.`,
        'As the company defines the customer. It can include other governments and sales through other contractors.',
      );
    },
  }),
  R('obligations_vs_revenue', {
    title: 'Federal procurement scale beside company revenue',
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
      if (last.amount <= 0)
        return no('incompatible', 'more was taken back than committed in that federal year');
      const share = last.amount / y.revenue;
      const off = Math.round(days(y.periodEnd, `${last.fy}-09-30`));
      return measured(
        side('Federal obligations', last.amount, usd(last.amount), `federal fiscal ${last.fy}`),
        side('Company revenue', y.revenue, usd(y.revenue), fy(y)),
        share > 0.4 ? 'large' : share > 0.1 ? 'moderate' : 'small',
        `Commitments in the year equal ${pct(share)} of a year’s revenue. That is a scale of procurement and not the share of revenue earned from the government.`,
        `Net of amounts taken back${num(last.takenBack) < 0 ? ` (${usd(Math.abs(last.takenBack))})` : ''}. One year’s commitment can pay for several years of work, awards are matched to the company through its known subsidiaries, and work as a subcontractor is not included.${off > 31 ? ` The two years end ${off} days apart.` : ''}`,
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
        `A share of federal obligations, not of company revenue.${k.takenBack < 0 ? ' Agencies that took back more than they committed are left out of the shares.' : ''}`,
      );
    },
  }),
  /* ── institutional positioning ─────────────────────────────────────── */
  R('ownership_matched', {
    title: 'The same managers in both quarters',
    capabilities: ['institutional_ownership'],
    objectives: ['ownership'],
    from: ['positioning'],
    source: 'holder_positioning',
    calculate(p) {
      const c = p.positioning?.cohort;
      if (!c)
        return no('missing', 'filings by the same managers in two quarters', [
          'holder_positioning',
        ]);
      if (c.status !== 'matched')
        return no(c.status === 'one_quarter' ? 'missing' : 'incompatible', c.why);
      const span = `${c.priorPeriod} to ${c.period}`;
      const m = c.matched;
      const other =
        Math.sign(c.reported.shares) !== Math.sign(m.change) && Math.abs(m.change) > 0.005;
      const n = (v) => Number(v).toLocaleString('en-US');
      return measured(
        side(
          `Shares held by the ${n(m.managers)} managers in both quarters`,
          m.change,
          signed(m.change),
          span,
        ),
        side('All reported shares', c.reported.shares, signed(c.reported.shares), span),
        other
          ? 'coverage_led'
          : m.change > 0.005
            ? 'adding'
            : m.change < -0.005
              ? 'reducing'
              : 'level',
        other
          ? 'The managers in both quarters moved the other way from the total, which changed because different managers are in the data.'
          : `The managers in both quarters ${m.change > 0.005 ? 'held more shares' : m.change < -0.005 ? 'held fewer shares' : 'held about the same number of shares'}; ${n(m.opened)} opened a position and ${n(m.closed)} closed one.`,
        `They hold ${pct(c.coverage.share)} of the shares reported now. ${n(c.coverage.notRefiled)} managers did not file again, which is not a sale. Quarter-end positions, filed up to 45 days later.`,
        { material: Math.abs(m.change) >= 0.01 },
      );
    },
  }),
  R('ownership_vs_price', {
    title: 'Reported value beside the share price',
    capabilities: ['institutional_ownership', 'price_technicals'],
    objectives: ['ownership', 'price_move'],
    from: ['positioning'],
    source: 'holder_positioning',
    calculate(p) {
      const c = p.positioning?.cohort;
      if (!c || c.status === 'one_quarter')
        return no('missing', 'reported value in two quarters', c ? [] : ['holder_positioning']);
      if (c.status !== 'matched' || c.priceChange == null)
        return no('incompatible', c.why || 'no price');
      const span = `${c.priorPeriod} to ${c.period}`;
      const led = Math.abs(c.priceChange) > Math.abs(c.matched.change) * 2;
      return measured(
        side('Reported value', c.reported.value, signed(c.reported.value), span),
        side('Price of the shares held', c.priceChange, signed(c.priceChange), span),
        led ? 'price_led' : 'holdings_led',
        led
          ? 'Most of the change in reported value is the share price, not buying or selling.'
          : 'The change in reported value is not explained by the share price alone.',
        'The price is the reported value over the reported shares at each quarter end.',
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

/** A government share of revenue in the company's own words, the latest filing first. */
function governmentShare(disclosures) {
  for (const d of [...list(disclosures)].sort((a, b) =>
    String(b.filedAt).localeCompare(String(a.filedAt)),
  )) {
    if (d.kind !== 'customer_concentration') continue;
    for (const q of list(d.quotes)) {
      const t = String(q.quote || '');
      const who =
        t.match(
          /\b(?:the )?(?:U\.?S\.?|United States|federal) (?:federal )?government(?: agencies| customers)?|\b(?:the )?(?:U\.?S\.? )?Department of (?:Defense|War)|\bgovernment (?:agencies|customers|entities)\b/i,
        ) || (/government/i.test(q.party || '') ? [q.party] : null);
      /* The share has to be of revenue and of that customer: receivables or backlog are not it. */
      const m = t.match(
        /(\d{1,3}(?:\.\d+)?)\s?(?:%|percent) of (?:our |its |the company['’]s |consolidated |total )*((?:net )?(?:revenues?|sales))\b/i,
      );
      if (!who || !m || Number(m[1]) > 100) continue;
      if (/\b(?:receivable|backlog|not|less than|foreign|state and local)\b/i.test(t)) continue;
      return {
        share: Number(m[1]) / 100,
        of: m[2].toLowerCase(),
        party: who[0].replace(/^the /i, 'the '),
        period:
          q.period ||
          d.period ||
          (d.filedAt ? `in the filing of ${String(d.filedAt).slice(0, 10)}` : null),
        form: d.form,
        filedAt: d.filedAt ? String(d.filedAt).slice(0, 10) : null,
      };
    }
  }
  return null;
}
/** Growth bought and growth made look the same in revenue. */
function acquired(y) {
  const a = num(y?.acquisitions);
  if (a == null)
    return 'Whether some of the growth was bought with acquisitions is not known here.';
  return a / y.revenue > 0.05
    ? `The company also paid ${usd(a)} for acquisitions in the year, so some of the growth may be bought.`
    : 'Acquisitions in the year were small beside revenue.';
}
const changedSegments = (p) =>
  list(p.segments?.segments).length > 1 && list(p.segments.segments).some((s) => s.growth == null);
/** The last four quarters where all are filed, else the last fiscal year. */
function trailing(capex, key) {
  const q = list(capex?.quarters).slice(0, 4);
  if (
    q.length === 4 &&
    q.every((x) => num(x[key]) != null) &&
    days(q[0].periodEnd, q[3].periodEnd) < 290
  )
    return {
      value: q.reduce((s, x) => s + x[key], 0),
      label: `four quarters to ${q[0].periodEnd}`,
    };
  const y = list(capex?.years)[0];
  return num(y?.[key]) != null ? { value: y[key], label: fy(y) } : null;
}
/** "What if it traded at 20 times earnings?" The reader's own figure, or null. */
export function statedMultiple(question) {
  const m = String(question || '').match(
    /\b(\d{1,3}(?:\.\d)?)\s?(?:x|times)\b(?=[^.?!]{0,30}\b(?:earnings|p\/?e|multiple)\b)|\b(?:p\/?e|multiple)(?: ratio)? (?:of|to|at|fell to|falls to|dropped to|drops to|compress\w* to) (\d{1,3}(?:\.\d)?)\b/i,
  );
  const v = Number(m?.[1] || m?.[2]);
  return v > 0 && v < 500 ? v : null;
}
/* The provider's price changes are in percent; a return here is a fraction. */
const yearReturn = (r) => (num(r?.y1) == null ? null : num(r.y1) / 100);
/** The price change under study: the move with its own dates, else the past year. */
function priceSpan(p, ticker) {
  const c = p.catalysts;
  if (num(c?.return) != null && c.window)
    return {
      from: c.window.from,
      to: c.window.to,
      priceReturn: c.return,
      basis: c.returnBasis || 'price',
    };
  const r = list(p.performance?.rows).find((x) => x.ticker === ticker);
  if (yearReturn(r) == null || !p.performance?.asOf) return null;
  const to = p.performance.asOf;
  const from = new Date(new Date(to).getTime() - 365 * 864e5).toISOString().slice(0, 10);
  return { from, to, priceReturn: yearReturn(r), basis: 'price' };
}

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
    { material: Math.abs(m) >= 0.01 },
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
  { objectives = [], capabilities = [], ticker = null, also = [], question = '' } = {},
) {
  const caps = new Set(capabilities);
  return RELATIONSHIPS.filter(
    (r) =>
      also.includes(r.id) ||
      (r.objectives.some((o) => objectives.includes(o)) &&
        (!caps.size || r.capabilities.some((c) => caps.has(c)))),
  )
    .map((r) => ({
      id: r.id,
      title: r.title,
      capabilities: r.capabilities,
      source: r.source,
      panels: r.from.filter((k) => panels?.[k] != null),
      ...r.calculate(panels || {}, { ticker, question }),
    }))
    .filter((r) => r.status !== 'not_asked');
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
