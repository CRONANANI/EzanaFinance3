# US Equities: Portfolio view redesign

Dec 6 2026. Route unchanged: `/company-research`, Portfolio view. The Company view, the
Industry view, the search pill, the Company / Industry / Portfolio toggle and the research
filter are untouched.

## 1. Audit of the previous Portfolio view

Four calculator cards in a two-column grid (`MarketPortfolioView`):

| Card                  | What it did                                                                  | Problems                                                                                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stress test & hedging | Sector shock and four historical scenarios on `useStressPortfolio` positions | Fell back to a demo portfolio silently whenever holdings were empty; sectors guessed from a ticker hint table; an "Apply hedge" button opened an alert promising rebalancing trades |
| MPT                   | Interpolated between two fixed templates by a risk slider                    | Titled "Find the optimal asset mix along the efficient frontier"; an "Impl. return" figure from a formula                                                                           |
| Black-Litterman       | Fixed tilt on a neutral mix by two views and confidence                      | Called the result a "Posterior allocation"                                                                                                                                          |
| Monte Carlo           | 2,000 normal-return paths                                                    | The fan chart was a hard-coded SVG, not the simulation; "Median" was the mean of terminal values                                                                                    |

## 2. Data capability matrix

| Capability                                                                                             | Status                                 | Source                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connected holdings (ticker, quantity, price, value, cost basis, sync time)                             | Real                                   | `GET /api/portfolio` (`plaid_holdings`)                                                                                                                          |
| Mock holdings (quantity, last recorded price, average cost)                                            | Real                                   | `GET /api/mock-portfolio` (`mock_portfolios`)                                                                                                                    |
| Sector per holding                                                                                     | Real reference                         | new `GET /api/portfolio/sectors` (`ticker_sectors`, GICS); company-profile sector from the risk report as fallback, name-aliased to GICS; otherwise Unclassified |
| Connected value history                                                                                | Real when snapshots exist              | `GET /api/portfolio/value-series` (`portfolio_balance_snapshots`, `portfolio_daily_returns`); its synthetic placeholder is never charted                         |
| Mock value history                                                                                     | Real                                   | `GET /api/portfolio/mock-value-series` (trade replay at daily closes)                                                                                            |
| Benchmark closes (SPY, QQQ, IWM, DIA)                                                                  | Real                                   | `GET /api/market-data/stock-candles`                                                                                                                             |
| Volatility, beta, VaR, worst day, pairwise correlation, effective holdings, variance risk contribution | Real, plan-gated (Advanced, Quant Lab) | `GET /api/quants/portfolio-risk` (`portfolioRisk` in `src/lib/quants/risk.js`), now also `?source=connected`                                                     |
| Time-weighted return                                                                                   | Not available                          | No cash-flow-adjusted series for connected accounts                                                                                                              |
| Maximum drawdown                                                                                       | Not shown                              | Needs the portfolio's own value history; the risk engine replays today's weights                                                                                 |
| Performance attribution                                                                                | Not available                          | Needs historical weights or transactions per holding                                                                                                             |
| Mean-variance or Black-Litterman optimizer                                                             | Not available                          | No asset-class covariance or equilibrium weights in the repository                                                                                               |
| Stress factors                                                                                         | Illustrative                           | Fixed order-of-magnitude sector factors (`src/lib/stress-test.js`)                                                                                               |

## 3. New layout (1440px)

1. Control row: portfolio source (connected, mock, sample, never combined), benchmark,
   analysis period (only periods the history covers), read time, Refresh, Export CSV.
2. KPI strip: market value (with oldest price date), period change (with its basis),
   vs benchmark (mock only, points), gain on cost (labelled, not a return), largest
   position and top five.
3. Performance: cumulative % change of portfolio and benchmark from the first shared day,
   on shared days only, with the series basis in the subtitle.
4. Allocation (sector or holding, stacked bar and table, Unclassified kept apart) beside
   Risk diagnostics (concentration from weights; return-based measures and the variance
   risk-contribution table from the risk engine, with window and method).
5. Scenario stress test: controls left, impact, before and after, exposure affected and
   per-holding impact right; methodology, assumptions and limitations below; All Weather
   comparison labelled a model illustration with no trade action.
