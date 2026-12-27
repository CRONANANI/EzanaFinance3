/**
 * What Sonar's financial measures mean, in one place (Phase IV, Dec 27 2026).
 *
 * The formulas and minimum observations stay in portfolio/analytics.js METHODS. This file adds
 * what a reader needs to interpret a result: unit, window, assumptions, what it does not say, and
 * the misreadings no answer may contain. It is read by
 *   - portfolio/words.js and answer.js, which write the calculated narrative
 *   - portfolio/synthesis.js and engine/engine.js, which give a writer the definitions it needs
 *   - synthesis.js checkSentence and engine/eval/answer-rubric.js, which refuse the misreadings
 *
 * Pure.
 */
import { METHODS } from '../portfolio/analytics.js';
import { SENSITIVITY_LABEL } from './labels.js';

export const INTERPRETATION_VERSION = 'interpretation-v1';

const M = (id, label, unit, window, says, assumes, not) => ({
  id,
  label,
  unit,
  window,
  method: METHODS[id] || null,
  says,
  assumes,
  not,
});

export const MEASURES = Object.fromEntries(
  [
    M(
      'correlation',
      'Correlation',
      'a number from -1 to 1',
      'daily returns on the days both series have a price',
      'how consistently two return series move in the same direction',
      'a linear relationship that was stable over the window',
      'how large the moves are, how often they agree, or proof that one causes the other',
    ),
    M(
      'r2',
      'R² (explained variation)',
      'a share of variance, 0% to 100%',
      'the same days as the correlation',
      'the share of past daily return variation a straight-line model on the benchmark explains, which is the correlation squared',
      'one benchmark and a linear fit',
      'proof that the benchmark caused those moves, or how accurate a prediction would be',
    ),
    M(
      'beta',
      'Beta',
      'percent move per 1% benchmark move',
      'the same days as the correlation',
      'the average size of the move that went with a 1% move in the benchmark',
      'past weights and a stable relationship',
      'a rule for any one day, a forecast, or a loss limit',
    ),
    M(
      'covariance',
      'Covariance',
      'return squared, annualized',
      'daily returns on shared days',
      'how two series vary together, in units that depend on how volatile each is',
      'a stable relationship over the window',
      'a strength that can be compared across pairs, which is what correlation is for',
    ),
    M(
      'trackingError',
      'Tracking error',
      'percent a year',
      'daily active returns on shared days',
      'how widely returns spread around the benchmark’s, above or below',
      'active returns that vary as they did in the window',
      'underperformance, a loss, or a mistake',
    ),
    M(
      'volatility',
      'Volatility',
      'percent a year',
      'daily returns in the window',
      'how widely daily returns spread around their average',
      'daily moves scaled to a year by the square root of trading days',
      'the largest possible loss, or a direction',
    ),
    M(
      'drawdown',
      'Largest fall',
      'percent from a peak',
      'the period shown',
      'the deepest fall from a previous high inside the period',
      'the period contains the conditions that matter',
      'the worst fall that can happen',
    ),
    M(
      'riskShare',
      'Share of measured risk',
      'percent of portfolio variance',
      'daily returns at today’s weights',
      'how much of the portfolio’s measured variance a holding accounts for',
      'today’s weights held through the window',
      'the chance that the holding falls',
    ),
    M(
      'effective',
      'Effective number of holdings',
      'a count',
      'today’s weights',
      'how many equal positions the weights are worth',
      'nothing about how holdings move together',
      'how many independent risks are held',
    ),
    M(
      'sharpe',
      'Sharpe ratio',
      'a ratio, annualized',
      'daily excess returns in the period',
      'return above the risk-free rate for each unit of volatility',
      'volatility is the risk that matters',
      'proof of skill, or a ratio that will repeat',
    ),
  ].map((m) => [m.id, m]),
);

