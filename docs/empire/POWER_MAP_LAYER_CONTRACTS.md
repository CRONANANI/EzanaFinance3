# Market Analysis power map: layer sources and replacement contracts

Dec 19, 2026. `src/hooks/useGlobalPowerMap.ts`.

## Today

| Layer                                                                                      | Source now                                                                                                                                        | Same concept as an Empire dimension?                                        |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| trade, economic, military, infrastructure, debt                                            | **Published Empire snapshot** via `/api/empire/power-layers` (since `9dd9679`); the hand-typed table is a fallback only while loading or on error | Yes: trade, economic_output, military_strength, infrastructure, debt_burden |
| billionaires                                                                               | Live override (`window.__liveBillionaireScores`), else hand-typed                                                                                 | No                                                                          |
| conflict, interest_rates, energy, demographic, governance, gdp, population, births, wealth | **Hand-typed** (22 to 63 countries each, no provenance)                                                                                           | No (different concepts)                                                     |

## Replacement contracts (not built; for approval)

Every replacement must have a real source, a licence fit for commercial display, an observation year shown on hover, and the missing state "No data" (never 0). Scores are 0-100 on the map's convention (higher = more of the layer's quantity), normalized with the approved method once it is chosen (see the Phase 2B report).

| Layer          | Verified provider data                                                         | Series / dataset                                                                 | Licence                                                      | Status                                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| gdp            | World Bank WDI, already in production (`macro_indicators`, 200 economies 2024) | NY.GDP.MKTP.CD                                                                   | CC BY 4.0                                                    | **Ready**: read `macro_indicators`, log-winsorized                                                                                             |
| population     | World Bank WDI, already in production (217 economies 2024)                     | SP.POP.TOTL                                                                      | CC BY 4.0                                                    | **Ready**                                                                                                                                      |
| governance     | World Bank WGI (shadow store, after `empire:live -- wgi`)                      | GOV_WGI_GE_EST, GOV_WGI_CC_EST (mean) or a single indicator                      | CC BY 4.0                                                    | Ready after ingestion. Same inputs as the proposed Institutional Quality, so wait for its approval to avoid two different "governance" numbers |
| births         | World Bank WDI                                                                 | SP.DYN.CBRT.IN (crude birth rate)                                                | CC BY 4.0                                                    | Needs ingestion (add it to `wdi-extra.js`)                                                                                                     |
| demographic    | World Bank WDI                                                                 | SP.POP.1564.TO.ZS (working-age share) or SP.POP.65UP.TO.ZS                       | CC BY 4.0                                                    | Needs ingestion. Pick one concept and name the layer after it                                                                                  |
| energy         | World Bank WDI                                                                 | EG.USE.PCAP.KG.OE (energy use per capita); production share needs another source | CC BY 4.0                                                    | Needs ingestion; check the series licence on its indicator page first (some WDI energy series carry third-party terms)                         |
| conflict       | UCDP Country-Year / GED                                                        | fatalities by type, per country-year                                             | CC BY 4.0 (verified Dec 19)                                  | After UCDP approval                                                                                                                            |
| interest_rates | BIS central bank policy rates                                                  | WS_CBPOL                                                                         | Free with citation; may not be resold as a standalone charge | Needs a source decision                                                                                                                        |
| wealth         | No open worldwide household-wealth source verified                             | n/a                                                                              | n/a                                                          | Keep labelled illustrative, or retire the layer                                                                                                |

## EzanaQL integration point (documented, not built)

EzanaQL binds each dataset to a real table or view through `src/lib/ezanaql/catalog.js` (`table` + `columnMap`) and limits a hub to its dimension's datasets (`DIMENSION_DATASETS.lighthouse`). The Empire entry belongs there:

```sql
-- server-only view over the PUBLISHED snapshot (never staged rows)
create view public.ezq_empire_scores with (security_invoker = true) as
select s.country_iso3 as iso3, c.name, c.entity_type, c.sovereign_ranking, c.un_region,
       s.dimension_id, s.year, s.score, p.id as snapshot_id, p.methodology_version
  from public.empire_snapshot_scores s
  join public.empire_snapshots p on p.id = s.snapshot_id and p.status = 'published'
  join public.empire_countries c on c.code = s.country_iso3;
```

Catalog entry: `lighthouse.empire`, `access: 'public'`, `table: 'ezq_empire_scores'`, fields:

- iso3 (string), name (string), entity_type (enum), un_region (enum), dimension (enum of the 11 set dimensions), year (int), score (number)
- snapshot_id and methodology_version (strings)

Add it to `DIMENSION_DATASETS.lighthouse`. A composite field is **not** exposed: composites depend on the ranking population and are served by the API, not recomputed per query.
