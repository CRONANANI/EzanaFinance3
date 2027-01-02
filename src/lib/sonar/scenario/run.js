/**
 * The forward-looking part of one answer (Phase VI, Dec 28 2026).
 *
 *   ask.js decides what the question wants. This runs it on the panels the run has already read, checks
 *   every study, and turns the result into a panel, evidence and instructions for the writer.
 *
 * Each study names the sources it rests on, worked out from its panels, so a plan limit reaches every
 * scenario, table and matrix wherever the answer is kept or shown. No model is called for a figure. Pure.
 */
import { sourcesOfPanels } from '../reasoning/assess.js';
import { MODES } from './ask.js';
import { allocationStudy } from './allocation.js';
import { refused } from './assumptions.js';
import { baseOf } from './base.js';
import { breakEvenStudy } from './breakeven.js';
import { earningsStudy } from './earnings.js';
import { KIND_LABEL, SCENARIO_VERSION, checkStudy } from './figures.js';
import { matrixStudy, modelOf, priceStudy, reverseStudy } from './valuation.js';
import { valuationStudies } from './valuation-case.js';
import { crossFigures, crossStudy } from '../cross/study.js';
import { THEMES } from '../cross/themes.js';
import { compareStudy } from './compare.js';
import { debtProfile, debtStudy, refinancingStudy } from './debt.js';
import { guidanceStudy } from './guided.js';
import { returnsStudy } from './returns.js';
import { segmentScenarioStudy, segmentStudy } from './segments.js';
import { rollingStudy, sensitivityStudy, stabilityStudy } from './sensitivity.js';
import { thesisStudy } from './thesis.js';
import { NO_SIGNAL, validatedSignals } from '../signals/registry.js';
import { UNIVERSE_ASKS } from '../universe/ask.js';
import {
  comparisonStudy,
  coverageStudy,
  dependencyStudy,
  discoveryStudy,
  divergenceStudy,
  relationshipStudy,
  statisticsStudies,
} from '../universe/studies.js';
import { quarterStudy, valuationStudy } from '../universe/quarters.js';
import { shockReferences, shockStudies } from '../commodity/studies.js';

export const FORWARD_SOURCE = 'scenario_step';

const RUN = {
  reverse_dcf: ({ valuation, base, ticker, ask }) => {
    const m = modelOf(valuation);
    if (m.spec) return [reverseStudy(valuation, { ticker, asks: ask.reverse })];
    /* Earnings alone answer a part of it. What the fuller model would add is said beside it. */
    const price = priceStudy(base, ask.said);
    return price.status === 'none'
      ? [reverseStudy(valuation, { ticker }), price]
      : [{ ...price, limits: [...price.limits, m.why] }];
  },
  valuation_case: ({ worth, base, ticker, question }) =>
    valuationStudies({ ...(worth || {}), base, ticker, question }),
  commodity_shocks: ({ shocks, shocksLeftOut, now }) =>
    shocks
      ? shockStudies({ ...shocks, now })
      : [
          {
            id: 'shock_lines',
            title: 'Prices before and after past events',
            status: 'none',
            why: shocksLeftOut
              ? 'The sources chosen for this answer leave out public price statistics.'
              : 'The stored prices did not answer in time.',
          },
        ],
  sensitivity_matrix: ({ base, valuation, question, ask }) => [
    matrixStudy({ base, valuation, question, said: ask.said }),
  ],
  earnings_scenarios: ({ base, ask }) => [earningsStudy(base, ask.said)],
  break_even: ({ base, question, ask }) => [breakEvenStudy(base, { question, said: ask.said })],
  capital_allocation: ({ base, question, ask }) => [
    allocationStudy(base, { question, said: ask.said }),
  ],
  thesis_conditions: ({ base, question }) => [thesisStudy(base, { question })],
  factor_sensitivity: ({ factors, ticker, ask }) => [
    sensitivityStudy(factors, { ticker, asked: ask.factors }),
    ...(factors?.stability
      ? [
          stabilityStudy(factors, { ticker, asked: ask.factors }),
          rollingStudy(factors, { ticker, asked: ask.factors }),
        ].filter(Boolean)
      : []),
  ],
  guidance_history: ({ base, panels, ticker }) => [
    guidanceStudy({ guidance: panels?.guidance, panels, base, ticker }),
  ],
  debt_schedule: ({ base, panels, ticker, question, ask }) => {
    const profile = debtProfile(panels?.filingFacts?.facts);
    const cost = /\b(?:refinanc\w*|roll\w* over|rates?|interest|cost\w*|higher|if)\b/i.test(
      question,
    );
    return [
      debtStudy({ profile, base, ticker }),
      ...(cost ? [refinancingStudy({ profile, base, ticker, said: ask.said })] : []),
    ];
  },
  segments: ({ panels, ticker, question, ask }) => {
    const facts = panels?.filingFacts?.facts;
    const change =
      Object.keys(ask.said).length || /\b(?:if|scenario|suppos\w+|assum\w+)\b/i.test(question);
    return [
      segmentStudy({ facts, ticker, question }),
      ...(change ? [segmentScenarioStudy({ facts, ticker, question, said: ask.said })] : []),
    ];
  },
  conditional_return: ({ base, question, ask }) => [
    returnsStudy(base, { said: ask.said, question }),
  ],
  compare_companies: ({ base, others, question, ask }) => [
    compareStudy([base, ...others.read.map((o) => baseOf(o.panels, o))].filter(Boolean), {
      question,
      said: ask.said,
      dropped: others.dropped,
    }),
  ],
};

