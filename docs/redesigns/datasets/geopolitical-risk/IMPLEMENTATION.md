# Geopolitical Risk Indices: implementation (Dec 2026)

Route: `/datasets/geopolitical-risk` (unchanged; inbound links, the green
Lighthouse band, EzanaQL and Share kept). This follows the defaults in
`current-page.md` section 9.

## What the database holds (audited 10 Dec 2026)

| Series                      | Table                                                  | Rows     | Range                         |
| --------------------------- | ------------------------------------------------------ | -------- | ----------------------------- |
| Global index (GPR)          | `lighthouse_observations` (source `gpr`)               | 503      | Jan 1985 to Nov 2026          |
| 44 country indexes (GPRC)   | `lighthouse_observations`                              | 22,132   | Jan 1985 to Nov 2026, no gaps |
| Threats (GPRT), acts (GPRA) | `macro_series_values` (`GPR.GPRT:WLD`, `GPR.GPRA:WLD`) | 503 each | Jan 1985 to Nov 2026          |

No daily series is stored anywhere, so the page and the dataset menu say
monthly. The menu text in `taxonomy.js` was corrected ("monthly and daily"
became "monthly since 1985"). The country count is read from the data, never
hardcoded.

Scales differ: the global index is scaled so its 1985 to 2019 average is 100;
a country index is a share of articles in percent. They never share an axis.

## Read path

- `src/lib/lighthouse/gpr.js`: `getGprBundle()` reads every GPR and GPRC row
  (count, then parallel 1,000-row pages) plus the two sub-indexes, and returns
  an explicit status: `ok`, `partial` (sub-indexes failed, everything else
  read), `empty` (reads worked, nothing loaded) or `error` (a read failed).
  Errors are thrown inside the cached function, so a failure is never cached
  and never rendered as "no data". Cached 6 hours, tag `gpr`.
- `lighthouseLatest` in `store.js` is untouched (other pages depend on its
  "[] on error" contract).
- `src/lib/lighthouse/gpr-model.js`: pure summaries (global KPIs, peaks,
  each country against its own history, the two moves lists, formatting).
- The page ships the full global series and the last ten years per country.
  A country's full history loads from `GET /api/datasets/gpr?country=ISO3`
  (rate limited, served from the same cache) when its panel asks for ALL.

## Page

1. Status line (monthly, data through, loaded, number of country indexes),
   EzanaQL and Share. Per the 3 Dec dataset-page convention the h1 is
   screen-reader only, so there is no visible eyebrow or title.
2. Global: five figures (index and change, against the 1985 to 2019 average,
   threats, acts, 12-month range) and the chart since 1985 with 1Y/5Y/10Y/ALL,
   threats and acts toggles, the baseline as a dotted line, and the highest
   spikes labelled with month and value only. No events are attributed.
3. Two lists replace the old top five: largest rises since last month, and
   highest against the country's own average, with the caveat that country
   indexes are not a ranking of danger.
4. Country table: search, sortable columns, ten-year sparkline; a row opens
   the side panel (`?country=ISO3`, shareable) with the country's own
   percentile, maximum, history chart and links to the same country on the
   conflict page (`/datasets/conflict?country=ISO3`), sanctions and World Bank.
5. How we source it: citation, licence, caveats, no investment advice.

Up is drawn red (more coverage of tensions) and down green, always with an
arrow and screen-reader text, never colour alone.

## Checks

- `npm run test:geopolitical-risk` (12 checks, in the test chain)
- eslint, prettier, `npm run lint:branding`, `npm run test:em-dash`
- Visual QA below: the real client components bundled with esbuild and fed
  the production rows exported on 10 Dec 2026, captured in headless Chrome.

## Screenshots

|                              |                              |
| ---------------------------- | ---------------------------- |
| Dark 1440                    | ![](screens/dark-1440.png)   |
| Light 1440                   | ![](screens/light-1440.png)  |
| Country panel, dark          | ![](screens/panel-dark.png)  |
| Country panel, light         | ![](screens/panel-light.png) |
| 768                          | ![](screens/dark-768.png)    |
| 390                          | ![](screens/dark-390.png)    |
| Read error                   | ![](screens/error.png)       |
| Partial (sub-indexes failed) | ![](screens/partial.png)     |

## Open items

- The brief attachment ended mid-way (at the identity row) and the HTML
  wireframe was not attached; the readable part and `current-page.md` were
  followed.
- The global-index spikes carry no event names. Naming events would need a
  sourced event list; until then the page labels month and value only.
