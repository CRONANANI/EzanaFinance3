/**
 * Valuation run backwards and across (Phase VI, Dec 28 2026).
 *
 *   reverseStudy      the existing cash flow model (finmodel/dcf.js) with one assumption left open: which
 *                     value of it gives today's price, all the others held where they are
 *   matrixStudy       two assumptions across a grid; each cell is a full run of the method
 *   priceStudy        the same question from earnings alone, for a run without the cash flow model
 *
 * What comes out is what the model needs, given the assumptions beside it. It is never what "the market
 * expects": buyers may use other models or none. Pure.
 */
import { valueOf } from '../finmodel/contracts.js';
import { outputOf, perYear, runDcf } from '../finmodel/dcf.js';
import { withAssumptions } from '../finmodel/analysis.js';
import { assume, firstOf, stated } from './assumptions.js';
import { figure, money, ok, pct, share, signed, times } from './figures.js';
import { solveFor } from './solve.js';

export const VALUATION_VERSION = 'reverse-valuation-v1';
const ORIGIN = {
  source_observed: 'history',
  user_provided: 'user',
  documented_default: 'default',
  derived_method: 'history',
  illustrative_scenario: 'illustrative',
};
const flat = (v, n) => Array.from({ length: n }, () => v);
const none = (id, title, why, entity) => ({ id, title, status: 'none', why, entity });

/** The cash flow model a deep run built, with its price, or why it cannot be used. */
export function modelOf(valuation) {
  const d = valuation?.modelling?.dcf;
  if (!d) return { spec: null, why: 'The cash flow model is built only in deep research.' };
  if (!d.result)
    return {
      spec: null,
      why: d.reason || 'The cash flow model could not be built for this company.',
    };
  const spec = d.snapshot?.spec;
  if (!spec) return { spec: null, why: 'The cash flow model kept no inputs.' };
  if (!d.result.market?.verified || !ok(d.result.perShare))
    return {
      spec: null,
      why:
        d.result.issues?.map((i) => i.detail).join(' ') ||
        'There is no price that can be compared.',
    };
  return { spec, result: d.result, applied: d.applied || [] };
}

/** The assumptions of a cash flow model in the shared shape. */
export function assumptionsOf(spec, { without = null } = {}) {
  const n = valueOf(spec.horizon) ?? 5;
  const A = spec.assumptions;
  const from = (a) => ORIGIN[a?.source] || 'default';
  const path = (key, id, label) => {
    const v = perYear(A[key], n);
    if (!v) return null;
    const even = v.every((x) => Math.abs(x - v[0]) < 1e-9);
    return assume(id, v[0], /consensus/i.test(A[key]?.note || '') ? 'estimate' : from(A[key]), {
      label,
      basis: A[key]?.note || null,
      text: even ? pct(v[0]) : `${pct(v[0])} in year 1 to ${pct(v.at(-1))} in year ${n}`,
    });
  };
  const t = A.terminal || {};
  return [
    path('growth', 'revenue_growth'),
    path('ebitMargin', 'operating_margin'),
    path('taxRate', 'tax_rate'),
    path('daPct', 'depreciation_share'),
    path('capexPct', 'capex_share'),
    path('nwcPct', 'working_capital'),
    assume('discount_rate', valueOf(A.wacc), from(A.wacc), {
      basis: A.wacc?.note || null,
      asOf: spec.valuationDate,
    }),
    valueOf(t.method) === 'perpetuity'
      ? assume('terminal_growth', valueOf(t.growth), from(t), { basis: t.note || null })
      : assume('cash_multiple', valueOf(t.multiple), from(t), {
          label: 'Enterprise value over the last year’s EBITDA',
        }),
  ].filter((a) => a && a.of !== without);
}

