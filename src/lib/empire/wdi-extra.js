/**
 * Extra World Bank WDI series for analysis, SHADOW ONLY (Phase 2B).
 *
 * Same provider and licence as the composite inputs (World Bank World
 * Development Indicators, CC BY 4.0), stored in the shared indicator store
 * (country_indicator_observations), never in country_scores_raw, so none of
 * them can reach the published composite. They feed the Economic Scale /
 * Prosperity shadow analysis and the Institutional Quality vs FDI component.
 */
import { fetchWorldBankSeries } from './sources/world-bank.js';
import { valueRows } from './wgi.js';

const WDI_LICENSE = {
  provider: 'world_bank_wdi',
  provider_database: 'World Development Indicators',
  license: 'CC BY 4.0',
  license_url: 'https://datacatalog.worldbank.org/search/dataset/0037712',
  attribution: 'World Development Indicators, World Bank, CC BY 4.0',
  status: 'shadow',
};

export const WDI_EXTRA = Object.freeze([
  {
    indicator_id: 'wdi_fdi_inflows_pct_gdp',
    provider_series_id: 'BX.KLT.DINV.WD.GD.ZS',
    name: 'Foreign direct investment, net inflows (% of GDP)',
    concept: 'Net inflows of investment to acquire a lasting management interest, as a share of GDP. Used by the Institutional Quality vs FDI component.',
    unit: '% of GDP',
    scale: 'percent',
    higher_is_better: null,
  },
  {
    indicator_id: 'wdi_manufacturing_va_usd',
    provider_series_id: 'NV.IND.MANF.CD',
    name: 'Manufacturing, value added (current US$)',
    concept: 'Candidate Economic Scale input (industrial capacity).',
    unit: 'current US$',
    scale: 'absolute',
    higher_is_better: true,
  },
  {
    indicator_id: 'wdi_industry_va_usd',
    provider_series_id: 'NV.IND.TOTL.CD',
    name: 'Industry (including construction), value added (current US$)',
    concept: 'Candidate Economic Scale input (industrial capacity).',
    unit: 'current US$',
    scale: 'absolute',
    higher_is_better: true,
  },
  {
    indicator_id: 'wdi_gdp_per_worker',
    provider_series_id: 'SL.GDP.PCAP.EM.KD',
    name: 'GDP per person employed (constant 2021 PPP $)',
    concept: 'Candidate Economic Prosperity input (labour productivity).',
    unit: 'constant 2021 PPP $',
    scale: 'absolute',
    higher_is_better: true,
  },
  {
    indicator_id: 'wdi_life_expectancy',
    provider_series_id: 'SP.DYN.LE00.IN',
    name: 'Life expectancy at birth, total (years)',
    concept: 'Candidate living-standard input for Economic Prosperity / a future National Prosperity index.',
    unit: 'years',
    scale: 'absolute',
    higher_is_better: true,
  },
].map((s) => ({ ...WDI_LICENSE, ...s })));

/**
 * Register the series metadata and ingest each series worldwide. Idempotent;
 * never deletes. Returns a per-series report.
 */
export async function ingestWdiExtra(supabase, { codes, yearStart = 2001, yearEnd, fetchJsonImpl, dryRun = false }) {
  const end = yearEnd ?? new Date().getUTCFullYear();
  if (!dryRun) {
    const { error } = await supabase
      .from('country_indicator_series')
      .upsert(WDI_EXTRA.map((s) => ({ ...s })), { onConflict: 'indicator_id' });
    if (error) return { complete: false, rowsWritten: 0, report: [], error: `series metadata: ${error.message}` };
  }
  const report = [];
  for (const s of WDI_EXTRA) {
    // eslint-disable-next-line no-await-in-loop
    const { observations, result } = await fetchWorldBankSeries({
      seriesId: s.provider_series_id,
      codes,
      yearStart,
      yearEnd: end,
      fetchJsonImpl,
    });
    const release = `WDI via World Bank API ${s.provider_series_id}${result.lastUpdated ? `, lastupdated ${result.lastUpdated}` : ''}`;
    const rows = valueRows(s.indicator_id, observations, release);
    let written = 0;
    const errors = [];
    if (!dryRun) {
      for (let i = 0; i < rows.length; i += 1000) {
        // eslint-disable-next-line no-await-in-loop
        const { error } = await supabase
          .from('country_indicator_observations')
          .upsert(rows.slice(i, i + 1000), { onConflict: 'country_iso3,indicator_id,year' });
        if (error) errors.push(error.message);
        else written += Math.min(1000, rows.length - i);
      }
      // eslint-disable-next-line no-await-in-loop
      await supabase
        .from('country_indicator_series')
        .update({
          source_release: release,
          status: result.unavailable ? 'unavailable' : 'shadow',
          last_checked_at: new Date().toISOString(),
          last_result: { complete: result.complete, rows: result.rows, countries: result.countries, pages: result.pages, error: result.error },
        })
        .eq('indicator_id', s.indicator_id);
    }
    report.push({
      indicatorId: s.indicator_id,
      seriesId: s.provider_series_id,
      complete: result.complete && !result.error && !errors.length,
      unavailable: result.unavailable ?? false,
      rows: result.rows,
      countries: result.countries,
      lastUpdated: result.lastUpdated,
      rowsWritten: written,
      error: result.error || errors[0] || null,
    });
  }
  return {
    complete: report.every((r) => r.complete),
    rowsWritten: report.reduce((n, r) => n + r.rowsWritten, 0),
    report,
  };
}
