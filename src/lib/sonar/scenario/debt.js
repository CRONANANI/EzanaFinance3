/**
 * What a company owes, when it falls due, and what refinancing it could cost (Phase VI-B, Dec 28 2026).
 *
 * Every figure is one the company tagged in its latest annual or quarterly report. A year whose repayment is
 * not tagged is missing, never zero. Refinancing reprices only the part that falls due, year by year, and
 * never the whole balance at once. The new rate is the reader's or an illustration: no Treasury yield is
 * turned into a company's borrowing rate. Pure.
 */
import { assume, firstOf, stated } from './assumptions.js';
import { figure, money, ok, pct, points, times } from './figures.js';

export const DEBT_VERSION = 'debt-maturity-v1';
const YEARS = ['due_year_1', 'due_year_2', 'due_year_3', 'due_year_4', 'due_year_5'];

/** The debt figures at the latest balance sheet that has a maturity table, and the flows of that year. */
export function debtProfile(facts) {
  const rows = (facts || []).filter((f) => f.kind === 'debt');
  if (!rows.length) return null;
  const ends = [...new Set(rows.filter((f) => f.span === 'instant').map((f) => f.end))]
    .sort()
    .reverse();
  const withTable = ends.find((e) => rows.some((f) => f.end === e && /^due_/.test(f.metric)));
  const end = withTable || ends[0];
  if (!end) return null;
  const at = (m, e = end) =>
    rows.find((f) => f.metric === m && f.end === e && f.span === 'instant')?.value ?? null;
  /* Debt and cash as they stand now, which may be a later quarter than the table. */
  const latest = (m) => {
    const x = rows
      .filter((f) => f.metric === m && f.span === 'instant')
      .sort((a, b) => b.end.localeCompare(a.end))[0];
    return x ? { value: x.value, end: x.end } : null;
  };
  const flow = (m) =>
    rows
      .filter((f) => f.metric === m && f.span === 'year')
      .sort((a, b) => b.end.localeCompare(a.end))[0]?.value ?? null;
  const due = YEARS.map((k) => at(k));
  /* An interim report gives the rest of this year in place of a first full year. */
  const rest = at('due_remainder');
  if (rest != null) due.unshift(rest);
  const later = at('due_later');
  const known = [...due, later].filter(ok);
  const interest = flow('interest_expense') ?? flow('interest_on_debt') ?? flow('interest_paid');
  const pretax = flow('pretax_income');
  const tax = flow('income_tax');
  const total = latest('total_debt') || latest('long_term_debt');
  return {
    end,
    due,
    later,
    startsPartYear: rest != null,
    scheduled: known.length ? known.reduce((s, v) => s + v, 0) : null,
    complete: due.filter(ok).length >= 5 && ok(later),
    total,
    longTerm: latest('long_term_debt'),
    shortTerm: latest('short_term_debt'),
    paper: latest('commercial_paper'),
    averageRate: at('average_rate') ?? latest('average_rate')?.value ?? null,
    fixed: at('fixed_rate_debt'),
    floating: at('floating_rate_debt'),
    interest: ok(interest) ? Math.abs(interest) : null,
    undrawn: latest('undrawn_credit'),
    cash: latest('cash'),
    taxRate: pretax > 0 && ok(tax) && tax >= 0 && tax / pretax < 0.6 ? tax / pretax : null,
  };
}

const label = (p, i) =>
  p.startsPartYear ? (i ? `Year ${i}` : 'Rest of this year') : `Year ${i + 1}`;
const why = {
  none: 'The company’s latest reports tag no debt or repayment schedule that could be read.',
};

