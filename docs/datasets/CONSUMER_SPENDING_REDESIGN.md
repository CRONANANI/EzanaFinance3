# Consumer Spending Trends: research terminal redesign

Dec 5 2026. Route unchanged: `/datasets/alternative?dataset=spending` (a view inside the
shared Consumer Whispers route; `/datasets/alternative` still opens Search Interest and
Attention). Design reference: the approved dark-mode wireframe. Styling authority: the
Branding and UI Guide (flat canvas, hairlines, text-only toggles, `EzDropdown`,
`NumericValue`, Bootstrap Icons, tokens only). Where they differed, the guide won.

## 1. Audit of the page before the redesign

- Data: Census MARTS seasonally adjusted series for 12 categories, stored by the
  macro-sync engine in `macro_series_values` (`census-marts`), read through
  `src/lib/census-retail/store.js` (one-hour cache). Unchanged pipeline.
- Page: a facts line, four KPI tiles in bordered cards, one line chart, a table, a context
  card, a Recharts bar chart and a methodology grid, inside a 1400px max-width wrapper
  with rounded, bordered cards. Calculations ran in the browser.
- Gaps against the guide: card surfaces and borders, an inner max-width, no `ez-canvas`,
  native select, no loading skeleton, no shares, matrix or findings.

## 2. Data availability matrix

| Component                               | Real fields                                                                                                    | Status                          |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| KPI strip                               | `MARTS.SM:44X72:SA`, Jan 1992 to latest                                                                        | Built                           |
| Momentum chart, 1Y/3Y/5Y/ALL            | same series; ranges disabled beyond available history                                                          | Built                           |
| Year-earlier comparison                 | same series shifted 12 calendar months (same unit, same adjustment)                                            | Built                           |
| Demand signals: core                    | `44W72`, an official Census aggregate (excl. motor vehicles and gasoline)                                      | Built                           |
| Demand signals: discretionary           | derived sum of distinct subsectors 442, 443, 444, 448, 451                                                     | Built, labelled Derived         |
| Demand signals: essentials              | derived sum of 445, 446                                                                                        | Built, labelled Derived         |
| Demand signals: food services, nonstore | 722, 454                                                                                                       | Built                           |
| Price context                           | stored U.S. consumer price index (monthly, not seasonally adjusted, Jan 2015 to Oct 2026, no Oct 2025 reading) | Year over year only, as context |
| Growth ranking, breadth                 | 11 published subsectors                                                                                        | Built                           |
| Momentum matrix (MoM and YoY)           | 11 subsectors, 12 months                                                                                       | Built                           |
| 12M share                               | component's 12 months over the total's same 12 months (each component is part of the total)                    | Built                           |
| 12M trend sparkline                     | actual observations, gaps break the line                                                                       | Built                           |
| Selected-category panel                 | the selected series and the total                                                                              | Built                           |
| What changed this month                 | deterministic rules A to E over the same series                                                                | Built                           |
| Inflation-adjusted sales                | would need a seasonally adjusted price index matched to retail goods                                           | Deferred (see 4)                |

## 3. What was built

Control row (dataset `EzDropdown`, United States, latest observation with advance flag,
data status from the sync record and the last good read, EzanaQL, Share, Export CSV of the
category table), KPI strip (total sales, MoM, YoY, leading category, each with its months),
Retail sales momentum (emerald area with gradient, dotted year-earlier line, latest point
marked, mono axis ticks, tooltips with exact values), Demand signals (with two
deterministic sentences), Growth by retail category (zero baseline, dashed total marker,
Highest/Lowest sort, click selects), Category momentum matrix (MoM/YoY, diverging emerald
and red scale, a flat band of 0.1 points MoM or 0.25 points YoY, hatched unavailable
cells, sort by latest or three-month momentum, hover line and per-cell labels, 12M YoY
column), Spending by category (sortable, searchable, 12M share, sparkline, total row),
Selected category panel (latest, MoM, YoY, three-month momentum, YoY versus total in
points, momentum acceleration with an explicit 0.10-point threshold, chart with
1Y/3Y/ALL, an evidence sentence, recent observations, factual context and market-context
reference), What changed this month (up to three findings, each with values, months, a
caveat and a link to its category), and Coverage and methodology.

States: a Suspense skeleton in the final geometry, an empty state with "Check again", an
inline error with Retry, honest freshness (current, stale after three days, or last
refresh failed while showing the last good read), and partial data (each section shows
N/A for what is missing rather than hiding the page).

All selection is one shared state: the ranking, matrix, table and findings all select the
category shown in the panel.

### Calculations (`src/lib/census-retail/analysis.js`)

Computed once on the server per request from the cached series; the client only
recomputes the panel and the matrix mode. Every comparison is by calendar month
(`shiftMonth`), so a missing month gives null and never a comparison against the wrong
month.

- MoM, YoY, three-month momentum: as before (`metrics.js`).
- Change over three months: value at the month over the value three months earlier.
- Acceleration: average MoM of the latest three months minus the three before;
  improving above +0.10 points, weakening below -0.10, otherwise unchanged.
- Derived groups: sums of distinct NAICS subsectors, only for months where every member
  reported. Overlapping aggregates are never summed.
- 12M share: sum of a component's last 12 months over the total's same 12 months; null
  without 12 full months.