/* Each link between datasets: what the records say about it, then its figures where they hold any. */
for (const { id } of THEMES)
  RUN[id] = ({ panels, ticker, question, now, readiness }) =>
    [
      crossStudy(id, { panels, ticker, question, now, readiness }),
      crossFigures(id, { panels, ticker, question }),
    ].filter(Boolean);

/* A group of companies: read in batches (universe/read.js), so no company's own panels are needed. */
const GROUP = {
  universe_comparison: (g) => [comparisonStudy(g)],
  /* A list of a few companies is not a group with a middle: each has its own column. */
  universe_statistics: (g) =>
    g.records.filter((r) => r.now).length <= 8 && !['industry', 'sector'].includes(g.universe.kind)
      ? [comparisonStudy(g)]
      : statisticsStudies(g),
  universe_quarters: (g) => [quarterStudy(g)],
  universe_valuation: (g) => [valuationStudy(g)],
  universe_relationship: (g) => [relationshipStudy(g)],
  financial_divergence: (g) => [divergenceStudy(g)],
  shared_dependencies: (g) => [dependencyStudy(g)],
  research_discovery: (g) => [discoveryStudy(g)],
};
for (const [id, make] of Object.entries(GROUP))
  RUN[id] = ({ group, question }) =>
    group?.records
      ? make({ ...group, question })
      : [
          {
            id,
            title: UNIVERSE_ASKS[id],
            status: 'none',
            why: `${group?.why || 'The companies could not be read in time'}.`,
          },
        ];

/**
 * @param {object} ask  ask.js forwardAsk()
 * @param {{ panels, valuation, factors, ticker, name, question }} q
 *   `factors`: engine/sensitivity-panel.js, only when it was asked for
 *   `others`: the other companies of a comparison, each with its own panels (engine/compare-panels.js)
 * @returns {object|null} the `forward` panel
 */
