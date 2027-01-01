/**
 * Valuation inputs from the market-data provider (Nov 2026). Server only. Every call goes
 * through the engine's cached `fmp()` (six-hour cache per path and parameters), is capped at
 * `ms`, and fails soft: a missing leg removes the metrics that need it, never the card.
 *
 *   fetchValuationHistory(ticker, { quote })   the quick ping's snapshot inputs: quarterly
 *                                              income, cash flow and balance sheets, daily
 *                                              market cap over the lookback, annual estimates
 *   fetchDeepValuation(ticker, { quote })      the deep research model: the above plus the
 *                                              profile (beta, industry), the 10-year Treasury
 *                                              yield, consensus revenue growth, and industry
 *                                              peers' trailing multiples
 */
import { valuationPrices, priceContractEnabled } from '@/lib/prices/sonar-valuation-prices';
import { fmp } from '@/lib/sonar/engine/sources-memo';
import { readProvider } from '@/lib/sonar/engine/provider';
import { buildValuationHistory, valuationSnapshot, LOOKBACK_YEARS } from './history';
import { buildValuationModel, peerComparison } from './model';
import { industryPeers } from './peers';
import { canonicalFromFmp, ttm as ttmOf } from '@/lib/sonar/finmodel/periods';

const num = (v) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) ? n : null;
};
const first = (d) => (Array.isArray(d) ? d[0] : d) || null;

/** The provider payloads behind the history (run alongside the dossier's own legs). */
export async function fetchValuationRaw(ticker, { ms = 3500, now = new Date(), read = fmp } = {}) {
  const t = String(ticker || '').toUpperCase();
  const from = new Date(now);
  /* One extra year so the first month-ends have four filed quarters behind them. */
  from.setUTCFullYear(from.getUTCFullYear() - LOOKBACK_YEARS - 1);
  const [income, cashflow, balance, caps, estimates] = await Promise.all([
    read('income-statement', { symbol: t, period: 'quarter', limit: 28 }, ms),
    read('cash-flow-statement', { symbol: t, period: 'quarter', limit: 28 }, ms),
    read('balance-sheet-statement', { symbol: t, period: 'quarter', limit: 28 }, ms),
    read(
      'historical-market-capitalization',
      {
        symbol: t,
        from: from.toISOString().slice(0, 10),
        to: now.toISOString().slice(0, 10),
        limit: 2000,
      },
      ms,
    ),
    read('analyst-estimates', { symbol: t, period: 'annual', limit: 6 }, ms),
  ]);
  return { income, cashflow, balance, caps, estimates };
}

/** The quick ping's valuation snapshot from fetched payloads and the quote, or null. */
export function snapshotFromRaw(raw, { quote = null, now = new Date() } = {}) {
  try {
    if (!raw || !Array.isArray(raw.caps) || !raw.caps.length) return null;
    return valuationSnapshot(buildValuationHistory({ ...raw, quote }, { now }));
  } catch {
    return null;
  }
}

async function peerRow(t, ms, read = fmp) {
  const [r, k, g, p] = await Promise.all([
    read('ratios-ttm', { symbol: t }, ms),
    read('key-metrics-ttm', { symbol: t }, ms),
    read('financial-growth', { symbol: t, period: 'annual', limit: 1 }, ms),
    read('profile', { symbol: t }, ms),
  ]);
  const R = first(r) || {};
  const K = first(k) || {};
  const G = first(g) || {};
  const P = first(p) || {};
  const pe = num(R.priceToEarningsRatioTTM ?? R.peRatioTTM);
  const fcfY = num(K.freeCashFlowYieldTTM);
  return {
    ticker: t,
    name: P.companyName || t,
    industry: P.industry || null,
    /* Sonar 6.6: sector, listing currency and enterprise value for the modelling engine. */
    sector: P.sector || null,
    currency: P.currency || null,
    ev: num(K.enterpriseValueTTM ?? K.enterpriseValue),
    marketCap: num(K.marketCap ?? P.marketCap ?? P.mktCap),
    pe: pe != null && pe > 0 ? pe : null,
    evEbitda: num(K.evToEBITDATTM ?? K.enterpriseValueOverEBITDATTM),
    ps: num(R.priceToSalesRatioTTM),
    fcfYield: fcfY != null ? fcfY * 100 : null,
    revenueGrowth:
      num(G.revenueGrowth ?? G.growthRevenue) != null
        ? num(G.revenueGrowth ?? G.growthRevenue) * 100
        : null,
    operatingMargin:
      num(R.operatingProfitMarginTTM) != null ? num(R.operatingProfitMarginTTM) * 100 : null,
    beta: num(P.beta),
    price: num(P.price),
    listed: P.ipoDate ? String(P.ipoDate).slice(0, 10) : null,
  };
}

