/**
 * Sonar questions: which questions this reader sees on this page (Dec 27 2026).
 *
 *   resolveFamily   the page's question family, from the route and the page descriptor
 *   resolveLevel    the reader's level, from the app's own Elo tier, else their onboarding
 *                   answer, else the accessible set
 *   selectQuestions eligibility, ranking, variety, no repeats, at most five
 *
 * It selects; it never calls a model or the network, and it grants nothing. A question that
 * passes here still goes through the research route, which checks the plan, the quota and the
 * ownership of every portfolio again. A wrong level only changes the wording a reader sees.
 *
 * Pure and client-safe. Tested in scripts/check-sonar-questions.mjs.
 */
import { getSonarEntitlements } from '../entitlements.js';
import { FAMILIES, ROUTES } from './question-registry.js';

export const MAX_QUESTIONS = 5;
export const LEVELS = ['foundational', 'intermediate', 'advanced'];

/* The app's Elo tier NAMES (lib/elo.js ELO_TIERS, stored on user_elo.tier). The thresholds
   stay there: this reads the tier the rating system already assigned. */
const LEVEL_BY_TIER = {
  novice: 'foundational',
  apprentice: 'foundational',
  strategist: 'intermediate',
  tactician: 'intermediate',
  master: 'advanced',
  grandmaster: 'advanced',
};
/* The onboarding questionnaire's result (profiles.investor_profile.level). */
const LEVEL_BY_ONBOARDING = {
  beginner: 'foundational',
  intermediate: 'intermediate',
  advanced: 'advanced',
  expert: 'advanced',
};

/**
 * An account nobody has rated yet reads as { tier: 'novice', rating 0 } from the API, which is
 * a placeholder and not a rating, so the onboarding answer is used instead.
 */
export function resolveLevel({ elo = null, onboarding = null } = {}) {
  const rated =
    Boolean(elo?.user_id) && (Number(elo.current_rating) > 0 || Number(elo.peak_rating) > 0);
  const tier = rated ? LEVEL_BY_TIER[String(elo.tier || '').toLowerCase()] : null;
  if (tier) return { level: tier, source: 'elo' };
  const onb = LEVEL_BY_ONBOARDING[String(onboarding || '').toLowerCase()];
  if (onb) return { level: onb, source: 'onboarding' };
  return { level: 'foundational', source: 'default' };
}

const LEGAL =
  /[,\s]+(incorporated|inc|corporation|corp|company|co|limited|ltd|plc|holdings?|group|n\.?v|s\.?a|ag|se|class [a-c]|common stock|the)\.?$/i;

/**
 * A name that is safe to place in a question: letters, digits and the few marks company and
 * country names use, one line, short. Anything else (markup, a sentence, an instruction) is
 * refused and the caller falls back to the ticker, or shows no question about it.
 */
