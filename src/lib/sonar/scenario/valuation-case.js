/**
 * "Is it overvalued?" as figures (Jan 1 2027).
 *
 * The question was answered with a multiple and a sentence, or with a refusal where the company had no
 * profit, no beta or no history. Every listed company with revenue now gets the same set, from what was read:
 *
 *   valuation_now       what the market pays today, for what
 *   valuation_range     three cases, a no-growth value and the peers' multiple, beside the market value
 *   valuation_cases     what each case assumes and gives
 *   valuation_grid      the base case under other discount rates and later growth
 *   valuation_needs     what today's market value would need
 *   valuation_peers     the same multiples for companies in the industry
 *
 * The cash flow model of finmodel/dcf.js is used where the company has the figures for it. Otherwise a model
 * of revenue and cash margin (finmodel/cash-margin.js). A bank, an insurer or a broker is valued on book value
 * and the return on it. The cases are illustrations and none has a likelihood. The result is a comparison with
 * stated assumptions and never advice. Pure.
 */
import { valueOf } from '../finmodel/contracts.js';
import { runDcf } from '../finmodel/dcf.js';
import { runScenarios, withAssumptions } from '../finmodel/analysis.js';
import { classifyBusiness } from '../finmodel/applicability.js';
import {
  median,
  positiveMultiple,
  reverseRevenueScale,
  runCashMargin,
  runResidualIncome,
} from '../finmodel/cash-margin.js';
import { assume } from './assumptions.js';
import { figure, money as roughly, ok, pct, share, signed, times } from './figures.js';
import { solveFor } from './solve.js';
import { assumptionsOf, modelOf } from './valuation.js';

