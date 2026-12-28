# Governance components: data contracts (Phase 2, Dec 19 2026)

Contracts only. No component is built yet (the visual redesign is a later,
approved phase). When built, every card follows `docs/EZANA_BRANDING_GUIDE.md`
(ds library, tokens, dark and light), uses Bootstrap Icons, and reads through
the shared service, never a table directly.

**Shared service.** `getCountryIndicators({ indicatorIds, countries, yearFrom, yearTo })`
in `src/lib/empire-public-store.js` (HTTP: `GET /api/empire/indicators`). It returns
`{ series, observations, coverage }`, where each observation is
`{ iso3, indicatorId, year, value, stdError, nSources, lower, upper, release }`.
Empire scores come from `getEmpireSnapshot()`, the published snapshot.

**Source.** Worldwide Governance Indicators, World Bank (govindicators.org),
CC BY 4.0. The attribution string is stored on `country_indicator_series.attribution`.
Every card shows it together with the observation year and the release.

**Common rules**

- **Reporting year.** Use the newest year in which at least 90% of the card's
  population has the indicator. Never mix years in a cross-country comparison.
  - The WGI publishes with about a one-year lag, so expect year T-1 or T-2.
  - The card shows the year it used.
- **Missing data.**
  - A missing observation is shown as "No WGI estimate" (N/A).
  - It is never shown as zero, never interpolated, and never read as poor governance.
  - Entities with no WGI coverage at all (expected: Holy See, some territories)
    remain listed under "All" filters with N/A.
- **Uncertainty.**
  - Where standard errors exist, show the 90% interval (estimate ± 1.645 × SE).
  - Call two countries "different" only when their intervals do not overlap.
- **Releases.** All values in one card must come from one release
  (`source_release`). The 2025 revision recalculated the whole history back to
  1996, so do not combine it with values from an earlier release.
  - Revisions are kept in `country_indicator_revisions`.
- **Filtering.** Every card accepts the ranking populations in
  `src/lib/empire/scopes.js`:
  - All economies, Sovereign states, Other economies, a UN region, a bloc, or a custom list.
- **Performance.**
  - At most 6 indicators × 214 economies × 30 years ≈ 38.5k rows.
  - One paged read (about 39 pages of 1,000, 6 in parallel).
  - Cached for 1 hour at the CDN (`s-maxage=3600`).
  - Cards that need one year request `yearFrom = yearTo`, which is about 1.3k rows (2 pages).

**Coverage** (all cards). Expected: about 214 economies, 1996 onward, annual. These figures come from the provider; they have not been measured in Ezana's data yet. The real counts are printed by `npm run empire:live -- wgi` and `audit`, and recorded in the report.