export function debtStudy({ profile: p, base, ticker }) {
  const title = 'What is owed and when it falls due';
  if (!p || (!ok(p.scheduled) && !p.total))
    return { id: 'debt_maturity', title, status: 'none', why: why.none, entity: ticker || null };
  const F = (id, value, text, unit, name, date = p.end, kind = 'observed') =>
    figure(id, value, kind, { label: name, text, unit, date, panels: ['filingFacts'] });
  const one = (id, name, x) =>
    x && ok(x.value) ? F(id, x.value, money(x.value), 'USD', name, x.end) : null;
  const lines = [
    one('total', 'Total debt', p.total),
    one('short', 'Short-term borrowings', p.shortTerm),
    one('paper', 'Commercial paper', p.paper),
    one('cash', 'Cash and equivalents', p.cash),
    one('undrawn', 'Unused credit lines', p.undrawn),
    ok(p.averageRate)
      ? F('rate', p.averageRate, pct(p.averageRate, 2), 'share', 'Average interest rate, as filed')
      : null,
    ok(p.fixed) ? F('fixed', p.fixed, money(p.fixed), 'USD', 'At fixed rates') : null,
    ok(p.floating)
      ? F('floating', p.floating, money(p.floating), 'USD', 'At floating rates')
      : null,
    ok(p.interest)
      ? F('interest', p.interest, money(p.interest), 'USD', 'Interest, last fiscal year')
      : null,
  ].filter(Boolean);
  const slots = [
    ...p.due.map((v, i) => ({ id: `due_${i}`, name: label(p, i), v })),
    { id: 'due_later', name: 'Later', v: p.later },
  ];
  const tagged = slots.filter((s) => ok(s.v));
  const near = p.due.slice(0, 2).filter(ok);
  const nearSum = near.reduce((s, v) => s + v, 0);
  const cover = near.length && p.cash ? p.cash.value / (nearSum || NaN) : null;
  const notTagged = [
    ok(p.averageRate) ? null : 'an average interest rate',
    ok(p.fixed) || ok(p.floating) ? null : 'the split between fixed and floating rates',
    p.undrawn ? null : 'unused credit lines',
  ].filter(Boolean);
  const missing = slots.filter((s) => !ok(s.v)).map((s) => s.name.toLowerCase());
  return {
    id: 'debt_maturity',
    title,
    status: p.complete ? 'ok' : 'partial',
    entity: ticker,
    says: tagged.length
      ? `${near.length ? `${money(nearSum)} falls due in the first ${near.length === 1 ? 'period' : 'two periods'} of the schedule` : 'The first periods are not tagged'}, of ${money(p.scheduled)} scheduled at ${p.end}.${ok(cover) && Number.isFinite(cover) ? ` Cash of ${money(p.cash.value)} is ${times(cover)} that.` : ''}`
      : `Debt was ${money(p.total.value)} at ${p.total.end}. No repayment schedule is tagged.`,
    horizon: 'as filed',
    assumptions: [],
    inputs: lines,
    outputs: tagged.map((s) => F(s.id, s.v, money(s.v), 'USD', `Due: ${s.name.toLowerCase()}`)),
    ...(tagged.length > 1
      ? {
          bars: {
            unit: `principal due, from ${p.end}`,
            noun: 'periods',
            note: 'Repayments of principal as the company filed them.',
            rows: tagged.map((s) => ({
              key: s.id,
              label: s.name,
              value: s.v,
              text: money(s.v),
              title: s.name,
              on: true,
            })),
          },
        }
      : {}),
    records: lines.map((f) => ({
      id: f.id,
      label: f.label,
      text: `${f.text}, ${f.date}.`,
      status: 'As filed',
      state: 'observed',
    })),
    method:
      'Figures tagged by the company in its annual or quarterly report. Total scheduled is the sum of the tagged years.',
    version: DEBT_VERSION,
    limits: [
      'Principal only. Interest, leases and purchase commitments are not in the schedule.',
      ...(missing.length ? [`Not tagged, so not known: ${missing.join(', ')}.`] : []),
      ...(notTagged.length ? [`The filing does not tag ${notTagged.join(', ')}.`] : []),
      ...(p.total && base?.period?.end && p.end < base.period.end
        ? [`The schedule is from ${p.end}, before the latest results.`]
        : []),
    ],
    panels: ['filingFacts'],
  };
}

/**
 * Added interest a year as each year's repayments are borrowed again at another rate.
 * @returns {number[]} one value a period, cumulative
 */
export function refinance(due, from, to) {
  let sum = 0;
  return due.map((v) => {
    sum += (ok(v) ? v : 0) * (to - from);
    return sum;
  });
}