const OPEN = {
  revenue_growth: {
    label: 'Revenue growth a year',
    lo: -0.3,
    hi: 0.8,
    set: (s, v, n) => withAssumptions(s, { growth: flat(v, n) }),
    now: (s, n) => {
      const g = perYear(s.assumptions.growth, n);
      return g && g.reduce((p, x) => p * (1 + x), 1) ** (1 / n) - 1;
    },
  },
  operating_margin: {
    label: 'Operating margin',
    lo: 0.005,
    hi: 0.9,
    set: (s, v, n) => withAssumptions(s, { ebitMargin: flat(v, n) }),
    now: (s, n) => perYear(s.assumptions.ebitMargin, n)?.at(-1),
  },
  discount_rate: {
    label: 'Discount rate',
    lo: 0.03,
    hi: 0.35,
    set: (s, v) => withAssumptions(s, { wacc: v }),
    now: (s) => valueOf(s.assumptions.wacc),
  },
  terminal_growth: {
    label: 'Growth after the forecast',
    lo: -0.03,
    hi: 0.06,
    set: (s, v) => withAssumptions(s, { terminal: { method: 'perpetuity', growth: v } }),
    now: (s) =>
      valueOf(s.assumptions.terminal?.method) === 'perpetuity'
        ? valueOf(s.assumptions.terminal.growth)
        : null,
  },
};

/** Growth of free cash flow itself, for the same discount rate, end growth and claims on the company. */
function cashFlowGrowth(spec, price) {
  const n = valueOf(spec.horizon) ?? 5;
  const one = (k) => perYear(spec.assumptions[k], n)?.[0];
  const rev = valueOf(spec.baseline.revenue);
  const start = rev * (one('ebitMargin') * (1 - one('taxRate')) + one('daPct') - one('capexPct'));
  const r = valueOf(spec.assumptions.wacc);
  const g = valueOf(spec.assumptions.terminal?.growth);
  if (!(start > 0) || !ok(r) || !ok(g) || !(r > g))
    return {
      state: 'invalid',
      why: 'Free cash flow is not positive today, so it has no growth rate to solve for.',
    };
  const claims = (k) => valueOf(spec.bridge?.[k]) || 0;
  const target =
    price * valueOf(spec.shares.diluted) +
    claims('debt') +
    claims('minority') +
    claims('preferred') -
    claims('cash');
  const value = (x) => {
    let pv = 0;
    for (let t = 1; t <= n; t += 1) pv += (start * (1 + x) ** t) / (1 + r) ** t;
    return pv + (start * (1 + x) ** n * (1 + g)) / (r - g) / (1 + r) ** n;
  };
  return { ...solveFor(value, target, { lo: -0.3, hi: 0.8 }), now: null, start };
}

const STATE = {
  solved: 'One value found',
  several: 'More than one value fits',
  none: 'No value in the range fits',
  invalid: 'Cannot be calculated',
};

/**
 * @param {object} valuation  the `valuation` panel of a deep run
 * @param {{ ticker, asks?: string[] }} q  `asks`: the assumptions the question is about, the first leading
 */
