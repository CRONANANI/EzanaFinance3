/**
 * Runs portfolio research with the app's own price reader and plan check. SERVER ONLY.
 * The logic, and its authorization rules, are in run-core.js.
 */
import { unstable_cache } from 'next/cache';
import { getDailyBars } from '@/lib/prices/daily-bars';
import { accessAllows, resolvePlanAccess } from '@/lib/billing/feature-access';
import { runPortfolioResearch as run } from './run-core';

/* Public closes, one entry per ticker and day, shared by every reader. An empty answer throws
   so a provider hiccup is never cached. */
const getCloses = unstable_cache(
  async (ticker, from, to) => {
    const { candles } = await getDailyBars(ticker, from, to);
    if (!candles.length) throw new Error('no closes');
    return candles;
  },
  ['sonar-portfolio-closes-v1'],
  { revalidate: 3 * 3600 },
);

/* Holding-level risk is the Quant Lab's calculation, so it follows the Quant Lab's plan. A
   failed plan check refuses. */
async function hasRiskPlan(user, admin) {
  const plan = await resolvePlanAccess(user, admin);
  return Boolean(plan.ok && accessAllows(plan, 'quant-lab'));
}

export const runPortfolioResearch = (args) => run({ ...args, getCloses, hasRiskPlan });
