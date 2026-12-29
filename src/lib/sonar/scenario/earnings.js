/**
 * Earnings scenarios (Phase VI, Dec 28 2026): revenue, operating income, net income, earnings a share,
 * free cash flow and a conditional share price, each year of a short forecast, for several sets of
 * assumptions beside one another.
 *
 *   revenue(t)           last year's reported revenue x (1 + growth)^t
 *   operating income(t)  revenue(t) x margin(t); the margin moves in equal steps to its last value
 *   net income(t)        operating income(t) x the share of it that reached net income last year
 *   shares(t)            today's shares x (1 + change)^t
 *   free cash flow(t)    revenue(t) x (last year's free cash flow margin + the after-tax change in margin)
 *   share price          earnings a share in the last year x the multiple. Not discounted, no dividends
 *
 * No set is given a likelihood. The middle one is not "the expected one". Pure.
 */
import { assume, firstOf, stated } from './assumptions.js';
import { guidedGrowth } from './guided.js';
import { figure, money, ok, pct, points, share, signed, times } from './figures.js';

export const EARNINGS_VERSION = 'earnings-scenario-v1';
const DAY = 864e5;

/** One set of assumptions run through the equations. */
export function project(base, a, years) {
  const rows = [];
  for (let t = 1; t <= years; t += 1) {
    const revenue = base.revenue * (1 + a.growth) ** t;
    const margin = base.margin + ((a.margin - base.margin) * t) / years;
    const operatingIncome = revenue * margin;
    const netIncome = ok(a.belowLine) ? operatingIncome * a.belowLine : null;
    const shares = ok(base.shares) ? base.shares * (1 + a.shareChange) ** t : null;
    const eps = ok(netIncome) && shares > 0 ? netIncome / shares : null;
    const fcf =
      ok(base.fcf) && ok(a.belowLine)
        ? revenue * (base.fcf / base.revenue + (margin - base.margin) * a.belowLine)
        : null;
    rows.push({ year: t, revenue, margin, operatingIncome, netIncome, shares, eps, fcf });
  }
  const last = rows.at(-1);
  const price = last.eps > 0 && ok(a.multiple) ? last.eps * a.multiple : null;
  return {
    rows,
    price,
    change: ok(price) && base.price > 0 ? price / base.price - 1 : null,
    epsGrowth: last.eps > 0 && base.eps > 0 ? (last.eps / base.eps) ** (1 / years) - 1 : null,
  };
}

/** Analysts' revenue for the fiscal year after the last one reported, as a growth rate. */
export function estimateGrowth(base) {
  const e = base.estimates?.find((x) => {
    const d = (new Date(x.fiscalYearEnd) - new Date(base.lastYear?.periodEnd)) / DAY;
    return d > 340 && d < 400;
  });
  return e && base.lastYear?.revenue > 0
    ? {
        value: e.revenueAvg / base.lastYear.revenue - 1,
        end: e.fiscalYearEnd,
        analysts: e.analysts,
      }
    : null;
}
export function belowLine(base) {
  if (!(base.operatingIncome > 0) || !ok(base.netIncome)) return null;
  return assume('below_operating_line', base.netIncome / base.operatingIncome, 'history', {
    basis: `net income over operating income, ${base.period.label}`,
  });
}

