/**
 * Sonar questions: what happened after they were suggested (Dec 27 2026).
 *
 * The widget's events (track.js) are counted per question template and revision. Two decisions
 * come out, both with minimum samples, and both are code rules anyone can read here:
 *
 *   disabled     the question keeps leading to answers Sonar could not give. It stops being
 *                offered until the template or the research behind it is corrected and its `rev`
 *                is raised, which starts its counts again.
 *   usefulness   0 to 1, one of the ranking's ten dimensions (question-ranking.js). It is mostly
 *                what readers did after a complete answer (asked on, or marked it helpful), then
 *                whether answers were complete at all. A complete answer alone stays just under
 *                the middle: that it came back does not show it was right or useful. Clicks are
 *                a small part and count for nothing when the answers were poor, so a question
 *                cannot rise by being alarming.
 *
 * This changes the order or availability of existing questions. It writes no question, changes
 * no research method and promotes no lesson: those go through sonar-learning/ and a person.
 *
 * Counted: template ids, outcomes and how many different readers. Nothing about what a
 * reader holds, asked or was answered. Pure. Tested in scripts/check-sonar-questions.mjs.
 */
import { FAMILIES } from './question-registry.js';
import { OBJECTIVES } from './question-engine.js';
import { SIGNAL } from './research-signals.js';

export const USEFULNESS_VERSION = 'question-usefulness-v2';
export const RULES = {
  days: 30,
  /* One reader counts at most this often per question, so nobody can move a result alone. */
  perReader: 3,
  /* Before a question can be switched off. */
  disable: {
    finished: 10,
    readers: 5,
    unsupportedRate: 0.5,
    /* And the rate is unlikely to be lower than this by chance (Wilson, 90%). */
    atLeast: 0.3,
  },
  /* Before usefulness is measured at all; under it the question stays in the middle. */
  measure: { shown: 50, finished: 20, readers: 10 },
  weights: { answered: 0.35, engaged: 0.5, clicked: 0.15 },
  /* A third of complete answers followed up or marked helpful counts in full. */
  fullEngagement: 0.33,
  /* A click rate this high counts in full; more earns nothing. */
  fullClickRate: 0.1,
  /* Pulls a small sample toward the middle: n / (n + shrink). */
  shrink: 20,
};

export const QUESTION_EVENTS = [
  'sonar_launcher_click',
  'sonar_questions_shown',
  'sonar_question_click',
  'sonar_question_started',
  'sonar_question_completed',
  'sonar_question_failed',
  'sonar_question_followup',
  'sonar_question_rated',
  'sonar_questions_off',
];

/* How a finished run can end (suggested-context.js outcomeOf). */
const OUTCOMES = ['answered', 'limited', 'no_data', 'unsupported', 'degraded'];
const TEMPLATES = new Map(
  Object.entries(FAMILIES).flatMap(([family, f]) => f.questions.map((t) => [t.id, { family, t }])),
);
const LEVELS = ['foundational', 'intermediate', 'advanced'];
const pickOne = (v, list) => (list.includes(v) ? v : null);
const count = (v, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : null;
};
const keep = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));

/**
 * The only fields a question event may store, whatever the browser sent. Ids are checked
 * against the registries, so no words, ticker, name or figure can be written through it.
 */
export function cleanQuestionEvent(type, data) {
  const d = data && typeof data === 'object' ? data : {};
  if (type === 'sonar_launcher_click')
    return keep({ page: /^[a-z_]{2,24}$/.test(String(d.page || '')) ? d.page : null });
  const one = (q) => {
    const t = TEMPLATES.get(String(q?.id || ''))?.t;
    return t
      ? keep({
          id: t.id,
          rev: count(q.rev, 999) || 1,
          intent: t.intent,
          signal: Object.hasOwn(SIGNAL, String(q.signal)) ? q.signal : null,
          position: count(q.position, 5),
        })
      : null;
  };
  const page = {
    family: Object.hasOwn(FAMILIES, String(d.family)) ? d.family : null,
    level: pickOne(d.level, LEVELS),
  };
  if (type === 'sonar_questions_off') return keep(page);
  if (type === 'sonar_questions_shown')
    return keep({
      ...page,
      eligible: count(d.eligible, 5),
      outcome: pickOne(d.outcome, ['left', 'completed', 'clicked', 'dismissed']),
      shown: (Array.isArray(d.shown) ? d.shown : []).slice(0, 5).map(one).filter(Boolean),
    });
  return keep({
    ...page,
    ...one(d),
    from: pickOne(d.from, ['bubble', 'window']),
    ms_visible: count(d.ms_visible, 600000),
    outcome: pickOne(d.outcome, [...OUTCOMES, 'failed', 'not_sent']),
    rating: pickOne(d.rating, ['helpful', 'not_helpful']),
  });
}

const blank = () => ({
  shown: 0,
  clicked: 0,
  started: 0,
  answered: 0,
  limited: 0,
  no_data: 0,
  unsupported: 0,
  degraded: 0,
  failed: 0,
  followups: 0,
  helpful: 0,
  notHelpful: 0,
  readers: new Set(),
});

/**
 * @param {Array<{ user_id, event_type, event_data }>} rows
 * @returns {{ byQuestion: Map<string, object>, visits: object }}  keyed 'id@rev'
 */
