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
import { asksForChange, matchScenarios } from './scenarios.js';
import { mentionedCompanies } from '../company-mentions.js';
import { OBJECTIVES, readResearchIntent } from '../semantic/research-intent.js';
import { joinReading } from './reading.js';
import { findTicker, readObjectives } from './objectives.js';
import { SECTOR_WORDS } from './vocabulary.js';
import { readShocks } from '../scenario/stress.js';
import { DEFAULT_BENCHMARK, DEFAULT_PERIOD, cleanPortfolioContext } from './context.js';
import { isPeriod, readPeriod } from './period.js';

/* "my portfolio", "our fund's holdings", "the holdings I own", "my technology exposure" */
const OWN =
  /\b(my|our)\b(?:\s+\w+){0,3}?\s+(portfolio|holdings?|positions?|allocation|investments|stocks|companies|account|fund|exposure|dependence|diversification)\b|\b(stocks|shares|funds|holdings|companies|names) (that )?I (own|hold)\b|\bwhat I (own|hold)\b|\b(am|are) (I|we)\b.{0,30}\b(exposed|concentrated|diversified|overweight|underweight|hedged)\b/i;
/* A pointer that only means something with a selection on the page. */
const POINTER =
  /\b(this|these|the|here)\b(?:\s+\w+){0,2}?\s*(portfolio|holdings?|positions?|allocation|benchmark|chart|fund)\b|\b(diversif\w+|rebalanc\w+|stress[- ]?test) (this|it|these)\b/i;
const BARE =
  /\b(this|it|here|these|that)\b|\bam I\b|\b(do|did|should|can|could) I\b|\bI\b.{0,20}\b(under|out)-?perform/i;
/* "those strategies", "which of them": the options in the last answer, however the rest of the
   question is worded. */
const REFERS =
  /\b(these|those|the same|the (two|three|four|\d)|your)\s+(\w+\s+)?(strateg\w+|options?|ideas?|scenarios?|approach(es)?|allocations?)\b|\bwhich (one|of (them|these|those))\b|\b(compare|test) (them|these|those)\b/i;
/* Someone else's portfolio is a different question. */
const OTHERS =
  /\b(buffett|berkshire|ackman|burry|dalio|pelosi|congress\w*|senator|hedge funds?|institution\w*|13f)\b.{0,40}\b(portfolio|holdings?|positions?)|\b(portfolio|holdings?|positions?) of (?!my|our)\w+/i;
/* Doing something to the account with the company named. */
const CHANGES =
  /\b(add(?:ing)?|swap\w*|replac\w*|trim\w*|cut\w*|reduc\w*|sell\w*|rebalanc\w*|hedg\w*|diversif\w*|offset\w*)\b/i;
const WATCHLIST = /\bwatch-?lists?\b/i;

const BENCH_WORDS = [
  [/\b(s&p|s and p|sp ?500|spy)\b/i, 'SPY'],
  [/\b(nasdaq|qqq)\b/i, 'QQQ'],
  [/\b(russell|iwm|small[- ]caps?)\b/i, 'IWM'],
  [/\b(dow( jones)?|dia)\b/i, 'DIA'],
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
    /\b(?:falls?|fell|drops?|dropped|declines?|declined|loses?|lost|crash(?:es|ed)?|slides?|slid|down|sell-?off of|shock of)\s+(?:by\s+)?(\d{1,2}(?:\.\d+)?)\s?%/i,
  );
  const ticker = findTicker(q, { tickers, names });
  const thisPosition = /\b(this|that|the|my) (largest |biggest |top )?(position|holding)\b/i.test(
    q,
  );
  return { sector, target, shock, ticker, thisPosition };
}

/** Every shock the question states, with the holdings in hand: "tech falls 20% and rates rise 1%". */
export const shocksIn = (question, { tickers = [], names = {} } = {}) =>
  readShocks(question, {
    tickerOf: (t) => findTicker(t, { tickers, names }),
    sectorOf: (t) => SECTOR_WORDS.find(([re]) => re.test(t))?.[1] || null,
  });

/**
 * @param {string} question
 * @param {{ pageType?: string|null, portfolio?: object|null } | null} page  cleaned page context
 * @param {{ portfolio?: object|null, focus?: string|null } | null} previous the last portfolio answer,
 *   with the objectives it used
 * @returns null when this is not a question about the reader's portfolio, else
 *   { scenarios, primary, source, benchmark, period, objectives, refs }
 */
