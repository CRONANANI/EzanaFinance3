/**
 * The group studies in the shape every forward study has (scenario/figures.js checkStudy), so the plan limits, the
 * writer's rules, the dashboards and saved answers treat them alike (Phase VII-B, Dec 29 2026).
 *
 * Each names the companies it rests on and the ones it could not read. A group with too few of them is described
 * as those companies and never by the industry's name. Pure.
 */
import { figure, ok } from '../scenario/figures.js';
import { dependencyText, oneSentence, some } from './words.js';
import { TIES, sharedDependencies } from './dependencies.js';
import { discover, FINDING_KINDS } from './discovery.js';
import { divergences } from './divergence.js';
import { planStudy, runStudy } from '../signals/execution.js';
import {
  BASIC_MEASURES,
  FIGURE_WORDS,
  LEAST_COMPANIES,
  MEASURE,
  groupStatistic,
  pairOf,
  ranked,
} from './measures.js';

export const GROUP_STUDY_VERSION = 'group-study-v1';
const none = (id, title, u, why) => ({ id, title, status: 'none', entity: u?.label || null, why });
const uniq = (xs) => [...new Set(xs.filter(Boolean))];
const NOT_READ = {
  universeContracts: 'federal contracts',
  universePositions: 'institutional holdings',
  universeCongress: 'congressional trades',
};
/* What a group study always has to say: who is missing, and that years do not end together. */
function coverage(u, records, panels, read) {
  const out = [...u.limits];
  const gone = records.filter((r) => !r.now);
  if (gone.length)
    out.push(
      `No recent yearly results for ${gone.length} of ${records.length}: ${some(gone.map((r) => r.ticker))}.`,
    );
  const ends = records
    .map((r) => r.end)
    .filter(Boolean)
    .sort();
  if (ends.length > 1 && Date.parse(ends.at(-1)) - Date.parse(ends[0]) > 45 * 864e5)
    out.push(`Fiscal years end between ${ends[0]} and ${ends.at(-1)}.`);
  for (const [p, name] of Object.entries(NOT_READ))
    if (panels.includes(p)) {
      if (read?.[p]?.why) out.push(`${read[p].why}.`);
      if (read?.[p]?.limit) out.push(read[p].limit);
      else if (
        !read?.[p]?.why &&
        !records.some(
          (r) =>
            r[
              {
                universeContracts: 'contracts',
                universePositions: 'positions',
                universeCongress: 'congress',
              }[p]
            ],
        )
      )
        out.push(`No ${name} are on record for these companies.`);
    }
  return out;
}
const outputOf = (id, v, m, x) =>
  figure(id, v, 'calculated', {
    unit: m.unit === 'count' ? 'count' : 'share',
    text: m.text(v),
    ...x,
  });

function pick(asked, base = BASIC_MEASURES, most = 6) {
  const own = (asked || []).filter((id) => MEASURE[id]);
  return uniq(own.length ? (own.length < 3 ? [...own, ...base] : own) : base).slice(0, most);
}

/** Companies side by side: one line a figure, one column a company. */
export function comparisonStudy({ universe: u, records, measures = [], read = {} }) {
  const id = 'universe_comparison';
  const title = 'Companies side by side';
  const have = records.filter((r) => r.now).slice(0, 8);
  if (have.length < 2)
    return none(id, title, u, 'Fewer than two of the companies have recent yearly results.');
  const lines = pick(measures).map((m) => MEASURE[m]);
  const rows = lines
    .map((m) => ({ m, v: have.map((r) => m.get(r)) }))
    .filter((x) => x.v.filter(ok).length > 1);
  if (!rows.length) return none(id, title, u, 'No figure is on file for two of the companies.');
  const panels = uniq(rows.map((x) => x.m.panel));
  const [lead] = rows;
  const order = have
    .map((r, i) => ({ r, v: lead.v[i] }))
    .filter((x) => ok(x.v))
    .sort((a, b) => b.v - a.v);
  const empty = rows.flatMap(({ m, v }) =>
    v
      .map((x, i) => (ok(x) ? null : `${have[i].ticker} (${m.label.toLowerCase()})`))
      .filter(Boolean),
  );
  return {
    id,
    title,
    status: empty.length || have.length < records.length ? 'partial' : 'ok',
    entity: have.map((r) => r.ticker).join(', '),
    says: `${lead.m.label}: ${order.map((x) => `${x.r.ticker} ${lead.m.text(x.v)}`).join(', ')}.`,
    assumptions: [],
    inputs: [],
    outputs: rows.flatMap(({ m, v }) =>
      v
        .map((x, i) =>
          ok(x)
            ? outputOf(`${m.id}_${have[i].ticker}`, x, m, {
                label: `${m.label}, ${have[i].ticker}`,
                date: have[i].end,
                panels: [m.panel],
              })
            : null,
        )
        .filter(Boolean),
    ),
    table: {
      corner: 'Last fiscal year',
      unit: 'As reported',
      columns: have.map((r) => ({ id: r.ticker, label: r.ticker, kind: 'calculated' })),
      rows: [
        ...rows.map(({ m, v }) => ({
          id: m.id,
          label: m.label,
          cells: v.map((x) => ({
            value: ok(x) ? x : null,
            text: ok(x) ? m.text(x) : 'n/a',
            why: ok(x) ? null : 'not on file',
          })),
        })),
        { id: 'end', label: 'Year ended', cells: have.map((r) => ({ text: r.end })) },
      ],
    },
    method: `${rows.map(({ m }) => `${m.label}: ${m.says}`).join('. ')}.`,
    version: GROUP_STUDY_VERSION,
    limits: [
      ...coverage(u, records, panels, read),
      ...(empty.length ? [`Not on file: ${some(empty)}.`] : []),
      'Business mix and accounting choices differ, so the order is not a judgement of quality.',
    ],
    panels,
  };
}