/** Growth and margin that carry on as they are: where the middle set starts. */
export function centre(base, said = {}) {
  const est = estimateGrowth(base);
  const past = base.revenueGrowth[0];
  /* The company's own outlook comes before analysts' estimates of it. */
  const own = guidedGrowth(base.guidance, base);
  const growth = firstOf(
    own &&
      assume('revenue_growth', own.value, 'guidance', {
        basis: `middle of the company’s own outlook for ${own.period}, ${own.text}`,
        asOf: own.publishedAt,
      }),
    est &&
      assume('revenue_growth', est.value, 'estimate', {
        basis: `consensus revenue for the fiscal year ending ${est.end}${est.analysts ? `, ${est.analysts} analysts` : ''}, over the year before`,
        asOf: base.estimatesAsOf,
      }),
    past &&
      assume('revenue_growth', past.value, 'history', {
        basis: `growth in the fiscal year ended ${past.end}`,
      }),
    assume('revenue_growth', 0, 'illustrative', { basis: 'no growth, because none could be read' }),
  );
  return {
    growth: stated(said, 'revenue_growth', { from: growth.value }) || growth,
    plain: growth,
    margin: assume('operating_margin', base.margin, 'history', { basis: base.period.label }),
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** How far the two outer sets stand from the middle one: a stated rule, the same for every company. */
export const spread = (growth, margin) => ({
  growth: clamp(Math.abs(growth) / 2, 0.03, 0.15),
  margin: clamp(Math.abs(margin) * 0.1, 0.01, 0.05),
});

/**
 * @param {object} base   base.js
 * @param {object} said   assumptions.js readAssumptions()
 * @returns {object} a study (figures.js)
 */
export function earningsStudy(base, said = {}) {
  const none = (why) => ({
    id: 'earnings_scenarios',
    title: 'Earnings under different assumptions',
    status: 'none',
    why,
    entity: base?.ticker || null,
  });
  if (!base || !(base.revenue > 0)) return none('A year of reported revenue was not read.');
  if (!(base.operatingIncome > 0))
    return none(
      'The company reported an operating loss. Without a positive margin to start from, earnings cannot be carried forward.',
    );
  const years = Math.round(clamp(said.years?.value || 3, 1, 5));
  const below = belowLine(base);
  const c = centre(base, said);
  const margin = stated(said, 'operating_margin', { from: base.margin }) || c.margin;
  const shareChange =
    stated(said, 'share_change') ||
    assume('share_change', 0, 'default', { basis: 'the number of shares is held still' });
  const today =
    base.pe &&
    assume('multiple', base.pe, 'history', {
      basis: `market value over net income, ${base.period.label}`,
      asOf: base.priceAsOf,
    });
  const multiple = stated(said, 'multiple') || today || null;
  const asked = said.revenue_growth || said.operating_margin || said.multiple || said.share_change;
  const w = spread(c.growth.value, base.margin);
  /* A reader's own case is set beside the case where nothing changes. Otherwise three sets show a range. */
  const sets = asked
    ? [
        { id: 'as_now', label: 'As now', growth: c.plain, margin: c.margin, multiple: today },
        { id: 'yours', label: 'Your case', growth: c.growth, margin, multiple },
      ]
    : [
        ['bear', 'Bear', -1, 0.8],
        ['base', 'Base', 0, 1],
        ['bull', 'Bull', 1, 1.1],
      ].map(([id, label, k, m]) => ({
        id,
        label,
        growth: k
          ? assume('revenue_growth', c.growth.value + k * w.growth, 'illustrative', {
              as: `revenue_growth_${id}`,
              basis: `${points(w.growth).replace('+', '')} ${k < 0 ? 'below' : 'above'} the middle set`,
            })
          : c.growth,
        margin: k
          ? assume('operating_margin', base.margin + k * w.margin, 'illustrative', {
              as: `operating_margin_${id}`,
              basis: `${points(w.margin).replace('+', '')} ${k < 0 ? 'below' : 'above'} last year’s`,
            })
          : c.margin,
        multiple:
          today && m !== 1
            ? assume('multiple', base.pe * m, 'illustrative', {
                as: `multiple_${id}`,
                basis: `${Math.round(m * 100)}% of today’s`,
              })
            : today,
      }));
  /* Each assumption names the set it belongs to. */
  for (const s of sets)
    for (const k of ['growth', 'margin', 'multiple'])
      if (s[k]) s[k] = { ...s[k], label: `${s[k].label}, ${s.label.toLowerCase()}` };
  if (sets.some((s) => !s.growth || !s.margin))
    return none('One of the assumptions is outside what can be calculated.');
  /* Two values of one kind need two names. */
  if (asked)
    for (const k of ['growth', 'margin', 'multiple'])
      if (sets[0][k] && sets[1][k] && sets[0][k].value !== sets[1][k].value)
        sets[1][k] = { ...sets[1][k], id: `${sets[1][k].of}_yours` };
  const run = sets.map((s) => ({
    ...s,
    out: project(
      base,
      {
        growth: s.growth.value,
        margin: s.margin.value,
        belowLine: below?.value,
        shareChange: shareChange.value,
        multiple: s.multiple?.value,
      },
      years,
    ),
  }));
  const horizon = `year ${years}`;
  const ids = (s) =>
    [s.growth, s.margin, below, shareChange, s.multiple].filter(Boolean).map((a) => a.id);
  const H = (s, id, value, text, unit, label) =>
    figure(`${id}_${s.id}`, value, 'hypothetical', {
      text,
      unit,
      label,
      horizon,
      scenario: s.id,
      currency: unit === 'USD' ? 'USD' : null,
      assumptions: ids(s),
      panels: base.panels,
    });
  const last = (s) => s.out.rows.at(-1);
  const rowsOf = [
    [
      'revenue',
      'Revenue',
      (s) => [last(s).revenue, money(last(s).revenue), 'USD'],
      [base.revenue, money(base.revenue)],
    ],
    [
      'operating_income',
      'Operating income',
      (s) => [last(s).operatingIncome, money(last(s).operatingIncome), 'USD'],
      [base.operatingIncome, money(base.operatingIncome)],
    ],
    [
      'margin',
      'Operating margin',
      (s) => [last(s).margin, pct(last(s).margin), 'share'],
      [base.margin, pct(base.margin)],
    ],
    [
      'net_income',
      'Net income',
      (s) => [last(s).netIncome, money(last(s).netIncome), 'USD'],
      [base.netIncome, money(base.netIncome)],
    ],
    [
      'eps',
      'Earnings a share',
      (s) => [last(s).eps, share(last(s).eps), 'USD'],
      [base.eps, share(base.eps)],
    ],
    [
      'fcf',
      'Free cash flow',
      (s) => [last(s).fcf, money(last(s).fcf), 'USD'],
      [base.fcf, money(base.fcf)],
    ],
    [
      'price',
      'Share price at that multiple',
      (s) => [s.out.price, share(s.out.price), 'USD'],
      [base.price, share(base.price)],
    ],
    [
      'change',
      'Against the price now',
      (s) => [s.out.change, signed(s.out.change), 'share'],
      [null, ''],
    ],
  ].filter(([, , get]) => run.some((s) => ok(get(s)[0])));
  const outputs = rowsOf.flatMap(([id, label, get]) =>
    run.map((s) => {
      const [v, t, unit] = get(s);
      return H(s, id, v, t, unit, label);
    }),
  );
  const observed = rowsOf
    .filter(([id]) => id !== 'change')
    .map(([id, label, , [v, t]]) =>
      figure(
        id,
        v,
        ['revenue', 'operating_income', 'net_income'].includes(id) ? 'observed' : 'calculated',
        {
          text: t,
          label,
          unit: id === 'margin' ? 'share' : 'USD',
          date: id === 'price' ? base.priceAsOf : base.period.end,
          panels: id === 'price' ? ['expectations', ...base.panels] : base.panels,
        },
      ),
    );
  const [lo, hi] = [run[0], run.at(-1)];
  const says = asked
    ? `In your case earnings a share would be ${share(last(hi).eps)} in ${horizon}, against ${share(last(lo).eps)} if growth and margin carried on as they are and ${share(base.eps)} now.`
    : `Earnings a share in ${horizon} would run from ${share(last(lo).eps)} in the bear set to ${share(last(hi).eps)} in the bull set, against ${share(base.eps)} now.`;
  return {
    id: 'earnings_scenarios',
    title: `Earnings in ${horizon} under ${asked ? 'your assumptions' : 'three sets of assumptions'}`,
    status: base.eps && below ? 'ok' : 'partial',
    entity: base.ticker,
    says:
      base.eps && below
        ? says
        : `Revenue in ${horizon} would run from ${money(last(lo).revenue)} to ${money(last(hi).revenue)}.`,
    horizon,
    assumptions: [
      ...run.flatMap((s) => [s.growth, s.margin, s.multiple]),
      below,
      shareChange,
    ].filter((a, i, all) => a && all.findIndex((b) => b?.id === a.id) === i),
    inputs: observed.filter((f) => f.value != null),
    outputs,
    table: {
      corner: `In ${horizon}`,
      columns: [
        { id: 'now', label: 'Reported now', kind: 'observed' },
        ...run.map((s) => ({ id: s.id, label: s.label, kind: 'hypothetical' })),
      ],
      rows: rowsOf.map(([id, label, get, now]) => ({
        id,
        label,
        cells: [{ text: now[1] }, ...run.map((s) => ({ text: get(s)[1], value: get(s)[0] }))],
      })),
    },
    path: run.map((s) => ({
      id: s.id,
      label: s.label,
      eps: [base.eps, ...s.out.rows.map((r) => r.eps)],
      revenue: [base.revenue, ...s.out.rows.map((r) => r.revenue)],
    })),
    method:
      'Revenue grows at the stated rate, the margin moves in equal steps to its last value, and the same share of operating income reaches net income as last year. The price is earnings a share in the last year times the multiple.',
    version: EARNINGS_VERSION,
    limits: [
      'No set is given a likelihood, and the middle one is not a forecast.',
      'The price at the end is not brought back to today’s money and leaves out dividends.',
      ...(base.basis === 'fiscal_year'
        ? [`Figures start from the ${base.period.label}, because four quarters were not all filed.`]
        : []),
      ...(below ? [] : ['Net income could not be carried forward from operating income.']),
      ...(last(hi).margin > 0.6
        ? ['An operating margin above 60% is rare, and holding it is an assumption in itself.']
        : []),
    ],
    panels: [
      ...base.panels,
      ...(base.estimates?.length || base.price ? ['expectations'] : []),
      ...(c.plain.origin === 'guidance' ? ['guidance'] : []),
    ],
  };
}