export function runForward(
  ask,
  {
    panels,
    valuation = null,
    /* valuation/fetch.js readValuation(), for the methods of valuation-case.js */
    worth = null,
    factors = null,
    others = { read: [], dropped: [] },
    readiness = [],
    now = new Date(),
    group = null,
    /* commodity/read.js readShocks(), with the question it was read for */
    shocks = null,
    shocksLeftOut = false,
    ticker,
    name = null,
    question = '',
  },
) {
  if (!ask) return null;
  const base = baseOf(panels, { ticker, name });
  const problems = [];
  const studies = [];
  for (const id of ask.asks) {
    let got = [];
    try {
      got = RUN[id]({
        base,
        panels,
        valuation,
        worth,
        factors,
        others,
        readiness,
        now,
        group,
        shocks,
        shocksLeftOut,
        ticker,
        question,
        ask,
      });
    } catch {
      problems.push(`${id}: failed`);
      continue;
    }
    for (const s of got) {
      const bad = checkStudy(s);
      if (bad.length) {
        problems.push(...bad.map((b) => `${s?.id || id}: ${b}`));
        continue;
      }
      if (!studies.some((x) => x.id === s.id))
        studies.push({ ...s, sources: sourcesOfPanels(s.panels, panels) });
    }
  }
  /* Two methods can answer the same thing. The one the question named stays, unless it found nothing. */
  for (const [named, own] of [
    ['reverse_dcf', 'valuation_needs'],
    ['sensitivity_matrix', 'valuation_grid'],
  ]) {
    const a = studies.findIndex((s) => s.id === named);
    const b = studies.findIndex((s) => s.id === own);
    if (a >= 0 && b >= 0) studies.splice(studies[a].status === 'none' ? a : b, 1);
  }
  /* Which companies an answer about a group is about, after what it says of them. */
  if (group?.records && studies.some((s) => GROUP[s.id] && s.status !== 'none')) {
    const s = coverageStudy(group);
    if (!checkStudy(s).length) studies.push({ ...s, sources: sourcesOfPanels(s.panels, panels) });
  }
  if (!studies.length && !problems.length) return null;
  const used = new Set(studies.flatMap((s) => (s.assumptions || []).map((a) => a.of)));
  return {
    version: SCENARIO_VERSION,
    modes: ask.modes,
    modeLabels: ask.modes.map((m) => MODES[m]),
    forecast: Boolean(ask.forecast),
    ticker,
    studies,
    /* A study that broke a rule is left out and said to be, never shown with a wrong figure. */
    left: problems.length ? ['One calculation did not pass its checks and is left out.'] : [],
    refused: refused(ask.said, used),
    problems: problems.slice(0, 8),
    /* How much of a group was read. A private list is only that, with no count and no name. */
    group: group?.universe ? groupOutcome(group) : null,
    references: shocks ? shockReferences({ ask: shocks.ask, now }) : [],
    signals: ask.forecast ? { validated: validatedSignals().length, text: NO_SIGNAL } : null,
  };
}

const groupOutcome = ({ universe: u, records, read }) => ({
  kind: u.scope === 'public' ? u.kind : 'private_list',
  read: u.scope === 'public' ? records.filter((r) => r.now).length : null,
  eligible: u.scope === 'public' ? u.eligible : null,
  unread: Object.entries(read || {})
    .filter(([, v]) => v.why)
    .map(([k]) => k),
});

const done = (f) => (f?.studies || []).filter((s) => s.status !== 'none');