export function cleanEntityName(raw, max = 28) {
  let s = String(raw || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.length > 80 || !/^[\p{L}\p{N}][\p{L}\p{N} .,&'’()/-]*$/u.test(s)) return null;
  s = s.replace(/\s*\([^)]*\)/g, '').trim();
  for (let i = 0; i < 4 && LEGAL.test(s); i += 1) s = s.replace(LEGAL, '').trim();
  s = s.replace(/[.,&/-]+$/, '').trim();
  return s && s.length <= max && s.split(' ').length <= 4 ? s : null;
}

const US = new Set(['US', 'USA']);
/* Countries with an OFAC country programme; the question is dropped everywhere else. */
const SANCTIONED = new Set(
  'RUS RU IRN IR PRK KP CUB CU SYR SY VEN VE BLR BY MMR MM SDN SD'.split(' '),
);

/** The page's subject: a listed company or a country, or null. */
export function subjectOf(ctx, facts = {}) {
  const e = ctx?.entity || facts.subject || null;
  if (!e) return null;
  if (e.type === 'country') {
    const name = cleanEntityName(e.name);
    return name ? { type: 'country', id: String(e.id).toUpperCase(), name } : null;
  }
  if (e.symbol && (!e.type || e.type === 'security'))
    return { type: 'company', id: e.symbol, name: cleanEntityName(e.name) || e.symbol };
  return null;
}

/** The question family for a page, or null (icon only). */
export function resolveFamily(pathname, ctx, facts = {}, search = {}) {
  const path = String(pathname || '/').replace(/\/+$/, '') || '/';
  if (ctx?.workspace === 'organization') return FAMILIES[ctx.pageType] ? ctx.pageType : null;
  if (ctx?.pageType === 'portfolio' && /^\/company-research/.test(path)) return 'portfolio';
  const route = ROUTES.find(([re]) => re.test(path));
  if (!route) return null;
  const [, base, selected] = route;
  if (selected === 'consumer') return search.dataset === 'spending' ? 'consumer' : null;
  const subject = subjectOf(ctx, facts);
  if (selected && subject?.type === selected) return selected;
  /* A member of Congress on the watchlist is a congressional trading question. */
  if (selected === 'company' && ctx?.entity?.type === 'politician') return 'congress';
  return base;
}

/**
 * What makes this page a different page for the sequence: the route, its subject and its
 * portfolio. Sorting, a chart period, a filter or a refreshed figure never changes it.
 */
export function sequenceKey(pathname, ctx, facts = {}, search = {}) {
  const family = resolveFamily(pathname, ctx, facts, search);
  const subject = subjectOf(ctx, facts);
  return [
    String(pathname || '/').replace(/\/+$/, '') || '/',
    ctx?.workspace === 'organization' ? `org:${ctx.organizationId}` : 'personal',
    family || '',
    subject ? `${subject.type}:${subject.id}` : '',
    ctx?.portfolio?.source || '',
  ].join('|');
}

/** Only counts and shares the engine reads. They stay in the browser. */
export function cleanFacts(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  const n = Number(f.holdings);
  if (f.holdings != null && Number.isInteger(n) && n >= 0) out.holdings = n;
  const w = Number(f.topWeight);
  if (f.topWeight != null && Number.isFinite(w) && w >= 0 && w <= 1) out.topWeight = w;
  if (f.funds != null && Number.isInteger(Number(f.funds))) out.funds = Number(f.funds);
  if (f.subject && typeof f.subject === 'object') out.subject = f.subject;
  return out;
}

/**
 * The facts of a list of holdings ({ value, type?, sector? } rows) that a page already shows.
 * The weight is rounded to 5%, so a ticking price is not a new fact.
 */
export function holdingFacts(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const values = list.map((r) => Math.max(0, Number(r?.value) || 0));
  const total = values.reduce((a, b) => a + b, 0);
  return {
    holdings: list.length,
    topWeight: total > 0 ? Math.round((Math.max(...values) / total) * 20) / 20 : null,
    funds: list.filter((r) => /\b(etf|fund)s?\b/i.test(`${r?.type || ''} ${r?.sector || ''}`))
      .length,
  };
}

/** Facts the first selection should wait a moment for, so a loading page is not misread. */
export function missingFacts(family, ctx, facts = {}) {
  return (FAMILIES[family]?.wait || []).filter((k) =>
    k === 'holdings'
      ? facts.holdings == null
      : k === 'company'
        ? Boolean(ctx?.entity) && !cleanEntityName(ctx.entity.name)
        : false,
  );
}

const NEEDS = {
  company: (s) => s.subject?.type === 'company',
  country: (s) => s.subject?.type === 'country',
  'not-us': (s) => s.subject?.type === 'country' && !US.has(s.subject.id),
  sanctioned: (s) => s.subject?.type === 'country' && SANCTIONED.has(s.subject.id),
  /* Unknown is not "has some": a question about holdings needs holdings that were read. */
  holdings: (s) => s.facts.holdings > 0,
  funds: (s) => s.facts.funds > 1,
};
/* Two holdings cannot be "too concentrated in one name" news; a third of the book can. */
const BOOSTS = { concentrated: (s) => s.facts.topWeight >= 0.3 };

const words = (t) =>
  new Set(
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N} ]/gu, ' ')
      .split(' ')
      .filter((w) => w.length > 3),
  );
