/**
 * Worldwide Governance Indicators (WGI) ingestion, SHADOW MODE.
 *
 * Source: World Bank, Worldwide Governance Indicators (govindicators.org),
 * served by the World Bank Indicators API (database 3). Licence verified
 * Dec 19, 2026: World Bank Data Catalog dataset 0038026, Creative Commons
 * Attribution 4.0. Attribution string stored on every series row.
 *
 * Release: the 2025 revision changed the methodology and recalculated the
 * whole history back to 1996, and publishes two outputs per dimension: the
 * estimate (standard normal units, about -2.5 to 2.5; series
 * GOV_WGI_<XX>_EST) and an absolute 0-100 score (GOV_WGI_<XX>_SC). A 2026
 * methodology paper exists, so the release actually served is read from the
 * API's `lastupdated` field at ingestion and stored per row
 * (source_release). Values from different releases are NOT comparable: a
 * re-ingest that changes a value logs the old one in
 * country_indicator_revisions instead of overwriting it silently.
 *
 * Series codes: the _EST and _SC codes are confirmed on data.worldbank.org.
 * Standard errors, number of sources and percentile ranks were published as
 * <XX>.STD.ERR / <XX>.NO.SRC / <XX>.PER.RNK before the 2025 revision; their
 * current codes are not confirmed, so each is tried in order at runtime and
 * the code that answers is recorded. A series that does not exist is marked
 * unavailable, never invented.
 *
 * Storage: country_indicator_observations (NOT country_scores_raw), so no WGI
 * value can reach the published composite. Mapping any WGI indicator into a
 * dimension is a separate, approved decision (see the shadow analysis).
 * A missing observation stays missing: never zero, never "poor governance".
 */
import { fetchWorldBankSeries } from './sources/world-bank.js';

export const WGI_DB = 3;
export const WGI_FIRST_YEAR = 1996;
/** WGI estimates carry a 90% confidence interval of +/- 1.645 standard errors. */
export const WGI_CI_Z = 1.645;

const CONCEPTS = [
  ['va', 'VA', 'Voice and Accountability'],
  ['pv', 'PV', 'Political Stability and Absence of Violence/Terrorism'],
  ['ge', 'GE', 'Government Effectiveness'],
  ['rq', 'RQ', 'Regulatory Quality'],
  ['rl', 'RL', 'Rule of Law'],
  ['cc', 'CC', 'Control of Corruption'],
];

/** Candidate series per concept and output, most current code first. */
export const WGI_SERIES = Object.fromEntries(
  CONCEPTS.map(([id, code, name]) => [
    id,
    {
      name,
      estimate: {
        indicatorId: `wgi_${id}_est`,
        candidates: [`GOV_WGI_${code}_EST`, `GOV_WGI_${code}.EST`, `${code}.EST`],
      },
      score: { indicatorId: `wgi_${id}_sc`, candidates: [`GOV_WGI_${code}_SC`] },
      stdError: { candidates: [`GOV_WGI_${code}_SE`, `GOV_WGI_${code}.STD.ERR`, `${code}.STD.ERR`] },
      nSources: { candidates: [`GOV_WGI_${code}_NO_SRC`, `GOV_WGI_${code}.NO.SRC`, `${code}.NO.SRC`] },
    },
  ]),
);

export const WGI_INDICATOR_IDS = Object.values(WGI_SERIES).flatMap((s) => [
  s.estimate.indicatorId,
  s.score.indicatorId,
]);

/**
 * Try each candidate code until one answers with rows or a definite page
 * structure. Returns { seriesId, observations, result, tried }.
 * A transport failure on a candidate stops the search (it is not evidence
 * that the code is wrong).
 */
export async function resolveSeries(candidates, opts) {
  const tried = [];
  for (const seriesId of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const out = await fetchWorldBankSeries({ ...opts, seriesId, dbSource: WGI_DB });
    tried.push({ seriesId, unavailable: out.result.unavailable, rows: out.result.rows, error: out.result.error });
    if (out.result.error) return { seriesId, ...out, tried };
    if (!out.result.unavailable && out.result.rows > 0) return { seriesId, ...out, tried };
  }
  return {
    seriesId: null,
    observations: [],
    result: { complete: true, unavailable: true, rows: 0, countries: 0, error: null },
    tried,
  };
}

/** Release label stored on every row (pure). */
export function releaseLabel(seriesId, lastUpdated) {
  return `WGI via World Bank API ${seriesId}${lastUpdated ? `, lastupdated ${lastUpdated}` : ''}`;
}

/**
 * Observation rows for one estimate series, with uncertainty joined by
 * (country, year) when available (pure; tested).
 */
export function estimateRows(indicatorId, est, se = [], nsrc = [], release) {
  const key = (o) => `${o.countryIso3}|${o.year}`;
  const seBy = new Map(se.map((o) => [key(o), o.value]));
  const nBy = new Map(nsrc.map((o) => [key(o), o.value]));
  const seen = new Set();
  const rows = [];
  for (const o of est) {
    const k = key(o);
    if (seen.has(k)) continue;
    seen.add(k);
    const stdError = seBy.has(k) ? seBy.get(k) : null;
    rows.push({
      country_iso3: o.countryIso3,
      indicator_id: indicatorId,
      year: o.year,
      value: o.value,
      std_error: stdError,
      n_sources: nBy.has(k) ? Math.round(nBy.get(k)) : null,
      lower_bound: stdError != null ? o.value - WGI_CI_Z * stdError : null,
      upper_bound: stdError != null ? o.value + WGI_CI_Z * stdError : null,
      provider_entity_id: o.providerEntityId ?? null,
      source_release: release,
    });
  }
  return rows;
}

