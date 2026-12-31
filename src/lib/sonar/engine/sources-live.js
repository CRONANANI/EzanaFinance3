/**
 * Runners for the live datasets of live-datasets.js. Each calls the cached loader its page uses,
 * so an answer and the page agree, and imports it only when its source is planned. SERVER ONLY;
 * the executor bounds each one and fails it softly.
 */
import {
  conflictEvidence,
  crowdEvidence,
  fundEvidence,
  fundsNamed,
  insiderEvidence,
  payEvidence,
  propertyEvidence,
  rankingEvidence,
  shippingEvidence,
  stakeEvidence,
} from './live-datasets';

export const LIVE_RUNNERS = {
  shipping_activity: async ({ query }) => {
    const { getSupplyChain } = await import('@/lib/eyes/store');
    return { items: shippingEvidence(await getSupplyChain(), query) };
  },
  armed_conflict: async ({ query, countries }) => {
    const { getConflictOverview } = await import('@/lib/ucdp/store');
    return { items: conflictEvidence(await getConflictOverview(), { question: query, countries }) };
  },
  crowd_forecasts: async ({ query }) => {
    const { openCrowdForecasts } = await import('@/lib/lighthouse/store');
    return { items: crowdEvidence(await openCrowdForecasts(500), query) };
  },
  fund_holdings: async ({ query, tickers }) => {
    const { getEtfFunds, getEtfFund, getEtfHolders } = await import('@/lib/titans/store');
    const { funds } = await getEtfFunds();
    const named = fundsNamed(funds, query).slice(0, 3);
    const ticker = tickers.find((t) => !named.some((f) => f.ticker === t)) || null;
    const [details, holders] = await Promise.all([
      Promise.all(named.map((f) => getEtfFund(f.seriesId))),
      ticker ? getEtfHolders(ticker) : [],
    ]);
    return { items: fundEvidence({ funds, details, holders, ticker }) };
  },
  executive_pay: async ({ query, tickers }) => {
    const { getExecCompTable } = await import('@/lib/titans/store');
    return { items: payEvidence(await getExecCompTable(), { tickers, question: query }) };
  },
  activist_stakes: async ({ query, tickers }) => {
    const { getActivistStakes } = await import('@/lib/titans/store');
    return {
      items: stakeEvidence(await getActivistStakes({ limit: 300 }), { tickers, question: query }),
    };
  },
  insider_trades: async ({ query, tickers }) => {
    const { getInsiderOverview, searchInsider } = await import('@/lib/titans/store');
    if (!tickers.length)
      return { items: insiderEvidence({ overview: await getInsiderOverview(), question: query }) };
    const each = await Promise.all(
      tickers
        .slice(0, 3)
        .map(async (ticker) =>
          insiderEvidence({ ticker, rows: await searchInsider({ ticker }), question: query }),
        ),
    );
    return { items: each.flat() };
  },
  country_rankings: async ({ query, countries }) => {
    const { getEmpireSnapshot } = await import('@/lib/empire-public-store');
    return { items: rankingEvidence(await getEmpireSnapshot(), { question: query, countries }) };
  },
  property_market: async () => {
    const { getCre } = await import('@/lib/eyes/store');
    return { items: propertyEvidence(await getCre()) };
  },
};
