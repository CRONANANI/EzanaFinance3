/**
 * Runners for the agency rulings, attention and campaign finance pages' own data (Dec 27 2026).
 * Each calls the cached loader its page uses, so an answer and the page agree and no upstream
 * request or table read is duplicated. The loader is imported when its source is planned, so
 * no other question carries it. SERVER ONLY; the executor bounds and fails each softly.
 */
import { ruleEvents } from '@/lib/sonar/cross/rules';
import { attentionEvidence, campaignEvidence, rulesEvidence } from './native-datasets';

export const NATIVE_RUNNERS = {
  federal_rules: async ({ query }) => {
    const { getFederalRegister } = await import('@/lib/federal-register/source');
    const data = await getFederalRegister();
    const rules = ruleEvents(data);
    return {
      items: rulesEvidence(data, query),
      /* Dated events, for a question that sets rules beside a company (sonar/cross/). */
      ...(rules.length ? { layout: { federalRules: { rules, from: data.since } } } : {}),
    };
  },
  public_attention: async ({ query }) => {
    const { getWikiAttention } = await import('@/lib/whispers/store');
    return { items: attentionEvidence(await getWikiAttention(), query) };
  },
  campaign_finance: async ({ query }) => {
    const { getCampaignFinanceOverview, CF_DEFAULT_CYCLE } =
      await import('@/lib/campaign-finance/load');
    const cycle = Number(/\b(2022|2024|2026)\b/.exec(query)?.[1]) || CF_DEFAULT_CYCLE;
    return { items: campaignEvidence(await getCampaignFinanceOverview(cycle), query) };
  },
};
