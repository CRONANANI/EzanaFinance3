/**
 * Sonar questions: which questions this reader sees on this page (Dec 27 2026).
 *
 *   resolveFamily   the page's question family, from the route and the page descriptor
 *   resolveLevel    the reader's level, from the app's own Elo tier, else their onboarding
 *                   answer, else the accessible set
 *   detectSignals   which of the figures on the page amount to a finding (research-signals.js)
 *   claimProblem    whether a question says more than its finding shows (question-claims.js)
 *   selectQuestions hard eligibility, then ranking (question-ranking.js), variety, no repeats,
 *                   at most five
 *
 * It selects; it never calls a model or the network, and it grants nothing. A question that
 * passes here still goes through the research route, which checks the plan, the quota and the
 * ownership of every portfolio again. A wrong level only changes the wording a reader sees.
 *
 * Pure and client-safe. Tested in scripts/check-sonar-questions.mjs.
 */
import { getSonarEntitlements } from '../entitlements.js';
import { experienceForTier } from '../../elo-tiers.js';
import { FAMILIES, ROUTES } from './question-registry.js';
import { cleanMetrics, detectSignals, sectorWord } from './research-signals.js';
import { RANKING, dimensions, scoreOf } from './question-ranking.js';
import { claimProblem } from './question-claims.js';
import { isWithheld } from '../capabilities/validation.js';

export const MAX_QUESTIONS = 5;
export const LEVELS = ['foundational', 'intermediate', 'advanced'];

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
  const tier = rated ? experienceForTier(elo.tier) : null;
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
  if (selected === 'consumer') return search.dataset === 'spending' ? 'consumer' : base;
  const subject = subjectOf(ctx, facts);
  if (selected && subject?.type === selected) return selected;
  /* A member of Congress on the watchlist is a congressional trading question. */
  if (selected === 'company' && ctx?.entity?.type === 'politician') return 'congress';
  return base;
}

/**
 * One page visit: the address, in one workspace. It ends when the reader goes to another page
 * and it owns the five-question limit. Choosing another company, country, portfolio or
 * benchmark, a period, a filter, an open panel or a refreshed figure stays the same visit.
 */
export const visitKey = (pathname, ctx) =>
  [
    String(pathname || '/').replace(/\/+$/, '') || '/',
    ctx?.workspace === 'organization' ? `org:${ctx.organizationId}` : 'personal',
  ].join('|');

/**
 * What the questions are about: the family, the subject, the portfolio and its benchmark. When
 * it changes, a question written for the old one is taken away and the rest of the visit's
 * questions are chosen again; the ones already shown still count. A period, a filter or a
 * refreshed figure is not in it.
 */
export function contextKeyOf(pathname, ctx, facts = {}, search = {}) {
  const family = resolveFamily(pathname, ctx, facts, search);
  const subject = subjectOf(ctx, facts);
  return [
    family || '',
    subject ? `${subject.type}:${subject.id}` : '',
    ctx?.portfolio ? `${ctx.portfolio.source}:${ctx.portfolio.benchmark}` : '',
  ].join('|');
}

/** Only the counts, shares and figures the engine reads. They stay in the browser. */
export function cleanFacts(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  const n = Number(f.holdings);
  if (f.holdings != null && Number.isInteger(n) && n >= 0) out.holdings = n;
  const w = Number(f.topWeight);
  if (f.topWeight != null && Number.isFinite(w) && w >= 0 && w <= 1) out.topWeight = w;
  if (f.funds != null && Number.isInteger(Number(f.funds))) out.funds = Number(f.funds);
  if (f.subject && typeof f.subject === 'object') out.subject = f.subject;
  const metrics = cleanMetrics(f.metrics);
  if (Object.keys(metrics).length) out.metrics = metrics;
  return out;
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
  /* Checked against the finding itself: a tracked topic that is a listed company. */
  'listed-topic': () => true,
};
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

const BENCHMARK_NAMES = {
  SPY: 'the S&P 500',
  QQQ: 'the Nasdaq 100',
  IWM: 'the Russell 2000',
  DIA: 'the Dow',
};