/* Ideas that are easy to run together and are different questions. */
export const CONCEPTS = {
  diversification:
    'How many different sources of risk are held. A low correlation with an index does not show it: one volatile stock can have a low correlation and no diversification.',
  concentration: 'How much of the money, or of the risk, sits in a few holdings or one sector.',
  benchmarkExposure:
    'How much of the movement goes with a benchmark (beta and R²), whatever is owned.',
};

/* What a performance figure was measured on. */
export const BASIS = {
  recorded: {
    label: 'recorded account history',
    says: 'what the account itself was worth on those days',
  },
  practice: {
    label: 'recorded history of a mock account',
    says: 'what a simulated-money account was worth on those days',
  },
  holdings: {
    label: 'today’s holdings and weights',
    says: 'what is held now, and how those holdings moved over past prices',
  },
  replay: {
    label: 'replay of fixed weights over past prices',
    says: 'what those weights would have done, without dividends, costs, tax or trades. It is not the account’s history',
  },
  hypothetical: {
    label: 'hypothetical scenario',
    says: 'arithmetic on an assumed move. It has no probability and no date',
  },
};

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

/** R² in words that name the model and claim no cause. */
export const explainedVariation = (r2, benchmark) =>
  isNum(r2)
    ? `a straight-line model on ${benchmark} explains about ${Math.round(r2 * 100)}% of its past daily return variation`
    : null;

export { SENSITIVITY_LABEL };

/**
 * Everything a beta-times-a-fall figure rests on. It is arithmetic on one coefficient, so it is
 * never called a stress test.
 * @param {{ size, benchmark, observations?, from?, to?, weights?: 'current'|'historical' }} x
 */
export function sensitivityAssumptions({
  size,
  benchmark,
  observations = null,
  from = null,
  to = null,
  weights = 'current',
}) {
  const window = observations ? `, measured over ${observations} trading days` : '';
  const held = weights === 'current' ? 'today’s' : 'the account’s past';
  return {
    label: SENSITIVITY_LABEL,
    benchmark,
    move: -Math.abs(size),
    window: { observations, from, to },
    weights,
    betaStable: 'assumed',
    alphaIncluded: false,
    companySpecificRisk: 'excluded',
    note: `The market-fall figures are a ${SENSITIVITY_LABEL}: past beta to ${benchmark}${window} at ${held} weights, times the assumed fall. They assume beta stays the same, leave out alpha and company-specific losses, and are least reliable in an extreme market. They are not a full stress test.`,
  };
}

/* ── misreadings ───────────────────────────────────────────────────────── */

const B = String.raw`(?:the )?(?:s&p(?: 500)?|spy|qqq|nasdaq\S*|index|benchmark|market)`;
/* `(?:[^.]|\.\d)` stays inside one sentence and still crosses a decimal point. */
const RULES = [
  [
    'explained_is_not_caused',
    new RegExp(
      String.raw`\b${B}\b(?: \w+)? (?:caus(?:ed|es|ing)|drives?|drove|produced|is responsible for|determines?|determined)\b(?:[^.]|\.\d){0,60}\b(?:variation|variance|returns?|moves?|movements?|performance)\b`,
      'i',
    ),
    'explained variation is a statistical fit, not a cause',
  ],
  [
    'explained_is_not_caused',
    new RegExp(
      String.raw`\b(?:variation|variance|returns?|moves?|movements?)\b(?:[^.]|\.\d){0,40}\b(?:caused|driven|produced|determined) by ${B}\b`,
      'i',
    ),
    'explained variation is a statistical fit, not a cause',
  ],
  [
    'correlation_is_not_frequency',
    /\bcorrelat\w+\b(?:[^.]|\.\d){0,60}(?:\b\d+(?:\.\d+)?% of the time|\bhow often\b)|\bmoves? together \d+(?:\.\d+)?% of (?:the time|days)\b/i,
    'correlation is not how often two things agree',
  ],
  [
    'correlation_is_not_size',
    /\bcorrelation of -?0?\.\d+\b(?:[^.]|\.\d){0,50}\b(?:for every 1%|per 1%|for each 1%|times as much)/i,
    'the size of a move is beta, not correlation',
  ],
  [
    'tracking_error_is_not_a_loss',
    /\btracking error\b(?:[^.]|\.\d){0,50}\b(?:underperform\w*|lost|loss of|lagg?\w*)\b/i,
    'tracking error is a spread around the benchmark, in both directions',
  ],
  [
    'diversified_is_not_uncorrelated',
    /\b(?:low|lower|weak)\w* correlation (?:with|to) (?:[^.]|\.\d){1,20}\b(?:means?|shows?|proves?|so)\b(?:[^.]|\.\d){0,40}\bdiversified\b/i,
    'a low correlation with an index does not show diversification',
  ],
  [
    'sensitivity_is_not_a_stress_test',
    /\bbeta\b(?:[^.]|\.\d){0,80}\b(?:stress test shows|worst case|maximum loss|most (?:it|you) (?:can|could) lose)\b/i,
    'beta times a fall is a conditional estimate, not a worst case',
  ],
  [
    'volatility_is_not_max_loss',
    /\bvolatility\b(?:[^.]|\.\d){0,40}\b(?:maximum|largest possible|most (?:it|you) (?:can|could)) (?:loss|lose|fall)\b/i,
    'volatility is not the largest loss',
  ],
];
const DENIES = /\b(?:not|never|no|cannot|does not|doesn.t|isn.t|rather than|instead of)\b/i;