export const CASE_VERSION = 'valuation-case-v1';
const PANELS = ['valuation'];
const YEARS = 10;
const PREMIUM = 0.05;
const FINANCIAL = new Set(['bank', 'insurer', 'asset_manager']);
/* Two decimals from a trillion up, where one is a hundred billion. */
const money = (v, cur) =>
  ok(v) && Math.abs(v) >= 1e12
    ? `${v < 0 ? '-' : ''}${cur === 'USD' ? '$' : `${cur} `}${(Math.abs(v) / 1e12).toFixed(2)} trillion`
    : roughly(v, cur);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const on = (d) => {
  const t = new Date(`${String(d).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(t.getTime())
    ? String(d)
    : t.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      });
};
const days = (a, b) => (new Date(b) - new Date(a)) / 864e5;
const fade = (from, to, n) =>
  Array.from({ length: n }, (_, k) => from + ((to - from) * k) / Math.max(1, n - 1));
const none = (why, entity) => ({
  id: 'valuation_range',
  title: 'What it may be worth',
  status: 'none',
  why,
  entity,
});

/** Which parts a question asks for. A question about one multiple is not answered with a model. */
export function valuationScope(question) {
  const q = String(question || '').toLowerCase();
  const model =
    /\bdcf\b|discounted cash|intrinsic|fair value|cash flow model|\b(?:what|which|how much).{0,50}\b(?:need|must|justif\w+|earn)\b|priced in|bak\w+ in|sensitiv\w+|scenario|\bbear\b|\bbull\b/.test(
      q,
    );
  const judge =
    /over-?(?:valued|priced)|under-?(?:valued|priced)|expensive|cheap|worth|paying|pay(?:ing)? up|value investor|make sense|justif|defend|bubble|stretched|pricey|bargain|fair/.test(
      q,
    );
  if (judge || (model && /multiple|peer|compar/.test(q))) return 'full';
  if (model) return 'model';
  if (
    /\bp\/?e\b|price[- ]to[- ]|\bev ?\/|\bmultiples?\b|\bmarket (?:cap|value)|latest valuation|current valuation/.test(
      q,
    )
  )
    return 'multiples';
  return 'full';
}

/** The year the model starts from. Four quarters, else the latest quarter times four, and it says which. */
function baseYear(x, base) {
  const t = x.ttm;
  if (ok(t?.revenue) && t.revenue > 0)
    return {
      revenue: t.revenue,
      operatingIncome: t.operatingIncome ?? null,
      netIncome: t.netIncome ?? null,
      ebitda: t.ebitda ?? null,
      end: t.period,
      label: `four quarters to ${on(t.period)}`,
      runRate: false,
    };
  if (ok(base?.revenue) && base.revenue > 0)
    return {
      revenue: base.revenue,
      operatingIncome: base.operatingIncome ?? null,
      netIncome: base.netIncome ?? null,
      ebitda:
        ok(base.operatingIncome) && ok(base.depreciation)
          ? base.operatingIncome + base.depreciation
          : null,
      end: base.period.end,
      label: base.period.label,
      runRate: false,
    };
  const q = x.quarters?.[0];
  return q?.revenue > 0
    ? {
        revenue: q.revenue * 4,
        operatingIncome: ok(q.operatingIncome) ? q.operatingIncome * 4 : null,
        netIncome: null,
        ebitda: null,
        end: q.end,
        label: `the quarter to ${on(q.end)} times four, because four quarters are not filed`,
        runRate: true,
      }
    : null;
}

/**
 * Growth from year to year that reaches analysts' expected revenue for each year, as far as it goes. The
 * amounts are theirs: a fast year is not capped, or the base case would sit below the estimates it names.
 */
function estimatedGrowth(x, from) {
  const out = [];
  let prev = { end: from.end, revenue: from.revenue };
  for (const e of x.estimates || []) {
    const gap = days(prev.end, e.end) / 365.25;
    if (!(gap >= (out.length ? 0.9 : 0.5))) continue;
    if (gap > 1.6) break;
    out.push(e.revenue / prev.revenue - 1);
    prev = e;
  }
  return out.slice(0, 5);
}

/* One model behind one face: what it gives for a discount rate, a later growth rate and a scale. */
const driverModel = (spec) => ({
  kind: 'drivers',
  spec,
  rate: valueOf(spec.assumptions.wacc),
  later: valueOf(spec.assumptions.terminal?.growth),
  years: valueOf(spec.horizon) ?? 5,
  run(over = {}) {
    let s = spec;
    if (ok(over.rate)) s = withAssumptions(s, { wacc: over.rate });
    if (ok(over.later)) s = withAssumptions(s, { terminal: { growth: over.later } });
    if (ok(over.scale))
      s = {
        ...s,
        baseline: {
          ...s.baseline,
          revenue: { ...s.baseline.revenue, value: valueOf(s.baseline.revenue) * over.scale },
        },
      };
    const r = runDcf(s);
    return ok(r.enterpriseValue)
      ? {
          ev: r.enterpriseValue,
          equity: ok(r.equity) ? r.equity : null,
          terminalShare: r.terminal?.shareOfEv ?? null,
          revenue: r.years.at(-1).revenue,
          first: r.years[0].growth,
          margin: r.years.at(-1).fcff / r.years.at(-1).revenue,
          rate: r.assumptions.wacc,
          later: r.assumptions.terminal.growth,
        }
      : null;
  },
});
const pathModel = (p) => ({
  kind: 'path',
  ...p,
  years: p.growth.length,
  run(over = {}) {
    const revenue = [];
    let prev = p.start * (over.scale ?? 1);
    for (const g of p.growth) revenue.push((prev *= 1 + g));
    const rate = over.rate ?? p.rate;
    const later = over.later ?? p.later;
    const r = runCashMargin({
      revenue,
      fcffMargin: p.margin,
      wacc: rate,
      terminalGrowth: later,
      equityBridge: p.bridge,
    });
    return r.error
      ? null
      : {
          ev: r.enterpriseValue,
          equity: r.equityValue,
          terminalShare: r.terminalShare,
          revenue: revenue.at(-1),
          first: p.growth[0],
          margin: p.margin.at(-1),
          rate,
          later,
        };
  },
});

const CASE_LABEL = { bear: 'Bear case', base: 'Base case', bull: 'Bull case' };

const sameCurrency = (x) => !x.currency || !x.priceCurrency || x.currency === x.priceCurrency;
/** The latest quarter against the same one a year before, for a company with less than two years filed. */
function quarterGrowth(x) {
  const q = x.quarters?.[0];
  const before = (x.quarters || []).find((p) => q && Math.abs(days(p.end, q.end) - 365) < 20);
  return before?.revenue > 0 ? q.revenue / before.revenue - 1 : null;
}

/** Three cases for a company the operating-driver model refuses. */
function pathCases(x, from, bridge) {
  const est = estimatedGrowth(x, from);
  const g0 = est[0] ?? (from.runRate ? null : (x.revenueGrowth ?? quarterGrowth(x)));
  const startsAt = ok(g0) ? clamp(g0, -0.3, 1.5) : 0.1;
  const later = 0.03;
  const known = est.length ? est : [startsAt];
  const growth = [...known, ...fade(known.at(-1), later, YEARS - known.length + 1).slice(1)];
  const peerMargins = (x.peers || []).map((p) => p.operatingMargin).filter((v) => ok(v) && v > 0);
  const enough = peerMargins.length >= 3;
  /* After tax at 21%, and a tenth kept in the business for growth. */
  const target = enough ? clamp(median(peerMargins) * 0.79 * 0.9, 0.08, 0.3) : 0.18;
  const op = ok(from.operatingIncome) ? from.operatingIncome / from.revenue : null;
  const now = op == null ? 0 : clamp(op > 0 ? op * 0.79 : op, -0.8, 0.6);
  const betas = (x.peers || []).map((p) => p.beta).filter((v) => ok(v) && v > 0);
  const beta = ok(x.beta) && x.beta > 0 ? x.beta : betas.length >= 3 ? median(betas) : null;
  const priced = ok(x.riskFree) && ok(beta);
  const rate = priced ? clamp(x.riskFree + beta * PREMIUM, 0.08, 0.15) : 0.11;
  const make = (speed, reach, r, l) =>
    pathModel({
      start: from.revenue,
      growth: growth.map((g) => (g > later ? later + (g - later) * speed : g)),
      margin: fade(now, Math.max(now, target) * reach, YEARS),
      rate: rate + r,
      later: later + l,
      bridge,
    });
  return {
    models: {
      bear: make(0.7, 0.6, 0.02, -0.005),
      base: make(1, 1, 0, 0),
      bull: make(1.25, 1.25, -0.01, 0.005),
    },
    assumptions: [
      assume(
        'revenue_growth',
        clamp(growth[0], -0.9, 3),
        est.length ? 'estimate' : ok(g0) ? 'history' : 'illustrative',
        {
          text: `${pct(growth[0])} in year 1, slowing to ${pct(later)} by year ${YEARS}`,
          basis: est.length
            ? `analysts’ revenue estimates for ${est.length === 1 ? 'one year' : `${est.length} years`}, then a straight line down`
            : ok(g0)
              ? 'the change over the past year, then a straight line down'
              : 'no estimate or past year was read',
          asOf: est.length ? null : from.end,
        },
      ),
      assume('cash_margin', Math.max(now, target), 'illustrative', {
        text: `${pct(now)} today to ${pct(Math.max(now, target))} in year ${YEARS}`,
        basis: enough
          ? `the middle operating margin of ${peerMargins.length} companies in the industry, after tax and a tenth put back into the business`
          : 'a typical margin for a mature business; too few peers were read to set one',
      }),
      assume('discount_rate', rate, priced ? 'solved' : 'illustrative', {
        basis: priced
          ? `${pct(x.riskFree)} ten-year Treasury yield plus ${beta.toFixed(2)} times a ${pct(PREMIUM, 0)} equity premium${ok(x.beta) && x.beta > 0 ? '' : ', with the peers’ middle beta'}`
          : 'no beta or Treasury yield was read',
        asOf: priced ? x.riskFreeAsOf : null,
      }),
      assume('terminal_growth', later, 'default'),
    ].filter(Boolean),
    shifts:
      'The bear case takes 70% of the growth above its later rate and 60% of the margin, with a discount rate two points higher. The bull case takes 125% of both, with a rate one point lower.',
  };
}

/** @returns {{ kind, models?, equity?, assumptions, shifts } | { why }} */
function casesOf({ x, valuation, from, bridge }) {
  const type = classifyBusiness({
    sector: x.sector,
    industry: x.industry,
    revenue: from?.revenue ?? null,
    operatingIncome: from?.operatingIncome ?? null,
  });
  if (type === 'reit')
    return {
      why: 'A property trust is valued on funds from operations, which are not in the figures read. A cash flow model of the whole business would mislead, so only the multiples are shown.',
    };
  if (FINANCIAL.has(type)) return bookCases(x, from);
  const m = modelOf(valuation);
  /* That model holds growth at 30% a year. Where analysts expect more, it would contradict them. */
  const fast = from && sameCurrency(x) && estimatedGrowth(x, from)[0] > 0.35;
  if (m.spec && !fast) {
    const runs = runScenarios(m.spec);
    return {
      kind: 'drivers',
      models: Object.fromEntries(
        runs.map((r) => [r.id, driverModel(scenarioOf(m.spec, r.changes))]),
      ),
      assumptions: assumptionsOf(m.spec),
      shifts:
        'The bear case takes three points off growth each year and two off the operating margin, with more reinvestment and a higher discount rate. The bull case does the reverse.',
    };
  }
  if (!from)
    return { why: 'No revenue for the company could be read, so there is nothing to project.' };
  if (!sameCurrency(x))
    return {
      why: `The accounts are in ${x.currency} and the shares trade in ${x.priceCurrency}. No exchange rate was applied, so no value is set beside the price.`,
    };
  return { kind: 'path', differs: Boolean(m.spec), ...pathCases(x, from, bridge) };
}
const scenarioOf = (spec, c = {}) => {
  const n = valueOf(spec.horizon) ?? 5;
  const each = (k, f) => {
    const v = valueOf(spec.assumptions[k]);
    return (Array.isArray(v) ? v : Array.from({ length: n }, () => v)).map(f);
  };
  const p = {};
  if (ok(c.growth)) p.growth = each('growth', (v) => v + c.growth);
  if (ok(c.ebitMargin)) p.ebitMargin = each('ebitMargin', (v) => v + c.ebitMargin);
  if (ok(c.capexPct)) p.capexPct = each('capexPct', (v) => Math.max(0, v + c.capexPct));
  if (ok(c.nwcScale)) p.nwcPct = each('nwcPct', (v) => v * c.nwcScale);
  if (ok(c.wacc)) p.wacc = valueOf(spec.assumptions.wacc) + c.wacc;
  const t = spec.assumptions.terminal || {};
  if (ok(c.terminalGrowth) && valueOf(t.method) === 'perpetuity')
    p.terminal = { growth: valueOf(t.growth) + c.terminalGrowth };
  return withAssumptions(spec, p);
};

function bookCases(x, from) {
  const earned = from?.netIncome;
  if (!(x.bookEquity > 0) || !ok(earned))
    return {
      why: 'A bank, insurer or broker is valued on its book value and what it earns on it, and one of the two was not read.',
    };
  const roe = earned / x.bookEquity;
  const priced = ok(x.riskFree) && x.beta > 0;
  const ke = priced ? clamp(x.riskFree + x.beta * PREMIUM, 0.07, 0.15) : 0.1;
  const grow = 0.04;
  /* How far the return falls towards the cost of equity, and how much of the rest is left each year after. */
  const make = (d, falls, lasts, r) => ({
    kind: 'book',
    years: YEARS,
    roe: fade(roe + d, roe + d + (ke + r - roe - d) * falls, YEARS),
    rate: ke + r,
    run(over = {}) {
      const rate = over.rate ?? ke + r;
      const v = runResidualIncome({
        book: x.bookEquity,
        roe: fade(roe + d, roe + d + (rate - roe - d) * falls, YEARS),
        lasts,
        costOfEquity: rate,
        bookGrowth: over.later ?? grow,
      });
      return v.error ? null : { ev: null, equity: v.equityValue, rate, later: over.later ?? grow };
    },
    later: grow,
  });
  return {
    kind: 'book',
    models: {
      bear: make(-0.02, 1, 0, 0.01),
      base: make(0, 0.5, 0.6, 0),
      bull: make(0.01, 0, 0.9, -0.005),
    },
    roe,
    assumptions: [
      assume('return_on_equity', roe, 'history', {
        text: `${pct(roe)} today, falling half way to the cost of equity over ${YEARS} years`,
        basis: 'net income over shareholders’ equity',
        asOf: x.balanceAsOf,
      }),
      assume('discount_rate', ke, priced ? 'solved' : 'illustrative', {
        label: 'Cost of equity',
        basis: priced
          ? `${pct(x.riskFree)} ten-year Treasury yield plus ${x.beta.toFixed(2)} times a ${pct(PREMIUM, 0)} equity premium`
          : 'no beta or Treasury yield was read',
        asOf: priced ? x.riskFreeAsOf : null,
      }),
      assume('book_growth', grow, 'default'),
    ].filter(Boolean),
    shifts:
      'The bear case takes two points off the return, lets it fall all the way to the cost of equity and adds a point to that cost. The bull case keeps the return one point higher throughout. After ten years, 60% of the extra return is left each year in the base case, 90% in the bull case and none in the bear case.',
  };
}

/** What was not read, in words. A limit of the feed and a passing failure are different things. */
const FIELD = {
  'income-statement': 'quarterly results',
  'cash-flow-statement': 'cash flow statements',
  'balance-sheet-statement': 'the balance sheet',
  'historical-market-capitalization': 'past market values',
  'analyst-estimates': 'analysts’ estimates',
  'treasury-rates': 'the Treasury yield',
};
export function readGaps(outcomes = {}) {
  const by = (set) =>
    Object.entries(FIELD)
      .filter(([k]) => set.includes(outcomes[k]))
      .map(([, v]) => v);
  const join = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
  const late = by(['limited', 'upstream', 'timeout', 'network', 'malformed']);
  const not = by(['plan', 'key']);
  const empty = by(['empty']);
  return [
    late.length ? `Could not be read this time: ${join(late)}. Asking again may fill it in.` : null,
    not.length ? `Not part of Ezana’s data for this company: ${join(not)}.` : null,
    empty.length ? `No record yet for this company: ${join(empty)}.` : null,
  ].filter(Boolean);
}

/**
 * @param {object} q
 *   inputs     valuation/fetch.js readValuation().inputs, or null
 *   valuation  the model of the same read, or null
 *   base       scenario/base.js, the company's filed figures, for what the market data did not have
 *   question   decides how much is shown (valuationScope)
 *   unlisted   a name in the question that has no listing
 */
export function valuationStudies({
  inputs: x,
  valuation = null,
  base = null,
  ticker,
  question = '',
  unlisted = null,
}) {
  if (!ticker)
    return [
      none(
        unlisted
          ? `No listed company called ${unlisted} was found, so it has no market price and no filed accounts to value it from. What investors agreed to pay in a funding round is the nearest figure, and it is only as good as its date.`
          : 'The question names no listed company.',
        null,
      ),
    ];
  if (!x) return [none('The company’s figures could not be read this time.', ticker)];
  const scope = valuationScope(question);
  const from = baseYear(x, base);
  const cap = x.marketCap ?? base?.marketCap ?? null;
  const capAt = x.marketCap ? x.marketCapAsOf : base?.priceAsOf || null;
  const cash = x.cash ?? base?.cash ?? null;
  const debt = x.debt ?? base?.debt ?? null;
  const cur = x.currency || 'USD';
  const sameMoney = sameCurrency(x);
  const lately = ok(x.revenueGrowth) ? null : quarterGrowth(x);
  const bridge = ok(cash) && ok(debt) ? cash - debt - (x.minority || 0) : null;
  const ev = ok(cap) && ok(bridge) && sameMoney ? cap - bridge : null;
  const type = classifyBusiness({ sector: x.sector, industry: x.industry });
  const financial = FINANCIAL.has(type) || type === 'reit';
  const gaps = readGaps(x.outcomes);
  const m$ = (v) => money(v, cur);
  const next = from && (x.estimates || []).find((e) => days(from.end, e.end) > 180);
  const ratio = (v, d) => (sameMoney ? positiveMultiple(v, d) : null);
  const now = {
    evSales: financial ? null : ratio(ev, from?.revenue),
    ps: ratio(cap, from?.revenue),
    forward: financial ? null : ratio(ev ?? cap, next?.revenue),
    pe: ratio(cap, from?.netIncome),
    evEbitda: financial ? null : ratio(ev, from?.ebitda),
    pb: financial ? ratio(cap, x.bookEquity) : null,
  };
  const common = { entity: ticker, version: CASE_VERSION, panels: PANELS };
  const out = [];
  const f = (id, label, value, text, kind, x2 = {}) =>
    figure(id, value, kind, { label, text, panels: PANELS, ...x2 });

  /* ── what the market pays ── */
  const facts = [
    ok(cap) &&
      f('market_value', 'Market value', cap, money(cap, x.priceCurrency || cur), 'observed', {
        unit: 'USD',
        date: capAt,
      }),
    ok(ev) &&
      f('enterprise_value', 'With debt, less cash', ev, m$(ev), 'calculated', {
        unit: 'USD',
        date: capAt,
      }),
    from &&
      f(
        'revenue',
        from.runRate ? 'Revenue, latest quarter times four' : 'Revenue, past year',
        from.revenue,
        m$(from.revenue),
        from.runRate ? 'calculated' : 'observed',
        { unit: 'USD', date: from.end },
      ),
    ok(x.revenueGrowth) &&
      f('growth', 'Revenue growth', x.revenueGrowth, signed(x.revenueGrowth), 'calculated', {
        unit: 'share',
        date: from?.end,
      }),
    ok(lately) &&
      f(
        'growth',
        'Revenue growth, latest quarter',
        lately,
        signed(lately, lately > 2 ? 0 : 1),
        'calculated',
        { unit: 'share', date: x.quarters[0].end },
      ),
    now.pb &&
      f('pb', 'Price to book value', now.pb, times(now.pb), 'calculated', {
        unit: 'times',
        date: capAt,
      }),
    (now.evSales || now.ps) &&
      f(
        'sales_multiple',
        now.evSales ? 'Enterprise value to revenue' : 'Market value to revenue',
        now.evSales || now.ps,
        times(now.evSales || now.ps),
        'calculated',
        { unit: 'times', date: capAt },
      ),
    now.forward &&
      f(
        'forward_multiple',
        `${ev ? 'Enterprise' : 'Market'} value to revenue expected in ${next.end.slice(0, 4)}`,
        now.forward,
        times(now.forward),
        'estimated',
        { unit: 'times', date: next.end },
      ),
    now.pe &&
      f('pe', 'Price to earnings', now.pe, times(now.pe), 'calculated', {
        unit: 'times',
        date: capAt,
      }),
    now.evEbitda &&
      f('ev_ebitda', 'EV/EBITDA', now.evEbitda, times(now.evEbitda), 'calculated', {
        unit: 'times',
        date: capAt,
      }),
  ].filter(Boolean);
  const loss = from && ok(from.netIncome) && from.netIncome <= 0;
  if (facts.length) {
    out.push({
      ...common,
      id: 'valuation_now',
      title: 'What the market pays today',
      status: facts.length > 2 ? 'ok' : 'partial',
      says: null,
      facts: facts.map((a) => ({
        id: a.id,
        label: a.label,
        value: a.value,
        text: a.text,
        sub: a.date ? (a.id === 'revenue' ? from.label : `as of ${on(a.date)}`) : null,
      })),
      outputs: facts,
      assumptions: [],
      method:
        'Enterprise value is market value plus debt and minority interests, less cash. Each multiple divides by a figure for the same company and currency.',
      limits: [
        ...(loss ? ['The company made a loss, so it has no price to earnings multiple.'] : []),
        ...(ok(cap) && !ok(ev) && !financial
          ? ['Cash or debt was not read, so the multiples use market value.']
          : []),
        ...(x.listed && x.balanceAsOf && x.listed > x.balanceAsOf
          ? [
              `Cash and debt are from ${on(x.balanceAsOf)}, before the shares were listed on ${on(x.listed)}. Money raised then, and debt that became shares, are not in them.`,
            ]
          : []),
        ...gaps,
        'A multiple describes the price. On its own it does not say whether the price is right.',
      ],
    });
  }

  const peers = (x.peers || []).filter((p) => p.ps || p.pe || p.evEbitda);
  const made = scope === 'multiples' ? null : casesOf({ x, valuation, from, bridge });
  if (made?.why) out.push(none(made.why, ticker));
  if (made?.models) out.push(...modelled());

  function modelled() {
    const run = Object.fromEntries(Object.entries(made.models).map(([k, v]) => [k, v.run()]));
    if (!run.base) return [none('The base case gives no positive cash flow to value.', ticker)];
    const of = ok(run.base.equity) ? 'equity' : 'ev';
    const noun =
      of === 'equity' ? 'value to shareholders' : 'value of the business before cash and debt';
    const mark = of === 'equity' ? cap : ev;
    const ids = made.assumptions.map((a) => a.id);
    const years = made.models.base.years;
    const hyp = (id, label, v, text, unit = 'USD') =>
      f(id, label, v, text, 'hypothetical', { unit, horizon: `${years} years`, assumptions: ids });
    const val = (r) => (r && ok(r[of]) ? r[of] : null);
    const text = (v) => (v == null ? 'No value' : v <= 0 ? 'Below zero' : m$(v));
    const against = (v) => (ok(mark) && v > 0 ? `${signed(v / mark - 1, 0)} against today` : null);
    const cases = ['bear', 'base', 'bull'].map((id) => ({
      id,
      label: CASE_LABEL[id],
      r: run[id],
      v: val(run[id]),
    }));
    /* What the business earns now, kept for good with no growth. */
    const flat =
      of === 'equity' && made.kind !== 'book' && from?.operatingIncome > 0
        ? (from.operatingIncome * 0.79) / made.models.base.rate + bridge
        : null;
    const mid = median(peers.map((p) => p.ps).filter(ok));
    const peerValue =
      !financial && peers.filter((p) => p.ps).length >= 3 && from && of === 'equity'
        ? mid * from.revenue
        : null;
    const range = [
      ok(mark) && {
        key: 'market',
        label: 'Market value today',
        value: mark,
        text: money(mark, cur),
        on: true,
      },
      ...cases.map(
        (c) =>
          c.v != null &&
          c.v > 0 && { key: c.id, label: `${c.label}, model`, value: c.v, text: text(c.v) },
      ),
      peerValue && {
        key: 'peers',
        label: 'At the peers’ middle sales multiple',
        value: peerValue,
        text: m$(peerValue),
      },
      flat > 0 && { key: 'flat', label: 'Today’s profit, no growth', value: flat, text: m$(flat) },
    ].filter(Boolean);
    const [bear, mid3, bull] = cases.map((c) => c.v);
    const list = [];
    const verdict = !ok(mark)
      ? `The three cases run from ${text(bear)} to ${text(bull)}. No market value that can be compared was read.`
      : mark > bull
        ? `Today’s market value of ${m$(mark)} is above all three cases. The highest gives ${text(bull)}, so the price rests on results better than it assumes.`
        : mark > mid3
          ? `Today’s market value of ${m$(mark)} is between the base case (${text(mid3)}) and the bull case (${text(bull)}). The price needs better than the base case.`
          : mark > bear
            ? `Today’s market value of ${m$(mark)} is between the bear case (${text(bear)}) and the base case (${text(mid3)}). The price does not need the base case to come true.`
            : `Today’s market value of ${m$(mark)} is below all three cases. The lowest gives ${text(bear)}.`;
    const method =
      made.kind === 'book'
        ? 'Book value plus the present value of what the company earns above its cost of equity, over ten years and as it fades after.'
        : made.kind === 'path'
          ? `Revenue for ${years} years times a free cash flow margin after tax and reinvestment, discounted to today, plus the value of the years after${of === 'equity' ? ', plus cash less debt' : ''}.`
          : `Free cash flow to the business for ${years} years from revenue, operating margin, tax and reinvestment, discounted to today, plus the value of the years after, plus cash less debt.`;
    const limits = [
      'The cases are illustrations. They are not forecasts and none is more likely than another.',
      ...(made.differs
        ? [
            'Ezana’s detailed model in deep research holds growth at 30% a year, so its value is lower.',
          ]
        : []),
      ...(from?.runRate
        ? ['Revenue is the latest quarter times four. It is not a reported year.']
        : []),
      ...(of === 'ev' ? ['Cash or debt was not read, so no value to shareholders is given.'] : []),
      ...(run.base.terminalShare > 0.6
        ? [
            `${pct(run.base.terminalShare, 0)} of the base value comes after year ${years}, so it depends most on the last year and the rate.`,
          ]
        : []),
    ];
    if (range.length > 1)
      list.push({
        ...common,
        id: 'valuation_range',
        title: 'Market value beside each method',
        status: 'ok',
        says: verdict,
        horizon: `${years} years`,
        bars: {
          unit: cur === 'USD' ? 'US dollars' : cur,
          noun: 'values',
          rows: range,
          note: `The marked bar is the market. The others are calculated: each is the ${noun} under its own assumptions.`,
        },
        outputs: [
          ...cases.filter((c) => c.v != null).map((c) => hyp(c.id, c.label, c.v, text(c.v))),
          peerValue &&
            f(
              'peer_value',
              'At the peers’ middle sales multiple',
              peerValue,
              m$(peerValue),
              'calculated',
              { unit: 'USD' },
            ),
          flat > 0 && hyp('no_growth', 'Today’s profit, no growth', flat, m$(flat)),
        ].filter(Boolean),
        assumptions: made.assumptions,
        method: `${method} The no-growth value is today’s operating income after 21% tax over the discount rate. The peer value is their middle price to sales multiple times this company’s revenue.`,
        limits,
      });
    const col = cases.map((c) => ({ id: c.id, label: c.label, kind: 'hypothetical' }));
    const row = (id, label, cell) => ({
      id,
      label,
      cells: cases.map((c) =>
        c.r ? cell(c) : { text: null, why: 'This case gives no positive cash flow.' },
      ),
    });
    list.push({
      ...common,
      id: 'valuation_cases',
      title: 'What each case assumes',
      status: 'ok',
      says: null,
      horizon: `${years} years`,
      table: {
        corner: 'Case',
        columns: col,
        rows: [
          ...(made.kind === 'book'
            ? [
                row('roe', 'Return on equity in year 1', (c) => ({
                  text: pct(made.models[c.id].roe[0]),
                })),
                row('roe_end', `Return on equity in year ${years}`, (c) => ({
                  text: pct(made.models[c.id].roe.at(-1)),
                })),
              ]
            : [
                row('growth', 'Revenue growth in year 1', (c) => ({ text: pct(c.r.first) })),
                row('revenue', `Revenue in year ${years}`, (c) => ({ text: m$(c.r.revenue) })),
                row('margin', `Cash margin in year ${years}`, (c) => ({ text: pct(c.r.margin) })),
              ]),
          row('rate', made.kind === 'book' ? 'Cost of equity' : 'Discount rate', (c) => ({
            text: pct(c.r.rate),
          })),
          ...(made.kind === 'book'
            ? []
            : [row('ev', 'Value of the business', (c) => ({ text: text(c.r.ev) }))]),
          ...(of === 'equity'
            ? [
                row('equity', 'Value to shareholders', (c) => ({
                  text: text(c.v),
                  sub: against(c.v),
                })),
              ]
            : []),
          /* The same share of today's price, so classes of shares and options are not counted twice. */
          ...(of === 'equity' && ok(x.price) && ok(cap)
            ? [
                row('share', 'For each share', (c) => ({
                  text: c.v > 0 ? share((x.price * c.v) / cap, cur) : 'Below zero',
                })),
              ]
            : []),
        ],
      },
      notes: [made.shifts],
      outputs: cases
        .filter((c) => c.v != null)
        .map((c) => hyp(`${c.id}_value`, c.label, c.v, text(c.v))),
      assumptions: made.assumptions,
      method,
      limits,
    });
    const b = made.models.base;
    const rates = [-0.02, -0.01, 0, 0.01, 0.02].map((d) => b.rate + d).filter((v) => v > 0.03);
    const laters = [-0.01, -0.005, 0, 0.005, 0.01].map((d) => b.later + d);
    if (ok(b.later))
      list.push({
        ...common,
        id: 'valuation_grid',
        title: 'The base case under other rates',
        status: 'ok',
        says: ok(mark) ? gridSays() : null,
        horizon: `${years} years`,
        matrix: {
          row: {
            label: made.kind === 'book' ? 'Cost of equity' : 'Discount rate',
            texts: rates.map((v) => pct(v)),
          },
          col: {
            label: made.kind === 'book' ? 'Growth in book value' : 'Growth after the forecast',
            texts: laters.map((v) => pct(v)),
          },
          cells: rates.map((rate) =>
            laters.map((later) => {
              const v = val(b.run({ rate, later }));
              return {
                text: v == null ? '' : text(v),
                base: Math.abs(rate - b.rate) < 1e-9 && Math.abs(later - b.later) < 1e-9,
                why: v == null ? 'The rate has to be above the later growth.' : null,
              };
            }),
          ),
        },
        outputs: [hyp('grid_base', 'Base case', mid3, text(mid3))],
        assumptions: made.assumptions,
        method: `Each cell is a full run of the base case: the ${noun}, with the other assumptions held.`,
        limits: ['No cell is more likely than another.'],
      });
    function gridSays() {
      const all = rates
        .flatMap((rate) => laters.map((later) => val(b.run({ rate, later }))))
        .filter(ok);
      const over = all.filter((v) => v >= mark).length;
      return over
        ? `${over} of the ${all.length} cells reach today’s market value.`
        : `None of the ${all.length} cells reaches today’s market value.`;
    }
    const needs = ok(mark) && mark > 0 ? needed() : null;
    if (needs) list.push(needs);
    function needed() {
      const rows = [];
      const figures = [];
      const add = (id, label, value, words, unit, fig) => {
        rows.push({ id, label, text: words });
        figures.push(hyp(id, label, value, fig, unit));
      };
      if (made.kind === 'path' || made.kind === 'drivers') {
        const k =
          made.kind === 'path' && of === 'equity'
            ? reverseRevenueScale(
                {
                  revenue: revenueOf(b),
                  fcffMargin: b.margin,
                  wacc: b.rate,
                  terminalGrowth: b.later,
                  equityBridge: b.bridge,
                },
                mark,
              )?.scale
            : (() => {
                const s = solveFor((v) => val(b.run({ scale: v })), mark, {
                  lo: 0.05,
                  hi: 20,
                  steps: 400,
                });
                return s.state === 'solved' ? s.roots[0] : null;
              })();
        if (ok(k)) {
          add(
            'revenue_needed',
            `Revenue in year ${years}`,
            run.base.revenue * k,
            `${m$(run.base.revenue * k)}, which is ${k.toFixed(2)} times the base case, with revenue every year higher or lower by the same share`,
            'USD',
            m$(run.base.revenue * k),
          );
          add(
            'growth_needed',
            'Average growth a year',
            ((run.base.revenue * k) / from.revenue) ** (1 / years) - 1,
            `${pct(((run.base.revenue * k) / from.revenue) ** (1 / years) - 1)} for ${years} years, against ${pct((run.base.revenue / from.revenue) ** (1 / years) - 1)} in the base case`,
            'share',
            pct(((run.base.revenue * k) / from.revenue) ** (1 / years) - 1),
          );
          if (k * run.base.margin < 1 && run.base.margin > 0)
            add(
              'margin_needed',
              `Cash margin in year ${years}`,
              run.base.margin * k,
              `${pct(run.base.margin * k)}, against ${pct(run.base.margin)} in the base case, with margins every year higher or lower by the same share`,
              'share',
              pct(run.base.margin * k),
            );
        }
      }
      const r = solveFor((v) => val(b.run({ rate: v })), mark, {
        lo: Math.max(0.03, (b.later || 0) + 0.01),
        hi: 0.35,
      });
      if (r.state === 'solved')
        add(
          'rate_needed',
          'Discount rate',
          r.roots[0],
          `${pct(r.roots[0])} makes the base case equal today’s value, against ${pct(b.rate)} used. It is the yearly return a buyer today would earn if the base case came true`,
          'share',
          pct(r.roots[0]),
        );
      return rows.length
        ? {
            ...common,
            id: 'valuation_needs',
            title: 'What today’s price needs',
            status: 'ok',
            says: 'Each line changes one thing in the base case and holds the rest.',
            horizon: `${years} years`,
            records: rows,
            outputs: figures,
            assumptions: made.assumptions,
            method:
              'The base case is solved for the one value at which it equals today’s market value.',
            limits: [
              'It is what this model needs. It is not what buyers expect: they may use another model or none.',
            ],
          }
        : null;
    }
    return list;
  }

  if (scope !== 'model' && peers.length >= 2) out.push(...peerStudies());
  function peerStudies() {
    const c = (v, say) => ({
      text: v == null ? 'n/a' : say(v),
      why: v == null ? 'A loss, or a figure that was not read.' : null,
    });
    const own = {
      ticker,
      ps: now.ps,
      pe: now.pe,
      evEbitda: now.evEbitda,
      revenueGrowth: x.revenueGrowth,
      operatingMargin:
        from && ok(from.operatingIncome) ? from.operatingIncome / from.revenue : null,
    };
    const of = (k) => median(peers.map((p) => p[k]).filter(ok));
    const mids = {
      ticker: 'Middle of the peers',
      ps: of('ps'),
      pe: of('pe'),
      evEbitda: of('evEbitda'),
      revenueGrowth: of('revenueGrowth'),
      operatingMargin: of('operatingMargin'),
    };
    const cells = (p) => [
      c(p.ps, times),
      c(p.pe, times),
      c(p.evEbitda, times),
      c(p.revenueGrowth, (v) => signed(v)),
      c(p.operatingMargin, (v) => pct(v)),
    ];
    const key = now.pe && mids.pe ? 'pe' : 'ps';
    const word = key === 'pe' ? 'earnings' : 'sales';
    const gap = ok(own[key]) && ok(mids[key]) ? own[key] / mids[key] - 1 : null;
    const table = {
      ...common,
      id: 'valuation_peers',
      title: 'The same multiples for peers',
      status: 'ok',
      says: ok(gap)
        ? `${ticker} trades at ${times(own[key])} ${word}, ${Math.abs(gap) < 0.05 ? 'close to' : `${pct(Math.abs(gap), 0)} ${gap > 0 ? 'above' : 'below'}`} the middle of ${peers.length} peers (${times(mids[key])}).`
        : null,
      table: {
        corner: 'Company',
        unit: 'past year',
        columns: [
          { id: 'ps', label: 'Price to sales', kind: 'calculated' },
          { id: 'pe', label: 'Price to earnings', kind: 'calculated' },
          { id: 'ev', label: 'EV/EBITDA', kind: 'calculated' },
          { id: 'growth', label: 'Revenue growth', kind: 'calculated' },
          { id: 'margin', label: 'Operating margin', kind: 'calculated' },
        ],
        rows: [own, mids, ...peers].map((p, i) => ({
          id: `${i}_${p.ticker}`,
          label: p.ticker,
          cells: cells(p),
        })),
      },
      notes: [],
      outputs: [
        ok(mids[key]) &&
          f(
            'peer_middle',
            `Peers’ middle price to ${word}`,
            mids[key],
            times(mids[key]),
            'calculated',
            { unit: 'times' },
          ),
      ].filter(Boolean),
      assumptions: [],
      method:
        'Each company’s own past year. The middle is the median, without the company asked about.',
      limits: [
        x.peerNote || 'The peers come from Ezana’s industry list.',
        'Companies in one industry still differ in growth, margins and risk. A blank is a loss or a figure that was not read.',
      ],
    };
    /* A picture of the one multiple the comparison turns on. The table under it has the rest. */
    const bars = [own, ...peers]
      .filter((p) => ok(p[key]))
      .sort((a, b) => b[key] - a[key])
      .map((p) => ({
        key: p.ticker,
        label: p.ticker,
        value: p[key],
        text: times(p[key]),
        on: p === own,
      }));
    return ok(own[key]) && bars.length > 2
      ? [
          {
            ...common,
            id: 'valuation_peer_bars',
            title: `Price to ${word} beside peers`,
            status: 'ok',
            says: table.says,
            bars: {
              unit: 'times',
              noun: 'companies',
              rows: bars,
              note: `The marked bar is ${ticker}. A company without ${key === 'pe' ? 'a profit' : 'the figure'} is left out.`,
            },
            outputs: table.outputs,
            assumptions: [],
            method: table.method,
            limits: table.limits,
          },
          { ...table, says: null },
        ]
      : [table];
  }
  return out.length
    ? out
    : [
        none(
          ['No market value, revenue or peers could be read for the company.', ...gaps].join(' '),
          ticker,
        ),
      ];
}
const revenueOf = (b) => {
  let prev = b.start;
  return b.growth.map((g) => (prev *= 1 + g));
};
