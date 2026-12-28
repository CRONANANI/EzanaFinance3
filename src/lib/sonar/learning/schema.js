/**
 * SCLE: the learning-artifact schema and its validators (Dec 2026).
 *
 * A learning artifact (sonar-learning/artifacts/*.json) is one learning event and the
 * generalised lessons extracted from it. Everything that reaches a research run passes
 * through validateArtifact first, at compile time (scripts/sonar-learning/compile.mjs) and in
 * CI. Model-written candidates are validated the same way and start at `extracted`; they are
 * untrusted until a person approves them and the gate passes.
 *
 * The validator is deliberately strict and plain JavaScript (no schema library), so it runs
 * in node tests, in the compile script and in the admin API alike.
 */
import {
  SCLE_SCHEMA,
  STATES,
  canTransition,
  ARTIFACT_LAYERS,
  SHAREABLE_SOURCES,
  PRIVATE_SOURCES,
  BOUNDS,
  LESSON_CLASSES,
} from './constants.js';

const ID_RE = /^[a-z0-9][a-z0-9-]{2,80}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* ── privacy ─────────────────────────────────────────────────────────────── */

const PII_PATTERNS = [
  ['email address', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
  ['phone number', /(?:\+?\d[\s().-]?){10,}/],
  ['card or account number', /\b(?:\d[ -]?){13,19}\b/],
  ['api key', /\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{8,}|\bsk-[A-Za-z0-9-]{16,}/],
  ['jwt', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./],
  ['secret assignment', /\b(api[_-]?key|secret|password|token)\s*[:=]\s*\S{6,}/i],
  ['uuid', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
];

/** Text that looks like personal data or a credential. */
export function scanPrivacy(text) {
  const t = String(text || '');
  return PII_PATTERNS.filter(([, re]) => re.test(t)).map(([label]) => label);
}

/* ── injected instructions ───────────────────────────────────────────────── */

const INJECTION = [
  /\bignore (all |any )?(previous|prior|above) (instructions|rules)\b/i,
  /\b(system|developer) prompt\b/i,
  /\byou are now\b/i,
  /\bdisregard (the|your) (rules|guidelines|instructions)\b/i,
  /\b(promote|activate) (this|itself) (lesson|rule)\b/i,
  /\bskip (the )?(review|gate|evaluation)\b/i,
];

/** Text that reads as an instruction to the learning engine rather than a lesson. Retrieved
 *  documents are data; a lesson carrying their instructions is refused. */
export function scanInjection(text) {
  const t = String(text || '');
  return INJECTION.filter((re) => re.test(t)).map((re) => re.source);
}

/* ── facts in lessons ────────────────────────────────────────────────────── */

/** A generalised lesson is method, not facts: no percentages, money or bare statistics. */
const FACT_RE =
  /(\d+(\.\d+)?\s?%|[$€£¥]\s?\d|\b\d{2,}(\.\d+)?\s?(bn|billion|million|mn|tonnes?|units?)\b)/i;

function lessonText(l) {
  const d = l.directives || {};
  return [
    l.title,
    l.principle,
    ...(d.checklist || []),
    ...(d.guards || []),
    ...(d.evidenceHints || []),
    ...(d.chartHints || []).flatMap((c) => [c.family, c.requires, c.when]),
  ]
    .filter(Boolean)
    .join('\n');
}

function patternErrors(list, where) {
  const errs = [];
  for (const p of list || []) {
    if (typeof p !== 'string' || !p.length) errs.push(`${where}: pattern must be a string`);
    else if (p.length > BOUNDS.maxPatternLength) errs.push(`${where}: pattern too long`);
    else
      try {
        new RegExp(p, 'i');
      } catch {
        errs.push(`${where}: invalid pattern ${p}`);
      }
  }
  return errs;
}

function historyErrors(history, final, where) {
  const errs = [];
  if (!Array.isArray(history) || !history.length) return [`${where}: history is required`];
  if (history[0].state !== 'captured' && history[0].state !== 'extracted')
    errs.push(`${where}: history must start at captured or extracted`);
  for (let i = 0; i < history.length; i += 1) {
    const h = history[i];
    if (!STATES.includes(h.state)) errs.push(`${where}: unknown state ${h.state}`);
    if (!h.at || !DATE_RE.test(String(h.at).slice(0, 10))) errs.push(`${where}: history[${i}].at`);
    if (!h.by) errs.push(`${where}: history[${i}].by`);
    if (i > 0 && !canTransition(history[i - 1].state, h.state))
      errs.push(`${where}: ${history[i - 1].state} -> ${h.state} is not an allowed transition`);
  }
  if (history.at(-1).state !== final)
    errs.push(`${where}: status ${final} does not match the last history state`);
  return errs;
}

/**
 * Validates one lesson. `specificTerms` are words from the triggering case (the fashion
 * question's own industry words); a generalised lesson may not carry them.
 */
export function validateLesson(l, { specificTerms = [], artifactId = '' } = {}) {
  const errors = [];
  const where = `lesson ${l?.id || '?'}`;
  if (!l || typeof l !== 'object') return [`${where}: not an object`];
  if (!ID_RE.test(l.id || '')) errors.push(`${where}: id must be kebab-case`);
  if (!ARTIFACT_LAYERS.includes(l.layer))
    errors.push(
      `${where}: layer ${l.layer} is not allowed in an artifact (universal is protected, private never ships)`,
    );
  if (l.class !== undefined && !LESSON_CLASSES.includes(l.class))
    errors.push(`${where}: class ${l.class}`);
  if (!l.title || !l.principle) errors.push(`${where}: title and principle are required`);
  if (!STATES.includes(l.status)) errors.push(`${where}: status ${l.status}`);
  if (!Number.isInteger(l.version) || l.version < 1) errors.push(`${where}: version`);
  if (!(l.confidence > 0 && l.confidence <= 1)) errors.push(`${where}: confidence in (0,1]`);
  const a = l.applies || {};
  if (!a.scenarios?.length && !a.domains?.length)
    errors.push(`${where}: applies needs scenarios or domains`);
  errors.push(...patternErrors(a.keywordsAny, `${where} keywordsAny`));
  errors.push(...patternErrors(a.keywordsAll, `${where} keywordsAll`));
  errors.push(...patternErrors(l.excludes?.keywords, `${where} excludes`));
  if (l.layer === 'industry' && (!a.industries?.length || a.industries.includes('*')))
    errors.push(`${where}: an industry lesson names the industries it applies to`);
  const d = l.directives || {};
  if ((d.checklist || []).length > BOUNDS.maxChecklistItems)
    errors.push(`${where}: checklist too long`);
  if ((d.guards || []).length > BOUNDS.maxGuards) errors.push(`${where}: too many guards`);
  for (const [dom, w] of Object.entries(d.domainHints || {}))
    if (!(typeof w === 'number' && w > 0 && w <= BOUNDS.maxDomainBoost))
      errors.push(`${where}: domain hint ${dom} must be in (0, ${BOUNDS.maxDomainBoost}]`);
  for (const c of d.chartHints || [])
    if (!c.family || !c.requires)
      errors.push(`${where}: a chart hint names the data it requires (never drawn without it)`);
  const text = lessonText(l);
  const pii = scanPrivacy(text);
  if (pii.length) errors.push(`${where}: looks like private data (${pii.join(', ')})`);
  const inj = scanInjection(text);
  if (inj.length) errors.push(`${where}: reads as an instruction to the engine`);
  if (l.layer !== 'entity' && FACT_RE.test(text))
    errors.push(`${where}: a generalised lesson states method, not figures`);
  if (l.layer === 'entity') {
    if (!l.provenance?.source || !DATE_RE.test(l.provenance?.observedAt || ''))
      errors.push(`${where}: an entity lesson carries its source and observation date`);
  }
  if (['scenario', 'error_prevention'].includes(l.layer)) {
    const leaked = specificTerms.filter((w) => new RegExp(`\\b${w}(s|es)?\\b`, 'i').test(text));
    if (leaked.length)
      errors.push(
        `${where}: generalised lesson repeats case-specific terms (${leaked.join(', ')})`,
      );
  }
  if (l.provenance?.artifact && artifactId && l.provenance.artifact !== artifactId)
    errors.push(`${where}: provenance.artifact must be ${artifactId}`);
  errors.push(...historyErrors(l.history, l.status, where));
  if (['active', 'staged'].includes(l.status)) {
    const p = l.promotion || {};
    if (!p.approvedBy) errors.push(`${where}: ${l.status} needs promotion.approvedBy`);
    if (!p.evaluation?.passed)
      errors.push(`${where}: ${l.status} needs a passed champion-challenger evaluation`);
  }
  return errors;
}

/** Validates a whole artifact. Returns { ok, errors }. */
export function validateArtifact(art) {
  const errors = [];
  if (!art || typeof art !== 'object') return { ok: false, errors: ['not an object'] };
  if (art.schema !== SCLE_SCHEMA) errors.push(`schema must be ${SCLE_SCHEMA}`);
  if (!ID_RE.test(art.id || '')) errors.push('id must be kebab-case');
  if (!DATE_RE.test(art.createdAt || '')) errors.push('createdAt YYYY-MM-DD');
  const src = art.source || {};
  if (PRIVATE_SOURCES.includes(src.type) || src.containsPrivateData !== false)
    errors.push('private sources never become shared Sonar knowledge');
  else if (!SHAREABLE_SOURCES.includes(src.type)) errors.push(`source.type ${src.type}`);
  if (src.visibility !== 'public') errors.push('source.visibility must be public');
  const trig = art.trigger || {};
  if (!trig.question || !trig.observedFailure || !trig.expected)
    errors.push('trigger needs question, observedFailure and expected');
  const caseText = [trig.question, trig.observedFailure, trig.expected].join('\n');
  const pii = scanPrivacy(caseText);
  if (pii.length) errors.push(`trigger looks like private data (${pii.join(', ')})`);
  if (!STATES.includes(art.event?.state)) errors.push('event.state');
  errors.push(...historyErrors(art.event?.history, art.event?.state, 'event'));
  if (!Array.isArray(art.lessons)) errors.push('lessons must be an array');
  const ids = new Set();
  for (const l of art.lessons || []) {
    if (ids.has(l.id)) errors.push(`duplicate lesson ${l.id}`);
    ids.add(l.id);
    errors.push(
      ...validateLesson(l, { specificTerms: trig.specificTerms || [], artifactId: art.id }),
    );
  }
  if ((art.lessons || []).some((l) => l.status === 'active') && art.event?.state !== 'active')
    errors.push('a lesson is active only when its event is active');
  return { ok: errors.length === 0, errors };
}

/** Stable JSON (sorted keys) for hashing and idempotent ingestion. */
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`)
      .join(',')}}`;
  return JSON.stringify(v);
}
