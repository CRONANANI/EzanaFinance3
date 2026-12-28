# Sonar dashboard composer acceptance (Nov 30 2026)

Data to chart for a screen (`lib/sonar/dashboard/screen-charts.js`):

| Card                    | Input                                                      | Missing behaviour                             |
| ----------------------- | ---------------------------------------------------------- | --------------------------------------------- |
| KPI quartet             | matches, funnel filings step, medians, comparable filers   | N/A tile, muted                               |
| Operating margin bars   | operating_margin, operating_margin_prior, margin threshold | card omitted when no margin condition         |
| Who added and who left  | opened, closed, holders_change                             | card shows why (not returned by the 13F read) |
| Margin against breadth  | margin, holders_change / holders_prior, revenue            | omitted unless both conditions                |
| How the screen narrowed | funnel                                                     | omitted when no funnel                        |
| Matches, key figures    | matches, near misses                                       | "No company passed every condition"           |
| Screen checks, gaps     | conditions, comparable filers, flags, limitations          | shown always                                  |

Release gate: the visibility audit (harness `audit.mjs`) reports every grid card
`visible+data` at six widths with no console errors and no page overflow (fixture run,
Nov 30 2026). Tests: `npm run test:sonar-universal-architecture` (11).
