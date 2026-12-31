/**
 * Runs the real portfolio engine on a SYNTHETIC account (portfolio-fixtures.js) without a
 * database: for tests, the dev widget page and the report. What run-core.js would load is
 * supplied here from invented data; the calculation, the plan and the words are the app's.
 */
import { buildPortfolioAnswer } from '../portfolio/answer.js';
import { portfolioIntent } from '../portfolio/intent.js';
import { planPortfolio } from '../portfolio/plan.js';
import { fromReport } from '../portfolio/previous.js';
import { INDEX, MACRO, quarterly, withVolume } from './portfolio-fixtures.js';

/** Public data for a synthetic account. Tickers starting with ADR are based abroad; D pays. */
export function syntheticExtra(acc) {
  const held = acc.book.positions;
  const bars = Object.fromEntries(
    Object.entries(acc.closes).map(([t, b], i) => [
      t,
      withVolume(b, t.startsWith('THIN') ? 90_000 : 2e8 + i * 3e6),
    ]),
  );
  return {
    closes: bars,
    extra: {
      consolidated: Object.fromEntries(Object.keys(bars).map((t) => [t, true])),
      homeOf: Object.fromEntries(
        held
          .filter((p) => p.type === 'stock' && !p.ticker.startsWith('NEW'))
          .map((p) => [p.ticker, p.ticker.startsWith('ADR') ? 'NL' : 'US']),
      ),
      dividends: Object.fromEntries(
        held.map((p, i) => [
          p.ticker,
          p.ticker.startsWith('NEW')
            ? null
            : /^(DV|HL|FN|VT|VE|AGG)/.test(p.ticker)
              ? quarterly(0.4 + (i % 4) * 0.15, { growth: 0.05 })
              : [],
        ]),
      ),
      riskFree: MACRO.DGS3MO,
      macro: MACRO,
      sectorOf: {
        ...INDEX.sectorOf,
        ...Object.fromEntries(
          held.filter((p) => p.type === 'stock').map((p) => [p.ticker, p.sector]),
        ),
      },
      indexFund: INDEX.fund,
      funds: acc.funds || {},
      thesis: acc.thesis || null,
      contracts: acc.contracts || { contracts: [], revenue: {}, year: 2026 },
      congress: acc.congress || { trades: [], since: '2025-12-26' },
      insiders: acc.insiders || { trades: [], since: '2025-12-26' },
      disclosures: acc.disclosures || null,
      closed: acc.closed || [],
    },
  };
}

/** @returns {{ payload, intent, plan }} */
export function runSynthetic(
  question,
  acc,
  { page = undefined, previous = null, risk = true, drop = [] } = {},
) {
  const ctx =
    page === undefined
      ? { portfolio: { source: acc.book.source, benchmark: 'SPY', period: '6M' } }
      : page;
  const intent = portfolioIntent(question, ctx, previous);
  if (!intent) return { payload: null, intent: null, plan: null };
  const { closes, extra } = syntheticExtra(acc);
  for (const k of drop) delete extra[k];
  const payload = buildPortfolioAnswer({
    question,
    intent,
    book: { ...acc.book },
    closes,
    access: { risk },
    previous,
    extra,
    readAt: '2026-12-26T12:00:00Z',
  });
  return { payload, intent, plan: planPortfolio(question, intent) };
}

/** What the research route hands to the next question, from a stored answer. */
export const asPrevious = (p) => fromReport({ portfolio: p });