/** The group as a whole, and its order on one figure if the question asked for one. */
export function statisticsStudies({
  universe: u,
  records,
  measures = [],
  rank = null,
  lowest = false,
  /* A market the same question asks about (universe/ask.js besideMarket). */
  beside = null,
  read = {},
}) {
  const apart = beside
    ? [
        `How much each company gains or loses when the price of ${beside} moves is not measured. These are its reported results and not its exposure.`,
      ]
    : [];
  const id = 'universe_statistics';
  const title = `${u.label}: the group as a whole`;
  const lines = pick(measures).map((m) => ({
    m: MEASURE[m],
    s: groupStatistic(m, records, { eligible: u.eligible }),
  }));
  const use = lines.filter((x) => x.s.enough);
  if (!use.length)
    return [
      none(
        id,
        title,
        u,
        `Fewer than ${LEAST_COMPANIES} companies have these figures, so they say nothing about the group.`,
      ),
    ];
  const panels = uniq(use.map((x) => x.m.panel));
  const narrow = use.filter((x) => !x.s.wide);
  const [a] = use;
  const who = narrow.includes(a) ? `the ${a.s.companies} companies read` : u.label.toLowerCase();
  const stat = {
    id,
    title,
    status: narrow.length || u.cut ? 'partial' : 'ok',
    entity: u.label,
    says: `${a.m.label} at the middle company of ${who} is ${a.m.text(a.s.middle)}${a.s.together == null ? '' : `, and ${a.m.text(a.s.together)} for all of them added together`} (${a.s.companies} of ${u.eligible} companies).`,
    assumptions: [],
    inputs: [],
    outputs: use.flatMap(({ m, s }) => [
      outputOf(`${m.id}_middle`, s.middle, m, {
        label: `${m.label}, middle company`,
        panels: [m.panel],
      }),
      ...(s.together == null
        ? []
        : [
            outputOf(`${m.id}_together`, s.together, m, {
              label: `${m.label}, all together`,
              panels: [m.panel],
            }),
          ]),
    ]),
    table: {
      corner: 'Last fiscal year',
      unit: 'Calculated',
      columns: [
        { id: 'middle', label: 'Middle company', kind: 'calculated' },
        { id: 'together', label: 'All together', kind: 'calculated' },
        { id: 'half', label: 'Middle half', kind: 'calculated' },
        { id: 'n', label: 'Companies', kind: 'calculated' },
      ],
      rows: use.map(({ m, s }) => ({
        id: m.id,
        label: m.label,
        cells: [
          { value: s.middle, text: m.text(s.middle) },
          {
            value: s.together,
            text: s.together == null ? 'n/a' : m.text(s.together),
            why: s.together == null ? 'cannot be added up' : null,
          },
          { value: null, text: `${m.text(s.low)} to ${m.text(s.high)}` },
          { value: s.companies, text: `${s.companies} of ${u.eligible}` },
        ],
      })),
    },
    notes: [
      ...apart,
      'The middle company counts each one once. All together adds them up, so large companies lead.',
    ],
    method: `${use.map(({ m }) => `${m.label}: ${m.says}`).join('. ')}. All together divides the sums, over companies that have both figures.`,
    version: GROUP_STUDY_VERSION,
    limits: [
      ...(narrow.length
        ? [
            `${some(narrow.map((x) => x.m.label.toLowerCase()))}: under half of the group, so it describes those companies and not the ${u.kind === 'sector' ? 'sector' : 'group'}.`,
          ]
        : []),
      ...coverage(u, records, panels, read),
      'No market values are stored for a group, so nothing is weighted by them.',
    ],
    panels,
  };
  if (!rank) return [stat];
  const m = MEASURE[rank];
  const r = ranked(rank, records, { lowest });
  if (r.rows.length < 3) return [stat];
  return [
    {
      id: 'universe_order',
      title: `${u.label} by ${m.label.toLowerCase()}`,
      status: 'partial',
      entity: u.label,
      says: `${lowest ? 'Lowest' : 'Highest'} ${m.label.toLowerCase()}: ${r.rows
        .slice(0, 3)
        .map((x) => `${x.r.ticker} ${m.text(x.v)}`)
        .join(', ')}. ${r.of} companies have this figure.`,
      assumptions: [],
      inputs: [],
      outputs: r.rows.map((x) =>
        outputOf(`${m.id}_${x.r.ticker}`, x.v, m, {
          label: `${m.label}, ${x.r.ticker}`,
          date: x.r.end,
          panels: [m.panel],
        }),
      ),
      table: {
        corner: 'Company',
        unit: 'Calculated',
        columns: [
          { id: 'v', label: m.label, kind: 'calculated' },
          { id: 'end', label: 'Year ended', kind: 'calculated' },
        ],
        rows: r.rows.map((x) => ({
          id: x.r.ticker,
          label: x.r.ticker,
          cells: [
            { value: x.v, text: m.text(x.v) },
            { value: null, text: x.r.end || 'n/a' },
          ],
        })),
      },
      method: `Ordered by one figure only. ${m.label}: ${m.says}.`,
      version: GROUP_STUDY_VERSION,
      ...(apart.length ? { notes: apart } : {}),
      limits: [
        ...apart,
        'The order is of this figure and nothing else. It is not a list of better investments.',
        ...(r.small
          ? [
              `${r.small} companies with under $50 million of revenue a year before are left out, because small bases make large percentages.`,
            ]
          : []),
        ...coverage(u, records, [m.panel], read),
      ],
      panels: [m.panel],
    },
    stat,
  ];
}