export function refinancingStudy({ profile: p, base, ticker, said = {} }) {
  const id = 'refinancing';
  const title = 'Interest if debt is refinanced as it falls due';
  const none = (w) => ({ id, title, status: 'none', why: w, entity: ticker || null });
  if (!p || p.due.filter(ok).length < 2)
    return none(
      'The company’s reports tag no repayment schedule for the next years, so it is not known how much would be refinanced and when.',
    );
  const debt = p.total?.value;
  const old = firstOf(
    ok(p.averageRate) &&
      assume('interest_rate', p.averageRate, 'history', {
        as: 'rate_now',
        label: 'Borrowing rate on today’s debt, disclosed',
        basis: 'average rate as filed',
        asOf: p.end,
      }),
    ok(p.interest) &&
      debt > 0 &&
      assume('interest_rate', p.interest / debt, 'history', {
        as: 'rate_now',
        label: 'Effective rate on today’s debt, estimated',
        basis: 'last year’s interest over total debt, which is an approximation',
        asOf: p.end,
      }),
  );
  const yours = stated(said, 'interest_rate', {
    from: old?.value,
    as: 'rate_new',
    label: 'Interest rate on new debt',
  });
  if (!old)
    return none(
      'Neither an average rate nor a year of interest is tagged, so there is no rate today to compare a new one with.',
    );
  const n = Math.min(5, p.due.length);
  const due = p.due.slice(0, n);
  const rates = yours
    ? [yours]
    : [0.01, 0.02, 0.03]
        .map((d, i) =>
          assume('interest_rate', old.value + d, 'illustrative', {
            as: `rate_new_${i}`,
            label: 'Interest rate on new debt',
            basis: `${points(d, 0).replace('+', '')} above today’s`,
          }),
        )
        .filter(Boolean);
  if (!rates.length) return none('The new rate is outside what can be calculated.');
  const runs = rates.map((r) => ({ r, added: refinance(due, old.value, r.value) }));
  const ebit = base?.operatingIncome;
  const last = runs.map((x) => x.added.at(-1));
  const top = runs.length > 1 ? runs[1] : runs[0];
  const horizon = p.startsPartYear ? `${n - 1} years after this one` : `${n} years`;
  const H = (k, v, text, unit, name, r) =>
    figure(k, v, 'hypothetical', {
      label: name,
      text,
      unit,
      horizon,
      assumptions: [old.id, r.id, 'refinanced_share'],
      panels: ['filingFacts', ...(k.startsWith('cover') ? base.panels : [])],
    });
  const all = assume('refinanced_share', 1, 'default', {
    basis: 'all of it, when it falls due and not before',
  });
  const coverage = runs.map((x, i) =>
    ebit > 0 && ok(p.interest) && p.interest + last[i] > 0 ? ebit / (p.interest + last[i]) : null,
  );
  const money2 = (v) => `${v > 0 ? '+' : ''}${money(v)}`;
  return {
    id,
    title,
    status: 'ok',
    entity: ticker,
    says: `If the ${money(due.filter(ok).reduce((s, v) => s + v, 0))} falling due over the schedule is borrowed again at ${pct(top.r.value, 2)} in place of ${pct(old.value, 2)}, yearly interest changes by ${money2(top.added.at(-1))} once all of it has been replaced${ok(top.added[0]) ? `, and by ${money2(top.added[0])} for the first part` : ''}.`,
    horizon,
    assumptions: [old, ...rates, all],
    inputs: due
      .map((v, i) =>
        ok(v)
          ? figure(`due_${i}`, v, 'observed', {
              label: `Due: ${label(p, i).toLowerCase()}`,
              text: money(v),
              unit: 'USD',
              date: p.end,
              panels: ['filingFacts'],
            })
          : null,
      )
      .filter(Boolean),
    outputs: [
      ...runs.flatMap((x, i) =>
        x.added.map((v, j) =>
          H(`added_${i}_${j}`, v, money2(v), 'USD', 'Added interest a year', x.r),
        ),
      ),
      ...coverage
        .map((v, i) =>
          ok(v)
            ? H(`cover_${i}`, v, times(v), 'times', 'Operating income over interest', runs[i].r)
            : null,
        )
        .filter(Boolean),
    ],
    table: {
      corner: 'Added interest a year, by the end of',
      columns: [
        { id: 'due', label: 'Falls due', kind: 'observed' },
        ...runs.map((x, i) => ({
          id: `r${i}`,
          label: `At ${pct(x.r.value, 2)}`,
          kind: 'hypothetical',
        })),
      ],
      rows: [
        ...due.map((v, i) => ({
          id: `y${i}`,
          label: label(p, i),
          cells: [
            { text: ok(v) ? money(v) : 'not tagged' },
            ...runs.map((x) => ({ text: money2(x.added[i]), value: x.added[i] })),
          ],
        })),
        ...(coverage.some(ok)
          ? [
              {
                id: 'cover',
                label: 'Operating income over interest',
                cells: [
                  { text: ok(p.interest) && p.interest > 0 ? times(ebit / p.interest) : '' },
                  ...coverage.map((v) => ({ text: ok(v) ? times(v) : 'n/a', value: v })),
                ],
              },
            ]
          : []),
      ],
    },
    method:
      'Each period: principal due x (new rate - today’s rate), added to the periods before. Debt that is not due keeps its rate. Coverage is last year’s operating income over last year’s interest plus the added interest.',
    version: DEBT_VERSION,
    limits: [
      'The new rate is an assumption. It is not a quote, and it is not worked out from Treasury yields.',
      'One rate is used for all of today’s debt. The bonds that fall due first may cost less or more than the average.',
      ...(due.some((v) => !ok(v))
        ? ['A year that is not tagged counts as nothing due, so the total can be too low.']
        : []),
      ...(ok(p.floating)
        ? []
        : [
            'Floating-rate debt is not split out in the filing. It would reprice before it falls due.',
          ]),
      ...(ebit > 0 ? ['Operating income is held at last year’s.'] : []),
    ],
    panels: ['filingFacts', ...(coverage.some(ok) ? base.panels : [])],
  };
}