export function reverseStudy(valuation, { ticker, asks = [] } = {}) {
  const title = 'What today’s price needs in the cash flow model';
  const m = modelOf(valuation);
  if (!m.spec) return none('reverse_dcf', title, m.why, ticker);
  const { spec } = m;
  const n = valueOf(spec.horizon) ?? 5;
  const price = spec.market.price;
  const order = [
    ...new Set([...asks, 'revenue_growth', 'fcf_growth', 'operating_margin', 'discount_rate']),
  ]
    .filter((k) => OPEN[k] || k === 'fcf_growth')
    .slice(0, 4);
  const solved = order.map((id) => {
    if (id === 'fcf_growth') {
      const r = cashFlowGrowth(spec, price);
      return { id, label: 'Growth in free cash flow a year', lo: -0.3, hi: 0.8, ...r };
    }
    const o = OPEN[id];
    const r = solveFor((v) => outputOf(runDcf(o.set(spec, v, n)), 'perShare'), price, o);
    const now = o.now(spec, n);
    return { id, label: o.label, lo: o.lo, hi: o.hi, ...r, now: ok(now) ? now : null };
  });
  const all = assumptionsOf(spec);
  const held = (id) =>
    all.filter((a) => a.of !== (id === 'fcf_growth' ? 'revenue_growth' : id)).map((a) => a.id);
  const outputs = solved
    .filter((s) => s.roots?.length)
    .map((s) =>
      figure(`needed_${s.id}`, s.roots[0], 'hypothetical', {
        label: s.label,
        text: s.roots.map((r) => pct(r)).join(' or '),
        unit: 'share',
        horizon: `${n} years`,
        assumptions: held(s.id),
        panels: ['valuation'],
      }),
    );
  const lead = solved.find((s) => s.state === 'solved');
  const say = (s) => {
    if (s.state === 'solved')
      return `${pct(s.roots[0])}${ok(s.now) ? `, against ${pct(s.now)} assumed in the model` : ''}`;
    if (s.state === 'several')
      return `${s.roots.map((r) => pct(r)).join(' or ')}: more than one value fits, and the model does not choose`;
    if (s.state === 'none')
      return `No value from ${pct(s.lo, 0)} to ${pct(s.hi, 0)} gives the price. The closest is ${share(Math.abs(s.reach.max.y - price) < Math.abs(s.reach.min.y - price) ? s.reach.max.y : s.reach.min.y)} a share`;
    return s.why || 'It cannot be calculated with these figures';
  };
  return {
    id: 'reverse_dcf',
    title,
    status: outputs.length ? 'ok' : 'partial',
    entity: ticker,
    says: lead
      ? `With every other assumption held, the model reaches ${share(price)} when ${lead.label.toLowerCase()} is ${say(lead)}.`
      : `No single assumption, changed on its own, brings the model to ${share(price)}.`,
    horizon: `${n} years`,
    assumptions: all,
    inputs: [
      figure('price', price, 'observed', {
        label: 'Share price',
        text: share(price),
        unit: 'USD',
        currency: spec.currency,
        date: spec.market.asOf,
        panels: ['valuation'],
      }),
    ],
    outputs: [
      ...outputs,
      figure('model_value', m.result.perShare, 'hypothetical', {
        label: 'Value a share in the model as it stands',
        text: share(m.result.perShare),
        unit: 'USD',
        currency: spec.currency,
        horizon: `${n} years`,
        assumptions: all.map((a) => a.id),
        panels: ['valuation'],
      }),
    ],
    records: solved.map((s) => ({
      id: s.id,
      label: s.label,
      text: `${say(s)}.`,
      status: STATE[s.state],
      state: s.state,
    })),
    method:
      'The unlevered cash flow model of this answer, run again for each trial value of one assumption while the others stay where they are, until its value a share equals the price.',
    version: VALUATION_VERSION,
    limits: [
      'These are requirements of this model under these assumptions. They do not show what investors expect.',
      'Each line changes one assumption alone. Together they could each change less.',
      ...(m.result.terminal?.shareOfEv >= 0.6
        ? [
            `${pct(m.result.terminal.shareOfEv, 0)} of the value lies after the forecast, so the end assumptions matter most.`,
          ]
        : []),
    ],
    panels: ['valuation'],
  };
}

const grid = (now, steps) => steps.map((d) => now + d);

/** Which pair of assumptions a question is about. */
export function pairOf(question, { deep }) {
  const q = String(question || '').toLowerCase();
  /* Without the model this is said to be missing, not answered with another pair. */
  if (/discount rate|wacc|terminal|cost of capital/.test(q)) return 'rate_terminal';
  if (/free cash flow|\bfcf\b/.test(q)) return 'fcf_multiple';
  if (deep && /margin|revenue|sales/.test(q)) return 'growth_margin';
  if (/earnings|\beps\b|multiple|p\/?e\b/.test(q)) return 'earnings_multiple';
  return deep ? 'rate_terminal' : 'earnings_multiple';
}