/** Whether two figures go together over the companies, in one year, by a plan fixed before the figures are read. */
export function relationshipStudy({ universe: u, records, measures = [], read = {} }) {
  const id = 'universe_relationship';
  const pair = pairOf(measures);
  if (!pair)
    return none(id, 'Whether two figures go together', u, 'Two different figures are needed.');
  const [a, b] = pair.map((x) => MEASURE[x]);
  const title = `${a.label} beside ${b.label.toLowerCase()}`;
  const plan = planStudy({
    id,
    method: 'rank',
    hypothesis: `${a.label} and ${b.label.toLowerCase()} go together across companies.`,
    universe: { label: u.label, criteria: u.criteria, historical: u.historical },
    known: 'The newest yearly report of each company',
    benchmark: 'No order at all',
    sample: 'Every company read with both figures',
    coverage: 10,
    tests: [{ id: 'order', x: a.id, y: b.id }],
  });
  const rows = records.map((r) => ({ ticker: r.ticker, [a.id]: a.get(r), [b.id]: b.get(r) }));
  const [t] = runStudy(plan, { rows }).results;
  if (!t.enough)
    return none(id, title, u, t.why || `${t.n} companies have both figures, and 10 are needed.`);
  const way =
    Math.abs(t.value) < 0.1 || !t.stands
      ? 'do not clearly go together'
      : t.value > 0
        ? 'tend to be high together'
        : 'tend to go opposite ways';
  const panels = uniq([a.panel, b.panel]);
  return {
    id,
    title,
    status: 'ok',
    entity: u.label,
    says: `Across ${t.n} companies, ${a.label.toLowerCase()} and ${b.label.toLowerCase()} ${way} (rank correlation ${t.value.toFixed(2)}).`,
    assumptions: [],
    inputs: [],
    outputs: [
      figure('order', t.value, 'estimated', {
        unit: 'ratio',
        text: t.value.toFixed(2),
        label: `${title}, rank correlation`,
        panels,
      }),
    ],
    records: [
      {
        id: 'order',
        label: 'Rank correlation',
        text: `${t.value.toFixed(2)}, from -1 (opposite) to 1 (the same order)`,
        status: null,
      },
      ...(t.interval
        ? [
            {
              id: 'range',
              label: 'Likely range',
              text: `${t.interval[0].toFixed(2)} to ${t.interval[1].toFixed(2)}`,
              status: null,
            },
          ]
        : []),
      {
        id: 'n',
        label: 'Companies with both figures',
        text: `${t.n} of ${u.eligible}`,
        status: null,
      },
    ],
    method: `Companies are put in order of each figure, and the two orders are compared. One test was planned and one was made. ${a.label}: ${a.says}. ${b.label}: ${b.says}.`,
    version: GROUP_STUDY_VERSION,
    limits: [
      'One year of companies listed today. It describes them. It is not a cause and predicts nothing.',
      'Size and line of business can move both figures.',
      ...coverage(u, records, panels, read),
    ],
    panels,
  };
}

