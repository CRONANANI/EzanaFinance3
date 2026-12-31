/**
 * Portfolio page context (Dec 27 2026): which portfolio, benchmark and period a page has
 * selected. The client sends the SELECTION only, never a value: cleanPortfolioContext keeps
 * three enumerated choices and drops everything else, and the server reads the portfolio of
 * the signed-in user (or their verified organization) itself. There is no portfolio id to
 * forge: a source is 'mock', 'connected' or 'fund', always the caller's own.
 *
 * Pure and client-safe.
 */
import { BENCHMARKS, PERIODS } from '../../portfolio-research/model.js';
import { periodTag } from './period.js';

export const PORTFOLIO_SOURCES = {
  mock: { label: 'Mock portfolio', simulated: true },
  connected: { label: 'Connected portfolio', simulated: false },
  fund: { label: 'Council fund', simulated: false },
};
const BENCH = new Set(BENCHMARKS.map((b) => b.value));
export const DEFAULT_BENCHMARK = 'SPY';
export const DEFAULT_PERIOD = '6M';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const benchmarkLabel = (b) => BENCHMARKS.find((x) => x.value === b)?.label || b;

/** The selection, or null when there is none. Unknown values are dropped, not passed on. */
export function cleanPortfolioContext(p) {
  if (!p || typeof p !== 'object') return null;
  const source = Object.hasOwn(PORTFOLIO_SOURCES, String(p.source)) ? String(p.source) : null;
  if (!source) return null;
  return {
    source,
    benchmark: BENCH.has(p.benchmark) ? p.benchmark : DEFAULT_BENCHMARK,
    period: PERIODS.includes(p.period) ? p.period : DEFAULT_PERIOD,
  };
}

/** The body's page context as the research route reads it. */
export function cleanPageContext(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const portfolio = cleanPortfolioContext(raw.portfolio);
  const pageType = /^[a-z_]{2,24}$/.test(String(raw.pageType || '')) ? raw.pageType : null;
  const previousRunId = UUID.test(String(raw.previousRunId || '')) ? raw.previousRunId : null;
  return portfolio || pageType || previousRunId ? { pageType, portfolio, previousRunId } : null;
}

/** One selection, comparable: a changed key means the reader changed what they look at. */
export const contextKey = (p) => (p ? `${p.source}|${p.benchmark}|${p.period}` : '');

/** "Mock portfolio · SPY · 6M" */
export const contextLabel = (p) =>
  p
    ? [PORTFOLIO_SOURCES[p.source]?.label, p.benchmark, periodTag(p.period)]
        .filter(Boolean)
        .join(' · ')
    : '';

/**
 * What changed between the selection an answer used and the page's current one, in words, or
 * null. The answer keeps its own snapshot; it is never silently re-read as the new selection.
 */
export function contextChange(answered, current) {
  if (!answered || !current) return null;
  /* A period the question itself named does not go out of date with the page's. */
  const now = answered.asked ? { ...current, period: answered.period } : current;
  if (contextKey(answered) === contextKey(now)) return null;
  const parts = [];
  if (answered.source !== current.source)
    parts.push(PORTFOLIO_SOURCES[current.source]?.label.toLowerCase());
  if (answered.benchmark !== current.benchmark) parts.push(current.benchmark);
  if (answered.period !== now.period) parts.push(current.period);
  return `This answer used ${contextLabel(answered)}. The page now shows ${parts.join(', ')}. Ask again to use it.`;
}