export function matrixStudy({ base, valuation, question = '', said = {} }) {
  const title = 'Value across two assumptions';
  const ticker = base?.ticker || valuation?.modelling?.dcf?.snapshot?.spec?.entity?.ticker || null;
  const m = modelOf(valuation);
  const which = pairOf(question, { deep: Boolean(m.spec) });
  if (which === 'rate_terminal' || which === 'growth_margin') return modelMatrix(m, which, ticker);
  const cash = which === 'fcf_multiple';
  const start = cash ? base?.fcf : base?.eps;
  if (!base || !(start > 0) || !(base.shares > 0))
    return none(
      'sensitivity_matrix',
      title,
      cash
        ? 'Free cash flow for a year was not read, or was not positive.'
        : 'Earnings a share for a year were not read, or were a loss.',
      ticker,
    );
  const perShare = cash ? base.fcf / base.shares : base.eps;
  const now = base.price > 0 ? base.price / perShare : null;
  const years = Math.round(Math.min(10, Math.max(1, said.years?.value || 5)));
  const gId = cash ? 'fcf_growth' : 'earnings_growth';
  const mId = cash ? 'cash_multiple' : 'multiple';
  const g = firstOf(
    stated(said, gId),
    assume(gId, 0.08, 'illustrative', {
      basis: 'the middle of the grid, the same for every company',
    }),
  );
  const x = firstOf(
    stated(said, mId),
    now &&
      assume(mId, now, 'history', {
        basis: `today’s, on ${base.period.label}`,
        asOf: base.priceAsOf,
      }),
    assume(mId, 20, 'illustrative', { basis: 'the middle of the grid' }),
  );
  if (!g || !x)
    return none(
      'sensitivity_matrix',
      title,
      'An assumption is outside what can be calculated.',
      ticker,
    );
  const rows = grid(g.value, [-0.08, -0.04, 0, 0.04, 0.08]).filter((v) => v > -0.9);
  const cols = [0.6, 0.8, 1, 1.2, 1.4].map((k) => x.value * k);
  const cells = rows.map((a) =>
    cols.map((b) => {
      const v = perShare * (1 + a) ** years * b;
      return {
        value: v,
        change: base.price > 0 ? v / base.price - 1 : null,
        base: a === g.value && b === x.value,
      };
    }),
  );
  const held = [g.id, x.id, 'years'];
  const at = `year ${years}`;
  const now0 = cells[2]?.[2] || cells.flat().find((c) => c.base);
  return {
    id: 'sensitivity_matrix',
    title: `Share price in ${at}: ${cash ? 'free cash flow' : 'earnings'} growth against the multiple`,
    status: 'ok',
    entity: ticker,
    says: `At ${pct(g.value)} growth a year and ${times(x.value)}, the price in ${at} would be ${share(now0.value)}${ok(now0.change) ? ` (${signed(now0.change)} on ${share(base.price)} now)` : ''}. Across the grid it runs from ${share(cells[0][0].value)} to ${share(cells.at(-1).at(-1).value)}.`,
    horizon: at,
    assumptions: [
      g,
      x,
      stated(said, 'years') || assume('years', years, 'default', { basis: 'a five-year view' }),
    ],
    inputs: [
      figure('start', perShare, 'calculated', {
        label: cash ? 'Free cash flow a share' : 'Earnings a share',
        text: share(perShare),
        unit: 'USD',
        date: base.period.end,
        panels: base.panels,
      }),
      figure('price', base.price, 'calculated', {
        label: 'Share price',
        text: share(base.price),
        unit: 'USD',
        date: base.priceAsOf,
        panels: ['expectations', ...base.panels],
      }),
    ].filter((f) => f.value != null),
    outputs: cells.flat().map((c, i) =>
      figure(`cell_${i}`, c.value, 'hypothetical', {
        text: share(c.value),
        unit: 'USD',
        horizon: at,
        assumptions: held,
        panels: base.panels,
      }),
    ),
    matrix: {
      row: { label: g.label, texts: rows.map((v) => pct(v)) },
      col: { label: x.label, texts: cols.map(times) },
      cells: cells.map((r) =>
        r.map((c) => ({
          ...c,
          text: share(c.value),
          sub: ok(c.change) ? signed(c.change, 0) : null,
        })),
      ),
    },
    method: `${cash ? 'Free cash flow' : 'Earnings'} a share grows at the rate of the row for ${years} years and is then priced at the multiple of the column.`,
    version: VALUATION_VERSION,
    limits: [
      'Not brought back to today’s money, and without dividends.',
      'The number of shares is held still.',
      'Growth and the multiple are treated as unrelated. In practice slower growth usually brings a lower multiple.',
    ],
    panels: [...new Set([...base.panels, 'expectations'])],
  };
}

