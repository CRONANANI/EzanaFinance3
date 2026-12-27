/**
 * Is this a question about the reader's own portfolio, and what does it ask for? (Dec 27 2026)
 *
 * A portfolio question either says so ("my mock portfolio", "these holdings") or is asked on a
 * page that has a portfolio selected and refers to it ("this", "here", "the benchmark").
 * Anything else, including a question about a company asked on the portfolio page, is left to
 * the ordinary research route.
 *
 * Pure, deterministic, client-safe. Tested in scripts/check-sonar-portfolio.mjs.
 */
import { matchScenarios } from './scenarios.js';
import { DEFAULT_BENCHMARK, DEFAULT_PERIOD, cleanPortfolioContext } from './context.js';

/* "my portfolio", "our fund's holdings", "the holdings I own" */
const OWN =
  /\b(my|our)\b(?:\s+\w+){0,3}?\s+(portfolio|holdings?|positions?|allocation|investments|stocks|account|fund)\b|\b(stocks|shares|funds|holdings) (that )?I (own|hold)\b|\bwhat I (own|hold)\b/i;
/* A pointer that only means something with a selection on the page. */
const POINTER =
  /\b(this|these|the|here)\b(?:\s+\w+){0,2}?\s*(portfolio|holdings?|positions?|allocation|benchmark|chart|fund)\b|\b(diversif\w+|rebalanc\w+|stress[- ]?test) (this|it|these)\b/i;
const BARE =
  /\b(this|it|here|these|that)\b|\bam I\b|\b(do|did|should|can|could) I\b|\bI\b.{0,20}\b(under|out)-?perform/i;
/* Someone else's portfolio is a different question. */
const OTHERS =
  /\b(buffett|berkshire|ackman|burry|dalio|pelosi|congress\w*|senator|hedge funds?|institution\w*|13f)\b.{0,40}\b(portfolio|holdings?|positions?)|\b(portfolio|holdings?|positions?) of (?!my|our)\w+/i;
const WATCHLIST = /\bwatch-?lists?\b/i;

const BENCH_WORDS = [
  [/\b(s&p|s and p|sp ?500|spy)\b/i, 'SPY'],
  [/\b(nasdaq|qqq)\b/i, 'QQQ'],
  [/\b(russell|iwm|small[- ]caps?)\b/i, 'IWM'],
  [/\b(dow( jones)?|dia)\b/i, 'DIA'],
];
const PERIOD_WORDS = [
  [/\b(ytd|year to date|this year)\b/i, 'YTD'],
  [/\b(6|six)[- ]months?\b|\b6M\b/i, '6M'],
  [/\b(3|three)[- ]months?\b|\b3M\b|\b(this|last|past) quarter\b/i, '3M'],
  [/\b(1|one|a|last|past)[- ](year|12 months)\b|\b1Y\b|\b12 months\b/i, '1Y'],
  [/\b(1|one|a|last|past)[- ]month\b|\b1M\b/i, '1M'],
];
const SECTOR_WORDS = [
  [/\b(tech(nology)?|information technology|IT)\b/i, 'Information Technology'],
  [/\bhealth[- ]?care\b/i, 'Health Care'],
  [/\bfinancials?\b/i, 'Financials'],
  [/\benergy\b/i, 'Energy'],
  [/\bindustrials?\b/i, 'Industrials'],
  [/\butilit(y|ies)\b/i, 'Utilities'],
  [/\b(consumer )?staples\b/i, 'Consumer Staples'],
  [/\b(consumer )?discretionary\b/i, 'Consumer Discretionary'],
  [/\bmaterials\b/i, 'Materials'],
  [/\breal estate\b/i, 'Real Estate'],
  [/\bcommunications?( services)?\b/i, 'Communication Services'],
];
const OBJECTIVES = [
  [/\b(volatil\w+|smoother|steadier|lower[- ]risk)\b/i, 'volatility'],
  [/\b(beta|market sensitivity)\b/i, 'beta'],
  [/\bcorrelat\w+|\bmirror\w*|\btrack\w*/i, 'correlation'],
  [/\bdraw-?downs?|\blosses\b/i, 'drawdown'],
  [/\b(income|dividends?|yield)\b/i, 'income'],
  [/\b(international|abroad|overseas|global\w*|geograph\w*)\b/i, 'geography'],
];