6. Allocation models: MPT template and Black-Litterman views tilt in one workspace,
   current mix against the model, differences, methodology; labelled illustrative.
7. Monte Carlo: all assumptions as inputs, seeded simulation, percentile bands per year,
   terminal histogram, true median, 10th to 90th percentile, goal probability.
8. Portfolio observations: up to four deterministic findings with their basis and an
   optional Explore in Sonar (never run on load).
9. Holdings: searchable, sortable table with value, weight, gain on cost, sector, beta and
   risk share (when the risk report exists), price date with a stale flag, Research
   (opens the Company view) and Ping Sonar (opens the Companion).
10. Attribution: stated as unavailable, with the reason.

The research filter still chooses which model sections show.

## 4. Model limitations (as shown on the page)

- Stress test: heuristic sector factors, not a calibrated forecast; unclassified holdings
  take the scenario's broad factor and are named.
- MPT and Black-Litterman: templates and tilts, no frontier, no expected returns.
- Monte Carlo: independent normal monthly returns, no fat tails, fees, taxes or
  inflation; not a forecast.
- Risk: backward-looking replay of current weights.
- Connected account value includes deposits and withdrawals, so no benchmark-relative
  figure is computed for it.

## 5. Empty and sample states

No real portfolio: a choice of connecting a brokerage, using the mock portfolio, or
exploring a sample. Nothing loads a sample by itself. The sample shows a "Sample
portfolio" banner, "Sample value", no performance and no return-based risk.

## 6. Failure handling

Holdings, sectors, history, benchmark and risk load and fail independently with their own
states and retry. A missing benchmark draws the portfolio alone. Missing prices are never
zero; prices older than three days are flagged stale.

## 7. Files

| File                                                                                            | Change                                                |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `src/components/research/portfolio/PortfolioWorkspace.jsx`                                      | New orchestrator                                      |
| `src/components/research/portfolio/usePortfolioResearch.js`                                     | New data hook                                         |
| `src/components/research/portfolio/Sections.jsx`                                                | Allocation, risk, holdings, observations              |
| `src/components/research/portfolio/ModelSections.jsx`                                           | Stress test, allocation models, Monte Carlo           |
| `src/components/research/portfolio/PerformanceChart.jsx`                                        | Performance chart                                     |
| `src/components/research/portfolio/format.js`, `portfolio-workspace.css`                        | Formatting, styles                                    |
| `src/lib/portfolio-research/model.js`                                                           | Positions, snapshot, allocation, series, observations |
| `src/lib/portfolio-research/monte-carlo.js`                                                     | Seeded simulation                                     |
| `src/lib/portfolio-research/illustrative-models.js`                                             | MPT and views-tilt logic moved from the cards         |
| `src/app/api/portfolio/sectors/route.js`                                                        | New sector reference route                            |
| `src/app/api/quants/portfolio-risk/route.js`                                                    | `?source=connected`, `sectorOf` in the response       |
| `src/components/research/market/MarketPortfolioView.jsx`                                        | Mounts the workspace                                  |
| `src/app/(dashboard)/company-research/page.js`                                                  | Passes the Company-view opener                        |
| `src/components/research/market/{StressTestCard,MPTCard,BlackLittermanCard,MonteCarloCard}.jsx` | Removed (logic moved)                                 |
| `scripts/check-portfolio-research.mjs`                                                          | 13 tests                                              |

`src/hooks/useStressPortfolio.js` stays: the Company view's extras still use it.

## 8. Screenshots

`screenshots/portfolio-dark-1440.png`, `portfolio-light-1440.png`, `portfolio-dark-390.png`:
the real components and stylesheets rendered in headless Chrome against a synthetic mock
portfolio fixture (layout QA only). The authenticated production page was not opened.
No horizontal overflow at 1440, 1280, 1024, 768, 500, 390 or 320px (tables scroll inside
their sections).

## 9. Tests

`npm run test:portfolio-research` (13 pass). Existing research suites pass
(research-company, research-filters, page-canvas, sector-detail). The quant suite has one
failure that predates this change (old Quant Lab name strings in `src/lib/brand.js`).