| #   | Component                                           | Observations                                                                                 | Calculation                                                                                                                  | Year policy                                          | Notes                                                                   |
| --- | --------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | Global Institutional Strength Rankings              | GE, RL, CC, RQ estimates, one year                                                           | Rank by each indicator. The optional "overall" view is the mean of the four, shown only as a shadow proposal until approved. | Common rule                                          | Default population: All economies. Ties share a rank.                   |
| 2   | Governance Momentum                                 | One indicator, years T and T-5                                                               | Change in estimate over 5 years, flagged when it exceeds 2 × √(SE_T² + SE_T-5²)                                              | T = card year                                        | Countries with only one of the two years: N/A, "insufficient history".  |
| 3   | Economic Growth vs. Institutional Quality           | GE estimate (year T) + real GDP growth (Empire raw `gdp_growth_annual`, 5-year average to T) | Scatter. Spearman correlation printed.                                                                                       | Common rule; the growth window ends in the same year | Growth is historical, not a forecast.                                   |
| 4   | Governance Comparison Matrix                        | All 6 estimates for 2 to 12 selected economies                                               | Table of estimates with 90% intervals                                                                                        | Common rule                                          | Custom population.                                                      |
| 5   | Governance Movers                                   | One indicator, years T and T-1                                                               | Largest year-on-year changes, both directions                                                                                | T = card year                                        | Only changes larger than the combined standard error.                   |
| 6   | Regulatory Environment Rankings                     | RQ estimate and RQ 0-100 score                                                               | Rank by estimate; the score is shown alongside, never averaged with it                                                       | Common rule                                          | RQ is not in any proposed Empire dimension (it correlates with GE).     |
| 7   | Institutional Risk Map                              | RL, CC, PV estimates                                                                         | Map coloured by quintile of the selected indicator                                                                           | Common rule                                          | Choropleth by ISO3. Entities without polygons are listed below the map. |
| 8   | Institutional Quality vs. Foreign Direct Investment | GE or RL + FDI net inflows % GDP (World Bank BX.KLT.DINV.WD.GD.ZS, **not yet ingested**)     | Scatter, Spearman                                                                                                            | Common rule                                          | Needs the FDI series added to `macro_indicators` first.                 |
| 9   | Political Stability Monitor                         | PV estimate, last 10 years                                                                   | Line per country, with an interval band                                                                                      | Last 10 years                                        | Perceived stability, not a count of conflict events (UCDP later).       |
| 10  | Regional Governance Benchmarks                      | All 6 estimates, one year                                                                    | Median and interquartile range per UN region, with a selected country marked                                                 | Common rule                                          | Region from `empire_countries.un_region`.                               |
| 11  | Governance Country Dossier                          | All 6 estimates with SE and number of sources, full history                                  | Per-country panel; rank within the selected population                                                                       | Full history, one release                            | Same panel feeds Sonar's country research.                              |
| 12  | Institutional Divergence                            | GE vs VA estimates                                                                           | Gap = GE − VA (capacity vs accountability); largest gaps both ways                                                           | Common rule                                          | Descriptive only; no normative label.                                   |

## Measured readiness (production, Dec 19 2026, Phase 2B)

| Input                                                                     | Observations in production                                                                                                 | How to fill it                  |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| WGI estimates and 0-100 scores (12 series)                                | **0**. Series metadata registered by migration `20261219150000`; the provider was not reachable from the build environment | `npm run empire:live -- wgi`    |
| WGI standard errors and number of sources                                 | **0**. Series codes unconfirmed; the ingester records which code answers                                                   | Same command                    |
| FDI net inflows % GDP (`BX.KLT.DINV.WD.GD.ZS`, World Bank WDI, CC BY 4.0) | **0**. Ingestion added this phase (`src/lib/empire/wdi-extra.js`, shadow store)                                            | `npm run empire:live -- series` |
| Real GDP growth (component 3)                                             | 7,296 observations, 214 economies, 1990-2025 (`macro_indicators`)                                                          | Already live                    |
| Registry for filters (region, bloc, population)                           | 219 entities, all classified                                                                                               | Already live                    |

**Real-data readiness:**

- **Buildable now:** none of the 12 components.
- **After `wgi` runs:** 1, 2, 4, 5, 6, 7, 9, 10, 11, 12, plus 3, which combines WGI with growth that is already live.
- **After `series` runs:** 8.
- **Re-measure before any build.** Audit queries 9 and 10 in `SQL_empire_phase2_audit_readonly.md` give per-indicator coverage and the missing economies, and these replace the provider figures in the table above.

**API readiness:**

- `/api/empire/indicators` and `getCountryIndicators()` serve every series above as soon as it has rows.
- No new endpoint is needed for components 1 to 12.
- Card 3 reads growth from the Empire raw store, or from `macro_indicators` via a store read, which is a small addition when the card is built.

**Attribution:**

- WGI: "Worldwide Governance Indicators, World Bank (govindicators.org), CC BY 4.0".
- FDI and growth: "World Development Indicators, World Bank, CC BY 4.0".
- Both strings are stored on `country_indicator_series.attribution`.

**Ready now:** the contracts for 1, 2, 4, 5, 6, 7, 9, 10, 11 and 12 are fully
served by the shared service once `empire:live -- wgi` has run. Card 3 also needs
the Empire raw growth series (already in production). Card 8 needs the FDI series
ingested first.
