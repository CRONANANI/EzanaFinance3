# US Equities views and the summary metric (Dec 28 2026)

What changed, what was kept, and what could not be checked. The rules this follows are in
`docs/EZANA_DESIGN_SYSTEM.md` (sections 3, 6, 7, 9 and 10).

## Shared components

| Piece                                         | Change                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/components/ds/SummaryMetric.jsx`         | New. The one summary figure, with its row and skeleton. Styles in `ds.css`           |
| `src/components/org/shared/OrgKpi.jsx`        | New. Thin wrapper for council pages                                                  |
| `SearchCombo`                                 | `onSubmit` (Enter with nothing highlighted) and `emptyText`. One focus ring, not two |
| `Segmented`                                   | `tabs` turns it into a keyboard tablist with panels                                  |
| `PortfolioComparisonChart`                    | `showRanges={false}` when a page draws the period selector in its own header         |
| `EzDropdown`                                  | 8px corners and no shadow, everywhere                                                |
| `src/lib/research/sector-search.js`           | New. Sector names, ETFs and aliases. No request                                      |
| `matchHoldings`, `stalePrices`, `holdingsKey` | New, in `src/lib/portfolio-research/model.js`                                        |

Removed: `AnimatedGlowingSearchBar` (US Equities was its only user), the workspace's own
`PerformanceChart`, and about 140 retired KPI rules.

## Sector view

- The Obsidian section is gone from the view. `ObsidianPanel.jsx` and `/api/research/obsidian` remain and nothing renders the panel.
- The heatmap header sits on the page. Its grey ground and fixed minimum heights are removed. The data, sizing, colours and periods are unchanged.
- The search finds sectors by name, ETF or common alias and opens the sector through `?sector=`, as a tile does. A company ticker finds nothing here and the menu says why.

## Portfolio view

Order: search and view switch, portfolio and benchmark, five figures, performance, then allocation and observations beside risk, holdings, modeling.

- The period selector is in the chart's header. The chart says that it also sets the change and benchmark figures.
- Risk contribution lists every holding (the first twelve, then "Show all"). Before, it stopped at eight. Negative shares are drawn left of a zero line.
- The three modeling tools share tabs. Panels stay mounted, so results survive a change of tab. A result says so when the holdings or the assumptions have changed since. Choosing another portfolio starts clean. A refresh no longer clears results.
- The stress test lists every holding. Before, it stopped at eight.

## Two weights, on purpose

| Where                   | Weight is                                                               |
| ----------------------- | ----------------------------------------------------------------------- |
| Allocation and Holdings | Last recorded price, share of invested value                            |
| Risk contribution       | Quantity at the latest daily close, share of the account including cash |

They come from different calculations and can differ by several points. Neither was changed. The risk column is now headed "Risk weight" and a note under the table says how it is measured.

## Summary metric: where it is used

Moved to `SummaryMetric`: Dashboard, Watchlist, Learning Center, Alternative Markets, Leaderboard, Inside the Capitol, Partner dashboard and community, payouts, retail competition desk, Quant Lab status strip, political trades, government contracts, campaign finance, consumer spending, dataset hubs, and the council pages (Fund Analytics, Trading Desk, Cohorts, Research Library, Sonar Research, Org chart, Reports, Permissions, Compliance, Meetings, Competitions, Recognition, Grades, Assignments, Pitches, Rankings, Command Center cards, Community).

Left as they are, with the reason:

| Surface                       | Why                                                   |
| ----------------------------- | ----------------------------------------------------- |
| Home                          | The reference page                                    |
| Global Empire Lighthouse      | The tiles are buttons                                 |
| Geopolitical Risk             | Its tile is fixed by the owner's own test             |
| Sanctions landscape           | Several lines of detail inside one card               |
| Campaign finance member cards | Small figures inside a card                           |
| Market Analysis council strip | Drawn over the dark map                               |
| Quant Lab report strips       | Dense report figures                                  |
| Risk diagnostics grid         | A block of eight diagnostics, not a row of highlights |

## How it was checked

Rendered from a production build with made-up data, signed in locally: Portfolio and Sector in light and dark at 1440, and in light at 1920, 1024, 768 and 390; the Company view at 1440; the migrated pages at 1440 in light, with Fund Analytics and the Learning Center also in dark and on a phone. No page scrolled sideways.

Read in source only, because they are locked or had no data locally: Alternative Markets, Leaderboard, Inside the Capitol, Government Contracts, dataset hubs, consumer spending, and the Command Center cards. A real connected brokerage account was not available either; only the mock portfolio was rendered.

`npm run test:us-equities-views` covers the searches, the order of the page, the tabs and the retired tiles.