/* The words a question takes from the page or from its finding, or null when there are none. */
function wordFor(slot, s, signal) {
  const e = signal?.entity;
  switch (slot) {
    case 'company':
      return s.subject?.type === 'company' ? s.subject.name : null;
    case 'country':
      if (e?.type === 'country') return cleanEntityName(e.name);
      return s.subject?.type === 'country' ? s.subject.name : null;
    case 'holding':
      return e?.type === 'holding' ? cleanEntityName(e.name) || cleanEntityName(e.id) : null;
    case 'sector':
      return e?.type === 'sector' ? sectorWord(e.name) : null;
    case 'security':
      /* The ticker: a name could be read as another company. */
      return e?.type === 'security' ? cleanEntityName(e.id) : null;
    case 'topic':
      return e?.type === 'topic' ? cleanEntityName(e.name) : null;
    case 'benchmark':
      return s.benchmark;
    case 'benchmarkName':
      return BENCHMARK_NAMES[s.benchmark] || s.benchmark;
    case 'pf':
      return s.family === 'mock' || s.portfolio?.source === 'mock' ? 'mock portfolio' : 'portfolio';
    default:
      return null;
  }
}
function fill(text, s, signal) {
  let whole = true;
  const out = text.replace(/\{(\w+)\}/g, (_, slot) => {
    const w = wordFor(slot, s, signal);
    if (!w) whole = false;
    return w || '';
  });
  return whole ? out : null;
}

/* The kinds of research a visit should cover, coarser than a question's intent. */
export const OBJECTIVES = {
  'explain-concept': 'understand',
  'explain-business': 'understand',
  fundamentals: 'understand',
  trend: 'understand',
  methodology: 'understand',
  ranking: 'understand',
  performance: 'understand',
  coverage: 'understand',
  'explain-move': 'drivers',
  attribution: 'drivers',
  transmission: 'drivers',
  comparison: 'compare',
  risk: 'risk',
  exposure: 'risk',
  scenario: 'scenario',
  signal: 'connect',
  expectations: 'implications',
  policy: 'implications',
  briefing: 'implications',
};

/** A question about one company or country can be asked again about another. */
export const seenId = (id, subject) => (subject ? `${id}@${subject.id}` : id);
/* The same question is offered at most this often in one browser session. */
export const MAX_SHOWS_PER_SESSION = 3;

/**
 * Every question of the page's family with why it can or cannot be asked, best first.
 * Eligibility is a hard gate: a question that fails one check is never scored.
 */
export function rankQuestions({
  family,
  level = 'foundational',
  ctx = null,
  facts = {},
  plan = {},
  features = {},
  orgMember = false,
  seen = [],
  health = null,
  now = Date.now(),
  config = RANKING,
} = {}) {
  const fam = FAMILIES[family];
  if (!fam) return { eligible: [], rejected: [], signals: [], signalsRejected: [] };
  const s = {
    family,
    facts,
    subject: subjectOf(ctx, facts),
    portfolio: ctx?.portfolio || null,
    benchmark: ctx?.portfolio?.benchmark || 'SPY',
  };
  const { active: signals, rejected: signalsRejected } = detectSignals({
    family,
    metrics: facts.metrics,
    level,
    now,
  });
  const datasets = new Set(
    getSonarEntitlements({ planTier: plan.planTier || 0, version: plan.version || 'regular' })
      .datasets,
  );
  const shows = new Map();
  seen.forEach((id, i) => shows.set(id, { n: (shows.get(id)?.n || 0) + 1, last: i }));

  const check = (t, order) => {
    const no = (reason) => ({ t, reason });
    if (!t.levels.includes(level)) return no('level');
    if (isWithheld(t.evidence)) return no('withheld');
    if (health?.disabled?.includes(`${t.id}@${t.rev}`)) return no('disabled');
    if (!t.datasets.every((d) => datasets.has(d))) return no('plan_dataset');
    if (t.feature && features[t.feature] !== true) return no('plan_feature');
    if (t.council && !(orgMember && ctx?.workspace === 'organization')) return no('membership');
    const need = t.needs.find((n) => !NEEDS[n]?.(s));
    if (need) return no(`needs_${need}`);
    let signal = t.signal
      ? signals.find((x) => x.id === t.signal)
      : /* The first one its author listed, not the largest. */
        signals.find((x) => x.id === t.about.find((id) => signals.some((y) => y.id === id)));
    if (t.signal && !signal) return no('no_finding');
    /* A general question loses the finding it overstates; one written about it is refused. */
    const over = claimProblem(t.text, signal?.kind);
    if (over && (t.signal || !signal || claimProblem(t.text))) return no(`claims_${over}`);
    if (over) signal = null;
    if (t.needs.includes('listed-topic') && !signal?.entity?.ticker)
      return no('needs_listed-topic');
    const text = fill(t.text, s, signal);
    if (!text) return no('no_name');
    const before = shows.get(seenId(t.id, s.subject));
    if (before?.n >= MAX_SHOWS_PER_SESSION) return no('repeated');
    const dims = dimensions({
      template: t,
      order,
      signal: signal || null,
      config,
      usefulness: health?.usefulness?.[`${t.id}@${t.rev}`] ?? null,
    });
    return {
      t,
      text,
      signal: signal || null,
      dims,
      objective: OBJECTIVES[t.intent] || 'understand',
      /* Shown already: after every fresh one, the oldest first. */
      score: scoreOf(dims, config) - (before ? config.seenPenalty + before.last : 0),
    };
  };
  let rows = fam.questions.map(check);
  /* A portfolio page whose holdings are empty or not readable asks about the market instead.
     Holdings whose questions were all shown already do not: that would change the subject. */
  if (fam.fallback && !(facts.holdings > 0)) {
    if (!rows.some((r) => r.text)) rows = [...rows, ...fam.fallback.map(check)];
  }
  return {
    eligible: rows.filter((r) => r.text).sort((a, b) => b.score - a.score),
    rejected: rows.filter((r) => !r.text).map((r) => ({ id: r.t.id, reason: r.reason })),
    signals,
    signalsRejected,
  };
}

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
 *   seen       seenId()s shown in this session, one per showing, most recent last
 *   shown      questions already shown in this visit: they count toward the limit and the variety
 *   health     { disabled, usefulness } from question-usefulness.js
 */