/**
 * A company and its industry peers on the same trailing measures, with the peer medians:
 * peerComparison() output, or null when the company or its peers cannot be read.
 */
export async function fetchPeerSet(ticker, { ms = 5000, max = 6 } = {}) {
  const t = String(ticker || '').toUpperCase();
  try {
    const subject = await peerRow(t, ms);
    const sel = industryPeers(subject.industry, t, { max });
    const peers = (
      await Promise.all(sel.peers.map((p) => peerRow(p, ms).catch(() => null)))
    ).filter((p) => p && (p.pe != null || p.evEbitda != null || p.ps != null));
    if (!peers.length) return null;
    return peerComparison(subject, peers, sel.logic);
  } catch {
    return null;
  }
}

/**
 * The latest stored close for a ticker within 10 days (price_data_cache, written by the
 * price sync jobs from licensed sources), or null. Nov 28 2026: deep runs called
 * fetchDeepValuation without a quote, so the DCF never had a price even when the cache held
 * yesterday's close. A missing price stays missing: nothing is estimated.
 */
export async function storedClose(admin, ticker, now = new Date(), env = process.env) {
  if (!admin) return null;
  const since = new Date(now.getTime() - 10 * 86400000).toISOString().slice(0, 10);
  const asOf = now.toISOString().slice(0, 10);
  /* Sonar 6.5: the shared price contract (lib/prices/sonar-valuation-prices.js), only behind
     SONAR_PRICE_CONTRACT=1 (off by default; shadow-compare first, docs/SONAR_6_4_INTEGRATION
     _COMPATIBILITY.md section 7). Same { price, asOf, source } shape, plus provenance
     (provider, adjustment, currency, age, contract). SONAR_PRICE_SYNC is not read here. */
  if (priceContractEnabled(env)) {
    const t = String(ticker || '').toUpperCase();
    const { data, error } = await admin
      .from('price_data_cache')
      .select('ticker, date, close, adj_close, volume')
      .eq('ticker', t)
      .gte('date', since)
      .lte('date', asOf)
      .order('date', { ascending: false })
      .limit(1);
    if (error || !data?.length) return null;
    const p = valuationPrices({ cacheRows: data, asOf }).prices[t];
    return p ? { ...p, source: 'stored_close' } : null;
  }
  const { data, error } = await admin
    .from('price_data_cache')
    .select('date, close')
    .eq('ticker', String(ticker || '').toUpperCase())
    .gte('date', since)
    .lte('date', asOf)
    .order('date', { ascending: false })
    .limit(1);
  if (error || !data?.length) return null;
  const c = Number(data[0].close);
  if (!Number.isFinite(c) || c <= 0) return null;
  return { price: c, asOf: String(data[0].date).slice(0, 10), source: 'stored_close' };
}

/** The deep research valuation model, or null. */
export const fetchDeepValuation = async (ticker, opts) => (await readValuation(ticker, opts)).model;

/**
 * The model, and the figures it was built from (scenario/valuation-case.js). A company the model refuses (a
 * loss, no beta, listed last month) still has figures, and they used to be dropped with it.
 *
 * `outcomes`: what happened to each read of the company itself, by name (engine/provider.js outcomeOf).
 */
