/**
 * The analysis step between reading and writing (Phase V, Dec 28 2026).
 *
 *   assess    relationships, explanations and gaps, from the panels a run has. Called after each
 *             round of research, so the last call sees everything
 *   settle    the finished record: those, the timeline and how far each objective was answered.
 *             It travels as the run's `reasoning` panel
 *   items     the measured relationships and tested explanations, as evidence for the writer
 *   lines     what the writer must do with them
 *
 * A simple question gets nothing here: with no relationship to calculate and no explanation to
 * test, the record is null and the answer is what it was. Pure, no model call.
 */
import { holdBack } from '../readiness/state.js';
import { RESEARCH_CAPABILITY } from '../capabilities/research-capabilities.js';
import { PANEL_SOURCE } from '../presentation/panel-source.js';
import { completenessOf, disclosures } from './completeness.js';
import { findGaps } from './gaps.js';
import { HYPOTHESIS_STATUS, aboutOf, relationsFor, testHypotheses } from './hypotheses.js';
import { relate, relationshipItem } from './relationships.js';
import { timelineOf, wantsTimeline } from './timeline.js';

export const REASONING_VERSION = 'reasoning-v1';
export const REASONING_SOURCE = 'analysis_step';

/** Which sources a set of panels rests on. A price panel can hold filings, so it names both. */
export function sourcesOfPanels(panels, all = {}) {
  const out = new Set();
  for (const p of panels || []) {
    if (p === 'catalysts') {
      out.add('price_performance');
      if ((all.catalysts?.sources || []).some((s) => s.kind === 'filing'))
        out.add('corporate_events');
    } else if (PANEL_SOURCE[p]) out.add(PANEL_SOURCE[p]);
    else out.add(`panel:${p}`);
  }
  return [...out];
}

export function assess({
  question,
  objectives,
  capabilities = [],
  panels,
  ticker,
  companies = [],
  premises = [],
  pending = [],
  readiness = [],
}) {
  const q = { objectives, ticker, question };
  /* A change over time is not worked out where one end of it is not whole (readiness/state.js). */
  const first = holdBack(relate(panels, { ...q, capabilities }), readiness);
  const about = aboutOf({ question, objectives, relations: first, panels });
  const relations = holdBack(
    relate(panels, { ...q, capabilities, also: relationsFor(about) }),
    readiness,
  );
  const hypotheses = testHypotheses(about, { panels, relations });
  const gaps = findGaps({
    objectives,
    capabilities,
    relations,
    hypotheses,
    panels,
    companies,
    premises,
    pending,
  });
  return { relations, hypotheses, gaps };
}

/** @returns {object|null} the record the answer, the board and the stored run carry */
export function settle(
  found,
  { question, objectives, capabilities, panels, parts, outcomes, depth, rounds },
) {
  const caps = capabilities.map((id) => RESEARCH_CAPABILITY[id]).filter(Boolean);
  const completeness = completenessOf({
    parts,
    outcomes,
    relations: found.relations,
    hypotheses: found.hypotheses,
    capabilities: caps,
    depth,
  });
  const entries = timelineOf(panels);
  const measured = found.relations.filter((r) => r.status === 'measured').slice(0, 5);
  const src = (ps) => sourcesOfPanels(ps, panels);
  const record = {
    version: REASONING_VERSION,
    relationships: measured.map((r) => ({ ...r, sources: src(r.panels) })),
    hypotheses: found.hypotheses.map((h) => ({
      ...h,
      statusLabel: HYPOTHESIS_STATUS[h.status],
      sources: src([...h.supporting, ...h.against].flatMap((f) => f.panels || [])),
    })),
    timeline: wantsTimeline({ question, objectives, entries }) ? entries : [],
    completeness,
    disclosures: disclosures(completeness),
    gaps: found.gaps
      .map(({ kind, label, about, detail }) => ({ kind, label, about, detail }))
      .slice(0, 6),
    rounds,
  };
  return record.relationships.length ||
    record.hypotheses.length ||
    record.timeline.length ||
    record.disclosures.length ||
    rounds.length
    ? record
    : null;
}

/** Evidence for the writer. Each names the sources it rests on, so a plan limit reaches it later. */
export function reasoningItems(record, ticker) {
  if (!record) return [];
  return [
    ...record.relationships
      .slice(0, 4)
      .map((r) => ({ ...relationshipItem(r, ticker), restsOn: r.sources })),
    ...record.hypotheses
      .filter((h) => h.status !== 'unresolved')
      .slice(0, 4)
      .map((h) => ({
        category: 'calculated',
        reliability: 0.85,
        kind: 'aggregate',
        title: `Possible explanation: ${h.hypothesis.toLowerCase()}`,
        text: [
          `${h.statusLabel}. ${h.mechanism}`,
          h.assumptions.length ? `It assumes: ${h.assumptions.join('; ').toLowerCase()}.` : null,
          h.supporting.length
            ? `For it: ${h.supporting.map((f) => `${f.text}${f.grade === 'indirect' ? ' (indirect)' : ''}`).join(' ')}`
            : null,
          h.against.length ? `Against it: ${h.against.map((f) => f.text).join(' ')}` : null,
          h.immaterial.length ? `Too small to count: ${h.immaterial.join(' ')}` : null,
          h.alternatives.length
            ? `The evidence also fits: ${h.alternatives.join('; ').toLowerCase()}.`
            : null,
          h.unavailable.length ? `Not read: ${h.unavailable.join('; ')}.` : null,
          `Limit: ${h.limitation}`,
        ]
          .filter(Boolean)
          .join(' '),
        entities: ticker ? [ticker] : [],
        data: { metric: 'hypothesis', id: h.id, status: h.status },
        restsOn: h.sources,
      })),
  ];
}

/** What the writer is held to. Empty when there was nothing to reason about. */
export function reasoningLines(record) {
  if (!record) return [];
  const out = [];
  if (record.relationships.length)
    out.push(
      'Open with the conclusion the figures support together, not with a list of figures. State each figure once. Use the calculated comparisons to say why a figure matters, and never write that one side caused the other.',
    );
  const h = record.hypotheses;
  if (h.length) {
    const of = (s) => h.filter((x) => x.status === s).map((x) => x.hypothesis.toLowerCase());
    const say = [
      [of('supported'), 'consistent with the evidence'],
      [of('partially_supported'), 'partly supported'],
      [of('contradicted'), 'evidence against'],
      [of('unresolved'), 'not settled by what was read'],
    ]
      .filter(([xs]) => xs.length)
      .map(([xs, label]) => `${label}: ${xs.join('; ')}`);
    out.push(
      `Weigh these explanations and keep the status given, which code has tested. ${say.join('. ')}. Say what would settle it. Do not add a probability. An indirect finding moved the expected way for any of several reasons, so never present it as the explanation.`,
    );
  }
  const clash = record.gaps.filter((g) => g.kind === 'contradictory_evidence');
  if (clash.length)
    out.push(
      'Some findings point in different directions. Say so plainly and do not pick the convenient one.',
    );
  const premise = record.gaps.filter((g) => g.kind === 'premise_not_established');
  for (const p of premise.slice(0, 2))
    out.push(
      `The question assumes something the evidence does not establish: ${p.detail} Say so first.`,
    );
  for (const d of record.disclosures.slice(0, 3)) out.push(`Tell the reader: ${d}`);
  out.push(
    'Keep four kinds of statement apart in your wording: a reported fact, a calculated figure, an interpretation and a supposition.',
  );
  return out;
}
