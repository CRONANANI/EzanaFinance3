/**
 * What the admin learning page shows about lessons and candidates (Phase VIII, Dec 29 2026). SERVER ONLY.
 *
 * Counts, ids and states. It reads the plan of personal runs made from public data and no question, answer, name or
 * holding. A figure that has not been measured says so and is never filled in.
 */
import { SNAPSHOT, EVALUATIONS } from './snapshot.generated.js';
import { LEARNING_DOMAINS } from './domains.js';
import { benchmarkOf, overlaps, trendOf } from './effectiveness.js';
import { CHECKS, SERIOUS } from './evaluation.js';
import { LIFECYCLE, RELEASE_MOVES } from './lifecycle.js';
import { stepLabel, stepsOf } from './moves.js';
import { FEEDBACK_WEAKNESS, WEAKNESSES, classify } from './weaknesses.js';
import { checkDescriptions, DESCRIPTIONS_NEXT } from '../semantic/descriptions-next.js';
import { MATCHABLE, descriptionsKey } from '../semantic/capability-match.js';
import { CALIBRATION } from '../semantic/calibration.js';
import { stageCReadiness } from '../semantic/stage-c-readiness.js';
import { inventory } from '../readiness/server';
import { SETS, nearDuplicates } from '../engine/eval/routing/sets.js';
import { FIRST_RUNS } from '../engine/eval/routing/first-runs.js';

const GONE = new Set(['42P01', 'PGRST205']);
const label = ([id, text]) => ({ id, label: text });
const count = (xs) => {
  const m = new Map();
  for (const x of xs) if (x) m.set(x, (m.get(x) || 0) + 1);
  return [...m].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n);
};

/** Every reviewed lesson, with the state it runs in now. */
export function lessonStates(snapshot, releases) {
  const row = (l, file) => {
    const r = (releases || []).find((x) => x.lesson_id === l.id && x.version === l.version);
    const state = r?.state || file;
    return {
      id: l.id,
      version: l.version,
      title: l.title,
      artifact: l.provenance?.artifact || null,
      file,
      state,
      label: LIFECYCLE[state],
      reason: r?.reason || null,
      setAt: r?.set_at || null,
      steps: RELEASE_MOVES[state]
        .filter((s) => s !== 'superseded')
        .map((s) => ({ id: s, label: LIFECYCLE[s] })),
    };
  };
  return [
    ...snapshot.lessons.map((l) => row(l, 'active')),
    ...(snapshot.staged || []).map((l) => row(l, 'staged')),
    ...(snapshot.previous || []).map((l) => row(l, 'superseded')),
  ];
}

/** What the stored outcome records say, as counts. A finished run is not a correct one. */
export function outcomeOverview(records) {
  const n = records.length;
  const of = (f) => records.filter(f).length;
  const ms = records
    .map((r) => r.ms)
    .filter((x) => x > 0)
    .sort((a, b) => a - b);
  return {
    records: n,
    completion: count(records.map((r) => r.completion)),
    clarified: n ? of((r) => r.clarified) : null,
    withGaps: n ? of((r) => r.gaps?.length) : null,
    calculationFailed: n ? of((r) => r.calculation?.failed > 0) : null,
    corrected: n ? of((r) => r.corrections?.length) : null,
    objectives: count(records.map((r) => r.objective)).slice(0, 12),
    failedSources: count(records.flatMap((r) => r.evidence?.failed || [])).slice(0, 10),
    medianMs: ms.length ? ms[Math.floor(ms.length / 2)] : null,
  };
}