/** The studies as evidence. Each says that it is calculated, on what, and what it leaves out. */
export function forwardItems(f) {
  return [...done(f).map(itemOf), ...(f?.references || []).map(referenceItem)];
}
/** A public source behind a dated event, cited as itself and not as a calculation. */
const referenceItem = (r) => ({
  category: 'historical',
  reliability: 0.85,
  kind: 'article',
  title: `${r.title} (${r.publisher})`,
  text: r.text,
  url: r.url,
  date: r.date,
  entities: [],
  data: null,
  restsOn: [],
});
function itemOf(s) {
  const by = (k) => (s.outputs || []).filter((o) => o.kind === k && o.value != null);
  const table = s.table
    ? s.table.rows
        .map(
          (r) =>
            `${r.label}: ${r.cells.map((c, i) => `${s.table.columns[i].label} ${c.text || 'n/a'}`).join(', ')}.`,
        )
        .join(' ')
    : null;
  const kinds = ['estimated', 'hypothetical']
    .filter((k) => by(k).length)
    .map((k) => KIND_LABEL[k].toLowerCase());
  return {
    category: 'calculated',
    reliability: 0.9,
    kind: 'aggregate',
    title: `${s.title}${s.entity ? ` (${s.entity})` : ''}`,
    text: [
      s.says,
      s.facts
        ? `${s.facts.map((x) => `${x.label} ${x.text}${x.sub ? ` (${x.sub})` : ''}`).join('; ')}.`
        : null,
      s.bars && ['valuation_range', 'shock_commodities', 'shock_correlation'].includes(s.id)
        ? `${s.bars.rows.map((x) => `${x.label} ${x.text}`).join('; ')}.`
        : null,
      kinds.length ? `These figures are ${kinds.join(' and ')}.` : null,
      table,
      s.records
        ? s.records.map((r) => `${r.label}: ${r.text}${r.status ? ` [${r.status}]` : ''}`).join(' ')
        : null,
      s.links
        ? [
            `How it could work: ${s.links.mechanism.join(', then ').toLowerCase()}.`,
            ...s.links.evidence.map(
              (o) =>
                `[${o.relationLabel}] ${o.label ? `${o.label}: ` : ''}${o.text}${o.limit ? ` (${o.limit})` : ''}`,
            ),
            `Other explanations: ${s.links.alternatives.join('; ').toLowerCase()}.`,
            `What would settle it: ${s.links.settles}`,
          ].join(' ')
        : null,
      s.assumptions?.length
        ? `Assumptions: ${s.assumptions.map((a) => `${a.label} ${a.text} (${a.originLabel.toLowerCase()})`).join('; ')}.`
        : null,
      `Method: ${s.method}`,
      `Limits: ${s.limits.join(' ')}`,
    ]
      .filter(Boolean)
      .join(' '),
    entities: s.entity ? [s.entity] : [],
    data: { metric: 'scenario', id: s.id, version: s.version },
    restsOn: s.sources,
  };
}