const pctNear = (text, re) => {
  const m = String(text).match(re);
  const v = m ? Number(m[1]) : NaN;
  return Number.isFinite(v) && v >= 0 && v <= 100 ? v / 100 : null;
};

/** Named limits and shocks: "reduce ORCL to 15%", "tech to 40%", "tech falls 20%". */
export function readParams(question, { tickers = [], names = {} } = {}) {
  const q = String(question || '');
  const sector = SECTOR_WORDS.find(([re]) => re.test(q))?.[1] || null;
  const target = pctNear(q, /\b(?:to|under|below|at|of|cap\w*(?: at)?)\s+(\d{1,2}(?:\.\d+)?)\s?%/i);
  const shock = pctNear(
    q,
    /\b(?:falls?|drops?|declines?|loses?|down|sell-?off of|shock of)\s+(?:by\s+)?(\d{1,2}(?:\.\d+)?)\s?%/i,
  );
  const ticker =
    tickers.find((t) => new RegExp(`(^|[^A-Za-z])${t.replace('.', '\\.')}([^A-Za-z]|$)`).test(q)) ||
    tickers.find((t) => {
      const first = String(names[t] || '')
        .split(/[\s,.]+/)[0]
        .replace(/[^A-Za-z]/g, '');
      return first.length > 3 && new RegExp(`\\b${first}\\b`, 'i').test(q);
    }) ||
    null;
  const thisPosition = /\b(this|that|the|my) (largest |biggest |top )?(position|holding)\b/i.test(
    q,
  );
  return { sector, target, shock, ticker, thisPosition };
}

/**
 * @param {string} question
 * @param {{ pageType?: string|null, portfolio?: object|null } | null} page  cleaned page context
 * @param {{ portfolio?: object|null, focus?: string|null } | null} previous the last portfolio answer
 * @returns null when this is not a question about the reader's portfolio, else
 *   { scenarios, primary, source, benchmark, period, needsChoice, objective, refs }
 */
export function portfolioIntent(question, page = null, previous = null) {
  const q = String(question || '').trim();
  if (!q || OTHERS.test(q) || WATCHLIST.test(q)) return null;
  const selected = cleanPortfolioContext(page?.portfolio);
  const own = OWN.test(q);
  const scenarios = matchScenarios(q);
  const pointed =
    Boolean(selected) &&
    (POINTER.test(q) || (BARE.test(q) && scenarios.some((s) => s !== 'overview')));
  const continues =
    Boolean(previous?.portfolio) &&
    scenarios.some((s) => s !== 'overview' && s !== 'benchmark') &&
    (BARE.test(q) || POINTER.test(q));
  if (!own && !pointed && !continues) return null;

  const named = /\b(mock|paper|simulat\w+|practice)\b/i.test(q)
    ? 'mock'
    : /\b(connected|brokerage|real)\b/i.test(q)
      ? 'connected'
      : /\b(council|our fund|the fund)\b/i.test(q)
        ? 'fund'
        : null;
  const base = selected || cleanPortfolioContext(previous?.portfolio);
  return {
    scenarios: scenarios.length ? scenarios : ['overview'],
    primary: scenarios[0] || 'overview',
    /* An explicitly named portfolio wins over the page; the page wins over the last answer. */
    source: named || base?.source || null,
    benchmark: BENCH_WORDS.find(([re]) => re.test(q))?.[1] || base?.benchmark || DEFAULT_BENCHMARK,
    period: PERIOD_WORDS.find(([re]) => re.test(q))?.[1] || base?.period || DEFAULT_PERIOD,
    objective: OBJECTIVES.find(([re]) => re.test(q))?.[1] || null,
    refs: { own, pointed, fromPage: Boolean(selected), fromPrevious: !selected && Boolean(base) },
  };
}
