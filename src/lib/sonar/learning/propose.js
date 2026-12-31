/**
 * Recurring weaknesses as candidates for a person to work on (Phase VIII, Dec 29 2026).
 *
 * learning/candidates.js counts patterns over stored runs. This turns the ones that could be learned from into
 * rows with a fixed identity, so the same weakness next week adds to a row and makes no second one. A row holds
 * what was seen in ids and counts, what might change, what could go wrong and what would have to be proven.
 *
 * Counting is guarded. One reader is counted once a day for a pattern, so repeating a question does not make one,
 * and a pattern needs several readers before it is even a candidate. The count decides what a person looks at
 * first. It says nothing about whether the proposed change is right. Pure.
 */
import { contractFor } from './evaluation.js';
import { impactOf, LEARNING_DOMAINS } from './domains.js';
import { WEAKNESSES, classify, teaches } from './weaknesses.js';

export const PROPOSE_VERSION = 'learning-propose-v1';
/** From here a pattern is worth a person's time. It is not evidence for the change. */
export const LEAST = { runs: 5, readers: 3 };

/* What a change could be, and what it could break, by weakness. Suggestions to test, never applied. */
const T = (change, risk) => ({ change, risk });
const TRY = {
  wrong_primary_objective: T(
    'Describe the capability this wording means more clearly',
    'Questions read well today could move to it',
  ),
  missing_secondary_objective: T(
    'Read the second part of the question as its own objective',
    'Single questions could be split',
  ),
  needless_clarification: T(
    'Answer with the clearest reading and say which one it was',
    'A question that is really unclear could be guessed',
  ),
  wrong_capability: T(
    'Choose the method by what the question has to establish',
    'Another method’s questions could move',
  ),
  missing_capability: T(
    'Read this source in the first round for this kind of question',
    'A slower first round for questions that do not need it',
  ),
  needless_dataset: T(
    'Leave this source out of the second round when it has nothing',
    'A source that later has data could be passed over',
  ),
  thin_evidence: T(
    'Name this gap in the plan and look for the evidence that closes it',
    'More rounds within the same limit',
  ),
  stale_evidence: T(
    'State the date of the evidence first, and prefer a newer source where one is read',
    'An older record that is still the right one could be passed over',
  ),
  duplicate_evidence: T(
    'Give both records the origin they share, so they count once',
    'Two separate records could be taken for one',
  ),
  unsupported_exposure: T(
    'Say a company is exposed only where its own filing or a dated record says so',
    'Real exposure that nobody filed would go unsaid',
  ),
  missing_materiality: T(
    'Set the figure beside revenue, profit or the size of the position',
    'More figures in a short answer',
  ),
  misleading_number: T(
    'Give the base, the period and the usual range beside the figure',
    'Longer sentences',
  ),
  wrong_period: T(
    'Read the period in the question first, then the conversation, then the page',
    'A follow-up that meant the earlier period could move',
  ),
  carried_context: T(
    'Drop a company, period or filter from before when the question names its own',
    'A follow-up that relied on it could lose it',
  ),
  incompatible_figures: T(
    'Check periods and units before the two figures are set side by side',
    'Useful comparisons could be held back',
  ),
  wrong_denominator: T(
    'State what the share is a share of in the evidence itself',
    'Longer evidence text',
  ),
  wrong_method: T(
    'Correct the calculation in code, with a case worked out by hand',
    'Figures in saved answers were worked out the old way',
  ),
  unsupported_conclusion: T(
    'Tell the writer the limit that the check keeps correcting',
    'Correct sentences could be weakened',
  ),
  missing_contrary: T(
    'Look for evidence against the main reading before concluding',
    'Weak counter-evidence could be given too much room',
  ),
  incomplete_answer: T(
    'Put the direct answer first, so a cut never loses it',
    'Less room for context',
  ),
  poor_presentation: T(
    'Choose the component by its data contract and drop repeats',
    'A helpful second view could go',
  ),
  wrong_visual: T(
    'Lead with the chart that shows what was asked, by the measure and the period of the question',
    'A chart that suits another question could lose its place',
  ),
  repeated_information: T(
    'State a figure once, in the first place it belongs',
    'A reader who starts in the middle could miss it',
  ),
};
const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * @param {{ candidates: object[] }} patterns  learningCandidates(), with `readers` on each
 * @param {{ now?: Date, versions?: object }} [q]  versions of the methods and capabilities in force
 * @returns {object[]} rows for sonar_learning_candidates, the same id for the same weakness
 */
export function proposals(patterns, { now = new Date(), versions = {} } = {}) {
  const out = new Map();
  for (const p of patterns?.candidates || []) {
    const c = classify(p.signal);
    if (!c || !teaches(c.certainty) || !TRY[c.weakness]) continue;
    const impact = impactOf(c.domain);
    /* One row a weakness and subject. Two signals of one weakness about one thing are the same finding. */
    const id = slug(`${c.weakness}-${p.about}`).slice(0, 80);
    const had = out.get(id);
    const seen = { signal: p.signal, runs: p.runs, of: p.of, readers: p.readers ?? null };
    if (had) {
      had.observations.push(seen);
      had.observation_count = Math.max(had.observation_count, p.runs);
      had.readers = Math.max(had.readers, p.readers || 0);
      if (c.certainty === 'confirmed') had.certainty = 'confirmed';
      continue;
    }
    const about = String(p.about).replace(/_/g, ' ');
    out.set(id, {
      id,
      weakness: c.weakness,
      domain: c.domain,
      impact,
      certainty: c.certainty,
      proposed_change: `${TRY[c.weakness].change}: ${about}.`,
      observations: [seen],
      observation_count: p.runs,
      readers: p.readers || 0,
      objectives: p.objectives || [],
      capabilities: p.capabilities || [],
      versions,
      limitations: [
        c.certainty === 'suspected'
          ? 'A sign that something may be wrong. It has not been checked.'
          : 'A check in code found it. Why it keeps happening is not known.',
        'Counted from personal runs on public data only.',
        'Counted over the last 30 days. A reader is told apart from another for one review and not remembered.',
      ],
      risks: [TRY[c.weakness].risk],
      evaluation: contractFor(impact),
      scope: { objectives: p.objectives || [], readers: 'testers' },
      created_on: now.toISOString().slice(0, 10),
    });
  }
  return [...out.values()].map((r) => ({
    ...r,
    state:
      r.observation_count >= LEAST.runs && r.readers >= LEAST.readers ? 'candidate' : 'observed',
  }));
}

/** @returns {string[]} what a candidate lacks before it can be worked on */
export function checkCandidate(r) {
  const out = [];
  for (const k of ['id', 'proposed_change', 'created_on', 'state', 'evaluation'])
    if (!r?.[k]) out.push(`no ${k}`);
  if (!LEARNING_DOMAINS[r?.domain]) out.push('no learning domain');
  if (!WEAKNESSES[r?.weakness]) out.push('no weakness');
  if (WEAKNESSES[r?.weakness] && WEAKNESSES[r.weakness].domain !== r.domain)
    out.push('the weakness belongs to another domain');
  if (!r?.observations?.length) out.push('no observations');
  if (!r?.risks?.length) out.push('no risk named');
  if (!r?.limitations?.length) out.push('no limitation named');
  return out;
}