/** Figures that moved apart, what narrows them down, and what stays open. */
export function divergenceStudy({ universe: u, records, question = '', read = {}, focus = null }) {
  const id = 'financial_divergence';
  const title = 'Figures that moved apart';
  const own = focus ? records.filter((r) => r.ticker === focus) : records;
  const words = FIGURE_WORDS.filter(([, re]) => re.test(question)).map(([w]) => w);
  const d = divergences(own, { words });
  const ran = d.tested.filter((t) => t.companies);
  if (!ran.length)
    return none(id, title, u, 'The figures to compare are not on file for two years in a row.');
  const panels = uniq(['universe', ...d.found.flatMap((f) => f.panels)]);
  const seen = d.found.slice(0, 6);
  return {
    id,
    title,
    status: 'ok',
    entity: focus || u.label,
    says: seen.length
      ? `${seen[0].ticker}: ${seen[0].text}.${d.found.length > 1 ? ` ${d.found.length} in all, among ${own.filter((r) => r.now).length} companies.` : ''}`
      : `None found. ${ran.map((t) => `${t.label} was looked for in ${t.companies} ${t.companies === 1 ? 'company' : 'companies'}`).join('. ')}.`,
    assumptions: [],
    inputs: [],
    outputs: [],
    records: seen.length
      ? seen.map((f) => ({
          id: `${f.pair}_${f.ticker}`,
          label: `${f.ticker}: ${f.label.toLowerCase()}`,
          text: `${f.text}, ${f.period.from} to ${f.period.to}. ${f.narrows || `Could be: ${f.others.join('; ').toLowerCase()}.`}`,
          status: f.narrows ? 'Partly located' : 'Unexplained',
        }))
      : ran.map((t) => ({
          id: t.id,
          label: t.label,
          text: `Not found. The line is ${t.line}.`,
          status: `${t.companies} read`,
        })),
    method: `Two figures of one company over the same two fiscal years. ${ran.map((t) => `${t.label}: ${t.line}`).join('. ')}.`,
    version: GROUP_STUDY_VERSION,
    limits: [
      'It shows that two figures moved apart, not why, and not that a price is wrong.',
      ...coverage(u, own, panels, read),
    ],
    panels,
  };
}

/** What several companies depend on, with the kind of evidence for each. */
export function dependencyStudy({ universe: u, records, read = {} }) {
  const id = 'shared_dependencies';
  const title = 'What several of them depend on';
  const s = sharedDependencies(records);
  const looked = `Looked at federal commitments of ${s.checked.contracts} and customer and export statements of ${s.checked.filings} of ${s.checked.companies} companies`;
  if (!s.checked.contracts && !s.checked.filings)
    return none(
      id,
      title,
      u,
      'Neither federal commitments nor customer statements are on file for these companies.',
    );
  if (!s.rows.length)
    return none(
      id,
      title,
      u,
      `${looked}. No dependency is on record for two of them. Being in one industry is not one.`,
    );
  const panels = uniq(s.rows.flatMap((f) => f.panels));
  return {
    id,
    title,
    status: 'partial',
    entity: u.label,
    says: `${s.rows[0].label}: ${dependencyText(s.rows[0])}.${s.overlap.length ? ` ${some(s.overlap)} ${s.overlap.length === 1 ? 'is' : 'are'} in more than one, so the groups overlap.` : ''}`,
    assumptions: [],
    inputs: [],
    outputs: [],
    records: s.rows.slice(0, 8).map((f) => ({
      id: f.id,
      label: f.label,
      text: `${dependencyText(f)}. ${f.mechanism}${f.companies[0].share == null && f.companies[0].scale == null ? ` ${f.companies[0].ticker}: “${oneSentence(f.companies[0].text, 150)}”` : ''}`,
      status: TIES[f.tie],
    })),
    method: `${looked}. An agency is listed when its commitments equal at least 5% of a company’s revenue, a screening rule and not proof of dependence. A filing counts by what it says.`,
    version: GROUP_STUDY_VERSION,
    limits: [
      `The groups overlap. ${s.once.length} different companies are in at least one, and the groups are not added up.`,
      'Suppliers, subcontracts and customers that filings do not name are unknown.',
      'Shared rates, currencies and commodity prices are measured for a portfolio, not here.',
      ...coverage(u, records, panels, read),
    ],
    panels,
  };
}