export async function readValuation(
  ticker,
  {
    quote = null,
    ms = 6000,
    now = new Date(),
    priceLookup = null,
    capexTerminalPct = null,
    question = '',
    previousModel = null,
    /* Companies the question compares this one with, which join its industry peers. */
    also = [],
  } = {},
) {
  const t = String(ticker || '').toUpperCase();
  const outcomes = {};
  const read = async (path, params, wait) => {
    const r = await readProvider(path, params, wait);
    outcomes[path] = r.outcome;
    return r.data;
  };
  try {
    /* A live quote's price first; otherwise the stored close (dated and labelled). */
    if (!(num(quote?.price) > 0) && priceLookup) {
      const sc = await Promise.resolve(priceLookup(t)).catch(() => null);
      if (sc?.price > 0)
        quote = { ...(quote || {}), price: sc.price, asOf: sc.asOf, source: sc.source };
    }
    const tFrom = new Date(now.getTime() - 14 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const [raw, subject, treasury] = await Promise.all([
      fetchValuationRaw(t, { ms, now, read }),
      peerRow(t, ms, read),
      fmp('treasury-rates', { from: tFrom, to: now.toISOString().slice(0, 10) }, ms),
    ]);
    const capped = Array.isArray(raw.caps) && raw.caps.length > 0;
    const history = buildValuationHistory({ ...raw, quote }, { now });
    const tr = (Array.isArray(treasury) ? treasury : [])
      .filter((r) => num(r?.year10) != null)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    /* Consensus revenue growth for the next fiscal year against the trailing revenue. */
    const today = now.toISOString().slice(0, 10);
    const nextFy = (Array.isArray(raw.estimates) ? raw.estimates : [])
      .filter((r) => String(r?.date || '') > today && num(r?.revenueAvg) != null)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    const consensusGrowth =
      nextFy && history.ttm?.revenue > 0 ? num(nextFy.revenueAvg) / history.ttm.revenue - 1 : null;
    const sel = industryPeers(subject.industry, t, { max: 6 });
    sel.peers = [...new Set([...also, ...sel.peers])].filter((p) => p && p !== t).slice(0, 7);
    /* QA Nov 29: peer ratio rows and peer statements are fetched in one parallel wave (the
       statements only need the ticker), not one wave after the other. Bounded at the
       selected peers (max 6): 4 ratio calls + 2 statement calls each, all cached 6 hours. */
    const [rows, statements] = await Promise.all([
      Promise.all(sel.peers.map((p) => peerRow(p, ms).catch(() => null))),
      Promise.all(sel.peers.map((p) => peerStatements(p, ms).catch(() => null))),
    ]);
    const peers = rows.filter((p) => p && (p.pe != null || p.evEbitda != null || p.ps != null));
    /* Sonar 6.6: statement components for the selected peers. */
    const components = rows
      .map((row, k) =>
        row && peers.includes(row) && statements[k] ? peerComponents(row, statements[k]) : null,
      )
      .filter(Boolean);
    const t0 = history.ttm || {};
    const reportedCurrency =
      (Array.isArray(raw.income) ? raw.income : []).find((r) => r?.reportedCurrency)
        ?.reportedCurrency || null;
    const inputs = caseInputs({
      ticker: t,
      raw,
      history,
      subject,
      peers,
      logic: sel.logic,
      treasury: tr,
      reportedCurrency,
      quote,
      outcomes,
      now,
    });
    /* The model weighs debt against a market value over time, which a first-day listing does not have. */
    if (!capped) return { model: null, inputs };
    const build = (x) => {
      try {
        return buildValuationModel(x);
      } catch {
        return null;
      }
    };
    const model = build({
      history,
      market: { beta: subject.beta, riskFree: tr ? num(tr.year10) / 100 : null },
      consensusGrowth,
      peers,
      peerLogic: { ...sel.logic, treasuryDate: tr?.date || null },
      subject,
      capexTerminalPct,
      question,
      previousModel,
      peerComponents: components,
      subjectRow: {
        revenue: t0.revenue ?? null,
        ebit: t0.operatingIncome ?? null,
        ebitda: t0.ebitda ?? null,
        netIncome: t0.netIncome ?? null,
        fcf: t0.fcf ?? null,
        marketCap: history.current?.marketCap ?? null,
        revenueGrowth:
          history.growth?.revenueYoyPct != null ? history.growth.revenueYoyPct / 100 : null,
        revenueGrowthBasis: 'ttm_yoy',
        operatingMargin:
          t0.revenue > 0 && t0.operatingIncome != null ? t0.operatingIncome / t0.revenue : null,
      },
      meta: {
        ticker: t,
        name: subject.name || t,
        currency: reportedCurrency,
        priceCurrency: subject.currency || null,
        treasuryDate: tr?.date || null,
        industry: subject.industry || null,
        sector: subject.sector || null,
        valuationDate: now.toISOString().slice(0, 10),
        marketCapAsOf: history.current?.marketCapAsOf || null,
        peerUniverse: sel.logic?.note || null,
      },
    });
    return { model, inputs };
  } catch {
    return { model: null, inputs: null };
  }
}

/** What a valuation needs, each with its date. A figure that was not read is null. Nothing is estimated. */
function caseInputs({
  ticker,
  raw,
  history: h,
  subject,
  peers,
  logic,
  treasury,
  reportedCurrency,
  quote,
  outcomes,
  now,
}) {
  const c = h.current || {};
  const rows = (x) => (Array.isArray(x) ? x : []);
  const latest = (x) =>
    rows(x)
      .filter((r) => r?.date)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
  const quarters = rows(raw.income)
    .filter((r) => r?.date && num(r.revenue) != null)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((r) => ({
      end: String(r.date).slice(0, 10),
      revenue: num(r.revenue),
      operatingIncome: num(r.operatingIncome),
    }));
  const book = latest(raw.balance);
  return {
    ticker,
    name: subject.name && subject.name !== ticker ? subject.name : null,
    sector: subject.sector || null,
    industry: subject.industry || null,
    listed: subject.listed || null,
    currency: reportedCurrency,
    priceCurrency: subject.currency || null,
    price: num(quote?.price) ?? subject.price ?? null,
    priceAsOf: quote?.asOf || null,
    marketCap: c.marketCap ?? subject.marketCap ?? null,
    marketCapAsOf: c.marketCap != null ? c.marketCapAsOf : now.toISOString().slice(0, 10),
    ttm: h.ttm || null,
    revenueGrowth: h.growth?.revenueYoyPct != null ? h.growth.revenueYoyPct / 100 : null,
    quarters: quarters.slice(0, 8),
    cash: c.cash ?? null,
    debt: c.debt ?? null,
    minority: c.minority ?? null,
    balanceAsOf: book ? String(book.date).slice(0, 10) : null,
    bookEquity: num(book?.totalStockholdersEquity ?? book?.totalEquity),
    beta: subject.beta,
    riskFree: treasury ? num(treasury.year10) / 100 : null,
    riskFreeAsOf: treasury?.date || null,
    estimates: rows(raw.estimates)
      .filter((r) => r?.date && num(r.revenueAvg) > 0)
      .map((r) => ({
        end: String(r.date).slice(0, 10),
        revenue: num(r.revenueAvg),
        analysts: num(r.numAnalystsRevenue ?? r.numberAnalystEstimatedRevenue),
      }))
      .sort((a, b) => a.end.localeCompare(b.end)),
    peers: peers.map((p) => ({
      ticker: p.ticker,
      name: p.name,
      marketCap: p.marketCap,
      ev: p.ev,
      pe: p.pe,
      ps: p.ps > 0 ? p.ps : null,
      evEbitda: p.evEbitda > 0 ? p.evEbitda : null,
      revenueGrowth: p.revenueGrowth != null ? p.revenueGrowth / 100 : null,
      operatingMargin: p.operatingMargin != null ? p.operatingMargin / 100 : null,
      beta: p.beta,
    })),
    peerNote: logic?.note || null,
    outcomes,
  };
}

/**
 * Sonar 6.6: a peer's trailing numerators and denominators from its own filed quarters
 * (bounded: two cached statement calls per peer). TTM only from four consecutive quarters;
 * otherwise the figure stays missing.
 */
async function peerStatements(ticker, ms) {
  const [inc, cf] = await Promise.all([
    /* Eight quarters: the trailing year and the one before it, so revenue growth is a
       trailing year-over-year figure on the same basis as the subject's. */
    fmp('income-statement', { symbol: ticker, period: 'quarter', limit: 8 }, ms),
    fmp('cash-flow-statement', { symbol: ticker, period: 'quarter', limit: 5 }, ms),
  ]);
  return { inc, cf };
}

function peerComponents(row, { inc, cf }) {
  const facts = canonicalFromFmp(
    { income: Array.isArray(inc) ? inc : [], cashflow: Array.isArray(cf) ? cf : [] },
    { ticker: row.ticker },
  );
  const sum = (concept) => {
    const q = facts
      .filter((f) => f.concept === concept)
      .map((f) => ({ value: f.value, periodEnd: f.periodEnd }));
    return ttmOf(q);
  };
  const rev = sum('revenue');
  const oi = sum('operatingIncome');
  const da = sum('da');
  const ni = sum('netIncome');
  const ocf = sum('operatingCashFlow');
  const capex = sum('capex');
  const currency = facts.find((f) => f.currency)?.currency || null;
  /* Trailing year against the four quarters before it (both must be four consecutive
     quarters); otherwise growth stays missing rather than borrowed from another basis. */
  const revQ = facts
    .filter((f) => f.concept === 'revenue')
    .map((f) => ({ value: f.value, periodEnd: f.periodEnd }))
    .sort((a, b) => String(b.periodEnd).localeCompare(String(a.periodEnd)));
  const seam =
    revQ.length >= 8
      ? (Date.parse(revQ[3].periodEnd) - Date.parse(revQ[4].periodEnd)) / 86400000
      : null;
  const priorRev =
    seam != null && seam >= 80 && seam <= 100 ? ttmOf(revQ.slice(4, 8)) : { value: null };
  const revYoy = rev.value != null && priorRev.value > 0 ? rev.value / priorRev.value - 1 : null;
  return {
    ticker: row.ticker,
    name: row.name,
    industry: row.industry,
    sector: row.sector,
    currency,
    period: { basis: 'ttm', end: rev.periodEnd || null },
    marketCap: row.marketCap,
    ev: row.ev,
    revenue: rev.value,
    ebit: oi.value,
    ebitda: oi.value != null && da.value != null ? oi.value + da.value : null,
    netIncome: ni.value,
    fcf: ocf.value != null && capex.value != null ? ocf.value - capex.value : null,
    revenueGrowth: revYoy,
    revenueGrowthBasis: revYoy != null ? 'ttm_yoy' : null,
    operatingMargin: row.operatingMargin != null ? row.operatingMargin / 100 : null,
  };
}

const fmtX = (v) => `${Number(v).toFixed(1)}x`;
const ordinal = (p) => {
  const n = Math.round(p);
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  return `${n}${s}`;
};

/**
 * The snapshot as one evidence snippet for the brief, so the brief's Valuation line cites
 * Ezana's computed history rather than restating a single multiple. Pure.
 */
export function valuationSnippet(snap, { name, ticker } = {}) {
  if (!snap?.rows?.length) return null;
  const parts = [];
  for (const r of snap.rows) {
    if (r.value == null) continue;
    const v = r.unit === '%' ? `${r.value.toFixed(2)}%` : fmtX(r.value);
    if (r.percentile != null)
      parts.push(
        `${r.label} ${v} (${ordinal(r.percentile)} percentile of ${r.observations} month-end observations over ${snap.lookbackYears} years, median ${r.unit === '%' ? `${r.median.toFixed(2)}%` : fmtX(r.median)}${r.direction === 'yield' ? '; a higher yield means a lower valuation' : ''})`,
      );
    else
      parts.push(
        `${r.label} ${v} (no historical percentile: ${String(r.note || 'insufficient history')
          .replace(/\.$/, '')
          .toLowerCase()})`,
      );
  }
  if (!parts.length) return null;
  return {
    corpus: 'valuation',
    title: `${name || ticker} valuation against its own history`,
    snippet: `Ezana's valuation history for ${name || ticker} (${ticker}) as of ${snap.asOf}: ${parts.join('; ')}.${snap.context ? ` Overall: ${snap.context.label.toLowerCase()} (${snap.context.basis}).` : ''} A percentile is position in the stock's own history, not a verdict on value.`,
    date: snap.asOf,
    meta: { ticker },
  };
}

/** Fetch and build the valuation snippet for a quick ping (cached payloads), or null. */
export async function valuationEvidence(ticker, { name = null, ms = 2500, now = new Date() } = {}) {
  const t = String(ticker || '').toUpperCase();
  const [raw, quote] = await Promise.all([
    fetchValuationRaw(t, { ms, now }),
    fmp('quote', { symbol: t }, ms),
  ]);
  return valuationSnippet(snapshotFromRaw(raw, { quote: first(quote), now }), { name, ticker: t });
}