export function countEvents(rows, rules = RULES) {
  const byQuestion = new Map();
  const used = new Map();
  const visits = {
    eligible: 0,
    visible: 0,
    completed: 0,
    clicked: 0,
    dismissed: 0,
    questions: 0,
    launcherClicks: 0,
    turnedOff: 0,
    byFamily: {},
  };
  const add = (row, q, field) => {
    if (!q?.id || !TEMPLATES.has(q.id)) return;
    const key = `${q.id}@${q.rev || 1}`;
    const slot = `${row.user_id}|${key}|${field}`;
    const n = used.get(slot) || 0;
    if (n >= rules.perReader) return;
    used.set(slot, n + 1);
    if (!byQuestion.has(key)) byQuestion.set(key, blank());
    const c = byQuestion.get(key);
    c[field] += 1;
    c.readers.add(row.user_id);
  };
  for (const row of rows || []) {
    const d = cleanQuestionEvent(row.event_type, row.event_data);
    switch (row.event_type) {
      case 'sonar_launcher_click':
        visits.launcherClicks += 1;
        break;
      case 'sonar_questions_off':
        visits.turnedOff += 1;
        break;
      case 'sonar_questions_shown': {
        const fam = (visits.byFamily[d.family] = visits.byFamily[d.family] || {
          eligible: 0,
          visible: 0,
        });
        visits.eligible += 1;
        fam.eligible += 1;
        if (d.shown.length) {
          visits.visible += 1;
          fam.visible += 1;
        }
        visits.questions += d.shown.length;
        if (['completed', 'clicked', 'dismissed'].includes(d.outcome)) visits[d.outcome] += 1;
        d.shown.forEach((q) => add(row, q, 'shown'));
        break;
      }
      case 'sonar_question_click':
        add(row, d, 'clicked');
        break;
      case 'sonar_question_started':
        add(row, d, 'started');
        break;
      case 'sonar_question_completed':
        if (OUTCOMES.includes(d.outcome)) add(row, d, d.outcome);
        break;
      case 'sonar_question_failed':
        add(row, d, 'failed');
        break;
      case 'sonar_question_followup':
        add(row, d, 'followups');
        break;
      case 'sonar_question_rated':
        if (d.rating) add(row, d, d.rating === 'helpful' ? 'helpful' : 'notHelpful');
        break;
      default:
    }
  }
  return { byQuestion, visits };
}

/** Finished runs that say something about the question: an outage or a quota does not, and data
 *  missing for one reader does not either. */
const finishedOf = (c) => c.answered + c.limited + c.unsupported;

/** null until there is enough to measure. */
export function usefulnessOf(c, rules = RULES) {
  const finished = finishedOf(c);
  const m = rules.measure;
  if (c.shown < m.shown || finished < m.finished || c.readers.size < m.readers) return null;
  const answered = (c.answered + 0.5 * c.limited) / finished;
  const engaged = Math.max(
    0,
    Math.min(1, (c.followups + c.helpful - 2 * c.notHelpful) / finished / rules.fullEngagement),
  );
  const clicked = answered >= 0.5 ? Math.min(1, c.clicked / c.shown / rules.fullClickRate) : 0;
  const w = rules.weights;
  const raw = w.answered * answered + w.engaged * engaged + w.clicked * clicked;
  const trust = finished / (finished + rules.shrink);
  return Number((0.5 + (raw - 0.5) * trust).toFixed(3));
}

/** Lower end of the 90% Wilson interval for k of n: small samples prove little. */
function atLeast(k, n) {
  const z = 1.645;
  const p = k / n;
  const mid = p + (z * z) / (2 * n);
  const half = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return (mid - half) / (1 + (z * z) / n);
}

export function isDisabled(c, rules = RULES) {
  const finished = finishedOf(c);
  const d = rules.disable;
  return (
    finished >= d.finished &&
    c.readers.size >= d.readers &&
    c.unsupported / finished >= d.unsupportedRate &&
    atLeast(c.unsupported, finished) >= d.atLeast
  );
}

/** What the browser reads: ids and one number each, no counts. */
export function questionHealth(rows, rules = RULES) {
  const { byQuestion } = countEvents(rows, rules);
  const disabled = [];
  const usefulness = {};
  for (const [key, c] of byQuestion) {
    if (isDisabled(c, rules)) disabled.push(key);
    const u = usefulnessOf(c, rules);
    if (u != null) usefulness[key] = u;
  }
  return { version: USEFULNESS_VERSION, disabled, usefulness };
}

/** The admin view: every template with its mapping, coverage and counts. No reader ids. */
export function questionDiagnostics(rows, rules = RULES) {
  const { byQuestion, visits } = countEvents(rows, rules);
  const seen = new Set();
  const templates = [];
  for (const [family, f] of Object.entries(FAMILIES))
    for (const t of f.questions) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      const c = byQuestion.get(`${t.id}@${t.rev}`) || blank();
      const { readers, ...counts } = c;
      templates.push({
        id: t.id,
        rev: t.rev,
        family,
        text: t.text,
        levels: t.levels,
        evidence: t.evidence,
        needs: [...t.datasets, ...(t.feature ? [t.feature] : [])],
        signal: t.signal,
        kind: t.signal ? SIGNAL[t.signal].kind : null,
        pair: t.pair,
        objective: OBJECTIVES[t.intent] || 'understand',
        counts: { ...counts, readers: readers.size, finished: finishedOf(c) },
        usefulness: usefulnessOf(c, rules),
        disabled: isDisabled(c, rules),
      });
    }
  return {
    version: USEFULNESS_VERSION,
    rules,
    visits,
    families: Object.entries(FAMILIES).map(([id, f]) => ({
      id,
      label: f.label,
      questions: f.questions.length,
      levels: Object.fromEntries(
        LEVELS.map((l) => [l, f.questions.filter((t) => t.levels.includes(l)).length]),
      ),
      eligible: visits.byFamily[id]?.eligible || 0,
      visible: visits.byFamily[id]?.visible || 0,
    })),
    templates,
  };
}