export function selectQuestions({ shown = [], config = RANKING, ...input } = {}) {
  const { eligible } = rankQuestions({ config, ...input });
  const out = [];
  const limit = Math.max(0, (input.limit || MAX_QUESTIONS) - shown.length);
  const chosen = () => [...shown, ...out];
  /* Pages built from related ones (the Quant Lab, the Learning Center) have few of their own. */
  const own = eligible.filter((r) => !r.t.borrowed).length >= config.borrowedUntil;
  const rest = eligible.filter((r) => !shown.some((q) => q.id === r.t.id));
  while (out.length < limit) {
    let best = null;
    for (const r of rest) {
      if (r.taken) continue;
      const prior = chosen();
      if (
        prior.some(
          (q) => q.topic === r.t.topic || similarity(q.text, r.text) > config.maxSimilarity,
        )
      )
        continue;
      const count = (f) => prior.filter(f).length;
      if (r.signal && count((q) => q.signal === r.signal.id) >= config.maxPerSignal) continue;
      /* A question from a related page fills a gap; it does not make up the number. */
      if (own && r.t.borrowed && !r.signal && prior.length >= config.borrowedUntil) continue;
      const value =
        r.score -
        config.repeatObjective * count((q) => q.objective === r.objective) -
        (r.signal ? config.repeatSignal * count((q) => q.signal === r.signal.id) : 0) -
        (r.signal ? config.repeatCategory * count((q) => q.category === r.signal.category) : 0);
      if (!best || value > best.value) best = { r, value };
    }
    if (!best) break;
    best.r.taken = true;
    const { t, text, signal, objective } = best.r;
    out.push({
      id: t.id,
      rev: t.rev,
      text,
      intent: t.intent,
      topic: t.topic,
      objective,
      pair: t.pair,
      signal: signal?.id || null,
      category: signal?.category || null,
      kind: t.council ? 'council' : 'research',
      capability: t.council || null,
    });
  }
  return out;
}

/* Which questions this tab has shown, one entry per showing, newest last: template ids, with the
   ticker or country a page question was about. It stays in the tab. */
export const SEEN_KEY = 'ezana:sonar-questions:seen:v2';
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
    storage?.setItem(SEEN_KEY, JSON.stringify([...readSeen(storage), id].slice(-200)));
  } catch {
    /* storage unavailable: questions may repeat */
  }
}
