/**
 * @fileoverview
 * World Bank Indicators API fetcher for the Empire backbone (no API key).
 *
 * Worldwide since phase 1 (Dec 19, 2026). The old fetcher joined every
 * country code into one URL path (fine for 60, fragile for 219) and, on a
 * failed page, returned what it had as if complete. Now:
 *   - one request per indicator to /v2/country/all/indicator/{id}, the same
 *     endpoint the macro_indicators pipeline uses, filtered to the registry
 *     codes (regional aggregates such as "World" or "Euro area" never enter);
 *   - every page walked, with the response shape validated ([meta, rows],
 *     meta.pages numeric, rows an array);
 *   - timeouts, retries with backoff and Retry-After, and a circuit breaker
 *     through the shared fetchJson();
 *   - an explicit result per indicator: { complete, pages, pagesRead, rows,
 *     countries, error }. A partial indicator is reported as partial and its
 *     rows are still returned, but the sync never calls such a run complete.
 *
 * Adding a World Bank metric = a row in METRIC_REGISTRY plus a row in
 * dimension_metric_map. Availability notes:
 *   co2_emissions_per_gdp (EN.ATM.CO2E.PP.GD) returns no rows: the World Bank
 *     retired it from WDI; production holds 0 observations.
 *   armed_forces_personnel (MS.MIL.TOTL.P1) ends in 2020 upstream.
 */

import { fetchJson } from '../../http/fetch-json.js';

/** @typedef {import('./types.js').SourceFetcher} SourceFetcher */
/** @typedef {import('./types.js').FetchedObservation} FetchedObservation */
/** @typedef {import('./types.js').MetricRegistryEntry} MetricRegistryEntry */

export const WB_BASE = 'https://api.worldbank.org/v2';
const PER_PAGE = 20000;
const MAX_PAGES = 25;
const TIMEOUT_MS = 30000;
const CONCURRENCY = 3;
const HEADERS = {
  accept: 'application/json',
  'user-agent': 'EzanaFinance/1.0 (+https://ezana.world)',
};

/** @type {Record<string, MetricRegistryEntry>} */
export const METRIC_REGISTRY = {
  // ─── Economic Output ───────────────────────────────────────────────
  gdp_current_usd: { seriesId: 'NY.GDP.MKTP.CD', unit: 'USD' },
  gdp_ppp_current: { seriesId: 'NY.GDP.MKTP.PP.CD', unit: 'USD' },
  gdp_per_capita_ppp: { seriesId: 'NY.GDP.PCAP.PP.CD', unit: 'USD' },

  // ─── Growth (historical real growth; NOT a forecast) ──────────────
  gdp_growth_annual: { seriesId: 'NY.GDP.MKTP.KD.ZG', unit: 'percent' },

  // ─── Debt ──────────────────────────────────────────────────────────
  central_gov_debt_pct_gdp: { seriesId: 'GC.DOD.TOTL.GD.ZS', unit: 'percent' },
  external_debt_stocks_pct_gni: { seriesId: 'DT.DOD.DECT.GN.ZS', unit: 'percent' },

  // ─── Trade ─────────────────────────────────────────────────────────
  exports_pct_gdp: { seriesId: 'NE.EXP.GNFS.ZS', unit: 'percent' },
  merchandise_exports_usd: { seriesId: 'TX.VAL.MRCH.CD.WT', unit: 'USD' },

  // ─── Education ─────────────────────────────────────────────────────
  school_enrollment_tertiary: { seriesId: 'SE.TER.ENRR', unit: 'percent' },
  adult_literacy_rate: { seriesId: 'SE.ADT.LITR.ZS', unit: 'percent' },
  expenditure_on_education_pct_gdp: { seriesId: 'SE.XPD.TOTL.GD.ZS', unit: 'percent' },

  // ─── Innovation & Technology ───────────────────────────────────────
  rd_expenditure_pct_gdp: { seriesId: 'GB.XPD.RSDV.GD.ZS', unit: 'percent' },
  researchers_per_million: { seriesId: 'SP.POP.SCIE.RD.P6', unit: 'per_million' },
  high_tech_exports_pct: { seriesId: 'TX.VAL.TECH.MF.ZS', unit: 'percent' },

  // ─── Infrastructure ────────────────────────────────────────────────
  access_to_electricity: { seriesId: 'EG.ELC.ACCS.ZS', unit: 'percent' },
  internet_users_pct: { seriesId: 'IT.NET.USER.ZS', unit: 'percent' },
  mobile_subscriptions_per_100: { seriesId: 'IT.CEL.SETS.P2', unit: 'per_100' },

  // ─── Military (spending proxies, not military capability) ─────────
  military_expenditure_pct_gdp: { seriesId: 'MS.MIL.XPND.GD.ZS', unit: 'percent' },
  armed_forces_personnel: { seriesId: 'MS.MIL.TOTL.P1', unit: 'count' },

  // ─── Wealth Gaps ───────────────────────────────────────────────────
  gini_index: { seriesId: 'SI.POV.GINI', unit: 'index' },

  // ─── Cost Competition (proxy stack) ────────────────────────────────
  labor_force_participation: { seriesId: 'SL.TLF.CACT.ZS', unit: 'percent' },
  inflation_cpi: { seriesId: 'FP.CPI.TOTL.ZG', unit: 'percent' },

  // ─── Resource Efficiency ───────────────────────────────────────────
  energy_use_per_gdp: { seriesId: 'EG.USE.COMM.GD.PP.KD', unit: 'kg_oil_per_gdp' },
  co2_emissions_per_gdp: { seriesId: 'EN.ATM.CO2E.PP.GD', unit: 'kg_per_gdp' },
};

