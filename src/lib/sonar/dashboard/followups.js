/**
 * Suggested follow-up questions (Nov 29 2026 response-experience repair).
 *
 * Deterministic: built from the question's research theme (tasks.js), the resolved subject,
 * what the answer actually holds (a 6.6 DCF, a technical section, the sections on the page)
 * and the related questions the run itself already returned. No model call is made here.
 *
 * Each suggestion says how it runs:
 *   kind 'model'  changes the current valuation model (parsed by finmodel/followup.js), so the
 *                 host sends it as a follow-up to this run and the saved DCF snapshot is reused
 *   kind 'ask'    a follow-up research question on this run's context
 *   kind 'new'    a new research run
 * Only questions an existing capability can answer are suggested; a model change is offered
 * only when the answer carries a DCF it can change.
 *
 * Pure and client-safe. Unit-tested in scripts/check-sonar-response-repair.mjs.
 */

import { parseAssumptionChanges } from '../finmodel/followup.js';

export const FOLLOWUPS_VERSION = 'sonar-followups-1';

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const pctText = (v) => `${Math.round(v * 100)}%`;
const possessive = (s) => (/s$/i.test(s) ? `${s}'` : `${s}'s`);

/* Near-duplicate test: token overlap of the content words. */
const STOP = new Set(
  'the a an of to in on for and or with is are was were be how what which who does do did has have its it this that these those by at from as if into over most more than'.split(
    ' ',
  ),
);
const tokens = (q) =>
  new Set(
    String(q || '')
      .toLowerCase()
      .replace(/[^a-z0-9% ]+/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1 && !STOP.has(w)),
  );
export function nearDuplicate(a, b) {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return false;
  let inter = 0;
  for (const w of x) if (y.has(w)) inter += 1;
  /* Jaccard overlap: two questions sharing a subject and a topic word are not duplicates. */
  const small = Math.min(x.size, y.size);
  /* ...but one that only adds words to the other (the same question, extended) is. */
  return inter / (x.size + y.size - inter) >= 0.7 || (small >= 3 && inter === small);
}

/* Theme templates for a named subject S (or the topic when there is no subject). */
function templates(theme, S, ctx) {
  const P = possessive(S);
  switch (theme) {
    case 'technical':
      return [
        {
          q: `How has ${P} RSI behaved after past oversold readings?`,
          kind: 'new',
          why: 'history of the same indicator',
        },
        {
          q: `How volatile has ${S} been over the last three months?`,
          kind: 'new',
          why: 'volatility',
        },
        {
          q: `How has ${S} performed against its sector this quarter?`,
          kind: 'new',
          why: 'relative performance',
        },
        {
          q: `What are the main risks for ${S} right now?`,
          kind: 'new',
          why: 'follow-up risk analysis',
        },
      ];
    case 'government':
      return [
        {
          q: `Which agencies account for most of ${P} contract awards?`,
          kind: 'ask',
          why: 'agency concentration',
        },
        {
          q: `How have ${P} federal awards changed by fiscal year?`,
          kind: 'ask',
          why: 'historical spending',
        },
        {
          q: `Which competitors win similar government contracts to ${S}?`,
          kind: 'new',
          why: 'competitor exposure',
        },
        {
          q: `How complete is the government contract coverage for ${S}?`,
          kind: 'ask',
          why: 'coverage caveats',
        },
      ];
    case 'ownership':
      return [
        {
          q: `Which institutions increased their ${S} positions most last quarter?`,
          kind: 'ask',
          why: 'largest increases',
        },
        {
          q: `How concentrated is ${P} institutional ownership?`,
          kind: 'ask',
          why: 'holder concentration',
        },
        {
          q: `How has ${P} institutional ownership changed over the past year?`,
          kind: 'ask',
          why: 'reporting changes',
        },
      ];
    case 'lobbying':
      if (ctx.topic === 'this topic') return [];
      return [
        {
          q: `How has lobbying spending on ${ctx.topic} changed since 2020?`,
          kind: 'ask',
          why: 'spending trend',
        },
        {
          q: `Which bills appear most often in ${ctx.topic} lobbying filings?`,
          kind: 'ask',
          why: 'filing evidence',
        },
        {
          q: `Which government agencies are lobbied most on ${ctx.topic}?`,
          kind: 'ask',
          why: 'targets of lobbying',
        },
      ];
    case 'macro':
      return [
        {
          q: `Which related indicators move with ${ctx.topic}?`,
          kind: 'new',
          why: 'related indicators',
        },
        {
          q: `How did ${ctx.topic} behave during the 2022 rate hikes?`,
          kind: 'new',
          why: 'a relevant period',
        },
        {
          q: `What happens to ${ctx.topic} if rates stay higher for longer?`,
          kind: 'new',
          why: 'an alternative scenario',
        },
      ];
    case 'leadership':
      return [
        {
          q: `What has ${S} disclosed about succession planning?`,
          kind: 'ask',
          why: 'disclosed plans',
        },
        {
          q: `How did ${S} stock react to past leadership changes?`,
          kind: 'new',
          why: 'market reaction',
        },
        {
          q: `Who are the longest-serving executives at ${S}?`,
          kind: 'new',
          why: 'bench strength',
        },
      ];
    case 'comparison':
      return [
        {
          q: 'Which of these companies has the strongest free cash flow margin?',
          kind: 'ask',
          why: 'cash generation',
        },
        {
          q: 'How do their valuations compare on EV/EBITDA?',
          kind: 'ask',
          why: 'relative valuation',
        },
        {
          q: 'How have they performed against the S&P 500 this year?',
          kind: 'new',
          why: 'relative performance',
        },
      ];
    case 'risk':
      if (S === 'this topic') return [];
      return [
        {
          q: `Which suppliers or regions concentrate ${P} exposure?`,
          kind: 'ask',
          why: 'concentration',
        },
        { q: `How have past disruptions affected ${S}?`, kind: 'new', why: 'precedent' },
        {
          q: `What should be monitored for ${S} over the next quarter?`,
          kind: 'ask',
          why: 'monitoring',
        },
      ];
    default:
      return S && S !== ctx.topic
        ? [
            { q: `What are the main risks for ${S} right now?`, kind: 'new', why: 'risk' },
            { q: `How has ${S} performed against its peers this year?`, kind: 'new', why: 'peers' },
          ]
        : [];
  }
}