export async function governanceView(admin, { outcomes = [], weaknesses, env = process.env }) {
  const q = async (p) => {
    const { data, error } = await p;
    return error ? { rows: null, absent: GONE.has(error.code) } : { rows: data || [] };
  };
  const [cands, rels, audit, feedback, controls, ready] = await Promise.all([
    q(
      admin
        .from('sonar_learning_candidates')
        .select('*')
        .order('last_seen_on', { ascending: false })
        .limit(200),
    ),
    q(
      admin
        .from('sonar_learning_releases')
        .select('lesson_id, version, state, reason, set_at')
        .limit(500),
    ),
    q(
      admin
        .from('sonar_learning_audit')
        .select('subject_type, subject_id, from_state, to_state, reason, at_date, created_at')
        .in('subject_type', ['candidate', 'release'])
        .order('created_at', { ascending: false })
        .limit(60),
    ),
    q(admin.from('sonar_research_feedback').select('kind, status').limit(5000)),
    q(admin.from('sonar_model_controls').select('*')),
    inventory(admin).catch(() => null),
  ]);
  /* Only records in the present form, so nothing is read as zero that was never kept. */
  const records = outcomes.map((r) => r.plan?.outcome?.record).filter((r) => r?.completion);
  const evaluationOf = (artifact) => EVALUATIONS.find((e) => e.artifact === artifact) || null;
  const lessons = lessonStates(SNAPSHOT, rels.rows);
  const signals = weaknesses.candidates.map((c) => ({ ...c, class: classify(c.signal) }));
  const byKind = new Map();
  for (const f of feedback.rows || []) {
    const x = byKind.get(f.kind) || { kind: f.kind, n: 0, accepted: 0 };
    x.n += 1;
    if (f.status === 'accepted') x.accepted += 1;
    byKind.set(f.kind, x);
  }
  const control = (p) => controls.rows?.find((r) => r.purpose === p) || null;
  return {
    ready: Boolean(cands.rows && rels.rows),
    outcomes: outcomeOverview(records),
    distribution: signals
      .filter((s) => s.class)
      .map((s) => ({
        weakness: s.class.label,
        domain: s.class.domain,
        certainty: s.class.certaintyLabel,
        about: s.about,
        runs: s.runs,
        of: s.of,
        readers: null,
      })),
    domains: Object.entries(LEARNING_DOMAINS).map(([id, d]) => ({
      id,
      label: d.label,
      shows: d.shows,
      notFrom: d.notFrom,
      candidates: cands.rows
        ? cands.rows.filter((c) => c.domain === id && c.state !== 'rejected').length
        : null,
    })),
    candidates: (cands.rows || []).map(({ reviewed_by: _, ...c }) => ({
      ...c,
      label: LIFECYCLE[c.state],
      weaknessLabel: WEAKNESSES[c.weakness]?.label || c.weakness,
      domainLabel: LEARNING_DOMAINS[c.domain]?.label || c.domain,
      steps: stepsOf(c.state).map((s) => ({ id: s, label: stepLabel(s) })),
    })),
    lessons,
    history: (audit.rows || []).map((a) => ({
      subject: a.subject_id,
      kind: a.subject_type,
      from: LIFECYCLE[a.from_state] || null,
      to: LIFECYCLE[a.to_state] || a.to_state,
      reason: a.reason,
      on: a.at_date,
    })),
    monitoring: lessons
      .filter((l) => l.state === 'active' || l.state === 'staged')
      .map((l) => ({
        id: l.id,
        version: l.version,
        benchmark: benchmarkOf(evaluationOf(l.artifact)),
        trend: trendOf(records, `${l.id}@${l.version}`),
      })),
    overlaps: overlaps(SNAPSHOT.lessons),
    feedback: {
      kinds: [...byKind.values()].map((x) => ({
        ...x,
        about: WEAKNESSES[FEEDBACK_WEAKNESS[x.kind]]?.label || null,
      })),
      readable: feedback.rows != null,
    },
    semantic: {
      sets: SETS.map((s) => ({
        id: s.id,
        use: s.use,
        questions: s.cases.length,
        firstRun: FIRST_RUNS[s.id] || null,
      })),
      nearDuplicates: nearDuplicates().length,
      target: 0.9,
      inForce: {
        key: descriptionsKey(),
        calibrated: CALIBRATION.key === descriptionsKey(),
        count: MATCHABLE.length,
      },
      prepared: {
        version: DESCRIPTIONS_NEXT.version,
        count: Object.keys(DESCRIPTIONS_NEXT.list).length,
        problems: checkDescriptions(DESCRIPTIONS_NEXT, MATCHABLE),
      },
    },
    stageC: stageCReadiness({ env, control: control('intent'), all: control('all') }),
    checks: Object.entries(CHECKS).map(([id, c]) => ({ id, ...c })),
    serious: Object.entries(SERIOUS).map(label),
    readiness: ready,
  };
}