/** Validate one [meta, rows] page; throws on anything else. */
export function parsePage(body) {
  if (!Array.isArray(body)) throw new Error('response is not an array');
  const [meta, rows] = body;
  if (meta && meta.message) {
    const m = Array.isArray(meta.message) ? meta.message[0] : meta.message;
    throw Object.assign(new Error(`provider message: ${m?.value || m?.key || 'unknown'}`), {
      providerMessage: true,
      key: String(m?.key || ''),
    });
  }
  const pages = Number(meta?.pages);
  if (!meta || !Number.isFinite(pages) || pages < 0) throw new Error('missing page count');
  if (rows != null && !Array.isArray(rows)) throw new Error('rows are not an array');
  return {
    pages,
    total: Number(meta.total ?? 0),
    rows: rows || [],
    lastUpdated: meta.lastupdated ? String(meta.lastupdated).slice(0, 10) : null,
  };
}

const UNAVAILABLE = /invalid value|not found|archived|deleted/i;

/**
 * Every page of one World Bank series, worldwide, filtered to `codes`.
 * Shared by the composite metrics (fetchIndicator) and the shadow indicator
 * store (WGI, src/lib/empire/wgi.js). Never throws.
 *   dbSource: the World Bank database id (WDI is the default; WGI is 3).
 * Returns { observations: [{ countryIso3, year, value }], result }.
 */