/** What the writer is held to when an answer looks forward. */
export function forwardLines(f) {
  if (!f) return [];
  const ran = done(f);
  const not = f.studies.filter((s) => s.status === 'none');
  const out = [];
  const past = ran.filter((s) => s.id.startsWith('shock_'));
  /* What markets did is on record. Nothing in it is assumed, so the rules for scenarios do not apply. */
  if (ran.length > past.length) {
    out.push(
      'Code has worked out the scenario figures in the evidence. Use them as they are and work out no others. Say what follows from which assumption, and say that it is hypothetical.',
      'Give no scenario a probability or call it likely. Do not write that the market expects or believes a solved figure: write what the price would need under the stated assumptions.',
      'Name the one or two assumptions the result depends on most. Keep reported results, analysts’ estimates and hypothetical figures apart in your wording.',
    );
    const own = ran.flatMap((s) => s.assumptions || []).filter((a) => a.origin === 'user');
    if (own.length)
      out.push(
        `The reader gave these, so keep them: ${own.map((a) => `${a.label} ${a.text}`).join('; ')}.`,
      );
  }
  if (past.length)
    out.push(
      'Answer the general question from the measured history in the evidence, in this order: the direct answer, the two or three cases that show it with their dates, a case that went the other way, then what decides the difference. Use the figures as they are and work out no others.',
      'Say that prices rose or fell after an event, never that the event caused it, and never that wars always raise prices. The cases were chosen and are not a sample, so give no odds and no forecast.',
      'Keep two things apart: how far a market moved in one case, and how closely it moves with another month by month. Say so when a market moved far and the link is weak. Keep each benchmark by its name.',
      'Do not write that the question could not be verified or that an event is unconfirmed. No event had to be confirmed for it. Name what has no data only beside the point it concerns.',
    );
  if (ran.some((s) => s.id.startsWith('valuation_')))
    out.push(
      'Answer whether it looks highly or lowly valued on these figures, conditionally: open with the market value beside the cases, then the multiple beside the peers, then what the price would need, then what supports the price and what speaks against it. Do not say that it cannot be assessed. Do not say to buy or sell.',
      'The cases are Ezana’s illustrations. Name them as cases and never as the value, a target or a forecast. Do not call revenue from one quarter times four a year’s revenue.',
    );
  if (ran.some((s) => s.id === 'thesis_conditions'))
    out.push(
      ran.find((s) => s.id === 'thesis_conditions').yours
        ? 'Keep each condition’s status as given. Lead with one that fails, if any does.'
        : 'The reader gave no thesis conditions. Present these as suggestions and never as the reader’s view.',
    );
  if (ran.some((s) => s.id === 'capital_allocation'))
    out.push(
      'An accounting effect on earnings a share is not value created for owners. Say so, and do not name a best use.',
    );
  const has = (id) => ran.some((s) => s.id === id);
  if (has('guidance_history'))
    out.push(
      'Guidance is what the company said it expects. Keep it apart from analysts’ estimates and from results, and give the date it was published.',
    );
  if (has('conditional_return'))
    out.push(
      'A price in a later year is not what the shares are worth today, and a price return is not a total return. Name which one each figure is.',
    );
  if (has('refinancing'))
    out.push(
      'The new borrowing rate is an assumption. Do not present it as what the company will pay.',
    );
  const links = ran.filter((s) => s.links);
  if (links.length)
    out.push(
      `Answer the question first, then the mechanism, then what supports it, what speaks against it and what else could explain it. Keep each record’s relation as given. The conclusion the records allow: ${links.map((s) => s.links.conclusion).join(' ')} Do not go beyond it, and do not count sources as strength.`,
      'Records near each other in time, or that moved together, are not cause and effect. Say what would settle it, and keep what is on record, what was calculated and what is assumed apart.',
    );
  if (ran.some((s) => s.id === 'cross_congress'))
    out.push(
      'Never suggest that a member of Congress knew, intended or did anything wrong. Returns are from the disclosure date and are not what the member earned.',
    );
  if (ran.some((s) => GROUP[s.id] || s.id === 'universe_order')) {
    out.push(
      'Answer about the group and not company by company: the main conclusion, how the companies differ, what they share, what speaks against it, and what was not read. Name how many companies the figures rest on, and never speak for a whole industry when only part of it was read.',
      'A federal commitment is not revenue, a manager who is missing has not sold, and a shared dependency is not an expected loss. Groups that overlap are not added up.',
    );
    if (has('financial_divergence'))
      out.push(
        'Say what moved apart, then what could explain it. Keep it unexplained where the evidence says so, and do not say that the market is wrong.',
      );
    if (has('universe_valuation'))
      out.push(
        'Give the multiples with the date of the price. Do not call a company cheap, expensive or mispriced: say what the multiple is set against and what would explain the difference.',
      );
    if (has('universe_quarters'))
      out.push(
        'Compare each quarter with the same quarter a year before. Do not multiply one quarter into a year.',
      );
    if (has('research_discovery'))
      out.push(
        'Present each finding as something to look into, with its question. Do not score them or call one an opportunity.',
      );
  }
  if (has('company_comparison'))
    out.push(
      'Say how the companies differ under the same assumptions. Do not name a winner or a best investment.',
    );
  if (f.forecast)
    out.push(
      `The question asks for a forecast. Say plainly that Sonar does not make one. ${NO_SIGNAL}`,
    );
  for (const s of not.slice(0, 2))
    out.push(`Tell the reader what could not be calculated: ${s.title.toLowerCase()}. ${s.why}`);
  for (const r of f.refused.slice(0, 2)) out.push(`Tell the reader: ${r}`);
  return out;
}

/** Ids and states only, for the stored plan and the learning record. */
export const forwardOutcome = (f) =>
  f
    ? {
        modes: f.modes,
        studies: f.studies.map((s) => ({ id: s.id, status: s.status, version: s.version || null })),
        refused: f.refused.length,
        failed: f.problems.length,
      }
    : null;