/** What to look into next. Every one is a question for the reader to ask. */
export function discoveryStudy({ universe: u, records, focus = null, question = '', read = {} }) {
  const id = 'research_discovery';
  const title = focus ? `Worth a closer look at ${focus}` : 'Worth a closer look';
  const words = FIGURE_WORDS.filter(([, re]) => re.test(question)).map(([w]) => w);
  const d = discover(records, { focus, words });
  const looked = `Compared ${d.looked.companies} companies on results${records.some((r) => r.contracts) ? ', federal commitments' : ''}${records.some((r) => r.positions) ? ', manager positions' : ''}${records.some((r) => r.disclosures.length) ? ' and customer and export statements' : ''}`;
  if (!d.looked.companies)
    return none(id, title, u, 'No recent yearly results are on file to compare.');
  if (!d.findings.length)
    return none(
      id,
      title,
      u,
      `${looked}. Nothing crossed the line set for it. That is not a sign that nothing is there.`,
    );
  const panels = uniq(['universe', ...d.findings.flatMap((f) => f.panels)]);
  return {
    id,
    title,
    status: 'ok',
    entity: focus || u.label,
    says: `${d.findings[0].entities.slice(0, 3).join(', ')}: ${d.findings[0].theme.toLowerCase()}. ${d.findings[0].observed}.`,
    assumptions: [],
    inputs: [],
    outputs: [],
    findings: d.findings,
    records: d.findings.map((f) => ({
      id: f.id,
      label: `${some(f.entities, 4)}: ${f.theme}`,
      text: `${f.observed} (${f.period}). ${f.mechanism} Not known: ${f.missing.toLowerCase()}. Ask: “${f.next}”`,
      status: FINDING_KINDS[f.kind],
    })),
    notes: d.more ? [`${d.more} more crossed a line and are not shown.`] : [],
    method: `${looked}. Each is a comparison that crossed a line set beforehand: ${uniq(
      d.findings.map((f) => f.basis.replace(/^Both lines crossed: /, '')),
    )
      .slice(0, 3)
      .join('; ')}.`,
    version: GROUP_STUDY_VERSION,
    limits: [
      'These are things to look into. None is a reason to buy or sell, and no order of merit is given.',
      ...coverage(u, records, panels, read),
    ],
    panels,
  };
}

/** The rule for being in the group, and what was read of it. */
export function coverageStudy({ universe: u, records, read = {} }) {
  const n = records.length;
  const count = (k) => records.filter((r) => (Array.isArray(r[k]) ? r[k].length : r[k])).length;
  const row = (id, label, text) => ({ id, label, text, status: null });
  const panels = uniq([
    'universe',
    ...['universeContracts', 'universePositions', 'universeCongress'].filter(
      (p) => read[p]?.asked && !read[p].why,
    ),
  ]);
  return {
    id: 'universe_coverage',
    title: 'Which companies this is about',
    status: u.cut || count('now') < n ? 'partial' : 'ok',
    entity: u.label,
    says: `${u.label}: ${count('now')} of ${u.eligible} companies have results that could be used.`,
    assumptions: [],
    inputs: [],
    outputs: [],
    records: [
      row('rule', 'In the group', u.criteria),
      row('source', 'From', `${u.source}, read ${u.observedOn}`),
      row('results', 'Yearly results', `${count('now')} of ${n} read`),
      ...(read.universeContracts?.asked
        ? [
            row(
              'contracts',
              'Federal commitments',
              read.universeContracts.why || `${count('contracts')} of ${n} have any`,
            ),
          ]
        : []),
      ...(read.universePositions?.asked
        ? [
            row(
              'positions',
              'Manager positions',
              read.universePositions.why || `${count('positions')} of ${n} read`,
            ),
          ]
        : []),
      ...(read.universeCongress?.asked
        ? [
            row(
              'congress',
              'Congressional trades',
              read.universeCongress.why || `${count('congress')} of ${n} have any`,
            ),
          ]
        : []),
    ],
    method:
      'Membership is today’s. A company without a figure is left out of that figure only, and is never counted as zero.',
    version: GROUP_STUDY_VERSION,
    limits: u.limits.length ? u.limits : ['Only the companies named in the question.'],
    panels,
  };
}
