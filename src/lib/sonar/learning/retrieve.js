/**
 * SCLE: deterministic lesson retrieval (Dec 2026).
 *
 * Given what a plan already knows (scenario, supporting scenarios, engine domains, the named
 * industry, the question text), returns the active lessons that apply, ranked, capped and
 * each with the reasons it was chosen. No model call, no database, no randomness: the same
 * question and snapshot always give the same lessons, so a run can be explained and replayed.
 *
 * Semantic retrieval (embeddings) is a proposed later stage; it would only add candidates to
 * this list, and the same applicability rules and caps would still decide.
 */
import { BOUNDS, ENTITY_FRESHNESS_DAYS } from './constants.js';
import { SNAPSHOT } from './snapshot.generated.js';

const compiled = new WeakMap();
function patterns(list) {
  if (!list?.length) return [];
  if (!compiled.has(list))
    compiled.set(
      list,
      list.map((p) => new RegExp(p, 'i')),
    );
  return compiled.get(list);
}

function ageDays(date, now) {
  const t = Date.parse(date);
  return Number.isFinite(t) ? (now.getTime() - t) / 864e5 : Infinity;
}

/**
 * Scores one lesson against the signals. Returns null when it does not apply.
 *  - route: the plan's scenario (primary 3, supporting 1.5) or an engine domain (1.5 each,
 *    at most 3). At least one is required.
 *  - industries: '*' needs any named industry; a list needs one of them (2).
 *  - keywordsAll: every pattern must match; keywordsAny: at least one (1 each, at most 2).
 *  - excludes.keywords: any match rules the lesson out.
 */
export function scoreLesson(lesson, s, now = new Date()) {
  const a = lesson.applies || {};
  const reasons = [];
  let score = 0;
  let routed = false;
  if (a.scenarios?.length) {
    if (s.scenario && a.scenarios.includes(s.scenario)) {
      score += 3;
      routed = true;
      reasons.push(`scenario ${s.scenario}`);
    } else {
      const sup = (s.supporting || []).filter((x) => a.scenarios.includes(x));
      if (sup.length) {
        score += 1.5;
        routed = true;
        reasons.push(`supporting scenario ${sup[0]}`);
      }
    }
  }
  if (a.domains?.length) {
    const hit = (s.domains || []).filter((d) => a.domains.includes(d));
    if (hit.length) {
      score += Math.min(3, 1.5 * hit.length);
      routed = true;
      reasons.push(`domain ${hit.join('+')}`);
    }
  }
  if (!routed) return null;
  if (a.industries?.length) {
    if (!s.industry) return null;
    if (a.industries.includes('*')) {
      score += 0.5;
      reasons.push(`industry named (${s.industry})`);
    } else if (a.industries.includes(s.industry)) {
      score += 2;
      reasons.push(`industry ${s.industry}`);
    } else return null;
  }
  const text = s.text || '';
  const all = patterns(a.keywordsAll);
  if (all.length && !all.every((re) => re.test(text))) return null;
  if (all.length) {
    score += 1;
    reasons.push('all required terms present');
  }
  const any = patterns(a.keywordsAny);
  if (any.length) {
    const n = any.filter((re) => re.test(text)).length;
    if (!n) return null;
    score += Math.min(2, n);
    reasons.push(`${n} topic term${n > 1 ? 's' : ''}`);
  }
  if (patterns(lesson.excludes?.keywords).some((re) => re.test(text))) return null;
  if (
    lesson.layer === 'entity' &&
    ageDays(lesson.provenance?.observedAt, now) > ENTITY_FRESHNESS_DAYS
  )
    return null;
  return { score: Number((score * lesson.confidence).toFixed(3)), reasons };
}

/**
 * @param {{scenario?, supporting?, domains?, industry?, text?}} signals
 * @param {{snapshot?, now?, k?, exclude?: Set<string>}} opts  `exclude` drops lessons by id
 *        (the champion side of a champion-challenger comparison).
 */
export function retrieveLessons(signals, opts = {}) {
  const { snapshot = SNAPSHOT, now = new Date(), k = BOUNDS.maxLessonsPerRun, exclude } = opts;
  const out = [];
  for (const lesson of snapshot.lessons || []) {
    if (exclude?.has(lesson.id)) continue;
    const r = scoreLesson(lesson, signals, now);
    if (r) out.push({ lesson, ...r });
  }
  out.sort((x, y) => y.score - x.score || x.lesson.id.localeCompare(y.lesson.id));
  return out.slice(0, Math.min(k, BOUNDS.maxLessonsPerRun));
}
