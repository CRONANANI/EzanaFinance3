/**
 * Weaknesses that keep coming back, as candidates for a person to look at (Phase V, Dec 28 2026).
 *
 * It counts ids over many runs: a source that did not answer, a gap that a second round kept
 * closing, a question whose reading stayed open. A candidate is a pattern and a place to look. It
 * is not a lesson: it changes no answer, no weight and no plan, and nothing here writes anything.
 * A lesson still needs a reviewed artifact, its benchmarks and an approval (sonar-learning/README.md).
 *
 * Which runs may be counted is decided before the counting: personal runs made from public data
 * only. A council's run, an attached file or a run that does not say whose it is never enters.
 * What is read is the plan's outcome: no question, answer, figure, company, person or council.
 *
 *   deterministic_safeguard   a rule in code kept correcting the writer
 *   semantic_routing          what was asked was not settled
 *   planning                  the first plan left out what a second round then found
 *   evidence_acquisition      a source did not answer, or had nothing
 *   presentation              the answer did not reach the reader whole
 *
 * Pure. Tested in scripts/check-sonar-reasoning.mjs.
 */
export const CANDIDATES_VERSION = 'candidates-v3';
export const CATEGORIES = {
  deterministic_safeguard: 'Checks in code',
  semantic_routing: 'Reading the question',
  planning: 'Choosing evidence',
  evidence_acquisition: 'Getting evidence',
  presentation: 'Showing the answer',
};
/* Fewer runs than this is an incident and not a pattern. */
export const MIN_RUNS = 5;
const MIN_SHARE = 0.05;
const ID = /^[a-z0-9][a-z0-9_:-]{0,60}$/i;
const list = (x) => (Array.isArray(x) ? x : []);

/** Whether a stored run may be counted at all. No answer is no. */
export const mayCount = (row) =>
  !row?.org_id && !row?.attachment_name && (row?.scope ?? row?.dataScope?.scope) === 'public';

const LOOK = {
  correction: 'Read the rule and the writer’s instruction side by side',
  unread:
    'Compare the wording with the capability descriptions, on questions written for the purpose',
  tentative: 'Check whether the capability description covers this meaning',
  second_round: 'Consider adding the source to the capability’s first plan',
  unmet_gap: 'Check whether any source could close this gap',
  failed: 'Check the source’s time limit and errors',
  empty: 'Check what the source covers before it is planned',
  ambiguous: 'Read questions written for the purpose and check which meanings compete',
  asked_back: 'Check whether the question could have been answered without asking the reader',
  wrong_capability:
    'Compare the capability with what the question needed: none of its parts closed',
  not_offered: 'Check that nothing else was put in its place, and whether a source exists',
  unlike_periods: 'Check the periods and units this comparison is given',
  unmatched_managers: 'Check the coverage of the two quarters before the change is read',
  wrong_denominator: 'Check what the share is a share of, in the evidence and the instruction',
  wasted_request: 'Check why the second round asks a source that has nothing',
  not_opened: 'Check the reading limit for this kind of filing',
  thin_group: 'Check which companies have no yearly results, and why',
  part_open: 'Check which evidence would settle this objective',
  cut: 'Check the length limit for this depth',
  no_text: 'Check the writer’s failures for this depth',
  calculation_failed: 'Check the calculation and the figures it was given',
  not_drawn: 'Check which component was dropped, and by which rule',
  no_contrary: 'Check whether evidence against the main reading was looked for',
  restricted: 'Nothing to correct: the reader’s plan leaves this out',
};