/** A correlation and an "explains N%" in one sentence must agree. */
function mismatchedR2(s) {
  const c = s.match(/\bcorrelation(?: of| is| was)? (-?0?\.\d+|-?1(?:\.0+)?)(?!\d)/gi);
  const e = s.match(
    /\bexplain(?:s|ed)? (?:only )?(?:about |around |roughly |approximately )?(\d+(?:\.\d+)?)%/i,
  );
  if (c?.length !== 1 || !e) return false;
  const v = Number(c[0].match(/-?\d*\.?\d+$/)[0]);
  /* The correlation is written to two decimals, so its square is known to about 1.6 points. */
  return Math.abs(v * v * 100 - Number(e[1])) > 1.6;
}

/**
 * The first misreading in a sentence, or null. A sentence that denies the misreading ("this does
 * not mean the index caused it") is fine.
 * @returns {{ id, why } | null}
 */
export function misreading(sentence) {
  const s = String(sentence || '');
  if (mismatchedR2(s))
    return { id: 'r2_is_correlation_squared', why: 'explained variation is correlation squared' };
  if (DENIES.test(s)) return null;
  for (const [id, re, why] of RULES) if (re.test(s)) return { id, why };
  return null;
}

/* Which definitions a writer needs, from words in a question or the kinds of its facts. */
const CUES = [
  ['correlation', /\bcorrelat\w+|\bmove together\b/i],
  ['r2', /\bR²|\br-?squared\b|\bexplain\w* (?:variation|variance)\b/i],
  ['beta', /\bbeta\b|\bmarket sensitivity\b/i],
  ['covariance', /\bcovarian\w+/i],
  ['trackingError', /\btracking error\b/i],
  ['volatility', /\bvolatil\w+/i],
  ['drawdown', /\bdraw-?down/i],
  ['sharpe', /\bsharpe\b/i],
];
const KIND = { explained: 'r2' };

/** @param {{ kinds?: string[], text?: string }} x */
export function measuresIn({ kinds = [], text = '' }) {
  const want = new Set(kinds.map((k) => KIND[k] || k).filter((k) => MEASURES[k]));
  for (const [id, re] of CUES) if (re.test(text)) want.add(id);
  return Object.keys(MEASURES).filter((k) => want.has(k));
}

/** One line per measure for a writer: what it says and what it must not be used to say. */
export const definitionsFor = (ids) =>
  ids
    .map((id) => MEASURES[id])
    .filter(Boolean)
    .map((m) => `${m.label} (${m.unit}): ${m.says}. It is not ${m.not}.`);
