/**
 * A company by segment (Phase VI-B, Dec 28 2026).
 *
 * Names, figures and the prior year all come from one filing, so a year restated after a reorganisation is
 * compared with its own restated year and no history is stitched together. What the segments do not add up to
 * is shown as its own line. Pure.
 */
import { assume, stated } from './assumptions.js';
import { figure, money, ok, pct, points, signed } from './figures.js';

export const SEGMENTS_VERSION = 'segments-v1';
const DAY = 864e5;
const yearBefore = (a, b) => Math.abs((Date.parse(a) - Date.parse(b)) / DAY - 365) < 12;

/**
 * @param {object[]} facts  of one filing (filings/ixbrl-facts.js)
 * @param {'segment'|'geography'|'product'} kind
 */
export function segmentTable(facts, kind = 'segment') {
  const own = (facts || []).filter((f) => f.kind === kind);
  /* A year if the filing has one, else its quarter. */
  const span = own.some((f) => f.span === 'year' && f.metric === 'revenue') ? 'year' : 'quarter';
  const rows = own.filter((f) => f.span === span);
  const ends = [...new Set(rows.filter((f) => f.metric === 'revenue').map((f) => f.end))]
    .sort()
    .reverse();
  const end = ends[0];
  if (!end) return null;
  const prior = ends.find((e) => yearBefore(end, e)) || null;
  const total = (m, e) =>
    facts.find((f) => f.kind === 'total' && f.metric === m && f.span === span && f.end === e)
      ?.value ?? null;
  const get = (member, m, e) =>
    rows.find((f) => f.member === member && f.metric === m && f.end === e)?.value ?? null;
  const whole = total('revenue', end);
  let members = [
    ...new Set(rows.filter((f) => f.metric === 'revenue' && f.end === end).map((f) => f.member)),
  ];
  let list = members
    .map((member) => {
      const revenue = get(member, 'revenue', end);
      const before = prior ? get(member, 'revenue', prior) : null;
      const income = get(member, 'operating_income', end);
      return {
        member,
        label: rows.find((f) => f.member === member).label,
        revenue,
        before,
        growth: before > 0 ? revenue / before - 1 : null,
        income,
        margin: ok(income) && revenue > 0 ? income / revenue : null,
        share: whole > 0 ? revenue / whole : null,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
  /* A filing can tag a group and its parts on one axis. A member equal to a sum of others is the group. */
  const sum = (xs) => xs.reduce((s, x) => s + x.revenue, 0);
  if (whole > 0 && sum(list) > whole * 1.15) {
    const parts = list.filter((x) => {
      const rest = list.filter((y) => y !== x && y.revenue < x.revenue);
      return !isSum(
        x.revenue,
        rest.map((y) => y.revenue),
      );
    });
    list = sum(parts) <= whole * 1.15 && parts.length > 1 ? parts : [];
    members = list.map((x) => x.member);
  }
  if (list.length < 2) return null;
  const revenue = sum(list);
  const incomes = list.map((x) => x.income);
  const income = incomes.every(ok) ? incomes.reduce((s, v) => s + v, 0) : null;
  const wholeIncome = total('operating_income', end);
  return {
    kind,
    span,
    end,
    prior,
    rows: list,
    total: { revenue: whole, income: wholeIncome },
    /* Corporate costs, eliminations and anything the tags leave out. */
    rest: {
      revenue: ok(whole) ? whole - revenue : null,
      income: ok(wholeIncome) && ok(income) ? wholeIncome - income : null,
    },
    reconciles: ok(whole) ? Math.abs(whole - revenue) <= whole * 0.02 : null,
  };
}
/** Whether some of a few numbers add up to one. */
function isSum(target, xs) {
  const v = xs.slice(0, 10);
  for (let m = 1; m < 1 << v.length; m += 1) {
    let s = 0;
    for (let i = 0; i < v.length; i += 1) if (m & (1 << i)) s += v[i];
    if (Math.abs(s - target) <= target * 0.002) return true;
  }
  return false;
}

/** The segment a question names, by the words of the segment's own filed name. */
export function segmentNamed(question, table) {
  const q = ` ${String(question || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  const plain = (s) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const initials = (s) => (s.match(/\b[A-Z]/g) || []).join('').toLowerCase();
  const hit = (x) => {
    const p = plain(x.label);
    if (q.includes(` ${p} `)) return 3;
    const i = initials(x.label);
    if (i.length > 2 && q.includes(` ${i} `)) return 2;
    const words = p
      .split(' ')
      .filter(
        (w) =>
          w.length > 4 &&
          !['other', 'services', 'products', 'segment', 'international'].includes(w),
      );
    return words.some((w) => q.includes(` ${w} `)) ? 1 : 0;
  };
  const best = (table?.rows || []).map((x) => ({ x, n: hit(x) })).sort((a, b) => b.n - a.n);
  return best[0]?.n && best[0].n > (best[1]?.n || 0) ? best[0].x : null;
}

const KIND = { segment: 'segment', geography: 'region', product: 'product line' };

export function segmentStudy({ facts, ticker, question = '' }) {
  const id = 'segment_results';
  const wantsPlace =
    /\b(?:geograph\w*|regions?|countr\w+|international|china|europe|overseas|abroad)\b/i.test(
      question,
    );
  const wantsProduct = /\bproducts?\b/i.test(question);
  const order = wantsPlace
    ? ['geography', 'segment', 'product']
    : wantsProduct
      ? ['product', 'segment', 'geography']
      : ['segment', 'product', 'geography'];
  let table = null;
  for (const k of order) table ||= segmentTable(facts, k);
  const noun = KIND[table?.kind || order[0]];
  const title = `Results by ${noun}`;
  if (!table)
    return {
      id,
      title,
      status: 'none',
      entity: ticker || null,
      why: facts?.length
        ? 'The latest report tags fewer than two segments. A company with one segment does not have to split its results.'
        : 'The company’s latest report could not be read for its segments.',
    };
  const period = table.span === 'year' ? `fiscal year to ${table.end}` : `quarter to ${table.end}`;
  const F = (k, v, text, unit, name, kind) =>
    figure(k, v, kind, { label: name, text, unit, date: table.end, panels: ['filingFacts'] });
  const outputs = table.rows.flatMap((x, i) =>
    [
      F(`rev_${i}`, x.revenue, money(x.revenue), 'USD', `${x.label}, revenue`, 'observed'),
      ok(x.growth) &&
        F(`growth_${i}`, x.growth, signed(x.growth), 'share', `${x.label}, growth`, 'calculated'),
      ok(x.income) &&
        F(
          `income_${i}`,
          x.income,
          money(x.income),
          'USD',
          `${x.label}, operating income`,
          'observed',
        ),
      ok(x.margin) &&
        F(
          `margin_${i}`,
          x.margin,
          pct(x.margin),
          'share',
          `${x.label}, operating margin`,
          'calculated',
        ),
    ].filter(Boolean),
  );
  const incomes = table.rows.some((x) => ok(x.income));
  const grew = table.rows.some((x) => ok(x.growth));
  const top = table.rows[0];
  const quick = [...table.rows].filter((x) => ok(x.growth)).sort((a, b) => b.growth - a.growth)[0];
  const rest = table.rest;
  const line = (x) => [
    { text: money(x.revenue), value: x.revenue },
    ...(grew ? [{ text: ok(x.growth) ? signed(x.growth) : '' }] : []),
    ...(incomes
      ? [
          { text: ok(x.income) ? money(x.income) : 'not tagged' },
          { text: ok(x.margin) ? pct(x.margin) : '' },
        ]
      : []),
  ];
  return {
    id,
    title: `${title}, ${period}`,
    status: 'ok',
    entity: ticker,
    says: `${top.label} is the largest at ${money(top.revenue)}${ok(top.share) ? `, ${pct(top.share, 0)} of revenue` : ''}.${quick ? ` ${quick.label} grew fastest, at ${signed(quick.growth)}.` : ''}`,
    horizon: period,
    assumptions: [],
    inputs: [],
    outputs,
    table: {
      corner: noun[0].toUpperCase() + noun.slice(1),
      unit: 'As filed',
      columns: [
        { id: 'revenue', label: 'Revenue', kind: 'observed' },
        ...(grew ? [{ id: 'growth', label: 'Growth', kind: 'observed' }] : []),
        ...(incomes
          ? [
              { id: 'income', label: 'Operating income', kind: 'observed' },
              { id: 'margin', label: 'Margin', kind: 'observed' },
            ]
          : []),
      ],
      rows: [
        ...table.rows.slice(0, 10).map((x, i) => ({ id: `s${i}`, label: x.label, cells: line(x) })),
        ...(ok(rest.revenue) &&
        (Math.abs(rest.revenue) > Math.abs(table.total.revenue) * 0.001 || ok(rest.income))
          ? [
              {
                id: 'rest',
                label: 'Corporate and eliminations',
                cells: [
                  { text: money(rest.revenue) },
                  ...(grew ? [{ text: '' }] : []),
                  ...(incomes
                    ? [{ text: ok(rest.income) ? money(rest.income) : '' }, { text: '' }]
                    : []),
                ],
              },
            ]
          : []),
        ...(ok(table.total.revenue)
          ? [
              {
                id: 'total',
                label: 'Company total',
                cells: [
                  { text: money(table.total.revenue) },
                  ...(grew ? [{ text: '' }] : []),
                  ...(incomes
                    ? [
                        { text: ok(table.total.income) ? money(table.total.income) : '' },
                        {
                          text: ok(table.total.income)
                            ? pct(table.total.income / table.total.revenue)
                            : '',
                        },
                      ]
                    : []),
                ],
              },
            ]
          : []),
      ],
    },
    method:
      'Figures and names as the company tagged them in one report. Growth compares two years of that same report.',
    version: SEGMENTS_VERSION,
    limits: [
      'Earlier reports are not joined to this one, because segment definitions change.',
      ...(table.reconciles === false
        ? [
            'The parts do not add up to the company’s revenue within 2%. The difference is shown on its own line.',
          ]
        : []),
      ...(incomes
        ? ['Segment profit follows the company’s own definition, which may leave out some costs.']
        : [`Operating income by ${noun} is not tagged.`]),
      ...(table.rows.length > 10 ? [`${table.rows.length - 10} smaller lines are not shown.`] : []),
    ],
    panels: ['filingFacts'],
  };
}

/** One segment changes, the others and the corporate line stay as filed. */
export function segmentScenarioStudy({ facts, ticker, question = '', said = {} }) {
  const id = 'segment_scenario';
  const title = 'If one segment changes';
  const none = (why) => ({ id, title, status: 'none', why, entity: ticker || null });
  const table = segmentTable(facts, 'segment');
  if (!table || table.span !== 'year')
    return none('A fiscal year of results by segment was not read.');
  if (!ok(table.total.revenue))
    return none('The report has no company total to add the segments up to.');
  const named = segmentNamed(question, table);
  const x = named || table.rows[0];
  const growths = stated(said, 'revenue_growth', { from: x.growth })
    ? [stated(said, 'revenue_growth', { from: x.growth })]
    : [-0.1, 0.1, 0.2].map((v, i) =>
        assume('revenue_growth', v, 'illustrative', {
          as: `segment_growth_${i}`,
          basis: 'the same steps for every segment',
        }),
      );
  const margin = ok(x.margin)
    ? stated(said, 'operating_margin', {
        from: x.margin,
        label: `Operating margin of ${x.label}`,
      }) ||
      assume('operating_margin', x.margin, 'history', {
        label: `Operating margin of ${x.label}`,
        basis: `fiscal year to ${table.end}`,
      })
    : null;
  const flat = assume('others_change', 0, 'default', {
    basis: 'held as filed',
  });
  const g = growths.map((a) => ({ ...a, label: `Growth of ${x.label}` }));
  const withIncome = margin && ok(table.total.income);
  const run = g.map((a) => {
    const revenue = x.revenue * (1 + a.value);
    const total = table.total.revenue + revenue - x.revenue;
    const income = withIncome ? table.total.income + revenue * margin.value - x.income : null;
    return { a, revenue, total, income, margin: ok(income) ? income / total : null };
  });
  const held = (r) => [r.a.id, 'others_change', ...(margin ? [margin.id] : [])];
  const H = (k, v, text, unit, name, r) =>
    figure(k, v, 'hypothetical', {
      label: name,
      text,
      unit,
      horizon: 'one year',
      assumptions: held(r),
      panels: ['filingFacts'],
    });
  const last = run.at(-1);
  const lines = [
    ['segment', `${x.label}, revenue`, x.revenue, (r) => r.revenue, money, 'USD'],
    ['total', 'Company revenue', table.total.revenue, (r) => r.total, money, 'USD'],
    ...(withIncome
      ? [
          ['income', 'Company operating income', table.total.income, (r) => r.income, money, 'USD'],
          [
            'margin',
            'Company operating margin',
            table.total.income / table.total.revenue,
            (r) => r.margin,
            pct,
            'share',
          ],
        ]
      : []),
  ];
  return {
    id,
    title: `If ${x.label} changes and nothing else does`,
    status: 'ok',
    entity: ticker,
    says: `If ${x.label} grew ${signed(last.a.value)}, company revenue would change ${signed(last.total / table.total.revenue - 1)}${withIncome ? ` and operating income ${signed(last.income / table.total.income - 1)}` : ''}.`,
    horizon: 'one year',
    assumptions: [...g, margin, flat].filter(Boolean),
    inputs: lines.map(([k, name, now, , f, unit]) =>
      figure(k, now, k === 'margin' ? 'calculated' : 'observed', {
        label: name,
        text: f(now),
        unit,
        date: table.end,
        panels: ['filingFacts'],
      }),
    ),
    outputs: lines.flatMap(([k, name, , get, f, unit]) =>
      run.map((r, i) => H(`${k}_${i}`, get(r), f(get(r)), unit, name, r)),
    ),
    table: {
      corner: 'After one year',
      columns: [
        { id: 'now', label: 'As filed', kind: 'observed' },
        ...run.map((r, i) => ({
          id: `g${i}`,
          label: `${x.label} ${signed(r.a.value, 0)}`,
          kind: 'hypothetical',
        })),
      ],
      rows: lines.map(([k, name, now, get, f]) => ({
        id: k,
        label: name,
        cells: [{ text: f(now) }, ...run.map((r) => ({ text: f(get(r)), value: get(r) }))],
      })),
    },
    method:
      'Company total as filed, less the segment as filed, plus the segment after its change. Corporate costs and eliminations stay in the total as they were.',
    version: SEGMENTS_VERSION,
    limits: [
      'The other segments would rarely stand still, and shared costs may move with this one.',
      ...(named
        ? []
        : [`The question names no segment that the company reports, so its largest is used.`]),
      ...(withIncome
        ? []
        : ['Operating income by segment is not tagged, so only revenue is carried through.']),
      ...(margin && Math.abs(margin.value - x.margin) > 1e-9
        ? [`Its margin moves ${points(margin.value - x.margin)} from the year filed.`]
        : []),
    ],
    panels: ['filingFacts'],
  };
}
