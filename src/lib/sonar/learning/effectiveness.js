/**
 * Whether a lesson did anything (Phase VIII, Dec 29 2026).
 *
 * Two kinds of answer that are never mixed. A benchmark compares the same questions with and without a lesson, and
 * can establish a difference. Stored runs show how things went before and after, on different questions from
 * different readers, and can only show a trend. A trend is a reason to look. It is never called an improvement.
 *
 * Pure: the rows are ids and counts.
 */
export const EFFECT_VERSION = 'learning-effect-v1';
export const LEAST_RUNS = 30;
const M = (label, better, of) => ({ label, better, of });
export const MEASURES = {
  completion: M('Research that finished', 'up', (r) => r.completion === 'complete'),
  asked_back: M('Asked the reader back', 'down', (r) => Boolean(r.clarified)),
  calculation_failed: M('A calculation failed', 'down', (r) => (r.calculation?.failed || 0) > 0),
  corrected: M('A check corrected the text', 'down', (r) => (r.corrections || []).length > 0),
  open_gap: M('A gap stayed open', 'down', (r) => (r.gaps || []).length > 0),
  source_failed: M('A source did not answer', 'down', (r) => (r.evidence?.failed || []).length > 0),
};
const share = (rows, f) => rows.filter(f).length / rows.length;
/* 95% range for the difference of two shares. */
function gap(a, b, f) {
  const [p, q] = [share(a, f), share(b, f)];
  const se = Math.sqrt((p * (1 - p)) / a.length + (q * (1 - q)) / b.length);
  return { before: p, after: q, change: q - p, low: q - p - 1.96 * se, high: q - p + 1.96 * se };
}

/**
 * @param {object[]} records  outcome records (outcome-record.js) of public personal runs
 * @param {string} lesson  "id@version"
 * @returns {{ kind: 'trend', state, without, with, rows }}
 */
export function trendOf(records, lesson) {
  const has = (r) =>
    (r.lessons || []).includes(lesson) || (r.lessons || []).includes(lesson.split('@')[0]);
  const w = records.filter(has);
  /* The same objective on both sides, or the comparison is between two kinds of question. */
  const kinds = new Set(w.map((r) => r.objective).filter(Boolean));
  const o = records.filter((r) => !has(r) && kinds.has(r.objective));
  if (w.length < LEAST_RUNS || o.length < LEAST_RUNS)
    return {
      kind: 'trend',
      state: 'not_measured',
      with: w.length,
      without: o.length,
      why: `${LEAST_RUNS} runs are needed on each side.`,
      rows: [],
    };
  const rows = Object.entries(MEASURES).map(([id, m]) => {
    const g = gap(o, w, m.of);
    const clear = g.low > 0 || g.high < 0;
    return {
      id,
      label: m.label,
      ...g,
      reads: !clear ? 'no clear change' : g.change > 0 === (m.better === 'up') ? 'better' : 'worse',
    };
  });
  return {
    kind: 'trend',
    state: rows.some((r) => r.reads === 'worse') ? 'look' : 'measured',
    with: w.length,
    without: o.length,
    why: 'Different questions on each side, so this is a trend and not a result.',
    rows,
  };
}

/** What the lesson's own benchmark established. The same questions, the same version, both sides. */
export function benchmarkOf(evaluation) {
  if (!evaluation)
    return { kind: 'benchmark', state: 'not_measured', why: 'No benchmark names this lesson.' };
  const h = [evaluation.champion?.heldout?.mean, evaluation.challenger?.heldout?.mean];
  if (h.some((x) => typeof x !== 'number'))
    return {
      kind: 'benchmark',
      state: 'not_measured',
      why: 'Its benchmark has no held-out questions.',
    };
  return {
    kind: 'benchmark',
    state: h[1] > h[0] ? 'better' : h[1] < h[0] ? 'worse' : 'same',
    benchmark: evaluation.benchmark,
    before: h[0],
    after: h[1],
    why: 'It scores the plan and the instructions a run gets, and not the written answer.',
  };
}

const words = (s) =>
  new Set(
    String(s || '')
      .toLowerCase()
      .match(/[a-z]{4,}/g) || [],
  );
const alike = (a, b) => {
  const [x, y] = [words(a), words(b)];
  const n = [...x].filter((w) => y.has(w)).length;
  return n / Math.max(1, x.size + y.size - n);
};
const meet = (a, b) => (a || []).some((x) => (b || []).includes(x));
/** Lessons that apply to the same questions and may be one lesson twice, or pull on the same source. */
export function overlaps(lessons) {
  const out = [];
  for (let i = 0; i < lessons.length; i += 1)
    for (let j = i + 1; j < lessons.length; j += 1) {
      const [a, b] = [lessons[i], lessons[j]];
      if (
        !meet(a.applies?.scenarios, b.applies?.scenarios) &&
        !meet(a.applies?.domains, b.applies?.domains)
      )
        continue;
      if (alike(a.principle, b.principle) >= 0.5)
        out.push({ a: a.id, b: b.id, why: 'They say nearly the same thing.' });
      else {
        const both = Object.keys(a.directives?.domainHints || {}).filter(
          (d) => b.directives?.domainHints?.[d],
        );
        if (both.length) out.push({ a: a.id, b: b.id, why: `Both lift ${both.join(', ')}.` });
      }
    }
  return out;
}