function signalsOf(plan, row) {
  const out = [];
  const add = (category, signal, about) =>
    ID.test(String(about)) && out.push([category, signal, String(about)]);
  const o = plan?.outcome;
  for (const c of new Set(list(o?.corrections)))
    if (c === 'wrong_denominator') add('deterministic_safeguard', 'wrong_denominator', 'share');
    else add('deterministic_safeguard', 'correction', c);
  const res = plan?.brief?.reading?.resolution;
  if (
    res?.uncertainty?.kind === 'objective' ||
    (res?.open === 'no_objective' && res?.stage === 'rules')
  )
    add('semantic_routing', 'unread', res?.uncertainty?.kind || 'none');
  if (res?.modelReason) add('semantic_routing', 'ambiguous', res.modelReason);
  if (o?.asked) add('semantic_routing', 'asked_back', res?.uncertainty?.kind || 'question');
  const parts = list(o?.parts);
  if (parts.length && !o.asked && parts.every((p) => p.state === 'unresolved'))
    add('semantic_routing', 'wrong_capability', plan?.brief?.reading?.primary);
  for (const u of new Set(list(o?.unsupported))) add('semantic_routing', 'not_offered', u);
  if (res?.stage === 'tentative') add('semantic_routing', 'tentative', plan.brief.reading.primary);
  for (const r of list(o?.rounds))
    for (const x of list(r.read))
      if (x.outcome === 'read') add('planning', 'second_round', x.source);
      else if (x.outcome === 'empty') add('evidence_acquisition', 'wasted_request', x.source);
  for (const r of new Set(list(o?.unlike))) add('planning', 'unlike_periods', r);
  if (o?.cohort && o.cohort !== 'matched')
    add('evidence_acquisition', 'unmatched_managers', o.cohort);
  for (const s of list(o?.unopened)) add('evidence_acquisition', 'not_opened', s);
  for (const g of new Set(list(o?.gaps))) add('planning', 'unmet_gap', g);
  for (const [source, how] of Object.entries(o?.sources || {})) {
    if (how === 'failed' || how === 'skipped') add('evidence_acquisition', 'failed', source);
    if (how === 'empty') add('evidence_acquisition', 'empty', source);
  }
  /* A group of companies of which less than half could be read. */
  const g = o?.record?.coverage;
  if (g?.eligible > 0 && g.read < g.eligible / 2) add('evidence_acquisition', 'thin_group', g.kind);
  for (const p of list(o?.parts))
    if (p.state === 'unresolved') add('planning', 'part_open', p.objective);
  if (plan?.writer?.truncated) add('presentation', 'cut', row.depth || 'standard');
  if (plan?.writer?.failure) add('presentation', 'no_text', row.depth || 'standard');
  const rec = o?.record;
  if (rec?.calculation?.failed) add('planning', 'calculation_failed', rec.objective || 'unknown');
  if (rec?.presentation?.notDrawn > 1) add('presentation', 'not_drawn', rec.objective || 'unknown');
  /* Several readings were weighed and nothing was found against any of them. */
  const h = rec?.hypotheses || {};
  if (h.supported > 1 && Object.keys(h).length === 1)
    add('planning', 'no_contrary', rec.objective || 'unknown');
  for (const s of list(rec?.restricted)) add('evidence_acquisition', 'restricted', s);
  return out;
}

/**
 * @param {Array<{ plan, depth, scope, org_id }>} rows  stored runs
 *   A row may carry `reader` (a key made for this count, never stored) and `day`: the same reader counts once a day
 *   for a pattern, so asking a question again and again does not make one
 * @returns {{ version, counted: number, left_out: number, candidates: Array }}
 */
export function learningCandidates(rows, { min = MIN_RUNS } = {}) {
  const own = list(rows).filter(mayCount);
  const seen = new Map();
  const ran = new Map();
  const by = new Map();
  for (const row of own) {
    for (const s of Object.keys(row.plan?.outcome?.sources || {}))
      ran.set(s, (ran.get(s) || 0) + 1);
    const once = new Set(signalsOf(row.plan, row).map((x) => x.join('|')));
    const about = {
      objective: row.plan?.outcome?.record?.objective || row.plan?.brief?.reading?.primary,
      capabilities: row.plan?.outcome?.record?.capabilities,
    };
    for (const k of once) {
      const b = by.get(k) || {
        readers: new Set(),
        days: new Set(),
        objectives: new Set(),
        caps: new Set(),
      };
      by.set(k, b);
      if (row.reader) {
        const day = `${row.reader}|${row.day}`;
        if (b.days.has(day)) continue;
        b.days.add(day);
        b.readers.add(row.reader);
      }
      if (ID.test(String(about.objective))) b.objectives.add(about.objective);
      for (const c of list(about.capabilities)) if (ID.test(String(c))) b.caps.add(c);
      seen.set(k, (seen.get(k) || 0) + 1);
    }
  }
  const candidates = [...seen.entries()]
    .map(([k, count]) => {
      const [category, signal, about] = k.split('|');
      /* A source is judged on the runs that asked for it. */
      const of =
        category === 'evidence_acquisition' || signal === 'second_round'
          ? ran.get(about) || own.length
          : own.length;
      return {
        category,
        signal,
        about,
        runs: count,
        of,
        state: 'candidate',
        look: LOOK[signal],
        readers: by.get(k).readers.size,
        objectives: [...by.get(k).objectives].slice(0, 6),
        capabilities: [...by.get(k).caps].slice(0, 8),
      };
    })
    .filter((c) => c.runs >= min && c.runs / Math.max(1, c.of) >= MIN_SHARE)
    .sort((a, b) => b.runs / b.of - a.runs / a.of || b.runs - a.runs)
    .slice(0, 40);
  return {
    version: CANDIDATES_VERSION,
    counted: own.length,
    left_out: list(rows).length - own.length,
    candidates,
  };
}
