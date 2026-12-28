# Sonar 6.7 validation

Nov 29 2026. Actual results from this release. No paid model call, benchmark, model-routing
change or database backfill was made. No production data was read or written for these
tests: the scenarios are fixtures (`src/lib/sonar/dashboard/fixtures.js`). The one exception
is the Palantir contract history, which uses the warehouse totals read on Nov 28.

## 1. Deterministic composition tests

`npm run test:sonar-6-7`: **43 passed, 0 failed.**

| Group                | Tests                                                                                                                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card selection       | time series, comparison, distribution minimum, sensitivity, events, qualitative (no chart), unrelated chart rejected, share price kept off a valuation answer                                                                                         |
| Data compatibility   | no candlestick without OHLC, composition validity, dual units, two currencies, cumulative and flow, misaligned time axis, non-finite values, missing stays missing                                                                                    |
| Layout               | Desk Summary first and spec valid; no duplicate ids, unsupported types or invalid spans; every row exactly 12 columns; identical inputs give identical specs; reading order; KPI side rail; budget by depth; redundancy; redundant ranking snapshot   |
| Rendering safety     | invalid specs rejected and the board falls back; per-card error boundary; partial data labelled; no data added and provenance carried                                                                                                                 |
| Performance and cost | no fetch or model call, spec under 20 KB, no provider code in the composer, inspector development-only, fixtures page gated, fixtures not imported by production code                                                                                 |
| Design system        | opaque surface token, 10px gap, transparent washes removed, frame and valuation surfaces opaque                                                                                                                                                       |
| Scenarios            | eight valid specs with the Desk Summary first, eight distinct themes, per-scenario selections (A to J below), technical, valuation, lobbying, ownership and macro dashboards materially different, deterministic classifier, no model provider called |

## 2. Scenario selections (real planner, then the composer)

Spans are in twelfths at the 1440px desktop width. In the browser, a KPI strip of two tiles
became a 4-column side rail beside an 8-column lead chart.

| Scenario                                             | Theme      | Selected visuals                                                                               | Rejected (code)                                                                                                                                                      |
| ---------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Is NVIDIA technically oversold?                   | technical  | NVIDIA daily close, RSI (14)                                                                   | NVIDIA candles (`candlestick_without_ohlc`), Largest institutional holders (`unrelated_to_question`), both valuation cards absent                                    |
| B. What is Microsoft's intrinsic value?              | valuation  | Valuation model with workbench (leads, after the KPIs), Free cash flow TTM                     | Valuation snapshot (`duplicate_valuation_summary`), Microsoft daily close (`unrelated_to_question`)                                                                  |
| D. How dependent is Palantir on government spending? | government | FY2026 obligations by awarding agency, Federal contract obligations by fiscal year (warehouse) | Share-of-contracts donut refused upstream by the presentation registry (categories not mutually exclusive) and shown under "Not shown"; no contract-to-revenue ratio |
| C. Who is lobbying hardest on AI regulation?         | lobbying   | Reported lobbying spend (ranking), Largest AI-tagged filings (table), spend by quarter         | Meta daily close (`unrelated_to_question`), ranking snapshot (`redundant`)                                                                                           |
| E. How has institutional ownership of Apple changed? | ownership  | Largest holders, shares held over time, largest position changes                               | Ranking snapshot (`redundant`)                                                                                                                                       |
| H. How are interest rates affecting the dollar?      | macro      | US 2-year yield, Dollar index (each in its own unit)                                           | Yield and dollar on one axis (`incompatible_units`)                                                                                                                  |
| I. Who could replace NVIDIA's CEO?                   | leadership | Named executive officers (table) only                                                          | No probability or numeric chart created                                                                                                                              |
| J. Compare Microsoft, Alphabet and Amazon            | comparison | Operating margin, revenue growth, peer table                                                   | Valuation versus growth scatter (`too_few_observations`, 3 points), ranking snapshot (`redundant`)                                                                   |

## 3. Browser verification

All eight scenarios were rendered through the real `ResearchBoard` on
`/dev/sonar-dashboards?case=<key>`, using `next dev`, headless Chrome and Playwright. The page
makes no data calls and no model calls. Values were measured from the DOM:

| Width | Scenarios                                 | Card background                        | Grid gap | Horizontal overflow | Page errors |
| ----- | ----------------------------------------- | -------------------------------------- | -------- | ------------------- | ----------- |
| 1440  | all 8                                     | `rgb(15, 21, 25)` (opaque `--card-bg`) | 10px     | none                | none        |
| 1024  | technical, comparison                     | opaque                                 | 10px     | none                | none        |
| 390   | all 8 (final pass: technical, comparison) | opaque                                 | 8px      | none                | none        |
| 320   | technical                                 | opaque                                 | 8px      | none                | none        |

Screenshots are in `docs/sonar/6-7-qa/`. Before 6.7, the same board's cards were a 34% black
wash over the page artwork, with 16px gaps.

Fixes made during the browser pass:

- The Market Context reserved 360px when it had no data, leaving a 300px blank in the Desk
  Summary. The Desk Summary went from 642px to 383px on the technical case.
- A one- or two-tile KPI strip stretched beside a chart. It now becomes a stacked side rail.
- A ranking snapshot duplicated its chart. It is now rejected as `redundant`.
- The phone gap override sat on the container itself, so it never applied. It now sits on
  descendants: 10px became 8px.
- Scroll shadows were added on clipped tables.
- An empty methodology cell rendered when there were no methodology lines. It is now omitted.

## 4. Regression suites

Every suite in `npm test` (147 including `test:sonar-6-7`) was run individually:

| Result                  | Suites                                                                                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Passed                  | 142, including the existing `test:sonar-research-board` (13), `test:sonar-answer-sections` (10), `test:sonar-presentation` (20), `test:sonar-contents`, `test:sonar-6-5-*`, `test:sonar-hardening`, `test:cron-dispatch` and `test:em-dash` |
| Environment             | `test:reliability`, `test:rls`: need a local PostgreSQL with pgvector, which this workspace lacks                                                                                                                                           |
| Pre-existing, unrelated | `check:vendor-copy` (vendor name on `src/app/ezana-api/page.js`), `test:quant` test 54. Both fail identically with the 6.7 changes removed                                                                                                  |

`test:sonar-contents` first failed because 6.7 had changed `--san-summary-gap` to 12px. That
variable is the spacing between the follow-up row and the Desk Summary, under the Nov 28
standard, and it was restored to 18px. The Desk Summary-to-dashboard gap is the grid gap, now
10px.

Lint (`eslint` on all changed files), Prettier and the branding guard (`lint:branding`) are
clean.

`next build`: **compiled successfully, and linting and type checks passed.** Page-data
collection then stopped at `/ezana-echo`, which needs `SUPABASE_SERVICE_ROLE_KEY`. That
variable is not available in this workspace. It is an environment gap unrelated to 6.7, and
Vercel's build has the variable. The Vercel deployment of this commit is the full build check.

## 5. Cost

Anthropic API: $0. The composer runs in the browser on data the answer already has, and it
introduces no model call.