/* The topic of a question with no company subject: a named macro series, the object of
   "on/about ..." ("lobbying on AI regulation"), else a neutral phrase. */
const MACRO_TOPICS = [
  [/\b(?:us |u\.s\. )?dollar\b/i, 'the US dollar'],
  [/\binterest rates?\b|\bfed\b/i, 'interest rates'],
  [/\binflation\b/i, 'inflation'],
  [/\btreasury yields?\b|\byields?\b/i, 'Treasury yields'],
  [/\boil\b/i, 'oil prices'],
];
export function topicOf(question) {
  const q = String(question || '').replace(/[?.!]+$/, '');
  const on = q.match(/\b(?:on|about|around)\s+((?:the\s+)?[a-z0-9][\w\s&-]{2,40})$/i);
  if (on) return on[1].trim();
  for (const [re, label] of MACRO_TOPICS) if (re.test(q)) return label;
  const sector = q.match(/\b(the\s+[a-z][\w\s-]{2,30}?\s+(?:sector|industry|market))\b/i);
  if (sector) return sector[1].trim();
  return 'this topic';
}

/* Valuation follow-ups that change the current model (only with a DCF to change). */
function modelTemplates(S, v, question) {
  const out = [];
  const P = possessive(S);
  if (num(v.wacc)) {
    const target = Math.ceil(v.wacc * 100 + 0.5);
    out.push({
      q: `How does a ${target}% WACC change the valuation?`,
      kind: 'model',
      why: 'discount rate',
    });
  }
  if (
    num(v.capexPct) &&
    /capex|capital (?:spending|expenditure)|free cash flow|fcf/i.test(question)
  )
    out.push({
      q: `What happens if ${P} capex stays at ${pctText(v.capexPct)} of revenue for five years?`,
      kind: 'model',
      why: 'capex path',
    });
  out.push({
    q: `Which assumptions contribute most to ${P} downside?`,
    kind: 'ask',
    why: 'drivers',
  });
  out.push({
    q: `Compare ${P} valuation with its closest peers`,
    kind: 'new',
    why: 'relative valuation',
  });
  return out;
}

/**
 * -> [{ q, kind: 'model'|'ask'|'new', why, source: 'model'|'template'|'run' }] (at most `max`)
 *
 *   question   the run's question
 *   theme      the dashboard theme (classifyTasks().theme)
 *   subject    { kind, label, id } from the research spec, or null
 *   valuation  { hasDcf, wacc, capexPct } from the 6.6 result, or null
 *   related    questions the run itself returned (run.related / report.related)
 */
export function suggestFollowUps({
  question = '',
  theme = 'general',
  subject = null,
  valuation = null,
  related = [],
  max = 4,
} = {}) {
  const S = String(subject?.label || subject?.id || '').trim();
  const topic = S || topicOf(question);
  const ctx = { topic };
  const pool = [];
  if (valuation?.hasDcf && S)
    for (const t of modelTemplates(S, valuation, question)) pool.push({ ...t, source: 'model' });
  if (S || !['technical', 'government', 'ownership', 'leadership'].includes(theme))
    for (const t of templates(valuation?.hasDcf ? 'valuation' : theme, S || topic, ctx))
      pool.push({ ...t, source: 'template' });
  for (const q of related || [])
    if (typeof q === 'string' && q.trim())
      pool.push({ q: q.trim(), kind: 'new', why: 'from this research', source: 'run' });

  const out = [];
  for (const s of pool) {
    if (out.length >= max) break;
    if (nearDuplicate(s.q, question)) continue;
    if (out.some((o) => nearDuplicate(o.q, s.q))) continue;
    /* A model change is offered only when the parser reads it as one (so it reuses the
       snapshot instead of starting an unrelated model). */
    if (s.kind === 'model' && parseAssumptionChanges(s.q).unrecognized) continue;
    out.push(s);
  }
  return out;
}

/** The valuation facts the suggestions read, from a valuation model (state.panels.valuation). */
export function valuationFacts(model) {
  const res = model?.modelling?.dcf?.result || null;
  if (!res) return null;
  const w = res.assumptions?.wacc;
  const wacc = typeof w === 'number' ? w : w?.value;
  const capex = res.years?.[0];
  return {
    hasDcf: num(res.perShare),
    wacc: num(wacc) ? wacc : null,
    capexPct: capex && num(capex.capex) && capex.revenue > 0 ? capex.capex / capex.revenue : null,
  };
}
