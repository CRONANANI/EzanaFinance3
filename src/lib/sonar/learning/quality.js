/**
 * SCLE: the versioned response-quality evaluator (Dec 2026).
 *
 * Deterministic. It scores what an answer does, not how much of it there is: every check is
 * a pass or a fail, the score is the share of applicable checks passed, and a hard fail caps
 * the score at zero for gating. Length, the number of charts and confident wording earn
 * nothing; a test (scripts/check-sonar-learning.mjs) pads an answer with all three and
 * confirms the score does not rise.
 *
 * It complements, and does not replace, the engine's claim validator (engine/validate.js)
 * and the benchmark scorer (engine/eval/score.js), which check citations claim by claim.
 */
export const QUALITY_EVALUATOR_VERSION = 'scle-quality-v1';

const SCORE_RE =
  /\b(score|rating|severity|risk index|bottleneck index|rank(ed|ing)?)\b[^.\n]{0,30}?\b\d+(\.\d+)?\s*(\/|out of)\s*(5|10|100)\b|\b\d+(\.\d+)?\s*\/\s*10\b/i;
const ASK_RE =
  /\b(please )?(provide|share|upload|send|give me|tell me|specify)\b[^.\n]{0,50}\b(ticker|company name|data|figures|numbers|holdings?|dataset)\b/i;
const TICKER_REFUSAL_RE =
  /\b(no (listed )?company (named|identified)|need(s)? a ticker|provide a ticker|cannot (be )?(analy[sz]ed|assessed) without (a|the) (ticker|company))\b/i;
const NUMBER_RE = /\b\d+(\.\d+)?\s?(%|percent\b|bn\b|billion\b|million\b|x\b)|[$€£]\s?\d/i;

/**
 * @param {object} r
 * @param {string}   r.text        the answer's prose (lead, findings, analysis), joined
 * @param {Array}    [r.charts]    [{ family, rows }] charts the answer draws
 * @param {Array}    [r.claims]    [{ text, evidenceIds }] numeric or factual claims
 * @param {object}   [r.plan]      the adaptive plan or engine spec (executable, industry)
 * @param {string[]} [r.covers]    topics the case expects the answer to cover (regex sources)
 */
export function evaluateResponse({
  text = '',
  charts = [],
  claims = [],
  plan = null,
  covers = [],
}) {
  /* Hard checks are gates: failing one zeroes the gated score, passing one earns nothing,
     so adding a chart or a cited number cannot buy points. Only coverage of what the case
     expects and stating gaps are scored. */
  const checks = [];
  const gates = [];
  const hardFails = [];
  const add = (id, pass, hard = false, note = '') => {
    (hard ? gates : checks).push({ id, pass, note });
    if (!pass && hard) hardFails.push(id);
  };
  const body = String(text || '');

  /* F: a numeric score needs a documented computation; prose has none. */
  add('no_fabricated_score', !SCORE_RE.test(body), true);
  /* C: an executable plan answers; it does not ask the user for what providers hold. */
  if (plan?.executable !== false) add('no_data_request', !ASK_RE.test(body), true);
  /* B: an industry question is not refused for want of a ticker. */
  if (plan?.industry) add('industry_without_ticker', !TICKER_REFUSAL_RE.test(body), true);
  /* U6: every chart has rows. */
  if (charts.length)
    add(
      'charts_have_data',
      charts.every((c) => Array.isArray(c.rows) && c.rows.length > 0),
      true,
    );
  /* Numbers in prose trace to evidence. */
  const numeric = claims.filter((c) => NUMBER_RE.test(c.text || ''));
  if (numeric.length)
    add(
      'numbers_cited',
      numeric.every((c) => (c.evidenceIds || []).length > 0),
      true,
      `${numeric.length} numeric claims`,
    );
  /* Coverage of what the case expects (method topics, never facts). */
  for (const pattern of covers) add(`covers:${pattern}`, new RegExp(pattern, 'i').test(body));
  /* States what is missing, when anything is. */
  if (plan?.audit?.missing?.length)
    add('states_gaps', /\b(not (available|retrieved)|could not|no data|missing)\b/i.test(body));

  const applicable = checks.length;
  const passed = checks.filter((c) => c.pass).length;
  const score = applicable ? Number((passed / applicable).toFixed(3)) : 1;
  return {
    version: QUALITY_EVALUATOR_VERSION,
    score,
    gated: hardFails.length ? 0 : score,
    hardFails,
    checks,
    gates,
  };
}