export function portfolioIntent(question, page = null, previous = null, now = Date.now()) {
  const q = String(question || '').trim();
  if (!q || WATCHLIST.test(q)) return null;
  const selected = cleanPortfolioContext(page?.portfolio);
  const own = OWN.test(q);
  /* "Has Congress been trading my holdings?" is about the reader's holdings. */
  if (OTHERS.test(q) && !(own && /\b(congress\w*|senators?)\b/i.test(q))) return null;
  const refersBack = Boolean(previous?.strategies?.length) && REFERS.test(q);
  /* What the question means, beside the words it uses (reading.js). A company it names keeps
     "Do I pay too much for Costco?" with the company. */
  const companies = mentionedCompanies(q);
  const read = readResearchIntent(q, {
    portfolio: Boolean(selected),
    company: own ? null : companies[0] || null,
    companies,
  });
  /* "Explain beta to me" asks what beta is, on a portfolio page too. */
  if (read.primary === 'definition' && !own && !POINTER.test(q)) return null;
  /* "How dependent is Lockheed on contracts, and who owns most of it?": "it" is the company the
     question names, not the portfolio the page has open. A question about adding, swapping or
     spreading keeps the portfolio. */
  const aboutCompany =
    companies.length > 0 &&
    !own &&
    !POINTER.test(q) &&
    read.objectives.some((o) => OBJECTIVES[o.id]?.subject === 'company' && o.score >= 3.4) &&
    !CHANGES.test(q) &&
    !['spread', 'alike', 'suppose'].some((i) => read.ideas.includes(i));
  if (aboutCompany) return null;
  const meansOwn = read.subject === 'portfolio' && Boolean(read.primary);
  const joined = joinReading(matchScenarios(q), read, q);
  const matched = joined.scenarios;
  /* "How would those have done historically?" compares them; "do those options fit my thesis?"
     asks about the thesis, with the same options. */
  /* "Rates rise one point" with a size is a shock to apply, not a question about past links. */
  const factorShock = shocksIn(q).some((s) => s.kind === 'factor');
  const scenarios =
    refersBack &&
    (!matched.length || ['diversification', 'construction', 'overview'].includes(matched[0]))
      ? ['strategy_history', ...matched.filter((s) => s !== 'strategy_history')]
      : matched;
  const pointed =
    Boolean(selected) &&
    (POINTER.test(q) || (BARE.test(q) && scenarios.some((s) => s !== 'overview')));
  const continues =
    Boolean(previous?.portfolio) &&
    scenarios.some((s) => s !== 'overview' && s !== 'benchmark') &&
    (refersBack || BARE.test(q) || POINTER.test(q));
  if (!own && !pointed && !continues && !meansOwn) return null;

  const named = /\b(mock|paper|simulat\w+|practice)\b/i.test(q)
    ? 'mock'
    : /\b(connected|brokerage|real)\b/i.test(q)
      ? 'connected'
      : /\b(council|our fund|the fund)\b/i.test(q)
        ? 'fund'
        : null;
  const base = selected || cleanPortfolioContext(previous?.portfolio);
  const asked = readPeriod(q, now);
  /* "Examine GLW's contribution" after "why am I up this week?" is still about the week. */
  const kept =
    !asked &&
    previous?.portfolio?.asked &&
    isPeriod(previous.portfolio.period) &&
    ['attribution', 'benchmark', 'drawdown'].includes(scenarios[0])
      ? previous.portfolio.period
      : null;
  /* "How did my portfolio do this month?" asks for the return over that month. */
  if (asked && (!scenarios.length || scenarios[0] === 'overview'))
    scenarios.splice(0, scenarios.length, 'benchmark');
  const all = factorShock ? [...new Set(['stress_test', ...scenarios])] : scenarios;
  return {
    scenarios: all.length ? all : ['overview'],
    primary: all[0] || 'overview',
    /* The economic series are read for it (run-core.js). */
    ...(factorShock ? { factorShock: true } : {}),
    refersBack,
    /* The question in the terms of semantic/research-intent.js, for the plan and the brief. */
    reading: joined.reading,
    /* An explicitly named portfolio wins over the page; the page wins over the last answer. */
    source: named || base?.source || null,
    benchmark: BENCH_WORDS.find(([re]) => re.test(q))?.[1] || base?.benchmark || DEFAULT_BENCHMARK,
    /* The period in the question, then the one the last answer was asked about, then the page's. */
    period: asked?.code || kept || base?.period || DEFAULT_PERIOD,
    /* What the page shows, for figures a short period has too few days for. */
    basePeriod: base?.period || DEFAULT_PERIOD,
    asked: asked || (kept ? { code: kept, words: previous.portfolio.asked } : null),
    /* Goals and constraints from the words alone; run-core reads them again with the holdings
       in hand, so "my Oracle position" resolves. */
    objectives: readObjectives(q, {
      previous: previous?.objectives,
      change: asksForChange(scenarios[0]),
    }),
    refs: { own, pointed, fromPage: Boolean(selected), fromPrevious: !selected && Boolean(base) },
  };
}