/** Plain value rows (the 0-100 scores) (pure). */
export function valueRows(indicatorId, obs, release) {
  const seen = new Set();
  const rows = [];
  for (const o of obs) {
    const k = `${o.countryIso3}|${o.year}`;
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push({
      country_iso3: o.countryIso3,
      indicator_id: indicatorId,
      year: o.year,
      value: o.value,
      std_error: null,
      n_sources: null,
      lower_bound: null,
      upper_bound: null,
      provider_entity_id: o.providerEntityId ?? null,
      source_release: release,
    });
  }
  return rows;
}

async function upsertRows(supabase, rows) {
  let written = 0;
  const errors = [];
  for (let i = 0; i < rows.length; i += 1000) {
    const chunk = rows.slice(i, i + 1000);
    // eslint-disable-next-line no-await-in-loop
    const { error } = await supabase
      .from('country_indicator_observations')
      .upsert(chunk, { onConflict: 'country_iso3,indicator_id,year' });
    if (error) errors.push(error.message);
    else written += chunk.length;
  }
  return { written, errors };
}

/**
 * Ingest all six WGI dimensions (estimates with uncertainty, and 0-100
 * scores). Idempotent; never deletes. Returns a per-indicator report.
 * @param {*} supabase service-role client
 * @param {{ codes:Set<string>, yearStart?:number, yearEnd?:number,
 *           concepts?:string[], fetchJsonImpl?:Function, dryRun?:boolean }} opts
 */
export async function ingestWgi(supabase, opts) {
  const yearStart = opts.yearStart ?? WGI_FIRST_YEAR;
  const yearEnd = opts.yearEnd ?? new Date().getUTCFullYear();
  const base = { codes: opts.codes, yearStart, yearEnd, fetchJsonImpl: opts.fetchJsonImpl };
  const report = [];
  for (const id of opts.concepts ?? Object.keys(WGI_SERIES)) {
    const s = WGI_SERIES[id];
    // eslint-disable-next-line no-await-in-loop
    const [est, sc, se, ns] = await Promise.all([
      resolveSeries(s.estimate.candidates, base),
      resolveSeries(s.score.candidates, base),
      resolveSeries(s.stdError.candidates, base),
      resolveSeries(s.nSources.candidates, base),
    ]);
    const estRelease = releaseLabel(est.seriesId, est.result.lastUpdated);
    const scRelease = releaseLabel(sc.seriesId, sc.result.lastUpdated);
    const rows = [
      ...(est.seriesId ? estimateRows(s.estimate.indicatorId, est.observations, se.observations, ns.observations, estRelease) : []),
      ...(sc.seriesId ? valueRows(s.score.indicatorId, sc.observations, scRelease) : []),
    ];
    let written = 0;
    let errors = [];
    if (!opts.dryRun && rows.length) {
      // eslint-disable-next-line no-await-in-loop
      ({ written, errors } = await upsertRows(supabase, rows));
    }
    const entry = {
      concept: id,
      name: s.name,
      estimate: { seriesId: est.seriesId, ...pick(est.result), tried: est.tried },
      score: { seriesId: sc.seriesId, ...pick(sc.result), tried: sc.tried },
      stdError: { seriesId: se.seriesId, rows: se.result.rows, tried: se.tried },
      nSources: { seriesId: ns.seriesId, rows: ns.result.rows, tried: ns.tried },
      rowsWritten: written,
      errors,
      complete: Boolean(est.result.complete && sc.result.complete && !errors.length && !est.result.error && !sc.result.error),
    };
    report.push(entry);
    if (!opts.dryRun) {
      for (const [indicatorId, r, release] of [
        [s.estimate.indicatorId, est, estRelease],
        [s.score.indicatorId, sc, scRelease],
      ]) {
        // eslint-disable-next-line no-await-in-loop
        await supabase
          .from('country_indicator_series')
          .update({
            provider_series_id: r.seriesId ?? undefined,
            source_release: r.seriesId ? release : null,
            status: r.seriesId ? 'shadow' : r.result.error ? 'shadow' : 'unavailable',
            last_checked_at: new Date().toISOString(),
            last_result: { ...pick(r.result), tried: r.tried },
          })
          .eq('indicator_id', indicatorId);
      }
    }
  }
  return {
    complete: report.every((r) => r.complete),
    rowsWritten: report.reduce((n, r) => n + r.rowsWritten, 0),
    report,
  };
}

function pick(r) {
  return {
    complete: r.complete,
    unavailable: r.unavailable ?? false,
    rows: r.rows ?? 0,
    countries: r.countries ?? 0,
    pages: r.pages ?? null,
    lastUpdated: r.lastUpdated ?? null,
    error: r.error ?? null,
  };
}