/** A grid the cash flow model has already run, cell by cell (finmodel/analysis.js), beside the price. */
function modelMatrix(m, which, ticker) {
  const title = 'Value across two assumptions';
  if (!m.spec) return none('sensitivity_matrix', title, m.why, ticker);
  const n = valueOf(m.spec.horizon) ?? 5;
  const s = m.spec;
  const A = s.assumptions;
  const rate = which === 'rate_terminal';
  if (rate && valueOf(A.terminal?.method) !== 'perpetuity')
    return none(
      'sensitivity_matrix',
      title,
      'The model ends on a multiple, so growth after the forecast is not in it.',
      ticker,
    );
  const r0 = rate ? valueOf(A.wacc) : 0;
  const c0 = rate ? valueOf(A.terminal.growth) : 0;
  const rows = grid(r0, rate ? [-0.02, -0.01, 0, 0.01, 0.02] : [-0.04, -0.02, 0, 0.02, 0.04]);
  const cols = grid(c0, rate ? [-0.01, -0.005, 0, 0.005, 0.01] : [-0.04, -0.02, 0, 0.02, 0.04]);
  const shift = (k, d) => perYear(A[k], n).map((v) => v + d);
  const run = (a, b) =>
    runDcf(
      rate
        ? withAssumptions(s, { wacc: a, terminal: { growth: b } })
        : withAssumptions(s, { growth: shift('growth', a), ebitMargin: shift('ebitMargin', b) }),
    );
  const price = s.market.price;
  const cells = rows.map((a, i) =>
    cols.map((b, j) => {
      const res = run(a, b);
      const v = outputOf(res, 'perShare');
      return {
        value: v,
        change: ok(v) ? v / price - 1 : null,
        base: i === 2 && j === 2,
        text: ok(v) ? share(v) : 'n/a',
        sub: ok(v) ? signed(v / price - 1, 0) : null,
        why: ok(v)
          ? null
          : res.issues?.map((x) => x.detail).join(' ') || 'Not a valid combination.',
      };
    }),
  );
  const all = assumptionsOf(s);
  const good = cells.flat().filter((c) => ok(c.value));
  const span = [Math.min(...good.map((c) => c.value)), Math.max(...good.map((c) => c.value))];
  return {
    id: 'sensitivity_matrix',
    title: rate
      ? 'Value a share: discount rate against growth after the forecast'
      : 'Value a share: revenue growth against operating margin',
    status: 'ok',
    entity: ticker,
    says: `The model gives ${share(cells[2][2].value)} a share with its own assumptions, against a price of ${share(price)}. Across this grid it runs from ${share(span[0])} to ${share(span[1])}.`,
    horizon: `${n} years`,
    assumptions: all,
    inputs: [
      figure('price', price, 'observed', {
        label: 'Share price',
        text: share(price),
        unit: 'USD',
        currency: s.currency,
        date: s.market.asOf,
        panels: ['valuation'],
      }),
    ],
    outputs: good.map((c, i) =>
      figure(`cell_${i}`, c.value, 'hypothetical', {
        text: c.text,
        unit: 'USD',
        horizon: `${n} years`,
        assumptions: all.map((a) => a.id),
        panels: ['valuation'],
      }),
    ),
    matrix: {
      row: {
        label: rate ? 'Discount rate' : 'Change in revenue growth',
        texts: rows.map((v) => (rate ? pct(v) : signed(v, 0))),
      },
      col: {
        label: rate ? 'Growth after the forecast' : 'Change in operating margin',
        texts: cols.map((v) => (rate ? pct(v) : signed(v, 0))),
      },
      cells,
    },
    method:
      'Each cell is a full run of the unlevered cash flow model with those two assumptions changed and every other held.',
    version: VALUATION_VERSION,
    limits: [
      'A range of illustrations around the model’s own assumptions. No cell is more likely than another.',
      ...(good.length < 25
        ? [
            'Cells marked n/a are combinations the model cannot value, such as growth close to the discount rate.',
          ]
        : []),
    ],
    panels: ['valuation'],
  };
}