export async function fetchWorldBankSeries({
  seriesId,
  dbSource = null,
  codes,
  yearStart,
  yearEnd,
  fetchJsonImpl = fetchJson,
}) {
  const result = {
    seriesId,
    dbSource,
    complete: false,
    unavailable: false,
    pages: null,
    pagesRead: 0,
    rows: 0,
    countries: 0,
    lastUpdated: null,
    error: null,
  };
  const observations = [];
  const seen = new Set();
  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const url =
        `${WB_BASE}/country/all/indicator/${encodeURIComponent(seriesId)}` +
        `?format=json&date=${yearStart}:${yearEnd}&per_page=${PER_PAGE}&page=${page}` +
        (dbSource != null ? `&source=${encodeURIComponent(dbSource)}` : '');
      // eslint-disable-next-line no-await-in-loop
      const body = await fetchJsonImpl(url, { headers: HEADERS, timeoutMs: TIMEOUT_MS, retries: 3 });
      const { pages, rows, lastUpdated } = parsePage(body);
      result.pages = pages;
      result.pagesRead = page;
      if (lastUpdated) result.lastUpdated = lastUpdated;
      for (const obs of rows) {
        if (obs?.value == null) continue;
        const code = String(obs.countryiso3code || '').toUpperCase();
        if (!codes.has(code)) continue;
        const year = Number.parseInt(obs.date, 10);
        const value = Number(obs.value);
        if (!Number.isInteger(year) || !Number.isFinite(value)) continue;
        observations.push({ countryIso3: code, year, value, providerEntityId: obs.country?.id ?? null });
        seen.add(code);
      }
      if (page >= pages) {
        result.complete = true;
        break;
      }
    }
    if (!result.complete) result.error = `stopped after ${MAX_PAGES} pages`;
  } catch (err) {
    if (err?.providerMessage && UNAVAILABLE.test(`${err.key} ${err.message}`)) {
      result.complete = true;
      result.unavailable = true;
      result.note = String(err.message).slice(0, 200);
    } else {
      result.error = String(err?.message || err).slice(0, 200);
    }
  }
  result.rows = observations.length;
  result.countries = seen.size;
  return { observations, result };
}

/**
 * Every page of one indicator, worldwide, filtered to `codes`.
 * Returns { observations, result } and never throws.
 */
export async function fetchIndicator(
  metricId,
  { codes, yearStart, yearEnd, fetchJsonImpl = fetchJson },
) {
  const meta = METRIC_REGISTRY[metricId];
  if (!meta) {
    return {
      observations: [],
      result: { metricId, seriesId: null, via: 'api', complete: false, pages: null, pagesRead: 0, rows: 0, countries: 0, error: 'unknown metric' },
    };
  }
  const { observations: series, result: r } = await fetchWorldBankSeries({
    seriesId: meta.seriesId,
    codes,
    yearStart,
    yearEnd,
    fetchJsonImpl,
  });
  /** @type {FetchedObservation[]} */
  const observations = series.map((o) => ({
    countryIso3: o.countryIso3,
    metricId,
    year: o.year,
    rawValue: o.value,
    unit: meta.unit,
    sourceSeriesId: meta.seriesId,
  }));
  const result = {
    metricId,
    seriesId: meta.seriesId,
    via: 'api',
    complete: r.complete,
    pages: r.pages,
    pagesRead: r.pagesRead,
    rows: r.rows,
    countries: r.countries,
    lastUpdated: r.lastUpdated,
    error: r.error,
  };
  if (r.unavailable) {
    /* The provider answered and says the series does not exist (retired
       from WDI). That is a finished answer, not a failure: record it as
       unavailable so it never blocks a complete run. */
    result.unavailable = true;
    result.note = r.note;
  }
  return { observations, result };
}

/**
 * Fetch several indicators with bounded concurrency inside a time budget.
 * Indicators not started before `deadline` come back as { deferred: true }.
 */
export async function fetchIndicators(
  metricIds,
  { codes, yearStart, yearEnd, deadline = Infinity, fetchJsonImpl },
) {
  const queue = [...metricIds];
  const observations = [];
  const results = [];
  async function worker() {
    while (queue.length) {
      const metricId = queue.shift();
      if (Date.now() >= deadline) {
        results.push({
          metricId,
          seriesId: METRIC_REGISTRY[metricId]?.seriesId ?? null,
          via: 'api',
          deferred: true,
          complete: false,
        });
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const out = await fetchIndicator(metricId, { codes, yearStart, yearEnd, fetchJsonImpl });
      observations.push(...out.observations);
      results.push(out.result);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length || 1) }, worker));
  return { observations, results };
}

/** @type {SourceFetcher} */
export const worldBankFetcher = {
  sourceId: 'world_bank',
  metricRegistry: METRIC_REGISTRY,
  async fetch(req) {
    const { observations } = await fetchIndicators(req.metricIds, {
      codes: new Set(req.iso3List),
      yearStart: req.yearStart,
      yearEnd: req.yearEnd,
    });
    return observations;
  },
  fetchDetailed: (metricIds, opts) => fetchIndicators(metricIds, opts),
};