- Findings: A momentum (latest total MoM against the average of the three months before),
  B leadership (top and bottom comparable YoY), E inflection (a reversal after three months
  the other way) or C divergence (largest rise and fall in the same month), D breadth
  (components growing versus contracting). Shown only when the data supports them.

### Calculation validation

- 13 new tests (`scripts/check-consumer-spending-analysis.mjs`) and the 17 earlier
  (`scripts/check-consumer-spending.mjs`): all pass.
- Production figures reconciled with SQL on the stored rows: core +0.5% MoM, +5.9% YoY
  (542,618 vs 539,828 and 512,574); discretionary -0.3% and +4.9% (97,714 vs 98,011 and
  93,183); essentials +0.3% and +0.9% (125,384 vs 124,949 and 124,224); total $748.2B,
  +0.2%, +6.8%.

### Compact layout (Dec 5 follow-up)

The dataset selector and its label were removed from the control row, along with the
hairlines under the controls and the KPI strip. The momentum chart now stretches to the
height of Demand signals. What changed this month sits under the category table, beside
the selected-category panel (stacked order on narrow screens: table, panel, findings).
Coverage and methodology runs full width in three columns. Section padding is 16px, the
top padding 12px, the panel chart 160px, and the panel shows the last four observations.

## 4. Deferred

- Inflation-adjusted sales: the stored price index is all items and not seasonally
  adjusted, so deflating seasonally adjusted retail sales with it would mix bases. It is
  shown as year-over-year context only. A future integration could add a seasonally
  adjusted goods price index.
- Sonar: not Sonar-accessible. The rows are in `macro_series_values` (so
  `macro_series_latest` includes them), but the Sonar macro catalogue has no retail-sales
  family, so no answer cites them. Building it (catalogue family, naming, period and unit
  statements, evaluation cases) is a Sonar change and was not done here. The dataset stays
  in `EXCLUDED` with that reason.

## 5. Files

| File                                                         | Change                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `src/app/datasets/alternative/ConsumerSpendingClient.jsx`    | Rewritten: controls, KPI strip, momentum, layout, states.                |
| `src/app/datasets/alternative/spending/sections.jsx`         | New: signals, ranking, matrix, table, panel, findings, methodology.      |
| `src/app/datasets/alternative/spending/charts.jsx`           | New: sales chart (ComposedChart), sparkline, ranges.                     |
| `src/app/datasets/alternative/spending/format.js`            | New: formatters, data status.                                            |
| `src/app/datasets/alternative/spending/context.js`           | Category notes (moved).                                                  |
| `src/app/datasets/alternative/spending/SpendingSkeleton.jsx` | New: loading state.                                                      |
| `src/app/datasets/alternative/consumer-spending.css`         | Rewritten: flat canvas.                                                  |
| `src/app/datasets/alternative/page.js`                       | Suspense skeleton; model computed on the server.                         |
| `src/lib/census-retail/analysis.js`                          | New: every derived figure.                                               |
| `src/lib/census-retail/categories.js`                        | Core code, support series, derived groups, page codes, price series key. |
| `src/lib/census-retail/store.js`                             | Loads 44W72, 451, the price index and the sync state.                    |
| `scripts/check-consumer-spending-analysis.mjs`               | New: 13 tests.                                                           |
| `docs/datasets/consumer-spending-redesign/*.jpg`             | Production screenshots.                                                  |

## 6. Production validation (ezana.world)

- Deployed `4ef3b55b`, then `b77b81d3` with the QA fixes below, then the dropdown font fix.
- 1440px light and dark rendered and compared with the wireframe. Content runs from
  x = 32 to x = 1408. Layout matches the wireframe's rows: momentum with signals, ranking
  with matrix, table with panel, findings with methodology.
- Fixed during QA: the year-earlier line did not draw (an `AreaChart` ignores a `Line`;
  now `ComposedChart`); row headers rendered as caps column headers from `home-canvas.css`
  (set back to body text); ranking and matrix labels truncated (columns widened); the
  dropdown label rendered in mono because a global `[class*="value"]` rule matches
  `.ezdd-value` (fixed on this page; the global rule affects other dropdowns too).
- Interactions: matrix, ranking, table and finding selections all update the panel and
  each other; matrix MoM/YoY; ranking and table sorting; search; ranges; the dataset
  dropdown switches to the attention view (still 25 companies). No browser request to
  census.gov. Export was not clicked on production (it saves a file).
- Widths with no page overflow: 1440, 1280 (matrix scrolls inside its section), 1024,
  768, 390, 320.

Screenshots (`docs/datasets/consumer-spending-redesign/`): `desktop-1440-dark.jpg`,
`desktop-1440-light.jpg` (taken on `4ef3b55b`, before the QA fixes above), `mobile-390.jpg`.

## 7. Known limitations

- Source: survey estimates of business sales, nominal, national, retail and food services
  only; the latest month is an advance estimate.
- Engineering: revision history not kept; unadjusted series not charted; no Sonar family;
  inflation adjustment deferred; the global `[class*="value"]` font rule should be fixed
  app-wide.
- The wireframe's KPI values are larger than the guide's 18px KPI value; the strip uses
  headline tiles (28px) as section 5 allows for headline metrics.