/** What growth in earnings a share would earn the return a buyer wants, at a multiple at the end. */
export function priceStudy(base, said = {}) {
  const title = 'The growth today’s price needs';
  if (!base?.pe) {
    return none(
      'price_growth',
      title,
      base && base.eps <= 0
        ? 'The company reported a loss, so its price has no multiple of earnings to work from.'
        : 'A price and a year of earnings a share were not both read.',
      base?.ticker || null,
    );
  }
  const years = Math.round(Math.min(10, Math.max(1, said.years?.value || 5)));
  const r = firstOf(
    stated(said, 'required_return'),
    assume('required_return', 0.08, 'illustrative', {
      basis: 'a round figure, not a measured cost of capital',
    }),
  );
  const m = firstOf(
    stated(said, 'multiple'),
    assume('multiple', 20, 'illustrative', { basis: 'a round figure, the same for every company' }),
  );
  if (!r || !m)
    return none(
      'price_growth',
      title,
      'An assumption is outside what can be calculated.',
      base.ticker,
    );
  const need = (mult, ret) => ((base.pe * (1 + ret) ** years) / mult) ** (1 / years) - 1;
  const g = need(m.value, r.value);
  const same = need(base.pe, r.value);
  const horizon = `${years} ${years === 1 ? 'year' : 'years'}`;
  const y =
    stated(said, 'years') || assume('years', years, 'default', { basis: 'a five-year view' });
  const held = [r.id, m.id, y.id];
  const past = base.revenueGrowth[0];
  return {
    id: 'price_growth',
    title,
    status: 'ok',
    entity: base.ticker,
    says: `To earn ${pct(r.value)} a year for ${horizon} from ${times(base.pe)} earnings now to ${times(m.value)} then, earnings a share would have to grow ${pct(g)} a year.`,
    horizon,
    assumptions: [r, m, y],
    inputs: [
      figure('pe', base.pe, 'calculated', {
        label: 'Price to earnings now',
        text: times(base.pe),
        unit: 'times',
        date: base.priceAsOf || base.period.end,
        panels: ['expectations', ...base.panels],
      }),
      ...(past
        ? [
            figure('growth', past.value, 'calculated', {
              label: 'Revenue growth last fiscal year',
              text: pct(past.value),
              unit: 'share',
              date: past.end,
              panels: base.panels,
            }),
          ]
        : []),
    ],
    outputs: [
      figure('needed_growth', g, 'hypothetical', {
        label: 'Growth needed in earnings a share, a year',
        text: pct(g),
        unit: 'share',
        horizon,
        assumptions: held,
        panels: ['expectations', ...base.panels],
      }),
      figure('needed_growth_same_multiple', same, 'hypothetical', {
        label: 'If the multiple stays where it is',
        text: pct(same),
        unit: 'share',
        horizon,
        assumptions: [r.id, y.id],
        panels: ['expectations', ...base.panels],
      }),
    ],
    records: [
      {
        id: 'needed',
        label: 'Growth needed in earnings a share',
        text: `${pct(g)} a year for ${horizon}.`,
        status: 'One value found',
        state: 'solved',
      },
      {
        id: 'same',
        label: 'If the multiple stays where it is',
        text: `${pct(same)} a year. That is the return itself, because nothing else changes.`,
        status: 'One value found',
        state: 'solved',
      },
    ],
    method:
      'Price x (1 + return)^years = earnings a share x (1 + growth)^years x multiple at the end, solved for growth.',
    version: VALUATION_VERSION,
    limits: [
      'What the arithmetic needs under these assumptions. It does not show what investors expect.',
      'Dividends are left out, so the growth needed is a little lower for a company that pays them.',
    ],
    panels: ['expectations', ...base.panels],
  };
}