/** Share of the shorter question's words that the other one repeats. */
export function similarity(a, b) {
  const x = words(a);
  const y = words(b);
  const n = Math.min(x.size, y.size);
  return n ? [...x].filter((w) => y.has(w)).length / n : 0;
}

const fill = (text, s) =>
  text
    .replace('{company}', s.subject?.name || '')
    .replace('{country}', s.subject?.name || '')
    .replace('{benchmark}', s.benchmark)
    .replace('{pf}', s.family === 'mock' ? 'mock portfolio' : 'portfolio');

/**
 * Up to five questions for this page and reader.
 *
 * @param {object} p
 *   family     resolveFamily()
 *   level      'foundational' | 'intermediate' | 'advanced'
 *   ctx        the merged page descriptor
 *   facts      cleanFacts() of what the page has already loaded
 *   plan       { planTier, version } from the reader's Sonar entitlements
 *   features   plan features the reader has ({ 'quant-lab': true })
 *   orgMember  an active council membership (council questions)
 *   seen       ids already shown in this session, most recent last
 */
export function selectQuestions({
  family,
  level = 'foundational',
  ctx = null,
  facts = {},
  plan = {},
  features = {},
  orgMember = false,
  seen = [],
} = {}) {
  const fam = FAMILIES[family];
  if (!fam) return [];
  const s = {
    family,
    facts,
    subject: subjectOf(ctx, facts),
    benchmark: ctx?.portfolio?.benchmark || 'SPY',
  };
  const datasets = new Set(
    getSonarEntitlements({ planTier: plan.planTier || 0, version: plan.version || 'regular' })
      .datasets,
  );
  const eligible = (t) =>
    t.levels.includes(level) &&
    t.needs.every((n) => NEEDS[n]?.(s)) &&
    t.datasets.every((d) => datasets.has(d)) &&
    (!t.feature || features[t.feature] === true) &&
    (!t.council || (orgMember && ctx?.workspace === 'organization'));

  let pool = fam.questions.filter(eligible);
  /* A portfolio page whose holdings are empty or not readable asks about the market instead. */
  if (!pool.length && fam.fallback) pool = fam.fallback.filter(eligible);

  const seenAt = new Map(seen.map((id, i) => [id, i]));
  const ranked = pool
    .map((t, order) => ({
      t,
      text: fill(t.text, s),
      score:
        100 -
        order +
        /* Written for this level alone beats written for two. */
        (t.levels.length === 1 ? 6 : 0) +
        (t.boost && BOOSTS[t.boost]?.(s) ? 40 : 0) -
        /* Shown already this session: after every fresh one, the oldest first. */
        (seenAt.has(t.id) ? 1000 + seenAt.get(t.id) : 0),
    }))
    .sort((a, b) => b.score - a.score);

  const out = [];
  const take = (strict) => {
    for (const r of ranked) {
      if (out.length >= MAX_QUESTIONS) return;
      if (out.includes(r)) continue;
      if (out.some((o) => o.t.topic === r.t.topic || similarity(o.text, r.text) > 0.75)) continue;
      if (strict && out.some((o) => o.t.intent === r.t.intent)) continue;
      out.push(r);
    }
  };
  take(true);
  take(false);
  return out.map(({ t, text }) => ({
    id: t.id,
    text,
    intent: t.intent,
    kind: t.council ? 'council' : 'research',
    capability: t.council || null,
  }));
}

/* Which questions this tab has shown: template ids only, newest last. */
export const SEEN_KEY = 'ezana:sonar-questions:seen:v1';
export function readSeen(storage) {
  try {
    const list = JSON.parse(storage?.getItem(SEEN_KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(-200) : [];
  } catch {
    return [];
  }
}
export function markSeen(storage, id) {
  try {
    storage?.setItem(
      SEEN_KEY,
      JSON.stringify([...readSeen(storage).filter((x) => x !== id), id].slice(-200)),
    );
  } catch {
    /* storage unavailable: questions may repeat */
  }
}
