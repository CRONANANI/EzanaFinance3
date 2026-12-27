/**
 * Runs portfolio research with the app's own readers, plan check and model. SERVER ONLY.
 * The logic, and its authorization rules, are in run-core.js.
 */
import { unstable_cache } from 'next/cache';
import { getDailyOhlcv } from '@/lib/prices/daily-bars';
import { getDividendHistory } from '@/lib/prices/dividends';
import { fredObservations } from '@/lib/eyes/fred';
import { accessAllows, resolvePlanAccess } from '@/lib/billing/feature-access';
import { synthesizePrivate } from '@/lib/sonar/llm-providers';
import { runPortfolioResearch as run } from './run-core';

/* Public closes, one entry per ticker and day, shared by every reader. Splits only, from
   every source, so all holdings share one return definition. An empty answer throws so a
   provider hiccup is never cached. */
const getCloses = unstable_cache(
  async (ticker, from, to) => {
    const { bars, source } = await getDailyOhlcv(ticker, from, to, { priceReturn: true });
    if (!bars.length) throw new Error('no closes');
    return {
      candles: bars.map((b) => ({
        date: b.date,
        close: b.close,
        ...(b.volume ? { volume: b.volume } : {}),
      })),
      source,
      /* The second source reports one exchange's trades, a small part of the volume. */
      consolidated: source === 'fmp',
    };
  },
  ['sonar-portfolio-closes-v2'],
  { revalidate: 3 * 3600 },
);

const getDividends = unstable_cache(
  async (ticker, from) => {
    const rows = await getDividendHistory(ticker, from);
    if (!rows) throw new Error('no dividend history');
    return rows;
  },
  ['sonar-portfolio-dividends-v1'],
  { revalidate: 12 * 3600 },
);

const getMacro = unstable_cache(
  async (id, from) => {
    const rows = (await fredObservations(id, from)).filter((o) => o.value != null);
    if (!rows.length) throw new Error(`no observations for ${id}`);
    return rows;
  },
  ['sonar-portfolio-macro-v1'],
  { revalidate: 12 * 3600 },
);

/* Holding-level risk is the Quant Lab's calculation, so it follows the Quant Lab's plan. A
   failed plan check refuses. */
async function hasRiskPlan(user, admin) {
  const plan = await resolvePlanAccess(user, admin);
  return Boolean(plan.ok && accessAllows(plan, 'quant-lab'));
}

/** The interpretation step, or null when it is switched off or has no key. */
function completer(modelRouting) {
  if (process.env.SONAR_PORTFOLIO_SYNTHESIS === 'off' || !process.env.ANTHROPIC_API_KEY)
    return null;
  const model = process.env.SONAR_PORTFOLIO_MODEL || modelRouting?.standard;
  return ({ system, user, maxTokens }) =>
    synthesizePrivate({ system, user, maxTokens, ...(model ? { model } : {}), think: 'off' });
}

export const runPortfolioResearch = ({ modelRouting = null, ...args }) =>
  run({
    ...args,
    getCloses,
    hasRiskPlan,
    getDividends,
    getMacro,
    complete: completer(modelRouting),
  });
